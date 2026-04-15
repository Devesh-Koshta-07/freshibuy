import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hive_flutter/hive_flutter.dart';

import 'core/constants/app_constants.dart';
import 'core/storage/cache_service.dart';
import 'core/theme/app_theme.dart';
import 'data/providers.dart';
import 'data/services/auth_service.dart';
import 'features/auth/login_page.dart';
import 'features/home/home_page.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Hive.initFlutter();
  await CacheService().init();

  runApp(const ProviderScope(child: FreshibyApp()));
}

class FreshibyApp extends ConsumerStatefulWidget {
  const FreshibyApp({super.key});

  @override
  FreshibyAppState createState() => FreshibyAppState();
}

class FreshibyAppState extends ConsumerState<FreshibyApp> {
  bool _initialized = false;
  bool _authenticated = false;

  @override
  void initState() {
    super.initState();
    _initialize();
  }

  Future<void> _initialize() async {
    try {
      final dioClient = await ref.read(dioClientProvider.future);
      final authService = AuthService(dioClient.dio);
      final session = await authService.me();
      if (session['user'] != null) {
        final user = Map<String, dynamic>.from(session['user'] as Map);
        ref.read(authStateProvider.notifier).state = user;
        _authenticated = true;

        final userId = user['id'] ?? user['_id'] ?? '';
        final role = user['role'] ?? 'user';
        if (userId.toString().isNotEmpty) {
          ref.read(socketServiceProvider).connect(
                userId: userId.toString(),
                role: role.toString(),
              );
        }
      }
    } catch (_) {
      _authenticated = false;
    }

    if (!mounted) return;
    setState(() {
      _initialized = true;
    });
  }

  @override
  void dispose() {
    ref.read(socketServiceProvider).dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!_initialized) {
      return MaterialApp(
        title: AppConstants.appName,
        debugShowCheckedModeBanner: false,
        theme: AppTheme.lightTheme,
        home: const Scaffold(
          body: Center(child: CircularProgressIndicator()),
        ),
      );
    }

    final initial = _authenticated ? const HomePage() : const LoginPage();

    return MaterialApp(
      title: AppConstants.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      home: initial,
    );
  }
}