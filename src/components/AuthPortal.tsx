import React, { useEffect, useState } from 'react';
import { Building2, Globe, KeyRound, Mail, Play, ShieldCheck, Sparkles } from 'lucide-react';
import { AuthUser, CurrencyCode, LanguageCode } from '../types';
import { translations } from '../i18n';
import { getSupabaseClient, SUPPORT_EMAIL } from '../lib/supabase';

interface Props {
  lang: LanguageCode;
  onChangeLang: (lang: LanguageCode) => void;
  supabaseConfigured: boolean;
  initialError?: string | null;
  onAuthenticated: (
    token: string,
    user: AuthUser,
    refreshToken?: string,
    preferredOrg?: { name?: string; industry?: string; currency?: string }
  ) => void;
  onGuestDemo: () => void;
}

type AuthTab = 'login' | 'signup' | 'magic';

const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const AuthPortal: React.FC<Props> = ({
  lang,
  onChangeLang,
  supabaseConfigured,
  initialError,
  onAuthenticated,
  onGuestDemo,
}) => {
  const t = translations[lang];
  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgName, setOrgName] = useState('');
  const [industry, setIndustry] = useState('Holding & Investments');
  const [currency, setCurrency] = useState<CurrencyCode>('SAR');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError || null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewMagicToken, setPreviewMagicToken] = useState<string | null>(null);

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const supabase = getSupabaseClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (oauthError) {
        setError(oauthError.message);
        setLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        setLoading(false);
        return;
      }
      onAuthenticated(data.token, data.user, data.refreshToken);
    } catch {
      setError('Unable to reach authentication server.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          org_name: orgName,
          industry,
          currency,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Registration failed.');
        setLoading(false);
        return;
      }
      if (data.requiresEmailVerification) {
        setNotice(data.message);
        setLoading(false);
        return;
      }
      onAuthenticated(data.token, data.user, data.refreshToken, {
        name: orgName,
        industry,
        currency,
      });
    } catch {
      setError('Unable to reach authentication server.');
    } finally {
      setLoading(false);
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    setPreviewMagicToken(null);
    try {
      const res = await fetch('/api/auth/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Magic link dispatch failed.');
        setLoading(false);
        return;
      }
      setNotice(data.message);
      if (data.previewMagicToken) {
        setPreviewMagicToken(data.previewMagicToken);
      }
    } catch {
      setError('Unable to reach authentication server.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPreviewMagic = async () => {
    if (!previewMagicToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/auth/magic-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ magicToken: previewMagicToken }),
      });
      const data = await res.json();
      if (res.ok) {
        onAuthenticated(data.token, data.user);
      } else {
        setError(data.error || 'Verification failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (role: 'owner' | 'client') => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Demo sign-in unavailable.');
        setLoading(false);
        return;
      }
      onAuthenticated(data.token, data.user);
    } catch {
      setError('Unable to reach authentication server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg sovereign-card rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight text-white">
                {t.authTitle}
              </h1>
              <p className="text-xs text-slate-400">{t.authSubtitle}</p>
            </div>
          </div>

          <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#070B14] p-0.5 shrink-0" dir="ltr">
            <Globe className="mx-1.5 h-3.5 w-3.5 text-cyan-400" />
            {(['ar', 'fr', 'en'] as LanguageCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onChangeLang(code)}
                className={`min-h-[34px] rounded-md px-2.5 text-[11px] font-semibold uppercase transition-colors ${
                  lang === code
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="flex w-full min-h-[48px] items-center justify-center gap-3 rounded-xl border border-white/25 bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-lg shadow-cyan-500/10 transition-all hover:bg-slate-100 active:scale-[0.99] disabled:opacity-50"
          >
            <GoogleIcon className="h-5 w-5 shrink-0" />
            <span>{t.authGoogleBtn}</span>
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="grow border-t border-white/10" />
            <span className="mx-3 shrink-0 text-[11px] font-medium text-slate-400">
              {t.authDividerOr}
            </span>
            <div className="grow border-t border-white/10" />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-[#070B14] p-1">
          {([
            ['login', t.authTabLogin],
            ['signup', t.authTabSignup],
            ['magic', t.authTabMagic],
          ] as Array<[AuthTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setError(null);
                setNotice(null);
              }}
              className={`min-h-[40px] rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
                tab === id
                  ? 'bg-cyan-500/15 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t.authEmailLabel}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] pl-10 pr-3.5 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t.authPasswordLabel}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] pl-10 pr-3.5 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
            >
              {loading ? '...' : t.authLoginBtn}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={onGuestDemo}
              className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-4 py-2.5 text-xs font-bold text-[#F3E09C] shadow-[0_0_20px_rgba(212,175,55,0.12)] transition-colors hover:bg-[#D4AF37]/25 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 fill-current text-[#D4AF37]" />
              <span>{t.authGuestDemoBtn}</span>
            </button>
          </form>
        )}

        {tab === 'signup' && (
          <form onSubmit={handleSignup} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  {t.authOrgNameLabel}
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] pl-10 pr-3.5 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  {t.authIndustryLabel}
                </label>
                <input
                  type="text"
                  required
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  {t.authEmailLabel}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  {t.authPasswordLabel}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t.currencyLabel}
              </label>
              <div className="grid grid-cols-4 gap-2" dir="ltr">
                {(['SAR', 'USD', 'EUR', 'DZD'] as CurrencyCode[]).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`min-h-[40px] rounded-xl border font-mono text-xs font-semibold transition-colors ${
                      currency === cur
                        ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                        : 'border-white/10 bg-[#070B14] text-slate-400 hover:text-white'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
            >
              {loading ? '...' : t.authSignupBtn}
            </button>
          </form>
        )}

        {tab === 'magic' && (
          <form onSubmit={handleMagicLink} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t.authEmailLabel}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] pl-10 pr-3.5 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>{loading ? '...' : t.authMagicBtn}</span>
            </button>

            {previewMagicToken && (
              <button
                type="button"
                onClick={handleVerifyPreviewMagic}
                className="w-full min-h-[44px] rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                {lang === 'ar'
                  ? 'تأكيد رابط الدخول الفوري الآن'
                  : lang === 'fr'
                    ? 'Finaliser la connexion par lien magique'
                    : 'Complete Magic Link Sign-In'}
              </button>
            )}
          </form>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {notice && (
          <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/40 px-3.5 py-2.5 text-xs text-cyan-200">
            {notice}
          </div>
        )}

        {!supabaseConfigured && (
          <div className="border-t border-white/10 pt-4 space-y-2.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin('owner')}
                className="min-h-[42px] rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
              >
                {t.authDemoOwnerBtn}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin('client')}
                className="min-h-[42px] rounded-xl border border-white/12 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                {t.authDemoClientBtn}
              </button>
            </div>
          </div>
        )}
        <div className="border-t border-white/10 pt-3 text-center text-[11px] text-slate-400">
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="inline-flex items-center gap-1.5 text-slate-400 hover:text-cyan-300 transition-colors"
          >
            <Mail className="h-3.5 w-3.5 text-cyan-400" />
            <span>{SUPPORT_EMAIL}</span>
          </a>
        </div>
      </div>
    </div>
  );
};
