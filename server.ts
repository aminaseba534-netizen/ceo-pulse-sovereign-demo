import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config();

if (process.env.DISABLE_HMR === undefined) {
  process.env.DISABLE_HMR = 'true';
}

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'sovereign-enterprise-db.json');
const DEPLOY_DIR = path.resolve(process.cwd(), 'deploy');

const SESSION_SECRET =
  process.env.SOVEREIGN_SESSION_SECRET && process.env.SOVEREIGN_SESSION_SECRET.trim().length >= 16
    ? process.env.SOVEREIGN_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const DEFAULT_SUPABASE_URL = 'https://agybiwypdejnmwdhpiqr.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_lhdFY816Ccai858-mgXS9A_wWMPasac';
const DEFAULT_SUPER_ADMIN_EMAIL = 'aminaseba534@gmail.com';

function resolveValidSupabaseUrl(candidate?: string | null): string {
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

const SUPABASE_URL = resolveValidSupabaseUrl(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
);
const SUPABASE_ANON_KEY =
  (process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_KEY ||
    DEFAULT_SUPABASE_ANON_KEY).trim() || DEFAULT_SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const APP_URL = (process.env.APP_URL || '').replace(/\/+$/, '');
const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const SUPER_ADMIN_EMAIL = (
  process.env.SUPER_ADMIN_EMAIL ||
  process.env.VITE_SUPER_ADMIN_EMAIL ||
  DEFAULT_SUPER_ADMIN_EMAIL
)
  .trim()
  .toLowerCase();
const HAS_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

type SubscriptionStatus = 'trial' | 'active' | 'suspended';
type TeamRole = 'general_manager' | 'accountant' | 'hr';

interface UserRecord {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  password_salt: string;
  privacy_pin_hash: string | null;
  privacy_pin_salt: string | null;
  created_at: string;
}

interface OrganizationRecord {
  id: string;
  owner_id: string;
  owner_email?: string;
  name: string;
  industry: string;
  currency: 'SAR' | 'USD' | 'EUR' | 'DZD';
  subscription_tier: 'starter' | 'pro' | 'enterprise';
  subscription_status?: SubscriptionStatus;
  trial_ends_at?: string;
  monthly_revenue_target?: number;
  team_role?: TeamRole;
  is_active: boolean;
  created_at: string;
}

interface OrgMetaRecord {
  subscription_status?: SubscriptionStatus;
  trial_ends_at?: string;
  monthly_revenue_target?: number;
  team_role?: TeamRole;
  owner_email?: string;
}

interface SnapshotRecord {
  id: string;
  org_id: string;
  liquidity: number;
  monthly_revenue: number;
  net_profit: number;
  burn_rate: number;
  recorded_date: string;
  created_at: string;
}

interface ConsultationRecord {
  id: string;
  org_id: string;
  prompt: string;
  directive: string;
  engine?: string;
  created_at: string;
}

interface CandidateRecord {
  id: string;
  org_id: string;
  job_title: string;
  candidate_name: string;
  match_score: number;
  summary: string;
  whatsapp_invite: string;
  created_at: string;
}

interface DepartmentRecord {
  id: string;
  org_id: string;
  name: string;
  head_name: string;
  monthly_budget: number;
  created_at: string;
}

interface EmployeeRecord {
  id: string;
  org_id: string;
  department_id: string | null;
  name: string;
  role: string;
  monthly_salary: number;
  performance_score: number;
  status: 'active' | 'on_leave' | 'inactive';
  created_at: string;
}

interface CashFlowEntryRecord {
  id: string;
  org_id: string;
  department_id: string | null;
  type: 'income' | 'expense';
  vendor_or_source: string;
  amount: number;
  entry_date: string;
  notes?: string;
  receipt_scanned?: boolean;
  created_at: string;
}

interface InvoiceRecord {
  id: string;
  org_id: string;
  party_type: 'receivable' | 'payable';
  party_name: string;
  phone?: string;
  amount: number;
  due_date: string;
  status: 'paid' | 'pending' | 'overdue';
  notes?: string;
  created_at: string;
}

interface AuditLogRecord {
  id: string;
  org_id: string;
  user_email: string;
  action: string;
  details: string;
  created_at: string;
}

interface ApprovalRequestRecord {
  id: string;
  org_id: string;
  requested_by_email: string;
  requester_role: TeamRole;
  title: string;
  category: 'expense' | 'budget' | 'hiring';
  amount: number;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by_email?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

interface CeoAgendaRecord {
  id: string;
  org_id: string;
  title: string;
  category: 'meeting' | 'contract' | 'decision' | 'gap';
  due_time: string;
  priority: 'high' | 'normal';
  completed: boolean;
  created_by_email?: string;
  created_at: string;
}

interface MagicTokenRecord {
  token: string;
  email: string;
  expires_at: number;
}

interface EnterpriseDbState {
  users: UserRecord[];
  organizations: OrganizationRecord[];
  org_meta: Record<string, OrgMetaRecord>;
  financial_snapshots: SnapshotRecord[];
  ai_consultations: ConsultationRecord[];
  hr_candidates: CandidateRecord[];
  departments: DepartmentRecord[];
  employees: EmployeeRecord[];
  cash_flow_entries: CashFlowEntryRecord[];
  invoices: InvoiceRecord[];
  audit_logs: AuditLogRecord[];
  approval_requests: ApprovalRequestRecord[];
  agenda_items: CeoAgendaRecord[];
  magic_tokens: MagicTokenRecord[];
}

interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    full_name: string;
    is_super_admin: boolean;
    rawToken: string;
  };
}

function hashSecret(secret: string, salt: string): string {
  return crypto.scryptSync(secret, salt, 64).toString('hex');
}

function verifySecret(secret: string, salt: string, expectedHex: string): boolean {
  const attempt = Buffer.from(hashSecret(secret, salt), 'hex');
  const stored = Buffer.from(expectedHex, 'hex');
  if (attempt.length !== stored.length) return false;
  return crypto.timingSafeEqual(attempt, stored);
}

function defaultSeedState(): EnterpriseDbState {
  const now = new Date().toISOString();
  const ownerId = '00000000-0000-4000-8000-000000000001';
  const clientId = '00000000-0000-4000-8000-000000000002';

  const salt1 = crypto.randomBytes(16).toString('hex');
  const salt2 = crypto.randomBytes(16).toString('hex');

  const org1 = '11111111-1111-4111-8111-111111111101';
  const org2 = '22222222-2222-4222-8222-222222222202';
  const org3 = '33333333-3333-4333-8333-333333333303';

  const trialEndIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  return {
    users: [
      {
        id: ownerId,
        email: SUPER_ADMIN_EMAIL,
        full_name: 'Platform Founder & CEO',
        password_salt: salt1,
        password_hash: hashSecret('Sovereign2026!', salt1),
        privacy_pin_hash: null,
        privacy_pin_salt: null,
        created_at: now,
      },
      {
        id: clientId,
        email: 'ceo@horizon-logistics.io',
        full_name: 'Tariq Al-Rashid',
        password_salt: salt2,
        password_hash: hashSecret('Horizon2026!', salt2),
        privacy_pin_hash: null,
        privacy_pin_salt: null,
        created_at: now,
      },
    ],
    organizations: [
      {
        id: org1,
        owner_id: ownerId,
        name: 'Sovereign Capital Holdings',
        industry: 'Private Equity & FinTech',
        currency: 'SAR',
        subscription_tier: 'enterprise',
        subscription_status: 'active',
        trial_ends_at: trialEndIso,
        monthly_revenue_target: 4000000,
        team_role: 'general_manager',
        is_active: true,
        created_at: now,
      },
      {
        id: org2,
        owner_id: ownerId,
        name: 'Maghreb Industrial Group',
        industry: 'Manufacturing & Energy',
        currency: 'DZD',
        subscription_tier: 'pro',
        subscription_status: 'active',
        trial_ends_at: trialEndIso,
        monthly_revenue_target: 75000000,
        team_role: 'general_manager',
        is_active: true,
        created_at: now,
      },
      {
        id: org3,
        owner_id: clientId,
        name: 'Horizon Logistics MENA',
        industry: 'Supply Chain & Freight',
        currency: 'USD',
        subscription_tier: 'pro',
        subscription_status: 'trial',
        trial_ends_at: trialEndIso,
        monthly_revenue_target: 1500000,
        team_role: 'general_manager',
        is_active: true,
        created_at: now,
      },
    ],
    org_meta: {},
    financial_snapshots: [
      { id: 's-101', org_id: org1, liquidity: 11400000, monthly_revenue: 2800000, net_profit: 720000, burn_rate: 1120000, recorded_date: '2026-06-01', created_at: now },
      { id: 's-102', org_id: org1, liquidity: 12100000, monthly_revenue: 2950000, net_profit: 790000, burn_rate: 1140000, recorded_date: '2026-07-01', created_at: now },
      { id: 's-103', org_id: org1, liquidity: 12750000, monthly_revenue: 3100000, net_profit: 840000, burn_rate: 1180000, recorded_date: '2026-08-01', created_at: now },
      { id: 's-104', org_id: org1, liquidity: 13400000, monthly_revenue: 3250000, net_profit: 905000, burn_rate: 1160000, recorded_date: '2026-09-01', created_at: now },
      { id: 's-105', org_id: org1, liquidity: 14120000, monthly_revenue: 3340000, net_profit: 940000, burn_rate: 1170000, recorded_date: '2026-10-01', created_at: now },
      { id: 's-106', org_id: org1, liquidity: 14850000, monthly_revenue: 3420000, net_profit: 980000, burn_rate: 1150000, recorded_date: '2026-11-01', created_at: now },

      { id: 's-201', org_id: org2, liquidity: 244000000, monthly_revenue: 55000000, net_profit: 11200000, burn_rate: 31000000, recorded_date: '2026-09-01', created_at: now },
      { id: 's-202', org_id: org2, liquidity: 264000000, monthly_revenue: 60000000, net_profit: 12900000, burn_rate: 31200000, recorded_date: '2026-10-01', created_at: now },
      { id: 's-203', org_id: org2, liquidity: 285000000, monthly_revenue: 64000000, net_profit: 14200000, burn_rate: 31500000, recorded_date: '2026-11-01', created_at: now },

      { id: 's-301', org_id: org3, liquidity: 3640000, monthly_revenue: 990000, net_profit: 155000, burn_rate: 635000, recorded_date: '2026-09-01', created_at: now },
      { id: 's-302', org_id: org3, liquidity: 3920000, monthly_revenue: 1110000, net_profit: 192000, burn_rate: 645000, recorded_date: '2026-10-01', created_at: now },
      { id: 's-303', org_id: org3, liquidity: 4200000, monthly_revenue: 1180000, net_profit: 215000, burn_rate: 640000, recorded_date: '2026-11-01', created_at: now },
    ],
    ai_consultations: [
      {
        id: 'con-1',
        org_id: org1,
        prompt: 'Evaluate current treasury buffer before Q1 expansion.',
        directive:
          '1. Lock 40% of liquid reserves (SAR 5.94M) into 90-day sovereign yield instruments while preserving a 12.9-month operational runway.\n2. Maintain monthly burn below SAR 1.18M as revenue compounds at 4.1% MoM across the last 3 snapshots.\n3. Fast-track high-margin Riyadh enterprise contracts to cross SAR 3.8M monthly revenue.',
        engine: 'Sovereign Brief',
        created_at: now,
      },
      {
        id: 'con-2',
        org_id: org3,
        prompt: 'Assess fleet expansion readiness for Q1.',
        directive:
          '1. Preserve at least USD 3.8M liquidity floor (5.9 months runway) before committing to new fleet leases.\n2. Target 8% reduction in fuel & corridor burn from USD 640K toward USD 588K.\n3. Structure milestone-backed enterprise freight SLAs to accelerate net profit above USD 260K/mo.',
        engine: 'Sovereign Brief',
        created_at: now,
      },
    ],
    hr_candidates: [
      {
        id: 'cand-1',
        org_id: org1,
        job_title: 'VP of Finance & Treasury',
        candidate_name: 'Nadia Al-Mansour',
        match_score: 94,
        summary: '12 years leading GCC holding-group liquidity restructuring, IFRS reporting, and M&A capital allocation.',
        whatsapp_invite:
          'Hello Nadia, following our executive review of your profile for VP of Finance & Treasury at Sovereign Capital Holdings, we invite you to a confidential 20-minute CEO briefing. Please share your preferred slot.',
        created_at: now,
      },
      {
        id: 'cand-2',
        org_id: org3,
        job_title: 'Director of MENA Logistics',
        candidate_name: 'Karim Benali',
        match_score: 89,
        summary: '9 years scaling cross-border freight hubs across Jeddah, Dubai, and Algiers with 18% route margin improvement.',
        whatsapp_invite:
          'Hello Karim, Horizon Logistics MENA reviewed your profile for Director of MENA Logistics and would like to schedule an executive interview this week.',
        created_at: now,
      },
    ],
    departments: [
      { id: 'dept-1', org_id: org1, name: 'Executive & Treasury', head_name: 'Faisal Al-Harbi', monthly_budget: 260000, created_at: now },
      { id: 'dept-2', org_id: org1, name: 'AI & Engineering', head_name: 'Lina Mansour', monthly_budget: 340000, created_at: now },
      { id: 'dept-3', org_id: org3, name: 'Fleet Operations', head_name: 'Karim Benali', monthly_budget: 220000, created_at: now },
    ],
    employees: [
      { id: 'emp-1', org_id: org1, department_id: 'dept-1', name: 'Faisal Al-Harbi', role: 'CFO', monthly_salary: 65000, performance_score: 96, status: 'active', created_at: now },
      { id: 'emp-2', org_id: org1, department_id: 'dept-2', name: 'Lina Mansour', role: 'VP Engineering', monthly_salary: 58000, performance_score: 94, status: 'active', created_at: now },
      { id: 'emp-3', org_id: org1, department_id: 'dept-2', name: 'Omar Al-Zahrani', role: 'Principal Architect', monthly_salary: 42000, performance_score: 91, status: 'active', created_at: now },
      { id: 'emp-4', org_id: org3, department_id: 'dept-3', name: 'Youssef Haddad', role: 'Operations Lead', monthly_salary: 18500, performance_score: 88, status: 'active', created_at: now },
    ],
    cash_flow_entries: [
      { id: 'cf-1', org_id: org1, department_id: 'dept-1', type: 'income', vendor_or_source: 'Riyadh Sovereign Enterprise Retainer', amount: 480000, entry_date: now.slice(0, 10), notes: 'Q4 retainer settlement', receipt_scanned: false, created_at: now },
      { id: 'cf-2', org_id: org1, department_id: 'dept-2', type: 'expense', vendor_or_source: 'Google Cloud & GPU Cluster', amount: 82000, entry_date: now.slice(0, 10), notes: 'Production AI infra', receipt_scanned: true, created_at: now },
    ],
    invoices: [
      { id: 'inv-1', org_id: org1, party_type: 'receivable', party_name: 'Al-Noor Sovereign Ventures', phone: '966500112233', amount: 340000, due_date: '2026-11-15', status: 'overdue', notes: 'Advisory Milestone #3', created_at: now },
      { id: 'inv-2', org_id: org1, party_type: 'payable', party_name: 'GCC Cloud Infrastructure Co.', phone: '', amount: 95000, due_date: '2026-12-20', status: 'pending', notes: 'Annual cluster reserve', created_at: now },
    ],
    audit_logs: [
      {
        id: 'aud-1',
        org_id: org1,
        user_email: SUPER_ADMIN_EMAIL,
        action: 'SNAPSHOT_RECORDED',
        details: 'Liquidity SAR 14,850,000 · Revenue SAR 3,420,000',
        created_at: now,
      },
      {
        id: 'aud-2',
        org_id: org1,
        user_email: SUPER_ADMIN_EMAIL,
        action: 'CASH_FLOW_LOGGED',
        details: 'Income: Riyadh Sovereign Enterprise Retainer (480,000)',
        created_at: now,
      },
    ],
    approval_requests: [
      {
        id: 'apr-1',
        org_id: org1,
        requested_by_email: 'finance@sovereigncapital.io',
        requester_role: 'accountant',
        title: 'Q1 Cloud GPU Cluster Expansion Reserve',
        category: 'budget',
        amount: 145000,
        notes: 'Scale inference nodes for regional client onboarding',
        status: 'pending',
        reviewed_by_email: null,
        reviewed_at: null,
        created_at: now,
      },
    ],
    agenda_items: [
      {
        id: 'ag-1',
        org_id: org1,
        title: 'Treasury Liquidity & Sovereign Yield Committee Briefing',
        category: 'meeting',
        due_time: '11:30',
        priority: 'high',
        completed: false,
        created_by_email: SUPER_ADMIN_EMAIL,
        created_at: now,
      },
      {
        id: 'ag-2',
        org_id: org1,
        title: 'Sign Enterprise AI Cloud SLA Renewal Contract',
        category: 'contract',
        due_time: '15:00',
        priority: 'high',
        completed: false,
        created_by_email: SUPER_ADMIN_EMAIL,
        created_at: now,
      },
      {
        id: 'ag-3',
        org_id: org1,
        title: 'Approve Q1 Capital Reserve Allocation Buffer',
        category: 'decision',
        due_time: '17:00',
        priority: 'normal',
        completed: false,
        created_by_email: SUPER_ADMIN_EMAIL,
        created_at: now,
      },
    ],
    magic_tokens: [],
  };
}

function readDb(): EnterpriseDbState {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const seed = defaultSeedState();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<EnterpriseDbState>;
    if (!Array.isArray(parsed.organizations) || !Array.isArray(parsed.users)) {
      const seed = defaultSeedState();
      fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
      return seed;
    }
    return {
      users: parsed.users,
      organizations: parsed.organizations,
      org_meta: parsed.org_meta && typeof parsed.org_meta === 'object' ? parsed.org_meta : {},
      financial_snapshots: Array.isArray(parsed.financial_snapshots) ? parsed.financial_snapshots : [],
      ai_consultations: Array.isArray(parsed.ai_consultations) ? parsed.ai_consultations : [],
      hr_candidates: Array.isArray(parsed.hr_candidates) ? parsed.hr_candidates : [],
      departments: Array.isArray(parsed.departments) ? parsed.departments : [],
      employees: Array.isArray(parsed.employees) ? parsed.employees : [],
      cash_flow_entries: Array.isArray(parsed.cash_flow_entries) ? parsed.cash_flow_entries : [],
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
      audit_logs: Array.isArray(parsed.audit_logs) ? parsed.audit_logs : [],
      approval_requests: Array.isArray(parsed.approval_requests) ? parsed.approval_requests : [],
      agenda_items: Array.isArray(parsed.agenda_items) ? parsed.agenda_items : [],
      magic_tokens: Array.isArray(parsed.magic_tokens) ? parsed.magic_tokens : [],
    };
  } catch {
    const seed = defaultSeedState();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
}

function writeDb(state: EnterpriseDbState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function signSessionToken(user: { id: string; email: string; full_name: string }): string {
  const payloadObj = {
    uid: user.id,
    email: user.email.toLowerCase(),
    name: user.full_name,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const payload = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyLocalSessionToken(token: string): { id: string; email: string; full_name: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid: string;
      email: string;
      name: string;
      exp: number;
    };
    if (!parsed.uid || !parsed.email || Date.now() > parsed.exp) return null;
    return { id: parsed.uid, email: parsed.email.toLowerCase(), full_name: parsed.name || 'Executive' };
  } catch {
    return null;
  }
}

function createSupabaseAnonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function createSupabaseUserClient(userJwt: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${userJwt}`,
      },
    },
  });
}

function createSupabaseAdminClient(fallbackJwt?: string): SupabaseClient {
  if (SUPABASE_SERVICE_ROLE_KEY) {
    return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return fallbackJwt ? createSupabaseUserClient(fallbackJwt) : createSupabaseAnonClient();
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = auth.slice(7).trim();

  if (HAS_SUPABASE) {
    try {
      const sb = createSupabaseAnonClient();
      const { data, error } = await sb.auth.getUser(token);
      if (!error && data.user) {
        const email = (data.user.email || '').toLowerCase();
        req.user = {
          id: data.user.id,
          email,
          full_name: (data.user.user_metadata?.full_name as string | undefined) || email.split('@')[0] || 'Executive',
          is_super_admin: email === SUPER_ADMIN_EMAIL,
          rawToken: token,
        };
        next();
        return;
      }
    } catch {
      // Check local fallback token below if needed
    }
  }

  const localUser = verifyLocalSessionToken(token);
  if (!localUser) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }

  req.user = {
    id: localUser.id,
    email: localUser.email,
    full_name: localUser.full_name,
    is_super_admin: localUser.email === SUPER_ADMIN_EMAIL,
    rawToken: token,
  };
  next();
}

function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user?.is_super_admin) {
    res.status(403).json({ error: 'Super-Admin privileges required.' });
    return;
  }
  next();
}

async function runGroqCompletion(systemPrompt: string, userPrompt: string, expectJson: boolean): Promise<{ text: string; model: string }> {
  const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
    headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
  });
  if (!modelsRes.ok) {
    throw new Error(`Groq model discovery failed (${modelsRes.status})`);
  }
  const modelsJson = (await modelsRes.json()) as { data?: Array<{ id: string }> };
  const available = (modelsJson.data || []).map((m) => m.id);
  const preferredOrder = ['llama-3.3-70b-versatile', 'llama-3.1-70b-versatile', 'qwen-qwq-32b', 'llama-3.1-8b-instant'];
  const selectedModel =
    preferredOrder.find((m) => available.includes(m)) ||
    available.find((id) => id.includes('llama') || id.includes('qwen')) ||
    'llama-3.3-70b-versatile';

  const body: Record<string, unknown> = {
    model: selectedModel,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.2,
  };
  if (expectJson) {
    body.response_format = { type: 'json_object' };
  }

  const chatRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${GROQ_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!chatRes.ok) {
    const err = await chatRes.text();
    throw new Error(`Groq inference failed (${chatRes.status}): ${err}`);
  }
  const chatData = (await chatRes.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = chatData.choices?.[0]?.message?.content;
  if (!content) throw new Error('Groq returned an empty response');
  return { text: content, model: `groq/${selectedModel}` };
}

function sanitizeAiError(err: unknown, fallbackMessage: string): string {
  const raw = err instanceof Error ? err.message : fallbackMessage;
  const cleaned = raw.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
  if (
    cleaned.includes('429') ||
    cleaned.includes('RESOURCE_EXHAUSTED') ||
    cleaned.toLowerCase().includes('quota')
  ) {
    return 'AI service rate limit temporarily reached. Please try again shortly.';
  }
  if (cleaned.trim().startsWith('{')) {
    return fallbackMessage;
  }
  return cleaned;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment variables.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeAiLanguage(raw: unknown): 'ar' | 'fr' | 'en' {
  if (raw === 'ar' || raw === 'fr') return raw;
  return 'en';
}

function validateSafeExternalUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

interface MarketNewsHeadline {
  headline: string;
  source: string;
  date: string;
  category: string;
  url?: string;
}

const MARKET_NEWS_TTL_MS = 6 * 60 * 60 * 1000;
const MARKET_NEWS_FALLBACK_TTL_MS = 60 * 60 * 1000;

const MARKET_NEWS_CACHE = new Map<
  string,
  { items: MarketNewsHeadline[]; fetchedAt: string; expiresAt: number; fallback?: boolean }
>();

function getFallbackMarketNews(language: 'ar' | 'fr' | 'en', date: string): MarketNewsHeadline[] {
  if (language === 'ar') {
    return [
      {
        headline: 'استقرار عوائد السندات السيادية مع ترقب الأسواق لتوجهات البنوك المركزية حول الفائدة',
        source: 'Reuters Macro',
        date,
        category: 'اقتصاد كلي',
      },
      {
        headline: 'توازن أسعار خام برنت عند مستويات داعمة لموازنات الطاقة في أسواق الشرق الأوسط وشمال أفريقيا',
        source: 'Energy Intelligence',
        date,
        category: 'الطاقة',
      },
      {
        headline: 'ثبات سعر صرف الدولار أمام العملات الرئيسية وسط متابعة مؤشرات السيولة والتضخم العالمية',
        source: 'Bloomberg FX',
        date,
        category: 'العملات',
      },
      {
        headline: 'نمو تدفقات الاستثمار المؤسسي نحو البنية التحتية السحابية والتحول الرقمي للشركات في المنطقة',
        source: 'Asharq Business',
        date,
        category: 'الأسواق',
      },
      {
        headline: 'أولوية تحوط الشركات الكبرى للسيولة التشغيلية وتنويع سلاسل الإمداد خلال الربع الحالي',
        source: 'Financial Times',
        date,
        category: 'الشركات',
      },
    ];
  }
  if (language === 'fr') {
    return [
      {
        headline: 'Les rendements obligataires se stabilisent alors que les marchés évaluent la trajectoire des taux directeurs',
        source: 'Reuters Macro',
        date,
        category: 'Macro',
      },
      {
        headline: 'Le baril de Brent reste soutenu par l’équilibre entre offre énergétique et demande industrielle',
        source: 'Les Échos',
        date,
        category: 'Énergie',
      },
      {
        headline: 'Le dollar et l’euro évoluent dans une bande étroite avant la publication des indicateurs d’inflation',
        source: 'Bloomberg FX',
        date,
        category: 'Devises',
      },
      {
        headline: 'Les investissements d’entreprise s’accélèrent dans le cloud souverain, l’automatisation et la finance B2B',
        source: 'Financial Times',
        date,
        category: 'Marchés',
      },
      {
        headline: 'Les directions financières renforcent leurs réserves de trésorerie et optimisent les délais de recouvrement',
        source: 'La Tribune',
        date,
        category: 'Trésorerie',
      },
    ];
  }
  return [
    {
      headline: 'Global sovereign yields steady as central banks weigh disinflation momentum and liquidity conditions',
      source: 'Reuters Macro',
      date,
      category: 'Macro',
    },
    {
      headline: 'Brent crude holds steady amid balanced supply guidance and industrial demand across MENA corridors',
      source: 'Energy Intelligence',
      date,
      category: 'Energy',
    },
    {
      headline: 'USD and EUR trade in measured ranges ahead of key monetary policy and trade balance releases',
      source: 'Bloomberg FX',
      date,
      category: 'FX',
    },
    {
      headline: 'Institutional capital continues rotating toward enterprise cloud infrastructure and digital treasury platforms',
      source: 'Financial Times',
      date,
      category: 'Markets',
    },
    {
      headline: 'Corporate CFOs prioritize cash conversion cycles and disciplined operating burn into quarter close',
      source: 'WSJ Pro',
      date,
      category: 'Treasury',
    },
  ];
}

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42703' ||
    msg.includes('schema cache') ||
    msg.includes('does not exist') ||
    msg.includes('column')
  );
}

async function recordAuditLog(
  orgId: string,
  user: NonNullable<AuthenticatedRequest['user']>,
  action: string,
  details: string
): Promise<AuditLogRecord> {
  const entry: AuditLogRecord = {
    id: crypto.randomUUID(),
    org_id: orgId,
    user_email: user.email,
    action,
    details: details.slice(0, 320),
    created_at: new Date().toISOString(),
  };

  if (HAS_SUPABASE) {
    try {
      const sb = createSupabaseUserClient(user.rawToken);
      const { data, error } = await sb.from('audit_logs').insert(entry).select().single();
      if (!error && data) {
        return data as AuditLogRecord;
      }
      if (error && !isMissingSchemaError(error)) {
        return entry;
      }
    } catch {
      // Fallback cleanly to local vault if table not yet migrated
    }
  }

  const db = readDb();
  db.audit_logs.unshift(entry);
  db.audit_logs = db.audit_logs.slice(0, 250);
  writeDb(db);
  return entry;
}

function normalizeOrganization(org: OrganizationRecord, meta?: OrgMetaRecord): OrganizationRecord {
  const createdMs = Date.parse(org.created_at || '') || Date.now();
  const defaultTrialEnds = new Date(createdMs + 7 * 24 * 60 * 60 * 1000).toISOString();
  const status: SubscriptionStatus =
    org.subscription_status ||
    meta?.subscription_status ||
    (org.is_active ? 'trial' : 'suspended');
  return {
    ...org,
    subscription_status: status,
    trial_ends_at: org.trial_ends_at || meta?.trial_ends_at || defaultTrialEnds,
    monthly_revenue_target: Number(org.monthly_revenue_target ?? meta?.monthly_revenue_target ?? 4000000) || 4000000,
    team_role: (org.team_role || meta?.team_role || 'general_manager') as TeamRole,
  };
}

function isOrgSubscriptionBlocked(org: OrganizationRecord): boolean {
  if (!org.is_active || org.subscription_status === 'suspended') return true;
  if (org.subscription_status === 'trial' && org.trial_ends_at) {
    return Date.now() > Date.parse(org.trial_ends_at);
  }
  return false;
}

async function insertOrgWithTrial(
  sb: SupabaseClient,
  payload: {
    owner_id: string;
    owner_email?: string;
    name: string;
    industry: string;
    currency: string;
    subscription_tier: 'starter' | 'pro' | 'enterprise';
  }
): Promise<OrganizationRecord> {
  const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const normalizedOwnerEmail = (payload.owner_email || '').trim().toLowerCase();
  const fullInsert = await sb
    .from('organizations')
    .insert({
      owner_id: payload.owner_id,
      owner_email: normalizedOwnerEmail,
      name: payload.name,
      industry: payload.industry,
      currency: payload.currency,
      subscription_tier: payload.subscription_tier,
      subscription_status: 'trial',
      trial_ends_at: trialEndsAt,
      monthly_revenue_target: payload.currency === 'DZD' ? 75000000 : 4000000,
      team_role: 'general_manager',
      is_active: true,
    })
    .select()
    .single();

  if (!fullInsert.error && fullInsert.data) {
    const db = readDb();
    db.org_meta[(fullInsert.data as OrganizationRecord).id] = {
      ...(db.org_meta[(fullInsert.data as OrganizationRecord).id] || {}),
      owner_email: normalizedOwnerEmail || db.org_meta[(fullInsert.data as OrganizationRecord).id]?.owner_email,
    };
    writeDb(db);
    return normalizeOrganization(fullInsert.data as OrganizationRecord, db.org_meta[(fullInsert.data as OrganizationRecord).id]);
  }

  if (!isMissingSchemaError(fullInsert.error)) {
    throw new Error(fullInsert.error?.message || 'Failed to provision organization.');
  }

  const baseInsert = await sb
    .from('organizations')
    .insert({
      owner_id: payload.owner_id,
      name: payload.name,
      industry: payload.industry,
      currency: payload.currency,
      subscription_tier: payload.subscription_tier,
      is_active: true,
    })
    .select()
    .single();

  if (baseInsert.error || !baseInsert.data) {
    throw new Error(baseInsert.error?.message || 'Failed to provision organization.');
  }

  const created = baseInsert.data as OrganizationRecord;
  const db = readDb();
  db.org_meta[created.id] = {
    subscription_status: 'trial',
    trial_ends_at: trialEndsAt,
    monthly_revenue_target: payload.currency === 'DZD' ? 75000000 : 4000000,
    team_role: 'general_manager',
    ...(normalizedOwnerEmail ? { owner_email: normalizedOwnerEmail } : {}),
  };
  writeDb(db);
  return normalizeOrganization(created, db.org_meta[created.id]);
}

async function verifyOrgAccessAndActive(orgId: string, user: NonNullable<AuthenticatedRequest['user']>): Promise<OrganizationRecord> {
  if (HAS_SUPABASE) {
    const sb = createSupabaseUserClient(user.rawToken);
    const { data, error } = await sb.from('organizations').select('*').eq('id', orgId).maybeSingle();
    if (error) {
      throw Object.assign(new Error(error.message), { status: 500 });
    }
    const rawOrg = data as OrganizationRecord | null;
    if (!rawOrg) {
      throw Object.assign(new Error('Organization not found or access denied by RLS.'), { status: 404 });
    }
    const db = readDb();
    const org = normalizeOrganization(rawOrg, db.org_meta[rawOrg.id]);
    if (isOrgSubscriptionBlocked(org)) {
      throw Object.assign(new Error('Organization trial expired or subscription suspended.'), { status: 403 });
    }
    return org;
  }

  const db = readDb();
  const rawOrg = db.organizations.find((o) => o.id === orgId && o.owner_id === user.id);
  if (!rawOrg) {
    throw Object.assign(new Error('Organization not found or access denied.'), { status: 404 });
  }
  const org = normalizeOrganization(rawOrg, db.org_meta[rawOrg.id]);
  if (isOrgSubscriptionBlocked(org)) {
    throw Object.assign(new Error('Organization trial expired or subscription suspended.'), { status: 403 });
  }
  return org;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'CEO-PULSE SOVEREIGN Enterprise',
      storage: HAS_SUPABASE ? 'supabase' : 'local',
      aiEngine: GROQ_API_KEY ? 'groq+gemini' : 'gemini',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/auth/config', (_req, res) => {
    res.json({
      supabaseConfigured: HAS_SUPABASE,
      supabaseUrl: HAS_SUPABASE ? SUPABASE_URL : null,
      supabaseAnonKey: HAS_SUPABASE ? SUPABASE_ANON_KEY : null,
      storageMode: HAS_SUPABASE ? 'supabase' : 'local',
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      if (HAS_SUPABASE) {
        const sb = createSupabaseAnonClient();
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error || !data.session || !data.user) {
          res.status(401).json({ error: error?.message || 'Invalid credentials.' });
          return;
        }
        const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
        const fullName = (meta.full_name as string | undefined) || email.split('@')[0];
        try {
          await ensureUserHasOrganizationSupabase(
            {
              id: data.user.id,
              email,
              full_name: fullName,
              is_super_admin: email === SUPER_ADMIN_EMAIL,
              rawToken: data.session.access_token,
            },
            {
              name: typeof meta.organization_name === 'string' ? meta.organization_name : undefined,
              industry: typeof meta.industry === 'string' ? meta.industry : undefined,
              currency: typeof meta.currency === 'string' ? meta.currency : undefined,
            }
          );
        } catch {
          // /api/workspace also ensures provisioning safely
        }
        res.json({
          token: data.session.access_token,
          refreshToken: data.session.refresh_token,
          user: {
            id: data.user.id,
            email,
            full_name: fullName,
            is_super_admin: email === SUPER_ADMIN_EMAIL,
          },
        });
        return;
      }

      const db = readDb();
      const user = db.users.find((u) => u.email.toLowerCase() === email);
      if (!user || !verifySecret(password, user.password_salt, user.password_hash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      res.json({
        token: signSessionToken(user),
        user: {
          id: user.id,
          email: user.email,
          full_name: user.full_name,
          is_super_admin: user.email.toLowerCase() === SUPER_ADMIN_EMAIL,
        },
      });
    } catch (error) {
      res.status(401).json({ error: error instanceof Error ? error.message : 'Login failed.' });
    }
  });

  app.post('/api/auth/signup', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const orgName = String(req.body?.org_name || '').trim();
      const industry = String(req.body?.industry || 'Technology & Holding').trim();
      const currency = String(req.body?.currency || 'SAR').trim().toUpperCase();

      if (!email || !email.includes('@') || password.length < 6 || !orgName) {
        res.status(400).json({ error: 'Valid email, password (6+ chars), and organization name are required.' });
        return;
      }
      if (!['SAR', 'USD', 'EUR', 'DZD'].includes(currency)) {
        res.status(400).json({ error: 'Currency must be SAR, USD, EUR, or DZD.' });
        return;
      }

      if (HAS_SUPABASE) {
        const sb = createSupabaseAnonClient();
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: email.split('@')[0],
              organization_name: orgName,
              industry,
              currency,
            },
            emailRedirectTo: APP_URL || undefined,
          },
        });
        if (error) {
          res.status(400).json({ error: error.message });
          return;
        }
        const accessToken = data.session?.access_token;
        const userId = data.user?.id;
        if (!accessToken || !userId) {
          res.json({
            requiresEmailVerification: true,
            message: 'Check your email inbox to confirm your Supabase account before signing in.',
          });
          return;
        }
        const sbUser = createSupabaseUserClient(accessToken);
        const createdOrg = await insertOrgWithTrial(sbUser, {
          owner_id: userId,
          owner_email: email,
          name: orgName,
          industry,
          currency: currency as 'SAR' | 'USD' | 'EUR' | 'DZD',
          subscription_tier: 'pro',
        });
        await sbUser.from('financial_snapshots').insert({
          org_id: createdOrg.id,
          liquidity: 2500000,
          monthly_revenue: 650000,
          net_profit: 185000,
          burn_rate: 310000,
          recorded_date: new Date().toISOString().slice(0, 10),
        });
        res.json({
          token: accessToken,
          refreshToken: data.session?.refresh_token,
          user: {
            id: userId,
            email,
            full_name: email.split('@')[0],
            is_super_admin: email === SUPER_ADMIN_EMAIL,
          },
        });
        return;
      }

      const db = readDb();
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      const now = new Date().toISOString();
      const userId = crypto.randomUUID();
      const salt = crypto.randomBytes(16).toString('hex');
      const newUser: UserRecord = {
        id: userId,
        email,
        full_name: email.split('@')[0],
        password_salt: salt,
        password_hash: hashSecret(password, salt),
        privacy_pin_hash: null,
        privacy_pin_salt: null,
        created_at: now,
      };
      db.users.push(newUser);

      const orgId = crypto.randomUUID();
      const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      db.organizations.push({
        id: orgId,
        owner_id: userId,
        owner_email: email,
        name: orgName,
        industry,
        currency: currency as 'SAR' | 'USD' | 'EUR' | 'DZD',
        subscription_tier: 'pro',
        subscription_status: 'trial',
        trial_ends_at: trialEndsAt,
        monthly_revenue_target: currency === 'DZD' ? 75000000 : 4000000,
        team_role: 'general_manager',
        is_active: true,
        created_at: now,
      });
      db.financial_snapshots.push({
        id: crypto.randomUUID(),
        org_id: orgId,
        liquidity: 2500000,
        monthly_revenue: 650000,
        net_profit: 185000,
        burn_rate: 310000,
        recorded_date: now.slice(0, 10),
        created_at: now,
      });
      writeDb(db);

      res.json({
        token: signSessionToken(newUser),
        user: {
          id: newUser.id,
          email: newUser.email,
          full_name: newUser.full_name,
          is_super_admin: newUser.email.toLowerCase() === SUPER_ADMIN_EMAIL,
        },
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Signup failed.' });
    }
  });

  app.post('/api/auth/magic-link', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'Valid email is required.' });
        return;
      }

      if (HAS_SUPABASE) {
        const sb = createSupabaseAnonClient();
        const { error } = await sb.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: true,
            emailRedirectTo: APP_URL || undefined,
          },
        });
        if (error) {
          res.status(400).json({ error: error.message });
          return;
        }
        res.json({
          sent: true,
          mode: 'supabase',
          message: 'Magic Link dispatched via Supabase Auth. Check your email inbox.',
        });
        return;
      }

      const db = readDb();
      let user = db.users.find((u) => u.email.toLowerCase() === email);
      if (!user) {
        const now = new Date().toISOString();
        const salt = crypto.randomBytes(16).toString('hex');
        const userId = crypto.randomUUID();
        user = {
          id: userId,
          email,
          full_name: email.split('@')[0],
          password_salt: salt,
          password_hash: hashSecret(crypto.randomBytes(16).toString('hex'), salt),
          privacy_pin_hash: null,
          privacy_pin_salt: null,
          created_at: now,
        };
        db.users.push(user);
        const orgId = crypto.randomUUID();
        const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        db.organizations.push({
          id: orgId,
          owner_id: userId,
          name: `${email.split('@')[0]} Ventures`,
          industry: 'Executive Holdings',
          currency: 'SAR',
          subscription_tier: 'starter',
          subscription_status: 'trial',
          trial_ends_at: trialEndsAt,
          monthly_revenue_target: 2000000,
          team_role: 'general_manager',
          is_active: true,
          created_at: now,
        });
        db.financial_snapshots.push({
          id: crypto.randomUUID(),
          org_id: orgId,
          liquidity: 1800000,
          monthly_revenue: 420000,
          net_profit: 110000,
          burn_rate: 230000,
          recorded_date: now.slice(0, 10),
          created_at: now,
        });
      }

      const magicToken = crypto.randomBytes(16).toString('hex');
      db.magic_tokens = db.magic_tokens.filter((m) => m.expires_at > Date.now());
      db.magic_tokens.push({
        token: magicToken,
        email,
        expires_at: Date.now() + 1000 * 60 * 10,
      });
      writeDb(db);

      res.json({
        sent: true,
        mode: 'local',
        previewMagicToken: magicToken,
        message: 'One-time Magic Link generated for instant preview login.',
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Magic link failed.' });
    }
  });

  app.post('/api/auth/magic-verify', (req, res) => {
    const magicToken = String(req.body?.magicToken || '').trim();
    const db = readDb();
    const record = db.magic_tokens.find((m) => m.token === magicToken && m.expires_at > Date.now());
    if (!record) {
      res.status(401).json({ error: 'Invalid or expired Magic Link token.' });
      return;
    }
    db.magic_tokens = db.magic_tokens.filter((m) => m.token !== magicToken);
    const user = db.users.find((u) => u.email.toLowerCase() === record.email.toLowerCase());
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    writeDb(db);
    res.json({
      token: signSessionToken(user),
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        is_super_admin: user.email.toLowerCase() === SUPER_ADMIN_EMAIL,
      },
    });
  });

  app.post('/api/auth/demo', (req, res) => {
    if (HAS_SUPABASE) {
      res.status(400).json({ error: 'Sign in using your Supabase credentials when Supabase is active.' });
      return;
    }
    const role = req.body?.role === 'owner' ? 'owner' : 'client';
    const db = readDb();
    const targetEmail = role === 'owner' ? SUPER_ADMIN_EMAIL : 'ceo@horizon-logistics.io';
    const user = db.users.find((u) => u.email.toLowerCase() === targetEmail) || db.users[0];
    if (!user) {
      res.status(404).json({ error: 'Demo tenant not found.' });
      return;
    }
    res.json({
      token: signSessionToken(user),
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        is_super_admin: user.email.toLowerCase() === SUPER_ADMIN_EMAIL,
      },
    });
  });

  app.get('/api/privacy/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = db.users.find((u) => u.id === req.user?.id || u.email.toLowerCase() === req.user?.email);
    res.json({
      pinConfigured: Boolean(user?.privacy_pin_hash && user?.privacy_pin_salt),
    });
  });

  app.post('/api/privacy/setup', requireAuth, (req: AuthenticatedRequest, res) => {
    const pin = String(req.body?.pin || '').trim();
    if (!/^\d{4}$/.test(pin)) {
      res.status(400).json({ error: 'Privacy Shield PIN must be exactly 4 digits.' });
      return;
    }
    const db = readDb();
    let user = db.users.find((u) => u.id === req.user?.id || u.email.toLowerCase() === req.user?.email);
    const salt = crypto.randomBytes(16).toString('hex');
    const pinHash = hashSecret(pin, salt);
    if (!user && req.user) {
      user = {
        id: req.user.id,
        email: req.user.email,
        full_name: req.user.full_name,
        password_salt: salt,
        password_hash: '',
        privacy_pin_salt: salt,
        privacy_pin_hash: pinHash,
        created_at: new Date().toISOString(),
      };
      db.users.push(user);
    } else if (user) {
      user.privacy_pin_salt = salt;
      user.privacy_pin_hash = pinHash;
    }
    writeDb(db);
    res.json({ pinConfigured: true });
  });

  app.post('/api/privacy/verify', requireAuth, (req: AuthenticatedRequest, res) => {
    const pin = String(req.body?.pin || '').trim();
    if (!/^\d{4}$/.test(pin)) {
      res.status(400).json({ error: 'Enter a valid 4-digit PIN.' });
      return;
    }
    const db = readDb();
    const user = db.users.find((u) => u.id === req.user?.id || u.email.toLowerCase() === req.user?.email);
    if (!user?.privacy_pin_hash || !user?.privacy_pin_salt) {
      res.status(400).json({ error: 'Privacy PIN not configured yet.' });
      return;
    }
    if (!verifySecret(pin, user.privacy_pin_salt, user.privacy_pin_hash)) {
      res.status(401).json({ error: 'Incorrect 4-digit PIN.' });
      return;
    }
    res.json({ verified: true });
  });

  const provisioningLocks = new Map<string, Promise<OrganizationRecord | null>>();

  async function ensureUserHasOrganizationSupabase(
    user: NonNullable<AuthenticatedRequest['user']>,
    preferred?: { name?: string; industry?: string; currency?: string }
  ): Promise<OrganizationRecord | null> {
    const existing = provisioningLocks.get(user.id);
    if (existing) return existing;

    const task = (async () => {
      const sb = createSupabaseUserClient(user.rawToken);
      const { data: recheck } = await sb
        .from('organizations')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: true })
        .limit(1);
      if (recheck && recheck.length > 0) {
        const first = recheck[0] as OrganizationRecord;
        if (user.email && !first.owner_email) {
          try {
            await sb.from('organizations').update({ owner_email: user.email }).eq('id', first.id);
            first.owner_email = user.email;
          } catch {
            // Ignore if owner_email column is not yet migrated
          }
        }
        return first;
      }

      const rawLabel = (user.full_name || user.email.split('@')[0] || 'Executive').trim();
      const orgName = (preferred?.name || '').trim() || `${rawLabel.slice(0, 65)} Holdings`;
      const industry = (preferred?.industry || '').trim() || 'Holding & Investments';
      const rawCurrency = (preferred?.currency || 'SAR').trim().toUpperCase();
      const currency = ['SAR', 'USD', 'EUR', 'DZD'].includes(rawCurrency) ? rawCurrency : 'SAR';

      const createdOrg = await insertOrgWithTrial(sb, {
        owner_id: user.id,
        owner_email: user.email,
        name: orgName,
        industry,
        currency,
        subscription_tier: 'pro',
      });

      await sb.from('financial_snapshots').insert({
        org_id: createdOrg.id,
        liquidity: 2500000,
        monthly_revenue: 650000,
        net_profit: 185000,
        burn_rate: 310000,
        recorded_date: new Date().toISOString().slice(0, 10),
      });

      return createdOrg;
    })().finally(() => {
      provisioningLocks.delete(user.id);
    });

    provisioningLocks.set(user.id, task);
    return task;
  }

  async function syncLatestSnapshotDelta(
    orgId: string,
    user: NonNullable<AuthenticatedRequest['user']>,
    delta: { liquidityDelta?: number; profitDelta?: number; burnDelta?: number; minBurnRate?: number }
  ): Promise<SnapshotRecord | null> {
    if (HAS_SUPABASE) {
      const sb = createSupabaseUserClient(user.rawToken);
      const { data: snaps } = await sb
        .from('financial_snapshots')
        .select('*')
        .eq('org_id', orgId)
        .order('recorded_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1);
      const latest = (snaps && snaps[0]) as SnapshotRecord | undefined;
      if (latest) {
        const nextLiquidity = Math.max(0, latest.liquidity + (delta.liquidityDelta || 0));
        const nextProfit = latest.net_profit + (delta.profitDelta || 0);
        const nextBurn = Math.max(delta.minBurnRate || 0, Math.max(0, latest.burn_rate + (delta.burnDelta || 0)));
        const { data: updated } = await sb
          .from('financial_snapshots')
          .update({
            liquidity: nextLiquidity,
            net_profit: nextProfit,
            burn_rate: nextBurn,
          })
          .eq('id', latest.id)
          .select()
          .single();
        return (updated as SnapshotRecord) || null;
      }
      const { data: created } = await sb
        .from('financial_snapshots')
        .insert({
          org_id: orgId,
          liquidity: Math.max(0, delta.liquidityDelta || 0),
          monthly_revenue: 0,
          net_profit: delta.profitDelta || 0,
          burn_rate: Math.max(delta.minBurnRate || 0, Math.max(0, delta.burnDelta || 0)),
          recorded_date: new Date().toISOString().slice(0, 10),
        })
        .select()
        .single();
      return (created as SnapshotRecord) || null;
    }

    const db = readDb();
    const orgSnaps = db.financial_snapshots
      .filter((s) => s.org_id === orgId)
      .sort((a, b) => b.recorded_date.localeCompare(a.recorded_date));
    const latest = orgSnaps[0];
    if (latest) {
      latest.liquidity = Math.max(0, latest.liquidity + (delta.liquidityDelta || 0));
      latest.net_profit = latest.net_profit + (delta.profitDelta || 0);
      latest.burn_rate = Math.max(delta.minBurnRate || 0, Math.max(0, latest.burn_rate + (delta.burnDelta || 0)));
      writeDb(db);
      return latest;
    }
    const snap: SnapshotRecord = {
      id: crypto.randomUUID(),
      org_id: orgId,
      liquidity: Math.max(0, delta.liquidityDelta || 0),
      monthly_revenue: 0,
      net_profit: delta.profitDelta || 0,
      burn_rate: Math.max(delta.minBurnRate || 0, Math.max(0, delta.burnDelta || 0)),
      recorded_date: new Date().toISOString().slice(0, 10),
      created_at: new Date().toISOString(),
    };
    db.financial_snapshots.push(snap);
    writeDb(db);
    return snap;
  }

  app.get('/api/workspace', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const orgsRes = await sb
          .from('organizations')
          .select('*')
          .eq('owner_id', user.id)
          .order('created_at', { ascending: true });
        if (orgsRes.error) throw new Error(orgsRes.error.message);

        const localVault = readDb();
        let rawOrganizations = (orgsRes.data || []) as OrganizationRecord[];
        if (rawOrganizations.length === 0) {
          const provisioned = await ensureUserHasOrganizationSupabase(user);
          if (provisioned) {
            rawOrganizations = [provisioned];
          }
        } else if (user.email) {
          for (const org of rawOrganizations) {
            if (!org.owner_email) {
              try {
                await sb.from('organizations').update({ owner_email: user.email }).eq('id', org.id);
                org.owner_email = user.email;
              } catch {
                // Ignore if owner_email column is not yet migrated
              }
            }
          }
        }

        let metaChanged = false;
        for (const o of rawOrganizations) {
          if (o.owner_id === user.id && localVault.org_meta[o.id]?.owner_email !== user.email) {
            localVault.org_meta[o.id] = {
              ...(localVault.org_meta[o.id] || {}),
              owner_email: user.email,
            };
            metaChanged = true;
          }
        }
        if (metaChanged) writeDb(localVault);

        const organizations = rawOrganizations.map((o) => normalizeOrganization(o, localVault.org_meta[o.id]));

        const [snapsRes, consRes, candsRes, deptsRes, empsRes, cfRes, invRes, audRes, aprRes, agRes] = await Promise.all([
          sb.from('financial_snapshots').select('*').order('recorded_date', { ascending: true }),
          sb.from('ai_consultations').select('*').order('created_at', { ascending: false }).limit(40),
          sb.from('hr_candidates').select('*').order('created_at', { ascending: false }).limit(60),
          sb.from('departments').select('*').order('created_at', { ascending: true }),
          sb.from('employees').select('*').order('created_at', { ascending: true }),
          sb.from('cash_flow_entries').select('*').order('entry_date', { ascending: false }).limit(120),
          sb.from('invoices').select('*').order('due_date', { ascending: true }),
          sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(120),
          sb.from('approval_requests').select('*').order('created_at', { ascending: false }).limit(80),
          sb.from('ceo_agenda_items').select('*').order('created_at', { ascending: false }).limit(80),
        ]);
        if (snapsRes.error) throw new Error(snapsRes.error.message);

        const snapshotsByOrg: Record<string, SnapshotRecord[]> = {};
        for (const s of (snapsRes.data || []) as SnapshotRecord[]) {
          if (!snapshotsByOrg[s.org_id]) snapshotsByOrg[s.org_id] = [];
          snapshotsByOrg[s.org_id].push(s);
        }

        const ownedIds = new Set(organizations.map((o) => o.id));
        const departments = !deptsRes.error
          ? ((deptsRes.data || []) as DepartmentRecord[])
          : localVault.departments.filter((d) => ownedIds.has(d.org_id));
        const employees = !empsRes.error
          ? ((empsRes.data || []) as EmployeeRecord[])
          : localVault.employees.filter((e) => ownedIds.has(e.org_id));
        const cashFlowEntries = !cfRes.error
          ? ((cfRes.data || []) as CashFlowEntryRecord[])
          : localVault.cash_flow_entries
              .filter((c) => ownedIds.has(c.org_id))
              .sort((a, b) => b.entry_date.localeCompare(a.entry_date));
        const invoices = !invRes.error
          ? ((invRes.data || []) as InvoiceRecord[])
          : localVault.invoices
              .filter((i) => ownedIds.has(i.org_id))
              .sort((a, b) => a.due_date.localeCompare(b.due_date));
        const auditLogs = !audRes.error
          ? ((audRes.data || []) as AuditLogRecord[])
          : localVault.audit_logs
              .filter((a) => ownedIds.has(a.org_id))
              .sort((a, b) => b.created_at.localeCompare(a.created_at));
        const approvals = !aprRes.error
          ? ((aprRes.data || []) as ApprovalRequestRecord[])
          : localVault.approval_requests
              .filter((a) => ownedIds.has(a.org_id))
              .sort((a, b) => b.created_at.localeCompare(a.created_at));
        const agendaItems = !agRes.error
          ? ((agRes.data || []) as CeoAgendaRecord[])
          : localVault.agenda_items
              .filter((a) => ownedIds.has(a.org_id))
              .sort((a, b) => b.created_at.localeCompare(a.created_at));

        res.json({
          user: {
            id: user.id,
            email: user.email,
            full_name: user.full_name,
            is_super_admin: user.is_super_admin,
          },
          organizations,
          snapshots: snapshotsByOrg,
          consultations: consRes.data || [],
          candidates: candsRes.data || [],
          departments,
          employees,
          cashFlowEntries,
          invoices,
          auditLogs,
          approvals,
          agendaItems,
          storageMode: 'supabase',
        });
        return;
      }

      const db = readDb();
      let orgs = db.organizations.filter((o) => o.owner_id === user.id);
      if (orgs.length === 0) {
        const now = new Date().toISOString();
        const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const rawLabel = (user.full_name || user.email.split('@')[0] || 'Executive').trim();
        const newOrg: OrganizationRecord = {
          id: crypto.randomUUID(),
          owner_id: user.id,
          name: `${rawLabel.slice(0, 65)} Holdings`,
          industry: 'Holding & Investments',
          currency: 'SAR',
          subscription_tier: 'pro',
          subscription_status: 'trial',
          trial_ends_at: trialEndsAt,
          monthly_revenue_target: 4000000,
          team_role: 'general_manager',
          is_active: true,
          created_at: now,
        };
        db.organizations.push(newOrg);
        db.financial_snapshots.push({
          id: crypto.randomUUID(),
          org_id: newOrg.id,
          liquidity: 2500000,
          monthly_revenue: 650000,
          net_profit: 185000,
          burn_rate: 310000,
          recorded_date: now.slice(0, 10),
          created_at: now,
        });
        writeDb(db);
        orgs = [newOrg];
      }
      const normalizedOrgs = orgs.map((o) => normalizeOrganization(o, db.org_meta[o.id]));
      const orgIds = new Set(normalizedOrgs.map((o) => o.id));
      const snapshotsByOrg: Record<string, SnapshotRecord[]> = {};
      for (const s of db.financial_snapshots) {
        if (orgIds.has(s.org_id)) {
          if (!snapshotsByOrg[s.org_id]) snapshotsByOrg[s.org_id] = [];
          snapshotsByOrg[s.org_id].push(s);
        }
      }
      for (const id of Object.keys(snapshotsByOrg)) {
        snapshotsByOrg[id].sort((a, b) => a.recorded_date.localeCompare(b.recorded_date));
      }

      res.json({
        user: {
          id: user.id,
          email: user.email,
          full_name: user.full_name,
          is_super_admin: user.is_super_admin,
        },
        organizations: normalizedOrgs,
        snapshots: snapshotsByOrg,
        consultations: db.ai_consultations
          .filter((c) => orgIds.has(c.org_id))
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        candidates: db.hr_candidates
          .filter((c) => orgIds.has(c.org_id))
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        departments: db.departments.filter((d) => orgIds.has(d.org_id)),
        employees: db.employees.filter((e) => orgIds.has(e.org_id)),
        cashFlowEntries: db.cash_flow_entries
          .filter((c) => orgIds.has(c.org_id))
          .sort((a, b) => b.entry_date.localeCompare(a.entry_date)),
        invoices: db.invoices
          .filter((i) => orgIds.has(i.org_id))
          .sort((a, b) => a.due_date.localeCompare(b.due_date)),
        auditLogs: db.audit_logs
          .filter((a) => orgIds.has(a.org_id))
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        approvals: db.approval_requests
          .filter((a) => orgIds.has(a.org_id))
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        agendaItems: db.agenda_items
          .filter((a) => orgIds.has(a.org_id))
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        storageMode: 'local',
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load workspace.' });
    }
  });

  app.post('/api/organizations', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const name = String(req.body?.name || '').trim();
      const industry = String(req.body?.industry || 'Enterprise Holdings').trim();
      const currency = String(req.body?.currency || 'SAR').trim().toUpperCase();
      if (!name || name.length > 80) {
        res.status(400).json({ error: 'Provide a valid organization name.' });
        return;
      }
      if (!['SAR', 'USD', 'EUR', 'DZD'].includes(currency)) {
        res.status(400).json({ error: 'Currency must be SAR, USD, EUR, or DZD.' });
        return;
      }
      const liquidity = Number(req.body?.liquidity) || 2500000;
      const monthlyRevenue = Number(req.body?.monthly_revenue) || 650000;
      const netProfit = Number(req.body?.net_profit) || 180000;
      const burnRate = Number(req.body?.burn_rate) || 320000;
      const today = new Date().toISOString().slice(0, 10);

      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const created = await insertOrgWithTrial(sb, {
          owner_id: user.id,
          owner_email: user.email,
          name,
          industry,
          currency: currency as 'SAR' | 'USD' | 'EUR' | 'DZD',
          subscription_tier: 'pro',
        });
        const { error: snapErr } = await sb.from('financial_snapshots').insert({
          org_id: created.id,
          liquidity,
          monthly_revenue: monthlyRevenue,
          net_profit: netProfit,
          burn_rate: burnRate,
          recorded_date: today,
        });
        if (snapErr) throw new Error(snapErr.message);
        res.json({ organization: created });
        return;
      }

      const db = readDb();
      const now = new Date().toISOString();
      const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const org: OrganizationRecord = {
        id: crypto.randomUUID(),
        owner_id: user.id,
        name,
        industry,
        currency: currency as 'SAR' | 'USD' | 'EUR' | 'DZD',
        subscription_tier: 'pro',
        subscription_status: 'trial',
        trial_ends_at: trialEndsAt,
        monthly_revenue_target: currency === 'DZD' ? 75000000 : 4000000,
        team_role: 'general_manager',
        is_active: true,
        created_at: now,
      };
      db.organizations.push(org);
      db.financial_snapshots.push({
        id: crypto.randomUUID(),
        org_id: org.id,
        liquidity,
        monthly_revenue: monthlyRevenue,
        net_profit: netProfit,
        burn_rate: burnRate,
        recorded_date: today,
        created_at: now,
      });
      writeDb(db);
      res.json({ organization: org });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to create organization.' });
    }
  });

  app.patch('/api/org/settings', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      if (!orgId) {
        res.status(400).json({ error: 'org_id is required.' });
        return;
      }
      await verifyOrgAccessAndActive(orgId, user);

      const updates: Partial<OrganizationRecord> = {};
      if (Number.isFinite(Number(req.body?.monthly_revenue_target)) && Number(req.body?.monthly_revenue_target) > 0) {
        updates.monthly_revenue_target = Number(req.body.monthly_revenue_target);
      }
      if (['general_manager', 'accountant', 'hr'].includes(String(req.body?.team_role))) {
        updates.team_role = req.body.team_role as TeamRole;
      }
      if (['SAR', 'USD', 'EUR', 'DZD'].includes(String(req.body?.currency))) {
        updates.currency = req.body.currency as OrganizationRecord['currency'];
      }

      const db = readDb();
      db.org_meta[orgId] = { ...(db.org_meta[orgId] || {}), ...updates };

      const detailParts = Object.entries(updates).map(([k, v]) => `${k}=${String(v)}`);
      await recordAuditLog(orgId, user, 'SETTINGS_UPDATED', detailParts.join(', ') || 'Settings updated');

      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('organizations').update(updates).eq('id', orgId).select().single();
        if (!error && data) {
          writeDb(db);
          res.json({ organization: normalizeOrganization(data as OrganizationRecord, db.org_meta[orgId]) });
          return;
        }
        if (error && !isMissingSchemaError(error)) {
          throw new Error(error.message);
        }
        writeDb(db);
        const { data: baseOrg } = await sb.from('organizations').select('*').eq('id', orgId).single();
        res.json({ organization: normalizeOrganization(baseOrg as OrganizationRecord, db.org_meta[orgId]) });
        return;
      }

      const localOrg = db.organizations.find((o) => o.id === orgId && o.owner_id === user.id);
      if (localOrg) Object.assign(localOrg, updates);
      writeDb(db);
      res.json({ organization: localOrg ? normalizeOrganization(localOrg, db.org_meta[orgId]) : null });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Failed to update organization settings.' });
    }
  });

  app.post('/api/snapshots', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      const liquidity = Number(req.body?.liquidity);
      const monthlyRevenue = Number(req.body?.monthly_revenue);
      const netProfit = Number(req.body?.net_profit);
      const burnRate = Number(req.body?.burn_rate);
      const recordedDate = String(req.body?.recorded_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const currency = req.body?.currency ? String(req.body.currency).trim().toUpperCase() : undefined;
      const replaceSnapshotId = req.body?.replace_snapshot_id
        ? String(req.body.replace_snapshot_id).trim()
        : '';

      if (!orgId) {
        res.status(400).json({ error: 'org_id is required.' });
        return;
      }
      if (![liquidity, monthlyRevenue, netProfit, burnRate].every((n) => Number.isFinite(n) && n >= -1e12 && n <= 1e13)) {
        res.status(400).json({ error: 'All financial metrics must be valid numbers.' });
        return;
      }

      await verifyOrgAccessAndActive(orgId, user);
      const isZeroReset = liquidity === 0 && monthlyRevenue === 0 && netProfit === 0 && burnRate === 0;
      const auditAction = isZeroReset ? 'DEMO_DATA_RESET' : 'SNAPSHOT_RECORDED';

      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        if (currency && ['SAR', 'USD', 'EUR', 'DZD'].includes(currency)) {
          await sb.from('organizations').update({ currency }).eq('id', orgId);
        }
        if (replaceSnapshotId) {
          const { data: replaced, error: repErr } = await sb
            .from('financial_snapshots')
            .update({
              liquidity,
              monthly_revenue: monthlyRevenue,
              net_profit: netProfit,
              burn_rate: burnRate,
              recorded_date: recordedDate,
            })
            .eq('id', replaceSnapshotId)
            .eq('org_id', orgId)
            .select()
            .maybeSingle();
          if (!repErr && replaced) {
            await recordAuditLog(
              orgId,
              user,
              auditAction,
              `Date ${recordedDate} · Liquidity ${liquidity.toLocaleString()} · Rev ${monthlyRevenue.toLocaleString()} · Burn ${burnRate.toLocaleString()}`
            );
            res.json({ snapshot: replaced });
            return;
          }
        }
        const { data: created, error: snapErr } = await sb
          .from('financial_snapshots')
          .insert({
            org_id: orgId,
            liquidity,
            monthly_revenue: monthlyRevenue,
            net_profit: netProfit,
            burn_rate: burnRate,
            recorded_date: recordedDate,
          })
          .select()
          .single();
        if (snapErr) throw new Error(snapErr.message);
        await recordAuditLog(
          orgId,
          user,
          auditAction,
          `Date ${recordedDate} · Liquidity ${liquidity.toLocaleString()} · Rev ${monthlyRevenue.toLocaleString()} · Burn ${burnRate.toLocaleString()}`
        );
        res.json({ snapshot: created });
        return;
      }

      const db = readDb();
      const org = db.organizations.find((o) => o.id === orgId && o.owner_id === user.id)!;
      if (currency && ['SAR', 'USD', 'EUR', 'DZD'].includes(currency)) {
        org.currency = currency as 'SAR' | 'USD' | 'EUR' | 'DZD';
      }
      const existing =
        (replaceSnapshotId
          ? db.financial_snapshots.find((s) => s.id === replaceSnapshotId && s.org_id === orgId)
          : undefined) ||
        db.financial_snapshots.find((s) => s.org_id === orgId && s.recorded_date === recordedDate);
      if (existing) {
        existing.liquidity = liquidity;
        existing.monthly_revenue = monthlyRevenue;
        existing.net_profit = netProfit;
        existing.burn_rate = burnRate;
        existing.recorded_date = recordedDate;
        writeDb(db);
        await recordAuditLog(
          orgId,
          user,
          auditAction,
          `Updated ${recordedDate} · Liquidity ${liquidity.toLocaleString()} · Rev ${monthlyRevenue.toLocaleString()}`
        );
        res.json({ snapshot: existing });
        return;
      }
      const snap: SnapshotRecord = {
        id: crypto.randomUUID(),
        org_id: orgId,
        liquidity,
        monthly_revenue: monthlyRevenue,
        net_profit: netProfit,
        burn_rate: burnRate,
        recorded_date: recordedDate,
        created_at: new Date().toISOString(),
      };
      db.financial_snapshots.push(snap);
      writeDb(db);
      await recordAuditLog(
        orgId,
        user,
        'SNAPSHOT_RECORDED',
        `Date ${recordedDate} · Liquidity ${liquidity.toLocaleString()} · Rev ${monthlyRevenue.toLocaleString()} · Burn ${burnRate.toLocaleString()}`
      );
      res.json({ snapshot: snap });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Failed to save financial snapshot.' });
    }
  });

  const handleImportFinancials = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      const fileName = String(req.body?.file_name || 'financial-report.xlsx').slice(0, 120);
      const headers = Array.isArray(req.body?.headers) ? req.body.headers.slice(0, 40) : [];
      const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 60) : [];
      const language = normalizeAiLanguage(req.body?.language);

      if (!orgId || rows.length === 0) {
        res.status(400).json({ error: 'org_id and parsed spreadsheet rows are required.' });
        return;
      }

      const org = await verifyOrgAccessAndActive(orgId, user);

      const systemPrompt =
        language === 'ar'
          ? `أنت محرك تحليل مالي ذكي لشركة ${org.name} (العملة: ${org.currency}).
مهمتك تحليل صفوف ملف Excel/CSV المرفوع واستنتاج آخر لقطة مالية بدقة:
- liquidity: السيولة النقدية المتاحة (رقم)
- monthly_revenue: إجمالي الإيرادات الشهرية (رقم)
- net_profit: صافي الربح (رقم)
- burn_rate: معدل الحرق أو المصروفات التشغيلية الشهرية (رقم موجب)
- recorded_date: تاريخ التقرير بصيغة YYYY-MM-DD (أو تاريخ اليوم)
- mapping_summary: سطر واحد باللغة العربية يشرح الأعمدة التي تم ربطها وحسابها.`
          : language === 'fr'
            ? `Vous êtes un moteur d'analyse financière automatisé pour ${org.name} (Devise : ${org.currency}).
Analysez les colonnes et lignes Excel/CSV importées et calculez un bilan JSON strict :
- liquidity: solde de trésorerie / liquidités disponibles (nombre)
- monthly_revenue: chiffre d'affaires mensuel (nombre)
- net_profit: bénéfice net (nombre)
- burn_rate: dépenses opérationnelles mensuelles / burn rate (nombre positif)
- recorded_date: date du rapport au format YYYY-MM-DD
- mapping_summary: une phrase concise en français expliquant quelles colonnes ont été mappées.`
            : `You are an automated FinTech spreadsheet mapper for ${org.name} (Currency: ${org.currency}).
Analyze the uploaded Excel/CSV columns and rows and compute the executive treasury snapshot as strict JSON:
- liquidity: available cash / liquid balance (number)
- monthly_revenue: monthly revenue / total sales (number)
- net_profit: net profit / net income (number, can be revenue minus expenses if explicit column absent)
- burn_rate: monthly operating burn / total expenses (non-negative number)
- recorded_date: report date in YYYY-MM-DD format
- mapping_summary: one concise English sentence describing which spreadsheet columns were mapped.`;

      const userPrompt = `File: ${fileName}\nHeaders: ${JSON.stringify(headers)}\nSample & Aggregate Rows (${rows.length}):\n${JSON.stringify(rows)}`;

      let mapped: {
        liquidity: number;
        monthly_revenue: number;
        net_profit: number;
        burn_rate: number;
        recorded_date: string;
        mapping_summary: string;
      } | null = null;

      if (GROQ_API_KEY) {
        try {
          const groqRes = await runGroqCompletion(systemPrompt, userPrompt, true);
          mapped = JSON.parse(groqRes.text);
        } catch {
          // Fall through to Gemini
        }
      }

      if (!mapped) {
        const ai = getGeminiClient();
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: userPrompt,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                liquidity: { type: Type.NUMBER },
                monthly_revenue: { type: Type.NUMBER },
                net_profit: { type: Type.NUMBER },
                burn_rate: { type: Type.NUMBER },
                recorded_date: { type: Type.STRING },
                mapping_summary: { type: Type.STRING },
              },
              required: ['liquidity', 'monthly_revenue', 'net_profit', 'burn_rate', 'recorded_date', 'mapping_summary'],
            },
          },
        });
        mapped = JSON.parse((response.text || '{}').trim());
      }

      if (!mapped || !Number.isFinite(Number(mapped.liquidity))) {
        res.status(502).json({ error: 'Unable to map spreadsheet columns into financial metrics.' });
        return;
      }

      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(mapped.recorded_date)
        ? mapped.recorded_date
        : new Date().toISOString().slice(0, 10);

      const snapshotPayload = {
        org_id: orgId,
        liquidity: Math.max(0, Number(mapped.liquidity) || 0),
        monthly_revenue: Math.max(0, Number(mapped.monthly_revenue) || 0),
        net_profit: Number(mapped.net_profit) || 0,
        burn_rate: Math.max(0, Number(mapped.burn_rate) || 0),
        recorded_date: validDate,
      };

      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data: created, error: snapErr } = await sb
          .from('financial_snapshots')
          .insert(snapshotPayload)
          .select()
          .single();
        if (snapErr) throw new Error(snapErr.message);
        await recordAuditLog(orgId, user, 'EXCEL_IMPORTED', `${fileName} -> ${mapped.mapping_summary}`);
        res.json({ snapshot: created, mapping_summary: mapped.mapping_summary });
        return;
      }

      const db = readDb();
      const snap: SnapshotRecord = {
        id: crypto.randomUUID(),
        ...snapshotPayload,
        created_at: new Date().toISOString(),
      };
      db.financial_snapshots.push(snap);
      writeDb(db);
      await recordAuditLog(orgId, user, 'EXCEL_IMPORTED', `${fileName} -> ${mapped.mapping_summary}`);
      res.json({ snapshot: snap, mapping_summary: mapped.mapping_summary });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: sanitizeAiError(error, 'Excel AI mapping failed.') });
    }
  };

  const handleAiAdvisor = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      const prompt = String(req.body?.prompt || '').trim();
      const language = normalizeAiLanguage(req.body?.language);

      if (!orgId || !prompt || prompt.length > 2000) {
        res.status(400).json({ error: 'Valid org_id and strategic question are required.' });
        return;
      }

      const org = await verifyOrgAccessAndActive(orgId, user);
      let snapshots: SnapshotRecord[] = [];

      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error: snapErr } = await sb
          .from('financial_snapshots')
          .select('*')
          .eq('org_id', orgId)
          .order('recorded_date', { ascending: false })
          .limit(6);
        if (snapErr) throw new Error(snapErr.message);
        snapshots = ((data || []) as SnapshotRecord[]).reverse();
      } else {
        const db = readDb();
        snapshots = db.financial_snapshots
          .filter((s) => s.org_id === orgId)
          .sort((a, b) => a.recorded_date.localeCompare(b.recorded_date))
          .slice(-6);
      }

      const latest = snapshots[snapshots.length - 1] || {
        liquidity: 0,
        monthly_revenue: 0,
        net_profit: 0,
        burn_rate: 0,
        recorded_date: new Date().toISOString().slice(0, 10),
      };
      const prev = snapshots.length >= 2 ? snapshots[snapshots.length - 2] : null;
      const revDeltaPct =
        prev && prev.monthly_revenue > 0
          ? (((latest.monthly_revenue - prev.monthly_revenue) / prev.monthly_revenue) * 100).toFixed(1)
          : '0.0';

      const runwayMonths = latest.burn_rate > 0 ? (latest.liquidity / latest.burn_rate).toFixed(1) : 'Unlimited';
      const trendLines = snapshots
        .map((s) => `${s.recorded_date}: Rev=${s.monthly_revenue.toLocaleString()}, Burn=${s.burn_rate.toLocaleString()}, Cash=${s.liquidity.toLocaleString()}`)
        .join(' | ');

      const systemPrompt =
        language === 'ar'
          ? `أنت المستشار التنفيذي الاستراتيجي لمنصة CEO-PULSE SOVEREIGN.
المؤسسة: ${org.name} (${org.industry}) · العملة: ${org.currency}
أحدث لقطة (${latest.recorded_date}): السيولة=${latest.liquidity.toLocaleString()}, الإيراد=${latest.monthly_revenue.toLocaleString()} (تغير شهري ${revDeltaPct}%), صافي الربح=${latest.net_profit.toLocaleString()}, الحرق=${latest.burn_rate.toLocaleString()}, المدرج المالي=${runwayMonths} شهر.
السجل التاريخي: ${trendLines}
التعليمات الصارمة: قدّم الإجابة في 3 نقاط تنفيذية مرقمة فقط (1. ... 2. ... 3. ...) مرتبطة مباشرة بالأرقام والاتجاهات التاريخية دون مقدمات.`
          : language === 'fr'
            ? `Vous êtes le Conseiller Stratégique Exécutif de CEO-PULSE SOVEREIGN.
Organisation : ${org.name} (${org.industry}) · Devise : ${org.currency}
Dernier bilan (${latest.recorded_date}) : Liquidités=${latest.liquidity.toLocaleString()}, Revenus=${latest.monthly_revenue.toLocaleString()} (Var. mensuelle ${revDeltaPct}%), Bénéfice Net=${latest.net_profit.toLocaleString()}, Burn=${latest.burn_rate.toLocaleString()}, Autonomie=${runwayMonths} mois.
Tendance historique : ${trendLines}
Règle stricte : Répondez uniquement en français avec exactement 3 directives exécutives numérotées (1. ... 2. ... 3. ...) ancrées dans les chiffres réels ci-dessus, sans introduction superflue.`
            : `You are the Context-Aware Executive Strategy Copilot for CEO-PULSE SOVEREIGN.
Organization: ${org.name} (${org.industry}) · Currency: ${org.currency}
Latest Snapshot (${latest.recorded_date}): Liquidity=${latest.liquidity.toLocaleString()}, Revenue=${latest.monthly_revenue.toLocaleString()} (MoM ${revDeltaPct}%), Net Profit=${latest.net_profit.toLocaleString()}, Burn=${latest.burn_rate.toLocaleString()}, Runway=${runwayMonths} months.
Historical Trend: ${trendLines}
Strict Output Rules: Deliver exactly 3 numbered decisive actions (1. ... 2. ... 3. ...) anchored in live metrics and historical trajectory. Zero fluff.`;

      let directive = '';
      let engine = 'gemini-4-hydrogen';

      if (GROQ_API_KEY) {
        try {
          const groqRes = await runGroqCompletion(systemPrompt, prompt, false);
          directive = groqRes.text;
          engine = groqRes.model;
        } catch {
          // Fall through to Gemini
        }
      }

      if (!directive) {
        const ai = getGeminiClient();
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: { systemInstruction: systemPrompt },
        });
        directive = (response.text || '').trim();
        engine = 'gemini-4-hydrogen';
      }

      if (!directive) {
        res.status(502).json({ error: 'AI engine returned an empty directive.' });
        return;
      }

      const consultation: ConsultationRecord = {
        id: crypto.randomUUID(),
        org_id: orgId,
        prompt,
        directive,
        engine,
        created_at: new Date().toISOString(),
      };

      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { error: logErr } = await sb.from('ai_consultations').insert({
          id: consultation.id,
          org_id: consultation.org_id,
          prompt: consultation.prompt,
          directive: consultation.directive,
        });
        if (logErr) throw new Error(logErr.message);
      } else {
        const db = readDb();
        db.ai_consultations.unshift(consultation);
        db.ai_consultations = db.ai_consultations.slice(0, 80);
        writeDb(db);
      }

      res.json({ consultation });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: sanitizeAiError(error, 'AI Strategic Advisor failed.') });
    }
  };

  const handleParseCv = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      const jobTitle = String(req.body?.job_title || '').trim();
      const cvText = String(req.body?.cv_text || '').trim();
      const language = normalizeAiLanguage(req.body?.language);

      if (!orgId || !jobTitle || !cvText) {
        res.status(400).json({ error: 'org_id, job_title, and cv_text are required.' });
        return;
      }

      const org = await verifyOrgAccessAndActive(orgId, user);

      const systemPrompt =
        language === 'ar'
          ? `أنت محرك التقييم التنفيذي للمرشحين في ${org.name}. حلل السيرة الذاتية وأعد JSON دقيقاً يحتوي على:
- candidate_name: اسم المرشح الكامل
- match_score: نسبة التوافق (0-100)
- summary: سطر واحد حاد يلخص أقوى ميزة للمرشح باللغة العربية
- whatsapp_invite: رسالة دعوة واتساب احترافية ومختصرة باللغة العربية باسم ${org.name}.`
          : language === 'fr'
            ? `Vous êtes un évaluateur exécutif de talents pour ${org.name}. Analysez le CV par rapport au poste et renvoyez un JSON strict en français :
- candidate_name: nom complet du candidat
- match_score: entier 0-100
- summary: une phrase percutante résumant l'atout majeur du candidat en français
- whatsapp_invite: invitation d'entretien WhatsApp professionnelle et concise en français de la part de ${org.name}.`
            : `You are an executive talent screener for ${org.name}. Evaluate the CV against the target role and return strict JSON:
- candidate_name: full name
- match_score: integer 0-100
- summary: one sharp line summarizing the candidate's key executive advantage
- whatsapp_invite: concise, polished WhatsApp interview invitation from ${org.name}.`;

      const userPrompt = `Target Role: ${jobTitle}\n\nCV Text:\n${cvText.slice(0, 12000)}`;

      let parsed: { candidate_name: string; match_score: number; summary: string; whatsapp_invite: string } | null = null;

      if (GROQ_API_KEY) {
        try {
          const groqRes = await runGroqCompletion(systemPrompt, userPrompt, true);
          parsed = JSON.parse(groqRes.text);
        } catch {
          // Fall through
        }
      }

      if (!parsed) {
        const ai = getGeminiClient();
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: userPrompt,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                candidate_name: { type: Type.STRING },
                match_score: { type: Type.INTEGER },
                summary: { type: Type.STRING },
                whatsapp_invite: { type: Type.STRING },
              },
              required: ['candidate_name', 'match_score', 'summary', 'whatsapp_invite'],
            },
          },
        });
        parsed = JSON.parse((response.text || '{}').trim());
      }

      if (!parsed?.candidate_name) {
        res.status(502).json({ error: 'Unable to extract structured candidate profile.' });
        return;
      }

      const candidate: CandidateRecord = {
        id: crypto.randomUUID(),
        org_id: orgId,
        job_title: jobTitle,
        candidate_name: String(parsed.candidate_name).trim(),
        match_score: Math.max(0, Math.min(100, Math.round(Number(parsed.match_score) || 0))),
        summary: String(parsed.summary || '').trim(),
        whatsapp_invite: String(parsed.whatsapp_invite || '').trim(),
        created_at: new Date().toISOString(),
      };

      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { error: candErr } = await sb.from('hr_candidates').insert(candidate);
        if (candErr) throw new Error(candErr.message);
      } else {
        const db = readDb();
        db.hr_candidates.unshift(candidate);
        db.hr_candidates = db.hr_candidates.slice(0, 100);
        writeDb(db);
      }

      res.json({ candidate });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: sanitizeAiError(error, 'CV Screening failed.') });
    }
  };

  const handleScanReceipt = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      const rawBase64 = String(req.body?.image_base64 || '').trim();
      const mimeType = String(req.body?.mime_type || 'image/jpeg').trim();
      const language = normalizeAiLanguage(req.body?.language);

      if (!orgId || !rawBase64) {
        res.status(400).json({ error: 'org_id and receipt image_base64 are required.' });
        return;
      }

      const org = await verifyOrgAccessAndActive(orgId, user);
      const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, '');

      const db = readDb();
      let departments = db.departments.filter((d) => d.org_id === orgId);
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const deptRes = await sb.from('departments').select('*').eq('org_id', orgId);
        if (!deptRes.error && deptRes.data) {
          departments = deptRes.data as DepartmentRecord[];
        }
      }
      const deptNames = departments.map((d) => d.name);

      const systemPrompt =
        language === 'ar'
          ? `أنت محرك استخراج بيانات الفواتير بالرؤية الحاسوبية لمنصة CEO-PULSE SOVEREIGN (${org.name} - ${org.currency}).
استخرج بدقة من صورة الفاتورة/الإيصال التالية وأعد JSON:
- vendor_name: اسم المتجر أو المورد
- total_amount: المبلغ الإجمالي النهائي (رقم موجب فقط)
- entry_date: تاريخ الفاتورة بصيغة YYYY-MM-DD (أو تاريخ اليوم ${new Date().toISOString().slice(0, 10)})
- department_name: أنسب قسم من القائمة التالية [${deptNames.join(', ') || 'General'}]
- type: 'expense' أو 'income' (الافتراضي expense)
- notes: وصف موجز لبنود الفاتورة.`
          : language === 'fr'
            ? `Vous êtes un moteur d'extraction OCR de reçus pour CEO-PULSE SOVEREIGN (${org.name} - ${org.currency}).
Extrayez les données de l'image de facture en JSON strict :
- vendor_name: nom du fournisseur ou commerçant
- total_amount: montant total TTC (nombre positif)
- entry_date: date au format YYYY-MM-DD (défaut ${new Date().toISOString().slice(0, 10)})
- department_name: département le plus adapté parmi [${deptNames.join(', ') || 'General'}]
- type: 'expense' ou 'income' (par défaut 'expense')
- notes: brève description en français des articles.`
            : `You are a receipt OCR & treasury extraction engine for CEO-PULSE SOVEREIGN (${org.name} - ${org.currency}).
Extract from the uploaded receipt/invoice photo as strict JSON:
- vendor_name: merchant or vendor name
- total_amount: total numeric amount (positive float)
- entry_date: invoice date YYYY-MM-DD (fallback ${new Date().toISOString().slice(0, 10)})
- department_name: best matching department from [${deptNames.join(', ') || 'General'}]
- type: 'expense' or 'income' (default 'expense')
- notes: short 1-line description of items.`;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          { inlineData: { mimeType, data: cleanBase64 } },
          { text: 'Extract the receipt details into the requested JSON schema.' },
        ],
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              vendor_name: { type: Type.STRING },
              total_amount: { type: Type.NUMBER },
              entry_date: { type: Type.STRING },
              department_name: { type: Type.STRING },
              type: { type: Type.STRING },
              notes: { type: Type.STRING },
            },
            required: ['vendor_name', 'total_amount', 'entry_date', 'department_name', 'type', 'notes'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        vendor_name?: string;
        total_amount?: number;
        entry_date?: string;
        department_name?: string;
        type?: string;
        notes?: string;
      };

      const matchedDept = departments.find(
        (d) =>
          d.name.toLowerCase() === String(parsed.department_name || '').toLowerCase() ||
          d.name.toLowerCase().includes(String(parsed.department_name || '').toLowerCase())
      );

      res.json({
        extracted: {
          vendor_name: String(parsed.vendor_name || 'Scanned Vendor').trim(),
          total_amount: Math.max(0, Number(parsed.total_amount) || 0),
          entry_date: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.entry_date || ''))
            ? String(parsed.entry_date)
            : new Date().toISOString().slice(0, 10),
          department_id: matchedDept?.id || departments[0]?.id || '',
          department_name: matchedDept?.name || String(parsed.department_name || ''),
          type: parsed.type === 'income' ? 'income' : 'expense',
          notes: String(parsed.notes || 'AI Camera Receipt Scan').trim(),
        },
      });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: sanitizeAiError(error, 'Gemini Vision receipt scan failed.') });
    }
  };

  const handleMarketNews = async (req: AuthenticatedRequest, res: Response) => {
    const language = normalizeAiLanguage(req.body?.language || req.query?.language);
    const forceRefresh = req.body?.refresh === true || req.query?.refresh === 'true';
    const nowMs = Date.now();
    const today = new Date().toISOString().slice(0, 10);

    const cached = MARKET_NEWS_CACHE.get(language);
    if (!forceRefresh && cached && cached.expiresAt > nowMs && cached.items.length > 0) {
      res.json({
        items: cached.items,
        fetchedAt: cached.fetchedAt,
        cached: true,
        fallback: Boolean(cached.fallback),
      });
      return;
    }

    try {
      const langInstruction =
        language === 'ar'
          ? 'اكتب حقل headline وحقل category باللغة العربية الاقتصادية الرصينة.'
          : language === 'fr'
            ? 'Rédigez les champs headline et category en français financier professionnel.'
            : 'Write headline and category in crisp executive English.';

      const prompt = `Today is ${today}. Use Google Search to find 5 to 6 real, verifiable, breaking or recent (within the last 72 hours) economic, foreign exchange (USD, EUR, SAR, DZD), energy (Brent crude/natural gas), central bank, or GCC/global corporate market news items.
Strict Grounding Rules:
1. Only report genuine factual headlines observed in your search results—never invent prices, dates, or events.
2. ${langInstruction}
3. Return ONLY a raw JSON array (no markdown fences) matching this exact structure:
[{"headline":"...","source":"Reuters","date":"YYYY-MM-DD","category":"Markets|FX|Energy|Macro","url":"https://..."}]`;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const chunks =
        (response.candidates?.[0]?.groundingMetadata?.groundingChunks as
          | Array<{ web?: { uri?: string; title?: string } }>
          | undefined) || [];
      const groundedLinks = chunks
        .map((c) => ({
          url: validateSafeExternalUrl(c.web?.uri),
          title: (c.web?.title || '').trim(),
        }))
        .filter((x): x is { url: string; title: string } => Boolean(x.url));

      const rawText = (response.text || '').trim();
      const cleanedJson = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const arrayMatch = cleanedJson.match(/\[[\s\S]*\]/);
      const parsedRaw = JSON.parse(arrayMatch ? arrayMatch[0] : cleanedJson) as Array<{
        headline?: string;
        source?: string;
        date?: string;
        category?: string;
        url?: string;
      }>;

      if (!Array.isArray(parsedRaw) || parsedRaw.length === 0) {
        throw new Error('Empty news payload');
      }

      const items: MarketNewsHeadline[] = parsedRaw
        .filter((item) => item && typeof item.headline === 'string' && item.headline.trim().length > 6)
        .slice(0, 6)
        .map((item, idx) => {
          const fallbackLink = groundedLinks[idx] || groundedLinks[0];
          const safeUrl = validateSafeExternalUrl(item.url) || fallbackLink?.url;
          return {
            headline: String(item.headline).trim(),
            source: String(item.source || fallbackLink?.title || 'Verified Wire').trim().slice(0, 60),
            date: /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || '')) ? String(item.date) : today,
            category: String(item.category || 'Macro').trim().slice(0, 28),
            ...(safeUrl ? { url: safeUrl } : {}),
          };
        });

      if (items.length === 0) {
        throw new Error('No valid headlines parsed');
      }

      const fetchedAt = new Date().toISOString();
      MARKET_NEWS_CACHE.set(language, {
        items,
        fetchedAt,
        expiresAt: nowMs + MARKET_NEWS_TTL_MS,
        fallback: false,
      });

      res.json({ items, fetchedAt, cached: false, fallback: false });
    } catch {
      // Silently serve stale live cache or clean localized fallback headlines on 429/quota/network failures
      if (cached && cached.items.length > 0 && !cached.fallback) {
        res.json({
          items: cached.items,
          fetchedAt: cached.fetchedAt,
          cached: true,
          fallback: false,
        });
        return;
      }

      const fallbackItems = getFallbackMarketNews(language, today);
      const fetchedAt = new Date().toISOString();
      MARKET_NEWS_CACHE.set(language, {
        items: fallbackItems,
        fetchedAt,
        expiresAt: nowMs + MARKET_NEWS_FALLBACK_TTL_MS,
        fallback: true,
      });

      res.json({
        items: fallbackItems,
        fetchedAt,
        cached: false,
        fallback: true,
      });
    }
  };

  app.post('/api/import-financials', requireAuth, handleImportFinancials);
  app.post('/api/ai-advisor', requireAuth, handleAiAdvisor);
  app.post('/api/parse-cv', requireAuth, handleParseCv);
  app.get('/api/market-news', requireAuth, handleMarketNews);
  app.post('/api/ai', requireAuth, async (req: AuthenticatedRequest, res) => {
    const action = String(req.body?.action || '').trim().toLowerCase();
    if (action === 'market-news') {
      await handleMarketNews(req, res);
      return;
    }
    if (action === 'scan-receipt' || req.body?.image_base64) {
      await handleScanReceipt(req, res);
      return;
    }
    if (action === 'import-financials' || Array.isArray(req.body?.rows)) {
      await handleImportFinancials(req, res);
      return;
    }
    if (action === 'parse-cv' || req.body?.cv_text) {
      await handleParseCv(req, res);
      return;
    }
    await handleAiAdvisor(req, res);
  });

  // Departments & Workforce Payroll Sync Endpoints
  app.post('/api/departments', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      const name = String(req.body?.name || '').trim();
      const headName = String(req.body?.head_name || '').trim();
      const monthlyBudget = Math.max(0, Number(req.body?.monthly_budget) || 0);
      if (!orgId || !name || !headName) {
        res.status(400).json({ error: 'org_id, department name, and head_name are required.' });
        return;
      }
      await verifyOrgAccessAndActive(orgId, user);
      const dept: DepartmentRecord = {
        id: crypto.randomUUID(),
        org_id: orgId,
        name,
        head_name: headName,
        monthly_budget: monthlyBudget,
        created_at: new Date().toISOString(),
      };

      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('departments').insert(dept).select().single();
        if (!error && data) {
          await recordAuditLog(orgId, user, 'DEPARTMENT_CREATED', `${name} · Budget ${monthlyBudget.toLocaleString()}`);
          res.json({ department: data });
          return;
        }
        if (error && !isMissingSchemaError(error)) throw new Error(error.message);
      }

      const db = readDb();
      db.departments.push(dept);
      writeDb(db);
      await recordAuditLog(orgId, user, 'DEPARTMENT_CREATED', `${name} · Budget ${monthlyBudget.toLocaleString()}`);
      res.json({ department: dept });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Failed to create department.' });
    }
  });

  app.delete('/api/departments/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'Department id required.' });
        return;
      }
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data: existingDept } = await sb.from('departments').select('org_id,name').eq('id', id).maybeSingle();
        const { error } = await sb.from('departments').delete().eq('id', id);
        if (!error) {
          if (existingDept?.org_id) {
            await recordAuditLog(existingDept.org_id, user, 'DEPARTMENT_DELETED', `Deleted department ${existingDept.name}`);
          }
          res.json({ deleted: true });
          return;
        }
        if (!isMissingSchemaError(error)) throw new Error(error.message);
      }
      const db = readDb();
      const ownedOrgIds = new Set(db.organizations.filter((o) => o.owner_id === user.id).map((o) => o.id));
      const removed = db.departments.find((d) => d.id === id);
      db.departments = db.departments.filter((d) => !(d.id === id && (!HAS_SUPABASE ? ownedOrgIds.has(d.org_id) : true)));
      db.employees = db.employees.map((e) => (e.department_id === id ? { ...e, department_id: null } : e));
      writeDb(db);
      if (removed) {
        await recordAuditLog(removed.org_id, user, 'DEPARTMENT_DELETED', `Deleted department ${removed.name}`);
      }
      res.json({ deleted: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete department.' });
    }
  });

  async function listOrgEmployees(orgId: string, user: NonNullable<AuthenticatedRequest['user']>): Promise<{ list: EmployeeRecord[]; inSupabase: boolean }> {
    if (HAS_SUPABASE) {
      const sb = createSupabaseUserClient(user.rawToken);
      const { data, error } = await sb.from('employees').select('*').eq('org_id', orgId);
      if (!error && data) {
        return { list: data as EmployeeRecord[], inSupabase: true };
      }
    }
    const db = readDb();
    return { list: db.employees.filter((e) => e.org_id === orgId), inSupabase: false };
  }

  app.post('/api/employees', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      const departmentId = req.body?.department_id ? String(req.body.department_id).trim() : null;
      const name = String(req.body?.name || '').trim();
      const role = String(req.body?.role || '').trim();
      const monthlySalary = Math.max(0, Number(req.body?.monthly_salary) || 0);
      const performanceScore = Math.max(1, Math.min(100, Math.round(Number(req.body?.performance_score) || 85)));
      const status = (['active', 'on_leave', 'inactive'].includes(String(req.body?.status))
        ? String(req.body.status)
        : 'active') as EmployeeRecord['status'];

      if (!orgId || !name || !role) {
        res.status(400).json({ error: 'org_id, employee name, and role are required.' });
        return;
      }
      await verifyOrgAccessAndActive(orgId, user);

      const { list: prevList } = await listOrgEmployees(orgId, user);
      const oldPayroll = prevList.filter((e) => e.status === 'active').reduce((s, e) => s + e.monthly_salary, 0);

      const emp: EmployeeRecord = {
        id: crypto.randomUUID(),
        org_id: orgId,
        department_id: departmentId || null,
        name,
        role,
        monthly_salary: monthlySalary,
        performance_score: performanceScore,
        status,
        created_at: new Date().toISOString(),
      };

      let savedEmp = emp;
      let storedInSupabase = false;
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('employees').insert(emp).select().single();
        if (!error && data) {
          savedEmp = data as EmployeeRecord;
          storedInSupabase = true;
        } else if (error && !isMissingSchemaError(error)) {
          throw new Error(error.message);
        }
      }
      if (!storedInSupabase) {
        const db = readDb();
        db.employees.push(emp);
        writeDb(db);
      }

      const addedPayroll = status === 'active' ? monthlySalary : 0;
      const newPayroll = oldPayroll + addedPayroll;
      const updatedSnapshot = await syncLatestSnapshotDelta(orgId, user, {
        burnDelta: addedPayroll,
        minBurnRate: newPayroll,
      });

      await recordAuditLog(orgId, user, 'EMPLOYEE_ADDED', `${name} (${role}) · Salary ${monthlySalary.toLocaleString()}`);
      res.json({ employee: savedEmp, totalPayroll: newPayroll, updatedSnapshot });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Failed to add employee.' });
    }
  });

  app.delete('/api/employees/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id || '').trim();
      const orgId = String(req.query.org_id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'Employee id required.' });
        return;
      }

      let removed: EmployeeRecord | undefined;
      let deletedInSupabase = false;
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data: existing } = await sb.from('employees').select('*').eq('id', id).maybeSingle();
        if (existing) {
          removed = existing as EmployeeRecord;
          const { error } = await sb.from('employees').delete().eq('id', id);
          if (!error) deletedInSupabase = true;
          else if (!isMissingSchemaError(error)) throw new Error(error.message);
        }
      }

      if (!deletedInSupabase) {
        const db = readDb();
        removed = db.employees.find((e) => e.id === id);
        db.employees = db.employees.filter((e) => e.id !== id);
        writeDb(db);
      }

      const targetOrgId = orgId || removed?.org_id || '';
      let updatedSnapshot: SnapshotRecord | null = null;
      if (targetOrgId && removed && removed.status === 'active') {
        const { list } = await listOrgEmployees(targetOrgId, user);
        const newPayroll = list.filter((e) => e.status === 'active').reduce((s, e) => s + e.monthly_salary, 0);
        updatedSnapshot = await syncLatestSnapshotDelta(targetOrgId, user, {
          burnDelta: -removed.monthly_salary,
          minBurnRate: newPayroll,
        });
      }
      if (targetOrgId && removed) {
        await recordAuditLog(targetOrgId, user, 'EMPLOYEE_REMOVED', `${removed.name} (${removed.role})`);
      }

      res.json({ deleted: true, updatedSnapshot });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to remove employee.' });
    }
  });

  // Daily Cash Flow Ledger (Real-Time Liquidity & Net Profit Sync)
  app.post('/api/cash-flow', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      const departmentId = req.body?.department_id ? String(req.body.department_id).trim() : null;
      const type = req.body?.type === 'income' ? 'income' : 'expense';
      const vendorOrSource = String(req.body?.vendor_or_source || '').trim();
      const amount = Math.max(0, Number(req.body?.amount) || 0);
      const entryDate = String(req.body?.entry_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const notes = String(req.body?.notes || '').trim();
      const receiptScanned = Boolean(req.body?.receipt_scanned);

      if (!orgId || !vendorOrSource || amount <= 0) {
        res.status(400).json({ error: 'org_id, vendor/source, and positive amount are required.' });
        return;
      }
      await verifyOrgAccessAndActive(orgId, user);

      const entry: CashFlowEntryRecord = {
        id: crypto.randomUUID(),
        org_id: orgId,
        department_id: departmentId || null,
        type,
        vendor_or_source: vendorOrSource,
        amount,
        entry_date: entryDate,
        notes,
        receipt_scanned: receiptScanned,
        created_at: new Date().toISOString(),
      };

      let savedEntry = entry;
      let storedInSupabase = false;
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('cash_flow_entries').insert(entry).select().single();
        if (!error && data) {
          savedEntry = data as CashFlowEntryRecord;
          storedInSupabase = true;
        } else if (error && !isMissingSchemaError(error)) {
          throw new Error(error.message);
        }
      }
      if (!storedInSupabase) {
        const db = readDb();
        db.cash_flow_entries.unshift(entry);
        writeDb(db);
      }

      const delta = type === 'income' ? amount : -amount;
      const updatedSnapshot = await syncLatestSnapshotDelta(orgId, user, {
        liquidityDelta: delta,
        profitDelta: delta,
      });

      await recordAuditLog(
        orgId,
        user,
        'CASH_FLOW_LOGGED',
        `${type === 'income' ? 'Income' : 'Expense'}: ${vendorOrSource} (${amount.toLocaleString()})`
      );
      res.json({ entry: savedEntry, updatedSnapshot });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Failed to record cash flow entry.' });
    }
  });

  app.delete('/api/cash-flow/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'Cash flow entry id required.' });
        return;
      }
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data: existing } = await sb.from('cash_flow_entries').select('org_id,vendor_or_source,amount').eq('id', id).maybeSingle();
        const { error } = await sb.from('cash_flow_entries').delete().eq('id', id);
        if (!error) {
          if (existing?.org_id) {
            await recordAuditLog(existing.org_id, user, 'CASH_FLOW_DELETED', `${existing.vendor_or_source} (${Number(existing.amount || 0).toLocaleString()})`);
          }
          res.json({ deleted: true });
          return;
        }
        if (!isMissingSchemaError(error)) throw new Error(error.message);
      }
      const db = readDb();
      const removed = db.cash_flow_entries.find((c) => c.id === id);
      db.cash_flow_entries = db.cash_flow_entries.filter((c) => c.id !== id);
      writeDb(db);
      if (removed) {
        await recordAuditLog(removed.org_id, user, 'CASH_FLOW_DELETED', `${removed.vendor_or_source} (${removed.amount.toLocaleString()})`);
      }
      res.json({ deleted: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete cash flow entry.' });
    }
  });

  // Receivables & Payables Invoices Endpoints
  app.post('/api/invoices', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      const partyType = req.body?.party_type === 'payable' ? 'payable' : 'receivable';
      const partyName = String(req.body?.party_name || '').trim();
      const phone = String(req.body?.phone || '').trim();
      const amount = Math.max(0, Number(req.body?.amount) || 0);
      const dueDate = String(req.body?.due_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const status = (['paid', 'pending', 'overdue'].includes(String(req.body?.status))
        ? String(req.body.status)
        : 'pending') as InvoiceRecord['status'];
      const notes = String(req.body?.notes || '').trim();

      if (!orgId || !partyName || amount <= 0) {
        res.status(400).json({ error: 'org_id, party_name, and positive amount are required.' });
        return;
      }
      await verifyOrgAccessAndActive(orgId, user);

      const inv: InvoiceRecord = {
        id: crypto.randomUUID(),
        org_id: orgId,
        party_type: partyType,
        party_name: partyName,
        phone,
        amount,
        due_date: dueDate,
        status,
        notes,
        created_at: new Date().toISOString(),
      };

      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('invoices').insert(inv).select().single();
        if (!error && data) {
          await recordAuditLog(orgId, user, 'INVOICE_CREATED', `${partyType}: ${partyName} · ${amount.toLocaleString()} (${status})`);
          res.json({ invoice: data });
          return;
        }
        if (error && !isMissingSchemaError(error)) throw new Error(error.message);
      }

      const db = readDb();
      db.invoices.push(inv);
      writeDb(db);
      await recordAuditLog(orgId, user, 'INVOICE_CREATED', `${partyType}: ${partyName} · ${amount.toLocaleString()} (${status})`);
      res.json({ invoice: inv });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Failed to create invoice.' });
    }
  });

  app.patch('/api/invoices/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id || '').trim();
      const status = String(req.body?.status || '').trim();
      if (!id || !['paid', 'pending', 'overdue'].includes(status)) {
        res.status(400).json({ error: 'Valid invoice id and status required.' });
        return;
      }

      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('invoices').update({ status }).eq('id', id).select().single();
        if (!error && data) {
          const row = data as InvoiceRecord;
          await recordAuditLog(row.org_id, user, 'INVOICE_UPDATED', `${row.party_name} -> ${status}`);
          res.json({ invoice: data });
          return;
        }
        if (error && !isMissingSchemaError(error)) throw new Error(error.message);
      }

      const db = readDb();
      const inv = db.invoices.find((i) => i.id === id);
      if (!inv) {
        res.status(404).json({ error: 'Invoice not found.' });
        return;
      }
      inv.status = status as InvoiceRecord['status'];
      writeDb(db);
      await recordAuditLog(inv.org_id, user, 'INVOICE_UPDATED', `${inv.party_name} -> ${status}`);
      res.json({ invoice: inv });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update invoice.' });
    }
  });

  app.delete('/api/invoices/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'Invoice id required.' });
        return;
      }
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data: existing } = await sb.from('invoices').select('org_id,party_name,amount').eq('id', id).maybeSingle();
        const { error } = await sb.from('invoices').delete().eq('id', id);
        if (!error) {
          if (existing?.org_id) {
            await recordAuditLog(existing.org_id, user, 'INVOICE_DELETED', `${existing.party_name} (${Number(existing.amount || 0).toLocaleString()})`);
          }
          res.json({ deleted: true });
          return;
        }
        if (!isMissingSchemaError(error)) throw new Error(error.message);
      }
      const db = readDb();
      const removed = db.invoices.find((i) => i.id === id);
      db.invoices = db.invoices.filter((i) => i.id !== id);
      writeDb(db);
      if (removed) {
        await recordAuditLog(removed.org_id, user, 'INVOICE_DELETED', `${removed.party_name} (${removed.amount.toLocaleString()})`);
      }
      res.json({ deleted: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete invoice.' });
    }
  });

  // One-Click Executive Approval Queue Endpoints
  app.post('/api/approvals', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      const title = String(req.body?.title || '').trim();
      const category = (['expense', 'budget', 'hiring'].includes(String(req.body?.category))
        ? String(req.body.category)
        : 'expense') as ApprovalRequestRecord['category'];
      const amount = Math.max(0, Number(req.body?.amount) || 0);
      const notes = String(req.body?.notes || '').trim();

      if (!orgId || !title || amount <= 0) {
        res.status(400).json({ error: 'org_id, title, and positive amount are required.' });
        return;
      }
      const org = await verifyOrgAccessAndActive(orgId, user);
      const requesterRole = (org.team_role || 'general_manager') as TeamRole;

      const approval: ApprovalRequestRecord = {
        id: crypto.randomUUID(),
        org_id: orgId,
        requested_by_email: user.email,
        requester_role: requesterRole,
        title: title.slice(0, 140),
        category,
        amount,
        notes: notes.slice(0, 400),
        status: 'pending',
        reviewed_by_email: null,
        reviewed_at: null,
        created_at: new Date().toISOString(),
      };

      let saved = approval;
      let storedInSupabase = false;
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('approval_requests').insert(approval).select().single();
        if (!error && data) {
          saved = data as ApprovalRequestRecord;
          storedInSupabase = true;
        } else if (error && !isMissingSchemaError(error)) {
          throw new Error(error.message);
        }
      }
      if (!storedInSupabase) {
        const db = readDb();
        db.approval_requests.unshift(approval);
        writeDb(db);
      }

      await recordAuditLog(orgId, user, 'APPROVAL_REQUESTED', `${title} (${category} · ${amount.toLocaleString()})`);
      res.json({ approval: saved });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Failed to submit approval request.' });
    }
  });

  app.patch('/api/approvals/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id || '').trim();
      const status = String(req.body?.status || '').trim();
      if (!id || !['approved', 'rejected'].includes(status)) {
        res.status(400).json({ error: 'Valid approval id and status (approved/rejected) are required.' });
        return;
      }

      let existing: ApprovalRequestRecord | undefined;
      let inSupabase = false;

      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('approval_requests').select('*').eq('id', id).maybeSingle();
        if (!error && data) {
          existing = data as ApprovalRequestRecord;
          inSupabase = true;
        } else if (error && !isMissingSchemaError(error)) {
          throw new Error(error.message);
        }
      }

      if (!existing) {
        const db = readDb();
        existing = db.approval_requests.find((a) => a.id === id);
      }
      if (!existing) {
        res.status(404).json({ error: 'Approval request not found.' });
        return;
      }

      const org = await verifyOrgAccessAndActive(existing.org_id, user);
      if (org.team_role !== 'general_manager' && !user.is_super_admin) {
        res.status(403).json({ error: 'General Manager authorization required to approve or reject requests.' });
        return;
      }

      const reviewedAt = new Date().toISOString();
      const updates = {
        status: status as 'approved' | 'rejected',
        reviewed_by_email: user.email,
        reviewed_at: reviewedAt,
      };

      let updated: ApprovalRequestRecord = { ...existing, ...updates };
      if (HAS_SUPABASE && inSupabase) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('approval_requests').update(updates).eq('id', id).select().single();
        if (error) throw new Error(error.message);
        updated = data as ApprovalRequestRecord;
      } else {
        const db = readDb();
        const target = db.approval_requests.find((a) => a.id === id);
        if (target) {
          Object.assign(target, updates);
          writeDb(db);
          updated = target;
        }
      }

      await recordAuditLog(
        existing.org_id,
        user,
        status === 'approved' ? 'APPROVAL_APPROVED' : 'APPROVAL_REJECTED',
        `${existing.title} (${existing.amount.toLocaleString()})`
      );
      res.json({ approval: updated });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Failed to review approval request.' });
    }
  });

  // CEO Agenda & Pending Executive Priorities Endpoints
  app.post('/api/agenda', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const orgId = String(req.body?.org_id || '').trim();
      const title = String(req.body?.title || '').trim();
      const rawCat = String(req.body?.category || 'decision').trim();
      const category = (['meeting', 'contract', 'decision', 'gap'].includes(rawCat)
        ? rawCat
        : 'decision') as CeoAgendaRecord['category'];
      const dueTime = String(req.body?.due_time || '14:00').trim().slice(0, 32) || '14:00';
      const priority = req.body?.priority === 'normal' ? 'normal' : 'high';

      if (!orgId || !title) {
        res.status(400).json({ error: 'org_id and task title are required.' });
        return;
      }
      await verifyOrgAccessAndActive(orgId, user);

      const item: CeoAgendaRecord = {
        id: crypto.randomUUID(),
        org_id: orgId,
        title: title.slice(0, 160),
        category,
        due_time: dueTime,
        priority,
        completed: false,
        created_by_email: user.email,
        created_at: new Date().toISOString(),
      };

      let saved = item;
      let storedInSupabase = false;
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('ceo_agenda_items').insert(item).select().single();
        if (!error && data) {
          saved = data as CeoAgendaRecord;
          storedInSupabase = true;
        } else if (error && !isMissingSchemaError(error)) {
          throw new Error(error.message);
        }
      }
      if (!storedInSupabase) {
        const db = readDb();
        db.agenda_items.unshift(item);
        writeDb(db);
      }

      await recordAuditLog(orgId, user, 'AGENDA_ITEM_CREATED', `${title} (${category} · ${dueTime})`);
      res.json({ item: saved });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Failed to create agenda item.' });
    }
  });

  app.patch('/api/agenda/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id || '').trim();
      if (!id || typeof req.body?.completed !== 'boolean') {
        res.status(400).json({ error: 'Valid agenda item id and completed boolean required.' });
        return;
      }
      const completed = Boolean(req.body.completed);

      let existing: CeoAgendaRecord | undefined;
      let inSupabase = false;
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('ceo_agenda_items').select('*').eq('id', id).maybeSingle();
        if (!error && data) {
          existing = data as CeoAgendaRecord;
          inSupabase = true;
        } else if (error && !isMissingSchemaError(error)) {
          throw new Error(error.message);
        }
      }

      if (!existing) {
        const db = readDb();
        existing = db.agenda_items.find((a) => a.id === id);
      }
      if (!existing) {
        res.status(404).json({ error: 'Agenda item not found.' });
        return;
      }

      await verifyOrgAccessAndActive(existing.org_id, user);

      let updated: CeoAgendaRecord = { ...existing, completed };
      if (HAS_SUPABASE && inSupabase) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb
          .from('ceo_agenda_items')
          .update({ completed })
          .eq('id', id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        updated = data as CeoAgendaRecord;
      } else {
        const db = readDb();
        const target = db.agenda_items.find((a) => a.id === id);
        if (target) {
          target.completed = completed;
          writeDb(db);
          updated = target;
        }
      }

      await recordAuditLog(
        existing.org_id,
        user,
        completed ? 'AGENDA_ITEM_COMPLETED' : 'AGENDA_ITEM_REOPENED',
        existing.title
      );
      res.json({ item: updated });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Failed to update agenda item.' });
    }
  });

  app.delete('/api/agenda/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'Agenda item id required.' });
        return;
      }

      let existing: CeoAgendaRecord | undefined;
      let inSupabase = false;
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { data, error } = await sb.from('ceo_agenda_items').select('*').eq('id', id).maybeSingle();
        if (!error && data) {
          existing = data as CeoAgendaRecord;
          inSupabase = true;
        } else if (error && !isMissingSchemaError(error)) {
          throw new Error(error.message);
        }
      }
      if (!existing) {
        const db = readDb();
        existing = db.agenda_items.find((a) => a.id === id);
      }
      if (!existing) {
        res.status(404).json({ error: 'Agenda item not found.' });
        return;
      }

      await verifyOrgAccessAndActive(existing.org_id, user);

      if (HAS_SUPABASE && inSupabase) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { error } = await sb.from('ceo_agenda_items').delete().eq('id', id);
        if (error) throw new Error(error.message);
      } else {
        const db = readDb();
        db.agenda_items = db.agenda_items.filter((a) => a.id !== id);
        writeDb(db);
      }

      await recordAuditLog(existing.org_id, user, 'AGENDA_ITEM_DELETED', existing.title);
      res.json({ deleted: true });
    } catch (error) {
      const status = (error as { status?: number }).status || 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Failed to delete agenda item.' });
    }
  });

  app.delete('/api/candidates/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'Candidate ID required.' });
        return;
      }
      if (HAS_SUPABASE) {
        const sb = createSupabaseUserClient(user.rawToken);
        const { error: delErr } = await sb.from('hr_candidates').delete().eq('id', id);
        if (delErr) throw new Error(delErr.message);
      } else {
        const db = readDb();
        const ownedOrgIds = new Set(db.organizations.filter((o) => o.owner_id === user.id).map((o) => o.id));
        db.hr_candidates = db.hr_candidates.filter((c) => !(c.id === id && ownedOrgIds.has(c.org_id)));
        writeDb(db);
      }
      res.json({ deleted: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete candidate.' });
    }
  });

  // Super-Admin Founder Command Center Endpoints (Strictly SUPER_ADMIN_EMAIL / VITE_SUPER_ADMIN_EMAIL)
  app.get('/api/admin/organizations', requireAuth, requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const db = readDb();
      if (HAS_SUPABASE) {
        const sbAdmin = createSupabaseAdminClient(user.rawToken);
        const [orgsRes, snapsRes, consRes, candsRes] = await Promise.all([
          sbAdmin.from('organizations').select('*').order('created_at', { ascending: true }),
          sbAdmin.from('financial_snapshots').select('org_id,liquidity,recorded_date'),
          sbAdmin.from('ai_consultations').select('org_id'),
          sbAdmin.from('hr_candidates').select('org_id'),
        ]);
        if (orgsRes.error) throw new Error(orgsRes.error.message);

        const emailByUserId = new Map<string, string>();
        if (SUPABASE_SERVICE_ROLE_KEY) {
          try {
            const { data: usersPage } = await sbAdmin.auth.admin.listUsers({ perPage: 200 });
            for (const u of usersPage?.users || []) {
              if (u.id && u.email) emailByUserId.set(u.id, u.email);
            }
          } catch {
            // Fall back cleanly if admin listUsers is unavailable
          }
        }

        const orgs = ((orgsRes.data || []) as OrganizationRecord[]).map((o) =>
          normalizeOrganization(o, db.org_meta[o.id])
        );
        const snaps = (snapsRes.data || []) as SnapshotRecord[];
        const cons = (consRes.data || []) as Array<{ org_id: string }>;
        const cands = (candsRes.data || []) as Array<{ org_id: string }>;

        const summary = orgs.map((org) => {
          const orgSnaps = snaps.filter((s) => s.org_id === org.id);
          const latestSnap = orgSnaps.sort((a, b) =>
            b.recorded_date.localeCompare(a.recorded_date)
          )[0];
          const resolvedEmail =
            org.owner_email ||
            emailByUserId.get(org.owner_id) ||
            db.org_meta[org.id]?.owner_email ||
            (org.owner_id === user.id ? user.email : `tenant-${org.owner_id.slice(0, 6)}`);
          return {
            ...org,
            owner_email: resolvedEmail,
            snapshot_count: orgSnaps.length,
            consultation_count: cons.filter((c) => c.org_id === org.id).length,
            candidate_count: cands.filter((c) => c.org_id === org.id).length,
            latest_liquidity: latestSnap ? latestSnap.liquidity : 0,
          };
        });
        res.json({ organizations: summary });
        return;
      }

      const summary = db.organizations.map((rawOrg) => {
        const org = normalizeOrganization(rawOrg, db.org_meta[rawOrg.id]);
        const owner = db.users.find((u) => u.id === org.owner_id);
        const orgSnaps = db.financial_snapshots.filter((s) => s.org_id === org.id);
        const latestSnap = [...orgSnaps].sort((a, b) => b.recorded_date.localeCompare(a.recorded_date))[0];
        return {
          ...org,
          owner_email: owner?.email || 'unknown',
          snapshot_count: orgSnaps.length,
          consultation_count: db.ai_consultations.filter((c) => c.org_id === org.id).length,
          candidate_count: db.hr_candidates.filter((c) => c.org_id === org.id).length,
          latest_liquidity: latestSnap ? latestSnap.liquidity : 0,
        };
      });
      res.json({ organizations: summary });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load admin overview.' });
    }
  });

  app.patch('/api/admin/organizations/:id', requireAuth, requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id || '').trim();
      const statusInput = req.body?.subscription_status;
      const updates: Partial<OrganizationRecord> = {};

      if (['active', 'trial', 'suspended'].includes(String(statusInput))) {
        const nextStatus = statusInput as SubscriptionStatus;
        updates.subscription_status = nextStatus;
        if (nextStatus === 'active') {
          updates.is_active = true;
        } else if (nextStatus === 'trial') {
          updates.is_active = true;
          updates.trial_ends_at = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        } else {
          updates.is_active = false;
        }
      } else if (typeof req.body?.is_active === 'boolean') {
        updates.is_active = req.body.is_active;
        updates.subscription_status = req.body.is_active ? 'active' : 'suspended';
      }

      if (['starter', 'pro', 'enterprise'].includes(String(req.body?.subscription_tier))) {
        updates.subscription_tier = req.body.subscription_tier;
      }

      if (!id || Object.keys(updates).length === 0) {
        res.status(400).json({ error: 'Valid org id and update fields are required.' });
        return;
      }

      const db = readDb();
      db.org_meta[id] = {
        ...(db.org_meta[id] || {}),
        ...(updates.subscription_status ? { subscription_status: updates.subscription_status } : {}),
        ...(updates.trial_ends_at ? { trial_ends_at: updates.trial_ends_at } : {}),
      };

      if (HAS_SUPABASE) {
        const sbAdmin = createSupabaseAdminClient(user.rawToken);
        const { data: updated, error: updErr } = await sbAdmin
          .from('organizations')
          .update(updates)
          .eq('id', id)
          .select()
          .single();
        if (!updErr && updated) {
          writeDb(db);
          res.json({ organization: normalizeOrganization(updated as OrganizationRecord, db.org_meta[id]) });
          return;
        }
        if (updErr && !isMissingSchemaError(updErr)) throw new Error(updErr.message);

        const baseUpdates: Partial<OrganizationRecord> = {};
        if (typeof updates.is_active === 'boolean') baseUpdates.is_active = updates.is_active;
        if (updates.subscription_tier) baseUpdates.subscription_tier = updates.subscription_tier;
        const { data: baseUpdated, error: baseErr } = await sbAdmin
          .from('organizations')
          .update(baseUpdates)
          .eq('id', id)
          .select()
          .single();
        if (baseErr) throw new Error(baseErr.message);
        writeDb(db);
        res.json({ organization: normalizeOrganization(baseUpdated as OrganizationRecord, db.org_meta[id]) });
        return;
      }

      const org = db.organizations.find((o) => o.id === id);
      if (!org) {
        res.status(404).json({ error: 'Organization not found.' });
        return;
      }
      Object.assign(org, updates);
      writeDb(db);
      res.json({ organization: normalizeOrganization(org, db.org_meta[id]) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update organization.' });
    }
  });

  app.get('/api/blueprints', requireAuth, (_req, res) => {
    const files = ['schema.sql', 'requirements.txt', 'main.py', 'index.html'];
    const result: Record<string, string> = {};
    for (const file of files) {
      const target = path.resolve(DEPLOY_DIR, file);
      if (target.startsWith(DEPLOY_DIR + path.sep) && fs.existsSync(target)) {
        result[file] = fs.readFileSync(target, 'utf8');
      }
    }
    res.json({ files: result });
  });

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(hmrDisabled ? { ws: false, hmr: false } : { hmr: { server: httpServer } }),
      },
      appType: 'spa',
    });
    if (hmrDisabled) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) {
            next();
            return;
          }
          const patched = transformed.code
            .replace('await wsTransport.connect(handlers);', 'return;')
            .replace('await wsTransport.disconnect();', 'return;')
            .replace('wsTransport.send(data);', 'return;');
          res.type('application/javascript').send(patched);
        } catch (err) {
          next(err);
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CEO-PULSE SOVEREIGN Enterprise server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
