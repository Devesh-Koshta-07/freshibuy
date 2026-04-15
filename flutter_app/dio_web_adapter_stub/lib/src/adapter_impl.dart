import 'dart:async';
import 'dart:typed_data';

import 'package:dio/dio.dart';

/// Minimal stub implementation of the browser HTTP adapter for non-web
/// platforms. This is a compile-time-only workaround that prevents the real
/// web adapter (which depends on browser APIs) from being compiled on
/// desktop targets.

BrowserHttpClientAdapter createAdapter() => BrowserHttpClientAdapter();

class BrowserHttpClientAdapter implements HttpClientAdapter {
  BrowserHttpClientAdapter({this.withCredentials = false});

  /// Whether to send credentials such as cookies for cross-site requests.
  bool withCredentials;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) {
    // On non-web platforms this adapter should not be used. Throw a clear
    // error if it ever gets invoked at runtime.
    throw UnsupportedError(
      'BrowserHttpClientAdapter is not available on this platform.',
    );
  }

  @override
  void close({bool force = false}) {}
}
