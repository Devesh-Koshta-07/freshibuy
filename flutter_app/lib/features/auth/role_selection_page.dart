import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_theme.dart';
import '../../data/providers.dart';
import '../home/home_page.dart';

class RoleSelectionPage extends ConsumerWidget {
  final Map<String, dynamic> user;

  const RoleSelectionPage({super.key, required this.user});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final name = (user['name'] ?? 'there').toString().split(' ').first;

    return Scaffold(
      backgroundColor: AppTheme.pine,
      body: DecoratedBox(
        decoration: AppTheme.glowBackground(),
        child: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const SizedBox(height: 32),
                Text(
                  'Welcome, $name! 🎉',
                  style: theme.textTheme.headlineMedium?.copyWith(fontSize: 32),
                ),
                const SizedBox(height: 10),
                Text(
                  'How would you like to use Freshibuy?',
                  style: theme.textTheme.bodyLarge?.copyWith(color: AppTheme.textMuted),
                ),
                const SizedBox(height: 32),
                _RoleCard(
                  icon: Icons.shopping_bag_rounded,
                  title: 'Shopper',
                  subtitle: 'Browse groceries, add to cart, and place orders with live tracking.',
                  gradient: const [AppTheme.ember, AppTheme.emberSoft],
                  onTap: () => _selectRole(context, ref, 'user'),
                ),
                const SizedBox(height: 16),
                _RoleCard(
                  icon: Icons.storefront_rounded,
                  title: 'Seller',
                  subtitle: 'List your products, manage inventory, and fulfill customer orders.',
                  gradient: const [Color(0xFF6C63FF), Color(0xFF9D8FFF)],
                  onTap: () => _selectRole(context, ref, 'seller'),
                ),
                const SizedBox(height: 16),
                _RoleCard(
                  icon: Icons.delivery_dining_rounded,
                  title: 'Delivery Partner',
                  subtitle: 'Pick up orders and deliver them to customers in your area.',
                  gradient: const [AppTheme.mint, Color(0xFF5BD4A4)],
                  onTap: () => _selectRole(context, ref, 'deliveryBoy'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _selectRole(BuildContext context, WidgetRef ref, String role) async {
    try {
      final dioClient = await ref.read(dioClientProvider.future);
      final response = await dioClient.post('/api/user/edit-role-mobile', data: {
        'role': role,
      });

      if (response.statusCode == 200) {
        // Update local auth state with new role
        final updatedUser = Map<String, dynamic>.from(user);
        updatedUser['role'] = role;
        ref.read(authStateProvider.notifier).state = updatedUser;
      }
    } catch (_) {
      // Still proceed — role can be set later
    }

    if (!context.mounted) return;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const HomePage()),
      (route) => false,
    );
  }
}

class _RoleCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final List<Color> gradient;
  final VoidCallback onTap;

  const _RoleCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.gradient,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(22),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(28),
          gradient: LinearGradient(
            colors: [gradient[0].withValues(alpha: 0.15), gradient[1].withValues(alpha: 0.08)],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
          border: Border.all(color: gradient[0].withValues(alpha: 0.25)),
        ),
        child: Row(
          children: [
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(
                gradient: LinearGradient(colors: gradient),
                borderRadius: BorderRadius.circular(18),
              ),
              child: Icon(icon, color: Colors.white, size: 28),
            ),
            const SizedBox(width: 18),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      color: AppTheme.textPrimary,
                      fontWeight: FontWeight.w800,
                      fontSize: 20,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    subtitle,
                    style: const TextStyle(
                      color: AppTheme.textMuted,
                      fontSize: 13,
                    ),
                  ),
                ],
              ),
            ),
            Icon(Icons.arrow_forward_ios_rounded, color: gradient[0], size: 20),
          ],
        ),
      ),
    );
  }
}
