import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/network/dio_client.dart';
import '../core/storage/cache_service.dart';
import '../data/services/auth_service.dart';
import '../data/services/cart_service.dart';
import '../data/services/order_service.dart';
import '../data/services/product_service.dart';
import '../data/services/socket_service.dart';
import '../data/services/ml_service.dart';
import '../data/services/wallet_service.dart';

final dioClientProvider = FutureProvider<DioClient>((ref) async {
  final client = await DioClient.create();
  return client;
});

final cacheServiceProvider = Provider<CacheService>((ref) => CacheService());

final authServiceProvider = Provider<AuthService>((ref) {
  final dioClient = ref.watch(dioClientProvider).value;
  if (dioClient == null) {
    throw StateError('DioClient not initialized');
  }
  return AuthService(dioClient.dio);
});

final productServiceProvider = Provider<ProductService>((ref) {
  final dioClient = ref.watch(dioClientProvider).value;
  final cacheService = ref.watch(cacheServiceProvider);
  if (dioClient == null) {
    throw StateError('DioClient not initialized');
  }
  return ProductService(dioClient, cacheService);
});

final cartServiceProvider = Provider<CartService>((ref) {
  final dioClient = ref.watch(dioClientProvider).value;
  final cacheService = ref.watch(cacheServiceProvider);
  if (dioClient == null) {
    throw StateError('DioClient not initialized');
  }
  return CartService(dioClient, cacheService);
});

final orderServiceProvider = Provider<OrderService>((ref) {
  final dioClient = ref.watch(dioClientProvider).value;
  if (dioClient == null) {
    throw StateError('DioClient not initialized');
  }
  return OrderService(dioClient);
});

final socketServiceProvider = Provider<SocketService>((ref) => SocketService());

final mlServiceProvider = Provider<MLService>((ref) {
  final dioClient = ref.watch(dioClientProvider).value;
  if (dioClient == null) {
    throw StateError('DioClient not initialized');
  }
  return MLService(dioClient);
});

final walletServiceProvider = Provider<WalletService>((ref) {
  final dioClient = ref.watch(dioClientProvider).value;
  if (dioClient == null) {
    throw StateError('DioClient not initialized');
  }
  return WalletService(dioClient);
});

final authStateProvider = StateProvider<Map<String, dynamic>?>((ref) => null);

final cartStateProvider = StateProvider<List<Map<String, dynamic>>>((ref) => []);

final orderStateProvider = StateProvider<List<Map<String, dynamic>>>((ref) => []);

final categoryStateProvider = StateProvider<String?>((ref) => null);
