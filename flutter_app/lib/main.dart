import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter/foundation.dart';
import 'package:hive_flutter/hive_flutter.dart';
import 'package:flutter_stripe/flutter_stripe.dart';

import 'core/constants/app_constants.dart';
import 'core/storage/cache_service.dart';
import 'core/theme/app_theme.dart';
import 'data/providers.dart';
import 'data/services/auth_service.dart';
import 'features/home/home_page.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  
  // WARNING: Never use the sk_test (Secret Key) in the frontend. 
  // You must replace this with your actual Stripe Publishable Key (pk_test_...)
  try {
  Stripe.publishableKey = 'pk_test_51TMNiKGFxS566w7Gz0Y2jjDJ1av1n3oBi6QzTE561jZT1Ss1GmGSqxwInbajY38pIUtDoo77KSfVb6I04ZWxzOlY00TYpUizcT'; // Put your pk_test_... key here
   await Stripe.instance.applySettings();
  } catch (e) {
    debugPrint('Stripe init failed: $e');
   }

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

    // Always open to browsing — login is only prompted when user tries to add to cart
    const initial = HomePage();

    return MaterialApp(
      title: AppConstants.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      home: initial,
    );
  }
}