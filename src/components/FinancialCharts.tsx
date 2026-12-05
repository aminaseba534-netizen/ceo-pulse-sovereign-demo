import React from 'react';
import {
  ArcElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Doughnut, Line } from 'react-chartjs-2';
import { CurrencyCode, FinancialSnapshot, LanguageCode } from '../types';
import { convertCurrency, formatMoney, translations } from '../i18n';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Filler,
  Legend
);

interface Props {
  snapshots: FinancialSnapshot[];
  latest: FinancialSnapshot;
  baseCurrency: CurrencyCode;
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  privacyBlurred: boolean;
}

export const FinancialCharts: React.FC<Props> = ({
  snapshots,
  latest,
  baseCurrency,
  displayCurrency,
  lang,
  privacyBlurred,
}) => {
  const t = translations[lang];

  const series =
    snapshots.length > 0
      ? snapshots
      : [latest];

  const labels = series.map((s) => s.recorded_date);
  const revSeries = series.map((s) =>
    Math.round(convertCurrency(s.monthly_revenue, baseCurrency, displayCurrency))
  );
  const burnSeries = series.map((s) =>
    Math.round(convertCurrency(s.burn_rate, baseCurrency, displayCurrency))
  );

  const lineData = {
    labels,
    datasets: [
      {
        label: t.monthlyRevenue,
        data: revSeries,
        borderColor: '#06B6D4',
        backgroundColor: 'rgba(6, 182, 212, 0.14)',
        borderWidth: 2.5,
        fill: true,
        tension: 0.36,
        pointRadius: 3.5,
        pointBackgroundColor: '#06B6D4',
      },
      {
        label: t.burnRate,
        data: burnSeries,
        borderColor: '#10B981',
        backgroundColor: 'rgba(16, 185, 129, 0.06)',
        borderWidth: 2,
        borderDash: [4, 4],
        fill: true,
        tension: 0.36,
        pointRadius: 3,
        pointBackgroundColor: '#10B981',
      },
    ],
  };

  const lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index' as const,
      intersect: false,
    },
    plugins: {
      legend: {
        position: 'top' as const,
        align: 'end' as const,
        labels: {
          color: '#CBD5E1',
          boxWidth: 10,
          boxHeight: 10,
          usePointStyle: true,
          font: { size: 11, family: 'Plus Jakarta Sans' },
        },
      },
      tooltip: {
        enabled: !privacyBlurred,
        backgroundColor: '#0A0F1E',
        borderColor: 'rgba(255,255,255,0.12)',
        borderWidth: 1,
        titleColor: '#F8FAFC',
        bodyColor: '#CBD5E1',
        callbacks: {
          label: (ctx: { dataset: { label?: string }; parsed: { y: number | null } }) =>
            `${ctx.dataset.label || ''}: ${formatMoney(ctx.parsed.y ?? 0, displayCurrency, lang)}`,
        },
      },
    },
    scales: {
      x: {
        grid: { color: 'rgba(255,255,255,0.04)' },
        ticks: { color: '#94A3B8', font: { size: 11 } },
      },
      y: {
        grid: { color: 'rgba(255,255,255,0.05)' },
        ticks: {
          color: '#94A3B8',
          font: { size: 11, family: 'JetBrains Mono' },
          callback: (value: string | number) =>
            privacyBlurred ? '••••' : formatMoney(Number(value), displayCurrency, 'en'),
        },
      },
    },
  };

  const convProfit = Math.max(0, convertCurrency(latest.net_profit, baseCurrency, displayCurrency));
  const convBurn = Math.max(0, convertCurrency(latest.burn_rate, baseCurrency, displayCurrency));
  const convReserve = Math.max(
    0,
    convertCurrency(Math.max(0, latest.liquidity - latest.burn_rate), baseCurrency, displayCurrency)
  );

  const doughnutData = {
    labels: [t.availableLiquidity, t.netProfit, t.burnRate],
    datasets: [
      {
        data: [convReserve, convProfit, convBurn],
        backgroundColor: ['#06B6D4', '#10B981', '#334155'],
        borderColor: '#070B14',
        borderWidth: 2,
        hoverOffset: 4,
      },
    ],
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '70%',
    plugins: {
      legend: {
        position: 'bottom' as const,
        labels: {
          color: '#CBD5E1',
          boxWidth: 10,
          usePointStyle: true,
          padding: 14,
          font: { size: 11 },
        },
      },
      tooltip: {
        enabled: !privacyBlurred,
        backgroundColor: '#0A0F1E',
        borderColor: 'rgba(255,255,255,0.12)',
        borderWidth: 1,
        callbacks: {
          label: (ctx: { label?: string; parsed: number }) =>
            `${ctx.label || ''}: ${formatMoney(ctx.parsed, displayCurrency, lang)}`,
        },
      },
    },
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="sovereign-card rounded-2xl p-5 lg:col-span-2">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-white">{t.cashTrajectory}</h3>
          <span className="font-mono text-xs text-slate-400 tabular-nums">{displayCurrency}</span>
        </div>
        <div className={`h-[260px] w-full transition-all duration-200 ${privacyBlurred ? 'blur-md select-none' : ''}`}>
          <Line data={lineData} options={lineOptions} />
        </div>
      </div>

      <div className="sovereign-card rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-white">{t.capitalAllocation}</h3>
          <span className="font-mono text-xs text-slate-400 tabular-nums">{displayCurrency}</span>
        </div>
        <div className={`h-[260px] w-full transition-all duration-200 ${privacyBlurred ? 'blur-md select-none' : ''}`}>
          <Doughnut data={doughnutData} options={doughnutOptions} />
        </div>
      </div>
    </div>
  );
};
