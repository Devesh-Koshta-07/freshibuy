import 'package:dio/dio.dart';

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

  Future<Map<String, dynamic>> signIn(String email, String password) async {
    try {
      final csrfData = await fetchCsrfToken();
      final response = await dio.post(
        '/api/auth/callback/credentials',
        data: {
          'csrfToken': csrfData['csrfToken'] ?? '',
          'email': email,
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
        throw ApiError('Authentication failed', statusCode: response.statusCode);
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

  Future<Map<String, dynamic>> register({
    required String name,
    required String email,
    required String password,
  }) async {
    try {
      final response = await dio.post(
        '/api/auth/register',
        data: {
          'name': name,
          'email': email,
          'password': password,
        },
      );

      if (response.statusCode != 200 && response.statusCode != 201) {
        throw ApiError('Registration failed', statusCode: response.statusCode);
      }

      return signIn(email, password);
    } on DioException catch (e) {
      throw ApiError(_extractDioMessage(e), statusCode: e.response?.statusCode);
    }
  }

  Future<Map<String, dynamic>> me() async {
    final response = await dio.get('/api/auth/session');
    if (response.statusCode != 200) {
      throw ApiError('Could not load session', statusCode: response.statusCode);
    }

    return Map<String, dynamic>.from(response.data as Map<String, dynamic>);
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

  String _extractDioMessage(DioException error) {
    final responseData = error.response?.data;
    if (responseData is Map && responseData['message'] is String) {
      return responseData['message'] as String;
    }
    if (responseData is Map && responseData['error'] is String) {
      return responseData['error'] as String;
    }
    return error.message ?? 'Unknown network error';
  }
}