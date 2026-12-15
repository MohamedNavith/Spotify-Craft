'use client';

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  AtSign,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { notify } from '../../components/InterfaceEffects';
import { useAuthStore } from '../../stores/useAuthStore';

export default function RegisterPage() {
  const router = useRouter();
  const {
    isAuthenticated,
    isCloudConfigured,
    pendingOtp,
    clearPendingOtp,
    refreshCloudConfigStatus,
    checkUsernameAvailable,
    register,
    verifySignupOtp,
    resendOtp,
    updateUsernameHandle,
  } = useAuthStore();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [fixUsername, setFixUsername] = useState('');
  const [needsUsernameFix, setNeedsUsernameFix] = useState(false);

  const [usernameCheck, setUsernameCheck] = useState<{
    checking: boolean;
    valid?: boolean;
    available?: boolean;
    message?: string;
  }>({ checking: false });

  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeSignupOtp = pendingOtp?.mode === 'signup' ? pendingOtp : null;

  useEffect(() => {
    refreshCloudConfigStatus();
  }, [refreshCloudConfigStatus]);

  useEffect(() => {
    if (!activeSignupOtp) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeSignupOtp]);

  useEffect(() => {
    if (isAuthenticated && !needsUsernameFix && !activeSignupOtp) {
      router.replace('/');
    }
  }, [isAuthenticated, needsUsernameFix, activeSignupOtp, router]);

  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed) {
      setUsernameCheck({ checking: false });
      return;
    }
    if (!/^[A-Za-z0-9_]{3,24}$/.test(trimmed)) {
      setUsernameCheck({
        checking: false,
        valid: false,
        available: false,
        message: 'Use 3–24 letters, numbers, or underscores.',
      });
      return;
    }
    if (!isCloudConfigured) {
      setUsernameCheck({ checking: false, valid: true });
      return;
    }

    let cancelled = false;
    setUsernameCheck({ checking: true });
    const timer = window.setTimeout(async () => {
      const res = await checkUsernameAvailable(trimmed);
      if (!cancelled) {
        setUsernameCheck({
          checking: false,
          valid: res.valid,
          available: res.available,
          message: res.message,
        });
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, isCloudConfigured, checkUsernameAvailable]);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    const result = await register(email, password, username);
    setLoading(false);

    if (result.needsOtp) {
      setOtpCode('');
      setInfo(result.message || `Verification code sent to ${email.trim().toLowerCase()}.`);
      return;
    }
    if (result.success) {
      notify(`Signed in as @${username.trim()}`);
      router.push('/');
    } else {
      setError(result.message || 'Registration failed. Please try again.');
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSignupOtp) return;
    setError('');
    setInfo('');
    setLoading(true);

    const result = await verifySignupOtp(activeSignupOtp.email, otpCode);
    setLoading(false);

    if (result.needsUsernameFix) {
      setNeedsUsernameFix(true);
      setFixUsername('');
      setError(result.message || 'Choose a different unique username to finish.');
      return;
    }

    if (result.success) {
      notify('Account verified and synced');
      router.push('/');
    } else {
      setError(result.message || 'Invalid verification code.');
    }
  };

  const handleResend = async () => {
    if (!activeSignupOtp) return;
    setError('');
    setInfo('');
    setResending(true);
    const result = await resendOtp('signup', activeSignupOtp.email);
    setResending(false);

    if (result.success) {
      setOtpCode('');
      setInfo(result.message || 'Sent a fresh verification code.');
    } else {
      setError(result.message || 'Could not resend verification code.');
    }
  };

  const handleUsernameFixSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await updateUsernameHandle(fixUsername);
    setLoading(false);
    if (res.success) {
      setNeedsUsernameFix(false);
      notify(`Username updated to @${fixUsername.trim()}`);
      router.push('/');
    } else {
      setError(res.message || 'Could not update username.');
    }
  };

  const expiresInSec = activeSignupOtp
    ? Math.max(0, Math.ceil((activeSignupOtp.expiresAt - nowMs) / 1000))
    : 0;
  const resendWaitSec = activeSignupOtp
    ? Math.max(0, Math.ceil((activeSignupOtp.resendAvailableAt - nowMs) / 1000))
    : 0;
  const expiryText =
    expiresInSec > 0
      ? `${Math.floor(expiresInSec / 60)}:${String(expiresInSec % 60).padStart(2, '0')}`
      : 'Expired';

  return (
    <div className="min-h-full flex flex-col items-center justify-center p-6 bg-gradient-to-b from-spotify-elevated/40 to-spotify-base select-none">
      <div className="w-full max-w-md flex flex-col items-center gap-5 bg-spotify-card border border-white/10 p-5 sm:p-8 rounded-2xl shadow-sm backdrop-blur-xl">
        <div className="text-center">
          <h1 className="text-2xl md:text-3xl font-black text-white">
            {needsUsernameFix
              ? 'Choose your handle'
              : activeSignupOtp
                ? 'Verify your email'
                : 'Create your Wavelength account'}
          </h1>
          <p className="mt-2 text-xs text-spotify-subtext">
            {needsUsernameFix
              ? 'Your email is confirmed. Pick a unique @username for your profile.'
              : activeSignupOtp
                ? `Enter the single-use 6-digit OTP sent to ${activeSignupOtp.email}.`
                : 'Your unique @username identifies your profile. Liked songs and playlists sync safely across devices.'}
          </p>
        </div>

        {!isCloudConfigured && (
          <div
            role="status"
            className="w-full p-3 bg-amber-950/60 border border-amber-500/40 rounded-xl text-amber-200 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <span>
              Cloud account backend is not configured (`NEXT_PUBLIC_SUPABASE_URL` /
              `NEXT_PUBLIC_SUPABASE_ANON_KEY`). Local guest library remains available.
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="w-full p-3 bg-red-950/80 border border-red-500/50 rounded-xl text-red-200 text-xs font-medium"
          >
            {error}
          </div>
        )}

        {info && (
          <div
            role="status"
            className="w-full p-3 bg-emerald-950/70 border border-emerald-500/40 rounded-xl text-emerald-200 text-xs font-medium"
          >
            {info}
          </div>
        )}

        {needsUsernameFix ? (
          <form onSubmit={handleUsernameFixSubmit} className="w-full flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="fix-username" className="text-sm font-bold text-spotify-text">
                Unique Username
              </label>
              <div className="relative flex items-center">
                <AtSign className="w-4 h-4 text-spotify-subtext absolute left-3.5 pointer-events-none" />
                <input
                  id="fix-username"
                  type="text"
                  required
                  value={fixUsername}
                  onChange={(e) => setFixUsername(e.target.value)}
                  placeholder="your_handle"
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-spotify-subtext focus:border-spotify-green outline-none transition-colors"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-spotify-green hover:bg-spotify-green-hover text-black font-extrabold text-sm rounded-full transition-transform active:scale-95 disabled:opacity-50 shadow-lg flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{loading ? 'Saving handle...' : 'Save Username & Continue'}</span>
            </button>
          </form>
        ) : activeSignupOtp ? (
          <form onSubmit={handleOtpSubmit} className="w-full flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="signup-otp" className="text-sm font-bold text-spotify-text">
                  Email Verification Code
                </label>
                <span
                  data-testid="otp-expiry"
                  className={`text-xs font-mono ${
                    expiresInSec === 0 ? 'text-red-400' : 'text-spotify-green'
                  }`}
                >
                  {expiresInSec > 0 ? `Expires ${expiryText}` : 'Code expired'}
                </span>
              </div>
              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-spotify-subtext absolute left-3.5 pointer-events-none" />
                <input
                  id="signup-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={8}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="6-digit code"
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-base tracking-[0.28em] font-mono text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:text-spotify-subtext focus:border-spotify-green outline-none transition-colors"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-spotify-subtext mt-0.5">
                <span>
                  Attempts remaining: {activeSignupOtp.attemptsRemaining} / {activeSignupOtp.maxAttempts}
                </span>
                <span>Single-use code</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={
                loading ||
                expiresInSec === 0 ||
                activeSignupOtp.attemptsRemaining <= 0 ||
                otpCode.length < 6
              }
              className="w-full py-3 bg-spotify-green hover:bg-spotify-green-hover text-black font-extrabold text-sm rounded-full transition-transform active:scale-95 disabled:opacity-50 shadow-lg flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{loading ? 'Verifying...' : 'Verify & Create Account'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleResend}
                disabled={resending || resendWaitSec > 0}
                className="text-xs font-bold text-white hover:text-spotify-green disabled:text-spotify-subtext disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                <span>
                  {resendWaitSec > 0 ? `Resend OTP (${resendWaitSec}s)` : 'Resend OTP'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearPendingOtp();
                  setOtpCode('');
                  setError('');
                  setInfo('');
                }}
                className="text-xs text-spotify-subtext hover:text-white flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Edit email</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="w-full flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="register-username" className="text-sm font-bold text-spotify-text">
                Username
              </label>
              <div className="relative flex items-center">
                <AtSign className="w-4 h-4 text-spotify-subtext absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  id="register-username"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="your_unique_handle"
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-spotify-subtext focus:border-spotify-green outline-none transition-colors"
                />
              </div>
              {username.trim().length > 0 && (
                <div className="text-[11px] flex items-center gap-1.5 min-h-[16px]">
                  {usernameCheck.checking ? (
                    <span className="text-spotify-subtext flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" /> Checking handle availability...
                    </span>
                  ) : usernameCheck.valid === false || usernameCheck.available === false ? (
                    <span className="text-red-300">
                      {usernameCheck.message || 'Username unavailable'}
                    </span>
                  ) : usernameCheck.available ? (
                    <span className="text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> @{username.trim()} is available
                    </span>
                  ) : (
                    <span className="text-spotify-subtext">
                      Unique profile handle (3–24 chars: letters, numbers, underscore)
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="register-email" className="text-sm font-bold text-spotify-text">
                Email address
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-spotify-subtext absolute left-3.5 pointer-events-none" />
                <input
                  type="email"
                  id="register-email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@domain.com"
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-spotify-subtext focus:border-spotify-green outline-none transition-colors"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="register-password" className="text-sm font-bold text-spotify-text">
                Password
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-spotify-subtext absolute left-3.5 pointer-events-none" />
                <input
                  type="password"
                  id="register-password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-spotify-subtext focus:border-spotify-green outline-none transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || usernameCheck.available === false}
              className="w-full mt-1 py-3 bg-spotify-green hover:bg-spotify-green-hover text-black font-extrabold text-sm rounded-full transition-transform active:scale-95 disabled:opacity-50 shadow-lg flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{loading ? 'Sending verification code...' : 'Send Verification Code'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        )}

        <div className="w-full flex flex-col gap-2.5 pt-4 border-t border-white/10 text-center text-xs text-spotify-subtext">
          <p>
            Already have an account?{' '}
            <Link href="/login" className="text-white hover:text-spotify-green underline font-bold">
              Log in here
            </Link>
          </p>
          <p>
            <Link href="/" className="text-spotify-subtext hover:text-white underline">
              Continue locally without signing in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
