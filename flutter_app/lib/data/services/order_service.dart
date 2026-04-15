import '../../core/network/api_error.dart';
import '../../core/network/dio_client.dart';
import '../models/order.dart';

class OrderService {
  final DioClient client;

  OrderService(this.client);

  Future<List<Order>> fetchOrders({bool all = true}) async {
    final response = await client.get('/api/user/order', queryParameters: {'all': all ? 'true' : '1'});
    if (response.statusCode == 200) {
      final data = response.data;
      if (data is Map<String, dynamic> && data.containsKey('orders')) {
        final items = data['orders'] as List<dynamic>;
        return items.map((o) => Order.fromJson(Map<String, dynamic>.from(o as Map))).toList();
      } else if (data is List<dynamic>) {
        return data.map((o) => Order.fromJson(Map<String, dynamic>.from(o as Map))).toList();
      }
      throw ApiError('Invalid order response');
    }
    throw ApiError('Failed to fetch orders', statusCode: response.statusCode);
  }

  Future<Order> fetchOrder(String groupId) async {
    final response = await client.get('/api/user/order', queryParameters: {'groupId': groupId});
    if (response.statusCode == 200) {
      final data = Map<String, dynamic>.from(response.data as Map<String, dynamic>);
      return Order.fromJson(data);
    }
    throw ApiError('Failed to fetch order', statusCode: response.statusCode);
  }

  Future<Order> placeOrder({required List<Map<String, dynamic>> items, required String paymentMethod, required Map<String, dynamic> address}) async {
    final response = await client.post('/api/user/order', data: {
      'items': items,
      'paymentMethod': paymentMethod,
      'address': address,
    });
    if (response.statusCode == 201 || response.statusCode == 200) {
      final data = Map<String, dynamic>.from(response.data as Map<String, dynamic>);
      if (data.containsKey('orders') && (data['orders'] as List).isNotEmpty) {
        return Order.fromJson(Map<String, dynamic>.from((data['orders'] as List).first));
      }
      throw ApiError('Invalid place order response');
    }
    throw ApiError('Failed to place order', statusCode: response.statusCode);
  }
}
