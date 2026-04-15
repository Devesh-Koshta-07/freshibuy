import 'package:socket_io_client/socket_io_client.dart' as IO;
import '../../core/constants/app_constants.dart';

typedef SocketEventCallback = void Function(dynamic data);

class SocketService {
  static final SocketService _instance = SocketService._internal();

  factory SocketService() => _instance;

  late IO.Socket _socket;
  bool _connected = false;

  final Map<String, List<SocketEventCallback>> _listeners = {};

  SocketService._internal();

  bool get isConnected => _connected;

  void connect({required String userId, String? role}) {
    if (_connected) return;

    _socket = IO.io(
      AppConstants.socketUrl,
      IO.OptionBuilder()
          .setTransports(['websocket'])
          .enableAutoConnect()
          .enableForceNew()
          .setQuery({'userId': userId, 'role': role ?? 'user'})
          .build(),
    );

    _socket.on('connect', (_) {
      _connected = true;
      _socket.emit('identity', {'userId': userId, 'role': role});
    });

    _socket.on('disconnect', (_) {
      _connected = false;
    });

    for (final eventName in _listeners.keys) {
      _socket.on(eventName, (data) {
        for (final callback in _listeners[eventName]!) {
          callback(data);
        }
      });
    }

    _socket.connect();
  }

  void on(String eventName, SocketEventCallback callback) {
    _listeners.putIfAbsent(eventName, () => []).add(callback);

    if (_connected) {
      _socket.on(eventName, callback);
    }
  }

  void off(String eventName, [SocketEventCallback? callback]) {
    if (callback == null) {
      _listeners.remove(eventName);
      _socket.off(eventName);
      return;
    }
    _listeners[eventName]?.remove(callback);
    if (_listeners[eventName]?.isEmpty ?? false) {
      _socket.off(eventName);
      _listeners.remove(eventName);
    }
  }

  void emit(String eventName, dynamic data) {
    if (_connected) {
      _socket.emit(eventName, data);
    }
  }

  void dispose() {
    _socket.dispose();
    _connected = false;
    _listeners.clear();
  }
}
