import 'package:cookie_jar/cookie_jar.dart';
import 'package:dio/browser.dart';
import 'package:dio/dio.dart';
import 'package:dio_cookie_manager/dio_cookie_manager.dart';
import 'package:flutter/foundation.dart';

import '../../data/services/auth_service.dart';
import '../constants/app_constants.dart';
import '../storage/secure_storage_service.dart';
import 'package:path_provider/path_provider.dart';
import 'api_error.dart';

class DioClient {
  final Dio dio;
  final PersistCookieJar? cookieJar;

  DioClient._(this.dio, this.cookieJar);

  static Future<DioClient> create() async {
    final dio = Dio(
      BaseOptions(
        baseUrl: AppConstants.apiBaseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 15),
        sendTimeout: const Duration(seconds: 15),
        responseType: ResponseType.json,
        followRedirects: false,
        validateStatus: (status) => status != null && status < 500,
        headers: const {
          'Accept': 'application/json',
        },
      ),
    );

    PersistCookieJar? cookieJar;
    if (kIsWeb) {
      final adapter = dio.httpClientAdapter;
      if (adapter is BrowserHttpClientAdapter) {
        adapter.withCredentials = true;
      }
    } else {
      final appDocDir = await getApplicationDocumentsDirectory();
      cookieJar = PersistCookieJar(
        storage: FileStorage('${appDocDir.path}/cookies'),
        ignoreExpires: false,
      );
      dio.interceptors.add(CookieManager(cookieJar));
    }

    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await SecureStorageService().read('x-auth-token');
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          final path = err.requestOptions.path;

          // Public endpoints that work without auth — don't try to refresh
          final isPublicEndpoint =
              path.contains('/api/search') ||
              path.contains('/api/homepage-data') ||
              path.contains('/api/homepageData') ||
              path.contains('/api/category');

          final shouldTryRefresh =
              err.response?.statusCode == 401 &&
              !isPublicEndpoint &&
              !path.contains('/api/auth/csrf') &&
              !path.contains('/api/auth/callback') &&
              !path.contains('/api/auth/signout') &&
              !path.contains('/api/auth/session');

          if (shouldTryRefresh) {
            final refreshed = await AuthService(dio).tryRefresh();
            if (refreshed) {
              try {
                final newResponse = await dio.fetch(err.requestOptions);
                return handler.resolve(newResponse);
              } catch (_) {
                return handler.next(err);
              }
            }
          }

          handler.next(err);
        },
      ),
    );

    return DioClient._(dio, cookieJar);
  }

  Future<Response<T>> get<T>(String path, {Map<String, dynamic>? queryParameters}) async {
    try {
      return await dio.get(path, queryParameters: queryParameters);
    } on DioException catch (e) {
      throw ApiError(e.message ?? 'Unknown network error', statusCode: e.response?.statusCode);
    }
  }

  Future<Response<T>> post<T>(String path, {dynamic data, Map<String, dynamic>? queryParameters}) async {
    try {
      return await dio.post(path, data: data, queryParameters: queryParameters);
    } on DioException catch (e) {
      throw ApiError(e.message ?? 'Unknown network error', statusCode: e.response?.statusCode);
    }
  }

  Future<Response<T>> put<T>(String path, {dynamic data}) async {
    try {
      return await dio.put(path, data: data);
    } on DioException catch (e) {
      throw ApiError(e.message ?? 'Unknown network error', statusCode: e.response?.statusCode);
    }
  }

  Future<Response<T>> delete<T>(String path, {dynamic data}) async {
    try {
      return await dio.delete(path, data: data);
    } on DioException catch (e) {
      throw ApiError(e.message ?? 'Unknown network error', statusCode: e.response?.statusCode);
    }
  }
}