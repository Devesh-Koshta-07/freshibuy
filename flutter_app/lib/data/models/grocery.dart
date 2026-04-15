class Grocery {
  final String id;
  final String name;
  final String category;
  final String price;
  final String unit;
  final String image;
  final List<String> imageUrls;
  final String? store;
  final String? seller;
  final double? commissionRate;
  final String? fulfillmentMethod;
  final int? stock;
  final double? discountPercent;
  final double? rating;
  final int? reviewCount;
  final bool isActive;

  Grocery({
    required this.id,
    required this.name,
    required this.category,
    required this.price,
    required this.unit,
    required this.image,
    required this.imageUrls,
    this.store,
    this.seller,
    this.commissionRate,
    this.fulfillmentMethod,
    this.stock,
    this.discountPercent,
    this.rating,
    this.reviewCount,
    required this.isActive,
  });

  factory Grocery.fromJson(Map<String, dynamic> json) {
    return Grocery(
      id: json['_id'] ?? json['id'],
      name: json['name'],
      category: json['category'],
      price: json['price'],
      unit: json['unit'],
      image: json['image'],
      imageUrls: (json['imageUrls'] as List<dynamic>?)?.cast<String>() ?? [],
      store: json['store'],
      seller: json['seller'],
      commissionRate: json['commissionRate']?.toDouble(),
      fulfillmentMethod: json['fulfillmentMethod'],
      stock: json['stock'],
      discountPercent: json['discountPercent']?.toDouble(),
      rating: json['rating']?.toDouble(),
      reviewCount: json['reviewCount'],
      isActive: json['isActive'] ?? true,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '_id': id,
      'name': name,
      'category': category,
      'price': price,
      'unit': unit,
      'image': image,
      'imageUrls': imageUrls,
      'store': store,
      'seller': seller,
      'commissionRate': commissionRate,
      'fulfillmentMethod': fulfillmentMethod,
      'stock': stock,
      'discountPercent': discountPercent,
      'rating': rating,
      'reviewCount': reviewCount,
      'isActive': isActive,
    };
  }

  double get discountedPrice {
    if (discountPercent != null && discountPercent! > 0) {
      final originalPrice = double.tryParse(price) ?? 0.0;
      return originalPrice * (1 - discountPercent! / 100);
    }
    return double.tryParse(price) ?? 0.0;
  }
}