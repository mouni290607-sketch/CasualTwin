import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  registerWithEmailPassword,
  requestPasswordReset,
  signInWithEmailPassword,
  triggerGoogleOAuth,
} from '../lib/authClient';
import { isSupabaseConfigured } from '../lib/supabase';
import { AuthUser } from '../types/telemetry';

type AuthMode = 'signin' | 'signup' | 'forgot';

interface AuthPageProps {
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showGoogleGuide, setShowGoogleGuide] = useState(false);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      setLoading(true);
      const res = await requestPasswordReset(trimmedEmail);
      setLoading(false);
      if (res.ok) {
        setInfoMsg(res.message);
      } else {
        setErrorMsg(res.message);
      }
      return;
    }

    if (mode === 'signup') {
      if (name.trim().length < 2) {
        setErrorMsg('Full name must be at least 2 characters.');
        return;
      }
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        setErrorMsg('Password must be at least 8 characters and include letters and numbers.');
        return;
      }

      setLoading(true);
      const res = await registerWithEmailPassword(name.trim(), trimmedEmail, password, rememberMe);
      setLoading(false);
      if (res.user) {
        onAuthenticated(res.user);
      } else {
        setErrorMsg(res.error ?? 'Could not create account.');
      }
      return;
    }

    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setLoading(true);
    const res = await signInWithEmailPassword(trimmedEmail, password, rememberMe);
    setLoading(false);
    if (res.user) {
      onAuthenticated(res.user);
    } else {
      setErrorMsg(res.error ?? 'Sign in failed.');
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    const res = await triggerGoogleOAuth();
    setGoogleLoading(false);
    if (!res.ok) {
      if (res.needsSetup) {
        setShowGoogleGuide(true);
      }
      setErrorMsg(res.error ?? 'Google OAuth could not be started.');
    }
  };

  return (
    <div className="min-h-screen bg-[#050914] text-slate-100 industrial-grid-bg flex flex-col lg:flex-row">
      {/* Left Split Showcase */}
      <div className="relative lg:w-1/2 flex flex-col justify-between p-8 sm:p-12 lg:p-16 overflow-hidden border-b lg:border-b-0 lg:border-r border-slate-800/80">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 30% 35%, rgba(6, 182, 212, 0.16), transparent 60%)',
          }}
          aria-hidden="true"
        />

        {/* Brand */}
        <div className="relative flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0B162C] border border-cyan-500/40 flex items-center justify-center shadow-[0_0_25px_rgba(6,182,212,0.22)]">
            <svg
              width="24"
              height="24"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <circle cx="10.5" cy="11" r="2.6" fill="#22D3EE" />
              <circle cx="21.5" cy="11" r="2.6" stroke="#22D3EE" strokeWidth="1.75" />
              <circle cx="16" cy="21.5" r="2.9" fill="#06B6D4" />
              <path
                d="M12.5 12.6L14.8 19.2M19.5 12.6L17.2 19.2M13 11H19"
                stroke="#38BDF8"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <span className="text-xl font-bold tracking-tight text-white">
            Causal<span className="text-cyan-400">Twin</span>
          </span>
        </div>

        {/* Hero Copy + Animated Causal Diagram */}
        <div className="relative my-10 space-y-6 max-w-lg">
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white text-balance">
              AI That Discovers Why a System Is Failing
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Interactive causal modeling, counterfactual intervention simulation, and live
              digital-twin diagnostics for industrial systems.
            </p>
          </div>

          <div className="rounded-2xl bg-[#0A1328]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-3">
            <div className="text-xs font-mono text-cyan-300">
              Platform Capabilities · Industrial Pump A-101
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-300">
              <div className="rounded-lg bg-slate-900/70 border border-slate-800/80 p-3">
                <div className="font-semibold text-white">Interactive Causal Graph</div>
                <div className="mt-1 text-slate-400">
                  Trace temperature, vibration, load &amp; pressure paths to failure risk.
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/70 border border-slate-800/80 p-3">
                <div className="font-semibold text-white">What-If &amp; Recommendations</div>
                <div className="mt-1 text-slate-400">
                  Simulate interventions and identify the smallest effective action.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative text-xs text-slate-400">
          Discover the Cause. Predict the Impact. Prevent the Failure.
        </div>
      </div>

      {/* Right Split Authentication Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="w-full max-w-md rounded-2xl bg-[#0B1428]/90 backdrop-blur-xl border border-slate-800/90 shadow-2xl shadow-black/60 p-6 sm:p-8 space-y-6"
        >
          {/* Mode Tabs */}
          {mode !== 'forgot' ? (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'signin'
                    ? 'bg-cyan-500 text-[#060B18]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-cyan-500 text-[#060B18]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Reset Password</h2>
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
              >
                Back to Sign In
              </button>
            </div>
          )}

          <div>
            <h2 className="text-xl font-semibold text-white">
              {mode === 'signin'
                ? 'Sign in to CausalTwin'
                : mode === 'signup'
                  ? 'Create an Operator Account'
                  : 'Recover Account Access'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {isSupabaseConfigured
                ? 'Authenticated via Supabase Auth (Email & Google OAuth).'
                : import.meta.env.VITE_GITHUB_PAGES === 'true'
                  ? 'Configure Supabase Auth to enable sign-in on GitHub Pages.'
                  : 'Authenticated via encrypted server-side session storage.'}
            </p>
          </div>

          {/* Alerts */}
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg bg-rose-500/10 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-200"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/35 px-3.5 py-2.5 text-xs text-emerald-200"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Elena Vance"
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-900/90 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="engineer@plant.io"
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-900/90 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs text-cyan-400 hover:text-cyan-300"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'signup' ? 'Min 8 chars, letters + numbers' : 'Enter your password'
                    }
                    className="w-full h-10 pl-9 pr-10 rounded-lg bg-slate-900/90 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode !== 'forgot' && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 accent-cyan-400"
                />
                <span>Remember me on this device</span>
              </label>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-10 rounded-lg bg-cyan-500 text-[#060B18] font-semibold text-sm hover:bg-cyan-400 disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  <span>
                    {mode === 'signin'
                      ? 'Sign In'
                      : mode === 'signup'
                        ? 'Create Account'
                        : 'Send Reset Link'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {mode !== 'forgot' && (
            <>
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-800" />
                <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-500">
                  Or
                </span>
                <div className="flex-grow border-t border-slate-800" />
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading}
                  className="w-full h-10 rounded-lg bg-slate-900/90 border border-slate-700 hover:border-cyan-500/40 text-slate-100 text-xs font-medium flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
                >
                  {googleLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                  ) : (
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.5c-.2 1.2-1.5 3.6-5.5 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-2H12z"
                      />
                    </svg>
                  )}
                  <span>Continue with Google (Supabase OAuth)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowGoogleGuide((prev) => !prev)}
                  className="w-full flex items-center justify-center gap-1.5 text-[11px] text-slate-400 hover:text-cyan-300 py-1"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>
                    {showGoogleGuide ? 'Hide Google OAuth Setup Guide' : 'Google OAuth Setup Guide'}
                  </span>
                </button>

                {showGoogleGuide && (
                  <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 text-[11px] text-slate-300 space-y-2 leading-relaxed">
                    <div className="font-semibold text-cyan-300">
                      External Supabase &amp; Google OAuth Configuration
                    </div>
                    <ol className="list-decimal pl-4 space-y-1 text-slate-400">
                      <li>
                        Add <code className="text-cyan-200">VITE_SUPABASE_URL</code> and{' '}
                        <code className="text-cyan-200">VITE_SUPABASE_ANON_KEY</code> as repository
                        Actions variables (or in <code className="text-slate-200">.env</code> for
                        local development).
                      </li>
                      <li>
                        In Google Cloud Console, create an OAuth 2.0 Web Client and add callback URL:{' '}
                        <code className="text-cyan-200">
                          https://&lt;project-ref&gt;.supabase.co/auth/v1/callback
                        </code>
                      </li>
                      <li>
                        Enable Google provider in Supabase Auth → Providers and add your app origin
                        to Redirect URLs.
                      </li>
                    </ol>
                    <div className="text-slate-300">
                      Enable Email in Supabase Auth → Providers for email/password sign-in. The
                      built-in auth server is available only when running the Express app, not on
                      GitHub Pages.
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}
