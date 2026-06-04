import '../../core/network/api_error.dart';
import '../../core/network/dio_client.dart';
import '../../core/storage/cache_service.dart';
import '../models/cart_item.dart';

/// Server-synced cart service.
///
/// Every mutation (add/remove/quantity change) is immediately sent to the
/// server via POST /api/cart so the cart stays consistent across web + mobile.
class CartService {
  final DioClient client;
  final CacheService cache;

  CartService(this.client, this.cache);

  // ── Fetch cart from server ──────────────────────────────────────────
  /// GET /api/cart returns the full enriched cart from the server.
  /// Falls back to local cache if offline.
  Future<Map<String, dynamic>> fetchCart() async {
    try {
      final response = await client.get('/api/cart');
      if (response.statusCode == 200 && response.data != null) {
        final data = Map<String, dynamic>.from(response.data as Map);
        await cache.put('cart_box', 'cart', data);
        return data;
      }
    } catch (_) {
      // Fallback to cache
    }
    return getCachedCart() ?? {'items': [], 'summary': {}};
  }

  // ── Sync full cart state to server ──────────────────────────────────
  /// POST /api/cart with the full item list.
  /// This is the single source of truth — every add/remove/change calls this.
  Future<Map<String, dynamic>> syncCart(List<CartItem> items) async {
    final payload = {'items': items.map((i) => i.toJson()).toList()};
    try {
      final response = await client.post('/api/cart', data: payload);
      if (response.statusCode == 200 && response.data != null) {
        final data = Map<String, dynamic>.from(response.data as Map);
        await cache.put('cart_box', 'cart', data);
        return data;
      }
      throw ApiError('Failed to sync cart', statusCode: response.statusCode);
    } catch (e) {
      if (e is ApiError) rethrow;
      throw ApiError('Network error syncing cart');
    }
  }

  // ── Add a single item ──────────────────────────────────────────────
  /// Merges the item into the current cart and syncs.
  Future<Map<String, dynamic>> addItem(
    String productId,
    int quantity,
    List<CartItem> currentItems,
  ) async {
    final existing = currentItems.indexWhere((i) => i.productId == productId);
    final updated = List<CartItem>.from(currentItems);
    if (existing >= 0) {
      updated[existing] = updated[existing].copyWith(
        quantity: updated[existing].quantity + quantity,
      );
    } else {
      updated.add(CartItem(productId: productId, quantity: quantity));
    }
    return syncCart(updated);
  }

  // ── Update quantity ────────────────────────────────────────────────
  Future<Map<String, dynamic>> updateQuantity(
    String productId,
    int newQuantity,
    List<CartItem> currentItems,
  ) async {
    final updated = List<CartItem>.from(currentItems);
    if (newQuantity <= 0) {
      updated.removeWhere((i) => i.productId == productId);
    } else {
      final idx = updated.indexWhere((i) => i.productId == productId);
      if (idx >= 0) {
        updated[idx] = updated[idx].copyWith(quantity: newQuantity);
      }
    }
    return syncCart(updated);
  }

  // ── Remove item ────────────────────────────────────────────────────
  Future<Map<String, dynamic>> removeItem(
    String productId,
    List<CartItem> currentItems,
  ) async {
    final updated = currentItems.where((i) => i.productId != productId).toList();
    return syncCart(updated);
  }

  // ── Clear entire cart ──────────────────────────────────────────────
  Future<Map<String, dynamic>> clearServerCart() async {
    return syncCart([]);
  }

  // ── Local cache helpers ────────────────────────────────────────────
  Map<String, dynamic>? getCachedCart() {
    final data = cache.get('cart_box', 'cart');
    if (data != null) {
      return Map<String, dynamic>.from(data as Map);
    }
    return null;
  }

  Future<void> clearCache() async {
    await cache.delete('cart_box', 'cart');
  }
}
