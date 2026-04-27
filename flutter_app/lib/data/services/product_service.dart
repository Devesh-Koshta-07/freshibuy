import '../../core/network/api_error.dart';
import '../../core/network/dio_client.dart';
import '../../core/storage/cache_service.dart';
import '../models/category.dart';
import '../models/grocery.dart';

class ProductService {
  final DioClient client;
  final CacheService cache;

  ProductService(this.client, this.cache);

  Future<Map<String, dynamic>> fetchHomepageData() async {
    try {
      final response = await client.get('/api/homepage-data');
      if (response.statusCode == 200) {
        final data = Map<String, dynamic>.from(response.data as Map<String, dynamic>);
        await cache.put('category_box', 'homepage_data', data);
        return data;
      }
      throw ApiError('Failed to fetch homepage data', statusCode: response.statusCode);
    } on ApiError {
      final cached = cache.get('category_box', 'homepage_data');
      if (cached != null) {
        return Map<String, dynamic>.from(cached as Map);
      }
      rethrow;
    }
  }

  Future<List<Category>> fetchCategories() async {
    final homepageData = await fetchHomepageData();
    final categories = homepageData['categories'] as List<dynamic>? ?? [];
    return categories.map((category) => Category.fromJson(Map<String, dynamic>.from(category))).toList();
  }

  /// Fetches products. Uses /api/search (public, no auth required) so
  /// unauthenticated users can browse the storefront.
  Future<Map<String, dynamic>> fetchProducts({String? category, int limit = 24, String? cursor, String? sort}) async {
    final query = <String, dynamic>{'limit': limit};
    if (category != null) query['category'] = category;
    if (sort != null) query['sort'] = sort;
    if (cursor != null) query['page'] = cursor;

    try {
      // Use the public /api/search endpoint — works without login
      final response = await client.get('/api/search', queryParameters: query);
      if (response.statusCode == 200) {
        final data = Map<String, dynamic>.from(response.data as Map<String, dynamic>);

        // /api/search returns { products: [...], totalPages, page, ... }
        final products = data['products'] as List<dynamic>? ?? [];
        final groceries = products.map((e) {
          final raw = Map<String, dynamic>.from(e as Map);
          // Normalize the _id field to id for Grocery.fromJson
          if (raw.containsKey('_id') && !raw.containsKey('id')) {
            raw['id'] = raw['_id'];
          }
          return Grocery.fromJson(raw);
        }).toList();

        if (cursor == null) {
          final cached = groceries.map((e) => e.toJson()).toList();
          await cache.put('product_box', 'last_products', cached);
        }

        final currentPage = data['page'] as int? ?? 1;
        final totalPages = data['totalPages'] as int? ?? 1;
        final nextCursor = currentPage < totalPages ? '${currentPage + 1}' : null;

        return {'items': groceries, 'nextCursor': nextCursor};
      }
      throw ApiError('Failed to fetch products', statusCode: response.statusCode);
    } catch (e) {
      if (e is ApiError) {
        // Fallback to cache
        final cached = cache.get('product_box', 'last_products');
        if (cached != null) {
          final list = (cached as List).map((e) => Grocery.fromJson(Map<String, dynamic>.from(e as Map))).toList();
          return {'items': list, 'nextCursor': null};
        }
      }
      rethrow;
    }
  }

  Future<Grocery> fetchProductDetail(String id) async {
    final response = await client.get('/api/search', queryParameters: {'q': id, 'limit': 1});
    if (response.statusCode == 200) {
      final data = Map<String, dynamic>.from(response.data as Map<String, dynamic>);
      final products = data['products'] as List<dynamic>? ?? [];
      if (products.isNotEmpty) {
        final raw = Map<String, dynamic>.from(products.first as Map);
        if (raw.containsKey('_id') && !raw.containsKey('id')) {
          raw['id'] = raw['_id'];
        }
        return Grocery.fromJson(raw);
      }
      throw ApiError('Product not found', statusCode: 404);
    }
    throw ApiError('Failed to fetch product detail', statusCode: response.statusCode);
  }
}
