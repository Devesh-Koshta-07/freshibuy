import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/theme/app_theme.dart';
import '../../data/models/grocery.dart';
import '../../data/providers.dart';
import '../cart/cart_page.dart';
import '../orders/orders_page.dart';
import '../profile/profile_page.dart';
import '../tracking/order_tracking_page.dart';
import '../auth/login_page.dart';

class HomePage extends ConsumerStatefulWidget {
  const HomePage({super.key});

  @override
  ConsumerState<HomePage> createState() => _HomePageState();
}

class _HomePageState extends ConsumerState<HomePage> {
  final _currency = NumberFormat.currency(locale: 'en_IN', symbol: '\u20B9', decimalDigits: 0);
  final _searchController = TextEditingController();

  int _selectedIndex = 0;
  bool _isLoading = true;
  bool _isLoadingMore = false;
  String? _error;
  List<String> _categories = [];
  List<Grocery> _groceries = [];
  String? _nextCursor;
  String? _selectedCategory;

  @override
  void initState() {
    super.initState();
    _loadInitial();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadInitial() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });

    try {
      final productService = ref.read(productServiceProvider);
      final homepageData = await productService.fetchHomepageData();
      final cats = (homepageData['categories'] as List<dynamic>?) ?? [];
      final productPage = await productService.fetchProducts(limit: 24, sort: 'relevance');

      if (!mounted) return;
      setState(() {
        _categories = cats
            .map((e) => (e as Map<String, dynamic>)['name'] as String)
            .toList();
        _groceries = List<Grocery>.from(productPage['items'] as List<Grocery>);
        _nextCursor = productPage['nextCursor'] as String?;
        _selectedCategory = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = _formatError(e);
      });
    } finally {
      if (mounted) {
        setState(() {
          _isLoading = false;
        });
      }
    }
  }

  Future<void> _applyCategory(String? category) async {
    setState(() {
      _selectedCategory = category;
      _isLoading = true;
      _error = null;
    });

    try {
      final productService = ref.read(productServiceProvider);
      final result = await productService.fetchProducts(
        category: category,
        limit: 24,
        sort: 'relevance',
      );
      if (!mounted) return;
      setState(() {
        _groceries = List<Grocery>.from(result['items'] as List<Grocery>);
        _nextCursor = result['nextCursor'] as String?;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = _formatError(e);
      });
    } finally {
      if (mounted) {
        setState(() {
          _isLoading = false;
        });
      }
    }
  }

  Future<void> _loadMore() async {
    if (_nextCursor == null || _isLoadingMore || _selectedCategory != null) return;
    setState(() {
      _isLoadingMore = true;
    });

    try {
      final productService = ref.read(productServiceProvider);
      final page = await productService.fetchProducts(limit: 24, cursor: _nextCursor, sort: 'relevance');
      if (!mounted) return;
      setState(() {
        _groceries = [..._groceries, ...List<Grocery>.from(page['items'] as List<Grocery>)];
        _nextCursor = page['nextCursor'] as String?;
      });
    } catch (_) {
      // ignore background pagination issues
    } finally {
      if (mounted) {
        setState(() {
          _isLoadingMore = false;
        });
      }
    }
  }

  String _formatError(Object error) {
    final raw = error.toString();
    return raw.replaceFirst('Exception: ', '').replaceFirst('ApiError: ', '');
  }

  double _priceFor(Grocery product) {
    return product.discountedPrice > 0 ? product.discountedPrice : (double.tryParse(product.price) ?? 0);
  }

  String _money(num value) => _currency.format(value);

  List<Grocery> _filteredGroceries() {
    final query = _searchController.text.trim().toLowerCase();
    if (query.isEmpty) return _groceries;
    return _groceries.where((product) {
      return product.name.toLowerCase().contains(query) ||
          product.category.toLowerCase().contains(query);
    }).toList();
  }

  void _authGatedNav(int index) {
    final user = ref.read(authStateProvider);
    if (user == null) {
      Navigator.of(context).push(
        MaterialPageRoute(builder: (_) => const LoginPage()),
      );
      return;
    }
    setState(() => _selectedIndex = index);
  }

  void _addToCart(Grocery product) {
    // Gate behind login — if user is not authenticated, redirect to login
    final user = ref.read(authStateProvider);
    if (user == null) {
      Navigator.of(context).push(
        MaterialPageRoute(builder: (_) => const LoginPage()),
      );
      return;
    }

    final cartNotifier = ref.read(cartStateProvider.notifier);
    final existing = List<Map<String, dynamic>>.from(ref.read(cartStateProvider));
    final index = existing.indexWhere((item) => item['productId'] == product.id);

    if (index >= 0) {
      existing[index] = {
        ...existing[index],
        'quantity': (existing[index]['quantity'] as int? ?? 0) + 1,
      };
    } else {
      existing.add({
        'productId': product.id,
        'quantity': 1,
        'name': product.name,
        'price': product.price,
        'unit': product.unit,
        'image': product.image,
        'category': product.category,
        'rating': product.rating,
        'stock': product.stock,
      });
    }

    cartNotifier.state = existing;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('${product.name} added to cart')),
    );
  }

  Widget _buildHomeTab() {
    final theme = Theme.of(context);
    final filteredGroceries = _filteredGroceries();
    final user = ref.watch(authStateProvider);
    final userName = (user?['name'] ?? user?['username'] ?? 'Shopper').toString();
    final greetingName = userName.trim().split(' ').first;
    final width = MediaQuery.of(context).size.width;
    final crossAxisCount = width >= 1180 ? 4 : width >= 760 ? 3 : 2;

    if (_isLoading && _groceries.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }

    return RefreshIndicator(
      onRefresh: _loadInitial,
      child: CustomScrollView(
        physics: const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics()),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
            sliver: SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.all(20),
                    decoration: AppTheme.glassPanel(opacity: 0.11, radius: 30),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                              decoration: BoxDecoration(
                                color: AppTheme.ember,
                                borderRadius: BorderRadius.circular(18),
                              ),
                              child: const Text(
                                'FRESHIBY',
                                style: TextStyle(
                                  color: AppTheme.textPrimary,
                                  fontWeight: FontWeight.w900,
                                  fontSize: 20,
                                  letterSpacing: -0.6,
                                ),
                              ),
                            ),
                            const Spacer(),
                            CircleAvatar(
                              radius: 22,
                              backgroundColor: Colors.white.withValues(alpha: 0.08),
                              child: Text(
                                greetingName.isNotEmpty ? greetingName[0].toUpperCase() : 'F',
                                style: const TextStyle(fontWeight: FontWeight.w800),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 18),
                        Text(
                          'Hello, $greetingName',
                          style: theme.textTheme.bodyMedium?.copyWith(color: AppTheme.emberSoft, fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          'Fresh groceries, premium feel, and quick delivery.',
                          style: theme.textTheme.headlineMedium?.copyWith(fontSize: 34),
                        ),
                        const SizedBox(height: 10),
                        Text(
                          'Browse local stores, find highly rated products, and add them to cart in one smooth flow.',
                          style: theme.textTheme.bodyMedium,
                        ),
                        const SizedBox(height: 18),
                        TextField(
                          controller: _searchController,
                          onChanged: (_) => setState(() {}),
                          decoration: const InputDecoration(
                            hintText: 'Search groceries, fruits, dairy, brands...',
                            prefixIcon: Icon(Icons.search_rounded),
                          ),
                        ),
                        const SizedBox(height: 18),
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(18),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(26),
                            gradient: const LinearGradient(
                              colors: [Color(0x22FF7A00), Color(0x2296F0B8)],
                              begin: Alignment.topLeft,
                              end: Alignment.bottomRight,
                            ),
                            border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'Delivery in 8 minutes',
                                      style: theme.textTheme.titleMedium?.copyWith(color: AppTheme.mint),
                                    ),
                                    const SizedBox(height: 8),
                                    Text(
                                      'Seasonal picks, store-backed inventory, and a storefront that now matches Freshiby.',
                                      style: theme.textTheme.bodyMedium,
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 12),
                              Container(
                                padding: const EdgeInsets.all(14),
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.07),
                                  borderRadius: BorderRadius.circular(20),
                                ),
                                child: const Icon(Icons.local_shipping_outlined, color: AppTheme.emberSoft),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  Text(
                    'Browse by category',
                    style: theme.textTheme.titleLarge,
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    height: 46,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(right: 10),
                          child: ChoiceChip(
                            selected: _selectedCategory == null,
                            label: const Text('All'),
                            onSelected: (_) => _applyCategory(null),
                          ),
                        ),
                        ..._categories.map(
                          (category) => Padding(
                            padding: const EdgeInsets.only(right: 10),
                            child: ChoiceChip(
                              selected: _selectedCategory == category,
                              label: Text(category),
                              onSelected: (_) => _applyCategory(category),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  Row(
                    children: [
                      Text(
                        _selectedCategory ?? 'Recommended for you',
                        style: theme.textTheme.titleLarge,
                      ),
                      const Spacer(),
                      Text(
                        '${filteredGroceries.length} items',
                        style: theme.textTheme.bodyMedium,
                      ),
                    ],
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 14),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: AppTheme.danger.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(color: AppTheme.danger.withValues(alpha: 0.18)),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.error_outline, color: Color(0xFFFFCEC8)),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Text(
                              _error!,
                              style: const TextStyle(color: Color(0xFFFFCEC8), fontWeight: FontWeight.w600),
                            ),
                          ),
                          TextButton(
                            onPressed: _loadInitial,
                            child: const Text('Retry'),
                          ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),          if (filteredGroceries.isEmpty)
            SliverFillRemaining(
              hasScrollBody: false,
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Container(
                    padding: const EdgeInsets.all(24),
                    decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.search_off_rounded, size: 42, color: AppTheme.emberSoft),
                        const SizedBox(height: 14),
                        Text(
                          'No groceries matched your search.',
                          style: theme.textTheme.titleLarge,
                        ),
                        const SizedBox(height: 8),
                        Text(
                          'Try a different search term or clear the active category filter.',
                          textAlign: TextAlign.center,
                          style: theme.textTheme.bodyMedium,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 120),
              sliver: SliverGrid(
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: crossAxisCount,
                  mainAxisSpacing: 16,
                  crossAxisSpacing: 16,
                  childAspectRatio: 0.64,
                ),
                delegate: SliverChildBuilderDelegate(
                  (context, index) {
                    final item = filteredGroceries[index];
                    if (index == filteredGroceries.length - 1 && _nextCursor != null) {
                      _loadMore();
                    }
                    return _ProductCard(
                      product: item,
                      priceLabel: _money(_priceFor(item)),
                      onTap: () {
                        Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => ProductDetailPage(product: item),
                          ),
                        );
                      },
                      onAdd: () => _addToCart(item),
                    );
                  },
                  childCount: filteredGroceries.length,
                ),
              ),
            ),
          if (_isLoadingMore)
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.only(bottom: 120),
                child: Center(child: CircularProgressIndicator()),
              ),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final cartCount = ref.watch(cartStateProvider).fold<int>(
          0,
          (sum, item) => sum + ((item['quantity'] as int?) ?? 0),
        );

    return Scaffold(
      backgroundColor: AppTheme.pine,
      body: DecoratedBox(
        decoration: AppTheme.glowBackground(),
        child: SafeArea(
          child: IndexedStack(
            index: _selectedIndex,
            children: [
              _buildHomeTab(),
              const CartPage(),
              const OrdersPage(),
              const OrderTrackingPage(showScaffold: false),
              const ProfilePage(),
            ],
          ),
        ),
      ),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Container(
          margin: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
          decoration: AppTheme.glassPanel(opacity: 0.1, radius: 28),
          child: Row(
            children: [
              _NavItem(
                selected: _selectedIndex == 0,
                icon: Icons.home_rounded,
                label: 'Home',
                onTap: () => setState(() => _selectedIndex = 0),
              ),
              _NavItem(
                selected: _selectedIndex == 1,
                icon: Icons.shopping_bag_outlined,
                label: 'Cart',
                badgeCount: cartCount,
                onTap: () => _authGatedNav(1),
              ),
              _NavItem(
                selected: _selectedIndex == 2,
                icon: Icons.receipt_long_outlined,
                label: 'Orders',
                onTap: () => _authGatedNav(2),
              ),
              _NavItem(
                selected: _selectedIndex == 3,
                icon: Icons.delivery_dining_rounded,
                label: 'Track',
                onTap: () => _authGatedNav(3),
              ),
              _NavItem(
                selected: _selectedIndex == 4,
                icon: Icons.person_outline_rounded,
                label: 'Profile',
                onTap: () => _authGatedNav(4),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class ProductDetailPage extends ConsumerWidget {
  final Grocery product;

  const ProductDetailPage({super.key, required this.product});

  double get _price => product.discountedPrice > 0 ? product.discountedPrice : (double.tryParse(product.price) ?? 0);

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currency = NumberFormat.currency(locale: 'en_IN', symbol: '\u20B9', decimalDigits: 0);
    final imageUrl = product.imageUrls.isNotEmpty ? product.imageUrls.first : product.image;

    return Scaffold(
      backgroundColor: AppTheme.pine,
      appBar: AppBar(title: Text(product.name)),
      body: DecoratedBox(
        decoration: AppTheme.glowBackground(),
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(32),
                child: AspectRatio(
                  aspectRatio: 1,
                  child: CachedNetworkImage(
                    imageUrl: imageUrl,
                    fit: BoxFit.cover,
                    placeholder: (context, _) => const Center(child: CircularProgressIndicator()),
                    errorWidget: (context, _, _) => Container(
                      color: Colors.white.withValues(alpha: 0.05),
                      child: const Icon(Icons.broken_image_outlined, size: 48),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 18),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  _DetailChip(label: product.category),
                  _DetailChip(label: product.stock != null && product.stock! > 0 ? 'In stock' : 'Limited stock'),
                  if ((product.rating ?? 0) > 0) _DetailChip(label: '${product.rating!.toStringAsFixed(1)} rating'),
                ],
              ),
              const SizedBox(height: 16),
              Text(
                product.name,
                style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontSize: 34),
              ),
              const SizedBox(height: 10),
              Text(
                '${currency.format(_price)} / ${product.unit}',
                style: const TextStyle(
                  color: AppTheme.mint,
                  fontWeight: FontWeight.w800,
                  fontSize: 26,
                ),
              ),
              const SizedBox(height: 16),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(18),
                decoration: AppTheme.glassPanel(opacity: 0.08, radius: 26),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Why shoppers pick this',
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    const SizedBox(height: 10),
                    Text(
                      'Freshiby surfaces clean product imagery, clear pricing, category context, and stock visibility so shopping feels fast and trustworthy.',
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  onPressed: () {
                    // Gate behind login
                    final user = ref.read(authStateProvider);
                    if (user == null) {
                      Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const LoginPage()),
                      );
                      return;
                    }

                    final cartNotifier = ref.read(cartStateProvider.notifier);
                    final existing = List<Map<String, dynamic>>.from(ref.read(cartStateProvider));
                    final index = existing.indexWhere((item) => item['productId'] == product.id);
                    if (index >= 0) {
                      existing[index] = {
                        ...existing[index],
                        'quantity': (existing[index]['quantity'] as int? ?? 0) + 1,
                      };
                    } else {
                      existing.add({
                        'productId': product.id,
                        'quantity': 1,
                        'name': product.name,
                        'price': product.price,
                        'unit': product.unit,
                        'image': product.image,
                        'category': product.category,
                        'rating': product.rating,
                        'stock': product.stock,
                      });
                    }
                    cartNotifier.state = existing;
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Added to cart')),
                    );
                  },
                  icon: const Icon(Icons.shopping_bag_outlined),
                  label: const Text('Add to cart'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ProductCard extends StatelessWidget {
  final Grocery product;
  final String priceLabel;
  final VoidCallback onTap;
  final VoidCallback onAdd;

  const _ProductCard({
    required this.product,
    required this.priceLabel,
    required this.onTap,
    required this.onAdd,
  });

  @override
  Widget build(BuildContext context) {
    final imageUrl = product.imageUrls.isNotEmpty ? product.imageUrls.first : product.image;
    final stock = product.stock ?? 0;

    return GestureDetector(
      onTap: onTap,
      child: Container(
        decoration: AppTheme.glassPanel(opacity: 0.08, radius: 28),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Stack(
                children: [
                  Positioned.fill(
                    child: ClipRRect(
                      borderRadius: const BorderRadius.only(
                        topLeft: Radius.circular(28),
                        topRight: Radius.circular(28),
                      ),
                      child: CachedNetworkImage(
                        imageUrl: imageUrl,
                        fit: BoxFit.cover,
                        placeholder: (context, _) => const Center(child: CircularProgressIndicator()),
                        errorWidget: (context, _, _) => Container(
                          color: Colors.white.withValues(alpha: 0.04),
                          child: const Icon(Icons.broken_image_outlined),
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    left: 12,
                    top: 12,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                      decoration: BoxDecoration(
                        color: AppTheme.pine.withValues(alpha: 0.8),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        product.category,
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                      ),
                    ),
                  ),
                  if ((product.discountPercent ?? 0) > 0)
                    Positioned(
                      right: 12,
                      top: 12,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                        decoration: BoxDecoration(
                          color: AppTheme.ember.withValues(alpha: 0.92),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          '${product.discountPercent!.round()}% off',
                          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    product.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: AppTheme.textPrimary),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      const Icon(Icons.star_rounded, size: 17, color: AppTheme.emberSoft),
                      const SizedBox(width: 4),
                      Text(
                        (product.rating ?? 4.6).toStringAsFixed(1),
                        style: const TextStyle(color: AppTheme.textPrimary, fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          stock > 0 ? '$stock in stock' : 'Out of stock',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: stock > 0 ? AppTheme.textMuted : AppTheme.danger,
                            fontWeight: FontWeight.w600,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              priceLabel,
                              style: const TextStyle(
                                color: AppTheme.textPrimary,
                                fontSize: 18,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                            Text(
                              'per ${product.unit}',
                              style: const TextStyle(color: AppTheme.textMuted, fontSize: 12),
                            ),
                          ],
                        ),
                      ),
                      ElevatedButton(
                        onPressed: stock <= 0 ? null : onAdd,
                        style: ElevatedButton.styleFrom(
                          minimumSize: const Size(0, 46),
                          padding: const EdgeInsets.symmetric(horizontal: 18),
                        ),
                        child: const Text('Add'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _NavItem extends StatelessWidget {
  final bool selected;
  final IconData icon;
  final String label;
  final int badgeCount;
  final VoidCallback onTap;

  const _NavItem({
    required this.selected,
    required this.icon,
    required this.label,
    required this.onTap,
    this.badgeCount = 0,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 220),
          padding: const EdgeInsets.symmetric(vertical: 10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            gradient: selected
                ? const LinearGradient(colors: [AppTheme.ember, AppTheme.emberSoft])
                : null,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Stack(
                clipBehavior: Clip.none,
                children: [
                  Icon(icon, color: selected ? AppTheme.textPrimary : AppTheme.textMuted),
                  if (badgeCount > 0)
                    Positioned(
                      right: -10,
                      top: -8,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: AppTheme.danger,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          '$badgeCount',
                          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                label,
                style: TextStyle(
                  color: selected ? AppTheme.textPrimary : AppTheme.textMuted,
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DetailChip extends StatelessWidget {
  final String label;

  const _DetailChip({required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
      ),
      child: Text(
        label,
        style: const TextStyle(color: AppTheme.textPrimary, fontWeight: FontWeight.w600),
      ),
    );
  }
}
