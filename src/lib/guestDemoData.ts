import {
  AiConsultation,
  CurrencyCode,
  FinancialSnapshot,
  HrCandidate,
  LanguageCode,
  Organization,
  WorkspaceData,
} from '../types';
import { convertCurrency, formatMoney } from '../i18n';

export const GUEST_DEMO_TOKEN = 'guest-demo-sandbox';

export function isGuestDemoToken(token?: string | null): boolean {
  return token === GUEST_DEMO_TOKEN;
}

function isoDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86400_000);
  return d.toISOString().slice(0, 10);
}

function isoDaysFromNow(days: number): string {
  const d = new Date(Date.now() + days * 86400_000);
  return d.toISOString().slice(0, 10);
}

export function createGuestDemoWorkspace(lang: LanguageCode): WorkspaceData {
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const futureTrial = new Date(Date.now() + 30 * 86400_000).toISOString();

  const mainOrgId = 'guest-org-horizon';
  const subOrgId = 'guest-org-nexus';

  const organizations: Organization[] = [
    {
      id: mainOrgId,
      owner_id: 'guest-executive',
      name:
        lang === 'ar'
          ? 'مجموعة أفق السيادية القابضة'
          : lang === 'fr'
            ? 'Groupe Horizon Souverain'
            : 'Horizon Sovereign Holdings',
      industry:
        lang === 'ar'
          ? 'التقنية المالية والبنية السحابية'
          : lang === 'fr'
            ? 'FinTech & Infrastructure Cloud'
            : 'Enterprise FinTech & Cloud',
      currency: 'SAR',
      subscription_tier: 'enterprise',
      subscription_status: 'active',
      trial_ends_at: futureTrial,
      team_role: 'general_manager',
      monthly_revenue_target: 1450000,
      is_active: true,
      created_at: isoDaysAgo(180),
    },
    {
      id: subOrgId,
      owner_id: 'guest-executive',
      name:
        lang === 'ar'
          ? 'نيكسوس للخدمات اللوجستية الذكية'
          : lang === 'fr'
            ? 'Nexus Logistique Cloud'
            : 'Nexus Cloud Logistics',
      industry:
        lang === 'ar'
          ? 'سلاسل الإمداد الذكية'
          : lang === 'fr'
            ? 'Supply Chain & Logistique'
            : 'Smart Supply Chain',
      currency: 'USD',
      subscription_tier: 'pro',
      subscription_status: 'trial',
      trial_ends_at: isoDaysFromNow(7),
      team_role: 'general_manager',
      monthly_revenue_target: 520000,
      is_active: true,
      created_at: isoDaysAgo(90),
    },
  ];

  const snapshots: Record<string, FinancialSnapshot[]> = {
    [mainOrgId]: [
      {
        id: 'guest-snap-1',
        org_id: mainOrgId,
        liquidity: 3650000,
        monthly_revenue: 920000,
        net_profit: 215000,
        burn_rate: 475000,
        recorded_date: isoDaysAgo(120),
      },
      {
        id: 'guest-snap-2',
        org_id: mainOrgId,
        liquidity: 3940000,
        monthly_revenue: 1015000,
        net_profit: 268000,
        burn_rate: 488000,
        recorded_date: isoDaysAgo(90),
      },
      {
        id: 'guest-snap-3',
        org_id: mainOrgId,
        liquidity: 4210000,
        monthly_revenue: 1110000,
        net_profit: 318000,
        burn_rate: 495000,
        recorded_date: isoDaysAgo(60),
      },
      {
        id: 'guest-snap-4',
        org_id: mainOrgId,
        liquidity: 4520000,
        monthly_revenue: 1195000,
        net_profit: 365000,
        burn_rate: 510000,
        recorded_date: isoDaysAgo(30),
      },
      {
        id: 'guest-snap-5',
        org_id: mainOrgId,
        liquidity: 4850000,
        monthly_revenue: 1280000,
        net_profit: 415000,
        burn_rate: 520000,
        recorded_date: today,
      },
    ],
    [subOrgId]: [
      {
        id: 'guest-sub-snap-1',
        org_id: subOrgId,
        liquidity: 1420000,
        monthly_revenue: 395000,
        net_profit: 98000,
        burn_rate: 210000,
        recorded_date: isoDaysAgo(30),
      },
      {
        id: 'guest-sub-snap-2',
        org_id: subOrgId,
        liquidity: 1580000,
        monthly_revenue: 448000,
        net_profit: 132000,
        burn_rate: 218000,
        recorded_date: today,
      },
    ],
  };

  const deptEng = 'guest-dept-eng';
  const deptSales = 'guest-dept-sales';
  const deptOps = 'guest-dept-ops';

  const departments = [
    {
      id: deptEng,
      org_id: mainOrgId,
      name:
        lang === 'ar'
          ? 'الهندسة السحابية والذكاء الاصطناعي'
          : lang === 'fr'
            ? 'Ingénierie Cloud & IA'
            : 'Cloud Engineering & AI',
      head_name: lang === 'ar' ? 'م. طارق المنصور' : 'Tariq Al-Mansoor',
      monthly_budget: 210000,
      created_at: isoDaysAgo(160),
    },
    {
      id: deptSales,
      org_id: mainOrgId,
      name:
        lang === 'ar'
          ? 'النمو المؤسسي والمبيعات'
          : lang === 'fr'
            ? 'Croissance & Grands Comptes'
            : 'Enterprise Growth & Sales',
      head_name: lang === 'ar' ? 'سارة العتيبي' : 'Sarah Al-Otaibi',
      monthly_budget: 145000,
      created_at: isoDaysAgo(160),
    },
    {
      id: deptOps,
      org_id: mainOrgId,
      name:
        lang === 'ar'
          ? 'المالية والعمليات التنفيذية'
          : lang === 'fr'
            ? 'Finance & Opérations'
            : 'Finance & Operations',
      head_name: lang === 'ar' ? 'خالد الدوسري' : 'Khalid Al-Dosari',
      monthly_budget: 115000,
      created_at: isoDaysAgo(160),
    },
    {
      id: 'guest-dept-sub-1',
      org_id: subOrgId,
      name: lang === 'ar' ? 'تشغيل الأساطيل' : lang === 'fr' ? 'Opérations Flotte' : 'Fleet Operations',
      head_name: 'Omar Haddad',
      monthly_budget: 120000,
      created_at: isoDaysAgo(60),
    },
  ];

  const employees = [
    {
      id: 'guest-emp-1',
      org_id: mainOrgId,
      department_id: deptEng,
      name: lang === 'ar' ? 'م. طارق المنصور' : 'Tariq Al-Mansoor',
      role: 'VP of Engineering',
      monthly_salary: 46000,
      performance_score: 96,
      status: 'active' as const,
      created_at: isoDaysAgo(150),
    },
    {
      id: 'guest-emp-2',
      org_id: mainOrgId,
      department_id: deptEng,
      name: lang === 'ar' ? 'نورة القحطاني' : 'Noura Al-Qahtani',
      role: 'Principal AI Architect',
      monthly_salary: 38000,
      performance_score: 93,
      status: 'active' as const,
      created_at: isoDaysAgo(120),
    },
    {
      id: 'guest-emp-3',
      org_id: mainOrgId,
      department_id: deptSales,
      name: lang === 'ar' ? 'سارة العتيبي' : 'Sarah Al-Otaibi',
      role: 'Enterprise Sales Director',
      monthly_salary: 34000,
      performance_score: 91,
      status: 'active' as const,
      created_at: isoDaysAgo(110),
    },
    {
      id: 'guest-emp-4',
      org_id: mainOrgId,
      department_id: deptSales,
      name: lang === 'ar' ? 'يوسف الغامدي' : 'Youssef Al-Ghamdi',
      role: 'Key Account Lead',
      monthly_salary: 22000,
      performance_score: 64,
      status: 'active' as const,
      created_at: isoDaysAgo(90),
    },
    {
      id: 'guest-emp-5',
      org_id: mainOrgId,
      department_id: deptOps,
      name: lang === 'ar' ? 'خالد الدوسري' : 'Khalid Al-Dosari',
      role: 'Financial Controller',
      monthly_salary: 31000,
      performance_score: 89,
      status: 'active' as const,
      created_at: isoDaysAgo(140),
    },
  ];

  const cashFlowEntries = [
    {
      id: 'guest-cf-1',
      org_id: mainOrgId,
      department_id: deptSales,
      type: 'income' as const,
      vendor_or_source:
        lang === 'ar'
          ? 'عقد اشتراك سنوي — شركة النخبة للطاقة'
          : lang === 'fr'
            ? 'Licence Annuelle — Énergie Élite'
            : 'Annual Enterprise License — Elite Energy Co.',
      amount: 185000,
      entry_date: today,
      notes: 'Q4 Strategic Settlement',
      receipt_scanned: false,
      created_at: nowIso,
    },
    {
      id: 'guest-cf-2',
      org_id: mainOrgId,
      department_id: deptEng,
      type: 'expense' as const,
      vendor_or_source: 'Google Cloud Sovereign Cluster',
      amount: 42500,
      entry_date: today,
      notes: 'Production GPU & Database Nodes',
      receipt_scanned: true,
      created_at: nowIso,
    },
    {
      id: 'guest-cf-3',
      org_id: mainOrgId,
      department_id: deptSales,
      type: 'expense' as const,
      vendor_or_source:
        lang === 'ar'
          ? 'حملة استحواذ B2B — الربع الرابع'
          : lang === 'fr'
            ? 'Campagne Acquisition B2B Q4'
            : 'B2B Executive Summit & Acquisition',
      amount: 64000,
      entry_date: isoDaysAgo(3),
      notes: 'Partner Co-Marketing',
      receipt_scanned: false,
      created_at: isoDaysAgo(3),
    },
    {
      id: 'guest-cf-4',
      org_id: mainOrgId,
      department_id: deptOps,
      type: 'income' as const,
      vendor_or_source:
        lang === 'ar'
          ? 'تحصيل دفعة استشارات رقمية'
          : lang === 'fr'
            ? 'Encaissement Conseil Numérique'
            : 'Digital Advisory Retainer Settlement',
      amount: 142000,
      entry_date: isoDaysAgo(5),
      notes: 'Milestone #3 Verified',
      receipt_scanned: false,
      created_at: isoDaysAgo(5),
    },
  ];

  const invoices = [
    {
      id: 'guest-inv-1',
      org_id: mainOrgId,
      party_type: 'receivable' as const,
      party_name:
        lang === 'ar' ? 'مجموعة الخليج القابضة' : 'Gulf Sovereign Retail Group',
      phone: '+966500000101',
      amount: 245000,
      due_date: isoDaysAgo(6),
      status: 'overdue' as const,
      created_at: isoDaysAgo(36),
    },
    {
      id: 'guest-inv-2',
      org_id: mainOrgId,
      party_type: 'receivable' as const,
      party_name:
        lang === 'ar' ? 'شركة المدار الذكي' : 'Al-Madar Smart Telecom',
      phone: '+966500000202',
      amount: 310000,
      due_date: isoDaysFromNow(9),
      status: 'pending' as const,
      created_at: isoDaysAgo(14),
    },
    {
      id: 'guest-inv-3',
      org_id: mainOrgId,
      party_type: 'payable' as const,
      party_name: 'Cloud Security Audit Partners',
      phone: '+966500000303',
      amount: 68000,
      due_date: isoDaysFromNow(15),
      status: 'pending' as const,
      created_at: isoDaysAgo(10),
    },
    {
      id: 'guest-inv-4',
      org_id: mainOrgId,
      party_type: 'receivable' as const,
      party_name: 'Atlas Logistics Corp',
      phone: '+966500000404',
      amount: 195000,
      due_date: isoDaysAgo(12),
      status: 'paid' as const,
      created_at: isoDaysAgo(42),
    },
  ];

  const approvals = [
    {
      id: 'guest-app-1',
      org_id: mainOrgId,
      title:
        lang === 'ar'
          ? 'ترقية البنية التحتية السحابية (AI Cluster)'
          : lang === 'fr'
            ? 'Extension Cluster IA & Sauvegarde Souveraine'
            : 'Sovereign AI Compute Cluster Expansion',
      category: 'budget' as const,
      amount: 95000,
      requested_by_email: 'vp.eng@horizonsandbox.app',
      requester_role: 'general_manager' as const,
      status: 'pending' as const,
      notes:
        lang === 'ar'
          ? 'لتسريع معالجة عقود المؤسسات الكبرى وتقليل زمن الاستجابة 40%.'
          : lang === 'fr'
            ? 'Réduction de 40 % de la latence sur les contrats Grands Comptes.'
            : 'Cuts latency by 40% for tier-1 enterprise rollouts in Q1.',
      reviewed_by_email: null,
      reviewed_at: null,
      created_at: isoDaysAgo(1),
    },
    {
      id: 'guest-app-2',
      org_id: mainOrgId,
      title:
        lang === 'ar'
          ? 'تعيين مدير تطوير الأعمال الإقليمي'
          : lang === 'fr'
            ? 'Recrutement Directeur Expansion Régionale'
            : 'Regional Enterprise Expansion Lead Hire',
      category: 'hiring' as const,
      amount: 28000,
      requested_by_email: 'hr@horizonsandbox.app',
      requester_role: 'hr' as const,
      status: 'approved' as const,
      notes: 'Approved inside Q4 Enterprise Growth budget envelope.',
      reviewed_by_email: 'guest@ceopulse.app',
      reviewed_at: isoDaysAgo(2),
      created_at: isoDaysAgo(4),
    },
  ];

  const agendaItems = [
    {
      id: 'guest-ag-1',
      org_id: mainOrgId,
      title:
        lang === 'ar'
          ? 'اجتماع مجلس الإدارة — اعتماد خطة التوسع للربع القادم'
          : lang === 'fr'
            ? 'Conseil d’Administration — Validation Plan Q1'
            : 'Board Committee Review — Q1 Capital Allocation Plan',
      category: 'meeting' as const,
      due_time: '14:30',
      priority: 'high' as const,
      completed: false,
      created_at: nowIso,
    },
    {
      id: 'guest-ag-2',
      org_id: mainOrgId,
      title:
        lang === 'ar'
          ? 'تحصيل مستحقات مجموعة الخليج القابضة عبر متابعة المدير المالي'
          : lang === 'fr'
            ? 'Relance créance échue — Gulf Sovereign Retail Group'
            : 'Escalate overdue receivable with Gulf Sovereign Retail CFO',
      category: 'decision' as const,
      due_time: '16:00',
      priority: 'high' as const,
      completed: false,
      created_at: nowIso,
    },
    {
      id: 'guest-ag-3',
      org_id: mainOrgId,
      title:
        lang === 'ar'
          ? 'مراجعة توقيع اتفاقية الشراكة البنكية الموحدة'
          : lang === 'fr'
            ? 'Signature protocole d’alliance bancaire B2B'
            : 'Final legal sign-off on B2B Treasury Partnership MOU',
      category: 'contract' as const,
      due_time: '11:00',
      priority: 'normal' as const,
      completed: true,
      created_at: isoDaysAgo(1),
    },
  ];

  const auditLogs = [
    {
      id: 'guest-aud-1',
      org_id: mainOrgId,
      user_email: 'cfo@horizonsandbox.app',
      action: 'SNAPSHOT_RECORDED',
      details: 'Monthly treasury close verified: Liquidity 4,850,000 SAR · Margin 32.4%',
      created_at: isoDaysAgo(1),
    },
    {
      id: 'guest-aud-2',
      org_id: mainOrgId,
      user_email: 'treasury@horizonsandbox.app',
      action: 'CASHFLOW_LOGGED',
      details: 'Recorded Enterprise License inflow (+185,000 SAR)',
      created_at: nowIso,
    },
    {
      id: 'guest-aud-3',
      org_id: mainOrgId,
      user_email: 'guest@ceopulse.app',
      action: 'APPROVAL_GRANTED',
      details: 'Approved Regional Enterprise Expansion Lead Hire (28,000 SAR/mo)',
      created_at: isoDaysAgo(2),
    },
  ];

  const consultations: AiConsultation[] = [
    {
      id: 'guest-ai-1',
      org_id: mainOrgId,
      prompt:
        lang === 'ar'
          ? 'تقييم مسار السيولة وكيفية تسريع تحقيق مستهدف الإيرادات دون زيادة الحرق التشغيلي.'
          : lang === 'fr'
            ? 'Évaluer notre trajectoire de trésorerie et comment accélérer vers l’objectif sans augmenter le burn.'
            : 'Evaluate our liquidity trajectory and how to reach the monthly revenue target without raising burn.',
      directive:
        lang === 'ar'
          ? '1. تحصيل المستحقات المتأخرة فوراً (245,000 ر.س) لرفع رصيد السيولة إلى 5.09 مليون ر.س وتوسيع المدرج المالي إلى 9.8 أشهر.\n2. سد فجوة مستهدف الإيرادات المتبقية (170,000 ر.س) عبر تسريع إغلاق عقود قطاع المدار قبل نهاية الشهر.\n3. إبقاء ميزانية الهندسة السحابية ضمن حد 85% عبر ربط التوسعات الجديدة بعقود سنوية مدفوعة مسبقاً.'
          : lang === 'fr'
            ? '1. Recouvrer la créance échue (245 000 SAR) pour porter la trésorerie à 5,09 M SAR et étendre l’autonomie à 9,8 mois.\n2. Combler l’écart de 170 000 SAR sur l’objectif mensuel en accélérant le closing des renouvellements annuels.\n3. Plafonner les dépenses cloud à 85 % du budget en conditionnant toute extension à un prépaiement client.'
            : '1. Accelerate collection of the 245,000 SAR overdue receivable to lift cash reserves above 5.09M SAR (9.8-month runway).\n2. Close the remaining 170,000 SAR monthly target gap via upfront annual prepayments on pending Enterprise Growth deals.\n3. Gate the 95,000 SAR AI cluster expansion behind two signed Q1 enterprise renewals to keep burn growth under 4%.',
      engine: 'Gemini Sovereign Sandbox Engine',
      created_at: isoDaysAgo(1),
    },
  ];

  const candidates: HrCandidate[] = [
    {
      id: 'guest-cand-1',
      org_id: mainOrgId,
      job_title: 'Chief Operating Officer (COO)',
      candidate_name: lang === 'ar' ? 'م. ريم العبدالله' : 'Reem Al-Abdullah',
      match_score: 91,
      summary:
        lang === 'ar'
          ? 'توافق تنفيذي مرتفع (91%): خبرة 11 عاماً في قيادة التوسع المؤسسي وضبط الكفاءة التشغيلية في شركات التقنية المالية.'
          : lang === 'fr'
            ? 'Adéquation exécutive élevée (91 %) : 11 ans de pilotage opérationnel FinTech et amélioration des marges EBITDA.'
            : 'Strong executive fit (91%): 11 years scaling FinTech operations, multi-department P&L governance, and enterprise SLA execution.',
      whatsapp_invite:
        lang === 'ar'
          ? 'مرحباً ريم، يسر مكتب الرئيس التنفيذي في مجموعة أفق دعوتك لمقابلة تنفيذية نهائية لدور COO.'
          : lang === 'fr'
            ? 'Bonjour Reem, le bureau du PDG de Groupe Horizon souhaite planifier un entretien final pour le poste de COO.'
            : 'Hello Reem, the CEO Office at Horizon Sovereign Holdings would like to invite you to an executive interview for our COO role.',
      created_at: isoDaysAgo(3),
    },
  ];

  return {
    user: {
      id: 'guest-executive-preview',
      email: 'guest@ceopulse.app',
      full_name: lang === 'ar' ? 'معاينة الرئيس التنفيذي' : lang === 'fr' ? 'Aperçu Exécutif' : 'Executive Guest',
      is_super_admin: false,
    },
    organizations,
    snapshots,
    consultations,
    candidates,
    departments,
    employees,
    cashFlowEntries,
    invoices,
    auditLogs,
    approvals,
    agendaItems,
    storageMode: 'local',
  };
}

export function generateGuestAiDirective(params: {
  org: Organization;
  latestSnapshot: FinancialSnapshot;
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  prompt: string;
}): AiConsultation {
  const { org, latestSnapshot, displayCurrency, lang, prompt } = params;
  const runway =
    latestSnapshot.burn_rate > 0
      ? (latestSnapshot.liquidity / latestSnapshot.burn_rate).toFixed(1)
      : '∞';
  const convLiq = formatMoney(
    convertCurrency(latestSnapshot.liquidity, org.currency, displayCurrency),
    displayCurrency,
    lang
  );
  const convRev = formatMoney(
    convertCurrency(latestSnapshot.monthly_revenue, org.currency, displayCurrency),
    displayCurrency,
    lang
  );
  const convBurn = formatMoney(
    convertCurrency(latestSnapshot.burn_rate, org.currency, displayCurrency),
    displayCurrency,
    lang
  );
  const convProfit = formatMoney(
    convertCurrency(latestSnapshot.net_profit, org.currency, displayCurrency),
    displayCurrency,
    lang
  );
  const margin =
    latestSnapshot.monthly_revenue > 0
      ? ((latestSnapshot.net_profit / latestSnapshot.monthly_revenue) * 100).toFixed(1)
      : '0.0';

  const directive =
    lang === 'ar'
      ? `1. تحليل المركز المالي (${org.name}): السيولة الحالية ${convLiq} تمنح مدرجاً استراتيجياً قدره ${runway} شهر مع هامش ربح صافي ${margin}% (${convProfit}).\n2. التوصية المباشرة بشأن استفسارك («${prompt.slice(0, 64)}»): ربط أي توسع في المصروفات التشغيلية (${convBurn}) بتجاوز الإيراد الشهري (${convRev}) لنقطة العتبة المستهدفة بنسبة 10%.\n3. خطوة تنفيذية فورية: جدولة تحصيل المستحقات المتأخرة خلال 72 ساعة وتوجيه الفائض نحو احتياطي العائد السائل.`
      : lang === 'fr'
        ? `1. Position financière (${org.name}) : trésorerie de ${convLiq} offrant ${runway} mois d’autonomie et une marge nette de ${margin} % (${convProfit}).\n2. Recommandation ciblée sur votre demande (« ${prompt.slice(0, 64)} ») : conditionner toute hausse du burn (${convBurn}) à une progression confirmée des revenus mensuels (${convRev}).\n3. Action immédiate : sécuriser le recouvrement des créances échues sous 72 h et placer l’excédent en réserve de rendement liquide.`
        : `1. Treasury Baseline (${org.name}): Current liquidity of ${convLiq} provides ${runway} months of runway at a ${margin}% net margin (${convProfit}).\n2. Strategic Verdict on "${prompt.slice(0, 64)}": Benchmark every incremental burn commitment (${convBurn}/mo) against weekly collections vs. ${convRev} monthly revenue.\n3. Immediate Execution: Prioritize overdue receivable collection within 72 hours and allocate surplus cash into liquid yield reserves.`;

  return {
    id: `guest-ai-${Date.now()}`,
    org_id: org.id,
    prompt,
    directive,
    engine: 'Gemini Sovereign Sandbox Engine',
    created_at: new Date().toISOString(),
  };
}
