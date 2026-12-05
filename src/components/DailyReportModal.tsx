import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  FileText,
  ListTodo,
  Share2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { formatFullMoney, translations } from '../i18n';
import { DailyReportSummary } from '../lib/riskEngine';
import {
  CeoAgendaItem,
  CurrencyCode,
  ExecutiveRiskAlert,
  LanguageCode,
  Organization,
} from '../types';

interface DailyReportModalProps {
  org: Organization;
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  report: DailyReportSummary;
  alerts: ExecutiveRiskAlert[];
  agendaItems: CeoAgendaItem[];
  onClose: () => void;
}

export const DailyReportModal: React.FC<DailyReportModalProps> = ({
  org,
  displayCurrency,
  lang,
  report,
  alerts,
  agendaItems,
  onClose,
}) => {
  const t = translations[lang];
  const [copied, setCopied] = useState(false);

  const pendingTasks = agendaItems.filter((a) => !a.completed);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(report.formattedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t.dailyReportTitle}
    >
      <div className="sovereign-card w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#D4AF37]/30 bg-[#0A101D] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#D4AF37]">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">{t.dailyReportTitle}</h2>
              <p className="text-[11px] font-mono text-slate-400">
                {org.name} · {report.date}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>{t.dailyReportInflow}</span>
              </div>
              <div className="mt-1.5 font-mono text-lg font-bold text-emerald-300 tabular-nums">
                {formatFullMoney(report.todayInflow, displayCurrency)}
              </div>
            </div>

            <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-300">
                <TrendingDown className="h-3.5 w-3.5" />
                <span>{t.dailyReportExpenses}</span>
              </div>
              <div className="mt-1.5 font-mono text-lg font-bold text-rose-300 tabular-nums">
                {formatFullMoney(report.todayExpenses, displayCurrency)}
              </div>
            </div>

            <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-4">
              <div className="text-[11px] font-medium text-cyan-300">{t.dailyReportNetCash}</div>
              <div
                className={`mt-1.5 font-mono text-lg font-bold tabular-nums ${
                  report.todayNetCash >= 0 ? 'text-cyan-300' : 'text-rose-300'
                }`}
              >
                {formatFullMoney(report.todayNetCash, displayCurrency)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
              <div className="text-slate-400">{t.availableLiquidity}</div>
              <div className="mt-1 font-mono font-bold text-white tabular-nums">
                {formatFullMoney(report.liquidity, displayCurrency)}
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
              <div className="text-slate-400">{t.strategicRunway}</div>
              <div className="mt-1 font-mono font-bold text-white tabular-nums">
                {report.runwayMonths !== null
                  ? `${report.runwayMonths.toFixed(1)} ${t.monthsUnit}`
                  : t.unlimited}
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
              <div className="text-slate-400">{t.dailyReportAlertsCount}</div>
              <div className="mt-1 font-mono font-bold text-rose-300 tabular-nums">
                {alerts.length}
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
              <div className="text-slate-400">{t.dailyReportAgendaCount}</div>
              <div className="mt-1 font-mono font-bold text-amber-300 tabular-nums">
                {pendingTasks.length}
              </div>
            </div>
          </div>

          {alerts.length > 0 && (
            <div className="space-y-2 rounded-xl border border-rose-500/25 bg-rose-950/20 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{t.notifSectionRisksTitle}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-200">
                {alerts.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-2">
                    <span>• {a.title}</span>
                    <span
                      className={`shrink-0 text-[11px] font-semibold ${
                        a.severity === 'critical' ? 'text-rose-400' : 'text-amber-300'
                      }`}
                    >
                      {a.severity === 'critical' ? t.notifBadgeCritical : t.notifBadgeWarning}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {pendingTasks.length > 0 && (
            <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                <ListTodo className="h-3.5 w-3.5" />
                <span>{t.notifSectionAgendaTitle}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-200">
                {pendingTasks.slice(0, 5).map((task) => (
                  <li key={task.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">• {task.title}</span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-400">
                      {task.due_time}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-100 hover:bg-white/10"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-cyan-400" />
              )}
              <span>{copied ? t.copied : t.dailyReportCopyBtn}</span>
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(report.formattedText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{t.dailyReportWhatsAppBtn}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
