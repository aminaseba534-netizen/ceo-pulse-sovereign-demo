import { convertCurrency, formatFullMoney } from '../i18n';
import {
  CashFlowEntry,
  CeoAgendaItem,
  CurrencyCode,
  Department,
  Employee,
  ExecutiveRiskAlert,
  FinancialSnapshot,
  InvoiceRecord,
  LanguageCode,
  Organization,
} from '../types';

export interface DailyReportSummary {
  date: string;
  todayInflow: number;
  todayExpenses: number;
  todayNetCash: number;
  liquidity: number;
  monthlyRevenue: number;
  netProfit: number;
  burnRate: number;
  runwayMonths: number | null;
  criticalCount: number;
  warningCount: number;
  pendingAgendaCount: number;
  formattedText: string;
}

const MISSING_HEAD_TOKENS = new Set([
  '',
  'unassigned',
  'none',
  'n/a',
  'na',
  'tbd',
  '-',
  '—',
  'بدون',
  'غير محدد',
  'لا يوجد',
  'aucun',
  'non assigné',
]);

export function evaluateExecutiveRisks(params: {
  org: Organization;
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  latestSnapshot: FinancialSnapshot;
  departments: Department[];
  employees: Employee[];
  cashFlowEntries: CashFlowEntry[];
  invoices: InvoiceRecord[];
}): ExecutiveRiskAlert[] {
  const {
    org,
    displayCurrency,
    lang,
    latestSnapshot,
    departments,
    employees,
    cashFlowEntries,
    invoices,
  } = params;

  const alerts: ExecutiveRiskAlert[] = [];
  const today = new Date().toISOString().slice(0, 10);
  const fmt = (baseAmount: number) =>
    formatFullMoney(convertCurrency(baseAmount, org.currency, displayCurrency), displayCurrency);

  // 1a. Department budget > 85%
  for (const dept of departments) {
    if (dept.monthly_budget <= 0) continue;
    const deptPayroll = employees
      .filter((e) => e.department_id === dept.id && e.status === 'active')
      .reduce((s, e) => s + e.monthly_salary, 0);
    const deptExpenses = cashFlowEntries
      .filter((c) => c.department_id === dept.id && c.type === 'expense')
      .reduce((s, c) => s + c.amount, 0);
    const totalSpent = deptPayroll + deptExpenses;
    const pct = (totalSpent / dept.monthly_budget) * 100;

    if (pct > 85) {
      const title =
        lang === 'ar'
          ? `تجاوز ميزانية قسم ${dept.name} (${Math.round(pct)}%)`
          : lang === 'fr'
            ? `Dépassement budget : ${dept.name} (${Math.round(pct)}%)`
            : `Department Budget Violation: ${dept.name} (${Math.round(pct)}%)`;
      const detail =
        lang === 'ar'
          ? `المصروف الفعلي ${fmt(totalSpent)} من أصل الميزانية الشهرية ${fmt(dept.monthly_budget)}.`
          : lang === 'fr'
            ? `Dépenses de ${fmt(totalSpent)} sur un budget mensuel de ${fmt(dept.monthly_budget)}.`
            : `Spent ${fmt(totalSpent)} against ${fmt(dept.monthly_budget)} monthly budget.`;
      alerts.push({
        id: `risk-dept-budget-${dept.id}`,
        severity: 'critical',
        category: 'budget',
        title,
        detail,
        whatsappText: `🚨 ${org.name}\n${title}\n${detail}`,
        targetTab: 'workforce',
      });
    }
  }

  // 1b. Single expense > 25% of monthly revenue
  if (latestSnapshot.monthly_revenue > 0) {
    const spikeThreshold = latestSnapshot.monthly_revenue * 0.25;
    const spikes = cashFlowEntries.filter((c) => c.type === 'expense' && c.amount > spikeThreshold);
    for (const spike of spikes.slice(0, 3)) {
      const sharePct = Math.round((spike.amount / latestSnapshot.monthly_revenue) * 100);
      const title =
        lang === 'ar'
          ? `مصروف ضخم مفرد (${sharePct}% من الإيراد الشهري): ${spike.vendor_or_source}`
          : lang === 'fr'
            ? `Dépense exceptionnelle (${sharePct}% du CA mensuel) : ${spike.vendor_or_source}`
            : `Single Expense Spike (${sharePct}% of Revenue): ${spike.vendor_or_source}`;
      const detail =
        lang === 'ar'
          ? `القيمة ${fmt(spike.amount)} بتاريخ ${spike.entry_date} تتجاوز حد 25% من الإيراد الشهري.`
          : lang === 'fr'
            ? `Montant de ${fmt(spike.amount)} le ${spike.entry_date} dépassant le seuil de 25% du revenu.`
            : `Amount ${fmt(spike.amount)} on ${spike.entry_date} exceeds 25% of monthly revenue.`;
      alerts.push({
        id: `risk-spike-${spike.id}`,
        severity: 'critical',
        category: 'expense_spike',
        title,
        detail,
        whatsappText: `🚨 ${org.name}\n${title}\n${detail}`,
        targetTab: 'cashflow',
      });
    }
  }

  // 2a. Cash runway < 3 months
  const runway =
    latestSnapshot.burn_rate > 0 ? latestSnapshot.liquidity / latestSnapshot.burn_rate : null;
  if (runway !== null && runway < 3) {
    const title =
      lang === 'ar'
        ? `خطر السيولة: المدرج النقدي ${runway.toFixed(1)} شهر فقط`
        : lang === 'fr'
          ? `Alerte Trésorerie : Autonomie de ${runway.toFixed(1)} mois seulement`
          : `Critical Runway Risk: Only ${runway.toFixed(1)} Months Remaining`;
    const detail =
      lang === 'ar'
        ? `السيولة المتاحة ${fmt(latestSnapshot.liquidity)} مقابل حرق شهري ${fmt(latestSnapshot.burn_rate)}.`
        : lang === 'fr'
          ? `Liquidités de ${fmt(latestSnapshot.liquidity)} face à un burn de ${fmt(latestSnapshot.burn_rate)}/mois.`
          : `Available liquidity ${fmt(latestSnapshot.liquidity)} vs monthly burn ${fmt(latestSnapshot.burn_rate)}.`;
    alerts.push({
      id: 'risk-low-runway',
      severity: 'critical',
      category: 'runway',
      title,
      detail,
      whatsappText: `🚨 ${org.name}\n${title}\n${detail}`,
      targetTab: 'overview',
    });
  }

  // 2b. Net profit negative
  if (latestSnapshot.net_profit < 0) {
    const title =
      lang === 'ar'
        ? `عجز في صافي الربح: ${fmt(latestSnapshot.net_profit)}`
        : lang === 'fr'
          ? `Résultat Net Négatif : ${fmt(latestSnapshot.net_profit)}`
          : `Negative Net Profit Alert: ${fmt(latestSnapshot.net_profit)}`;
    const detail =
      lang === 'ar'
        ? `المصاريف التشغيلية تتجاوز الإيراد الشهري (${fmt(latestSnapshot.monthly_revenue)}).`
        : lang === 'fr'
          ? `Les charges dépassent le chiffre d’affaires mensuel (${fmt(latestSnapshot.monthly_revenue)}).`
          : `Operating outflows exceed monthly revenue (${fmt(latestSnapshot.monthly_revenue)}).`;
    alerts.push({
      id: 'risk-negative-profit',
      severity: 'critical',
      category: 'profit',
      title,
      detail,
      whatsappText: `🚨 ${org.name}\n${title}\n${detail}`,
      targetTab: 'overview',
    });
  }

  // 3. Overdue customer invoices (plus overdue payables noted if present)
  const overdueReceivables = invoices.filter(
    (inv) =>
      inv.party_type === 'receivable' &&
      (inv.status === 'overdue' || (inv.status !== 'paid' && inv.due_date < today))
  );
  const overduePayables = invoices.filter(
    (inv) =>
      inv.party_type === 'payable' &&
      (inv.status === 'overdue' || (inv.status !== 'paid' && inv.due_date < today))
  );

  if (overdueReceivables.length > 0) {
    const totalOverdue = overdueReceivables.reduce((s, i) => s + i.amount, 0);
    const names = overdueReceivables.slice(0, 2).map((i) => i.party_name).join(', ');
    const title =
      lang === 'ar'
        ? `فواتير عملاء متأخرة السداد (${overdueReceivables.length})`
        : lang === 'fr'
          ? `Factures clients en retard (${overdueReceivables.length})`
          : `Overdue Customer Receivables (${overdueReceivables.length})`;
    const detail =
      lang === 'ar'
        ? `إجمالي المتأخرات ${fmt(totalOverdue)} — أبرزها: ${names}.`
        : lang === 'fr'
          ? `Total échu de ${fmt(totalOverdue)} — dont : ${names}.`
          : `Total overdue ${fmt(totalOverdue)} — including ${names}.`;
    alerts.push({
      id: 'risk-overdue-receivables',
      severity: 'critical',
      category: 'overdue_invoice',
      title,
      detail,
      whatsappText: `🚨 ${org.name}\n${title}\n${detail}`,
      targetTab: 'cashflow',
    });
  } else if (overduePayables.length > 0) {
    const totalPay = overduePayables.reduce((s, i) => s + i.amount, 0);
    const title =
      lang === 'ar'
        ? `التزامات موردين متأخرة (${overduePayables.length})`
        : lang === 'fr'
          ? `Dettes fournisseurs échues (${overduePayables.length})`
          : `Overdue Supplier Payables (${overduePayables.length})`;
    const detail =
      lang === 'ar'
        ? `مستحقات متأخرة بقيمة ${fmt(totalPay)} تتطلب الجدولة.`
        : lang === 'fr'
          ? `Montant dû de ${fmt(totalPay)} nécessitant règlement.`
          : `Total payable overdue ${fmt(totalPay)} requiring settlement.`;
    alerts.push({
      id: 'risk-overdue-payables',
      severity: 'critical',
      category: 'overdue_invoice',
      title,
      detail,
      whatsappText: `🚨 ${org.name}\n${title}\n${detail}`,
      targetTab: 'cashflow',
    });
  }

  // 4a. Department lacks a manager
  const headlessDepts = departments.filter((d) =>
    MISSING_HEAD_TOKENS.has((d.head_name || '').trim().toLowerCase())
  );
  for (const dept of headlessDepts) {
    const title =
      lang === 'ar'
        ? `نقص إداري: قسم "${dept.name}" بدون مدير معيّن`
        : lang === 'fr'
          ? `Poste vacant : "${dept.name}" sans responsable désigné`
          : `Structural Gap: "${dept.name}" Department Has No Manager`;
    const detail =
      lang === 'ar'
        ? `يرجى تعيين رئيس للقسم لضبط الرقابة على ميزانيته البالغة ${fmt(dept.monthly_budget)}.`
        : lang === 'fr'
          ? `Désignez un responsable pour superviser son budget de ${fmt(dept.monthly_budget)}.`
          : `Assign a department head to govern its ${fmt(dept.monthly_budget)} monthly budget.`;
    alerts.push({
      id: `warn-dept-head-${dept.id}`,
      severity: 'warning',
      category: 'dept_gap',
      title,
      detail,
      whatsappText: `⚠️ ${org.name}\n${title}\n${detail}`,
      targetTab: 'workforce',
    });
  }

  // 4b. Employee performance < 60%
  const lowPerfEmployees = employees.filter(
    (e) => e.status !== 'inactive' && e.performance_score < 60
  );
  for (const emp of lowPerfEmployees) {
    const title =
      lang === 'ar'
        ? `تراجع أداء موظف (${emp.performance_score}%): ${emp.name}`
        : lang === 'fr'
          ? `Performance faible (${emp.performance_score}%) : ${emp.name}`
          : `Low Employee Performance (${emp.performance_score}%): ${emp.name}`;
    const detail =
      lang === 'ar'
        ? `المسمى الوظيفي: ${emp.role} — الأداء أقل من معيار 60% ويتطلب مراجعة.`
        : lang === 'fr'
          ? `Poste : ${emp.role} — score inférieur au seuil de 60%, révision requise.`
          : `Role: ${emp.role} — performance is below the 60% executive threshold.`;
    alerts.push({
      id: `warn-emp-perf-${emp.id}`,
      severity: 'warning',
      category: 'performance',
      title,
      detail,
      whatsappText: `⚠️ ${org.name}\n${title}\n${detail}`,
      targetTab: 'workforce',
    });
  }

  return alerts;
}

export function computeDailyReportSummary(params: {
  org: Organization;
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  latestSnapshot: FinancialSnapshot;
  cashFlowEntries: CashFlowEntry[];
  alerts: ExecutiveRiskAlert[];
  agendaItems: CeoAgendaItem[];
}): DailyReportSummary {
  const {
    org,
    displayCurrency,
    lang,
    latestSnapshot,
    cashFlowEntries,
    alerts,
    agendaItems,
  } = params;

  const today = new Date().toISOString().slice(0, 10);
  const todayEntries = cashFlowEntries.filter((c) => c.entry_date === today);
  const todayInflowBase = todayEntries
    .filter((c) => c.type === 'income')
    .reduce((s, c) => s + c.amount, 0);
  const todayExpensesBase = todayEntries
    .filter((c) => c.type === 'expense')
    .reduce((s, c) => s + c.amount, 0);

  const conv = (v: number) => convertCurrency(v, org.currency, displayCurrency);
  const todayInflow = conv(todayInflowBase);
  const todayExpenses = conv(todayExpensesBase);
  const todayNetCash = todayInflow - todayExpenses;
  const liquidity = conv(latestSnapshot.liquidity);
  const monthlyRevenue = conv(latestSnapshot.monthly_revenue);
  const netProfit = conv(latestSnapshot.net_profit);
  const burnRate = conv(latestSnapshot.burn_rate);
  const runwayMonths =
    latestSnapshot.burn_rate > 0 ? latestSnapshot.liquidity / latestSnapshot.burn_rate : null;

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
  const warningCount = alerts.filter((a) => a.severity === 'warning').length;
  const pendingAgenda = agendaItems.filter((a) => !a.completed);

  const fmt = (val: number) => formatFullMoney(val, displayCurrency);
  const runwayLabel =
    runwayMonths !== null
      ? `${runwayMonths.toFixed(1)} ${lang === 'ar' ? 'شهر' : lang === 'fr' ? 'mois' : 'months'}`
      : lang === 'ar'
        ? 'غير محدود'
        : lang === 'fr'
          ? 'Illimitée'
          : 'Unlimited';

  const topRiskLine = alerts[0] ? alerts[0].title : lang === 'ar' ? 'لا توجد مخاطر حرجة' : lang === 'fr' ? 'Aucun risque critique' : 'No critical risks';

  const formattedText =
    lang === 'ar'
      ? `📊 التقرير التنفيذي اليومي — ${org.name} (${today})\n` +
        `• تدفقات الدخل اليوم: ${fmt(todayInflow)}\n` +
        `• مصاريف اليوم: ${fmt(todayExpenses)}\n` +
        `• صافي النقدية اليوم: ${fmt(todayNetCash)}\n` +
        `• السيولة المتاحة: ${fmt(liquidity)} | المدرج المالي: ${runwayLabel}\n` +
        `• المخاطر والإنذارات: ${criticalCount} حرج / ${warningCount} تنبيه (${topRiskLine})\n` +
        `• أولويات المدير المعلّقة: ${pendingAgenda.length}`
      : lang === 'fr'
        ? `📊 Rapport Exécutif Quotidien — ${org.name} (${today})\n` +
          `• Encaissements du jour : ${fmt(todayInflow)}\n` +
          `• Dépenses du jour : ${fmt(todayExpenses)}\n` +
          `• Flux net du jour : ${fmt(todayNetCash)}\n` +
          `• Liquidités : ${fmt(liquidity)} | Autonomie : ${runwayLabel}\n` +
          `• Alertes & Risques : ${criticalCount} critique(s) / ${warningCount} alerte(s) (${topRiskLine})\n` +
          `• Priorités PDG en attente : ${pendingAgenda.length}`
        : `📊 Daily Executive Report — ${org.name} (${today})\n` +
          `• Today Cash Inflow: ${fmt(todayInflow)}\n` +
          `• Today Expenses: ${fmt(todayExpenses)}\n` +
          `• Today Net Cash: ${fmt(todayNetCash)}\n` +
          `• Liquidity: ${fmt(liquidity)} | Runway: ${runwayLabel}\n` +
          `• Risk Alerts: ${criticalCount} critical / ${warningCount} warnings (${topRiskLine})\n` +
          `• Pending CEO Priorities: ${pendingAgenda.length}`;

  return {
    date: today,
    todayInflow,
    todayExpenses,
    todayNetCash,
    liquidity,
    monthlyRevenue,
    netProfit,
    burnRate,
    runwayMonths,
    criticalCount,
    warningCount,
    pendingAgendaCount: pendingAgenda.length,
    formattedText,
  };
}
