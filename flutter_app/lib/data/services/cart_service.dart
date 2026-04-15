import '../../core/network/api_error.dart';
import '../../core/network/dio_client.dart';
import '../../core/storage/cache_service.dart';
import '../models/cart_item.dart';

class CartService {
  final DioClient client;
  final CacheService cache;

  CartService(this.client, this.cache);

  Future<Map<String, dynamic>> syncCart(List<CartItem> items) async {
    final payload = {'items': items.map((i) => i.toJson()).toList()};
    final response = await client.post('/api/cart', data: payload);

    if (response.statusCode == 200) {
      final data = Map<String, dynamic>.from(response.data as Map<String, dynamic>);
      await cache.put('cart_box', 'cart', data);
      return data;
    }

    throw ApiError('Failed to sync cart', statusCode: response.statusCode);
  }

  Map<String, dynamic>? getCachedCart() {
    final data = cache.get('cart_box', 'cart');
    if (data != null) {
      return Map<String, dynamic>.from(data as Map);
    }
    return null;
  }

  Future<void> clearCart() async {
    await cache.delete('cart_box', 'cart');
  }
}
