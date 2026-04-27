import 'package:flutter/foundation.dart';

class AppConstants {
  static String get apiBaseUrl {
    const override = String.fromEnvironment('API_BASE_URL', defaultValue: '');
    if (override.isNotEmpty) return override;

    if (kIsWeb) {
      final base = Uri.base;
      final scheme = base.scheme.isEmpty ? 'http' : base.scheme;
      final host = base.host.isEmpty ? 'localhost' : base.host;
      return '$scheme://$host:3000';
    }

    final localHost = defaultTargetPlatform == TargetPlatform.android ? '10.0.2.2' : 'localhost';
    return 'http://$localHost:3000';
  }

  static String get socketUrl {
    const override = String.fromEnvironment('SOCKET_URL', defaultValue: '');
    if (override.isNotEmpty) return override;

    if (kIsWeb) {
      final base = Uri.base;
      final scheme = base.scheme.isEmpty ? 'http' : base.scheme;
      final host = base.host.isEmpty ? 'localhost' : base.host;
      return '$scheme://$host:5000';
    }

    final localHost = defaultTargetPlatform == TargetPlatform.android ? '10.0.2.2' : 'localhost';
    return 'http://$localHost:5000';
  }

  static String get mlUrl {
    const override = String.fromEnvironment('ML_URL', defaultValue: '');
    if (override.isNotEmpty) return override;

    if (kIsWeb) {
      final base = Uri.base;
      final scheme = base.scheme.isEmpty ? 'http' : base.scheme;
      final host = base.host.isEmpty ? 'localhost' : base.host;
      return '$scheme://$host:8000';
    }

    final localHost = defaultTargetPlatform == TargetPlatform.android ? '10.0.2.2' : 'localhost';
    return 'http://$localHost:8000';
  }

  static const String appName = 'FRESHIBY';
  static const String userBox = 'user_box';
  static const String cartBox = 'cart_box';
  static const String productBox = 'product_box';
  static const String categoryBox = 'category_box';
}