import '../../core/network/api_error.dart';
import '../../core/network/dio_client.dart';

class WalletService {
  final DioClient client;

  WalletService(this.client);

  Future<Map<String, dynamic>> getWalletBalance() async {
    final response = await client.get('/api/wallet');
    if (response.statusCode == 200) {
      return Map<String, dynamic>.from(response.data as Map<String, dynamic>);
    }
    throw ApiError('Failed to fetch wallet balance', statusCode: response.statusCode);
  }

  Future<Map<String, dynamic>> addFunds(double amount) async {
    final response = await client.post('/api/wallet', data: {'amount': amount, 'action': 'add'});
    if (response.statusCode == 200) {
      return Map<String, dynamic>.from(response.data as Map<String, dynamic>);
    }
    throw ApiError('Failed to add funds', statusCode: response.statusCode);
  }
}
