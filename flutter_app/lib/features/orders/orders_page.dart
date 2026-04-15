import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/theme/app_theme.dart';
import '../../data/models/order.dart';
import '../../data/providers.dart';
import '../tracking/order_tracking_page.dart';

class OrdersPage extends ConsumerStatefulWidget {
  const OrdersPage({super.key});

  @override
  ConsumerState<OrdersPage> createState() => _OrdersPageState();
}

class _OrdersPageState extends ConsumerState<OrdersPage> {
  final _currency = NumberFormat.currency(locale: 'en_IN', symbol: '\u20B9', decimalDigits: 0);
  bool _loading = false;
  String? _error;
  List<Order> _orders = [];

  @override
  void initState() {
    super.initState();
    _loadOrders();

    final socketService = ref.read(socketServiceProvider);
    socketService.on('user:orders:refresh', (_) {
      _loadOrders();
    });
  }

  @override
  void dispose() {
    ref.read(socketServiceProvider).off('user:orders:refresh');
    super.dispose();
  }

  Future<void> _loadOrders() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final orderService = ref.read(orderServiceProvider);
      _orders = await orderService.fetchOrders(all: true);
    } catch (e) {
      _error = e.toString().replaceFirst('Exception: ', '').replaceFirst('ApiError: ', '');
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  Color _statusColor(String status) {
    return {
          'pending': const Color(0xFFFFB15A),
          'accepted': const Color(0xFF74C0FF),
          'preparing': const Color(0xFFC39BFF),
          'dispatched': const Color(0xFF6FE6C9),
          'delivered': const Color(0xFF96F0B8),
          'cancelled': const Color(0xFFFF8A80),
        }[status.toLowerCase()] ??
        AppTheme.textMuted;
  }

  @override
  Widget build(BuildContext context) {
    if (_loading && _orders.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_error != null && _orders.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Container(
            padding: const EdgeInsets.all(24),
            decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.receipt_long_outlined, color: AppTheme.emberSoft, size: 42),
                const SizedBox(height: 12),
                Text('Could not load orders', style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 8),
                Text(_error!, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodyMedium),
                const SizedBox(height: 16),
                ElevatedButton(onPressed: _loadOrders, child: const Text('Retry')),
              ],
            ),
          ),
        ),
      );
    }

    if (_orders.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Container(
            padding: const EdgeInsets.all(28),
            decoration: AppTheme.glassPanel(opacity: 0.08, radius: 30),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.inventory_2_outlined, size: 46, color: AppTheme.emberSoft),
                const SizedBox(height: 14),
                Text('No orders yet', style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 8),
                Text(
                  'Your placed orders will appear here with status, totals, and quick tracking access.',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
              ],
            ),
          ),
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _loadOrders,
      child: CustomScrollView(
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
                    Text('Your Orders', style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontSize: 34)),
                    const SizedBox(height: 10),
                    Text('Track every order group, store total, and current delivery status.', style: Theme.of(context).textTheme.bodyMedium),
                  ],
                ),
              ),
            ),
          ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 120),
            sliver: SliverList.separated(
              itemCount: _orders.length,
              separatorBuilder: (_, __) => const SizedBox(height: 14),
              itemBuilder: (context, index) {
                final order = _orders[index];
                final statusColor = _statusColor(order.status);
                final placedAt = order.createdAt != null
                    ? DateFormat('dd MMM, hh:mm a').format(order.createdAt!.toLocal())
                    : 'Recently';

                return InkWell(
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => OrderTrackingPage(groupId: order.groupId ?? order.id),
                    ),
                  ),
                  borderRadius: BorderRadius.circular(28),
                  child: Container(
                    padding: const EdgeInsets.all(18),
                    decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                'Order #${order.groupId ?? order.id}',
                                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                              decoration: BoxDecoration(
                                color: statusColor.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                order.status.toUpperCase(),
                                style: TextStyle(color: statusColor, fontWeight: FontWeight.w800, fontSize: 11),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Text('${order.items.length} item(s)  |  ${_currency.format(order.totalAmount)}', style: Theme.of(context).textTheme.bodyMedium),
                        const SizedBox(height: 6),
                        Text('Placed on $placedAt', style: Theme.of(context).textTheme.bodyMedium),
                        const SizedBox(height: 14),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: order.items.take(3).map((item) {
                            return Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.05),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(item.name, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                            );
                          }).toList(),
                        ),
                        const SizedBox(height: 14),
                        Row(
                          children: [
                            const Icon(Icons.route_outlined, size: 18, color: AppTheme.emberSoft),
                            const SizedBox(width: 8),
                            Text('Tap to open live tracking', style: Theme.of(context).textTheme.bodyMedium),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}