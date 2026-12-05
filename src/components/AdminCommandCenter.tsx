import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Crown, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AdminOrgSummary, LanguageCode, Organization, SubscriptionStatus, SubscriptionTier } from '../types';
import { formatMoney, translations } from '../i18n';
import { getSupabaseClient, isSuperAdminEmail } from '../lib/supabase';

interface Props {
  lang: LanguageCode;
  token: string;
  isSuperAdmin?: boolean;
  onOrgUpdated: () => void;
}

const TIERS: SubscriptionTier[] = ['starter', 'pro', 'enterprise'];

function normalizeAdminOrgRow(
  raw: Organization,
  fallback?: AdminOrgSummary,
  stats?: { snapCount: number; consCount: number; candCount: number; latestLiquidity: number }
): AdminOrgSummary {
  const createdMs = Date.parse(raw.created_at || '') || Date.now();
  const defaultTrialEnds = new Date(createdMs + 7 * 24 * 60 * 60 * 1000).toISOString();
  const status: SubscriptionStatus =
    raw.subscription_status ||
    fallback?.subscription_status ||
    (raw.is_active ? 'trial' : 'suspended');
  const trialEndsAt = raw.trial_ends_at || fallback?.trial_ends_at || defaultTrialEnds;

  return {
    id: raw.id,
    owner_id: raw.owner_id,
    owner_email:
      raw.owner_email ||
      fallback?.owner_email ||
      `tenant-${String(raw.owner_id || '').slice(0, 6)}`,
    name: raw.name,
    industry: raw.industry,
    currency: raw.currency,
    subscription_tier: raw.subscription_tier || fallback?.subscription_tier || 'pro',
    subscription_status: status,
    trial_ends_at: trialEndsAt,
    monthly_revenue_target: raw.monthly_revenue_target ?? fallback?.monthly_revenue_target ?? 4000000,
    team_role: raw.team_role || fallback?.team_role || 'general_manager',
    is_active: status === 'suspended' ? false : raw.is_active,
    created_at: raw.created_at,
    snapshot_count: stats?.snapCount ?? fallback?.snapshot_count ?? 0,
    consultation_count: stats?.consCount ?? fallback?.consultation_count ?? 0,
    candidate_count: stats?.candCount ?? fallback?.candidate_count ?? 0,
    latest_liquidity: stats?.latestLiquidity ?? fallback?.latest_liquidity ?? 0,
  };
}

export const AdminCommandCenter: React.FC<Props> = ({ lang, token, isSuperAdmin, onOrgUpdated }) => {
  const t = translations[lang];
  const [orgs, setOrgs] = useState<AdminOrgSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const sessionEmail = (sessionData.session?.user?.email || '').trim().toLowerCase();

      let directOrgs: Organization[] = [];
      let directError = false;
      const statsMap = new Map<
        string,
        { snapCount: number; consCount: number; candCount: number; latestLiquidity: number }
      >();

      if (sessionData.session && (isSuperAdmin || isSuperAdminEmail(sessionEmail))) {
        const [orgsRes, snapsRes, consRes, candsRes] = await Promise.all([
          supabase.from('organizations').select('*').order('created_at', { ascending: true }),
          supabase.from('financial_snapshots').select('org_id, liquidity, recorded_date'),
          supabase.from('ai_consultations').select('org_id'),
          supabase.from('hr_candidates').select('org_id'),
        ]);

        if (!orgsRes.error && orgsRes.data) {
          directOrgs = orgsRes.data as Organization[];
          const snaps = (snapsRes.data || []) as Array<{
            org_id: string;
            liquidity: number;
            recorded_date: string;
          }>;
          const cons = (consRes.data || []) as Array<{ org_id: string }>;
          const cands = (candsRes.data || []) as Array<{ org_id: string }>;

          for (const org of directOrgs) {
            const orgSnaps = snaps
              .filter((s) => s.org_id === org.id)
              .sort((a, b) => String(b.recorded_date).localeCompare(String(a.recorded_date)));
            statsMap.set(org.id, {
              snapCount: orgSnaps.length,
              consCount: cons.filter((c) => c.org_id === org.id).length,
              candCount: cands.filter((c) => c.org_id === org.id).length,
              latestLiquidity: orgSnaps[0] ? Number(orgSnaps[0].liquidity) || 0 : 0,
            });
          }
        } else {
          directError = true;
        }
      }

      let apiOrgs: AdminOrgSummary[] = [];
      let apiErrorMsg: string | null = null;
      try {
        const res = await fetch('/api/admin/organizations', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (res.ok) {
          apiOrgs = (data.organizations || []) as AdminOrgSummary[];
        } else {
          apiErrorMsg = data.error || 'Failed to load platform organizations.';
        }
      } catch {
        apiErrorMsg = 'Network error loading Founder Command Center.';
      }

      if (directOrgs.length > 0 && !directError) {
        const apiById = new Map(apiOrgs.map((o) => [o.id, o]));
        const merged = new Map<string, AdminOrgSummary>();
        for (const raw of directOrgs) {
          merged.set(raw.id, normalizeAdminOrgRow(raw, apiById.get(raw.id), statsMap.get(raw.id)));
        }
        for (const extra of apiOrgs) {
          if (!merged.has(extra.id)) {
            merged.set(extra.id, extra);
          }
        }
        setOrgs(Array.from(merged.values()));
      } else if (apiOrgs.length > 0) {
        setOrgs(apiOrgs);
      } else if (apiErrorMsg) {
        setError(apiErrorMsg);
      } else {
        setOrgs([]);
      }
    } catch {
      setError('Network error loading Founder Command Center.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const patchOrganization = async (
    id: string,
    payload: {
      is_active?: boolean;
      subscription_status?: SubscriptionStatus;
      subscription_tier?: SubscriptionTier;
    }
  ) => {
    setUpdatingId(id);
    setError(null);
    try {
      const updates: Record<string, unknown> = {};
      if (payload.subscription_status) {
        updates.subscription_status = payload.subscription_status;
        if (payload.subscription_status === 'active') {
          updates.is_active = true;
        } else if (payload.subscription_status === 'trial') {
          updates.is_active = true;
          updates.trial_ends_at = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        } else {
          updates.is_active = false;
        }
      } else if (typeof payload.is_active === 'boolean') {
        updates.is_active = payload.is_active;
        updates.subscription_status = payload.is_active ? 'active' : 'suspended';
      }
      if (payload.subscription_tier) {
        updates.subscription_tier = payload.subscription_tier;
      }

      let updatedDirectly = false;
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const sessionEmail = (sessionData.session?.user?.email || '').trim().toLowerCase();

      if (sessionData.session && (isSuperAdmin || isSuperAdminEmail(sessionEmail))) {
        const directRes = await supabase
          .from('organizations')
          .update(updates)
          .eq('id', id)
          .select()
          .single();

        if (!directRes.error && directRes.data) {
          updatedDirectly = true;
        } else {
          const baseUpdates: Record<string, unknown> = {};
          if (typeof updates.is_active === 'boolean') baseUpdates.is_active = updates.is_active;
          if (updates.subscription_tier) baseUpdates.subscription_tier = updates.subscription_tier;
          if (Object.keys(baseUpdates).length > 0) {
            const baseRes = await supabase
              .from('organizations')
              .update(baseUpdates)
              .eq('id', id)
              .select()
              .single();
            if (!baseRes.error && baseRes.data) {
              updatedDirectly = true;
            }
          }
        }
      }

      const apiRes = await fetch(`/api/admin/organizations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (updatedDirectly || apiRes.ok) {
        await loadAdminData();
        onOrgUpdated();
      } else {
        const errData = await apiRes.json().catch(() => ({}));
        setError(errData.error || 'Failed to update organization status.');
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const totalSnapshots = orgs.reduce((acc, o) => acc + o.snapshot_count, 0);
  const totalConsultations = orgs.reduce((acc, o) => acc + o.consultation_count, 0);
  const activeCount = orgs.filter(
    (o) => o.is_active && o.subscription_status !== 'suspended'
  ).length;

  return (
    <div className="space-y-6">
      <div className="sovereign-card rounded-2xl p-6 border border-[#D4AF37]/30">
        <div className="flex items-center gap-2.5">
          <Crown className="h-5 w-5 text-[#D4AF37]" />
          <h2 className="font-display text-lg font-semibold text-white">{t.adminTitle}</h2>
        </div>
        <p className="mt-1 text-xs text-slate-400">{t.adminSubtitle}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="sovereign-card rounded-2xl p-5">
          <div className="text-xs text-slate-400">{t.adminTotalOrgs}</div>
          <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">{orgs.length}</div>
        </div>
        <div className="sovereign-card rounded-2xl p-5">
          <div className="text-xs text-slate-400">{t.adminActiveOrgs}</div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-400 tabular-nums">{activeCount}</div>
        </div>
        <div className="sovereign-card rounded-2xl p-5">
          <div className="text-xs text-slate-400">{t.adminTotalSnapshots}</div>
          <div className="mt-2 font-mono text-2xl font-bold text-cyan-400 tabular-nums">{totalSnapshots}</div>
        </div>
        <div className="sovereign-card rounded-2xl p-5">
          <div className="text-xs text-slate-400">{t.adminTotalAiCalls}</div>
          <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">{totalConsultations}</div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="sovereign-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-[#070B14]/70 text-slate-400">
                <th className="px-4 py-3.5 font-medium text-start">{t.adminColOrg}</th>
                <th className="px-4 py-3.5 font-medium text-start">{t.adminColOwner}</th>
                <th className="px-4 py-3.5 font-medium text-start">{t.adminColIndustry}</th>
                <th className="px-4 py-3.5 font-medium text-start">{t.availableLiquidity}</th>
                <th className="px-4 py-3.5 font-medium text-start">{t.adminColTier}</th>
                <th className="px-4 py-3.5 font-medium text-start">{t.adminColStatus}</th>
                <th className="px-4 py-3.5 font-medium text-start">{t.adminColTrialEnds}</th>
                <th className="px-4 py-3.5 font-medium text-end">{t.adminColActions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    ...
                  </td>
                </tr>
              ) : (
                orgs.map((org) => {
                  const status: SubscriptionStatus = !org.is_active
                    ? 'suspended'
                    : org.subscription_status || 'trial';
                  const daysLeft = org.trial_ends_at
                    ? Math.max(
                        0,
                        Math.ceil(
                          (Date.parse(org.trial_ends_at) - Date.now()) / (1000 * 60 * 60 * 24)
                        )
                      )
                    : 0;

                  return (
                    <tr
                      key={org.id}
                      className="border-b border-white/6 transition-colors hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-3.5 font-semibold text-white whitespace-nowrap">
                        {org.name}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-300 whitespace-nowrap">
                        {org.owner_email}
                      </td>
                      <td className="px-4 py-3.5 text-slate-400 whitespace-nowrap">
                        {org.industry}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-cyan-300 whitespace-nowrap tabular-nums">
                        {formatMoney(org.latest_liquidity, org.currency, lang)}
                      </td>
                      <td className="px-4 py-3.5">
                        <select
                          value={org.subscription_tier}
                          disabled={updatingId === org.id}
                          onChange={(e) =>
                            void patchOrganization(org.id, {
                              subscription_tier: e.target.value as SubscriptionTier,
                            })
                          }
                          className="min-h-[34px] rounded-lg border border-white/12 bg-[#070B14] px-2.5 py-1 text-xs font-medium text-white focus:border-cyan-500 focus:outline-none"
                        >
                          {TIERS.map((tier) => (
                            <option key={tier} value={tier} className="bg-[#0D1322]">
                              {tier.toUpperCase()}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {status === 'active' ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{t.adminStatusActive}</span>
                          </span>
                        ) : status === 'trial' ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
                            <Clock className="h-3.5 w-3.5" />
                            <span>
                              {t.adminStatusTrial} ({daysLeft}d)
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-medium text-rose-400">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            <span>{t.adminStatusSuspended}</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-300 whitespace-nowrap tabular-nums">
                        {status === 'active'
                          ? '∞'
                          : org.trial_ends_at
                            ? org.trial_ends_at.slice(0, 10)
                            : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={updatingId === org.id || status === 'active'}
                            onClick={() =>
                              void patchOrganization(org.id, { subscription_status: 'active' })
                            }
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{t.adminBtnActive}</span>
                          </button>
                          <button
                            type="button"
                            disabled={updatingId === org.id}
                            onClick={() =>
                              void patchOrganization(org.id, { subscription_status: 'trial' })
                            }
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-40"
                          >
                            <Clock className="h-3 w-3" />
                            <span>{t.adminBtnTrial}</span>
                          </button>
                          <button
                            type="button"
                            disabled={updatingId === org.id || status === 'suspended'}
                            onClick={() =>
                              void patchOrganization(org.id, { subscription_status: 'suspended' })
                            }
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
                          >
                            <ShieldAlert className="h-3 w-3" />
                            <span>{t.adminBtnSuspend}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
