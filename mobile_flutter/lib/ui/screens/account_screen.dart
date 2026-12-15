import 'dart:async';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/theme.dart';
import '../../data/cloud_account_service.dart';
import '../../state/app_providers.dart';

enum _AuthScreenMode { signIn, signUp, verifyOtp, forgotRequest, forgotVerify }

class AccountScreen extends ConsumerStatefulWidget {
  const AccountScreen({super.key});

  @override
  ConsumerState<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends ConsumerState<AccountScreen> {
  _AuthScreenMode _mode = _AuthScreenMode.signIn;
  final _usernameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();
  final _newPasswordCtrl = TextEditingController();
  final _editHandleCtrl = TextEditingController();
  final _deleteConfirmCtrl = TextEditingController();

  bool _loading = false;
  bool _resending = false;
  bool _checkingUsername = false;
  bool? _usernameAvailable;
  String? _usernameHint;
  String? _error;
  String? _info;
  bool _showEditHandle = false;
  bool _showDeleteBox = false;
  Timer? _debounce;
  Timer? _countdownTimer;

  @override
  void initState() {
    super.initState();
    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && ref.read(cloudAccountProvider).pendingOtp != null) {
        setState(() {});
      }
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _countdownTimer?.cancel();
    _usernameCtrl.dispose();
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    _otpCtrl.dispose();
    _newPasswordCtrl.dispose();
    _editHandleCtrl.dispose();
    _deleteConfirmCtrl.dispose();
    super.dispose();
  }

  void _onUsernameChanged(String raw) {
    _debounce?.cancel();
    final trimmed = raw.trim();
    if (trimmed.isEmpty) {
      setState(() {
        _checkingUsername = false;
        _usernameAvailable = null;
        _usernameHint = null;
      });
      return;
    }
    if (!CloudAccountService.usernameRegex.hasMatch(trimmed)) {
      setState(() {
        _checkingUsername = false;
        _usernameAvailable = false;
        _usernameHint = 'Use 3–24 letters, numbers, or underscores.';
      });
      return;
    }
    setState(() {
      _checkingUsername = true;
      _usernameAvailable = null;
      _usernameHint = 'Checking availability...';
    });
    _debounce = Timer(const Duration(milliseconds: 300), () async {
      final res =
          await ref.read(cloudAccountProvider).checkUsernameAvailable(trimmed);
      if (!mounted) return;
      setState(() {
        _checkingUsername = false;
        _usernameAvailable = res.available;
        _usernameHint = res.available
            ? '@$trimmed is available'
            : (res.message ?? '@$trimmed is unavailable');
      });
    });
  }

  Future<void> _submitSignIn(CloudAccountService svc) async {
    setState(() {
      _loading = true;
      _error = null;
      _info = null;
    });
    final res = await svc.login(
      email: _emailCtrl.text,
      password: _passwordCtrl.text,
    );
    if (!mounted) return;
    setState(() => _loading = false);
    if (res.needsOtp) {
      _otpCtrl.clear();
      setState(() {
        _mode = _AuthScreenMode.verifyOtp;
        _info = res.message;
      });
    } else if (!res.success) {
      setState(() => _error = res.message);
    }
  }

  Future<void> _submitSignUp(CloudAccountService svc) async {
    setState(() {
      _loading = true;
      _error = null;
      _info = null;
    });
    final res = await svc.register(
      email: _emailCtrl.text,
      password: _passwordCtrl.text,
      username: _usernameCtrl.text,
    );
    if (!mounted) return;
    setState(() => _loading = false);
    if (res.needsOtp) {
      _otpCtrl.clear();
      setState(() {
        _mode = _AuthScreenMode.verifyOtp;
        _info = res.message;
      });
    } else if (!res.success) {
      setState(() => _error = res.message);
    }
  }

  Future<void> _submitVerifyOtp(CloudAccountService svc) async {
    final pending = svc.pendingOtp;
    final targetEmail = pending?.email ?? _emailCtrl.text;
    setState(() {
      _loading = true;
      _error = null;
      _info = null;
    });
    final res = await svc.verifySignupOtp(
      email: targetEmail,
      code: _otpCtrl.text,
    );
    if (!mounted) return;
    setState(() => _loading = false);
    if (res.needsUsernameFix) {
      setState(() {
        _showEditHandle = true;
        _info = res.message;
      });
    } else if (!res.success) {
      setState(() => _error = res.message);
    }
  }

  Future<void> _submitForgotRequest(CloudAccountService svc) async {
    setState(() {
      _loading = true;
      _error = null;
      _info = null;
    });
    final res = await svc.requestPasswordReset(_emailCtrl.text);
    if (!mounted) return;
    setState(() => _loading = false);
    if (res.success) {
      _otpCtrl.clear();
      _newPasswordCtrl.clear();
      setState(() {
        _mode = _AuthScreenMode.forgotVerify;
        _info = res.message;
      });
    } else {
      setState(() => _error = res.message);
    }
  }

  Future<void> _submitForgotComplete(CloudAccountService svc) async {
    final targetEmail = svc.pendingOtp?.email ?? _emailCtrl.text;
    setState(() {
      _loading = true;
      _error = null;
      _info = null;
    });
    final res = await svc.completePasswordReset(
      email: targetEmail,
      code: _otpCtrl.text,
      newPassword: _newPasswordCtrl.text,
    );
    if (!mounted) return;
    setState(() => _loading = false);
    if (!res.success) {
      setState(() => _error = res.message);
    }
  }

  Future<void> _handleResend(
    CloudAccountService svc,
    OtpFlowMode mode,
  ) async {
    final targetEmail = svc.pendingOtp?.email ?? _emailCtrl.text;
    setState(() {
      _resending = true;
      _error = null;
      _info = null;
    });
    final res = await svc.resendOtp(mode: mode, email: targetEmail);
    if (!mounted) return;
    setState(() {
      _resending = false;
      if (res.success) {
        _otpCtrl.clear();
        _info = res.message;
      } else {
        _error = res.message;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final svc = ref.watch(cloudAccountProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Wavelength Account',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: ListenableBuilder(
        listenable: svc,
        builder: (context, _) {
          final session = svc.session;
          if (session != null) {
            return _buildSignedInBody(context, svc, session);
          }
          return _buildAuthBody(context, svc);
        },
      ),
    );
  }

  Widget _buildSignedInBody(
    BuildContext context,
    CloudAccountService svc,
    CloudUserSession session,
  ) {
    final syncLabel = switch (svc.syncPhase) {
      CloudSyncPhase.syncing => 'Syncing with cloud...',
      CloudSyncPhase.offline =>
        'Offline (${svc.pendingOutboxCount} queued safely)',
      CloudSyncPhase.error => svc.syncError ?? 'Sync failed — tap Retry Sync',
      CloudSyncPhase.synced => svc.pendingOutboxCount > 0
          ? 'Saving ${svc.pendingOutboxCount} update(s)...'
          : 'Private Cloud Library Synced',
      CloudSyncPhase.idle => 'Connected',
    };

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 120),
      children: [
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Theme.of(context).cardColor,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: Colors.white12),
          ),
          child: Row(
            children: [
              CircleAvatar(
                radius: 26,
                backgroundColor: WavelengthColors.emerald,
                child: Text(
                  session.username.isNotEmpty
                      ? session.username[0].toUpperCase()
                      : 'W',
                  style: const TextStyle(
                    color: Colors.black,
                    fontWeight: FontWeight.w900,
                    fontSize: 20,
                  ),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '@${session.username}',
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      session.email,
                      style: const TextStyle(color: Colors.white60, fontSize: 12),
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: 'Edit @username',
                icon: const Icon(Icons.edit_outlined),
                onPressed: () {
                  _editHandleCtrl.text = session.username;
                  setState(() => _showEditHandle = !_showEditHandle);
                },
              ),
            ],
          ),
        ),
        if (_showEditHandle) ...[
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Theme.of(context).cardColor,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: Colors.white12),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Change unique @username',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _editHandleCtrl,
                        decoration: const InputDecoration(
                          prefixText: '@',
                          isDense: true,
                          border: OutlineInputBorder(),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton(
                      onPressed: _loading
                          ? null
                          : () async {
                              setState(() {
                                _loading = true;
                                _error = null;
                              });
                              final res = await svc
                                  .updateUsernameHandle(_editHandleCtrl.text);
                              if (!mounted) return;
                              setState(() {
                                _loading = false;
                                if (res.success) {
                                  _showEditHandle = false;
                                } else {
                                  _error = res.message;
                                }
                              });
                            },
                      style: FilledButton.styleFrom(
                        backgroundColor: WavelengthColors.emerald,
                        foregroundColor: Colors.black,
                      ),
                      child: const Text('Save'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
        if (_error != null) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.red.shade900.withValues(alpha: 0.45),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: Colors.redAccent.withValues(alpha: 0.5)),
            ),
            child: Text(_error!, style: const TextStyle(fontSize: 12)),
          ),
        ],
        if (_info != null) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: WavelengthColors.emerald.withValues(alpha: 0.16),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                  color: WavelengthColors.emerald.withValues(alpha: 0.4)),
            ),
            child: Text(_info!, style: const TextStyle(fontSize: 12)),
          ),
        ],
        const SizedBox(height: 14),
        ListTile(
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          tileColor: Theme.of(context).cardColor,
          leading: Icon(
            svc.syncPhase == CloudSyncPhase.error ||
                    svc.syncPhase == CloudSyncPhase.offline
                ? Icons.cloud_off_rounded
                : Icons.cloud_done_rounded,
            color: svc.syncPhase == CloudSyncPhase.error
                ? Colors.amberAccent
                : WavelengthColors.emerald,
          ),
          title: const Text('Cloud Sync Status',
              style: TextStyle(fontWeight: FontWeight.w700)),
          subtitle: Text(syncLabel, style: const TextStyle(fontSize: 12)),
          trailing: TextButton(
            onPressed: svc.syncPhase == CloudSyncPhase.syncing
                ? null
                : () async {
                    if (svc.pendingOutboxCount > 0) {
                      await svc.flushOutbox();
                    } else {
                      await svc.fetchCloudLibrary();
                    }
                  },
            child: const Text('Sync Now'),
          ),
        ),
        if (svc.hasPendingLocalImport) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: WavelengthColors.emerald.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                  color: WavelengthColors.emerald.withValues(alpha: 0.45)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Import Local Library to Account',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                ),
                const SizedBox(height: 4),
                Text(
                  'Found ${svc.pendingImportLikesCount} liked song(s) and '
                  '${svc.pendingImportPlaylistsCount} local playlist(s) stored on this device. '
                  'Safe to retry — your existing cloud tracks remain preserved.',
                  style: const TextStyle(fontSize: 12, color: Colors.white70),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    FilledButton(
                      onPressed: _loading
                          ? null
                          : () async {
                              setState(() {
                                _loading = true;
                                _error = null;
                              });
                              final res = await svc.importLocalGuestLibrary();
                              if (!mounted) return;
                              setState(() {
                                _loading = false;
                                if (res.success) {
                                  _info =
                                      'Imported ${res.importedLikes} likes and ${res.importedPlaylists} playlists.';
                                } else {
                                  _error = res.message;
                                }
                              });
                            },
                      style: FilledButton.styleFrom(
                        backgroundColor: WavelengthColors.emerald,
                        foregroundColor: Colors.black,
                      ),
                      child: const Text('Import Now'),
                    ),
                    const SizedBox(width: 8),
                    TextButton(
                      onPressed: svc.dismissLocalImportOffer,
                      child: const Text('Skip'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 18),
        OutlinedButton.icon(
          onPressed: () async {
            await svc.signOut();
          },
          icon: const Icon(Icons.logout_rounded),
          label: const Text('Sign Out (Keep Cloud Library Safe)'),
        ),
        const SizedBox(height: 16),
        if (!_showDeleteBox)
          TextButton.icon(
            onPressed: () => setState(() => _showDeleteBox = true),
            style: TextButton.styleFrom(foregroundColor: Colors.redAccent),
            icon: const Icon(Icons.delete_forever_outlined),
            label: const Text('Delete Account'),
          )
        else
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.red.shade900.withValues(alpha: 0.35),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: Colors.redAccent.withValues(alpha: 0.45)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Permanent Account Deletion',
                  style: TextStyle(
                      fontWeight: FontWeight.w800, color: Colors.redAccent),
                ),
                const SizedBox(height: 4),
                Text(
                  'Immediately deletes your account, profile, cloud liked songs, and cloud playlists. '
                  'Local guest data stored only on this phone remains untouched.\n'
                  'Type "${session.username}" or DELETE to confirm:',
                  style: const TextStyle(fontSize: 12, color: Colors.white70),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _deleteConfirmCtrl,
                  decoration: InputDecoration(
                    hintText: session.username,
                    isDense: true,
                    border: const OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    FilledButton(
                      onPressed: _loading
                          ? null
                          : () async {
                              setState(() {
                                _loading = true;
                                _error = null;
                              });
                              final res = await svc
                                  .deleteAccount(_deleteConfirmCtrl.text);
                              if (!mounted) return;
                              setState(() {
                                _loading = false;
                                if (!res.success) {
                                  _error = res.message;
                                } else {
                                  _showDeleteBox = false;
                                }
                              });
                            },
                      style: FilledButton.styleFrom(
                        backgroundColor: Colors.redAccent,
                        foregroundColor: Colors.white,
                      ),
                      child: const Text('Confirm Delete'),
                    ),
                    const SizedBox(width: 8),
                    TextButton(
                      onPressed: () => setState(() {
                        _showDeleteBox = false;
                        _deleteConfirmCtrl.clear();
                      }),
                      child: const Text('Cancel'),
                    ),
                  ],
                ),
              ],
            ),
          ),
      ],
    );
  }

  Widget _buildAuthBody(BuildContext context, CloudAccountService svc) {
    final pending = svc.pendingOtp;
    final nowMs = DateTime.now().millisecondsSinceEpoch;
    final expSec = pending != null
        ? ((pending.expiresAtMs - nowMs) / 1000).ceil().clamp(0, 3600)
        : 0;
    final resendSec = pending != null
        ? ((pending.resendAvailableAtMs - nowMs) / 1000).ceil().clamp(0, 3600)
        : 0;
    final expiryText = expSec > 0
        ? '${expSec ~/ 60}:${(expSec % 60).toString().padLeft(2, '0')}'
        : 'Expired';

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 120),
      children: [
        if (!svc.isConfigured)
          Container(
            margin: const EdgeInsets.only(bottom: 14),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.amber.shade900.withValues(alpha: 0.35),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: Colors.amberAccent.withValues(alpha: 0.4)),
            ),
            child: const Text(
              'Cloud accounts require a build configured with SUPABASE_URL and SUPABASE_ANON_KEY. Local offline playlists & likes work on this device without signing in.',
              style: TextStyle(fontSize: 12),
            ),
          ),
        if (_mode == _AuthScreenMode.signIn || _mode == _AuthScreenMode.signUp)
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: SegmentedButton<_AuthScreenMode>(
              segments: const [
                ButtonSegment(value: _AuthScreenMode.signIn, label: Text('Sign In')),
                ButtonSegment(value: _AuthScreenMode.signUp, label: Text('Create Account')),
              ],
              selected: {_mode},
              onSelectionChanged: (sel) {
                setState(() {
                  _mode = sel.first;
                  _error = null;
                  _info = null;
                });
              },
            ),
          ),
        if (_error != null) ...[
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.red.shade900.withValues(alpha: 0.45),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: Colors.redAccent.withValues(alpha: 0.5)),
            ),
            child: Text(_error!, style: const TextStyle(fontSize: 12)),
          ),
        ],
        if (_info != null) ...[
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: WavelengthColors.emerald.withValues(alpha: 0.16),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                  color: WavelengthColors.emerald.withValues(alpha: 0.4)),
            ),
            child: Text(_info!, style: const TextStyle(fontSize: 12)),
          ),
        ],
        if (_mode == _AuthScreenMode.signIn) ...[
          TextField(
            controller: _emailCtrl,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(
              labelText: 'Email',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _passwordCtrl,
            obscureText: true,
            decoration: const InputDecoration(
              labelText: 'Password',
              border: OutlineInputBorder(),
            ),
          ),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton(
              onPressed: () => setState(() {
                _mode = _AuthScreenMode.forgotRequest;
                _error = null;
                _info = null;
              }),
              child: const Text('Forgot password?'),
            ),
          ),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: _loading ? null : () => _submitSignIn(svc),
            style: FilledButton.styleFrom(
              backgroundColor: WavelengthColors.emerald,
              foregroundColor: Colors.black,
              minimumSize: const Size.fromHeight(48),
            ),
            child: Text(_loading ? 'Signing in...' : 'Log In'),
          ),
        ] else if (_mode == _AuthScreenMode.signUp) ...[
          TextField(
            controller: _usernameCtrl,
            onChanged: _onUsernameChanged,
            decoration: InputDecoration(
              labelText: 'Unique Username',
              prefixText: '@',
              helperText: _checkingUsername
                  ? 'Checking availability...'
                  : (_usernameHint ?? '3–24 letters, numbers, underscores'),
              helperStyle: TextStyle(
                color: _usernameAvailable == false
                    ? Colors.redAccent
                    : _usernameAvailable == true
                        ? WavelengthColors.emerald
                        : Colors.white60,
              ),
              border: const OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _emailCtrl,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(
              labelText: 'Email',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _passwordCtrl,
            obscureText: true,
            decoration: const InputDecoration(
              labelText: 'Password (min 8 characters)',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: (_loading || _usernameAvailable == false)
                ? null
                : () => _submitSignUp(svc),
            style: FilledButton.styleFrom(
              backgroundColor: WavelengthColors.emerald,
              foregroundColor: Colors.black,
              minimumSize: const Size.fromHeight(48),
            ),
            child: Text(_loading
                ? 'Sending Verification Code...'
                : 'Send Verification Code'),
          ),
        ] else if (_mode == _AuthScreenMode.verifyOtp) ...[
          Text(
            'Enter the 6-digit single-use OTP sent to ${pending?.email ?? _emailCtrl.text}',
            style: const TextStyle(fontSize: 13, color: Colors.white70),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _otpCtrl,
            keyboardType: TextInputType.number,
            maxLength: 8,
            decoration: InputDecoration(
              labelText: '6-digit Email OTP ($expiryText)',
              counterText: pending != null
                  ? 'Attempts remaining: ${pending.attemptsRemaining}/${pending.maxAttempts}'
                  : null,
              border: const OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: (_loading ||
                    expSec == 0 ||
                    (pending != null && pending.attemptsRemaining <= 0))
                ? null
                : () => _submitVerifyOtp(svc),
            style: FilledButton.styleFrom(
              backgroundColor: WavelengthColors.emerald,
              foregroundColor: Colors.black,
              minimumSize: const Size.fromHeight(48),
            ),
            child: Text(_loading ? 'Verifying...' : 'Verify & Create Account'),
          ),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              TextButton(
                onPressed: (_resending || resendSec > 0)
                    ? null
                    : () => _handleResend(svc, OtpFlowMode.signup),
                child: Text(resendSec > 0 ? 'Resend ($resendSec s)' : 'Resend OTP'),
              ),
              TextButton(
                onPressed: () {
                  svc.clearPendingOtp();
                  setState(() => _mode = _AuthScreenMode.signUp);
                },
                child: const Text('Back'),
              ),
            ],
          ),
        ] else if (_mode == _AuthScreenMode.forgotRequest) ...[
          TextField(
            controller: _emailCtrl,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(
              labelText: 'Account Email',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: _loading ? null : () => _submitForgotRequest(svc),
            style: FilledButton.styleFrom(
              backgroundColor: WavelengthColors.emerald,
              foregroundColor: Colors.black,
              minimumSize: const Size.fromHeight(48),
            ),
            child: Text(_loading ? 'Sending...' : 'Send Reset OTP'),
          ),
          TextButton(
            onPressed: () => setState(() => _mode = _AuthScreenMode.signIn),
            child: const Text('Back to Sign In'),
          ),
        ] else ...[
          Text(
            'Enter the reset OTP sent to ${pending?.email ?? _emailCtrl.text} ($expiryText)',
            style: const TextStyle(fontSize: 13, color: Colors.white70),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _otpCtrl,
            keyboardType: TextInputType.number,
            maxLength: 8,
            decoration: InputDecoration(
              labelText: 'Reset OTP Code',
              counterText: pending != null
                  ? 'Attempts remaining: ${pending.attemptsRemaining}/${pending.maxAttempts}'
                  : null,
              border: const OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _newPasswordCtrl,
            obscureText: true,
            decoration: const InputDecoration(
              labelText: 'New Password (min 8 characters)',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: (_loading ||
                    expSec == 0 ||
                    (pending != null && pending.attemptsRemaining <= 0))
                ? null
                : () => _submitForgotComplete(svc),
            style: FilledButton.styleFrom(
              backgroundColor: WavelengthColors.emerald,
              foregroundColor: Colors.black,
              minimumSize: const Size.fromHeight(48),
            ),
            child: Text(_loading ? 'Resetting...' : 'Reset Password & Log In'),
          ),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              TextButton(
                onPressed: (_resending || resendSec > 0)
                    ? null
                    : () => _handleResend(svc, OtpFlowMode.recovery),
                child: Text(resendSec > 0 ? 'Resend ($resendSec s)' : 'Resend OTP'),
              ),
              TextButton(
                onPressed: () {
                  svc.clearPendingOtp();
                  setState(() => _mode = _AuthScreenMode.signIn);
                },
                child: const Text('Back to Sign In'),
              ),
            ],
          ),
        ],
      ],
    );
  }
}
