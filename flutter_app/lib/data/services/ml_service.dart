import '../../core/network/api_error.dart';
import '../../core/network/dio_client.dart';
import '../../core/constants/app_constants.dart';
import 'package:dio/dio.dart';

class MLService {
  final DioClient client;

  MLService(this.client);

  Future<Map<String, dynamic>> getRecommendations() async {
    try {
      final response = await client.dio.get('${AppConstants.mlUrl}/api/recommendations');
      if (response.statusCode == 200) {
        return Map<String, dynamic>.from(response.data as Map<String, dynamic>);
      }
      throw ApiError('Failed to fetch recommendations', statusCode: response.statusCode);
    } on DioException catch (e) {
      throw ApiError(e.message ?? 'Unknown ML API error', statusCode: e.response?.statusCode);
    }
  }

  Future<Map<String, dynamic>> getDemandForecast(String productId) async {
    try {
      final response = await client.dio.get('${AppConstants.mlUrl}/api/demand', queryParameters: {'productId': productId});
      if (response.statusCode == 200) {
        return Map<String, dynamic>.from(response.data as Map<String, dynamic>);
      }
      throw ApiError('Failed to fetch demand forecast', statusCode: response.statusCode);
    } on DioException catch (e) {
      throw ApiError(e.message ?? 'Unknown ML API error', statusCode: e.response?.statusCode);
    }
  }

  Future<Map<String, dynamic>> chat(String message) async {
    try {
      final response = await client.dio.post('${AppConstants.mlUrl}/api/chat', data: {'message': message});
      if (response.statusCode == 200) {
        return Map<String, dynamic>.from(response.data as Map<String, dynamic>);
      }
      throw ApiError('Failed to send chat message', statusCode: response.statusCode);
    } on DioException catch (e) {
      throw ApiError(e.message ?? 'Unknown ML API error', statusCode: e.response?.statusCode);
    }
  }
}
