class Category {
  final String id;
  final String name;
  final String? image;
  final int? productCount;

  Category({
    required this.id,
    required this.name,
    this.image,
    this.productCount,
  });

  factory Category.fromJson(Map<String, dynamic> json) {
    return Category(
      id: json['_id'] ?? json['id'] ?? json['slug'],
      name: json['name'] ?? json['slug'],
      image: json['image'],
      productCount: json['productCount'],
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '_id': id,
      'name': name,
      'image': image,
      'productCount': productCount,
    };
  }
}