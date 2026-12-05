import React from 'react';
import {
  AiConsultation,
  CurrencyCode,
  Department,
  Employee,
  FinancialSnapshot,
  InvoiceRecord,
  LanguageCode,
  Organization,
} from '../types';
import { convertCurrency, formatFullMoney, translations } from '../i18n';

interface Props {
  org: Organization;
  latestSnapshot: FinancialSnapshot;
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  departments: Department[];
  employees: Employee[];
  invoices: InvoiceRecord[];
  latestConsultation?: AiConsultation;
  alerts: string[];
  targetPct: number;
}

export const ExecutivePrintReport: React.FC<Props> = ({
  org,
  latestSnapshot,
  displayCurrency,
  lang,
  departments,
  employees,
  invoices,
  latestConsultation,
  alerts,
  targetPct,
}) => {
  const t = translations[lang];
  const today = new Date().toISOString().slice(0, 10);

  const liq = convertCurrency(latestSnapshot.liquidity, org.currency, displayCurrency);
  const rev = convertCurrency(latestSnapshot.monthly_revenue, org.currency, displayCurrency);
  const profit = convertCurrency(latestSnapshot.net_profit, org.currency, displayCurrency);
  const burn = convertCurrency(latestSnapshot.burn_rate, org.currency, displayCurrency);
  const runway =
    latestSnapshot.burn_rate > 0
      ? `${(latestSnapshot.liquidity / latestSnapshot.burn_rate).toFixed(1)} ${t.monthsUnit}`
      : t.unlimited;

  const orgDepts = departments.filter((d) => d.org_id === org.id);
  const orgEmps = employees.filter((e) => e.org_id === org.id && e.status === 'active');
  const totalPayroll = orgEmps.reduce((s, e) => s + e.monthly_salary, 0);
  const pendingReceivables = invoices
    .filter((i) => i.org_id === org.id && i.party_type === 'receivable' && i.status !== 'paid')
    .reduce((s, i) => s + i.amount, 0);
  const pendingPayables = invoices
    .filter((i) => i.org_id === org.id && i.party_type === 'payable' && i.status !== 'paid')
    .reduce((s, i) => s + i.amount, 0);

  return (
    <div className="hidden print-only p-6 space-y-6 text-slate-900">
      <div className="border-b-2 border-slate-900 pb-4 flex items-end justify-between">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-slate-500">
            CEO-PULSE SOVEREIGN ·{' '}
            {lang === 'ar' ? 'الموجز التنفيذي' : lang === 'fr' ? 'RAPPORT EXÉCUTIF' : 'EXECUTIVE BRIEF'}
          </div>
          <h1 className="text-2xl font-bold text-slate-950">{org.name}</h1>
          <div className="text-xs text-slate-600">
            {org.industry} · {displayCurrency}
          </div>
        </div>
        <div className="text-xs font-mono text-slate-600">
          {lang === 'ar' ? 'التاريخ' : 'Date'}: {today}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="border border-slate-300 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">{t.availableLiquidity}</div>
          <div className="font-mono text-base font-bold">{formatFullMoney(liq, displayCurrency)}</div>
        </div>
        <div className="border border-slate-300 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">{t.monthlyRevenue}</div>
          <div className="font-mono text-base font-bold">{formatFullMoney(rev, displayCurrency)}</div>
        </div>
        <div className="border border-slate-300 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">{t.netProfit}</div>
          <div className="font-mono text-base font-bold">{formatFullMoney(profit, displayCurrency)}</div>
        </div>
        <div className="border border-slate-300 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">{t.burnRate} / {t.strategicRunway}</div>
          <div className="font-mono text-base font-bold">
            {formatFullMoney(burn, displayCurrency)} ({runway})
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 text-xs border border-slate-300 rounded-lg p-4">
        <div>
          <div className="text-slate-500">{t.targetTrackerTitle}</div>
          <div className="font-mono font-bold text-sm">{Math.round(targetPct)}%</div>
        </div>
        <div>
          <div className="text-slate-500">{t.empPayrollTotal} ({orgEmps.length})</div>
          <div className="font-mono font-bold text-sm">
            {formatFullMoney(convertCurrency(totalPayroll, org.currency, displayCurrency), displayCurrency)}
          </div>
        </div>
        <div>
          <div className="text-slate-500">{t.invoicesSectionTitle}</div>
          <div className="font-mono text-xs">
            +{formatFullMoney(convertCurrency(pendingReceivables, org.currency, displayCurrency), displayCurrency)} / -
            {formatFullMoney(convertCurrency(pendingPayables, org.currency, displayCurrency), displayCurrency)}
          </div>
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="border border-rose-400 rounded-lg p-4 space-y-1">
          <div className="font-bold text-xs text-rose-700">{t.earlyWarningTitle}</div>
          {alerts.map((a, idx) => (
            <div key={idx} className="text-xs text-rose-900">
              • {a}
            </div>
          ))}
        </div>
      )}

      {orgDepts.length > 0 && (
        <div className="border border-slate-300 rounded-lg p-4">
          <div className="font-bold text-xs mb-2">{t.deptSectionTitle}</div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {orgDepts.map((d) => (
              <div key={d.id} className="flex justify-between border-b border-slate-200 pb-1">
                <span>
                  {d.name} ({d.head_name})
                </span>
                <span className="font-mono">
                  {formatFullMoney(convertCurrency(d.monthly_budget, org.currency, displayCurrency), displayCurrency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {latestConsultation && (
        <div className="border border-slate-300 rounded-lg p-4 space-y-1">
          <div className="font-bold text-xs">{t.advisorTitle}</div>
          <div className="text-xs whitespace-pre-line">{latestConsultation.directive}</div>
        </div>
      )}
    </div>
  );
};
