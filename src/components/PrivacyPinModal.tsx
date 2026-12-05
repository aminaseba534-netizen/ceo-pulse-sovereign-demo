import React, { useState } from 'react';
import { Fingerprint, Lock, X } from 'lucide-react';
import { LanguageCode } from '../types';
import { translations } from '../i18n';
import { isGuestDemoToken } from '../lib/guestDemoData';

interface Props {
  lang: LanguageCode;
  token: string;
  pinConfigured: boolean;
  onPinConfigured: () => void;
  onUnlocked: () => void;
  onClose: () => void;
}

const WEBAUTHN_CRED_KEY = 'sovereign_privacy_webauthn_id';

function randomChallenge(): ArrayBuffer {
  const arr = new Uint8Array(32);
  window.crypto.getRandomValues(arr);
  return arr.buffer;
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(base64url: string): ArrayBuffer {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const raw = atob(padded);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr.buffer;
}

export const PrivacyPinModal: React.FC<Props> = ({
  lang,
  token,
  pinConfigured,
  onPinConfigured,
  onUnlocked,
  onClose,
}) => {
  const t = translations[lang];
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin)) {
      setError(
        lang === 'ar'
          ? 'يجب أن يكون الرمز 4 أرقام.'
          : lang === 'fr'
            ? 'Le code PIN doit contenir exactement 4 chiffres.'
            : 'PIN must be exactly 4 digits.'
      );
      return;
    }
    if (isGuestDemoToken(token)) {
      if (!pinConfigured) onPinConfigured();
      onUnlocked();
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const endpoint = pinConfigured ? '/api/privacy/verify' : '/api/privacy/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Verification failed.');
        setLoading(false);
        return;
      }
      if (!pinConfigured) {
        onPinConfigured();
      }
      onUnlocked();
    } catch {
      setError('Unable to verify Privacy Shield PIN.');
    } finally {
      setLoading(false);
    }
  };

  const handleBiometric = async () => {
    setError(null);
    setInfo(null);
    if (!window.PublicKeyCredential) {
      setError(
        lang === 'ar'
          ? 'البصمة غير مدعومة في هذا المتصفح.'
          : lang === 'fr'
            ? 'La biométrie WebAuthn n’est pas prise en charge ici.'
            : 'WebAuthn biometrics unsupported here.'
      );
      return;
    }
    try {
      let credId = localStorage.getItem(WEBAUTHN_CRED_KEY);
      if (!credId) {
        const userId = new Uint8Array(16);
        window.crypto.getRandomValues(userId);
        const cred = (await navigator.credentials.create({
          publicKey: {
            challenge: randomChallenge(),
            rp: { name: 'CEO-PULSE SOVEREIGN' },
            user: { id: userId.buffer, name: 'privacy-shield', displayName: 'Executive Privacy Shield' },
            pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
            authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'preferred' },
            timeout: 60000,
          },
        })) as PublicKeyCredential | null;
        if (cred) {
          credId = bufferToBase64Url(cred.rawId);
          localStorage.setItem(WEBAUTHN_CRED_KEY, credId);
        }
      }
      if (!credId) {
        setInfo(
          lang === 'ar'
            ? 'استخدم رمز PIN المكون من 4 أرقام داخل الإطار.'
            : lang === 'fr'
              ? 'Utilisez votre code PIN à 4 chiffres dans cette fenêtre.'
              : 'Use your 4-digit PIN inside preview frames.'
        );
        return;
      }
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: randomChallenge(),
          allowCredentials: [{ id: base64UrlToBuffer(credId), type: 'public-key' }],
          userVerification: 'preferred',
          timeout: 60000,
        },
      });
      if (assertion) {
        onUnlocked();
      }
    } catch {
      setInfo(
        lang === 'ar'
          ? 'تعمل البصمة عند فتح التطبيق مباشرة أو تثبيته؛ أدخل رمز PIN من 4 أرقام هنا.'
          : lang === 'fr'
            ? 'La biométrie est active en mode PWA autonome. Saisissez votre code PIN à 4 chiffres ici.'
            : 'Biometric hardware prompt activates in standalone PWA mode. Enter your 4-digit PIN here.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
      <div className="sovereign-card w-full max-w-sm rounded-2xl p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-cyan-400" />
            <h3 className="font-display text-sm font-semibold text-white">{t.pinModalTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-slate-300">
          {pinConfigured ? t.pinModalDesc : t.pinSetupDesc}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder={t.pinPlaceholder}
            className="w-full min-h-[48px] rounded-xl border border-white/12 bg-[#070B14] px-4 py-3 text-center font-mono text-xl tracking-[0.45em] text-white placeholder:tracking-normal placeholder:text-xs placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {info && (
            <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/40 px-3 py-2 text-xs text-cyan-200">
              {info}
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="submit"
              disabled={loading || pin.length !== 4}
              className="flex-1 min-h-[44px] rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {loading ? '...' : t.unlockBtn}
            </button>
            {pinConfigured && (
              <button
                type="button"
                onClick={handleBiometric}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
              >
                <Fingerprint className="h-4 w-4" />
                <span>{t.biometricBtn}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
