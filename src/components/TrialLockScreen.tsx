import React from 'react';
import { Lock, Mail, MessageCircle, ShieldAlert } from 'lucide-react';
import { LanguageCode, Organization } from '../types';
import { translations } from '../i18n';
import { SUPPORT_EMAIL } from '../lib/supabase';

interface Props {
  lang: LanguageCode;
  org: Organization;
  ownerEmail: string;
}

export const TrialLockScreen: React.FC<Props> = ({ lang, org, ownerEmail }) => {
  const t = translations[lang];
  const isTrialExpired =
    org.subscription_status === 'trial' &&
    org.is_active &&
    Date.now() > Date.parse(org.trial_ends_at);

  const whatsappText =
    lang === 'ar'
      ? `مرحباً إدارة CEO-PULSE SOVEREIGN، نرغب في ترقية وتفعيل الباقة الدائمة للمؤسسة:\nالمؤسسة: ${org.name}\nالبريد الإلكتروني: ${ownerEmail}`
      : lang === 'fr'
        ? `Bonjour l'administration CEO-PULSE SOVEREIGN, nous souhaitons activer la licence À Vie pour :\nOrganisation : ${org.name}\nEmail : ${ownerEmail}`
        : `Hello CEO-PULSE SOVEREIGN Admin, we would like to upgrade and activate a Lifetime license for:\nOrganization: ${org.name}\nEmail: ${ownerEmail}`;

  const mailSubject = encodeURIComponent(`CEO-PULSE SOVEREIGN Activation — ${org.name}`);
  const mailBody = encodeURIComponent(whatsappText);

  return (
    <div className="sovereign-card mx-auto max-w-xl rounded-2xl border border-rose-500/35 p-8 text-center shadow-2xl space-y-5">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
        {isTrialExpired ? <Lock className="h-7 w-7" /> : <ShieldAlert className="h-7 w-7" />}
      </div>

      <div className="space-y-2">
        <div className="font-mono text-xs font-semibold uppercase tracking-widest text-rose-400">
          {org.name}
        </div>
        <h2 className="font-display text-xl font-bold text-white">
          {isTrialExpired ? t.trialExpiredTitle : t.suspendedTitle}
        </h2>
        <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-300">
          {isTrialExpired ? t.trialExpiredDesc : t.suspendedDesc}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400"
        >
          <MessageCircle className="h-4 w-4" />
          <span>{t.trialUpgradeWhatsapp}</span>
        </a>
        <a
          href={`mailto:${SUPPORT_EMAIL}?subject=${mailSubject}&body=${mailBody}`}
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10"
        >
          <Mail className="h-4 w-4 text-cyan-400" />
          <span>{SUPPORT_EMAIL}</span>
        </a>
      </div>
    </div>
  );
};
