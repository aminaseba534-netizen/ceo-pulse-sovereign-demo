import React, { useState } from 'react';
import { Send, WifiOff } from 'lucide-react';
import { AiConsultation, CurrencyCode, FinancialSnapshot, LanguageCode, Organization } from '../types';
import { convertCurrency, formatMoney, getDateLocale, translations } from '../i18n';
import { generateGuestAiDirective, isGuestDemoToken } from '../lib/guestDemoData';
import { useOnlineStatus } from '../hooks/usePWAInstall';

interface Props {
  org: Organization;
  latestSnapshot: FinancialSnapshot;
  displayCurrency: CurrencyCode;
  consultations: AiConsultation[];
  lang: LanguageCode;
  token: string;
  privacyBlurred: boolean;
  onNewConsultation: (item: AiConsultation) => void;
}

export const AiAdvisorPanel: React.FC<Props> = ({
  org,
  latestSnapshot,
  displayCurrency,
  consultations,
  lang,
  token,
  privacyBlurred,
  onNewConsultation,
}) => {
  const t = translations[lang];
  const isOnline = useOnlineStatus();
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runwayMonths =
    latestSnapshot.burn_rate > 0
      ? (latestSnapshot.liquidity / latestSnapshot.burn_rate).toFixed(1)
      : t.unlimited;

  const generateLocalOfflineDirective = (promptText: string): AiConsultation => {
    const convLiq = formatMoney(
      convertCurrency(latestSnapshot.liquidity, org.currency, displayCurrency),
      displayCurrency,
      lang
    );
    const convBurn = formatMoney(
      convertCurrency(latestSnapshot.burn_rate, org.currency, displayCurrency),
      displayCurrency,
      lang
    );
    const directive =
      lang === 'ar'
        ? `1. حماية السيولة الحالية (${convLiq}) عبر تجميد 15% من المصروفات غير الأساسية للحفاظ على مدرج ${runwayMonths} شهر.\n2. مواءمة معدل الحرق (${convBurn}) مع نمو الإيرادات الشهرية وعدم اعتماد التزامات ثابتة جديدة قبل المراجعة الربعية.\n3. توجيه الفائض التشغيلي نحو العقود الأعلى هامشاً ربحياً لحين استعادة الاتصال السحابي.`
        : lang === 'fr'
          ? `1. Sanctuariser les liquidités actuelles (${convLiq}) en gelant 15 % des dépenses non essentielles pour préserver ${runwayMonths} mois d'autonomie.\n2. Aligner le burn mensuel (${convBurn}) sur les encaissements hebdomadaires avant tout nouvel engagement fixe.\n3. Prioriser les contrats à forte marge nette en attendant le retour de la synchronisation cloud.`
          : `1. Ring-fence current liquidity (${convLiq}) and cap non-essential OpEx to preserve your ${runwayMonths}-month runway.\n2. Benchmark monthly burn (${convBurn}) weekly against realized collections before approving new commitments.\n3. Prioritize high-margin contracts while deferring capital-heavy expansion until cloud sync resumes.`;

    return {
      id: `offline-${Date.now()}`,
      org_id: org.id,
      prompt: promptText,
      directive,
      engine: 'Offline Executive Fallback',
      created_at: new Date().toISOString(),
    };
  };

  const handleSubmit = async (e?: React.FormEvent, overridePrompt?: string) => {
    if (e) e.preventDefault();
    const promptText = (overridePrompt ?? prompt).trim();
    if (!promptText) return;

    setError(null);

    if (isGuestDemoToken(token)) {
      onNewConsultation(
        generateGuestAiDirective({
          org,
          latestSnapshot,
          displayCurrency,
          lang,
          prompt: promptText,
        })
      );
      setPrompt('');
      return;
    }

    if (!isOnline) {
      onNewConsultation(generateLocalOfflineDirective(promptText));
      setPrompt('');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'advisor',
          org_id: org.id,
          prompt: promptText,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Advisor request failed.');
        setLoading(false);
        return;
      }
      if (data.consultation) {
        onNewConsultation(data.consultation);
        setPrompt('');
      }
    } catch {
      onNewConsultation(generateLocalOfflineDirective(promptText));
      setPrompt('');
    } finally {
      setLoading(false);
    }
  };

  const orgConsultations = consultations.filter((c) => c.org_id === org.id);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="sovereign-card rounded-2xl p-6 lg:col-span-5 space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">{t.advisorTitle}</h2>
          <p className="mt-1 text-xs text-slate-400">{t.advisorSubtitle}</p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#070B14]/80 p-4 text-xs text-slate-300 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{org.name}</span>
            <span className={`font-mono text-cyan-400 tabular-nums ${privacyBlurred ? 'blur-sm' : ''}`}>
              {runwayMonths} {latestSnapshot.burn_rate > 0 ? t.monthsUnit : ''}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{t.availableLiquidity}</span>
            <span className={`font-mono text-white tabular-nums ${privacyBlurred ? 'blur-sm' : ''}`}>
              {formatMoney(
                convertCurrency(latestSnapshot.liquidity, org.currency, displayCurrency),
                displayCurrency,
                lang
              )}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{t.burnRate}</span>
            <span className={`font-mono text-emerald-400 tabular-nums ${privacyBlurred ? 'blur-sm' : ''}`}>
              {formatMoney(
                convertCurrency(latestSnapshot.burn_rate, org.currency, displayCurrency),
                displayCurrency,
                lang
              )}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          {t.quickPrompts.map((promptItem) => (
            <button
              key={promptItem}
              type="button"
              onClick={() => handleSubmit(undefined, promptItem)}
              disabled={loading}
              className="w-full rounded-xl border border-white/8 bg-[#070B14]/60 px-3.5 py-2.5 text-start text-xs text-slate-300 transition-colors hover:border-cyan-500/40 hover:text-white disabled:opacity-50"
            >
              {promptItem}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => handleSubmit(e)} className="space-y-3">
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t.advisorPlaceholder}
            className="w-full rounded-xl border border-white/12 bg-[#070B14] p-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
          >
            {!isOnline ? <WifiOff className="h-4 w-4" /> : <Send className="h-4 w-4" />}
            <span>
              {loading ? t.generating : !isOnline ? t.offlineAdvisorBtn : t.askAdvisorBtn}
            </span>
          </button>
        </form>
      </div>

      <div className="sovereign-card rounded-2xl p-6 lg:col-span-7 flex flex-col">
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-white/10 pb-3">
          <h3 className="font-display text-sm font-semibold text-white">{t.recentDirectives}</h3>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {orgConsultations.length}
          </span>
        </div>

        {orgConsultations.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-12 text-xs text-slate-400">
            {t.noLogs}
          </div>
        ) : (
          <div className="space-y-4 overflow-y-auto max-h-[580px] pr-1">
            {orgConsultations.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-white/8 bg-[#070B14]/75 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="font-medium text-cyan-300">{item.prompt}</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {new Date(item.created_at).toLocaleString(getDateLocale(lang), {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {item.engine ? ` · ${item.engine}` : ''}
                  </span>
                </div>
                <div className="whitespace-pre-line text-sm leading-relaxed text-slate-100">
                  {item.directive}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
