import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/theme/app_theme.dart';
import '../../data/providers.dart';

class CheckoutPage extends ConsumerStatefulWidget {
  const CheckoutPage({super.key});

  @override
  ConsumerState<CheckoutPage> createState() => _CheckoutPageState();
}

class _CheckoutPageState extends ConsumerState<CheckoutPage> {
  final _currency = NumberFormat.currency(locale: 'en_IN', symbol: '\u20B9', decimalDigits: 0);
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _mobileController = TextEditingController();
  final _addressController = TextEditingController();
  final _cityController = TextEditingController();
  final _stateController = TextEditingController();
  final _pincodeController = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _nameController.dispose();
    _mobileController.dispose();
    _addressController.dispose();
    _cityController.dispose();
    _stateController.dispose();
    _pincodeController.dispose();
    super.dispose();
  }

  Future<void> _placeOrder() async {
    if (!_formKey.currentState!.validate()) return;
    final cart = ref.read(cartStateProvider);
    if (cart.isEmpty) {
      setState(() {
        _error = 'Your cart is empty';
      });
      return;
    }

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final orderService = ref.read(orderServiceProvider);
      final items = cart
          .map((item) => {
                'productId': item['productId'],
                'quantity': item['quantity'],
              })
          .toList();

      final address = {
        'fullName': _nameController.text.trim(),
        'mobile': _mobileController.text.trim(),
        'city': _cityController.text.trim(),
        'state': _stateController.text.trim(),
        'pincode': _pincodeController.text.trim(),
        'fullAddress': _addressController.text.trim(),
        'latitude': 0,
        'longitude': 0,
      };

      await orderService.placeOrder(items: items, paymentMethod: 'cod', address: address);
      ref.read(cartStateProvider.notifier).state = [];

      if (!mounted) return;
      Navigator.of(context).pop();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Order placed successfully')),
      );
    } catch (e) {
      setState(() {
        _error = e.toString().replaceFirst('Exception: ', '').replaceFirst('ApiError: ', '');
      });
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  double _priceOf(Map<String, dynamic> item) => double.tryParse('${item['price'] ?? 0}') ?? 0;

  @override
  Widget build(BuildContext context) {
    final cart = ref.watch(cartStateProvider);
    final totalItems = cart.fold<int>(0, (sum, item) => sum + ((item['quantity'] as int?) ?? 0));
    final subtotal = cart.fold<double>(0, (sum, item) => sum + (_priceOf(item) * ((item['quantity'] as int?) ?? 0)));
    final delivery = subtotal >= 600 ? 0.0 : 40.0;

    return Scaffold(
      backgroundColor: AppTheme.pine,
      appBar: AppBar(title: const Text('Checkout')),
      body: DecoratedBox(
        decoration: AppTheme.glowBackground(),
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  padding: const EdgeInsets.all(22),
                  decoration: AppTheme.glassPanel(opacity: 0.1, radius: 30),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Secure checkout', style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontSize: 34)),
                      const SizedBox(height: 10),
                      Text('Finish your order with delivery details and a quick summary before placing it.', style: Theme.of(context).textTheme.bodyMedium),
                      const SizedBox(height: 18),
                      Text('Order summary', style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 12),
                      ...cart.map((item) {
                        final qty = (item['quantity'] as int?) ?? 0;
                        final name = '${item['name'] ?? item['productId']}';
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Row(
                            children: [
                              Expanded(child: Text('$name x $qty', style: Theme.of(context).textTheme.bodyMedium)),
                              Text(_currency.format(_priceOf(item) * qty), style: const TextStyle(fontWeight: FontWeight.w800)),
                            ],
                          ),
                        );
                      }),
                      const SizedBox(height: 8),
                      _CheckoutRow(label: 'Items', value: '$totalItems'),
                      const SizedBox(height: 6),
                      _CheckoutRow(label: 'Delivery', value: delivery == 0 ? 'Free' : _currency.format(delivery)),
                      const SizedBox(height: 6),
                      _CheckoutRow(label: 'Total', value: _currency.format(subtotal + delivery), emphasized: true),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(22),
                  decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Delivery details', style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 16),
                      TextFormField(controller: _nameController, decoration: const InputDecoration(labelText: 'Full name'), validator: (v) => (v?.isEmpty ?? true) ? 'Required' : null),
                      const SizedBox(height: 12),
                      TextFormField(controller: _mobileController, decoration: const InputDecoration(labelText: 'Mobile number'), keyboardType: TextInputType.phone, validator: (v) => (v?.length ?? 0) < 10 ? 'Enter a valid mobile number' : null),
                      const SizedBox(height: 12),
                      TextFormField(controller: _addressController, decoration: const InputDecoration(labelText: 'Full address'), validator: (v) => (v?.isEmpty ?? true) ? 'Required' : null),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(child: TextFormField(controller: _cityController, decoration: const InputDecoration(labelText: 'City'), validator: (v) => (v?.isEmpty ?? true) ? 'Required' : null)),
                          const SizedBox(width: 12),
                          Expanded(child: TextFormField(controller: _stateController, decoration: const InputDecoration(labelText: 'State'), validator: (v) => (v?.isEmpty ?? true) ? 'Required' : null)),
                        ],
                      ),
                      const SizedBox(height: 12),
                      TextFormField(controller: _pincodeController, decoration: const InputDecoration(labelText: 'Pincode'), keyboardType: TextInputType.number, validator: (v) => (v?.length ?? 0) < 4 ? 'Required' : null),
                    ],
                  ),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppTheme.danger.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppTheme.danger.withValues(alpha: 0.18)),
                    ),
                    child: Text(_error!, style: const TextStyle(color: Color(0xFFFFCEC8), fontWeight: FontWeight.w700)),
                  ),
                ],
                const SizedBox(height: 16),
                ElevatedButton(
                  onPressed: _loading ? null : _placeOrder,
                  child: _loading
                      ? const SizedBox(height: 22, width: 22, child: CircularProgressIndicator(strokeWidth: 2.2))
                      : const Text('Place order'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _CheckoutRow extends StatelessWidget {
  final String label;
  final String value;
  final bool emphasized;

  const _CheckoutRow({required this.label, required this.value, this.emphasized = false});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(child: Text(label, style: Theme.of(context).textTheme.bodyMedium)),
        Text(
          value,
          style: TextStyle(
            color: AppTheme.textPrimary,
            fontWeight: emphasized ? FontWeight.w900 : FontWeight.w700,
            fontSize: emphasized ? 18 : 14,
          ),
        ),
      ],
    );
  }
}