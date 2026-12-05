-- CEO-PULSE SOVEREIGN :: Enterprise Multi-Tenant PostgreSQL + Supabase RLS Schema
-- Execute this script in the Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Organizations (Multi-Tenant Entities + 7-Day Trial & Target Settings)
CREATE TABLE IF NOT EXISTS public.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    owner_email TEXT DEFAULT '',
    name TEXT NOT NULL,
    industry TEXT NOT NULL DEFAULT 'Holding & Investments',
    currency TEXT NOT NULL DEFAULT 'SAR' CHECK (currency IN ('SAR', 'USD', 'EUR', 'DZD')),
    subscription_tier TEXT NOT NULL DEFAULT 'pro' CHECK (subscription_tier IN ('starter', 'pro', 'enterprise')),
    subscription_status TEXT NOT NULL DEFAULT 'trial' CHECK (subscription_status IN ('trial', 'active', 'suspended')),
    trial_ends_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
    monthly_revenue_target FLOAT8 NOT NULL DEFAULT 4000000,
    team_role TEXT NOT NULL DEFAULT 'general_manager' CHECK (team_role IN ('general_manager', 'accountant', 'hr')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safe migrations for existing organizations table
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS owner_email TEXT DEFAULT '';
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'trial';
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days');
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS monthly_revenue_target FLOAT8 NOT NULL DEFAULT 4000000;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS team_role TEXT NOT NULL DEFAULT 'general_manager';

-- 2. Financial Snapshots (Historical & Live Treasury Records)
CREATE TABLE IF NOT EXISTS public.financial_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    liquidity FLOAT8 NOT NULL DEFAULT 0,
    monthly_revenue FLOAT8 NOT NULL DEFAULT 0,
    net_profit FLOAT8 NOT NULL DEFAULT 0,
    burn_rate FLOAT8 NOT NULL DEFAULT 0,
    recorded_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. AI Strategic Consultations
CREATE TABLE IF NOT EXISTS public.ai_consultations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    prompt TEXT NOT NULL,
    directive TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. HR Candidate Screening Records
CREATE TABLE IF NOT EXISTS public.hr_candidates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    job_title TEXT NOT NULL,
    candidate_name TEXT NOT NULL,
    match_score INT NOT NULL CHECK (match_score >= 0 AND match_score <= 100),
    summary TEXT NOT NULL,
    whatsapp_invite TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Departments (Budget Governance & Heads)
CREATE TABLE IF NOT EXISTS public.departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    head_name TEXT NOT NULL,
    monthly_budget FLOAT8 NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Employees (Workforce Payroll & Performance Tracking)
CREATE TABLE IF NOT EXISTS public.employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    monthly_salary FLOAT8 NOT NULL DEFAULT 0,
    performance_score INT NOT NULL DEFAULT 85 CHECK (performance_score >= 1 AND performance_score <= 100),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'on_leave', 'inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Daily Cash Flow Ledger (Income / Expense linked to Departments)
CREATE TABLE IF NOT EXISTS public.cash_flow_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    vendor_or_source TEXT NOT NULL,
    amount FLOAT8 NOT NULL CHECK (amount >= 0),
    entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
    notes TEXT DEFAULT '',
    receipt_scanned BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Receivables & Payables (Customer Invoices & Supplier Debts)
CREATE TABLE IF NOT EXISTS public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    party_type TEXT NOT NULL CHECK (party_type IN ('receivable', 'payable')),
    party_name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    amount FLOAT8 NOT NULL CHECK (amount >= 0),
    due_date DATE NOT NULL DEFAULT CURRENT_DATE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('paid', 'pending', 'overdue')),
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Enterprise Audit Trail & Activity Log
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    user_email TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Executive Approval Queue (Expense & Budget Requests)
CREATE TABLE IF NOT EXISTS public.approval_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    requested_by_email TEXT NOT NULL,
    requester_role TEXT NOT NULL DEFAULT 'accountant',
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'expense' CHECK (category IN ('expense', 'budget', 'hiring')),
    amount FLOAT8 NOT NULL DEFAULT 0 CHECK (amount >= 0),
    notes TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by_email TEXT DEFAULT NULL,
    reviewed_at TIMESTAMPTZ DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. CEO Agenda & Executive Priorities
CREATE TABLE IF NOT EXISTS public.ceo_agenda_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'decision' CHECK (category IN ('meeting', 'contract', 'decision', 'gap')),
    due_time TEXT NOT NULL DEFAULT '10:00',
    priority TEXT NOT NULL DEFAULT 'high' CHECK (priority IN ('high', 'normal')),
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    created_by_email TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_orgs_owner ON public.organizations(owner_id);
CREATE INDEX IF NOT EXISTS idx_snapshots_org_date ON public.financial_snapshots(org_id, recorded_date DESC);
CREATE INDEX IF NOT EXISTS idx_consultations_org_created ON public.ai_consultations(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hr_candidates_org_created ON public.hr_candidates(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_departments_org ON public.departments(org_id);
CREATE INDEX IF NOT EXISTS idx_employees_org ON public.employees(org_id);
CREATE INDEX IF NOT EXISTS idx_cashflow_org_date ON public.cash_flow_entries(org_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_org_due ON public.invoices(org_id, due_date ASC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created ON public.audit_logs(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_approvals_org_status ON public.approval_requests(org_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agenda_org_created ON public.ceo_agenda_items(org_id, completed, created_at DESC);

-- Enable Strict Row Level Security (RLS) on all Multi-Tenant Tables
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_consultations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_flow_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ceo_agenda_items ENABLE ROW LEVEL SECURITY;

-- Policies: Each authenticated CEO accesses only their owned organizations and child records,
-- while your configured Super Admin (replace support@ceopulse.app with your VITE_SUPER_ADMIN_EMAIL) retains full oversight.
DROP POLICY IF EXISTS "org_owner_isolation" ON public.organizations;
CREATE POLICY "org_owner_isolation" ON public.organizations
    FOR ALL
    USING (
        auth.uid() = owner_id
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'support@ceopulse.app'
    )
    WITH CHECK (
        auth.uid() = owner_id
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'support@ceopulse.app'
    );

DROP POLICY IF EXISTS "snapshots_org_isolation" ON public.financial_snapshots;
CREATE POLICY "snapshots_org_isolation" ON public.financial_snapshots
    FOR ALL
    USING (
        EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = financial_snapshots.org_id AND o.owner_id = auth.uid())
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'support@ceopulse.app'
    )
    WITH CHECK (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = financial_snapshots.org_id AND o.owner_id = auth.uid()));

DROP POLICY IF EXISTS "consultations_org_isolation" ON public.ai_consultations;
CREATE POLICY "consultations_org_isolation" ON public.ai_consultations
    FOR ALL
    USING (
        EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = ai_consultations.org_id AND o.owner_id = auth.uid())
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'support@ceopulse.app'
    )
    WITH CHECK (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = ai_consultations.org_id AND o.owner_id = auth.uid()));

DROP POLICY IF EXISTS "candidates_org_isolation" ON public.hr_candidates;
CREATE POLICY "candidates_org_isolation" ON public.hr_candidates
    FOR ALL
    USING (
        EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = hr_candidates.org_id AND o.owner_id = auth.uid())
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'support@ceopulse.app'
    )
    WITH CHECK (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = hr_candidates.org_id AND o.owner_id = auth.uid()));

DROP POLICY IF EXISTS "departments_org_isolation" ON public.departments;
CREATE POLICY "departments_org_isolation" ON public.departments
    FOR ALL
    USING (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = departments.org_id AND o.owner_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = departments.org_id AND o.owner_id = auth.uid()));

DROP POLICY IF EXISTS "employees_org_isolation" ON public.employees;
CREATE POLICY "employees_org_isolation" ON public.employees
    FOR ALL
    USING (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = employees.org_id AND o.owner_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = employees.org_id AND o.owner_id = auth.uid()));

DROP POLICY IF EXISTS "cashflow_org_isolation" ON public.cash_flow_entries;
CREATE POLICY "cashflow_org_isolation" ON public.cash_flow_entries
    FOR ALL
    USING (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = cash_flow_entries.org_id AND o.owner_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = cash_flow_entries.org_id AND o.owner_id = auth.uid()));

DROP POLICY IF EXISTS "invoices_org_isolation" ON public.invoices;
CREATE POLICY "invoices_org_isolation" ON public.invoices
    FOR ALL
    USING (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = invoices.org_id AND o.owner_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = invoices.org_id AND o.owner_id = auth.uid()));

DROP POLICY IF EXISTS "audit_logs_org_isolation" ON public.audit_logs;
CREATE POLICY "audit_logs_org_isolation" ON public.audit_logs
    FOR ALL
    USING (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = audit_logs.org_id AND o.owner_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = audit_logs.org_id AND o.owner_id = auth.uid()));

DROP POLICY IF EXISTS "approvals_org_isolation" ON public.approval_requests;
CREATE POLICY "approvals_org_isolation" ON public.approval_requests
    FOR ALL
    USING (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = approval_requests.org_id AND o.owner_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = approval_requests.org_id AND o.owner_id = auth.uid()));

DROP POLICY IF EXISTS "agenda_items_org_isolation" ON public.ceo_agenda_items;
CREATE POLICY "agenda_items_org_isolation" ON public.ceo_agenda_items
    FOR ALL
    USING (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = ceo_agenda_items.org_id AND o.owner_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = ceo_agenda_items.org_id AND o.owner_id = auth.uid()));
