library dio_web_adapter;

export 'src/adapter_impl.dart' show createAdapter, BrowserHttpClientAdapter;

import 'package:dio/dio.dart';

/// Minimal stubs for symbols that `dio` re-exports from `dio_web_adapter`.
/// These are intentionally runtime-failing placeholders for non-web platforms.

Dio createDio([BaseOptions? options]) {
  throw UnsupportedError('createDio is not available on this platform.');
}

class DioForBrowser {
  DioForBrowser([BaseOptions? options]) {
    throw UnsupportedError('DioForBrowser is not available on this platform.');
  }
}
