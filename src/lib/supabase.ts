import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const DEFAULT_SUPABASE_URL = 'https://agybiwypdejnmwdhpiqr.supabase.co';
export const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFneWJpd3lwZGVqbm13ZGhwaXFyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMzE5NTUsImV4cCI6MjExMTYwNzk1NX0.eGC8nu5suqrPOZDES-svPX0ESUaeTfLfc0P_otmP_SU';
export const SUPPORT_EMAIL = 'aminaseba534@gmail.com';


function readViteEnv(
  key: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY' | 'VITE_SUPER_ADMIN_EMAIL'
): string {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key]) {
      return String(import.meta.env[key]).trim();
    }
  } catch {
    // Fallback cleanly when import.meta.env is undefined
  }
  return '';
}

export const SUPER_ADMIN_EMAIL = readViteEnv('VITE_SUPER_ADMIN_EMAIL').toLowerCase();

export function isSuperAdminEmail(email?: string | null): boolean {
  if (!SUPER_ADMIN_EMAIL || !email) return false;
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

function resolveValidUrl(candidate?: string | null): string {
  const raw = (candidate || '').trim().replace(/\/+$/, '');
  if (!raw || /\s/.test(raw)) return DEFAULT_SUPABASE_URL;
  try {
    const parsed = new URL(raw);
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !parsed.hostname || parsed.hostname === 'supabase.co') {
      return DEFAULT_SUPABASE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_SUPABASE_URL;
  }
}

function resolveValidKey(candidate?: string | null): string {
  const raw = (candidate || '').trim();
  return raw || DEFAULT_SUPABASE_ANON_KEY;
}

let configuredUrl = resolveValidUrl(readViteEnv('VITE_SUPABASE_URL'));
let configuredAnonKey = resolveValidKey(readViteEnv('VITE_SUPABASE_ANON_KEY'));

function buildClient(url: string, anonKey: string): SupabaseClient {
  return createClient(resolveValidUrl(url), resolveValidKey(anonKey), {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  });
}

let supabaseInstance: SupabaseClient = buildClient(configuredUrl, configuredAnonKey);

export function initSupabaseClient(url?: string | null, anonKey?: string | null): SupabaseClient {
  const nextUrl = resolveValidUrl(url || configuredUrl);
  const nextKey = resolveValidKey(anonKey || configuredAnonKey);
  if (nextUrl === configuredUrl && nextKey === configuredAnonKey && supabaseInstance) {
    return supabaseInstance;
  }
  configuredUrl = nextUrl;
  configuredAnonKey = nextKey;
  supabaseInstance = buildClient(nextUrl, nextKey);
  return supabaseInstance;
}

export function getSupabaseClient(): SupabaseClient {
  return supabaseInstance;
}

export function isSupabaseClientReady(): boolean {
  return Boolean(supabaseInstance);
}

const orgProvisionLocks = new Map<string, Promise<void>>();

export async function ensureUserOrganizationInSupabase(
  user: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
  },
  preferred?: {
    name?: string;
    industry?: string;
    currency?: string;
  }
): Promise<void> {
  if (!user?.id) return;
  const activeLock = orgProvisionLocks.get(user.id);
  if (activeLock) return activeLock;

  const task = (async () => {
    const supabase = getSupabaseClient();
    const email = (user.email || '').trim().toLowerCase();

    const { data: existing, error: selectErr } = await supabase
      .from('organizations')
      .select('id, owner_email')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: true })
      .limit(1);

    if (selectErr) return;

    if (existing && existing.length > 0) {
      const first = existing[0] as { id: string; owner_email?: string | null };
      if (email && !first.owner_email) {
        try {
          await supabase
            .from('organizations')
            .update({ owner_email: email })
            .eq('id', first.id);
        } catch {
          // Ignore if owner_email column has not been migrated yet
        }
      }
      return;
    }

    const meta = user.user_metadata || {};
    const rawOrgName =
      preferred?.name?.trim() ||
      (typeof meta.organization_name === 'string' ? meta.organization_name.trim() : '') ||
      '';
    const rawLabel =
      (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
      (email ? email.split('@')[0] : 'Executive');
    const orgName = rawOrgName || `${rawLabel.slice(0, 65)} Holdings`;

    const industry =
      preferred?.industry?.trim() ||
      (typeof meta.industry === 'string' && meta.industry.trim()) ||
      'Holding & Investments';

    const rawCurrency = (
      preferred?.currency ||
      (typeof meta.currency === 'string' ? meta.currency : 'SAR')
    )
      .trim()
      .toUpperCase();
    const currency = ['SAR', 'USD', 'EUR', 'DZD'].includes(rawCurrency) ? rawCurrency : 'SAR';

    const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const target = currency === 'DZD' ? 75000000 : 4000000;

    let createdId: string | null = null;
    const fullInsert = await supabase
      .from('organizations')
      .insert({
        owner_id: user.id,
        owner_email: email,
        name: orgName,
        industry,
        currency,
        subscription_tier: 'pro',
        subscription_status: 'trial',
        trial_ends_at: trialEndsAt,
        monthly_revenue_target: target,
        team_role: 'general_manager',
        is_active: true,
      })
      .select('id')
      .single();

    if (!fullInsert.error && fullInsert.data?.id) {
      createdId = fullInsert.data.id as string;
    } else {
      const baseInsert = await supabase
        .from('organizations')
        .insert({
          owner_id: user.id,
          name: orgName,
          industry,
          currency,
          subscription_tier: 'pro',
          is_active: true,
        })
        .select('id')
        .single();
      if (!baseInsert.error && baseInsert.data?.id) {
        createdId = baseInsert.data.id as string;
      }
    }

    if (createdId) {
      await supabase.from('financial_snapshots').insert({
        org_id: createdId,
        liquidity: 2500000,
        monthly_revenue: 650000,
        net_profit: 185000,
        burn_rate: 310000,
        recorded_date: new Date().toISOString().slice(0, 10),
      });
    }
  })()
    .catch(() => {
      // Handled safely without interrupting auth flow; backend /api/workspace also provisions if needed
    })
    .finally(() => {
      orgProvisionLocks.delete(user.id);
    });

  orgProvisionLocks.set(user.id, task);
  return task;
}
