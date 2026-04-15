import 'package:hive/hive.dart';
import '../constants/app_constants.dart';

class CacheService {
  static final CacheService _instance = CacheService._internal();

  factory CacheService() => _instance;

  CacheService._internal();

  Future<void> init() async {
    await Hive.openBox(AppConstants.userBox);
    await Hive.openBox(AppConstants.cartBox);
    await Hive.openBox(AppConstants.productBox);
    await Hive.openBox(AppConstants.categoryBox);
  }

  Box _box(String name) => Hive.box(name);

  dynamic get(String boxName, String key) {
    final box = _box(boxName);
    return box.get(key);
  }

  Future<void> put(String boxName, String key, dynamic value) async {
    final box = _box(boxName);
    await box.put(key, value);
  }

  Future<void> delete(String boxName, String key) async {
    final box = _box(boxName);
    await box.delete(key);
  }

  Future<void> clear(String boxName) async {
    final box = _box(boxName);
    await box.clear();
  }
}
