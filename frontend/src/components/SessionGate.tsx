'use client';

import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight, AudioLines, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import InterfaceEffects from './InterfaceEffects';
import PlayerDialog from './PlayerDialog';

const PlayerShell = dynamic(() => import('./PlayerShell'), { loading: Loading });

function Loading() {
  return (
    <main className="wl-opening" role="status">
      <AudioLines aria-hidden /> Opening Wavelength…
    </main>
  );
}

export default function SessionGate({ children }: { children: React.ReactNode }) {
  const path = usePathname().replace(/\/+$/, '');
  const router = useRouter();
  const loading = useAuthStore((s) => s.isLoading);
  const id = useAuthStore((s) => s.user?.id);
  const alias = path === '/login' || path === '/register';
  useEffect(() => {
    void useAuthStore.getState().initialize();
  }, []);
  useEffect(() => {
    if (id && alias) router.replace('/');
  }, [alias, id, router]);
  return (
    <>
      <InterfaceEffects />
      {id && !loading && alias ? (
        <Loading />
      ) : id && !loading ? (
        <PlayerShell key={id}>{children}</PlayerShell>
      ) : (
        <Gateway opening={loading} register={path === '/register'} />
      )}
    </>
  );
}

type Screen = 'signin' | 'signup' | 'reset';
function Gateway({ register, opening }: { register: boolean; opening: boolean }) {
  const auth = useAuthStore();
  const pending = auth.pendingOtp;
  const [screen, setScreen] = useState<Screen>(register ? 'signup' : 'signin');
  const [policy, setPolicy] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [availability, setAvailability] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const signup = screen === 'signup';
  const reset = screen === 'reset';
  const recovery = pending?.mode === 'recovery';
  const cooldown = pending ? Math.max(0, Math.ceil((pending.resendAvailableAt - now) / 1000)) : 0;
  useEffect(() => {
    if (!pending) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pending]);
  useEffect(() => {
    setAvailability('');
    if (!signup || pending || !/^[a-z0-9_]{3,24}$/i.test(username)) return;
    let active = true;
    const timer = setTimeout(async () => {
      const result = await auth.checkUsernameAvailable(username);
      if (active)
        setAvailability(result.available ? '@' + username + ' is available' : 'Choose another username.');
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [username, signup, pending, auth.checkUsernameAvailable]);

  function change(next: Screen) {
    auth.clearPendingOtp();
    setScreen(next);
    setPassword('');
    setCode('');
    setVisible(false);
    setError('');
    setInfo('');
  }
  async function submit(resend = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const result = pending
        ? resend
          ? await auth.resendOtp(pending.mode, pending.email)
          : recovery
            ? await auth.completePasswordReset(pending.email, code, password)
            : await auth.verifySignupOtp(pending.email, code)
        : signup
          ? await auth.register(email, password, username)
          : reset
            ? await auth.requestPasswordReset(email)
            : await auth.login(email, password);
      if (result.needsOtp || resend) {
        setPassword('');
        setVisible(false);
        setCode('');
      }
      if (!result.success && !result.needsOtp) {
        const message = result.message || 'Please try again.';
        setError(
          /fetch|network|request failed|timeout/i.test(message)
            ? 'Check your connection and try again.'
            : /invalid login/i.test(message)
              ? 'Check your email and password.'
              : message,
        );
      } else setInfo(result.message || '');
    } catch {
      setError('Could not reach your account. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const heading = pending
    ? recovery
      ? 'Set a new password'
      : 'Check your email'
    : signup
      ? 'Create your account'
      : reset
        ? 'Reset your password'
        : 'Welcome back';
  const action = pending
    ? recovery
      ? 'Reset Password & Log In'
      : 'Verify & Create Account'
    : signup
      ? 'Send Verification Code'
      : reset
        ? 'Send Reset OTP'
        : 'Log In';
  return (
    <main className="wl-entry">
      <section
        className="wl-poster"
        aria-label="Wavelength"
        style={
          {
            '--desktop-poster': 'url(' + (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/studio/0.webp)',
            '--mobile-poster': 'url(' + (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/studio/mobile.webp)',
          } as React.CSSProperties
        }
      >
        <div className="wl-wordmark">
          <AudioLines aria-hidden size={35} strokeWidth={2.7} />
          Wavelength
        </div>
        <div className="wl-headline">
          Your music.
          <br />
          <em>Your way.</em>
        </div>
        <div className="wl-sleeve">
          <span>01 / 03</span> Afterglow <span>Wavelength Originals</span>
        </div>
      </section>
      {opening ? (
        <div role="status" className="sr-only">
          Opening Wavelength…
        </div>
      ) : (
        <div className="wl-access">
          <div className="wl-form">
            <h1>{heading}</h1>
            <p>
              {pending
                ? 'Enter the six-digit code for ' + pending.email + '.'
                : reset
                  ? 'We’ll email you a one-time code.'
                  : signup
                    ? 'Keep your likes and playlists together.'
                    : 'Log in to pick up where you left off.'}
            </p>
            {!auth.isCloudConfigured ? (
              <p role="alert">
                Sign-in is unavailable on this build. Account services need to be configured.
              </p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                {signup && !pending && (
                  <div>
                    <label htmlFor="handle">Username</label>
                    <input
                      id="handle"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                      pattern="[a-zA-Z0-9_]{3,24}"
                      maxLength={24}
                      placeholder="Your public name"
                      aria-describedby="name-tip"
                    />
                    <small role="status" id="name-tip">
                      {availability || '3–24 letters, numbers or underscores'}
                    </small>
                  </div>
                )}
                {!pending ? (
                  <div>
                    <label htmlFor="email">{reset ? 'Account Email' : 'Email address'}</label>
                    <input
                      id="email"
                      type="email"
                      autoComplete={signup ? 'email' : 'username'}
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="code">{recovery ? 'Reset OTP Code' : 'Email Verification Code'}</label>
                    <input
                      id="code"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      autoComplete="one-time-code"
                      required
                    />
                    <small>
                      Attempts remaining: {pending.attemptsRemaining} / {pending.maxAttempts}
                    </small>
                  </div>
                )}
                {((!pending && !reset) || recovery) && (
                  <div>
                    <label htmlFor="secret">{recovery ? 'New Password' : 'Password'}</label>
                    <div className="wl-secret">
                      <input
                        id="secret"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        type={visible ? 'text' : 'password'}
                        required
                        minLength={signup || recovery ? 8 : 1}
                        autoComplete={signup || recovery ? 'new-password' : 'current-password'}
                        placeholder={signup || recovery ? 'At least 8 characters' : 'Enter your password'}
                      />
                      <button
                        type="button"
                        aria-label={visible ? 'Hide password' : 'Show password'}
                        onClick={() => setVisible(!visible)}
                      >
                        {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                      </button>
                    </div>
                    {!signup && !reset && (
                      <button
                        type="button"
                        className="wl-forgot"
                        onClick={() => change('reset')}
                        disabled={busy}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                )}
                {error && <p role="alert">{error}</p>}
                {info && <small role="status">{info}</small>}
                <button className="wl-enter" type="submit" disabled={busy}>
                  {action}
                  {busy ? <LoaderCircle className="animate-spin" size={19} /> : <ArrowRight size={19} />}
                </button>
                {pending && (
                  <button type="button" disabled={busy || cooldown > 0} onClick={() => submit(true)}>
                    Resend OTP{cooldown ? ' (' + cooldown + 's)' : ''}
                  </button>
                )}
              </form>
            )}
            <div className="wl-switch">
              {!pending && !reset && (signup ? 'Already have an account? ' : 'New to Wavelength? ')}
              <button
                disabled={busy}
                onClick={() => change(signup || reset || pending ? 'signin' : 'signup')}
              >
                {pending || reset ? 'Back to login' : signup ? 'Log in' : 'Create account'}
              </button>
            </div>
            <footer>
              <button onClick={() => setPolicy('Privacy')}>Privacy</button>
              <span>·</span>
              <button onClick={() => setPolicy('Terms')}>Terms</button>
            </footer>
          </div>
        </div>
      )}
      {policy && (
        <PlayerDialog label={policy} className="wl-center" onClose={() => setPolicy('')}>
          <section className="wl-policy">
            <h2>{policy}</h2>
            {policy === 'Privacy' ? (
              <>
                <p>
                  Supabase processes your email, credentials and session. Your account stores your handle,
                  likes, playlists and player preferences until you remove them or delete your account in
                  Profile. Deletion removes active account records. Backup retention depends on the hosting
                  provider.
                </p>
                <p>
                  This browser retains your session, settings, history and saved audio. Sign out on shared
                  devices and clear site data to remove device copies. Importing an existing device library
                  sends its track metadata to your account.
                </p>
                <p>
                  Search, images, video and lyrics can send requests including your IP address and search or
                  track details to external providers such as Jamendo, Apple, YouTube and LRCLIB. GitHub hosts
                  the web app and serves release information.
                </p>
              </>
            ) : (
              <>
                <p>
                  Use Wavelength only with audio and content you have permission to access. Keep your account
                  secure. Do not redistribute recordings or use the player to bypass provider limits.
                </p>
                <p>
                  Catalog availability, download permissions and quality vary by provider, location and
                  device. Third-party terms apply. Keep a separate copy of important local files.
                </p>
              </>
            )}
            <p>Contact Team Wavelength at hellofromwavelength@gmail.com.</p>
            <button className="wl-enter" onClick={() => setPolicy('')}>
              Close
            </button>
          </section>
        </PlayerDialog>
      )}
    </main>
  );
}
