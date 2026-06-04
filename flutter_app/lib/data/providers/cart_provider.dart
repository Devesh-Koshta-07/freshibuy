import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/cart_item.dart';
import '../services/cart_service.dart';
import '../providers.dart';

/// Cart state that holds both the enriched server items and the raw cart items.
class ServerCartState {
  final List<Map<String, dynamic>> items; // Enriched items from server
  final Map<String, dynamic> summary;    // Server-computed summary
  final List<Map<String, dynamic>> issues; // Stock issues
  final bool isLoading;
  final String? error;

  const ServerCartState({
    this.items = const [],
    this.summary = const {},
    this.issues = const [],
    this.isLoading = false,
    this.error,
  });

  ServerCartState copyWith({
    List<Map<String, dynamic>>? items,
    Map<String, dynamic>? summary,
    List<Map<String, dynamic>>? issues,
    bool? isLoading,
    String? error,
  }) {
    return ServerCartState(
      items: items ?? this.items,
      summary: summary ?? this.summary,
      issues: issues ?? this.issues,
      isLoading: isLoading ?? this.isLoading,
      error: error,
    );
  }

  int get totalQuantity => items.fold<int>(
        0,
        (sum, item) => sum + ((item['quantity'] as int?) ?? 0),
      );

  double get subtotal {
    final s = summary['subtotal'];
    if (s is num) return s.toDouble();
    return items.fold<double>(
      0,
      (sum, item) =>
          sum +
          ((double.tryParse('${item['price'] ?? 0}') ?? 0) *
              ((item['quantity'] as int?) ?? 0)),
    );
  }

  /// Extract CartItem list for API sync
  List<CartItem> toCartItems() {
    return items
        .map((item) => CartItem(
              productId: '${item['productId'] ?? ''}',
              quantity: (item['quantity'] as int?) ?? 0,
            ))
        .where((i) => i.productId.isNotEmpty && i.quantity > 0)
        .toList();
  }
}

/// Server-synced cart notifier.
///
/// Every mutation immediately syncs to POST /api/cart so the cart
/// is consistent across web, mobile, and any other client.
class ServerCartNotifier extends StateNotifier<ServerCartState> {
  final CartService _cartService;

  ServerCartNotifier(this._cartService) : super(const ServerCartState()) {
    _loadFromServer();
  }

  /// Load cart from server on init
  Future<void> _loadFromServer() async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final data = await _cartService.fetchCart();
      _applyServerResponse(data);
    } catch (e) {
      state = state.copyWith(isLoading: false, error: '$e');
    }
  }

  /// Refresh from server (pull-to-refresh, tab switch, etc.)
  Future<void> refresh() async => _loadFromServer();

  /// Add item to cart (syncs immediately)
  Future<void> addItem(String productId, {int quantity = 1}) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final data = await _cartService.addItem(
        productId,
        quantity,
        state.toCartItems(),
      );
      _applyServerResponse(data);
    } catch (e) {
      state = state.copyWith(isLoading: false, error: '$e');
    }
  }

  /// Update quantity (syncs immediately)
  Future<void> updateQuantity(String productId, int newQuantity) async {
    // Optimistic update
    final optimistic = state.items.map((item) {
      if ('${item['productId']}' == productId) {
        return {...item, 'quantity': newQuantity};
      }
      return item;
    }).where((item) => ((item['quantity'] as int?) ?? 0) > 0).toList();
    state = state.copyWith(items: optimistic);

    try {
      final data = await _cartService.updateQuantity(
        productId,
        newQuantity,
        state.toCartItems(),
      );
      _applyServerResponse(data);
    } catch (e) {
      // Revert on failure
      await _loadFromServer();
    }
  }

  /// Remove item (syncs immediately)
  Future<void> removeItem(String productId) async {
    // Optimistic remove
    final optimistic =
        state.items.where((i) => '${i['productId']}' != productId).toList();
    state = state.copyWith(items: optimistic);

    try {
      final data = await _cartService.removeItem(
        productId,
        state.toCartItems(),
      );
      _applyServerResponse(data);
    } catch (e) {
      await _loadFromServer();
    }
  }

  /// Clear cart
  Future<void> clearCart() async {
    state = const ServerCartState();
    try {
      await _cartService.clearServerCart();
    } catch (_) {}
  }

  void _applyServerResponse(Map<String, dynamic> data) {
    final items = (data['items'] as List?)
            ?.map((e) => Map<String, dynamic>.from(e as Map))
            .toList() ??
        [];
    final summary = data['summary'] != null
        ? Map<String, dynamic>.from(data['summary'] as Map)
        : <String, dynamic>{};
    final issues = (data['issues'] as List?)
            ?.map((e) => Map<String, dynamic>.from(e as Map))
            .toList() ??
        [];

    state = ServerCartState(
      items: items,
      summary: summary,
      issues: issues,
    );
  }
}

/// The primary cart provider — server-synced, replaces the old local-only cartStateProvider.
final serverCartProvider =
    StateNotifierProvider<ServerCartNotifier, ServerCartState>((ref) {
  final cartService = ref.watch(cartServiceProvider);
  return ServerCartNotifier(cartService);
});
