class Order {
  final String id;
  final String user;
  final String? groupId;
  final String? store;
  final List<OrderItem> items;
  final bool isPaid;
  final double totalAmount;
  final String paymentMethod;
  final OrderAddress address;
  final String? assignment;
  final String? assignedDeliveryBoy;
  final String status;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final String? deliveryOtp;
  final bool deliveryOtpVerification;
  final DateTime? deliveryAt;

  Order({
    required this.id,
    required this.user,
    this.groupId,
    this.store,
    required this.items,
    required this.isPaid,
    required this.totalAmount,
    required this.paymentMethod,
    required this.address,
    this.assignment,
    this.assignedDeliveryBoy,
    required this.status,
    this.createdAt,
    this.updatedAt,
    this.deliveryOtp,
    required this.deliveryOtpVerification,
    this.deliveryAt,
  });

  factory Order.fromJson(Map<String, dynamic> json) {
    return Order(
      id: json['_id'] ?? json['id'],
      user: json['user'],
      groupId: json['groupId'],
      store: json['store'],
      items: (json['items'] as List<dynamic>)
          .map((e) => OrderItem.fromJson(e))
          .toList(),
      isPaid: json['isPaid'] ?? false,
      totalAmount: json['totalAmount']?.toDouble() ?? 0.0,
      paymentMethod: json['paymentMethod'] ?? 'cod',
      address: OrderAddress.fromJson(json['address']),
      assignment: json['assignment'],
      assignedDeliveryBoy: json['assignedDeliveryBoy'],
      status: json['status'] ?? 'pending',
      createdAt: json['createdAt'] != null
          ? DateTime.parse(json['createdAt'])
          : null,
      updatedAt: json['updatedAt'] != null
          ? DateTime.parse(json['updatedAt'])
          : null,
      deliveryOtp: json['deliveryOtp'],
      deliveryOtpVerification: json['deliveryOtpVerification'] ?? false,
      deliveryAt: json['deliveryAt'] != null
          ? DateTime.parse(json['deliveryAt'])
          : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '_id': id,
      'user': user,
      'groupId': groupId,
      'store': store,
      'items': items.map((e) => e.toJson()).toList(),
      'isPaid': isPaid,
      'totalAmount': totalAmount,
      'paymentMethod': paymentMethod,
      'address': address.toJson(),
      'assignment': assignment,
      'assignedDeliveryBoy': assignedDeliveryBoy,
      'status': status,
      'createdAt': createdAt?.toIso8601String(),
      'updatedAt': updatedAt?.toIso8601String(),
      'deliveryOtp': deliveryOtp,
      'deliveryOtpVerification': deliveryOtpVerification,
      'deliveryAt': deliveryAt?.toIso8601String(),
    };
  }
}

class OrderItem {
  final String grocery;
  final String name;
  final String price;
  final String unit;
  final String image;
  final int quantity;
  final String? seller;
  final double? storeCommissionPercent;
  final double? platformCommissionPercent;
  final String? fulfillmentMethod;
  final String? sellerRequest;

  OrderItem({
    required this.grocery,
    required this.name,
    required this.price,
    required this.unit,
    required this.image,
    required this.quantity,
    this.seller,
    this.storeCommissionPercent,
    this.platformCommissionPercent,
    this.fulfillmentMethod,
    this.sellerRequest,
  });

  factory OrderItem.fromJson(Map<String, dynamic> json) {
    return OrderItem(
      grocery: json['grocery'],
      name: json['name'],
      price: json['price'],
      unit: json['unit'],
      image: json['image'],
      quantity: json['quantity'],
      seller: json['seller'],
      storeCommissionPercent: json['storeCommissionPercent']?.toDouble(),
      platformCommissionPercent: json['platformCommissionPercent']?.toDouble(),
      fulfillmentMethod: json['fulfillmentMethod'],
      sellerRequest: json['sellerRequest'],
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'grocery': grocery,
      'name': name,
      'price': price,
      'unit': unit,
      'image': image,
      'quantity': quantity,
      'seller': seller,
      'storeCommissionPercent': storeCommissionPercent,
      'platformCommissionPercent': platformCommissionPercent,
      'fulfillmentMethod': fulfillmentMethod,
      'sellerRequest': sellerRequest,
    };
  }

  double get itemTotal {
    final priceValue = double.tryParse(price) ?? 0.0;
    return priceValue * quantity;
  }
}

class OrderAddress {
  final String fullName;
  final String mobile;
  final String city;
  final String state;
  final String pincode;
  final String fullAddress;
  final double latitude;
  final double longitude;

  OrderAddress({
    required this.fullName,
    required this.mobile,
    required this.city,
    required this.state,
    required this.pincode,
    required this.fullAddress,
    required this.latitude,
    required this.longitude,
  });

  factory OrderAddress.fromJson(Map<String, dynamic> json) {
    return OrderAddress(
      fullName: json['fullName'],
      mobile: json['mobile'],
      city: json['city'],
      state: json['state'],
      pincode: json['pincode'],
      fullAddress: json['fullAddress'],
      latitude: json['latitude']?.toDouble() ?? 0.0,
      longitude: json['longitude']?.toDouble() ?? 0.0,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'fullName': fullName,
      'mobile': mobile,
      'city': city,
      'state': state,
      'pincode': pincode,
      'fullAddress': fullAddress,
      'latitude': latitude,
      'longitude': longitude,
    };
  }
}