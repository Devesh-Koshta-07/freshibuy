// Minimal local stub of the `web` package to satisfy non-web builds.
// This provides lightweight stand-ins for common JS interop types so the
// analyzer/compiler won't error when web-only packages are present in the
// dependency graph during desktop builds.

library web;

import 'dart:async';

/// Annotation used in JS interop code (e.g. `@JS('...')`).
class JS {
  final String? name;
  const JS([this.name]);
}

/// Stand-in typedefs / placeholders used by web-only packages.
typedef JSAny = Object?;
typedef JSObject = Object;
typedef JSArray = List<Object?>;
typedef JSPromise<T> = Future<T>;

// Add any additional lightweight placeholders below if compilation reports
// missing symbols from `package:web` during desktop builds.
