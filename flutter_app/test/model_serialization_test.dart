import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_app/data/models/grocery.dart';

void main() {
  test('Grocery fromJson and toJson should be consistent', () {
    final json = {
      '_id': '123',
      'name': 'Tomatoes',
      'category': 'vegetables',
      'price': '30',
      'unit': 'kg',
      'image': 'https://example.com/tomato.jpg',
      'imageUrls': ['https://example.com/tomato.jpg', 'https://example.com/tomato2.jpg'],
      'stock': 100,
      'isActive': true,
    };

    final model = Grocery.fromJson(json);

    expect(model.id, '123');
    expect(model.name, 'Tomatoes');
    expect(model.category, 'vegetables');
    expect(model.price, '30');
    expect(model.unit, 'kg');
    expect(model.image, 'https://example.com/tomato.jpg');
    expect(model.imageUrls.length, 2);
    expect(model.stock, 100);
    expect(model.isActive, true);

    final output = model.toJson();
    expect(output['_id'], '123');
    expect(output['name'], 'Tomatoes');
    expect(output['category'], 'vegetables');
    expect(output['stock'], 100);
  });
}
