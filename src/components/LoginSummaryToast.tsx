import React from 'react';
import { AlertTriangle, BellRing, FileText, ListTodo, X } from 'lucide-react';
import { formatFullMoney, translations } from '../i18n';
import { DailyReportSummary } from '../lib/riskEngine';
import { CurrencyCode, LanguageCode } from '../types';

interface LoginSummaryToastProps {
  visible: boolean;
  lang: LanguageCode;
  displayCurrency: CurrencyCode;
  dailyReport: DailyReportSummary;
  onDismiss: () => void;
  onOpenNotificationCenter: () => void;
}

export const LoginSummaryToast: React.FC<LoginSummaryToastProps> = ({
  visible,
  lang,
  displayCurrency,
  dailyReport,
  onDismiss,
  onOpenNotificationCenter,
}) => {
  if (!visible) return null;
  const t = translations[lang];
  const totalRisks = dailyReport.criticalCount + dailyReport.warningCount;

  return (
    <div
      role="status"
      className="no-print fixed bottom-20 end-4 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-[#D4AF37]/45 bg-[#0A1120]/95 p-4 shadow-2xl backdrop-blur-md lg:bottom-6 lg:end-6"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D4AF37]/15 text-[#D4AF37]">
            <BellRing className="h-4 w-4" />
          </div>
          <div className="font-display text-xs font-bold text-white">{t.loginToastTitle}</div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Dismiss"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <ul className="mt-3 space-y-1.5 text-xs text-slate-200">
        <li className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <AlertTriangle
              className={`h-3.5 w-3.5 shrink-0 ${
                totalRisks > 0 ? 'text-rose-400' : 'text-emerald-400'
              }`}
            />
            <span>{t.loginToastRisksLine}</span>
          </span>
          <span
            className={`font-mono font-bold tabular-nums ${
              totalRisks > 0 ? 'text-rose-300' : 'text-emerald-300'
            }`}
          >
            {totalRisks}
          </span>
        </li>

        <li className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <ListTodo className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span>{t.loginToastAgendaLine}</span>
          </span>
          <span className="font-mono font-bold text-amber-300 tabular-nums">
            {dailyReport.pendingAgendaCount}
          </span>
        </li>

        <li className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
            <span>{t.loginToastReportLine}</span>
          </span>
          <span className="font-mono text-[11px] text-cyan-300 tabular-nums">
            {formatFullMoney(dailyReport.todayNetCash, displayCurrency)}
          </span>
        </li>
      </ul>

      <div className="mt-3.5 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-400 hover:text-white"
        >
          {t.installDismiss}
        </button>
        <button
          type="button"
          onClick={() => {
            onDismiss();
            onOpenNotificationCenter();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:brightness-110"
        >
          <BellRing className="h-3 w-3" />
          <span>{t.loginToastOpenCenter}</span>
        </button>
      </div>
    </div>
  );
};
