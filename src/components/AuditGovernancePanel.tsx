import React, { useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import { ApprovalRequest, AuditLogEntry, CurrencyCode, LanguageCode, Organization } from '../types';
import { getDateLocale, translations } from '../i18n';
import { ApprovalsWidget } from './ApprovalsWidget';

interface AuditGovernancePanelProps {
  org: Organization;
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  auditLogs: AuditLogEntry[];
  approvals: ApprovalRequest[];
  canDecide: boolean;
  authedFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onMutated: () => Promise<void>;
}

export const AuditGovernancePanel: React.FC<AuditGovernancePanelProps> = ({
  org,
  displayCurrency,
  lang,
  auditLogs,
  approvals,
  canDecide,
  authedFetch,
  onMutated,
}) => {
  const t = translations[lang];
  const [query, setQuery] = useState('');

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.user_email.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
    );
  }, [auditLogs, query]);

  return (
    <div className="space-y-6">
      <ApprovalsWidget
        org={org}
        displayCurrency={displayCurrency}
        lang={lang}
        approvals={approvals}
        canDecide={canDecide}
        authedFetch={authedFetch}
        onMutated={onMutated}
      />

      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#D4AF37]" />
              <h3 className="text-sm font-bold text-white">{t.auditTitle}</h3>
            </div>
            <p className="mt-1 text-xs text-slate-400">{t.auditSubtitle}</p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.auditSearchPlaceholder}
              className="w-full rounded-xl border border-slate-800 bg-slate-950/70 py-2 pr-3 pl-8 text-xs text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 px-4 py-8 text-center text-xs text-slate-400">
            {t.auditEmpty}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-3 py-2.5">{t.auditColTime}</th>
                  <th className="px-3 py-2.5">{t.auditColUser}</th>
                  <th className="px-3 py-2.5">{t.auditColAction}</th>
                  <th className="px-3 py-2.5">{t.auditColDetails}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-950/40">
                    <td className="px-3 py-2.5 text-slate-400 tabular-nums whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString(getDateLocale(lang), {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-200 whitespace-nowrap">
                      {log.user_email}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-[#D4AF37] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-3 py-2.5 text-slate-300">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
