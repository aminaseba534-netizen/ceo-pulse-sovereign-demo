import React from 'react';
import { Activity, AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { CashFlowEntry, Department, Employee, FinancialSnapshot, InvoiceRecord, LanguageCode } from '../types';
import { translations } from '../i18n';

interface VitalityScoreCardProps {
  lang: LanguageCode;
  latestSnapshot: FinancialSnapshot;
  departments: Department[];
  employees: Employee[];
  cashFlowEntries: CashFlowEntry[];
  invoices: InvoiceRecord[];
}

export const VitalityScoreCard: React.FC<VitalityScoreCardProps> = ({
  lang,
  latestSnapshot,
  departments,
  employees,
  cashFlowEntries,
  invoices,
}) => {
  const t = translations[lang];

  // 1. Cash Runway Pillar (30%)
  const runwayMonths =
    latestSnapshot.burn_rate > 0 ? latestSnapshot.liquidity / latestSnapshot.burn_rate : 24;
  let runwayPct = 100;
  if (runwayMonths < 3) {
    runwayPct = Math.max(8, Math.round((runwayMonths / 3) * 38));
  } else if (runwayMonths < 6) {
    runwayPct = Math.round(38 + ((runwayMonths - 3) / 3) * 30);
  } else if (runwayMonths < 12) {
    runwayPct = Math.round(68 + ((runwayMonths - 6) / 6) * 28);
  } else {
    runwayPct = 100;
  }

  // 2. Net Profit Margin Pillar (30%)
  const margin =
    latestSnapshot.monthly_revenue > 0
      ? (latestSnapshot.net_profit / latestSnapshot.monthly_revenue) * 100
      : 0;
  let marginPct = 50;
  if (margin <= 0) {
    marginPct = Math.max(5, Math.round(35 + margin));
  } else if (margin < 15) {
    marginPct = Math.round(40 + (margin / 15) * 35);
  } else if (margin < 28) {
    marginPct = Math.round(75 + ((margin - 15) / 13) * 22);
  } else {
    marginPct = 100;
  }

  // 3. On-Time Receivables Collection Pillar (20%)
  const receivables = invoices.filter((i) => i.party_type === 'receivable');
  const overdueReceivables = receivables.filter((i) => i.status === 'overdue');
  const collectionPct =
    receivables.length > 0
      ? Math.round(((receivables.length - overdueReceivables.length) / receivables.length) * 100)
      : 92;

  // 4. Department Budget Discipline & Team Performance Pillar (20%)
  const activeEmps = employees.filter((e) => e.status === 'active');
  const avgTeamPerf =
    activeEmps.length > 0
      ? activeEmps.reduce((s, e) => s + e.performance_score, 0) / activeEmps.length
      : 88;
  const overBudgetCount = departments.filter((dept) => {
    const spent = cashFlowEntries
      .filter((c) => c.type === 'expense' && c.department_id === dept.id)
      .reduce((s, c) => s + c.amount, 0);
    return dept.monthly_budget > 0 && spent / dept.monthly_budget > 0.85;
  }).length;
  const budgetDiscipline =
    departments.length > 0
      ? Math.max(25, Math.round(((departments.length - overBudgetCount) / departments.length) * 100))
      : 90;
  const opsPct = Math.round(avgTeamPerf * 0.6 + budgetDiscipline * 0.4);

  const vitalityScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(runwayPct * 0.3 + marginPct * 0.3 + collectionPct * 0.2 + opsPct * 0.2)
    )
  );

  const isOptimal = vitalityScore >= 75;
  const isStable = vitalityScore >= 50 && vitalityScore < 75;

  const badgeTone = isOptimal
    ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10'
    : isStable
      ? 'text-amber-300 border-amber-500/30 bg-amber-500/10'
      : 'text-rose-300 border-rose-500/30 bg-rose-500/10';

  const statusLabel = isOptimal
    ? t.vitalityOptimal
    : isStable
      ? t.vitalityStable
      : t.vitalityRisk;

  const strokeColor = isOptimal ? '#10B981' : isStable ? '#F59E0B' : '#F43F5E';

  const weakest = [
    { key: 'runway', val: runwayPct },
    { key: 'margin', val: marginPct },
    { key: 'collection', val: collectionPct },
    { key: 'ops', val: opsPct },
  ].sort((a, b) => a.val - b.val)[0];

  const dynamicInsight =
    lang === 'ar'
      ? weakest.key === 'collection' && weakest.val < 85
        ? 'أولوية فورية: تحصيل الفواتير المتأخرة سيرفع مؤشر الحيوية وتعزيز السيولة مباشرة.'
        : weakest.key === 'runway' && weakest.val < 70
          ? 'توصية تنفيذية: ضغط المصروفات التشغيلية يرفع أمان المدرج المالي للشركة.'
          : weakest.key === 'margin' && weakest.val < 70
            ? 'تركيز استراتيجي: تحسين التسعير أو هوامش العقود سيعزز صافي الربحية.'
            : 'التوازن المالي والتشغيلي ضمن النطاق السيادي الآمن مع أداء قوي للفرق.'
      : lang === 'fr'
        ? weakest.key === 'collection' && weakest.val < 85
          ? 'Priorité immédiate : le recouvrement des factures échues renforcera la trésorerie et la vitalité.'
          : weakest.key === 'runway' && weakest.val < 70
            ? 'Recommandation : optimiser le burn opérationnel pour sécuriser l’autonomie financière.'
            : weakest.key === 'margin' && weakest.val < 70
              ? 'Priorité stratégique : améliorer la marge nette via le mix contrats et la maîtrise des coûts.'
              : 'Équilibre financier et opérationnel solide avec une excellente discipline budgétaire.'
        : weakest.key === 'collection' && weakest.val < 85
          ? 'Immediate priority: clearing overdue receivables will lift liquidity and vitality score.'
          : weakest.key === 'runway' && weakest.val < 70
            ? 'Executive focus: trim non-core burn to expand operational cash runway buffer.'
            : weakest.key === 'margin' && weakest.val < 70
              ? 'Margin focus: prioritize higher-margin contracts to strengthen monthly net profitability.'
              : 'Treasury reserves, profit velocity, and department budgets are well balanced.';

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (vitalityScore / 100) * circumference;

  const pillars = [
    { label: t.vitalityPillarRunway, value: runwayPct },
    { label: t.vitalityPillarMargin, value: marginPct },
    { label: t.vitalityPillarCollection, value: collectionPct },
    { label: t.vitalityPillarOps, value: opsPct },
  ];

  return (
    <div className="mb-6 rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-5">
          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
            <svg className="h-28 w-28 -rotate-90 transform" viewBox="0 0 108 108">
              <circle
                cx="54"
                cy="54"
                r={radius}
                stroke="rgba(30, 41, 59, 0.9)"
                strokeWidth="9"
                fill="transparent"
              />
              <circle
                cx="54"
                cy="54"
                r={radius}
                stroke={strokeColor}
                strokeWidth="9"
                strokeLinecap="round"
                fill="transparent"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-white tabular-nums">{vitalityScore}%</span>
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <Activity className="h-4 w-4 text-[#D4AF37]" />
              <h3 className="text-sm font-bold text-white">{t.vitalityTitle}</h3>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone}`}
              >
                {isOptimal ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : isStable ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                <span>{statusLabel}</span>
              </span>
            </div>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-slate-300">{dynamicInsight}</p>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-xl">
          {pillars.map((pillar) => (
            <div key={pillar.label} className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-slate-300">{pillar.label}</span>
                <span className="font-semibold text-white tabular-nums">{pillar.value}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    pillar.value >= 75
                      ? 'bg-emerald-400'
                      : pillar.value >= 50
                        ? 'bg-amber-400'
                        : 'bg-rose-400'
                  }`}
                  style={{ width: `${pillar.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
