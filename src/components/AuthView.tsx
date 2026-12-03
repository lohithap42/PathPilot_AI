import { useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Compass,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import type { ThemeMode } from '../types';
import type { AuthResponsePayload } from '../utils/api';
import { loginApi, registerApi } from '../utils/api';
import { ThemeToggle } from './ThemeToggle';

type AuthScreenMode = 'login' | 'register';

interface AuthViewProps {
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  onAuthenticated: (payload: AuthResponsePayload) => void;
  sessionNotice?: string | null;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function AuthView({
  theme,
  onChangeTheme,
  onAuthenticated,
  sessionNotice,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthScreenMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  const switchMode = (nextMode: AuthScreenMode) => {
    if (submitting) return;
    setMode(nextMode);
    setError(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;

    const trimmedEmail = email.trim();
    const trimmedName = fullName.trim();

    if (mode === 'register') {
      if (trimmedName.length < 2) {
        setError('Please enter your full name (at least 2 characters).');
        return;
      }
    }

    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    if (mode === 'register') {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const payload =
        mode === 'register'
          ? await registerApi({
              fullName: trimmedName,
              email: trimmedEmail,
              password,
              confirmPassword,
              themePreference: theme,
            })
          : await loginApi({
              email: trimmedEmail,
              password,
            });
      onAuthenticated(payload);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Authentication failed. Please try again.'
      );
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-x-hidden flex flex-col">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.12),_transparent_55%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.18),_transparent_55%)]"
        aria-hidden="true"
      />

      <header className="relative z-10 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-700 flex items-center justify-center border border-violet-400/30 shrink-0 shadow-xs">
            <Compass className="w-4 h-4 text-white" aria-hidden="true" />
          </div>
          <span className="font-display font-bold text-lg tracking-tight pp-text-primary">
            PathPilot AI
          </span>
        </div>

        <ThemeToggle theme={theme} onChangeTheme={onChangeTheme} />
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-md space-y-5">
          <div className="rounded-2xl border pp-surface p-6 sm:p-8 shadow-xl space-y-6">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold tracking-tight pp-text-primary">
                {mode === 'login' ? 'Sign in to PathPilot AI' : 'Create your student account'}
              </h1>
              <p className="text-sm pp-text-muted">
                {mode === 'login'
                  ? 'Access your personal engineering career roadmap, projects, and AI mentor.'
                  : 'Keep your career plan, skill readiness, and theme preference privately saved to your account.'}
              </p>
            </div>

            {sessionNotice && (
              <div
                role="status"
                className="rounded-lg border border-violet-500/35 bg-violet-500/10 px-3.5 py-2.5 text-xs text-violet-800 dark:text-violet-200"
              >
                {sessionNotice}
              </div>
            )}

            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 gap-1 p-1 rounded-lg border pp-surface-inset"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'login'
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'pp-text-muted hover:text-[var(--pp-text-primary)]'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'register'
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'pp-text-muted hover:text-[var(--pp-text-primary)]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Create Account</span>
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 dark:bg-rose-950/40 px-3.5 py-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-full-name"
                    className="block text-sm font-medium pp-text-secondary mb-1.5"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User
                      className="w-4 h-4 pp-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-full-name"
                      name="fullName"
                      type="text"
                      required
                      autoComplete="name"
                      disabled={submitting}
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="e.g., Aarav Sharma"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-lg border pp-input focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-sm font-medium pp-text-secondary mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 pp-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    disabled={submitting}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="you@university.edu"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-lg border pp-input focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="auth-password"
                    className="block text-sm font-medium pp-text-secondary"
                  >
                    Password
                  </label>
                  {mode === 'register' && (
                    <span className="text-[11px] pp-text-muted">Min. 8 characters</span>
                  )}
                </div>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 pp-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={
                      mode === 'register' ? 'new-password' : 'current-password'
                    }
                    disabled={submitting}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={
                      mode === 'register' ? 'Create a strong password' : 'Enter your password'
                    }
                    className="w-full pl-10 pr-10 py-2.5 text-sm rounded-lg border pp-input focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md pp-text-muted hover:text-[var(--pp-text-primary)] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-sm font-medium pp-text-secondary mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 pp-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-confirm-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      disabled={submitting}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Re-enter your password"
                      className="w-full pl-10 pr-10 py-2.5 text-sm rounded-lg border pp-input focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md pp-text-muted hover:text-[var(--pp-text-primary)] cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                {mode === 'login' ? (
                  <>
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                    <span>{submitting ? 'Creating account...' : 'Create Account'}</span>
                  </>
                )}
              </button>
            </form>

            <div className="pt-4 border-t pp-divider flex items-center justify-between gap-2 text-xs pp-text-muted">
              <span>
                {mode === 'login'
                  ? "Don't have an account yet?"
                  : 'Already have an account?'}
              </span>
              <button
                type="button"
                onClick={() =>
                  switchMode(mode === 'login' ? 'register' : 'login')
                }
                className="font-semibold text-violet-700 dark:text-violet-300 hover:underline cursor-pointer"
              >
                {mode === 'login' ? 'Create Account' : 'Sign In'}
              </button>
            </div>
          </div>

          <p className="text-center text-xs pp-text-muted inline-flex items-center justify-center gap-1.5 w-full">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span>Each student account is strictly isolated with server-verified sessions.</span>
          </p>
        </div>
      </main>
    </div>
  );
}
