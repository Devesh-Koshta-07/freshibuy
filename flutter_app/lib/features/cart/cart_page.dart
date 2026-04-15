import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/theme/app_theme.dart';
import '../../data/models/cart_item.dart';
import '../../data/providers.dart';
import '../checkout/checkout_page.dart';

class CartPage extends ConsumerWidget {
  const CartPage({super.key});

  double _priceOf(Map<String, dynamic> item) => double.tryParse('${item['price'] ?? 0}') ?? 0;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currency = NumberFormat.currency(locale: 'en_IN', symbol: '\u20B9', decimalDigits: 0);
    final cartItems = ref.watch(cartStateProvider);
    final totalItems = cartItems.fold<int>(0, (sum, item) => sum + ((item['quantity'] as int?) ?? 0));
    final subtotal = cartItems.fold<double>(
      0,
      (sum, item) => sum + (_priceOf(item) * ((item['quantity'] as int?) ?? 0)),
    );

    if (cartItems.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Container(
            padding: const EdgeInsets.all(28),
            decoration: AppTheme.glassPanel(opacity: 0.08, radius: 30),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.shopping_bag_outlined, size: 48, color: AppTheme.emberSoft),
                const SizedBox(height: 14),
                Text('Your cart is empty', style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 8),
                Text(
                  'Add a few products from the storefront and they will appear here with a cleaner grocery-style summary.',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
              ],
            ),
          ),
        ),
      );
    }

    return CustomScrollView(
      physics: const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics()),
      slivers: [
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
          sliver: SliverToBoxAdapter(
            child: Container(
              padding: const EdgeInsets.all(22),
              decoration: AppTheme.glassPanel(opacity: 0.1, radius: 30),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Shopping Cart', style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontSize: 34)),
                  const SizedBox(height: 10),
                  Text('Review your groceries before checkout.', style: Theme.of(context).textTheme.bodyMedium),
                  const SizedBox(height: 18),
                  Row(
                    children: [
                      Expanded(child: _SummaryPill(label: '$totalItems item${totalItems == 1 ? '' : 's'}', icon: Icons.inventory_2_outlined)),
                      const SizedBox(width: 12),
                      Expanded(child: _SummaryPill(label: currency.format(subtotal), icon: Icons.payments_outlined)),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 120),
          sliver: SliverList.separated(
            itemCount: cartItems.length + 1,
            separatorBuilder: (_, __) => const SizedBox(height: 14),
            itemBuilder: (context, index) {
              if (index == cartItems.length) {
                return Container(
                  padding: const EdgeInsets.all(22),
                  decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Order summary', style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 12),
                      _PriceRow(label: 'Subtotal', value: currency.format(subtotal)),
                      const SizedBox(height: 8),
                      _PriceRow(label: 'Estimated delivery', value: subtotal >= 600 ? 'Free' : currency.format(40)),
                      const SizedBox(height: 16),
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton(
                          onPressed: () async {
                            final cartService = ref.read(cartServiceProvider);
                            final state = ref.read(cartStateProvider);
                            final items = state
                                .map((item) => CartItem.fromJson(Map<String, dynamic>.from(item)))
                                .toList();
                            await cartService.syncCart(items);
                            if (!context.mounted) return;
                            Navigator.of(context).push(MaterialPageRoute(builder: (_) => const CheckoutPage()));
                          },
                          child: const Text('Proceed to checkout'),
                        ),
                      ),
                    ],
                  ),
                );
              }

              final item = cartItems[index];
              final imageUrl = '${item['image'] ?? ''}';
              final quantity = (item['quantity'] as int?) ?? 1;
              final price = _priceOf(item);
              final lineTotal = price * quantity;
              final name = '${item['name'] ?? item['productId']}';
              final unit = '${item['unit'] ?? 'item'}';
              final category = '${item['category'] ?? 'Fresh grocery'}';

              return Container(
                padding: const EdgeInsets.all(16),
                decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(22),
                      child: SizedBox(
                        height: 94,
                        width: 94,
                        child: imageUrl.isNotEmpty
                            ? CachedNetworkImage(
                                imageUrl: imageUrl,
                                fit: BoxFit.cover,
                                errorWidget: (context, _, __) => Container(
                                  color: Colors.white.withValues(alpha: 0.05),
                                  child: const Icon(Icons.image_not_supported_outlined),
                                ),
                              )
                            : Container(
                                color: Colors.white.withValues(alpha: 0.05),
                                child: const Icon(Icons.image_outlined),
                              ),
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.06),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(category, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                          ),
                          const SizedBox(height: 10),
                          Text(name, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppTheme.textPrimary)),
                          const SizedBox(height: 6),
                          Text('${currency.format(price)} / $unit', style: const TextStyle(color: AppTheme.textMuted, fontWeight: FontWeight.w600)),
                          const SizedBox(height: 12),
                          Row(
                            children: [
                              _QuantityButton(
                                icon: Icons.remove,
                                onTap: () {
                                  final updated = [...cartItems];
                                  final nextQty = quantity - 1;
                                  if (nextQty <= 0) {
                                    updated.removeAt(index);
                                  } else {
                                    updated[index] = {...item, 'quantity': nextQty};
                                  }
                                  ref.read(cartStateProvider.notifier).state = updated;
                                },
                              ),
                              Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 12),
                                child: Text('$quantity', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                              ),
                              _QuantityButton(
                                icon: Icons.add,
                                onTap: () {
                                  final updated = [...cartItems];
                                  updated[index] = {...item, 'quantity': quantity + 1};
                                  ref.read(cartStateProvider.notifier).state = updated;
                                },
                              ),
                              const Spacer(),
                              Text(currency.format(lineTotal), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
                            ],
                          ),
                          const SizedBox(height: 8),
                          TextButton.icon(
                            onPressed: () {
                              final updated = [...cartItems]..removeAt(index);
                              ref.read(cartStateProvider.notifier).state = updated;
                            },
                            icon: const Icon(Icons.delete_outline),
                            label: const Text('Remove'),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _SummaryPill extends StatelessWidget {
  final String label;
  final IconData icon;

  const _SummaryPill({required this.label, required this.icon});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        children: [
          Icon(icon, color: AppTheme.emberSoft, size: 18),
          const SizedBox(width: 8),
          Expanded(child: Text(label, style: const TextStyle(fontWeight: FontWeight.w700))),
        ],
      ),
    );
  }
}

class _PriceRow extends StatelessWidget {
  final String label;
  final String value;

  const _PriceRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(child: Text(label, style: Theme.of(context).textTheme.bodyMedium)),
        Text(value, style: const TextStyle(fontWeight: FontWeight.w800, color: AppTheme.textPrimary)),
      ],
    );
  }
}

class _QuantityButton extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;

  const _QuantityButton({required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        height: 34,
        width: 34,
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.06),
          borderRadius: BorderRadius.circular(14),
        ),
        child: Icon(icon, size: 18),
      ),
    );
  }
}