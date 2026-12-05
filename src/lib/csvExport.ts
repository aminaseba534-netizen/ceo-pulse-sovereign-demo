import {
  CashFlowEntry,
  CurrencyCode,
  Department,
  Employee,
  InvoiceRecord,
  LanguageCode,
  Organization,
} from '../types';
import { convertCurrency } from '../i18n';

interface AccountingExportParams {
  organization: Organization;
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  cashFlowEntries: CashFlowEntry[];
  invoices: InvoiceRecord[];
  departments: Department[];
  employees: Employee[];
}

function csvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe =
    typeof value === 'string' && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportFullAccountingCsv({
  organization,
  displayCurrency,
  lang,
  cashFlowEntries,
  invoices,
  departments,
  employees,
}: AccountingExportParams): void {
  const fx = (amount: number) =>
    Math.round(convertCurrency(amount, organization.currency, displayCurrency) * 100) / 100;

  const labels =
    lang === 'ar'
      ? {
          ledgerTitle: '=== سجل الحركة النقدية اليومية ===',
          ledgerHeaders: ['التاريخ', 'النوع', 'المورد / المصدر', 'القسم', `المبلغ (${displayCurrency})`, 'ملاحظات', 'ممسوحة ضوئياً'],
          invoicesTitle: '=== سجل الذمم المدينة والدائنة ===',
          invoicesHeaders: ['النوع', 'الجهة / العميل / المورد', 'تاريخ الاستحقاق', 'الحالة', `المبلغ (${displayCurrency})`, 'الهاتف', 'ملاحظات'],
          deptsTitle: '=== ميزانيات الأقسام والرواتب ===',
          deptsHeaders: ['القسم', 'رئيس القسم', `الميزانية الشهرية (${displayCurrency})`, `إجمالي الرواتب (${displayCurrency})`, `المصروف الفعلي (${displayCurrency})`],
          income: 'إيراد',
          expense: 'مصروف',
          receivable: 'مستحقات عملاء',
          payable: 'ذمم موردين',
          paid: 'مدفوع',
          pending: 'قيد الانتظار',
          overdue: 'متأخر',
          yes: 'نعم',
          no: 'لا',
          unassigned: 'عام',
        }
      : lang === 'fr'
        ? {
            ledgerTitle: '=== JOURNAL DE TRÉSORERIE QUOTIDIEN ===',
            ledgerHeaders: ['Date', 'Type', 'Fournisseur / Source', 'Département', `Montant (${displayCurrency})`, 'Notes', 'Reçu Scanné'],
            invoicesTitle: '=== CRÉANCES CLIENTS & DETTES FOURNISSEURS ===',
            invoicesHeaders: ['Type', 'Tiers', 'Échéance', 'Statut', `Montant (${displayCurrency})`, 'Téléphone', 'Notes'],
            deptsTitle: '=== BUDGETS DÉPARTEMENTS & MASSE SALARIALE ===',
            deptsHeaders: ['Département', 'Responsable', `Budget Mensuel (${displayCurrency})`, `Salaires Actifs (${displayCurrency})`, `Dépenses Journal (${displayCurrency})`],
            income: 'Recette',
            expense: 'Dépense',
            receivable: 'Créance Client',
            payable: 'Dette Fournisseur',
            paid: 'Payée',
            pending: 'En attente',
            overdue: 'En retard',
            yes: 'Oui',
            no: 'Non',
            unassigned: 'Général',
          }
        : {
            ledgerTitle: '=== DAILY CASH FLOW LEDGER ===',
            ledgerHeaders: ['Date', 'Type', 'Vendor / Source', 'Department', `Amount (${displayCurrency})`, 'Notes', 'Receipt Scanned'],
            invoicesTitle: '=== RECEIVABLES & PAYABLES ===',
            invoicesHeaders: ['Type', 'Customer / Supplier', 'Due Date', 'Status', `Amount (${displayCurrency})`, 'Phone', 'Notes'],
            deptsTitle: '=== DEPARTMENT BUDGETS & PAYROLL ===',
            deptsHeaders: ['Department', 'Head', `Monthly Budget (${displayCurrency})`, `Active Payroll (${displayCurrency})`, `Logged Expenses (${displayCurrency})`],
            income: 'Income',
            expense: 'Expense',
            receivable: 'Receivable',
            payable: 'Payable',
            paid: 'Paid',
            pending: 'Pending',
            overdue: 'Overdue',
            yes: 'Yes',
            no: 'No',
            unassigned: 'General',
          };

  const deptById = new Map(departments.map((d) => [d.id, d.name]));
  const lines: string[] = [];

  lines.push([csvCell(organization.name), csvCell(organization.industry), csvCell(new Date().toISOString().slice(0, 10))].join(','));
  lines.push('');

  lines.push(csvCell(labels.ledgerTitle));
  lines.push(labels.ledgerHeaders.map(csvCell).join(','));
  for (const row of cashFlowEntries) {
    lines.push(
      [
        row.entry_date,
        row.type === 'income' ? labels.income : labels.expense,
        row.vendor_or_source,
        row.department_id ? deptById.get(row.department_id) || labels.unassigned : labels.unassigned,
        fx(row.amount),
        row.notes || '',
        row.receipt_scanned ? labels.yes : labels.no,
      ]
        .map(csvCell)
        .join(',')
    );
  }
  lines.push('');

  lines.push(csvCell(labels.invoicesTitle));
  lines.push(labels.invoicesHeaders.map(csvCell).join(','));
  for (const inv of invoices) {
    const statusText =
      inv.status === 'paid' ? labels.paid : inv.status === 'overdue' ? labels.overdue : labels.pending;
    lines.push(
      [
        inv.party_type === 'receivable' ? labels.receivable : labels.payable,
        inv.party_name,
        inv.due_date,
        statusText,
        fx(inv.amount),
        inv.phone || '',
        inv.notes || '',
      ]
        .map(csvCell)
        .join(',')
    );
  }
  lines.push('');

  lines.push(csvCell(labels.deptsTitle));
  lines.push(labels.deptsHeaders.map(csvCell).join(','));
  for (const dept of departments) {
    const deptPayroll = employees
      .filter((e) => e.department_id === dept.id && e.status === 'active')
      .reduce((s, e) => s + e.monthly_salary, 0);
    const deptSpend = cashFlowEntries
      .filter((c) => c.department_id === dept.id && c.type === 'expense')
      .reduce((s, c) => s + c.amount, 0);
    lines.push(
      [dept.name, dept.head_name, fx(dept.monthly_budget), fx(deptPayroll), fx(deptSpend)]
        .map(csvCell)
        .join(',')
    );
  }

  const csvBody = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safeSlug = organization.name.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '-').slice(0, 40) || 'sovereign';
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeSlug}-accounting-audit-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
