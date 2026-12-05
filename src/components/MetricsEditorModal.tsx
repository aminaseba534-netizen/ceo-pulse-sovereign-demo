import React, { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { CurrencyCode, FinancialSnapshot, LanguageCode, Organization } from '../types';
import { translations } from '../i18n';
import { isGuestDemoToken } from '../lib/guestDemoData';

interface Props {
  mode: 'edit' | 'new-company';
  lang: LanguageCode;
  org: Organization;
  latestSnapshot: FinancialSnapshot;
  token: string;
  isDemoPreview?: boolean;
  onClose: () => void;
  onSaved: (newOrgId?: string) => Promise<void>;
  onGuestSaveSnapshot?: (snapshot: FinancialSnapshot, currency: CurrencyCode) => void;
  onGuestCreateOrg?: (org: Organization, snapshot: FinancialSnapshot) => void;
}

const CURRENCIES: CurrencyCode[] = ['SAR', 'USD', 'EUR', 'DZD'];

export const MetricsEditorModal: React.FC<Props> = ({
  mode,
  lang,
  org,
  latestSnapshot,
  token,
  isDemoPreview = false,
  onClose,
  onSaved,
  onGuestSaveSnapshot,
  onGuestCreateOrg,
}) => {
  const t = translations[lang];
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('Enterprise Holdings');
  const [currency, setCurrency] = useState<CurrencyCode>(org.currency);
  const [liquidity, setLiquidity] = useState(
    mode === 'edit' ? String(latestSnapshot.liquidity) : '3500000'
  );
  const [monthlyRevenue, setMonthlyRevenue] = useState(
    mode === 'edit' ? String(latestSnapshot.monthly_revenue) : '850000'
  );
  const [netProfit, setNetProfit] = useState(
    mode === 'edit' ? String(latestSnapshot.net_profit) : '240000'
  );
  const [burnRate, setBurnRate] = useState(
    mode === 'edit' ? String(latestSnapshot.burn_rate) : '390000'
  );
  const [recordedDate, setRecordedDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuestDemoToken(token)) {
      if (mode === 'new-company' && onGuestCreateOrg) {
        const newId = `guest-org-${Date.now()}`;
        const newOrg: Organization = {
          id: newId,
          owner_id: 'guest-executive',
          name: name.trim() || 'Guest Venture',
          industry: industry.trim() || 'Enterprise Holdings',
          currency,
          subscription_tier: 'pro',
          subscription_status: 'active',
          trial_ends_at: new Date(Date.now() + 7 * 86400_000).toISOString(),
          team_role: 'general_manager',
          monthly_revenue_target: Math.max(100000, Math.round(Number(monthlyRevenue) * 1.15)),
          is_active: true,
          created_at: new Date().toISOString(),
        };
        const newSnap: FinancialSnapshot = {
          id: `guest-snap-${Date.now()}`,
          org_id: newId,
          liquidity: Number(liquidity) || 0,
          monthly_revenue: Number(monthlyRevenue) || 0,
          net_profit: Number(netProfit) || 0,
          burn_rate: Number(burnRate) || 0,
          recorded_date: recordedDate,
        };
        onGuestCreateOrg(newOrg, newSnap);
        onClose();
        return;
      }
      if (mode === 'edit' && onGuestSaveSnapshot) {
        onGuestSaveSnapshot(
          {
            id: `guest-snap-${Date.now()}`,
            org_id: org.id,
            liquidity: Number(liquidity) || 0,
            monthly_revenue: Number(monthlyRevenue) || 0,
            net_profit: Number(netProfit) || 0,
            burn_rate: Number(burnRate) || 0,
            recorded_date: recordedDate,
          },
          currency
        );
        onClose();
        return;
      }
    }

    setSaving(true);
    setError(null);

    try {
      if (mode === 'new-company') {
        const res = await fetch('/api/organizations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: name.trim(),
            industry: industry.trim(),
            currency,
            liquidity: Number(liquidity),
            monthly_revenue: Number(monthlyRevenue),
            net_profit: Number(netProfit),
            burn_rate: Number(burnRate),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Failed to create organization.');
          setSaving(false);
          return;
        }
        await onSaved(data.organization?.id);
        onClose();
        return;
      }

      const res = await fetch('/api/snapshots', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          org_id: org.id,
          currency,
          liquidity: Number(liquidity),
          monthly_revenue: Number(monthlyRevenue),
          net_profit: Number(netProfit),
          burn_rate: Number(burnRate),
          recorded_date: recordedDate,
          ...(isDemoPreview && latestSnapshot.id && latestSnapshot.id !== 'empty'
            ? { replace_snapshot_id: latestSnapshot.id }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save snapshot.');
        setSaving(false);
        return;
      }
      await onSaved();
      onClose();
    } catch {
      setError('Network error while saving to cloud.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="sovereign-card w-full max-w-lg rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <h2 className="font-display text-base font-semibold text-white">
            {mode === 'new-company' ? t.modalNewEntityTitle : `${t.modalEditTitle} · ${org.name}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white"
            aria-label={t.cancel}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'new-company' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  {t.entityNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  {t.industryLabel}
                </label>
                <input
                  type="text"
                  required
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t.currencyLabel}
              </label>
              <div className="grid grid-cols-4 gap-1.5" dir="ltr">
                {CURRENCIES.map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`min-h-[42px] rounded-xl border font-mono text-xs font-semibold transition-colors ${
                      currency === cur
                        ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                        : 'border-white/10 bg-[#070B14] text-slate-400 hover:text-white'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>

            {mode === 'edit' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  {lang === 'ar'
                    ? 'تاريخ اللقطة'
                    : lang === 'fr'
                      ? 'Date du bilan'
                      : 'Snapshot Date'}
                </label>
                <input
                  type="date"
                  required
                  value={recordedDate}
                  onChange={(e) => setRecordedDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
            )}
          </div>

          {mode === 'edit' && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070B14]/70 px-3 py-2">
              <span className="text-[11px] text-slate-400">
                {isDemoPreview ? t.demoPreviewBanner : `${org.name} · ${currency}`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setLiquidity('0');
                  setMonthlyRevenue('0');
                  setNetProfit('0');
                  setBurnRate('0');
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{t.clearToZeroBtn}</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t.availableLiquidity} ({currency})
              </label>
              <input
                type="number"
                step="any"
                required
                value={liquidity}
                onChange={(e) => setLiquidity(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white tabular-nums focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t.monthlyRevenue} ({currency})
              </label>
              <input
                type="number"
                step="any"
                required
                value={monthlyRevenue}
                onChange={(e) => setMonthlyRevenue(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white tabular-nums focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t.netProfit} ({currency})
              </label>
              <input
                type="number"
                step="any"
                required
                value={netProfit}
                onChange={(e) => setNetProfit(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white tabular-nums focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t.burnRate} ({currency})
              </label>
              <input
                type="number"
                step="any"
                required
                min="0"
                value={burnRate}
                onChange={(e) => setBurnRate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white tabular-nums focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-white/12 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-cyan-500 px-5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
            >
              {saving ? '...' : mode === 'new-company' ? t.createEntity : t.saveChanges}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
