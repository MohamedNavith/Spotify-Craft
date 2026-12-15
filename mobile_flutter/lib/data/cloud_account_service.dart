import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../core/database.dart';
import '../core/models.dart';
import '../platform/native_bridge.dart';

enum OtpFlowMode { signup, recovery }

enum CloudSyncPhase { idle, syncing, synced, error, offline }

class PendingOtpChallenge {
  const PendingOtpChallenge({
    required this.mode,
    required this.email,
    this.username,
    required this.expiresAtMs,
    required this.resendAvailableAtMs,
    required this.attemptsRemaining,
    required this.maxAttempts,
  });

  final OtpFlowMode mode;
  final String email;
  final String? username;
  final int expiresAtMs;
  final int resendAvailableAtMs;
  final int attemptsRemaining;
  final int maxAttempts;

  PendingOtpChallenge copyWith({
    int? expiresAtMs,
    int? resendAvailableAtMs,
    int? attemptsRemaining,
  }) {
    return PendingOtpChallenge(
      mode: mode,
      email: email,
      username: username,
      expiresAtMs: expiresAtMs ?? this.expiresAtMs,
      resendAvailableAtMs: resendAvailableAtMs ?? this.resendAvailableAtMs,
      attemptsRemaining: attemptsRemaining ?? this.attemptsRemaining,
      maxAttempts: maxAttempts,
    );
  }
}

class CloudUserSession {
  const CloudUserSession({
    required this.userId,
    required this.email,
    required this.username,
    required this.accessToken,
    required this.refreshToken,
    required this.expiresAtMs,
  });

  final String userId;
  final String email;
  final String username;
  final String accessToken;
  final String refreshToken;
  final int expiresAtMs;

  Map<String, dynamic> toJson() => {
        'userId': userId,
        'email': email,
        'username': username,
        'accessToken': accessToken,
        'refreshToken': refreshToken,
        'expiresAtMs': expiresAtMs,
      };

  factory CloudUserSession.fromJson(Map<String, dynamic> json) =>
      CloudUserSession(
        userId: json['userId']?.toString() ?? '',
        email: json['email']?.toString() ?? '',
        username: json['username']?.toString() ?? '',
        accessToken: json['accessToken']?.toString() ?? '',
        refreshToken: json['refreshToken']?.toString() ?? '',
        expiresAtMs: (json['expiresAtMs'] as num?)?.toInt() ?? 0,
      );
}

class CloudOpResult {
  const CloudOpResult({
    required this.success,
    this.message,
    this.needsOtp = false,
    this.needsUsernameFix = false,
  });

  final bool success;
  final String? message;
  final bool needsOtp;
  final bool needsUsernameFix;
}

class CloudAccountService extends ChangeNotifier {
  CloudAccountService({
    required this.db,
    this.onLibraryUpdated,
    this.onConflictNotice,
    String? supabaseUrlOverride,
    String? supabaseAnonKeyOverride,
    http.Client? httpClient,
  })  : _url = (supabaseUrlOverride ??
                const String.fromEnvironment('SUPABASE_URL'))
            .trim()
            .replaceAll(RegExp(r'/+$'), ''),
        _anonKey = (supabaseAnonKeyOverride ??
                const String.fromEnvironment('SUPABASE_ANON_KEY'))
            .trim(),
        _client = httpClient ?? http.Client() {
    db.onOutboxQueued = (scope) {
      if (_session != null && _session!.userId == scope) {
        unawaited(flushOutbox());
      }
    };
  }

  static const _vaultKey = 'wl_cloud_session_v1';
  static final RegExp usernameRegex = RegExp(r'^[A-Za-z0-9_]{3,24}$');
  static const int _otpTtlMs = 10 * 60 * 1000;
  static const int _resendCooldownMs = 60 * 1000;
  static const int _maxOtpAttempts = 5;

  final WavelengthDatabase db;
  final VoidCallback? onLibraryUpdated;
  final void Function(String notice)? onConflictNotice;
  final String _url;
  final String _anonKey;
  final http.Client _client;

  CloudUserSession? _session;
  PendingOtpChallenge? _pendingOtp;
  CloudSyncPhase _syncPhase = CloudSyncPhase.idle;
  String? _syncError;
  int _pendingOutboxCount = 0;
  int? _pendingImportLikesCount;
  int? _pendingImportPlaylistsCount;
  bool _initialized = false;
  Future<void>? _flushFuture;

  bool get isConfigured => _url.isNotEmpty && _anonKey.isNotEmpty;
  bool get isAuthenticated => _session != null;
  CloudUserSession? get session => _session;
  PendingOtpChallenge? get pendingOtp => _pendingOtp;
  CloudSyncPhase get syncPhase => _syncPhase;
  String? get syncError => _syncError;
  int get pendingOutboxCount => _pendingOutboxCount;
  bool get hasPendingLocalImport =>
      (_pendingImportLikesCount ?? 0) > 0 ||
      (_pendingImportPlaylistsCount ?? 0) > 0;
  int get pendingImportLikesCount => _pendingImportLikesCount ?? 0;
  int get pendingImportPlaylistsCount => _pendingImportPlaylistsCount ?? 0;
  bool get initialized => _initialized;

  Future<void> initialize() async {
    if (!isConfigured) {
      db.setActiveScope(null);
      _initialized = true;
      notifyListeners();
      return;
    }

    try {
      final raw = await NativeBridge.secureRead(_vaultKey);
      if (raw != null && raw.isNotEmpty) {
        final restored = CloudUserSession.fromJson(
          jsonDecode(raw) as Map<String, dynamic>,
        );
        if (restored.userId.isNotEmpty && restored.accessToken.isNotEmpty) {
          _session = restored;
          if (DateTime.now().millisecondsSinceEpoch >=
                  restored.expiresAtMs - 60000 &&
              restored.refreshToken.isNotEmpty) {
            await _refreshAccessToken();
          }
          if (_session != null) {
            await _hydrateSession(_session!);
          }
        }
      }
    } catch (_) {
      _session = null;
      db.setActiveScope(null);
    }

    _initialized = true;
    notifyListeners();
  }

  void clearPendingOtp() {
    _pendingOtp = null;
    notifyListeners();
  }

  Map<String, String> _headers({String? bearer}) => {
        'Content-Type': 'application/json',
        'apikey': _anonKey,
        if (bearer != null) 'Authorization': 'Bearer $bearer',
      };

  Future<({bool valid, bool available, String? message})>
      checkUsernameAvailable(String username) async {
    final clean = username.trim();
    if (!usernameRegex.hasMatch(clean)) {
      return (
        valid: false,
        available: false,
        message: 'Username must be 3–24 letters, numbers, or underscores.',
      );
    }
    if (!isConfigured) {
      return (
        valid: true,
        available: true,
        message: 'Cloud account backend is not configured.',
      );
    }
    try {
      final res = await _client.post(
        Uri.parse('$_url/rest/v1/rpc/is_username_available'),
        headers: _headers(),
        body: jsonEncode({'p_username': clean}),
      );
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final decoded = jsonDecode(res.body);
        final available = decoded == true;
        return (
          valid: true,
          available: available,
          message: available ? null : 'Username "@$clean" is already taken.',
        );
      }
      return (valid: true, available: true, message: null);
    } catch (_) {
      return (valid: true, available: true, message: null);
    }
  }

  Future<CloudOpResult> register({
    required String email,
    required String password,
    required String username,
  }) async {
    final cleanEmail = email.trim().toLowerCase();
    final cleanUser = username.trim();

    if (!usernameRegex.hasMatch(cleanUser)) {
      return const CloudOpResult(
        success: false,
        message: 'Username must be 3–24 characters (letters, numbers, underscore only).',
      );
    }
    if (cleanEmail.isEmpty || !cleanEmail.contains('@')) {
      return const CloudOpResult(
        success: false,
        message: 'Enter a valid email address.',
      );
    }
    if (password.length < 8) {
      return const CloudOpResult(
        success: false,
        message: 'Password must be at least 8 characters long.',
      );
    }
    if (!isConfigured) {
      return const CloudOpResult(
        success: false,
        message: 'Cloud account backend is not configured in this build.',
      );
    }

    final avail = await checkUsernameAvailable(cleanUser);
    if (!avail.valid || !avail.available) {
      return CloudOpResult(
        success: false,
        message: avail.message ?? 'Username unavailable.',
      );
    }

    try {
      final res = await _client.post(
        Uri.parse('$_url/auth/v1/signup'),
        headers: _headers(),
        body: jsonEncode({
          'email': cleanEmail,
          'password': password,
          'data': {'username': cleanUser},
        }),
      );
      final body = _decodeMap(res.body);
      if (res.statusCode >= 400) {
        return CloudOpResult(
          success: false,
          message: _extractAuthError(body, 'Sign-up failed.'),
        );
      }

      final accessToken = body['access_token']?.toString() ?? '';
      final userMap = body['user'] is Map<String, dynamic>
          ? body['user'] as Map<String, dynamic>
          : body;
      final identities = userMap['identities'];
      if (identities is List && identities.isEmpty) {
        return const CloudOpResult(
          success: false,
          message: 'An account with this email already exists. Log in instead.',
        );
      }

      if (accessToken.isNotEmpty && userMap['email_confirmed_at'] != null) {
        final session = _sessionFromAuthPayload(body, fallbackUsername: cleanUser);
        await _persistAndHydrate(session);
        return const CloudOpResult(success: true);
      }

      final now = DateTime.now().millisecondsSinceEpoch;
      _pendingOtp = PendingOtpChallenge(
        mode: OtpFlowMode.signup,
        email: cleanEmail,
        username: cleanUser,
        expiresAtMs: now + _otpTtlMs,
        resendAvailableAtMs: now + _resendCooldownMs,
        attemptsRemaining: _maxOtpAttempts,
        maxAttempts: _maxOtpAttempts,
      );
      notifyListeners();
      return CloudOpResult(
        success: true,
        needsOtp: true,
        message: 'Enter the 6-digit verification code sent to $cleanEmail.',
      );
    } catch (e) {
      return CloudOpResult(success: false, message: e.toString());
    }
  }

  Future<CloudOpResult> verifySignupOtp({
    required String email,
    required String code,
  }) async {
    final cleanEmail = email.trim().toLowerCase();
    final cleanCode = code.replaceAll(RegExp(r'\s+'), '');
    if (cleanCode.length < 6) {
      return const CloudOpResult(
        success: false,
        message: 'Enter the 6-digit verification code.',
      );
    }
    final pending = _pendingOtp;
    final now = DateTime.now().millisecondsSinceEpoch;
    if (pending != null && pending.email == cleanEmail) {
      if (now > pending.expiresAtMs) {
        return const CloudOpResult(
          success: false,
          message: 'This OTP has expired. Tap Resend OTP for a new code.',
        );
      }
      if (pending.attemptsRemaining <= 0) {
        return const CloudOpResult(
          success: false,
          message: 'Too many failed OTP attempts. Request a new code.',
        );
      }
    }
    if (!isConfigured) {
      return const CloudOpResult(
        success: false,
        message: 'Cloud account backend is not configured.',
      );
    }

    try {
      final res = await _client.post(
        Uri.parse('$_url/auth/v1/verify'),
        headers: _headers(),
        body: jsonEncode({
          'type': 'signup',
          'email': cleanEmail,
          'token': cleanCode,
        }),
      );
      final body = _decodeMap(res.body);
      final accessToken = body['access_token']?.toString() ?? '';
      if (res.statusCode >= 400 || accessToken.isEmpty) {
        final rawMsg = _extractAuthError(body, 'Invalid verification code.');
        final expired = rawMsg.toLowerCase().contains('expired');
        if (pending != null && pending.email == cleanEmail) {
          _pendingOtp = pending.copyWith(
            expiresAtMs: expired ? 0 : pending.expiresAtMs,
            resendAvailableAtMs: expired
                ? DateTime.now().millisecondsSinceEpoch
                : pending.resendAvailableAtMs,
            attemptsRemaining: (pending.attemptsRemaining - 1).clamp(0, _maxOtpAttempts),
          );
          notifyListeners();
        }
        return CloudOpResult(success: false, message: rawMsg);
      }

      final desiredUsername = pending?.username;
      var session = _sessionFromAuthPayload(body, fallbackUsername: desiredUsername);

      var needsFix = false;
      if (desiredUsername != null && desiredUsername.isNotEmpty) {
        final profRes = await _client.post(
          Uri.parse('$_url/rest/v1/rpc/ensure_profile'),
          headers: _headers(bearer: session.accessToken),
          body: jsonEncode({'p_username': desiredUsername}),
        );
        if (profRes.statusCode >= 400 &&
            (profRes.body.toLowerCase().contains('unique') ||
                profRes.body.contains('23505'))) {
          needsFix = true;
        }
      }

      _pendingOtp = null;
      await _persistAndHydrate(session);
      return CloudOpResult(
        success: true,
        needsUsernameFix: needsFix,
        message: needsFix
            ? 'Email verified, but that username was claimed first. Pick a new username.'
            : null,
      );
    } catch (e) {
      return CloudOpResult(success: false, message: e.toString());
    }
  }

  Future<CloudOpResult> resendOtp({
    required OtpFlowMode mode,
    required String email,
  }) async {
    final cleanEmail = email.trim().toLowerCase();
    final now = DateTime.now().millisecondsSinceEpoch;
    final pending = _pendingOtp;
    if (pending != null &&
        pending.email == cleanEmail &&
        now < pending.resendAvailableAtMs) {
      final secs = ((pending.resendAvailableAtMs - now) / 1000).ceil();
      return CloudOpResult(
        success: false,
        message: 'Please wait ${secs}s before requesting another code.',
      );
    }
    if (!isConfigured) {
      return const CloudOpResult(
        success: false,
        message: 'Cloud account backend is not configured.',
      );
    }

    try {
      final uri = mode == OtpFlowMode.signup
          ? Uri.parse('$_url/auth/v1/resend')
          : Uri.parse('$_url/auth/v1/recover');
      final payload = mode == OtpFlowMode.signup
          ? {'type': 'signup', 'email': cleanEmail}
          : {'email': cleanEmail};
      final res = await _client.post(
        uri,
        headers: _headers(),
        body: jsonEncode(payload),
      );
      if (res.statusCode >= 400) {
        final body = _decodeMap(res.body);
        return CloudOpResult(
          success: false,
          message: _extractAuthError(body, 'Could not resend verification code.'),
        );
      }

      _pendingOtp = PendingOtpChallenge(
        mode: mode,
        email: cleanEmail,
        username: pending?.username,
        expiresAtMs: now + _otpTtlMs,
        resendAvailableAtMs: now + _resendCooldownMs,
        attemptsRemaining: _maxOtpAttempts,
        maxAttempts: _maxOtpAttempts,
      );
      notifyListeners();
      return CloudOpResult(
        success: true,
        message: 'A fresh 6-digit OTP has been sent to $cleanEmail.',
      );
    } catch (e) {
      return CloudOpResult(success: false, message: e.toString());
    }
  }

  Future<CloudOpResult> login({
    required String email,
    required String password,
  }) async {
    final cleanEmail = email.trim().toLowerCase();
    if (cleanEmail.isEmpty || password.isEmpty) {
      return const CloudOpResult(
        success: false,
        message: 'Enter both email and password.',
      );
    }
    if (!isConfigured) {
      return const CloudOpResult(
        success: false,
        message: 'Cloud account backend is not configured.',
      );
    }

    try {
      final res = await _client.post(
        Uri.parse('$_url/auth/v1/token?grant_type=password'),
        headers: _headers(),
        body: jsonEncode({'email': cleanEmail, 'password': password}),
      );
      final body = _decodeMap(res.body);
      if (res.statusCode >= 400) {
        final rawMsg = _extractAuthError(body, 'Invalid email or password.');
        if (rawMsg.toLowerCase().contains('not confirmed')) {
          final now = DateTime.now().millisecondsSinceEpoch;
          _pendingOtp = PendingOtpChallenge(
            mode: OtpFlowMode.signup,
            email: cleanEmail,
            expiresAtMs: now + _otpTtlMs,
            resendAvailableAtMs: now,
            attemptsRemaining: _maxOtpAttempts,
            maxAttempts: _maxOtpAttempts,
          );
          notifyListeners();
          return const CloudOpResult(
            success: false,
            needsOtp: true,
            message: 'Please verify your email with the OTP code first.',
          );
        }
        return CloudOpResult(success: false, message: rawMsg);
      }

      final nextSession = _sessionFromAuthPayload(body);
      if (_session != null && _session!.userId != nextSession.userId) {
        await db.purgeScopeCache(_session!.userId);
      }
      _pendingOtp = null;
      await _persistAndHydrate(nextSession);
      return const CloudOpResult(success: true);
    } catch (e) {
      return CloudOpResult(success: false, message: e.toString());
    }
  }

  Future<CloudOpResult> requestPasswordReset(String email) async {
    final cleanEmail = email.trim().toLowerCase();
    if (cleanEmail.isEmpty || !cleanEmail.contains('@')) {
      return const CloudOpResult(
        success: false,
        message: 'Enter the email address for your account.',
      );
    }
    if (!isConfigured) {
      return const CloudOpResult(
        success: false,
        message: 'Cloud account backend is not configured.',
      );
    }
    try {
      final res = await _client.post(
        Uri.parse('$_url/auth/v1/recover'),
        headers: _headers(),
        body: jsonEncode({'email': cleanEmail}),
      );
      if (res.statusCode >= 400) {
        final body = _decodeMap(res.body);
        return CloudOpResult(
          success: false,
          message: _extractAuthError(body, 'Could not start password reset.'),
        );
      }
      final now = DateTime.now().millisecondsSinceEpoch;
      _pendingOtp = PendingOtpChallenge(
        mode: OtpFlowMode.recovery,
        email: cleanEmail,
        expiresAtMs: now + _otpTtlMs,
        resendAvailableAtMs: now + _resendCooldownMs,
        attemptsRemaining: _maxOtpAttempts,
        maxAttempts: _maxOtpAttempts,
      );
      notifyListeners();
      return CloudOpResult(
        success: true,
        needsOtp: true,
        message: 'If an account exists for $cleanEmail, a reset OTP was sent.',
      );
    } catch (e) {
      return CloudOpResult(success: false, message: e.toString());
    }
  }

  Future<CloudOpResult> completePasswordReset({
    required String email,
    required String code,
    required String newPassword,
  }) async {
    final cleanEmail = email.trim().toLowerCase();
    final cleanCode = code.replaceAll(RegExp(r'\s+'), '');
    if (cleanCode.length < 6) {
      return const CloudOpResult(
        success: false,
        message: 'Enter the 6-digit reset OTP.',
      );
    }
    if (newPassword.length < 8) {
      return const CloudOpResult(
        success: false,
        message: 'New password must be at least 8 characters long.',
      );
    }
    final pending = _pendingOtp;
    final now = DateTime.now().millisecondsSinceEpoch;
    if (pending != null && pending.email == cleanEmail) {
      if (now > pending.expiresAtMs) {
        return const CloudOpResult(
          success: false,
          message: 'Reset OTP has expired. Request a new code.',
        );
      }
      if (pending.attemptsRemaining <= 0) {
        return const CloudOpResult(
          success: false,
          message: 'Too many failed reset attempts. Request a new code.',
        );
      }
    }
    if (!isConfigured) {
      return const CloudOpResult(
        success: false,
        message: 'Cloud account backend is not configured.',
      );
    }

    try {
      final verifyRes = await _client.post(
        Uri.parse('$_url/auth/v1/verify'),
        headers: _headers(),
        body: jsonEncode({
          'type': 'recovery',
          'email': cleanEmail,
          'token': cleanCode,
        }),
      );
      final verifyBody = _decodeMap(verifyRes.body);
      final accessToken = verifyBody['access_token']?.toString() ?? '';
      if (verifyRes.statusCode >= 400 || accessToken.isEmpty) {
        final rawMsg = _extractAuthError(verifyBody, 'Invalid or expired reset code.');
        final expired = rawMsg.toLowerCase().contains('expired');
        if (pending != null && pending.email == cleanEmail) {
          _pendingOtp = pending.copyWith(
            expiresAtMs: expired ? 0 : pending.expiresAtMs,
            resendAvailableAtMs: expired
                ? DateTime.now().millisecondsSinceEpoch
                : pending.resendAvailableAtMs,
            attemptsRemaining: (pending.attemptsRemaining - 1).clamp(0, _maxOtpAttempts),
          );
          notifyListeners();
        }
        return CloudOpResult(success: false, message: rawMsg);
      }

      final updateRes = await _client.put(
        Uri.parse('$_url/auth/v1/user'),
        headers: _headers(bearer: accessToken),
        body: jsonEncode({'password': newPassword}),
      );
      if (updateRes.statusCode >= 400) {
        final updBody = _decodeMap(updateRes.body);
        return CloudOpResult(
          success: false,
          message: _extractAuthError(updBody, 'Failed to update password.'),
        );
      }

      _pendingOtp = null;
      await _persistAndHydrate(_sessionFromAuthPayload(verifyBody));
      return const CloudOpResult(
        success: true,
        message: 'Password updated successfully.',
      );
    } catch (e) {
      return CloudOpResult(success: false, message: e.toString());
    }
  }

  Future<CloudOpResult> updateUsernameHandle(String username) async {
    final clean = username.trim();
    if (!usernameRegex.hasMatch(clean)) {
      return const CloudOpResult(
        success: false,
        message: 'Username must be 3–24 characters using letters, numbers, or underscores.',
      );
    }
    final active = _session;
    if (!isConfigured || active == null) {
      return const CloudOpResult(success: false, message: 'Sign in first.');
    }
    try {
      final res = await _client.patch(
        Uri.parse('$_url/rest/v1/profiles?id=eq.${Uri.encodeComponent(active.userId)}'),
        headers: {
          ..._headers(bearer: active.accessToken),
          'Prefer': 'return=representation',
        },
        body: jsonEncode({
          'username': clean,
          'updated_at': DateTime.now().toUtc().toIso8601String(),
        }),
      );
      if (res.statusCode >= 400) {
        if (res.body.toLowerCase().contains('unique') ||
            res.body.contains('23505')) {
          return CloudOpResult(
            success: false,
            message: 'Username "@$clean" is already taken.',
          );
        }
        return CloudOpResult(success: false, message: 'Could not update username.');
      }
      final updated = CloudUserSession(
        userId: active.userId,
        email: active.email,
        username: clean,
        accessToken: active.accessToken,
        refreshToken: active.refreshToken,
        expiresAtMs: active.expiresAtMs,
      );
      _session = updated;
      await NativeBridge.secureWrite(_vaultKey, jsonEncode(updated.toJson()));
      notifyListeners();
      return const CloudOpResult(success: true);
    } catch (e) {
      return CloudOpResult(success: false, message: e.toString());
    }
  }

  Future<void> signOut() async {
    final prev = _session;
    _session = null;
    _pendingOtp = null;
    _syncPhase = CloudSyncPhase.idle;
    _syncError = null;
    _pendingOutboxCount = 0;
    _pendingImportLikesCount = null;
    _pendingImportPlaylistsCount = null;
    db.setActiveScope(null);
    onLibraryUpdated?.call();
    notifyListeners();

    if (prev != null) {
      await db.purgeScopeCache(prev.userId);
    }
    await NativeBridge.secureDelete(_vaultKey);
    if (isConfigured && prev != null) {
      try {
        await _client.post(
          Uri.parse('$_url/auth/v1/logout'),
          headers: _headers(bearer: prev.accessToken),
        );
      } catch (_) {}
    }
  }

  Future<CloudOpResult> deleteAccount(String confirmationText) async {
    final active = _session;
    if (!isConfigured || active == null) {
      return const CloudOpResult(
        success: false,
        message: 'No active signed-in cloud account.',
      );
    }
    final trimmed = confirmationText.trim();
    if (trimmed != active.username && trimmed != 'DELETE') {
      return CloudOpResult(
        success: false,
        message: 'Type "${active.username}" or "DELETE" to permanently delete your account.',
      );
    }
    try {
      final res = await _client.post(
        Uri.parse('$_url/functions/v1/delete-account'),
        headers: _headers(bearer: active.accessToken),
      );
      final body = _decodeMap(res.body);
      if (res.statusCode >= 400 || body['deleted'] != true) {
        return CloudOpResult(
          success: false,
          message: body['error']?.toString() ?? 'Could not delete account.',
        );
      }
      await db.purgeScopeCache(active.userId);
      await NativeBridge.secureDelete(_vaultKey);
      _session = null;
      _pendingOtp = null;
      _syncPhase = CloudSyncPhase.idle;
      _syncError = null;
      _pendingOutboxCount = 0;
      _pendingImportLikesCount = null;
      _pendingImportPlaylistsCount = null;
      db.setActiveScope(null);
      onLibraryUpdated?.call();
      notifyListeners();
      return const CloudOpResult(success: true);
    } catch (e) {
      return CloudOpResult(success: false, message: e.toString());
    }
  }

  Future<bool> fetchCloudLibrary() async {
    final active = _session;
    if (!isConfigured || active == null) return false;
    _syncPhase = CloudSyncPhase.syncing;
    _syncError = null;
    notifyListeners();

    try {
      final res = await _client.post(
        Uri.parse('$_url/rest/v1/rpc/get_cloud_library'),
        headers: _headers(bearer: active.accessToken),
        body: '{}',
      );
      if (res.statusCode >= 400) {
        throw Exception('Cloud sync error (${res.statusCode})');
      }
      final body = _decodeMap(res.body);
      final rawLikes = (body['likes'] as List<dynamic>?) ?? const [];
      final rawPlaylists = (body['playlists'] as List<dynamic>?) ?? const [];

      final likes = rawLikes
          .whereType<Map<String, dynamic>>()
          .map(WavelengthTrack.fromJson)
          .where((t) => t.id.isNotEmpty)
          .toList();

      final playlists = rawPlaylists.whereType<Map<String, dynamic>>().map((p) {
        final tracks = (p['tracks'] as List<dynamic>?)
                ?.whereType<Map<String, dynamic>>()
                .map(WavelengthTrack.fromJson)
                .toList() ??
            const <WavelengthTrack>[];
        final createdIso = p['createdAt']?.toString();
        final updatedIso = p['updatedAt']?.toString();
        return WavelengthPlaylist(
          id: p['id']?.toString() ?? '',
          name: (p['title'] ?? p['name'])?.toString() ?? 'Untitled Playlist',
          description: p['description']?.toString() ?? '',
          artworkUrl: (p['coverArt'] ?? p['artworkUrl'])?.toString() ?? '',
          isSystem: false,
          isPublic: p['isPublic'] as bool? ?? false,
          trackCount: tracks.length,
          createdAtMs: createdIso != null
              ? (DateTime.tryParse(createdIso)?.millisecondsSinceEpoch ?? 0)
              : 0,
          updatedAtMs: updatedIso != null
              ? (DateTime.tryParse(updatedIso)?.millisecondsSinceEpoch ?? 0)
              : 0,
          tracks: tracks,
        );
      }).toList();

      await db.replaceCloudScopeLibrary(active.userId, likes, playlists);
      final candidate = await db.getGuestImportCandidate(active.userId);
      _pendingImportLikesCount = candidate?.likes.length;
      _pendingImportPlaylistsCount = candidate?.playlists.length;
      _pendingOutboxCount = (await db.getPendingSyncOps(active.userId)).length;
      _syncPhase = CloudSyncPhase.synced;
      _syncError = null;
      onLibraryUpdated?.call();
      notifyListeners();
      return true;
    } catch (e) {
      _syncPhase = CloudSyncPhase.error;
      _syncError = e.toString().replaceFirst('Exception: ', '');
      _pendingOutboxCount = (await db.getPendingSyncOps(active.userId)).length;
      notifyListeners();
      return false;
    }
  }

  Future<void> flushOutbox() {
    if (_flushFuture != null) return _flushFuture!;
    _flushFuture = _doFlushOutbox().whenComplete(() {
      _flushFuture = null;
    });
    return _flushFuture!;
  }

  Future<void> _doFlushOutbox() async {
    final active = _session;
    if (!isConfigured || active == null) return;
    var queue = await db.getPendingSyncOps(active.userId);
    _pendingOutboxCount = queue.length;
    if (queue.isEmpty) {
      notifyListeners();
      return;
    }
    _syncPhase = CloudSyncPhase.syncing;
    _syncError = null;
    notifyListeners();

    var hadConflict = false;
    for (final op in queue) {
      try {
        final conflict = await _applyRemoteOp(active, op);
        await db.deleteSyncOp(op.id);
        if (conflict) hadConflict = true;
      } catch (e) {
        _syncPhase = CloudSyncPhase.error;
        _syncError = 'Sync paused — changes queued safely for retry.';
        _pendingOutboxCount = (await db.getPendingSyncOps(active.userId)).length;
        notifyListeners();
        return;
      }
    }

    await fetchCloudLibrary();
    if (hadConflict) {
      onConflictNotice?.call(
        'Library updated from another device to preserve newer deletes/changes.',
      );
    }
  }

  Future<bool> _applyRemoteOp(CloudUserSession active, SyncOutboxEntry op) async {
    final p = op.payload;
    late final String rpcName;
    late final Map<String, dynamic> rpcBody;

    switch (op.opType) {
      case 'like':
        final track = Map<String, dynamic>.from(p['track'] as Map);
        final rawId = track['id']?.toString() ?? '';
        final provider = track['provider']?.toString() ??
            (rawId.contains(':') ? rawId.split(':').first : 'official');
        final providerTrackId = track['providerTrackId']?.toString() ??
            (rawId.contains(':') ? rawId.substring(rawId.indexOf(':') + 1) : rawId);
        rpcName = 'sync_like_mutation';
        rpcBody = {
          'p_track_key': rawId,
          'p_provider': provider,
          'p_provider_track_id': providerTrackId,
          'p_track_payload': track,
          'p_liked': p['liked'] == true,
          'p_client_ts': p['clientTs'],
          'p_mutation_id': p['mutationId'],
        };
        break;
      case 'create_playlist':
        final tracks = (p['tracks'] as List<dynamic>?) ?? const [];
        rpcName = 'create_playlist_mutation';
        rpcBody = {
          'p_id': p['playlistId'],
          'p_title': p['title'],
          'p_description': p['description'] ?? '',
          'p_artwork_url': p['artworkUrl'],
          'p_tracks': tracks,
          'p_client_ts': p['clientTs'],
          'p_mutation_id': p['mutationId'],
        };
        break;
      case 'rename_playlist':
        rpcName = 'rename_playlist_mutation';
        rpcBody = {
          'p_playlist_id': p['playlistId'],
          'p_title': p['title'],
          'p_description': p['description'],
          'p_expected_updated_at': p['expectedUpdatedAt'],
          'p_client_ts': p['clientTs'],
          'p_mutation_id': p['mutationId'],
        };
        break;
      case 'delete_playlist':
        rpcName = 'delete_playlist_mutation';
        rpcBody = {
          'p_playlist_id': p['playlistId'],
          'p_client_ts': p['clientTs'],
          'p_mutation_id': p['mutationId'],
        };
        break;
      case 'add_track':
        final track = Map<String, dynamic>.from(p['track'] as Map);
        final rawId = track['id']?.toString() ?? '';
        final provider = track['provider']?.toString() ??
            (rawId.contains(':') ? rawId.split(':').first : 'official');
        final providerTrackId = track['providerTrackId']?.toString() ??
            (rawId.contains(':') ? rawId.substring(rawId.indexOf(':') + 1) : rawId);
        rpcName = 'add_playlist_track_mutation';
        rpcBody = {
          'p_playlist_id': p['playlistId'],
          'p_track_key': rawId,
          'p_provider': provider,
          'p_provider_track_id': providerTrackId,
          'p_track_payload': track,
          'p_client_ts': p['clientTs'],
          'p_mutation_id': p['mutationId'],
        };
        break;
      case 'remove_track':
        rpcName = 'remove_playlist_track_mutation';
        rpcBody = {
          'p_playlist_id': p['playlistId'],
          'p_track_key': p['trackId'],
          'p_client_ts': p['clientTs'],
          'p_mutation_id': p['mutationId'],
        };
        break;
      case 'reorder_playlist':
        rpcName = 'reorder_playlist_items';
        rpcBody = {
          'p_playlist_id': p['playlistId'],
          'p_ordered_track_keys': p['orderedTrackIds'],
          'p_expected_updated_at': p['expectedUpdatedAt'],
          'p_mutation_id': p['mutationId'],
        };
        break;
      default:
        return false;
    }

    final res = await _client.post(
      Uri.parse('$_url/rest/v1/rpc/$rpcName'),
      headers: _headers(bearer: active.accessToken),
      body: jsonEncode(rpcBody),
    );
    if (res.statusCode >= 400) {
      throw Exception('RPC $rpcName failed (${res.statusCode})');
    }
    final decoded = _decodeMap(res.body);
    return decoded['staleRejected'] == true || decoded['conflict'] != null;
  }

  Future<({bool success, int importedLikes, int importedPlaylists, String? message})>
      importLocalGuestLibrary() async {
    final active = _session;
    if (!isConfigured || active == null) {
      return (
        success: false,
        importedLikes: 0,
        importedPlaylists: 0,
        message: 'Sign in first.',
      );
    }
    final candidate = await db.getGuestImportCandidate(active.userId);
    if (candidate == null) {
      _pendingImportLikesCount = null;
      _pendingImportPlaylistsCount = null;
      notifyListeners();
      return (success: true, importedLikes: 0, importedPlaylists: 0, message: null);
    }

    final sig = jsonEncode({
      'l': candidate.likes.map((t) => t.id).toList(),
      'p': candidate.playlists
          .map((pl) => [pl.id, pl.name, pl.tracks.map((t) => t.id).toList()])
          .toList(),
    });
    var hash = 2166136261;
    for (final c in sig.codeUnits) {
      hash ^= c;
      hash = (hash * 16777619) & 0xFFFFFFFF;
    }
    final mutationId = 'import_${active.userId}_${hash.toRadixString(16)}';

    try {
      _syncPhase = CloudSyncPhase.syncing;
      notifyListeners();

      final res = await _client.post(
        Uri.parse('$_url/rest/v1/rpc/import_local_library'),
        headers: _headers(bearer: active.accessToken),
        body: jsonEncode({
          'p_likes': candidate.likes.map((t) => t.toCloudJson()).toList(),
          'p_playlists': candidate.playlists
              .map((pl) => {
                    'id': pl.id,
                    'title': pl.name,
                    'description': pl.description,
                    'coverArt': pl.artworkUrl,
                    'tracks': pl.tracks.map((t) => t.toCloudJson()).toList(),
                  })
              .toList(),
          'p_mutation_id': mutationId,
        }),
      );
      if (res.statusCode >= 400) {
        throw Exception('Import failed (${res.statusCode})');
      }
      final body = _decodeMap(res.body);
      _pendingImportLikesCount = null;
      _pendingImportPlaylistsCount = null;
      await fetchCloudLibrary();
      return (
        success: true,
        importedLikes: (body['importedLikes'] as num?)?.toInt() ?? 0,
        importedPlaylists: (body['importedPlaylists'] as num?)?.toInt() ?? 0,
        message: null,
      );
    } catch (e) {
      _syncPhase = CloudSyncPhase.error;
      _syncError = e.toString().replaceFirst('Exception: ', '');
      notifyListeners();
      return (
        success: false,
        importedLikes: 0,
        importedPlaylists: 0,
        message: 'Import interrupted. Local and cloud data kept safe.',
      );
    }
  }

  void dismissLocalImportOffer() {
    _pendingImportLikesCount = null;
    _pendingImportPlaylistsCount = null;
    notifyListeners();
  }

  Future<void> _persistAndHydrate(CloudUserSession session) async {
    _session = session;
    await NativeBridge.secureWrite(_vaultKey, jsonEncode(session.toJson()));
    await _hydrateSession(session);
  }

  Future<void> _hydrateSession(CloudUserSession session) async {
    try {
      final profRes = await _client.get(
        Uri.parse(
          '$_url/rest/v1/profiles?id=eq.${Uri.encodeComponent(session.userId)}&select=username',
        ),
        headers: _headers(bearer: session.accessToken),
      );
      if (profRes.statusCode >= 200 && profRes.statusCode < 300) {
        final decoded = jsonDecode(profRes.body);
        if (decoded is List && decoded.isNotEmpty) {
          final uname = decoded.first['username']?.toString() ?? '';
          if (uname.isNotEmpty && uname != session.username) {
            _session = CloudUserSession(
              userId: session.userId,
              email: session.email,
              username: uname,
              accessToken: session.accessToken,
              refreshToken: session.refreshToken,
              expiresAtMs: session.expiresAtMs,
            );
            await NativeBridge.secureWrite(
              _vaultKey,
              jsonEncode(_session!.toJson()),
            );
          }
        }
      }
    } catch (_) {}

    db.setActiveScope(session.userId);
    await fetchCloudLibrary();
    await flushOutbox();
  }

  Future<void> _refreshAccessToken() async {
    final active = _session;
    if (active == null || active.refreshToken.isEmpty) return;
    try {
      final res = await _client.post(
        Uri.parse('$_url/auth/v1/token?grant_type=refresh_token'),
        headers: _headers(),
        body: jsonEncode({'refresh_token': active.refreshToken}),
      );
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final next = _sessionFromAuthPayload(
          _decodeMap(res.body),
          fallbackUsername: active.username,
        );
        _session = next;
        await NativeBridge.secureWrite(_vaultKey, jsonEncode(next.toJson()));
      }
    } catch (_) {}
  }

  CloudUserSession _sessionFromAuthPayload(
    Map<String, dynamic> body, {
    String? fallbackUsername,
  }) {
    final user = body['user'] is Map<String, dynamic>
        ? body['user'] as Map<String, dynamic>
        : const <String, dynamic>{};
    final meta = user['user_metadata'] is Map<String, dynamic>
        ? user['user_metadata'] as Map<String, dynamic>
        : const <String, dynamic>{};
    final email = user['email']?.toString() ?? '';
    final username = meta['username']?.toString() ??
        fallbackUsername ??
        (email.contains('@') ? email.split('@').first : 'listener');
    final expiresIn = (body['expires_in'] as num?)?.toInt() ?? 3600;
    return CloudUserSession(
      userId: user['id']?.toString() ?? '',
      email: email,
      username: username,
      accessToken: body['access_token']?.toString() ?? '',
      refreshToken: body['refresh_token']?.toString() ?? '',
      expiresAtMs: DateTime.now().millisecondsSinceEpoch + expiresIn * 1000,
    );
  }

  Map<String, dynamic> _decodeMap(String raw) {
    if (raw.trim().isEmpty) return const {};
    try {
      final d = jsonDecode(raw);
      return d is Map<String, dynamic> ? d : const {};
    } catch (_) {
      return const {};
    }
  }

  String _extractAuthError(Map<String, dynamic> body, String fallback) {
    return body['msg']?.toString() ??
        body['error_description']?.toString() ??
        body['message']?.toString() ??
        body['error']?.toString() ??
        fallback;
  }
}
