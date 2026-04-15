class User {
  final String id;
  final String name;
  final String email;
  final String? mobile;
  final String role;
  final String? image;
  final List<Address> addresses;
  final bool isOnline;

  User({
    required this.id,
    required this.name,
    required this.email,
    this.mobile,
    required this.role,
    this.image,
    required this.addresses,
    required this.isOnline,
  });

  factory User.fromJson(Map<String, dynamic> json) {
    return User(
      id: json['_id'] ?? json['id'],
      name: json['name'],
      email: json['email'],
      mobile: json['mobile'],
      role: json['role'] ?? 'user',
      image: json['image'],
      addresses: (json['addresses'] as List<dynamic>?)
              ?.map((e) => Address.fromJson(e))
              .toList() ??
          [],
      isOnline: json['isOnline'] ?? false,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '_id': id,
      'name': name,
      'email': email,
      'mobile': mobile,
      'role': role,
      'image': image,
      'addresses': addresses.map((e) => e.toJson()).toList(),
      'isOnline': isOnline,
    };
  }
}

class Address {
  final String id;
  final String label;
  final String fullName;
  final String mobile;
  final String city;
  final String state;
  final String pincode;
  final String fullAddress;
  final double latitude;
  final double longitude;

  Address({
    required this.id,
    required this.label,
    required this.fullName,
    required this.mobile,
    required this.city,
    required this.state,
    required this.pincode,
    required this.fullAddress,
    required this.latitude,
    required this.longitude,
  });

  factory Address.fromJson(Map<String, dynamic> json) {
    return Address(
      id: json['_id'] ?? json['id'] ?? '',
      label: json['label'] ?? '',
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
      '_id': id,
      'label': label,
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