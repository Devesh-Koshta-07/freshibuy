import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_theme.dart';
import '../../data/providers.dart';
import '../../data/services/auth_service.dart';
import '../home/home_page.dart';
import 'role_selection_page.dart';

enum _AuthMode { signIn, register }

class LoginPage extends ConsumerStatefulWidget {
  const LoginPage({super.key});

  @override
  ConsumerState<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends ConsumerState<LoginPage> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _usernameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  _AuthMode _mode = _AuthMode.signIn;
  bool _isLoading = false;
  String? _error;

  @override
  void dispose() {
    _nameController.dispose();
    _usernameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _isLoading = true;
      _error = null;
    });

    try {
      final dioClient = await ref.read(dioClientProvider.future);
      final authService = AuthService(dioClient.dio);

      Map<String, dynamic> session;
      if (_mode == _AuthMode.signIn) {
        session = await authService.signIn(
          _emailController.text.trim(),
          _passwordController.text,
        );
      } else {
        session = await authService.register(
          name: _nameController.text.trim(),
          username: _usernameController.text.trim(),
          email: _emailController.text.trim(),
          password: _passwordController.text,
        );
      }

      // Safely extract the user — session['user'] might be null after registration
      final rawUser = session['user'];
      if (rawUser == null || rawUser is! Map) {
        throw Exception('Account created! Please sign in with your credentials.');
      }

      final user = Map<String, dynamic>.from(rawUser);
      ref.read(authStateProvider.notifier).state = user;
      final userId = user['id'] ?? user['_id'] ?? '';
      final role = user['role'] ?? 'user';
      if (userId.toString().isNotEmpty) {
        ref.read(socketServiceProvider).connect(
              userId: userId.toString(),
              role: role.toString(),
            );
      }

      if (!mounted) return;

      // First-time registration → role selection
      if (_mode == _AuthMode.register) {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => RoleSelectionPage(user: user)),
        );
      } else {
        // Returning user → homepage
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => const HomePage()),
        );
      }
    } catch (e) {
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

  Future<void> _submitGoogle() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });

    try {
      final dioClient = await ref.read(dioClientProvider.future);
      final authService = AuthService(dioClient.dio);
      final session = await authService.signInWithGoogle();

      final user = Map<String, dynamic>.from(session['user'] as Map);
      ref.read(authStateProvider.notifier).state = user;
      final userId = user['id'] ?? user['_id'] ?? '';
      final role = user['role'] ?? 'user';
      if (userId.toString().isNotEmpty) {
        ref.read(socketServiceProvider).connect(
              userId: userId.toString(),
              role: role.toString(),
            );
      }

      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const HomePage()),
      );
    } catch (e) {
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

  String _formatError(Object error) {
    final raw = error.toString();
    return raw.replaceFirst('Exception: ', '').replaceFirst('ApiError: ', '');
  }

  InputDecoration _decoration({required String label, required String hint, IconData? icon}) {
    return InputDecoration(
      labelText: label,
      hintText: hint,
      prefixIcon: icon == null ? null : Icon(icon, color: AppTheme.textMuted),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isRegister = _mode == _AuthMode.register;

    return Scaffold(
      body: DecoratedBox(
        decoration: AppTheme.glowBackground(),
        child: Stack(
          children: [
            Positioned(
              top: -120,
              right: -50,
              child: Container(
                height: 260,
                width: 260,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [Color(0x55FF7A00), Colors.transparent],
                  ),
                ),
              ),
            ),
            Positioned(
              left: -80,
              bottom: -120,
              child: Container(
                height: 260,
                width: 260,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [Color(0x3396F0B8), Colors.transparent],
                  ),
                ),
              ),
            ),
            SafeArea(
              child: LayoutBuilder(
                builder: (context, constraints) {
                  final wide = constraints.maxWidth >= 980;
                  final formCard = Container(
                    constraints: const BoxConstraints(maxWidth: 520),
                    padding: const EdgeInsets.all(26),
                    decoration: AppTheme.glassPanel(opacity: 0.1, radius: 32),
                    child: Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            isRegister ? 'Create your Freshiby account' : 'Welcome back to Freshiby',
                            style: theme.textTheme.headlineMedium?.copyWith(fontSize: 30),
                          ),
                          const SizedBox(height: 10),
                          Text(
                            isRegister
                                ? 'Sign up to browse groceries, track orders, and shop with a premium storefront feel.'
                                : 'Sign in to continue your grocery shopping, cart, and live delivery tracking.',
                            style: theme.textTheme.bodyMedium,
                          ),
                          const SizedBox(height: 22),
                          Container(
                            padding: const EdgeInsets.all(5),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.05),
                              borderRadius: BorderRadius.circular(20),
                              border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  child: _ModeButton(
                                    selected: _mode == _AuthMode.signIn,
                                    label: 'Sign in',
                                    onTap: () => setState(() => _mode = _AuthMode.signIn),
                                  ),
                                ),
                                Expanded(
                                  child: _ModeButton(
                                    selected: _mode == _AuthMode.register,
                                    label: 'Create account',
                                    onTap: () => setState(() => _mode = _AuthMode.register),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 20),
                          if (isRegister) ...[
                            TextFormField(
                              controller: _nameController,
                              textInputAction: TextInputAction.next,
                              decoration: _decoration(
                                label: 'Full name',
                                hint: 'Aryan Gautam',
                                icon: Icons.person_outline,
                              ),
                              validator: (value) {
                                if (!isRegister) return null;
                                return (value == null || value.trim().length < 2)
                                    ? 'Please enter your full name'
                                    : null;
                              },
                            ),
                            const SizedBox(height: 14),
                            TextFormField(
                              controller: _usernameController,
                              textInputAction: TextInputAction.next,
                              decoration: _decoration(
                                label: 'Username',
                                hint: 'aryan_gautam',
                                icon: Icons.alternate_email,
                              ),
                              validator: (value) {
                                if (!isRegister) return null;
                                if (value == null || value.trim().length < 3) {
                                  return 'Username must be at least 3 characters';
                                }
                                if (!RegExp(r'^[a-z0-9_]+$').hasMatch(value.trim())) {
                                  return 'Only lowercase letters, numbers, underscores';
                                }
                                return null;
                              },
                            ),
                            const SizedBox(height: 14),
                          ],
                          TextFormField(
                            controller: _emailController,
                            keyboardType: TextInputType.emailAddress,
                            textInputAction: TextInputAction.next,
                            decoration: _decoration(
                              label: 'Email',
                              hint: 'name@example.com',
                              icon: Icons.mail_outline,
                            ),
                            validator: (value) => value != null && value.contains('@')
                                ? null
                                : 'Please enter a valid email',
                          ),
                          const SizedBox(height: 14),
                          TextFormField(
                            controller: _passwordController,
                            obscureText: true,
                            onFieldSubmitted: (_) => _submit(),
                            decoration: _decoration(
                              label: 'Password',
                              hint: isRegister ? 'Choose a strong password' : 'Enter your password',
                              icon: Icons.lock_outline,
                            ),
                            validator: (value) => value != null && value.length >= 6
                                ? null
                                : 'Password must be at least 6 characters',
                          ),
                          const SizedBox(height: 16),
                          if (_error != null)
                            Container(
                              margin: const EdgeInsets.only(bottom: 16),
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                color: AppTheme.danger.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(20),
                                border: Border.all(color: AppTheme.danger.withValues(alpha: 0.2)),
                              ),
                              child: Text(
                                _error!,
                                style: const TextStyle(color: Color(0xFFFFCEC8), fontWeight: FontWeight.w600),
                              ),
                            ),
                          Container(
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(
                                colors: [AppTheme.ember, AppTheme.emberSoft],
                              ),
                              borderRadius: BorderRadius.circular(24),
                              boxShadow: const [
                                BoxShadow(
                                  color: Color(0x55FF7A00),
                                  blurRadius: 26,
                                  offset: Offset(0, 14),
                                ),
                              ],
                            ),
                            child: ElevatedButton(
                              onPressed: _isLoading ? null : _submit,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: Colors.transparent,
                                shadowColor: Colors.transparent,
                                minimumSize: const Size.fromHeight(58),
                              ),
                              child: _isLoading
                                  ? const SizedBox(
                                      height: 22,
                                      width: 22,
                                      child: CircularProgressIndicator(strokeWidth: 2.2),
                                    )
                                  : Text(isRegister ? 'Create account' : 'Sign in'),
                            ),
                          ),
                          const SizedBox(height: 16),
                          Row(
                            children: [
                              Expanded(child: Divider(color: Colors.white.withValues(alpha: 0.1))),
                              const Padding(
                                padding: EdgeInsets.symmetric(horizontal: 10),
                                child: Text('OR', style: TextStyle(color: AppTheme.textMuted)),
                              ),
                              Expanded(child: Divider(color: Colors.white.withValues(alpha: 0.1))),
                            ],
                          ),
                          const SizedBox(height: 16),
                          OutlinedButton.icon(
                            onPressed: _isLoading ? null : _submitGoogle,
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size.fromHeight(58),
                              side: BorderSide(color: Colors.white.withValues(alpha: 0.1)),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(24),
                              ),
                              foregroundColor: AppTheme.textPrimary,
                            ),
                            icon: const Icon(Icons.g_mobiledata, size: 32),
                            label: const Text('Continue with Google'),
                          ),
                          const SizedBox(height: 14),
                          Text(
                            isRegister
                                ? 'We will keep your cart, orders, and delivery tracking tied to this account.'
                                : 'Use the same account you already use on the Freshiby grocery site.',
                            textAlign: TextAlign.center,
                            style: theme.textTheme.bodySmall?.copyWith(color: AppTheme.textMuted),
                          ),
                        ],
                      ),
                    ),
                  );

                  final hero = ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 460),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.06),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.flash_on_rounded, color: AppTheme.emberSoft, size: 18),
                              SizedBox(width: 8),
                              Text(
                                'Delivery in 8 minutes',
                                style: TextStyle(color: AppTheme.textPrimary, fontWeight: FontWeight.w700),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 22),
                        Text(
                          'FRESHIBY',
                          style: theme.textTheme.headlineLarge?.copyWith(fontSize: 54),
                        ),
                        const SizedBox(height: 14),
                        Text(
                          'A premium grocery app with richer product cards, cleaner checkout flow, and live order tracking that actually feels like the storefront.',
                          style: theme.textTheme.bodyLarge?.copyWith(color: AppTheme.textMuted),
                        ),
                        const SizedBox(height: 28),
                        Wrap(
                          spacing: 12,
                          runSpacing: 12,
                          children: const [
                            _HeroPill(icon: Icons.local_grocery_store_outlined, label: 'Curated catalog'),
                            _HeroPill(icon: Icons.favorite_border, label: 'Wishlist-ready vibe'),
                            _HeroPill(icon: Icons.route_outlined, label: 'Live tracking'),
                          ],
                        ),
                      ],
                    ),
                  );

                  return SingleChildScrollView(
                    padding: EdgeInsets.symmetric(
                      horizontal: wide ? 42 : 18,
                      vertical: wide ? 32 : 20,
                    ),
                    child: ConstrainedBox(
                      constraints: BoxConstraints(minHeight: constraints.maxHeight - 24),
                      child: wide
                          ? Row(
                              children: [
                                Expanded(child: hero),
                                const SizedBox(width: 36),
                                Expanded(child: Align(alignment: Alignment.centerRight, child: formCard)),
                              ],
                            )
                          : Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                hero,
                                const SizedBox(height: 28),
                                formCard,
                              ],
                            ),
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ModeButton extends StatelessWidget {
  final bool selected;
  final String label;
  final VoidCallback onTap;

  const _ModeButton({
    required this.selected,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 220),
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          gradient: selected
              ? const LinearGradient(colors: [AppTheme.ember, AppTheme.emberSoft])
              : null,
          color: selected ? null : Colors.transparent,
        ),
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: TextStyle(
            color: AppTheme.textPrimary,
            fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
          ),
        ),
      ),
    );
  }
}

class _HeroPill extends StatelessWidget {
  final IconData icon;
  final String label;

  const _HeroPill({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.05),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 18, color: AppTheme.mint),
          const SizedBox(width: 8),
          Text(
            label,
            style: const TextStyle(color: AppTheme.textPrimary, fontWeight: FontWeight.w600),
          ),
        ],
      ),
    );
  }
}