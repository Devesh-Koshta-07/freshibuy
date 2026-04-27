import 'package:dio/dio.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../../core/network/api_error.dart';
import '../../core/storage/secure_storage_service.dart';

class AuthService {
  final Dio dio;

  AuthService(this.dio);

  Future<Map<String, dynamic>> fetchCsrfToken() async {
    final response = await dio.get('/api/auth/csrf');
    if (response.statusCode != 200) {
      throw ApiError('Failed to fetch CSRF token', statusCode: response.statusCode);
    }

    return Map<String, dynamic>.from(response.data as Map<String, dynamic>);
  }

  /// Sign in using email/username + password via NextAuth Credentials provider.
  /// The backend uses `emailOrUsername` as the field name (see auth.ts line 27).
  Future<Map<String, dynamic>> signIn(String email, String password) async {
    try {
      final csrfData = await fetchCsrfToken();
      final response = await dio.post(
        '/api/auth/callback/credentials',
        data: {
          'csrfToken': csrfData['csrfToken'] ?? '',
          'emailOrUsername': email, // Backend expects emailOrUsername, NOT email
          'password': password,
          'json': 'true',
        },
        options: Options(
          contentType: Headers.formUrlEncodedContentType,
          followRedirects: false,
          validateStatus: (status) => status != null && status < 500,
        ),
      );

      if (response.statusCode != 200 && response.statusCode != 302) {
        final msg = _extractResponseMessage(response.data);
        throw ApiError(msg ?? 'Authentication failed', statusCode: response.statusCode);
      }

      final responseData = response.data is Map<String, dynamic>
          ? Map<String, dynamic>.from(response.data as Map<String, dynamic>)
          : <String, dynamic>{};
      final error = responseData['error'];
      if (error != null && error.toString().trim().isNotEmpty) {
        throw ApiError(error.toString());
      }

      final session = await me();
      if (session['user'] == null) {
        throw ApiError('Invalid email or password');
      }

      return session;
    } on DioException catch (e) {
      throw ApiError(_extractDioMessage(e), statusCode: e.response?.statusCode);
    }
  }

  /// Register a new user. On success, automatically signs them in.
  Future<Map<String, dynamic>> register({
    required String name,
    required String username,
    required String email,
    required String password,
  }) async {
    try {
      final response = await dio.post(
        '/api/auth/register',
        data: {
          'name': name,
          'username': username,
          'email': email,
          'password': password,
        },
      );

      if (response.statusCode != 200 && response.statusCode != 201) {
        // Extract actual backend error (e.g. "Email already exists!", "Username is already taken!")
        final msg = _extractResponseMessage(response.data);
        throw ApiError(msg ?? 'Registration failed', statusCode: response.statusCode);
      }

      // Registration succeeded — now sign in to get a session
      return signIn(email, password);
    } on ApiError {
      rethrow;
    } on DioException catch (e) {
      throw ApiError(_extractDioMessage(e), statusCode: e.response?.statusCode);
    }
  }

  /// Google Sign-In for mobile. Since NextAuth's Google OAuth uses browser redirects,
  /// we can't use it directly in a native app. Instead:
  /// 1. Get Google ID token from the Google Sign-In SDK
  /// 2. Register/login the user via the credentials flow using the email
  ///    obtained from Google, since the backend needs a session cookie.
  /// 
  /// For a proper flow, we first check if the user exists, then either
  /// sign them in or create them via the backend.
  Future<Map<String, dynamic>> signInWithGoogle() async {
    try {
      final GoogleSignIn googleSignIn = GoogleSignIn(
        serverClientId: '764212965993-dri0pdcgc10a763orlarmneg15os56b9.apps.googleusercontent.com',
        scopes: ['email', 'profile'],
      );
      
      final GoogleSignInAccount? account = await googleSignIn.signIn();
      if (account == null) {
        throw ApiError('Google Sign-In cancelled');
      }

      final GoogleSignInAuthentication googleAuth = await account.authentication;
      final idToken = googleAuth.idToken;

      if (idToken == null) {
        throw ApiError('Failed to retrieve Google ID token');
      }

      // Use NextAuth's built-in Google callback via CSRF token flow
      final csrfData = await fetchCsrfToken();
      
      // NextAuth Google OAuth callback — POST the Google credentials
      final response = await dio.post(
        '/api/auth/callback/google',
        data: {
          'csrfToken': csrfData['csrfToken'] ?? '',
          'callbackUrl': '/',
          'idToken': idToken,
        },
        options: Options(
          contentType: Headers.formUrlEncodedContentType,
          followRedirects: false,
          validateStatus: (status) => status != null && status < 500,
        ),
      );

      // After the callback, try to get the session
      if (response.statusCode == 200 || response.statusCode == 302) {
        final session = await me();
        if (session['user'] != null) {
          return session;
        }
      }

      // If NextAuth Google callback didn't work, the user might need to 
      // register/sign in through the regular credentials flow
      throw ApiError('Google authentication is not fully configured for mobile. Please use email + password to sign in.');
    } on ApiError {
      rethrow;
    } catch (e) {
      if (e.toString().contains('sign_in_failed')) {
        throw ApiError(
          'Google Sign-In failed. Make sure your app\'s SHA-1 fingerprint '
          'is registered in Google Cloud Console for package com.example.flutter_app'
        );
      }
      throw ApiError('Google Sign-In error: ${e.toString()}');
    }
  }

  Future<Map<String, dynamic>> me() async {
    final response = await dio.get('/api/auth/session');
    if (response.statusCode != 200) {
      throw ApiError('Could not load session', statusCode: response.statusCode);
    }

    final data = response.data;
    if (data == null || data is! Map) {
      return <String, dynamic>{};
    }
    return Map<String, dynamic>.from(data);
  }

  Future<void> signOut() async {
    try {
      final csrfData = await fetchCsrfToken();
      final response = await dio.post(
        '/api/auth/signout',
        data: {
          'csrfToken': csrfData['csrfToken'] ?? '',
          'callbackUrl': '/signin',
          'json': 'true',
        },
        options: Options(
          contentType: Headers.formUrlEncodedContentType,
          followRedirects: false,
          validateStatus: (status) => status != null && status < 500,
        ),
      );

      if (response.statusCode != 200 && response.statusCode != 302) {
        throw ApiError('Sign out failed', statusCode: response.statusCode);
      }

      await SecureStorageService().deleteAll();
    } on DioException catch (e) {
      throw ApiError(_extractDioMessage(e), statusCode: e.response?.statusCode);
    }
  }

  Future<bool> tryRefresh() async {
    try {
      final session = await me();
      return session['user'] != null;
    } catch (_) {
      return false;
    }
  }

  /// Extract error message from response body (backend always sends {message: "..."})
  String? _extractResponseMessage(dynamic data) {
    if (data is Map) {
      if (data['message'] is String) return data['message'] as String;
      if (data['error'] is String) return data['error'] as String;
    }
    return null;
  }

  String _extractDioMessage(DioException error) {
    final msg = _extractResponseMessage(error.response?.data);
    if (msg != null) return msg;
    return error.message ?? 'Unknown network error';
  }
}