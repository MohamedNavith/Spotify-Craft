'use client';

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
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

type LoginViewMode = 'signin' | 'verify-signup' | 'reset-request' | 'reset-verify';

export default function LoginPage() {
  const router = useRouter();
  const {
    isAuthenticated,
    isCloudConfigured,
    pendingOtp,
    clearPendingOtp,
    refreshCloudConfigStatus,
    login,
    verifySignupOtp,
    resendOtp,
    requestPasswordReset,
    completePasswordReset,
  } = useAuthStore();

  const [viewMode, setViewMode] = useState<LoginViewMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    refreshCloudConfigStatus();
  }, [refreshCloudConfigStatus]);

  useEffect(() => {
    if (pendingOtp?.mode === 'signup') {
      setEmail(pendingOtp.email);
      setViewMode('verify-signup');
    } else if (pendingOtp?.mode === 'recovery') {
      setEmail(pendingOtp.email);
      setViewMode('reset-verify');
    }
  }, [pendingOtp]);

  useEffect(() => {
    if (!pendingOtp) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pendingOtp]);

  useEffect(() => {
    if (isAuthenticated && !pendingOtp) {
      router.replace('/');
    }
  }, [isAuthenticated, pendingOtp, router]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    const result = await login(email, password);
    setLoading(false);

    if (result.needsOtp) {
      setOtpCode('');
      setViewMode('verify-signup');
      setInfo(result.message || 'Please enter your email verification OTP to continue.');
      return;
    }

    if (result.success) {
      notify('Welcome back');
      router.push('/');
    } else {
      setError(result.message || 'Login failed. Please check your credentials.');
    }
  };

  const handleVerifySignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = pendingOtp?.email || email;
    setError('');
    setInfo('');
    setLoading(true);

    const res = await verifySignupOtp(targetEmail, otpCode);
    setLoading(false);

    if (res.success) {
      notify('Email verified');
      router.push('/');
    } else {
      setError(res.message || 'Invalid verification code.');
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    const res = await requestPasswordReset(email);
    setLoading(false);

    if (res.success) {
      setOtpCode('');
      setNewPassword('');
      setViewMode('reset-verify');
      setInfo(res.message || `Password reset OTP sent to ${email.trim().toLowerCase()}.`);
    } else {
      setError(res.message || 'Could not send reset code.');
    }
  };

  const handleResetComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = pendingOtp?.email || email;
    setError('');
    setInfo('');
    setLoading(true);

    const res = await completePasswordReset(targetEmail, otpCode, newPassword);
    setLoading(false);

    if (res.success) {
      notify('Password updated and signed in');
      router.push('/');
    } else {
      setError(res.message || 'Could not verify reset code.');
    }
  };

  const handleResend = async (mode: 'signup' | 'recovery') => {
    const targetEmail = pendingOtp?.email || email;
    setError('');
    setInfo('');
    setResending(true);
    const res = await resendOtp(mode, targetEmail);
    setResending(false);

    if (res.success) {
      setOtpCode('');
      setInfo(res.message || 'Sent a fresh 6-digit OTP.');
    } else {
      setError(res.message || 'Unable to resend code.');
    }
  };

  const expiresInSec = pendingOtp
    ? Math.max(0, Math.ceil((pendingOtp.expiresAt - nowMs) / 1000))
    : 0;
  const resendWaitSec = pendingOtp
    ? Math.max(0, Math.ceil((pendingOtp.resendAvailableAt - nowMs) / 1000))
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
            {viewMode === 'signin'
              ? 'Sign in to Wavelength'
              : viewMode === 'verify-signup'
                ? 'Verify your email'
                : viewMode === 'reset-request'
                  ? 'Reset your password'
                  : 'Enter reset code'}
          </h1>
          <p className="mt-2 text-xs text-spotify-subtext">
            {viewMode === 'signin'
              ? 'Access your cloud liked songs, ordered playlists, and profile across devices.'
              : viewMode === 'verify-signup'
                ? `Enter the 6-digit code sent to ${pendingOtp?.email || email}.`
                : viewMode === 'reset-request'
                  ? 'We will email a single-use recovery code to verify your account.'
                  : `Enter the recovery code sent to ${pendingOtp?.email || email} and set a new password.`}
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
              `NEXT_PUBLIC_SUPABASE_ANON_KEY`). Local guest mode remains available.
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

        {viewMode === 'signin' && (
          <form onSubmit={handleSignIn} className="w-full flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="login-email" className="text-sm font-bold text-spotify-text">
                Email address
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-spotify-subtext absolute left-3.5 pointer-events-none" />
                <input
                  type="email"
                  id="login-email"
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
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-sm font-bold text-spotify-text">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    clearPendingOtp();
                    setError('');
                    setInfo('');
                    setViewMode('reset-request');
                  }}
                  className="text-xs text-spotify-subtext hover:text-spotify-green underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-spotify-subtext absolute left-3.5 pointer-events-none" />
                <input
                  type="password"
                  id="login-password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-spotify-subtext focus:border-spotify-green outline-none transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-1 py-3 bg-spotify-green hover:bg-spotify-green-hover text-black font-extrabold text-sm rounded-full transition-transform active:scale-95 disabled:opacity-50 shadow-lg flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{loading ? 'Signing in...' : 'Log In'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        )}

        {viewMode === 'verify-signup' && (
          <form onSubmit={handleVerifySignupOtp} className="w-full flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-verify-otp" className="text-sm font-bold text-spotify-text">
                  Email OTP
                </label>
                {pendingOtp && (
                  <span className="text-xs font-mono text-spotify-green">
                    {expiresInSec > 0 ? `Expires ${expiryText}` : 'Expired'}
                  </span>
                )}
              </div>
              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-spotify-subtext absolute left-3.5 pointer-events-none" />
                <input
                  id="login-verify-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={8}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="6-digit code"
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-base font-mono tracking-[0.25em] text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:text-spotify-subtext focus:border-spotify-green outline-none transition-colors"
                />
              </div>
              {pendingOtp && (
                <div className="text-[11px] text-spotify-subtext">
                  Attempts remaining: {pendingOtp.attemptsRemaining} / {pendingOtp.maxAttempts}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length < 6 || (pendingOtp ? pendingOtp.attemptsRemaining <= 0 || expiresInSec === 0 : false)}
              className="w-full py-3 bg-spotify-green hover:bg-spotify-green-hover text-black font-extrabold text-sm rounded-full transition-transform active:scale-95 disabled:opacity-50 shadow-lg flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{loading ? 'Verifying...' : 'Verify Email & Sign In'}</span>
            </button>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleResend('signup')}
                disabled={resending || resendWaitSec > 0}
                className="text-xs font-bold text-white hover:text-spotify-green disabled:text-spotify-subtext flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                <span>{resendWaitSec > 0 ? `Resend OTP (${resendWaitSec}s)` : 'Resend OTP'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearPendingOtp();
                  setViewMode('signin');
                  setError('');
                }}
                className="text-xs text-spotify-subtext hover:text-white flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to sign in</span>
              </button>
            </div>
          </form>
        )}

        {viewMode === 'reset-request' && (
          <form onSubmit={handleResetRequest} className="w-full flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reset-email" className="text-sm font-bold text-spotify-text">
                Account Email
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-spotify-subtext absolute left-3.5 pointer-events-none" />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@domain.com"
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
              <span>{loading ? 'Sending reset code...' : 'Send Reset OTP'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setViewMode('signin');
                setError('');
                setInfo('');
              }}
              className="text-xs text-spotify-subtext hover:text-white self-center flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to sign in</span>
            </button>
          </form>
        )}

        {viewMode === 'reset-verify' && (
          <form onSubmit={handleResetComplete} className="w-full flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="reset-otp" className="text-sm font-bold text-spotify-text">
                  Reset OTP Code
                </label>
                {pendingOtp && (
                  <span className="text-xs font-mono text-spotify-green">
                    {expiresInSec > 0 ? `Expires ${expiryText}` : 'Expired'}
                  </span>
                )}
              </div>
              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-spotify-subtext absolute left-3.5 pointer-events-none" />
                <input
                  id="reset-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={8}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="6-digit code"
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-base font-mono tracking-[0.25em] text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:text-spotify-subtext focus:border-spotify-green outline-none transition-colors"
                />
              </div>
              {pendingOtp && (
                <div className="text-[11px] text-spotify-subtext">
                  Attempts remaining: {pendingOtp.attemptsRemaining} / {pendingOtp.maxAttempts}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="reset-new-password" className="text-sm font-bold text-spotify-text">
                New Password
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-spotify-subtext absolute left-3.5 pointer-events-none" />
                <input
                  id="reset-new-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-spotify-subtext focus:border-spotify-green outline-none transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length < 6 || newPassword.length < 8 || (pendingOtp ? pendingOtp.attemptsRemaining <= 0 || expiresInSec === 0 : false)}
              className="w-full py-3 bg-spotify-green hover:bg-spotify-green-hover text-black font-extrabold text-sm rounded-full transition-transform active:scale-95 disabled:opacity-50 shadow-lg flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{loading ? 'Updating password...' : 'Reset Password & Log In'}</span>
            </button>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleResend('recovery')}
                disabled={resending || resendWaitSec > 0}
                className="text-xs font-bold text-white hover:text-spotify-green disabled:text-spotify-subtext flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                <span>{resendWaitSec > 0 ? `Resend OTP (${resendWaitSec}s)` : 'Resend OTP'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearPendingOtp();
                  setViewMode('signin');
                  setError('');
                  setInfo('');
                }}
                className="text-xs text-spotify-subtext hover:text-white flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to sign in</span>
              </button>
            </div>
          </form>
        )}

        <div className="w-full flex flex-col gap-2.5 pt-4 border-t border-white/10 text-center text-xs text-spotify-subtext">
          <p>
            Don&apos;t have an account?{' '}
            <Link href="/register" className="text-white hover:text-spotify-green underline font-bold">
              Sign up for Wavelength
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
