export type CurrencyCode = 'SAR' | 'USD' | 'EUR' | 'DZD';
export type LanguageCode = 'ar' | 'fr' | 'en';
export type SubscriptionTier = 'starter' | 'pro' | 'enterprise';
export type SubscriptionStatus = 'trial' | 'active' | 'suspended';
export type TeamRole = 'general_manager' | 'accountant' | 'hr';
export type EmployeeStatus = 'active' | 'on_leave' | 'inactive';
export type CashFlowType = 'income' | 'expense';
export type InvoicePartyType = 'receivable' | 'payable';
export type InvoiceStatus = 'paid' | 'pending' | 'overdue';
export type ApprovalCategory = 'expense' | 'budget' | 'hiring';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type CeoAgendaCategory = 'meeting' | 'contract' | 'decision' | 'gap';
export type RiskSeverity = 'critical' | 'warning';

export interface AuthUser {
  id: string;
  email: string;
  full_name?: string;
  is_super_admin: boolean;
}

export interface Organization {
  id: string;
  owner_id: string;
  owner_email?: string;
  name: string;
  industry: string;
  currency: CurrencyCode;
  subscription_tier: SubscriptionTier;
  subscription_status: SubscriptionStatus;
  trial_ends_at: string;
  monthly_revenue_target: number;
  team_role: TeamRole;
  is_active: boolean;
  created_at: string;
}

export interface FinancialSnapshot {
  id: string;
  org_id: string;
  liquidity: number;
  monthly_revenue: number;
  net_profit: number;
  burn_rate: number;
  recorded_date: string;
  created_at?: string;
}

export interface AiConsultation {
  id: string;
  org_id: string;
  prompt: string;
  directive: string;
  engine?: string;
  created_at: string;
}

export interface HrCandidate {
  id: string;
  org_id: string;
  job_title: string;
  candidate_name: string;
  match_score: number;
  summary: string;
  whatsapp_invite: string;
  created_at: string;
}

export interface Department {
  id: string;
  org_id: string;
  name: string;
  head_name: string;
  monthly_budget: number;
  created_at: string;
}

export interface Employee {
  id: string;
  org_id: string;
  department_id: string | null;
  name: string;
  role: string;
  monthly_salary: number;
  performance_score: number;
  status: EmployeeStatus;
  created_at: string;
}

export interface CashFlowEntry {
  id: string;
  org_id: string;
  department_id: string | null;
  type: CashFlowType;
  vendor_or_source: string;
  amount: number;
  entry_date: string;
  notes?: string;
  receipt_scanned?: boolean;
  created_at: string;
}

export interface InvoiceRecord {
  id: string;
  org_id: string;
  party_type: InvoicePartyType;
  party_name: string;
  phone?: string;
  amount: number;
  due_date: string;
  status: InvoiceStatus;
  notes?: string;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  org_id: string;
  user_email: string;
  action: string;
  details: string;
  created_at: string;
}

export interface ApprovalRequest {
  id: string;
  org_id: string;
  requested_by_email: string;
  requester_role: TeamRole;
  title: string;
  category: ApprovalCategory;
  amount: number;
  notes?: string;
  status: ApprovalStatus;
  reviewed_by_email?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export interface CeoAgendaItem {
  id: string;
  org_id: string;
  title: string;
  category: CeoAgendaCategory;
  due_time: string;
  priority: 'high' | 'normal';
  completed: boolean;
  created_by_email?: string;
  created_at: string;
}

export interface ExecutiveRiskAlert {
  id: string;
  severity: RiskSeverity;
  category:
    | 'budget'
    | 'expense_spike'
    | 'runway'
    | 'profit'
    | 'overdue_invoice'
    | 'dept_gap'
    | 'performance';
  title: string;
  detail: string;
  whatsappText: string;
  targetTab?: 'overview' | 'cashflow' | 'workforce';
}

export interface MarketNewsItem {
  headline: string;
  source: string;
  date: string;
  category: string;
  url?: string;
}

export interface WorkspaceData {
  user: AuthUser;
  organizations: Organization[];
  snapshots: Record<string, FinancialSnapshot[]>;
  consultations: AiConsultation[];
  candidates: HrCandidate[];
  departments: Department[];
  employees: Employee[];
  cashFlowEntries: CashFlowEntry[];
  invoices: InvoiceRecord[];
  auditLogs: AuditLogEntry[];
  approvals: ApprovalRequest[];
  agendaItems: CeoAgendaItem[];
  storageMode: 'supabase' | 'local';
}

export interface AdminOrgSummary extends Organization {
  owner_email: string;
  snapshot_count: number;
  consultation_count: number;
  candidate_count: number;
  latest_liquidity: number;
}
