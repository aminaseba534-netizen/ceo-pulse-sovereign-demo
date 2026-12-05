import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  Briefcase,
  Building2,
  Check,
  Clock,
  Code2,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AdminCommandCenter } from './components/AdminCommandCenter';
import { AiAdvisorPanel } from './components/AiAdvisorPanel';
import { ApprovalsWidget } from './components/ApprovalsWidget';
import { AuditGovernancePanel } from './components/AuditGovernancePanel';
import { AuthPortal } from './components/AuthPortal';
import { BlueprintsPanel } from './components/BlueprintsPanel';
import { CashFlowInvoicesPanel } from './components/CashFlowInvoicesPanel';
import { DailyReportModal } from './components/DailyReportModal';
import { ExcelImportPanel } from './components/ExcelImportPanel';
import { ExecutivePrintReport } from './components/ExecutivePrintReport';
import { FinancialCharts } from './components/FinancialCharts';
import { LoginSummaryToast } from './components/LoginSummaryToast';
import { MarketNewsTicker } from './components/MarketNewsTicker';
import { MetricsEditorModal } from './components/MetricsEditorModal';
import { NotificationCenterDrawer } from './components/NotificationCenterDrawer';
import {
  OfflineIndicator,
  PWAInstallButton,
  SmartInstallBanner,
} from './components/PWAInstallButton';
import { PrivacyPinModal } from './components/PrivacyPinModal';
import { RecruitmentPanel } from './components/RecruitmentPanel';
import { TrialLockScreen } from './components/TrialLockScreen';
import { VitalityScoreCard } from './components/VitalityScoreCard';
import { WhatIfSimulator } from './components/WhatIfSimulator';
import { WorkforcePanel } from './components/WorkforcePanel';
import { convertCurrency, formatFullMoney, formatMoney, translations } from './i18n';
import { exportFullAccountingCsv } from './lib/csvExport';
import { computeDailyReportSummary, evaluateExecutiveRisks } from './lib/riskEngine';
import {
  createGuestDemoWorkspace,
  GUEST_DEMO_TOKEN,
  isGuestDemoToken,
} from './lib/guestDemoData';
import {
  ensureUserOrganizationInSupabase,
  getSupabaseClient,
  initSupabaseClient,
  isSuperAdminEmail,
  SUPPORT_EMAIL,
} from './lib/supabase';
import {
  AiConsultation,
  ApprovalCategory,
  ApprovalRequest,
  AuthUser,
  CashFlowEntry,
  CeoAgendaCategory,
  CeoAgendaItem,
  CurrencyCode,
  Department,
  Employee,
  FinancialSnapshot,
  HrCandidate,
  InvoiceRecord,
  LanguageCode,
  Organization,
  TeamRole,
  WorkspaceData,
} from './types';

type TabId =
  | 'overview'
  | 'cashflow'
  | 'workforce'
  | 'simulator'
  | 'governance'
  | 'import'
  | 'advisor'
  | 'talent'
  | 'admin'
  | 'blueprints';

const CURRENCIES: CurrencyCode[] = ['SAR', 'USD', 'EUR', 'DZD'];
const LANG_STORAGE_KEY = 'ceo_pulse_lang';
const LOCAL_TOKEN_STORAGE_KEY = 'ceo_pulse_local_token';

const ROLE_ALLOWED_TABS: Record<TeamRole, TabId[]> = {
  general_manager: [
    'overview',
    'cashflow',
    'workforce',
    'simulator',
    'governance',
    'import',
    'advisor',
    'talent',
    'blueprints',
  ],
  accountant: ['cashflow', 'import', 'blueprints'],
  hr: ['workforce', 'talent', 'blueprints'],
};

export default function App() {
  const [lang, setLang] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'ar' || saved === 'fr' || saved === 'en') return saved;
    } catch {
      // Ignore storage access error
    }
    return 'ar';
  });
  const [configLoaded, setConfigLoaded] = useState(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>('SAR');
  const [activeTab, setActiveTab] = useState<TabId>(() =>
    window.location.pathname === '/admin' ? 'admin' : 'overview'
  );
  const [modalMode, setModalMode] = useState<'edit' | 'new-company' | null>(null);

  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState('');
  const [savingTarget, setSavingTarget] = useState(false);

  const [privacyBlurred, setPrivacyBlurred] = useState(false);
  const [privacyPinConfigured, setPrivacyPinConfigured] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(null);

  const [showNotifCenter, setShowNotifCenter] = useState(false);
  const [showDailyReport, setShowDailyReport] = useState(false);
  const [dailyReportOpened, setDailyReportOpened] = useState(false);
  const [showLoginToast, setShowLoginToast] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  const tokenRef = useRef<string | null>(null);
  const authUserRef = useRef<AuthUser | null>(null);
  const selectedOrgIdRef = useRef<string>('');
  const toastShownForSessionRef = useRef<string | null>(null);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  useEffect(() => {
    selectedOrgIdRef.current = selectedOrgId;
  }, [selectedOrgId]);

  const t = translations[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage error
    }
  }, [lang]);

  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname === '/admin' && authUser?.is_super_admin) {
        setActiveTab('admin');
      } else if (window.location.pathname === '/' && activeTab === 'admin') {
        setActiveTab('overview');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [authUser?.is_super_admin, activeTab]);

  const authedFetch = useCallback(async (url: string, init: RequestInit = {}): Promise<Response> => {
    if (isGuestDemoToken(tokenRef.current)) {
      const jsonOk = (payload: unknown) =>
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      const method = (init.method || 'GET').toUpperCase();
      let parsedBody: Record<string, unknown> = {};
      if (typeof init.body === 'string') {
        try {
          parsedBody = JSON.parse(init.body) as Record<string, unknown>;
        } catch {
          parsedBody = {};
        }
      }

      if (url === '/api/ai') {
        return jsonOk({ unavailable: true, headlines: [] });
      }
      if (url === '/api/approvals' && method === 'POST') {
        const approval: ApprovalRequest = {
          id: `guest-app-${Date.now()}`,
          org_id: String(parsedBody.org_id || selectedOrgIdRef.current),
          requested_by_email: 'guest@ceopulse.app',
          requester_role: 'general_manager',
          title: String(parsedBody.title || 'Request'),
          category: (parsedBody.category as ApprovalCategory) || 'expense',
          amount: Number(parsedBody.amount) || 0,
          notes: String(parsedBody.notes || ''),
          status: 'pending',
          reviewed_by_email: null,
          reviewed_at: null,
          created_at: new Date().toISOString(),
        };
        setWorkspace((prev) =>
          prev ? { ...prev, approvals: [approval, ...prev.approvals] } : prev
        );
        return jsonOk({ approval });
      }
      if (url.startsWith('/api/approvals/') && method === 'PATCH') {
        const targetId = decodeURIComponent(url.replace('/api/approvals/', ''));
        const nextStatus = parsedBody.status === 'rejected' ? 'rejected' : 'approved';
        let updated: ApprovalRequest | null = null;
        setWorkspace((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            approvals: prev.approvals.map((a) => {
              if (a.id !== targetId) return a;
              updated = {
                ...a,
                status: nextStatus,
                reviewed_by_email: 'guest@ceopulse.app',
                reviewed_at: new Date().toISOString(),
              };
              return updated;
            }),
          };
        });
        return jsonOk({ approval: updated });
      }
      if (url === '/api/agenda' && method === 'POST') {
        const item: CeoAgendaItem = {
          id: `guest-ag-${Date.now()}`,
          org_id: String(parsedBody.org_id || selectedOrgIdRef.current),
          title: String(parsedBody.title || ''),
          category: (parsedBody.category as CeoAgendaCategory) || 'meeting',
          due_time: String(parsedBody.due_time || '14:00'),
          priority: parsedBody.priority === 'high' ? 'high' : 'normal',
          completed: false,
          created_by_email: 'guest@ceopulse.app',
          created_at: new Date().toISOString(),
        };
        setWorkspace((prev) =>
          prev ? { ...prev, agendaItems: [item, ...prev.agendaItems] } : prev
        );
        return jsonOk({ item });
      }
      if (url.startsWith('/api/agenda/') && method === 'PATCH') {
        const targetId = decodeURIComponent(url.replace('/api/agenda/', ''));
        let updatedItem: CeoAgendaItem | null = null;
        setWorkspace((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            agendaItems: prev.agendaItems.map((it) => {
              if (it.id !== targetId) return it;
              updatedItem = { ...it, completed: Boolean(parsedBody.completed) };
              return updatedItem;
            }),
          };
        });
        return jsonOk({ item: updatedItem });
      }
      if (url.startsWith('/api/agenda/') && method === 'DELETE') {
        const targetId = decodeURIComponent(url.replace('/api/agenda/', ''));
        setWorkspace((prev) =>
          prev
            ? { ...prev, agendaItems: prev.agendaItems.filter((it) => it.id !== targetId) }
            : prev
        );
        return jsonOk({ deleted: true });
      }
      return jsonOk({ guest: true });
    }

    const run = (tok: string | null) => {
      const headers = new Headers(init.headers || {});
      if (tok) headers.set('Authorization', `Bearer ${tok}`);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...init, headers });
    };

    let res = await run(tokenRef.current);
    if (res.status === 401) {
      const sb = getSupabaseClient();
      if (sb) {
        const { data } = await sb.auth.refreshSession();
        const nextTok = data.session?.access_token;
        if (nextTok) {
          tokenRef.current = nextTok;
          setToken(nextTok);
          res = await run(nextTok);
        }
      }
    }
    return res;
  }, []);

  const loadWorkspace = useCallback(async (authToken: string, preferredOrgId?: string) => {
    if (isGuestDemoToken(authToken)) {
      setLoadingWorkspace(false);
      return;
    }
    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      let activeTok = authToken;
      let [wsRes, privRes] = await Promise.all([
        fetch('/api/workspace', { headers: { Authorization: `Bearer ${activeTok}` } }),
        fetch('/api/privacy/status', { headers: { Authorization: `Bearer ${activeTok}` } }),
      ]);

      if (wsRes.status === 401) {
        const sb = getSupabaseClient();
        if (sb) {
          const { data: refreshed } = await sb.auth.refreshSession();
          if (refreshed.session?.access_token) {
            activeTok = refreshed.session.access_token;
            tokenRef.current = activeTok;
            setToken(activeTok);
            [wsRes, privRes] = await Promise.all([
              fetch('/api/workspace', { headers: { Authorization: `Bearer ${activeTok}` } }),
              fetch('/api/privacy/status', { headers: { Authorization: `Bearer ${activeTok}` } }),
            ]);
          }
        }
      }

      if (wsRes.status === 401) {
        try {
          localStorage.removeItem(LOCAL_TOKEN_STORAGE_KEY);
        } catch {
          // ignore
        }
        tokenRef.current = null;
        setToken(null);
        setAuthUser(null);
        setLoadingWorkspace(false);
        return;
      }

      const data = (await wsRes.json()) as WorkspaceData & { error?: string };
      if (!wsRes.ok) {
        setWorkspaceError(data.error || 'Failed to load workspace.');
        setLoadingWorkspace(false);
        return;
      }

      if (privRes.ok) {
        const privData = await privRes.json();
        setPrivacyPinConfigured(Boolean(privData.pinConfigured));
      }

      setWorkspace({
        ...data,
        departments: data.departments || [],
        employees: data.employees || [],
        cashFlowEntries: data.cashFlowEntries || [],
        invoices: data.invoices || [],
        auditLogs: data.auditLogs || [],
        approvals: data.approvals || [],
        agendaItems: data.agendaItems || [],
      });
      setAuthUser(data.user);

      const currentSelected = selectedOrgIdRef.current;
      const targetId =
        preferredOrgId ||
        (currentSelected && data.organizations.some((o) => o.id === currentSelected)
          ? currentSelected
          : data.organizations[0]?.id || '');
      setSelectedOrgId(targetId);

      const matchedOrg = data.organizations.find((o) => o.id === targetId);
      if (matchedOrg) {
        setDisplayCurrency(matchedOrg.currency);
      }
    } catch {
      setWorkspaceError('Unable to sync with enterprise server.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribeAuth: (() => void) | null = null;

    async function bootstrapSupabaseAndConfig() {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const urlErr =
          searchParams.get('error_description') ||
          hashParams.get('error_description') ||
          searchParams.get('error') ||
          hashParams.get('error');
        if (urlErr && active) {
          setOauthError(urlErr);
          window.history.replaceState({}, '', window.location.pathname);
        }

        const res = await fetch('/api/auth/config');
        const data = (await res.json()) as {
          supabaseConfigured?: boolean;
          supabaseUrl?: string | null;
          supabaseAnonKey?: string | null;
        };
        if (!active) return;

        setSupabaseConfigured(Boolean(data.supabaseConfigured));
        const sb = initSupabaseClient(data.supabaseUrl, data.supabaseAnonKey);

        if (sb) {
          const { data: sessionData } = await sb.auth.getSession();
          const initialSession = sessionData.session;
          if (active && initialSession?.access_token) {
            const accessToken = initialSession.access_token;
            const sbUser = initialSession.user;
            tokenRef.current = accessToken;
            setToken(accessToken);
            setAuthUser({
              id: sbUser.id,
              email: sbUser.email || '',
              full_name:
                (sbUser.user_metadata?.full_name as string | undefined) ||
                (sbUser.email ? sbUser.email.split('@')[0] : 'Executive'),
              is_super_admin: isSuperAdminEmail(sbUser.email),
            });
            await ensureUserOrganizationInSupabase(sbUser);
            await loadWorkspace(accessToken);
            if (
              window.location.hash.includes('access_token=') ||
              window.location.search.includes('code=')
            ) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          }

          const { data: authSub } = sb.auth.onAuthStateChange((event, session) => {
            if (!active) return;
            if (event === 'SIGNED_OUT') {
              if (isGuestDemoToken(tokenRef.current)) return;
              tokenRef.current = null;
              setToken(null);
              setAuthUser(null);
              setWorkspace(null);
              return;
            }
            if (session?.access_token && session.access_token !== tokenRef.current) {
              tokenRef.current = session.access_token;
              setToken(session.access_token);
              if (event === 'SIGNED_IN' || !authUserRef.current) {
                const sbUser = session.user;
                const accessTok = session.access_token;
                setAuthUser({
                  id: sbUser.id,
                  email: sbUser.email || '',
                  full_name:
                    (sbUser.user_metadata?.full_name as string | undefined) ||
                    (sbUser.email ? sbUser.email.split('@')[0] : 'Executive'),
                  is_super_admin: isSuperAdminEmail(sbUser.email),
                });
                void (async () => {
                  await ensureUserOrganizationInSupabase(sbUser);
                  if (active) {
                    await loadWorkspace(accessTok);
                  }
                })();
              }
            }
          });
          unsubscribeAuth = () => authSub.subscription.unsubscribe();
        } else {
          try {
            const savedLocalTok = localStorage.getItem(LOCAL_TOKEN_STORAGE_KEY);
            if (savedLocalTok && active) {
              tokenRef.current = savedLocalTok;
              setToken(savedLocalTok);
              await loadWorkspace(savedLocalTok);
            }
          } catch {
            // ignore storage errors
          }
        }
      } catch {
        // Fallback to local config state when unreachable
      } finally {
        if (active) setConfigLoaded(true);
      }
    }

    void bootstrapSupabaseAndConfig();
    return () => {
      active = false;
      unsubscribeAuth?.();
    };
  }, [loadWorkspace]);

  useEffect(() => {
    if (workspace?.storageMode !== 'supabase' || !selectedOrgId || !token) return;
    const sb = getSupabaseClient();
    if (!sb) return;

    const channel = sb
      .channel(`snapshots-${selectedOrgId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'financial_snapshots',
          filter: `org_id=eq.${selectedOrgId}`,
        },
        () => {
          void loadWorkspace(token, selectedOrgId);
        }
      )
      .subscribe();

    return () => {
      void sb.removeChannel(channel);
    };
  }, [workspace?.storageMode, selectedOrgId, token, loadWorkspace]);

  const handleAuthenticated = async (
    newToken: string,
    user: AuthUser,
    refreshToken?: string,
    preferredOrg?: { name?: string; industry?: string; currency?: string }
  ) => {
    tokenRef.current = newToken;
    setToken(newToken);
    setAuthUser(user);
    const sb = getSupabaseClient();
    if (sb) {
      if (refreshToken) {
        await sb.auth.setSession({ access_token: newToken, refresh_token: refreshToken });
        await ensureUserOrganizationInSupabase(
          {
            id: user.id,
            email: user.email,
            user_metadata: { full_name: user.full_name },
          },
          preferredOrg
        );
      } else {
        void sb.realtime.setAuth(newToken);
      }
    } else {
      try {
        localStorage.setItem(LOCAL_TOKEN_STORAGE_KEY, newToken);
      } catch {
        // ignore storage errors
      }
    }
    if (window.location.pathname === '/admin' && !user.is_super_admin) {
      window.history.replaceState({}, '', '/');
      setActiveTab('overview');
    }
    await loadWorkspace(newToken);
  };

  const handleEnterGuestDemo = () => {
    const guestWs = createGuestDemoWorkspace(lang);
    tokenRef.current = GUEST_DEMO_TOKEN;
    setToken(GUEST_DEMO_TOKEN);
    setAuthUser(guestWs.user);
    setWorkspace(guestWs);
    const firstOrg = guestWs.organizations[0];
    if (firstOrg) {
      setSelectedOrgId(firstOrg.id);
      setDisplayCurrency(firstOrg.currency);
    }
    setWorkspaceError(null);
    setPrivacyPinConfigured(true);
    setPrivacyBlurred(false);
    setActiveTab('overview');
    if (window.location.pathname === '/admin') {
      window.history.replaceState({}, '', '/');
    }
  };

  const handleSignOut = () => {
    const wasGuest = isGuestDemoToken(tokenRef.current);
    tokenRef.current = null;
    if (!wasGuest) {
      void getSupabaseClient()?.auth.signOut();
      try {
        localStorage.removeItem(LOCAL_TOKEN_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    }
    setToken(null);
    setAuthUser(null);
    setWorkspace(null);
    setPrivacyBlurred(false);
    setShowNotifCenter(false);
    setShowDailyReport(false);
    setDailyReportOpened(false);
    setShowLoginToast(false);
    toastShownForSessionRef.current = null;
    if (window.location.pathname === '/admin') {
      window.history.replaceState({}, '', '/');
    }
    setActiveTab('overview');
  };

  const activeOrg = useMemo(() => {
    if (!workspace || workspace.organizations.length === 0) return null;
    return (
      workspace.organizations.find((o) => o.id === selectedOrgId) ||
      workspace.organizations[0]
    );
  }, [workspace, selectedOrgId]);

  const isOwnerSuperAdmin = Boolean(
    authUser && (authUser.is_super_admin || isSuperAdminEmail(authUser.email))
  );

  const activeRole: TeamRole = activeOrg?.team_role || 'general_manager';
  const allowedTabs = useMemo(() => {
    const base = [...ROLE_ALLOWED_TABS[activeRole]];
    if (isOwnerSuperAdmin) base.push('admin');
    return base;
  }, [activeRole, isOwnerSuperAdmin]);

  useEffect(() => {
    if (!activeOrg) return;
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [activeOrg, allowedTabs, activeTab]);

  const switchTab = (tab: TabId) => {
    if (tab === 'admin' && !isOwnerSuperAdmin) return;
    if (!allowedTabs.includes(tab)) return;
    setActiveTab(tab);
    const targetPath = tab === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  };

  const handleTogglePrivacyShield = () => {
    if (!privacyBlurred) {
      setPrivacyBlurred(true);
    } else {
      setShowPrivacyModal(true);
    }
  };

  const patchLatestSnapshotInState = (orgId: string, updatedSnapshot?: FinancialSnapshot | null) => {
    if (!updatedSnapshot) return;
    setWorkspace((prev) => {
      if (!prev) return prev;
      const existing = prev.snapshots[orgId] || [];
      const foundIdx = existing.findIndex((s) => s.id === updatedSnapshot.id);
      const nextList =
        foundIdx >= 0
          ? existing.map((s) => (s.id === updatedSnapshot.id ? updatedSnapshot : s))
          : [...existing, updatedSnapshot];
      return {
        ...prev,
        snapshots: {
          ...prev.snapshots,
          [orgId]: nextList,
        },
      };
    });
  };

  const handleOrgUpdatedLocally = (updatedOrg: Organization) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        organizations: prev.organizations.map((o) => (o.id === updatedOrg.id ? updatedOrg : o)),
      };
    });
  };

  const handleQuickRoleChange = async (nextRole: TeamRole) => {
    if (!activeOrg || !token) return;
    if (isGuestDemoToken(token)) {
      handleOrgUpdatedLocally({ ...activeOrg, team_role: nextRole });
      return;
    }
    try {
      const res = await fetch('/api/org/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ org_id: activeOrg.id, team_role: nextRole }),
      });
      const data = await res.json();
      if (res.ok && data.organization) {
        handleOrgUpdatedLocally(data.organization);
      }
    } catch {
      // ignore transient error
    }
  };

  const handleSaveTarget = async () => {
    if (!activeOrg || !token) return;
    const numeric = Number(targetInput);
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    if (isGuestDemoToken(token)) {
      handleOrgUpdatedLocally({ ...activeOrg, monthly_revenue_target: numeric });
      setEditingTarget(false);
      return;
    }
    setSavingTarget(true);
    try {
      const res = await fetch('/api/org/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ org_id: activeOrg.id, monthly_revenue_target: numeric }),
      });
      const data = await res.json();
      if (res.ok && data.organization) {
        handleOrgUpdatedLocally(data.organization);
        setEditingTarget(false);
      }
    } finally {
      setSavingTarget(false);
    }
  };

  const orgSnapshots = useMemo(() => {
    if (!workspace || !activeOrg) return [];
    return workspace.snapshots[activeOrg.id] || [];
  }, [workspace, activeOrg]);

  const latestSnapshot = useMemo<FinancialSnapshot>(() => {
    if (orgSnapshots.length > 0) {
      return orgSnapshots[orgSnapshots.length - 1];
    }
    return {
      id: 'empty',
      org_id: activeOrg?.id || '',
      liquidity: 0,
      monthly_revenue: 0,
      net_profit: 0,
      burn_rate: 0,
      recorded_date: new Date().toISOString().slice(0, 10),
    };
  }, [orgSnapshots, activeOrg?.id]);

  // Early Warning Alert Radar computation
  const earlyWarnings = useMemo(() => {
    if (!workspace || !activeOrg) return { items: [] as string[], hasOverBudgetDept: false, hasOverdueInv: false };
    const alerts: string[] = [];
    const runway =
      latestSnapshot.burn_rate > 0 ? latestSnapshot.liquidity / latestSnapshot.burn_rate : null;
    if (runway !== null && runway < 3) {
      alerts.push(`${t.alertLowRunway} (${runway.toFixed(1)} ${t.monthsUnit})`);
    }

    const orgDepts = workspace.departments.filter((d) => d.org_id === activeOrg.id);
    const orgEmps = workspace.employees.filter(
      (e) => e.org_id === activeOrg.id && e.status === 'active'
    );
    const orgExpenses = workspace.cashFlowEntries.filter(
      (c) => c.org_id === activeOrg.id && c.type === 'expense'
    );

    const overBudgetDepts = orgDepts.filter((d) => {
      if (d.monthly_budget <= 0) return false;
      const payroll = orgEmps
        .filter((e) => e.department_id === d.id)
        .reduce((s, e) => s + e.monthly_salary, 0);
      const exp = orgExpenses
        .filter((c) => c.department_id === d.id)
        .reduce((s, c) => s + c.amount, 0);
      return (payroll + exp) / d.monthly_budget > 0.85;
    });
    if (overBudgetDepts.length > 0) {
      alerts.push(
        `${t.alertDeptBudget}: ${overBudgetDepts.map((d) => d.name).join(', ')}`
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    const overdueInvs = workspace.invoices.filter(
      (i) =>
        i.org_id === activeOrg.id &&
        (i.status === 'overdue' || (i.status !== 'paid' && i.due_date < today))
    );
    if (overdueInvs.length > 0) {
      alerts.push(`${t.alertOverdueInvoices} (${overdueInvs.length})`);
    }

    return {
      items: alerts,
      hasOverBudgetDept: overBudgetDepts.length > 0,
      hasOverdueInv: overdueInvs.length > 0,
    };
  }, [workspace, activeOrg, latestSnapshot, t]);

  const orgDepartments = useMemo(
    () => (workspace && activeOrg ? workspace.departments.filter((d) => d.org_id === activeOrg.id) : []),
    [workspace, activeOrg]
  );
  const orgEmployees = useMemo(
    () => (workspace && activeOrg ? workspace.employees.filter((e) => e.org_id === activeOrg.id) : []),
    [workspace, activeOrg]
  );
  const orgCashFlow = useMemo(
    () => (workspace && activeOrg ? workspace.cashFlowEntries.filter((c) => c.org_id === activeOrg.id) : []),
    [workspace, activeOrg]
  );
  const orgInvoices = useMemo(
    () => (workspace && activeOrg ? workspace.invoices.filter((i) => i.org_id === activeOrg.id) : []),
    [workspace, activeOrg]
  );
  const orgAgenda = useMemo(
    () => (workspace && activeOrg ? workspace.agendaItems.filter((a) => a.org_id === activeOrg.id) : []),
    [workspace, activeOrg]
  );

  const riskAlerts = useMemo(() => {
    if (!activeOrg) return [];
    return evaluateExecutiveRisks({
      org: activeOrg,
      displayCurrency,
      lang,
      latestSnapshot,
      departments: orgDepartments,
      employees: orgEmployees,
      cashFlowEntries: orgCashFlow,
      invoices: orgInvoices,
    });
  }, [activeOrg, displayCurrency, lang, latestSnapshot, orgDepartments, orgEmployees, orgCashFlow, orgInvoices]);

  const dailyReportSummary = useMemo(() => {
    if (!activeOrg) return null;
    return computeDailyReportSummary({
      org: activeOrg,
      displayCurrency,
      lang,
      latestSnapshot,
      cashFlowEntries: orgCashFlow,
      alerts: riskAlerts,
      agendaItems: orgAgenda,
    });
  }, [activeOrg, displayCurrency, lang, latestSnapshot, orgCashFlow, riskAlerts, orgAgenda]);

  const hasCustomFinancialHistory = useMemo(() => {
    if (!workspace || !activeOrg) return false;
    const orgAuditActions = workspace.auditLogs.filter((a) => a.org_id === activeOrg.id);
    const editedViaAudit = orgAuditActions.some((a) =>
      ['SNAPSHOT_RECORDED', 'EXCEL_IMPORTED', 'DEMO_DATA_RESET'].includes(a.action)
    );
    return editedViaAudit || orgCashFlow.length > 0 || orgEmployees.length > 0;
  }, [workspace, activeOrg, orgCashFlow.length, orgEmployees.length]);

  const isGuestDemo = isGuestDemoToken(token);

  const isDemoPreviewData = useMemo(() => {
    if (isGuestDemo || !activeOrg || hasCustomFinancialHistory) return false;
    if (orgSnapshots.length === 0) return true;
    if (orgSnapshots.length > 1) return false;
    const s = orgSnapshots[0];
    return (
      (s.liquidity === 2500000 &&
        s.monthly_revenue === 650000 &&
        s.net_profit === 185000 &&
        s.burn_rate === 310000) ||
      (s.liquidity === 1800000 &&
        s.monthly_revenue === 420000 &&
        s.net_profit === 110000 &&
        s.burn_rate === 230000) ||
      (s.liquidity === 3500000 &&
        s.monthly_revenue === 850000 &&
        s.net_profit === 240000 &&
        s.burn_rate === 390000)
    );
  }, [isGuestDemo, activeOrg, hasCustomFinancialHistory, orgSnapshots]);

  const handleResetDemoToZero = async () => {
    if (!activeOrg || !token || resettingDemo) return;
    if (isGuestDemo) {
      patchLatestSnapshotInState(activeOrg.id, {
        ...latestSnapshot,
        id: latestSnapshot.id || `guest-reset-${Date.now()}`,
        liquidity: 0,
        monthly_revenue: 0,
        net_profit: 0,
        burn_rate: 0,
        recorded_date: new Date().toISOString().slice(0, 10),
      });
      return;
    }
    setResettingDemo(true);
    try {
      const res = await authedFetch('/api/snapshots', {
        method: 'POST',
        body: JSON.stringify({
          org_id: activeOrg.id,
          currency: activeOrg.currency,
          liquidity: 0,
          monthly_revenue: 0,
          net_profit: 0,
          burn_rate: 0,
          recorded_date: new Date().toISOString().slice(0, 10),
          ...(latestSnapshot.id && latestSnapshot.id !== 'empty'
            ? { replace_snapshot_id: latestSnapshot.id }
            : {}),
        }),
      });
      if (res.ok) {
        await loadWorkspace(token, activeOrg.id);
      }
    } finally {
      setResettingDemo(false);
    }
  };

  const activeTrialDays = activeOrg?.trial_ends_at
    ? Math.ceil((Date.parse(activeOrg.trial_ends_at) - Date.now()) / (1000 * 60 * 60 * 24))
    : 7;
  const activeTrialExpired =
    Boolean(activeOrg) &&
    activeOrg?.subscription_status === 'trial' &&
    activeTrialDays <= 0;
  const activeOrgBlockedPrecheck =
    Boolean(activeOrg) &&
    (!activeOrg?.is_active ||
      activeOrg?.subscription_status === 'suspended' ||
      activeTrialExpired);

  useEffect(() => {
    if (!token || !authUser || !activeOrg || activeOrgBlockedPrecheck || !dailyReportSummary) return;
    const sessionKey = `${authUser.id}:${activeOrg.id}`;
    if (toastShownForSessionRef.current === sessionKey) return;
    toastShownForSessionRef.current = sessionKey;
    setShowLoginToast(true);
  }, [token, authUser, activeOrg, activeOrgBlockedPrecheck, dailyReportSummary]);

  if (!configLoaded) {
    return (
      <div className="min-h-screen bg-[#070B14] flex flex-col items-center justify-center gap-3 px-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
        <div className="font-display text-sm font-bold tracking-wide text-white">{t.brand}</div>
        <div className="text-xs text-slate-400">{t.initializingSession}</div>
      </div>
    );
  }

  if (!token || !authUser) {
    return (
      <AuthPortal
        lang={lang}
        onChangeLang={setLang}
        supabaseConfigured={supabaseConfigured}
        initialError={oauthError}
        onAuthenticated={handleAuthenticated}
        onGuestDemo={handleEnterGuestDemo}
      />
    );
  }

  const converted = activeOrg
    ? {
        liquidity: convertCurrency(latestSnapshot.liquidity, activeOrg.currency, displayCurrency),
        revenue: convertCurrency(latestSnapshot.monthly_revenue, activeOrg.currency, displayCurrency),
        profit: convertCurrency(latestSnapshot.net_profit, activeOrg.currency, displayCurrency),
        burn: convertCurrency(latestSnapshot.burn_rate, activeOrg.currency, displayCurrency),
        target: convertCurrency(
          activeOrg.monthly_revenue_target || 1000000,
          activeOrg.currency,
          displayCurrency
        ),
      }
    : { liquidity: 0, revenue: 0, profit: 0, burn: 0, target: 0 };

  const runwayMonths =
    latestSnapshot.burn_rate > 0
      ? latestSnapshot.liquidity / latestSnapshot.burn_rate
      : null;

  const netMarginPct =
    latestSnapshot.monthly_revenue > 0
      ? ((latestSnapshot.net_profit / latestSnapshot.monthly_revenue) * 100).toFixed(1)
      : '0.0';

  const nowDate = new Date();
  const daysInMonth = new Date(nowDate.getFullYear(), nowDate.getMonth() + 1, 0).getDate();
  const remainingDays = Math.max(1, daysInMonth - nowDate.getDate() + 1);
  const targetPct = converted.target > 0 ? (converted.revenue / converted.target) * 100 : 0;
  const remainingTargetRevenue = Math.max(0, converted.target - converted.revenue);
  const requiredDailyRunRate = remainingTargetRevenue / remainingDays;

  const healthState =
    runwayMonths === null || runwayMonths >= 9
      ? { label: t.healthyStatus, colorClass: 'text-emerald-400', Icon: ShieldCheck }
      : runwayMonths >= 4
      ? { label: t.cautionStatus, colorClass: 'text-amber-400', Icon: Activity }
      : { label: t.criticalStatus, colorClass: 'text-rose-400', Icon: ShieldAlert };

  const latestConsultation = workspace?.consultations.find(
    (c) => activeOrg && c.org_id === activeOrg.id
  );

  const topAiPriority = latestConsultation
    ? latestConsultation.directive.split('\n')[0].slice(0, 180)
    : lang === 'ar'
      ? 'مراقبة السيولة وتحقيق هدف الإيرادات اليومي'
      : lang === 'fr'
        ? 'Préserver les liquidités et accélérer le rythme quotidien des revenus'
        : 'Maintain liquidity buffer & accelerate daily revenue run-rate';

  const shareSummaryText = activeOrg
    ? `${activeOrg.name} — CEO-PULSE SOVEREIGN\n` +
      `${t.availableLiquidity}: ${formatFullMoney(converted.liquidity, displayCurrency)}\n` +
      `${t.monthlyRevenue}: ${formatFullMoney(converted.revenue, displayCurrency)} (${Math.round(targetPct)}% ${t.targetEditLabel})\n` +
      `${t.netProfit}: ${formatFullMoney(converted.profit, displayCurrency)}\n` +
      `${t.burnRate}: ${formatFullMoney(converted.burn, displayCurrency)}\n` +
      `${t.strategicRunway}: ${runwayMonths !== null ? `${runwayMonths.toFixed(1)} ${t.monthsUnit}` : t.unlimited}\n` +
      `${t.earlyWarningTitle}: ${earlyWarnings.items.length}\n` +
      `AI Priority: ${topAiPriority}`
    : '';

  const trialDaysRemaining = activeOrg?.trial_ends_at
    ? Math.ceil((Date.parse(activeOrg.trial_ends_at) - Date.now()) / (1000 * 60 * 60 * 24))
    : 7;

  const isTrialExpired =
    Boolean(activeOrg) &&
    activeOrg?.subscription_status === 'trial' &&
    trialDaysRemaining <= 0;

  const isOrgBlocked =
    Boolean(activeOrg) &&
    (!activeOrg?.is_active ||
      activeOrg?.subscription_status === 'suspended' ||
      isTrialExpired);

  const handleExportAccounting = () => {
    if (!activeOrg || !workspace) return;
    exportFullAccountingCsv({
      organization: activeOrg,
      displayCurrency,
      lang,
      cashFlowEntries: workspace.cashFlowEntries.filter((c) => c.org_id === activeOrg.id),
      invoices: workspace.invoices.filter((i) => i.org_id === activeOrg.id),
      departments: workspace.departments.filter((d) => d.org_id === activeOrg.id),
      employees: workspace.employees.filter((e) => e.org_id === activeOrg.id),
    });
  };

  const allTabsMeta: Array<{
    id: TabId;
    label: string;
    Icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'overview', label: t.navOverview, Icon: TrendingUp },
    { id: 'cashflow', label: t.navCashflow, Icon: Receipt },
    { id: 'workforce', label: t.navWorkforce, Icon: Briefcase },
    { id: 'simulator', label: t.navSimulator, Icon: Sliders },
    { id: 'governance', label: t.navGovernance, Icon: ShieldCheck },
    { id: 'advisor', label: t.navAdvisor, Icon: Bot },
    { id: 'talent', label: t.navTalent, Icon: Users },
    { id: 'import', label: t.navImport, Icon: FileSpreadsheet },
  ];

  const navItems = allTabsMeta.filter((item) => allowedTabs.includes(item.id));
  if (isOwnerSuperAdmin) {
    navItems.push({ id: 'admin', label: t.navAdmin, Icon: Crown });
  }

  const pendingAgendaCount = orgAgenda.filter((a) => !a.completed).length;
  const totalNotificationCount =
    riskAlerts.length + pendingAgendaCount + (dailyReportOpened ? 0 : 1);

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 pb-20 lg:pb-10">
      {/* Top Bar with Owner Crown Panel, Notification Bell, PDF Export & Morning WhatsApp Brief */}
      <header className="no-print sticky top-0 z-30 border-b border-white/8 bg-[#070B14]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              switchTab(allowedTabs[0] || 'overview');
            }}
            className="font-display text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            {t.brand}
          </a>

          <nav className="hidden lg:flex items-center gap-4 text-xs font-medium overflow-x-auto">
            {navItems
              .filter((item) => item.id !== 'admin')
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  className={`min-h-[40px] border-b-2 px-1 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === item.id
                      ? 'border-cyan-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isOwnerSuperAdmin && (
              <button
                type="button"
                onClick={() => switchTab('admin')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'admin'
                    ? 'border-[#D4AF37] bg-[#D4AF37] text-slate-950'
                    : 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37] hover:bg-[#D4AF37]/25'
                }`}
                title={t.ownerCrownBtn}
              >
                <Crown className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.ownerCrownBtn}</span>
              </button>
            )}

            {activeOrg && !isOrgBlocked && (
              <button
                type="button"
                onClick={() => setShowNotifCenter(true)}
                className="relative inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-slate-200 hover:bg-white/10 shrink-0"
                aria-label={t.notifBellLabel}
                title={t.notifBellLabel}
              >
                <Bell className="h-4 w-4 text-[#D4AF37]" />
                {totalNotificationCount > 0 && (
                  <span className="absolute -top-1.5 -end-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                    {totalNotificationCount > 99 ? '99+' : totalNotificationCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              disabled={!activeOrg}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40 whitespace-nowrap"
              title={t.exportPdf}
            >
              <Printer className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden xl:inline">{t.exportPdf}</span>
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareSummaryText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap"
              title={t.shareWhatsApp}
            >
              <Share2 className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{t.shareWhatsApp}</span>
            </a>

            <button
              type="button"
              onClick={() => setModalMode('edit')}
              disabled={!activeOrg || isOrgBlocked}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.updateMetrics}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Control Strip */}
      <div className="no-print border-b border-white/6 bg-[#0A0F1D]/80">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#070B14] px-2.5 py-1">
              <Building2 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <select
                value={activeOrg?.id || ''}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedOrgId(id);
                  const found = workspace?.organizations.find((o) => o.id === id);
                  if (found) setDisplayCurrency(found.currency);
                }}
                aria-label="Select Organization"
                className="min-h-[30px] bg-transparent text-xs font-medium text-white focus:outline-none"
              >
                {(workspace?.organizations || []).map((o) => (
                  <option key={o.id} value={o.id} className="bg-[#0D1322] text-white">
                    {o.name}
                  </option>
                ))}
              </select>
            </div>

            {activeOrg && activeOrg.subscription_status === 'trial' && activeOrg.is_active && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                  trialDaysRemaining <= 2
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                }`}
              >
                <Clock className="h-3 w-3" />
                <span>
                  {t.trialBadgeLabel}: {Math.max(0, trialDaysRemaining)} {t.daysLeftLabel}
                </span>
              </span>
            )}

            {activeOrg && activeOrg.subscription_status === 'active' && activeOrg.is_active && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                <span>{t.lifetimeActiveLabel}</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setModalMode('new-company')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-emerald-400" />
              <span>{t.addCompany}</span>
            </button>

            <div className="flex items-center rounded-lg border border-white/10 bg-[#070B14] p-0.5" dir="ltr">
              {CURRENCIES.map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setDisplayCurrency(cur)}
                  className={`min-h-[32px] rounded-md px-2 font-mono text-[11px] font-semibold transition-colors ${
                    displayCurrency === cur
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>

            {activeOrg && (
              <select
                value={activeRole}
                onChange={(e) => handleQuickRoleChange(e.target.value as TeamRole)}
                aria-label={t.teamRoleTitle}
                className="min-h-[38px] rounded-lg border border-white/10 bg-[#070B14] px-2.5 py-1 text-[11px] font-medium text-slate-200 focus:border-cyan-500 focus:outline-none"
              >
                <option value="general_manager">{t.roleGeneralManager}</option>
                <option value="accountant">{t.roleAccountant}</option>
                <option value="hr">{t.roleHr}</option>
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePrivacyShield}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                privacyBlurred
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              {privacyBlurred ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">
                {privacyBlurred ? t.unlockNumbers : t.privacyShieldOff}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportAccounting}
              disabled={!activeOrg}
              title={t.exportAccountingCsv}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{t.exportAccountingCsv}</span>
            </button>

            <PWAInstallButton lang={lang} />

            <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#070B14] p-0.5" dir="ltr">
              <Globe className="mx-1.5 h-3.5 w-3.5 text-cyan-400" />
              {(['ar', 'fr', 'en'] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`min-h-[32px] rounded-md px-2 text-[11px] font-semibold uppercase transition-colors ${
                    lang === code
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => switchTab('blueprints')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                activeTab === 'blueprints'
                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{t.navBlueprints}</span>
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap"
              title={t.signOut}
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Non-Intrusive Smart PWA Install Banner */}
      <SmartInstallBanner lang={lang} />

      {/* Printable PDF Summary (Print Only) */}
      {activeOrg && (
        <ExecutivePrintReport
          org={activeOrg}
          latestSnapshot={latestSnapshot}
          displayCurrency={displayCurrency}
          lang={lang}
          departments={workspace?.departments || []}
          employees={workspace?.employees || []}
          invoices={workspace?.invoices || []}
          latestConsultation={latestConsultation}
          alerts={earlyWarnings.items}
          targetPct={targetPct}
        />
      )}

      {/* Main Interactive Workspace */}
      <main className="no-print mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {workspaceError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
            {workspaceError}
          </div>
        )}

        {activeTab === 'admin' && isOwnerSuperAdmin ? (
          <AdminCommandCenter
            lang={lang}
            token={token}
            isSuperAdmin={isOwnerSuperAdmin}
            onOrgUpdated={() => loadWorkspace(token)}
          />
        ) : activeTab === 'blueprints' ? (
          <BlueprintsPanel lang={lang} token={token} />
        ) : loadingWorkspace && !workspace ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="sovereign-card h-32 rounded-2xl p-5" />
            ))}
          </div>
        ) : activeOrg ? (
          <>
            {isOrgBlocked ? (
              <TrialLockScreen lang={lang} org={activeOrg} ownerEmail={authUser.email} />
            ) : (
              <>
                <MarketNewsTicker orgId={activeOrg.id} lang={lang} authedFetch={authedFetch} />

                {isGuestDemo && (
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/35 bg-[#D4AF37]/15 text-[#D4AF37]">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-medium text-[#F3E09C]">
                        {t.guestBannerText}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-3.5 py-1.5 text-xs font-bold text-[#F3E09C] transition-colors hover:bg-[#D4AF37]/25 whitespace-nowrap"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{t.guestExitBtn}</span>
                    </button>
                  </div>
                )}

                {/* Demo Preview Data Indicator & One-Click Reset / Customize Controls */}
                {isDemoPreviewData && (
                  <div className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-300">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-medium text-amber-100">
                        {t.demoPreviewBanner}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setModalMode('edit')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>{t.customizeNumbersBtn}</span>
                      </button>
                      <button
                        type="button"
                        disabled={resettingDemo}
                        onClick={() => void handleResetDemoToZero()}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 disabled:opacity-50 whitespace-nowrap"
                      >
                        <RotateCcw className={`h-3.5 w-3.5 ${resettingDemo ? 'animate-spin' : ''}`} />
                        <span>{t.resetDemoZeroBtn}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Early Warning Alert Radar Banner */}
                {earlyWarnings.items.length > 0 && (
                  <div className="rounded-2xl border border-rose-500/45 bg-rose-950/30 p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="font-display text-xs font-bold uppercase tracking-wider text-rose-300">
                          {t.earlyWarningTitle}
                        </div>
                        <ul className="space-y-0.5 text-xs text-rose-100">
                          {earlyWarnings.items.map((msg, i) => (
                            <li key={i}>• {msg}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {earlyWarnings.hasOverdueInv && allowedTabs.includes('cashflow') && (
                        <button
                          type="button"
                          onClick={() => switchTab('cashflow')}
                          className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
                        >
                          {t.navCashflow}
                        </button>
                      )}
                      {earlyWarnings.hasOverBudgetDept && allowedTabs.includes('workforce') && (
                        <button
                          type="button"
                          onClick={() => switchTab('workforce')}
                          className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                        >
                          {t.navWorkforce}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'overview' && (
                  <div className="space-y-6">
                    {/* 5-Second Executive Health Summary Line */}
                    <section className="sovereign-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h1 className="font-display text-xl font-bold text-white text-balance">
                          {activeOrg.name}
                        </h1>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span>{activeOrg.industry}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activeOrg.subscription_tier.toUpperCase()}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {workspace?.storageMode === 'supabase'
                              ? t.storageLabelSupabase
                              : t.storageLabelLocal}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {t.profitMargin}:{' '}
                            <span
                              className={`font-mono text-slate-200 tabular-nums ${
                                privacyBlurred ? 'blur-sm select-none' : ''
                              }`}
                            >
                              {netMarginPct}%
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 text-xs font-semibold">
                        <healthState.Icon className={`h-4 w-4 ${healthState.colorClass}`} />
                        <span className={healthState.colorClass}>{healthState.label}</span>
                      </div>
                    </section>

                    {/* Live Monthly Revenue Target Progress Tracker */}
                    <section className="sovereign-card rounded-2xl p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Target className="h-4 w-4 text-cyan-400" />
                          <h2 className="font-display text-sm font-semibold text-white">
                            {t.targetTrackerTitle}
                          </h2>
                          {!editingTarget ? (
                            <button
                              type="button"
                              onClick={() => {
                                setTargetInput(String(activeOrg.monthly_revenue_target || 1000000));
                                setEditingTarget(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300 hover:text-white"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>{t.targetEditLabel}</span>
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={targetInput}
                                onChange={(e) => setTargetInput(e.target.value)}
                                className="w-32 rounded-lg border border-cyan-500/40 bg-[#070B14] px-2.5 py-1 font-mono text-xs text-white focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={savingTarget}
                                onClick={handleSaveTarget}
                                className="rounded-lg bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
                          <span className="text-slate-300">
                            <span className={privacyBlurred ? 'blur-sm select-none' : ''}>
                              {formatMoney(converted.revenue, displayCurrency, lang)} /{' '}
                              {formatMoney(converted.target, displayCurrency, lang)}
                            </span>{' '}
                            <span className="font-bold text-cyan-400">
                              ({Math.round(targetPct)}% {t.targetAchievedLabel})
                            </span>
                          </span>
                          <span className="text-slate-400">
                            {t.targetRemainingDays}:{' '}
                            <strong className="text-white">{remainingDays}</strong>
                          </span>
                          <span className="text-slate-400">
                            {t.targetDailyRunRate}:{' '}
                            <strong
                              className={`text-emerald-400 ${
                                privacyBlurred ? 'blur-sm select-none' : ''
                              }`}
                            >
                              {formatMoney(requiredDailyRunRate, displayCurrency, lang)}
                            </strong>
                          </span>
                        </div>
                      </div>

                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            targetPct >= 100
                              ? 'bg-emerald-400'
                              : targetPct >= 65
                              ? 'bg-cyan-400'
                              : 'bg-amber-400'
                          }`}
                          style={{ width: `${Math.min(100, Math.round(targetPct))}%` }}
                        />
                      </div>
                    </section>

                    {/* 4-Column 5-Second Rule KPI Grid */}
                    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="sovereign-card rounded-2xl p-5">
                        <div className="text-xs font-medium text-slate-400">{t.availableLiquidity}</div>
                        <div
                          className={`mt-2 font-mono text-2xl font-bold text-cyan-400 tabular-nums transition-all duration-200 ${
                            privacyBlurred ? 'blur-md select-none' : ''
                          }`}
                        >
                          {formatMoney(converted.liquidity, displayCurrency, lang)}
                        </div>
                        <div
                          className={`mt-1.5 font-mono text-[11px] text-slate-500 tabular-nums transition-all duration-200 ${
                            privacyBlurred ? 'blur-sm select-none' : ''
                          }`}
                        >
                          {formatFullMoney(converted.liquidity, displayCurrency)}
                        </div>
                      </div>

                      <div className="sovereign-card rounded-2xl p-5">
                        <div className="text-xs font-medium text-slate-400">{t.netProfit}</div>
                        <div
                          className={`mt-2 font-mono text-2xl font-bold tabular-nums transition-all duration-200 ${
                            converted.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          } ${privacyBlurred ? 'blur-md select-none' : ''}`}
                        >
                          {formatMoney(converted.profit, displayCurrency, lang)}
                        </div>
                        <div
                          className={`mt-1.5 font-mono text-[11px] text-slate-500 tabular-nums transition-all duration-200 ${
                            privacyBlurred ? 'blur-sm select-none' : ''
                          }`}
                        >
                          {netMarginPct}% {t.profitMargin}
                        </div>
                      </div>

                      <div className="sovereign-card rounded-2xl p-5">
                        <div className="text-xs font-medium text-slate-400">{t.burnRate}</div>
                        <div
                          className={`mt-2 font-mono text-2xl font-bold text-white tabular-nums transition-all duration-200 ${
                            privacyBlurred ? 'blur-md select-none' : ''
                          }`}
                        >
                          {formatMoney(converted.burn, displayCurrency, lang)}
                        </div>
                        <div
                          className={`mt-1.5 font-mono text-[11px] text-slate-500 tabular-nums transition-all duration-200 ${
                            privacyBlurred ? 'blur-sm select-none' : ''
                          }`}
                        >
                          {formatFullMoney(converted.burn, displayCurrency)}
                        </div>
                      </div>

                      <div className="sovereign-card rounded-2xl p-5">
                        <div className="text-xs font-medium text-slate-400">{t.strategicRunway}</div>
                        <div
                          className={`mt-2 font-mono text-2xl font-bold text-white tabular-nums transition-all duration-200 ${
                            privacyBlurred ? 'blur-md select-none' : ''
                          }`}
                        >
                          {runwayMonths !== null
                            ? `${runwayMonths.toFixed(1)} ${t.monthsUnit}`
                            : t.unlimited}
                        </div>
                        <div className="mt-1.5 text-[11px] text-slate-500">
                          {latestSnapshot.recorded_date}
                        </div>
                      </div>
                    </section>

                    {/* Company Vitality & Health Score Gauge */}
                    <VitalityScoreCard
                      lang={lang}
                      latestSnapshot={latestSnapshot}
                      departments={workspace?.departments.filter((d) => d.org_id === activeOrg.id) || []}
                      employees={workspace?.employees.filter((e) => e.org_id === activeOrg.id) || []}
                      cashFlowEntries={workspace?.cashFlowEntries.filter((c) => c.org_id === activeOrg.id) || []}
                      invoices={workspace?.invoices.filter((i) => i.org_id === activeOrg.id) || []}
                    />

                    {/* Chart.js Visualizations */}
                    <FinancialCharts
                      snapshots={orgSnapshots}
                      latest={latestSnapshot}
                      baseCurrency={activeOrg.currency}
                      displayCurrency={displayCurrency}
                      lang={lang}
                      privacyBlurred={privacyBlurred}
                    />

                    {/* One-Click Executive Approval Queue */}
                    <ApprovalsWidget
                      org={activeOrg}
                      displayCurrency={displayCurrency}
                      lang={lang}
                      approvals={workspace?.approvals.filter((a) => a.org_id === activeOrg.id) || []}
                      canDecide={activeRole === 'general_manager' || authUser.is_super_admin}
                      authedFetch={authedFetch}
                      onMutated={() => loadWorkspace(token, activeOrg.id)}
                      compact
                    />

                    {/* Latest Executive Directive Snapshot */}
                    <section className="sovereign-card rounded-2xl p-5 space-y-3">
                      <div className="flex items-center justify-between gap-4 border-b border-white/8 pb-3">
                        <h3 className="font-display text-sm font-semibold text-white">
                          {t.advisorTitle}
                        </h3>
                        <button
                          type="button"
                          onClick={() => switchTab('advisor')}
                          className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
                        >
                          {t.navAdvisor}
                        </button>
                      </div>
                      {latestConsultation ? (
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-slate-400">
                            {latestConsultation.prompt}
                          </p>
                          <div className="whitespace-pre-line text-sm leading-relaxed text-slate-100">
                            {latestConsultation.directive}
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">{t.noLogs}</p>
                      )}
                    </section>
                  </div>
                )}

                {activeTab === 'cashflow' && (
                  <div className="space-y-6">
                    <CashFlowInvoicesPanel
                      org={activeOrg}
                      departments={workspace?.departments || []}
                      cashFlowEntries={workspace?.cashFlowEntries || []}
                      invoices={workspace?.invoices || []}
                      displayCurrency={displayCurrency}
                      lang={lang}
                      token={token}
                      onExportCsv={handleExportAccounting}
                      onCashFlowAdded={(entry: CashFlowEntry, updatedSnap) => {
                        setWorkspace((prev) =>
                          prev
                            ? { ...prev, cashFlowEntries: [entry, ...prev.cashFlowEntries] }
                            : prev
                        );
                        patchLatestSnapshotInState(activeOrg.id, updatedSnap);
                      }}
                      onCashFlowDeleted={(id: string) =>
                        setWorkspace((prev) =>
                          prev
                            ? {
                                ...prev,
                                cashFlowEntries: prev.cashFlowEntries.filter((c) => c.id !== id),
                              }
                            : prev
                        )
                      }
                      onInvoiceAdded={(inv: InvoiceRecord) =>
                        setWorkspace((prev) =>
                          prev ? { ...prev, invoices: [...prev.invoices, inv] } : prev
                        )
                      }
                      onInvoiceUpdated={(inv: InvoiceRecord) =>
                        setWorkspace((prev) =>
                          prev
                            ? {
                                ...prev,
                                invoices: prev.invoices.map((i) => (i.id === inv.id ? inv : i)),
                              }
                            : prev
                        )
                      }
                      onInvoiceDeleted={(id: string) =>
                        setWorkspace((prev) =>
                          prev
                            ? { ...prev, invoices: prev.invoices.filter((i) => i.id !== id) }
                            : prev
                        )
                      }
                    />

                    <ApprovalsWidget
                      org={activeOrg}
                      displayCurrency={displayCurrency}
                      lang={lang}
                      approvals={workspace?.approvals.filter((a) => a.org_id === activeOrg.id) || []}
                      canDecide={activeRole === 'general_manager' || authUser.is_super_admin}
                      authedFetch={authedFetch}
                      onMutated={() => loadWorkspace(token, activeOrg.id)}
                      compact
                    />
                  </div>
                )}

                {activeTab === 'workforce' && (
                  <div className="space-y-6">
                    <WorkforcePanel
                      org={activeOrg}
                      departments={workspace?.departments || []}
                      employees={workspace?.employees || []}
                      cashFlowEntries={workspace?.cashFlowEntries || []}
                      displayCurrency={displayCurrency}
                      lang={lang}
                      token={token}
                      onDepartmentAdded={(dept: Department) =>
                        setWorkspace((prev) =>
                          prev ? { ...prev, departments: [...prev.departments, dept] } : prev
                        )
                      }
                      onDepartmentDeleted={(id: string) =>
                        setWorkspace((prev) =>
                          prev
                            ? {
                                ...prev,
                                departments: prev.departments.filter((d) => d.id !== id),
                                employees: prev.employees.map((e) =>
                                  e.department_id === id ? { ...e, department_id: null } : e
                                ),
                              }
                            : prev
                        )
                      }
                      onEmployeeAdded={(emp: Employee, updatedSnap) => {
                        setWorkspace((prev) =>
                          prev ? { ...prev, employees: [...prev.employees, emp] } : prev
                        );
                        patchLatestSnapshotInState(activeOrg.id, updatedSnap);
                      }}
                      onEmployeeDeleted={(id: string, updatedSnap) => {
                        setWorkspace((prev) =>
                          prev
                            ? {
                                ...prev,
                                employees: prev.employees.filter((e) => e.id !== id),
                              }
                            : prev
                        );
                        patchLatestSnapshotInState(activeOrg.id, updatedSnap);
                      }}
                      onRoleChanged={handleOrgUpdatedLocally}
                    />

                    <ApprovalsWidget
                      org={activeOrg}
                      displayCurrency={displayCurrency}
                      lang={lang}
                      approvals={workspace?.approvals.filter((a) => a.org_id === activeOrg.id) || []}
                      canDecide={activeRole === 'general_manager' || authUser.is_super_admin}
                      authedFetch={authedFetch}
                      onMutated={() => loadWorkspace(token, activeOrg.id)}
                      compact
                    />
                  </div>
                )}

                {activeTab === 'simulator' && (
                  <WhatIfSimulator
                    latest={latestSnapshot}
                    baseCurrency={activeOrg.currency}
                    displayCurrency={displayCurrency}
                    lang={lang}
                    privacyBlurred={privacyBlurred}
                  />
                )}

                {activeTab === 'governance' && (
                  <AuditGovernancePanel
                    org={activeOrg}
                    displayCurrency={displayCurrency}
                    lang={lang}
                    auditLogs={workspace?.auditLogs.filter((a) => a.org_id === activeOrg.id) || []}
                    approvals={workspace?.approvals.filter((a) => a.org_id === activeOrg.id) || []}
                    canDecide={activeRole === 'general_manager' || authUser.is_super_admin}
                    authedFetch={authedFetch}
                    onMutated={() => loadWorkspace(token, activeOrg.id)}
                  />
                )}

                {activeTab === 'import' && (
                  <ExcelImportPanel
                    org={activeOrg}
                    lang={lang}
                    token={token}
                    onSnapshotImported={(snap) => {
                      if (isGuestDemo) {
                        patchLatestSnapshotInState(activeOrg.id, snap);
                      } else {
                        void loadWorkspace(token, activeOrg.id);
                      }
                    }}
                  />
                )}

                {activeTab === 'advisor' && (
                  <AiAdvisorPanel
                    org={activeOrg}
                    latestSnapshot={latestSnapshot}
                    displayCurrency={displayCurrency}
                    consultations={workspace?.consultations || []}
                    lang={lang}
                    token={token}
                    privacyBlurred={privacyBlurred}
                    onNewConsultation={(item: AiConsultation) =>
                      setWorkspace((prev) =>
                        prev
                          ? { ...prev, consultations: [item, ...prev.consultations] }
                          : prev
                      )
                    }
                  />
                )}

                {activeTab === 'talent' && (
                  <RecruitmentPanel
                    org={activeOrg}
                    candidates={workspace?.candidates || []}
                    lang={lang}
                    token={token}
                    onCandidateAdded={(cand: HrCandidate) =>
                      setWorkspace((prev) =>
                        prev
                          ? { ...prev, candidates: [cand, ...prev.candidates] }
                          : prev
                      )
                    }
                    onCandidateDeleted={(id: string) =>
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              candidates: prev.candidates.filter((c) => c.id !== id),
                            }
                          : prev
                      )
                    }
                  />
                )}
              </>
            )}
          </>
        ) : null}

        <footer className="border-t border-white/10 pt-5 pb-2 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
          <span>CEO-PULSE SOVEREIGN</span>
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="font-mono text-slate-300 hover:text-cyan-300 transition-colors"
          >
            {SUPPORT_EMAIL}
          </a>
        </footer>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="no-print fixed bottom-0 left-0 right-0 z-40 flex h-16 items-center justify-around overflow-x-auto border-t border-white/10 bg-[#070B14]/95 px-1 backdrop-blur-md pb-safe lg:hidden"
        aria-label="Mobile Navigation"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              className={`flex min-h-[48px] min-w-[60px] flex-col items-center justify-center gap-1 px-1.5 text-[10px] font-medium transition-colors ${
                active ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <item.Icon className="h-4 w-4" />
              <span className="truncate max-w-[64px]">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Offline Status Banner */}
      <OfflineIndicator lang={lang} />

      {/* Privacy Shield PIN / Biometric Unlock Modal */}
      {showPrivacyModal && (
        <PrivacyPinModal
          lang={lang}
          token={token}
          pinConfigured={privacyPinConfigured}
          onPinConfigured={() => setPrivacyPinConfigured(true)}
          onUnlocked={() => {
            setPrivacyBlurred(false);
            setShowPrivacyModal(false);
          }}
          onClose={() => setShowPrivacyModal(false)}
        />
      )}

      {/* Live Snapshot Editor / New Organization Modal */}
      {modalMode && activeOrg && (
        <MetricsEditorModal
          mode={modalMode}
          lang={lang}
          org={activeOrg}
          latestSnapshot={latestSnapshot}
          token={token}
          isDemoPreview={isDemoPreviewData}
          onClose={() => setModalMode(null)}
          onSaved={(newOrgId) => loadWorkspace(token, newOrgId)}
          onGuestSaveSnapshot={(snapshot, currency) => {
            if (currency !== activeOrg.currency) {
              handleOrgUpdatedLocally({ ...activeOrg, currency });
              setDisplayCurrency(currency);
            }
            patchLatestSnapshotInState(activeOrg.id, snapshot);
          }}
          onGuestCreateOrg={(newOrg, snapshot) => {
            setWorkspace((prev) =>
              prev
                ? {
                    ...prev,
                    organizations: [...prev.organizations, newOrg],
                    snapshots: { ...prev.snapshots, [newOrg.id]: [snapshot] },
                  }
                : prev
            );
            setSelectedOrgId(newOrg.id);
            setDisplayCurrency(newOrg.currency);
          }}
        />
      )}

      {/* Executive Notification Center Drawer */}
      {activeOrg && dailyReportSummary && (
        <NotificationCenterDrawer
          open={showNotifCenter}
          org={activeOrg}
          displayCurrency={displayCurrency}
          lang={lang}
          alerts={riskAlerts}
          dailyReport={dailyReportSummary}
          agendaItems={orgAgenda}
          authedFetch={authedFetch}
          onClose={() => setShowNotifCenter(false)}
          onOpenDailyReport={() => {
            setDailyReportOpened(true);
            setShowDailyReport(true);
          }}
          onNavigateTab={(tab) => switchTab(tab)}
          onAgendaAdded={(item: CeoAgendaItem) =>
            setWorkspace((prev) =>
              prev ? { ...prev, agendaItems: [item, ...prev.agendaItems] } : prev
            )
          }
          onAgendaUpdated={(item: CeoAgendaItem) =>
            setWorkspace((prev) =>
              prev
                ? {
                    ...prev,
                    agendaItems: prev.agendaItems.map((a) => (a.id === item.id ? item : a)),
                  }
                : prev
            )
          }
          onAgendaDeleted={(id: string) =>
            setWorkspace((prev) =>
              prev
                ? {
                    ...prev,
                    agendaItems: prev.agendaItems.filter((a) => a.id !== id),
                  }
                : prev
            )
          }
        />
      )}

      {/* Full Daily Executive Report Modal */}
      {showDailyReport && activeOrg && dailyReportSummary && (
        <DailyReportModal
          org={activeOrg}
          displayCurrency={displayCurrency}
          lang={lang}
          report={dailyReportSummary}
          alerts={riskAlerts}
          agendaItems={orgAgenda}
          onClose={() => setShowDailyReport(false)}
        />
      )}

      {/* Auto-Pop Login Summary Toast Notification */}
      {activeOrg && dailyReportSummary && !isOrgBlocked && (
        <LoginSummaryToast
          visible={showLoginToast}
          lang={lang}
          displayCurrency={displayCurrency}
          dailyReport={dailyReportSummary}
          onDismiss={() => setShowLoginToast(false)}
          onOpenNotificationCenter={() => setShowNotifCenter(true)}
        />
      )}
    </div>
  );
}
