import React, { useMemo, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { RotateCcw, Sliders } from 'lucide-react';
import { CurrencyCode, FinancialSnapshot, LanguageCode } from '../types';
import { convertCurrency, formatFullMoney, formatMoney, translations } from '../i18n';

interface Props {
  latest: FinancialSnapshot;
  baseCurrency: CurrencyCode;
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  privacyBlurred: boolean;
}

export const WhatIfSimulator: React.FC<Props> = ({
  latest,
  baseCurrency,
  displayCurrency,
  lang,
  privacyBlurred,
}) => {
  const t = translations[lang];

  const defaultHireCostBase = Math.round(convertCurrency(15000, 'SAR', baseCurrency));
  const [revGrowthPct, setRevGrowthPct] = useState(12);
  const [costCutPct, setCostCutPct] = useState(8);
  const [newHires, setNewHires] = useState(2);
  const [hireMonthlyCostBase, setHireMonthlyCostBase] = useState(defaultHireCostBase);

  const projection = useMemo(() => {
    const baseRev = convertCurrency(latest.monthly_revenue, baseCurrency, displayCurrency);
    const baseBurn = convertCurrency(latest.burn_rate, baseCurrency, displayCurrency);
    const baseCash = convertCurrency(latest.liquidity, baseCurrency, displayCurrency);
    const baseProfit = convertCurrency(latest.net_profit, baseCurrency, displayCurrency);
    const hireCostDisplay = convertCurrency(hireMonthlyCostBase, baseCurrency, displayCurrency);

    // Preserve baseline non-burn COGS / tax differential so month 0 aligns with current net profit
    const impliedOtherCosts = Math.max(0, baseRev - baseBurn - baseProfit);

    const labels: string[] = [];
    const projectedProfits: number[] = [];
    const projectedCash: number[] = [];
    let runningCash = baseCash;
    let cumulativeProfit = 0;
    let m6Rev = baseRev;
    let m6Burn = baseBurn;

    for (let m = 1; m <= 6; m++) {
      const monthRev = baseRev * Math.pow(1 + revGrowthPct / 100, m);
      const monthBurn = Math.max(
        0,
        baseBurn * (1 - costCutPct / 100) + newHires * hireCostDisplay
      );
      const monthOtherCosts = impliedOtherCosts * Math.pow(1 + revGrowthPct / 100, m * 0.5);
      const monthProfit = monthRev - monthBurn - monthOtherCosts;
      runningCash = Math.max(0, runningCash + monthProfit);
      cumulativeProfit += monthProfit;

      labels.push(lang === 'ar' ? `الشهر +${m}` : lang === 'fr' ? `Mois +${m}` : `Month +${m}`);
      projectedProfits.push(Math.round(monthProfit));
      projectedCash.push(Math.round(runningCash));

      if (m === 6) {
        m6Rev = monthRev;
        m6Burn = monthBurn;
      }
    }

    const projectedRunway = m6Burn > 0 ? runningCash / m6Burn : null;

    return {
      labels,
      projectedProfits,
      projectedCash,
      cumulativeProfit,
      m6Rev,
      m6Burn,
      projectedRunway,
    };
  }, [
    latest,
    baseCurrency,
    displayCurrency,
    revGrowthPct,
    costCutPct,
    newHires,
    hireMonthlyCostBase,
    lang,
  ]);

  const blurClass = privacyBlurred ? 'blur-md select-none transition-all' : 'transition-all';

  return (
    <div className="space-y-6">
      <div className="sovereign-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-lg font-semibold text-white">{t.simTitle}</h2>
          </div>
          <p className="text-xs text-slate-400">{t.simSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setRevGrowthPct(0);
            setCostCutPct(0);
            setNewHires(0);
          }}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
        >
          <RotateCcw className="h-3.5 w-3.5 text-cyan-400" />
          <span>{t.simResetBtn}</span>
        </button>
      </div>

      {/* Sliders Control Surface */}
      <div className="sovereign-card rounded-2xl p-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">{t.simRevGrowthLabel}</span>
            <span className="font-mono font-bold text-emerald-400 tabular-nums">
              {revGrowthPct > 0 ? `+${revGrowthPct}%` : `${revGrowthPct}%`}
            </span>
          </div>
          <input
            type="range"
            min={-30}
            max={100}
            step={1}
            value={revGrowthPct}
            onChange={(e) => setRevGrowthPct(Number(e.target.value))}
            className="w-full accent-emerald-400 cursor-pointer"
          />
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">{t.simCostCutLabel}</span>
            <span className="font-mono font-bold text-cyan-400 tabular-nums">-{costCutPct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={50}
            step={1}
            value={costCutPct}
            onChange={(e) => setCostCutPct(Number(e.target.value))}
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">{t.simNewHiresLabel}</span>
            <span className="font-mono font-bold text-amber-300 tabular-nums">+{newHires}</span>
          </div>
          <input
            type="range"
            min={0}
            max={50}
            step={1}
            value={newHires}
            onChange={(e) => setNewHires(Number(e.target.value))}
            className="w-full accent-amber-400 cursor-pointer"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-300">
            {t.simAvgHireCostLabel} ({baseCurrency})
          </label>
          <input
            type="number"
            min={0}
            step="500"
            value={hireMonthlyCostBase}
            onChange={(e) => setHireMonthlyCostBase(Math.max(0, Number(e.target.value) || 0))}
            className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 font-mono text-xs text-white tabular-nums focus:border-cyan-500 focus:outline-none"
          />
        </div>
      </div>

      {/* 4 Simulation Outcome KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sovereign-card rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-400">{t.simProjectedProfit6M}</div>
          <div
            className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
              projection.cumulativeProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
            } ${blurClass}`}
          >
            {formatMoney(projection.cumulativeProfit, displayCurrency, lang)}
          </div>
          <div className={`mt-1 font-mono text-[11px] text-slate-500 tabular-nums ${blurClass}`}>
            {formatFullMoney(projection.cumulativeProfit, displayCurrency)}
          </div>
        </div>

        <div className="sovereign-card rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-400">{t.simProjectedM6Rev}</div>
          <div className={`mt-2 font-mono text-2xl font-bold text-cyan-400 tabular-nums ${blurClass}`}>
            {formatMoney(projection.m6Rev, displayCurrency, lang)}
          </div>
          <div className={`mt-1 font-mono text-[11px] text-slate-500 tabular-nums ${blurClass}`}>
            {formatFullMoney(projection.m6Rev, displayCurrency)}
          </div>
        </div>

        <div className="sovereign-card rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-400">{t.simProjectedM6Burn}</div>
          <div className={`mt-2 font-mono text-2xl font-bold text-white tabular-nums ${blurClass}`}>
            {formatMoney(projection.m6Burn, displayCurrency, lang)}
          </div>
          <div className={`mt-1 font-mono text-[11px] text-slate-500 tabular-nums ${blurClass}`}>
            {formatFullMoney(projection.m6Burn, displayCurrency)}
          </div>
        </div>

        <div className="sovereign-card rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-400">{t.simProjectedRunway}</div>
          <div className={`mt-2 font-mono text-2xl font-bold text-white tabular-nums ${blurClass}`}>
            {projection.projectedRunway !== null
              ? `${projection.projectedRunway.toFixed(1)} ${t.monthsUnit}`
              : t.unlimited}
          </div>
        </div>
      </div>

      {/* 6-Month Projection Chart */}
      <div className="sovereign-card rounded-2xl p-5">
        <div className="h-[290px]">
          <Line
            data={{
              labels: projection.labels,
              datasets: [
                {
                  label: t.simChartLabelProfit,
                  data: projection.projectedProfits,
                  borderColor: '#10B981',
                  backgroundColor: 'rgba(16, 185, 129, 0.14)',
                  borderWidth: 2.5,
                  fill: true,
                  tension: 0.35,
                  pointRadius: 4,
                  pointBackgroundColor: '#10B981',
                },
                {
                  label: t.simChartLabelCash,
                  data: projection.projectedCash,
                  borderColor: '#06B6D4',
                  backgroundColor: 'rgba(6, 182, 212, 0.08)',
                  borderWidth: 2.5,
                  fill: false,
                  tension: 0.35,
                  pointRadius: 4,
                  pointBackgroundColor: '#06B6D4',
                },
              ],
            }}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: {
                  position: 'bottom',
                  labels: { color: '#94A3B8', font: { size: 11 }, boxWidth: 12 },
                },
              },
              scales: {
                x: {
                  grid: { color: 'rgba(255,255,255,0.04)' },
                  ticks: { color: '#64748B', font: { size: 11 } },
                },
                y: {
                  grid: { color: 'rgba(255,255,255,0.05)' },
                  ticks: {
                    color: '#64748B',
                    font: { size: 11 },
                    callback: (value) => formatMoney(Number(value), displayCurrency, lang),
                  },
                },
              },
            }}
          />
        </div>
      </div>
    </div>
  );
};
