import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/theme/app_theme.dart';
import '../../data/models/order.dart';
import '../../data/providers.dart';

class OrderTrackingPage extends ConsumerStatefulWidget {
  final String? groupId;
  final bool showScaffold;

  const OrderTrackingPage({
    super.key,
    this.groupId,
    this.showScaffold = true,
  });

  @override
  ConsumerState<OrderTrackingPage> createState() => _OrderTrackingPageState();
}

class _OrderTrackingPageState extends ConsumerState<OrderTrackingPage> {
  bool _loading = false;
  String? _error;
  Order? _order;

  @override
  void initState() {
    super.initState();
    _loadOrder();

    ref.read(socketServiceProvider).on('user:orders:refresh', (_) {
      _loadOrder();
    });
  }

  @override
  void dispose() {
    ref.read(socketServiceProvider).off('user:orders:refresh');
    super.dispose();
  }

  Future<void> _loadOrder() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final orderService = ref.read(orderServiceProvider);
      if (widget.groupId != null && widget.groupId!.isNotEmpty) {
        _order = await orderService.fetchOrder(widget.groupId!);
      } else {
        final orders = await orderService.fetchOrders(all: true);
        _order = orders.isNotEmpty ? orders.first : null;
      }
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

  Widget _statusStep(String label, bool done, bool current) {
    final color = done || current ? AppTheme.mint : AppTheme.textMuted;
    return Row(
      children: [
        Icon(current ? Icons.location_on_rounded : (done ? Icons.check_circle : Icons.radio_button_unchecked), color: color),
        const SizedBox(width: 10),
        Text(
          label,
          style: TextStyle(color: color, fontWeight: current ? FontWeight.w800 : FontWeight.w600),
        ),
      ],
    );
  }

  Widget _buildContent(BuildContext context) {
    final currency = NumberFormat.currency(locale: 'en_IN', symbol: '\u20B9', decimalDigits: 0);

    if (_loading && _order == null) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_error != null && _order == null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Container(
            padding: const EdgeInsets.all(24),
            decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.route_outlined, size: 44, color: AppTheme.emberSoft),
                const SizedBox(height: 12),
                Text('Tracking unavailable', style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 8),
                Text(_error!, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodyMedium),
              ],
            ),
          ),
        ),
      );
    }

    if (_order == null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Container(
            padding: const EdgeInsets.all(26),
            decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.delivery_dining_outlined, size: 44, color: AppTheme.emberSoft),
                const SizedBox(height: 14),
                Text('No active delivery yet', style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 8),
                Text(
                  'Once you place an order, the latest delivery progress will appear here automatically.',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
              ],
            ),
          ),
        ),
      );
    }

    final status = _order!.status.toLowerCase();
    const steps = ['pending', 'accepted', 'preparing', 'dispatched', 'delivered'];
    final currentIndex = steps.contains(status) ? steps.indexOf(status) : 0;

    return RefreshIndicator(
      onRefresh: _loadOrder,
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
                    Text('Live Tracking', style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontSize: 34)),
                    const SizedBox(height: 10),
                    Text('Order #${_order!.groupId ?? _order!.id}', style: Theme.of(context).textTheme.titleMedium?.copyWith(color: AppTheme.emberSoft)),
                    const SizedBox(height: 10),
                    Text('Current status: ${_order!.status}', style: Theme.of(context).textTheme.bodyMedium),
                  ],
                ),
              ),
            ),
          ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 120),
            sliver: SliverList(
              delegate: SliverChildListDelegate([
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Delivery progress', style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 16),
                      for (final step in steps) ...[
                        _statusStep(
                          step,
                          steps.indexOf(step) < currentIndex,
                          steps.indexOf(step) == currentIndex,
                        ),
                        if (step != steps.last) const SizedBox(height: 12),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Delivery address', style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 10),
                      Text(_order!.address.fullName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                      const SizedBox(height: 6),
                      Text(_order!.address.fullAddress, style: Theme.of(context).textTheme.bodyMedium),
                      const SizedBox(height: 4),
                      Text('${_order!.address.city}, ${_order!.address.state} - ${_order!.address.pincode}', style: Theme.of(context).textTheme.bodyMedium),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Items in this order', style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 14),
                      ..._order!.items.map((item) {
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: Row(
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(18),
                                child: SizedBox(
                                  height: 58,
                                  width: 58,
                                  child: CachedNetworkImage(
                                    imageUrl: item.image,
                                    fit: BoxFit.cover,
                                    errorWidget: (context, _, __) => Container(
                                      color: Colors.white.withValues(alpha: 0.05),
                                      child: const Icon(Icons.image_not_supported_outlined),
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(item.name, style: const TextStyle(fontWeight: FontWeight.w800, color: AppTheme.textPrimary)),
                                    const SizedBox(height: 4),
                                    Text('${item.quantity} x ${currency.format(double.tryParse(item.price) ?? 0)}', style: Theme.of(context).textTheme.bodyMedium),
                                  ],
                                ),
                              ),
                              Text(currency.format(item.itemTotal), style: const TextStyle(fontWeight: FontWeight.w800)),
                            ],
                          ),
                        );
                      }),
                    ],
                  ),
                ),
              ]),
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final content = DecoratedBox(
      decoration: AppTheme.glowBackground(),
      child: _buildContent(context),
    );

    if (!widget.showScaffold) {
      return content;
    }

    return Scaffold(
      backgroundColor: AppTheme.pine,
      appBar: AppBar(title: const Text('Order Tracking')),
      body: content,
    );
  }
}