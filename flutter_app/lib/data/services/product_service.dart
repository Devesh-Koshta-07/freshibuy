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

  Future<Map<String, dynamic>> fetchProducts({String? category, int limit = 24, String? cursor, String? sort}) async {
    final query = <String, dynamic>{'limit': limit};
    if (category != null) query['category'] = category;
    if (cursor != null) query['cursor'] = cursor;
    if (sort != null) query['sort'] = sort;

    final response = await client.get('/api/user/groceries', queryParameters: query);
    if (response.statusCode == 200) {
      final data = Map<String, dynamic>.from(response.data as Map<String, dynamic>);
      final items = data['items'] as List<dynamic>;
      final groceries = items.map((e) => Grocery.fromJson(Map<String, dynamic>.from(e))).toList();
      if (cursor == null) {
        final cached = groceries.map((e) => e.toJson()).toList();
        await cache.put('product_box', 'last_products', cached);
      }
      return {'items': groceries, 'nextCursor': data['nextCursor']};
    }

    throw ApiError('Failed to fetch products', statusCode: response.statusCode);
  }

  Future<Grocery> fetchProductDetail(String id) async {
    final response = await client.get('/api/user/groceries', queryParameters: {'limit': 1, 'cursor': id});
    if (response.statusCode == 200) {
      final data = Map<String, dynamic>.from(response.data as Map<String, dynamic>);
      final items = data['items'] as List<dynamic>;
      if (items.isNotEmpty) {
        return Grocery.fromJson(Map<String, dynamic>.from(items.first));
      }
      throw ApiError('Product not found', statusCode: 404);
    }
    throw ApiError('Failed to fetch product detail', statusCode: response.statusCode);
  }
}
