import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  MessageCircle,
  Plus,
  Receipt,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CashFlowEntry,
  CashFlowType,
  CurrencyCode,
  Department,
  FinancialSnapshot,
  InvoicePartyType,
  InvoiceRecord,
  InvoiceStatus,
  LanguageCode,
  Organization,
} from '../types';
import { convertCurrency, formatFullMoney, translations } from '../i18n';
import { isGuestDemoToken } from '../lib/guestDemoData';

interface Props {
  org: Organization;
  departments: Department[];
  cashFlowEntries: CashFlowEntry[];
  invoices: InvoiceRecord[];
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  token: string;
  onCashFlowAdded: (entry: CashFlowEntry, updatedSnapshot?: FinancialSnapshot | null) => void;
  onCashFlowDeleted: (id: string) => void;
  onInvoiceAdded: (inv: InvoiceRecord) => void;
  onInvoiceUpdated: (inv: InvoiceRecord) => void;
  onInvoiceDeleted: (id: string) => void;
  onExportCsv?: () => void;
}

export const CashFlowInvoicesPanel: React.FC<Props> = ({
  org,
  departments,
  cashFlowEntries,
  invoices,
  displayCurrency,
  lang,
  token,
  onCashFlowAdded,
  onCashFlowDeleted,
  onInvoiceAdded,
  onInvoiceUpdated,
  onInvoiceDeleted,
  onExportCsv,
}) => {
  const t = translations[lang];
  const today = new Date().toISOString().slice(0, 10);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const orgDepartments = useMemo(
    () => departments.filter((d) => d.org_id === org.id),
    [departments, org.id]
  );
  const orgCashFlow = useMemo(
    () => cashFlowEntries.filter((c) => c.org_id === org.id),
    [cashFlowEntries, org.id]
  );
  const orgInvoices = useMemo(
    () => invoices.filter((i) => i.org_id === org.id),
    [invoices, org.id]
  );

  const deptMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of orgDepartments) map.set(d.id, d.name);
    return map;
  }, [orgDepartments]);

  // Cash Flow State
  const [cfType, setCfType] = useState<CashFlowType>('expense');
  const [cfVendor, setCfVendor] = useState('');
  const [cfAmount, setCfAmount] = useState('');
  const [cfDate, setCfDate] = useState(today);
  const [cfDeptId, setCfDeptId] = useState('');
  const [cfNotes, setCfNotes] = useState('');
  const [receiptScanned, setReceiptScanned] = useState(false);
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [savingCf, setSavingCf] = useState(false);

  // Invoice State
  const [invPartyType, setInvPartyType] = useState<InvoicePartyType>('receivable');
  const [invPartyName, setInvPartyName] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invAmount, setInvAmount] = useState('');
  const [invDueDate, setInvDueDate] = useState(today);
  const [invStatus, setInvStatus] = useState<InvoiceStatus>('pending');
  const [savingInv, setSavingInv] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const handleReceiptSelected = async (file?: File) => {
    if (!file) return;
    setScanningReceipt(true);
    setScanMessage(null);
    setError(null);
    if (isGuestDemoToken(token)) {
      setCfType('expense');
      setCfVendor(
        file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 42) || 'Executive Cloud Receipt'
      );
      setCfAmount('14800');
      setCfDate(today);
      setCfDeptId(orgDepartments[0]?.id || '');
      setCfNotes(
        lang === 'ar'
          ? 'تم الاستخراج في وضع المعاينة'
          : lang === 'fr'
            ? 'Extrait en mode aperçu'
            : 'Extracted in Guest Preview'
      );
      setReceiptScanned(true);
      setScanMessage(t.scanReceiptSuccess);
      setScanningReceipt(false);
      return;
    }

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'scan-receipt',
          org_id: org.id,
          image_base64: base64,
          mime_type: file.type || 'image/jpeg',
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gemini Vision receipt scan failed.');
        return;
      }

      const ex = data.extracted as {
        vendor_name: string;
        total_amount: number;
        entry_date: string;
        department_id: string;
        type: CashFlowType;
        notes: string;
      };
      setCfType(ex.type === 'income' ? 'income' : 'expense');
      setCfVendor(ex.vendor_name || '');
      setCfAmount(ex.total_amount ? String(ex.total_amount) : '');
      setCfDate(ex.entry_date || today);
      setCfDeptId(ex.department_id || '');
      setCfNotes(ex.notes || '');
      setReceiptScanned(true);
      setScanMessage(t.scanReceiptSuccess);
    } catch {
      setError('Unable to scan receipt photo.');
    } finally {
      setScanningReceipt(false);
    }
  };

  const handleSaveCashFlow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfVendor.trim() || !(Number(cfAmount) > 0)) return;
    if (isGuestDemoToken(token)) {
      const entry: CashFlowEntry = {
        id: `guest-cf-${Date.now()}`,
        org_id: org.id,
        department_id: cfDeptId || null,
        type: cfType,
        vendor_or_source: cfVendor.trim(),
        amount: Number(cfAmount),
        entry_date: cfDate,
        notes: cfNotes.trim(),
        receipt_scanned: receiptScanned,
        created_at: new Date().toISOString(),
      };
      onCashFlowAdded(entry, null);
      setCfVendor('');
      setCfAmount('');
      setCfNotes('');
      setReceiptScanned(false);
      setScanMessage(null);
      return;
    }

    setSavingCf(true);
    setError(null);
    try {
      const res = await fetch('/api/cash-flow', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          org_id: org.id,
          department_id: cfDeptId || null,
          type: cfType,
          vendor_or_source: cfVendor.trim(),
          amount: Number(cfAmount),
          entry_date: cfDate,
          notes: cfNotes.trim(),
          receipt_scanned: receiptScanned,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to record cash flow entry.');
        return;
      }
      onCashFlowAdded(data.entry, data.updatedSnapshot);
      setCfVendor('');
      setCfAmount('');
      setCfNotes('');
      setReceiptScanned(false);
      setScanMessage(null);
    } catch {
      setError('Network error saving cash flow entry.');
    } finally {
      setSavingCf(false);
    }
  };

  const handleDeleteCashFlow = async (id: string) => {
    if (isGuestDemoToken(token)) {
      onCashFlowDeleted(id);
      return;
    }
    try {
      const res = await fetch(`/api/cash-flow/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) onCashFlowDeleted(id);
    } catch {
      setError('Failed to delete cash flow entry.');
    }
  };

  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invPartyName.trim() || !(Number(invAmount) > 0)) return;
    if (isGuestDemoToken(token)) {
      const inv: InvoiceRecord = {
        id: `guest-inv-${Date.now()}`,
        org_id: org.id,
        party_type: invPartyType,
        party_name: invPartyName.trim(),
        phone: invPhone.trim(),
        amount: Number(invAmount),
        due_date: invDueDate,
        status: invStatus,
        created_at: new Date().toISOString(),
      };
      onInvoiceAdded(inv);
      setInvPartyName('');
      setInvPhone('');
      setInvAmount('');
      return;
    }

    setSavingInv(true);
    setError(null);
    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          org_id: org.id,
          party_type: invPartyType,
          party_name: invPartyName.trim(),
          phone: invPhone.trim(),
          amount: Number(invAmount),
          due_date: invDueDate,
          status: invStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save invoice.');
        return;
      }
      onInvoiceAdded(data.invoice);
      setInvPartyName('');
      setInvPhone('');
      setInvAmount('');
    } catch {
      setError('Network error creating invoice.');
    } finally {
      setSavingInv(false);
    }
  };

  const handleInvoiceStatusChange = async (id: string, nextStatus: InvoiceStatus) => {
    if (isGuestDemoToken(token)) {
      const found = orgInvoices.find((i) => i.id === id);
      if (found) onInvoiceUpdated({ ...found, status: nextStatus });
      return;
    }
    try {
      const res = await fetch(`/api/invoices/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (res.ok && data.invoice) {
        onInvoiceUpdated(data.invoice);
      }
    } catch {
      setError('Failed to update invoice status.');
    }
  };

  const handleDeleteInvoice = async (id: string) => {
    if (isGuestDemoToken(token)) {
      onInvoiceDeleted(id);
      return;
    }
    try {
      const res = await fetch(`/api/invoices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) onInvoiceDeleted(id);
    } catch {
      setError('Failed to delete invoice.');
    }
  };

  const buildWhatsAppReminderHref = (inv: InvoiceRecord) => {
    const cleanPhone = (inv.phone || '').replace(/[^\d]/g, '');
    const formattedAmt = formatFullMoney(
      convertCurrency(inv.amount, org.currency, displayCurrency),
      displayCurrency
    );
    const text =
      lang === 'ar'
        ? `مرحباً ${inv.party_name}، تذكير ودي من ${org.name} بخصوص الفاتورة المستحقة بقيمة ${formattedAmt} بتاريخ استحقاق ${inv.due_date}. شاكرين تعاونكم.`
        : lang === 'fr'
          ? `Bonjour ${inv.party_name}, rappel courtois de ${org.name} concernant la facture de ${formattedAmt} échue le ${inv.due_date}. Merci par avance.`
          : `Hello ${inv.party_name}, friendly reminder from ${org.name} regarding invoice amount ${formattedAmt} due on ${inv.due_date}. Thank you.`;
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Daily Cash Flow & Gemini Vision Camera Scanner */}
      <section className="sovereign-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-cyan-400" />
              <h2 className="font-display text-lg font-semibold text-white">
                {t.cashflowSectionTitle}
              </h2>
            </div>
            <p className="text-xs text-slate-400">{t.cashflowSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handleReceiptSelected(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleReceiptSelected(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={scanningReceipt}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
            >
              {scanningReceipt ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
              <span>{scanningReceipt ? t.scanningReceipt : t.scanReceiptBtn}</span>
            </button>
            <button
              type="button"
              disabled={scanningReceipt}
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-50"
            >
              <Upload className="h-4 w-4 text-cyan-400" />
              <span>{t.uploadReceiptBtn}</span>
            </button>
            {onExportCsv && (
              <button
                type="button"
                onClick={onExportCsv}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
              >
                <Download className="h-4 w-4" />
                <span>{t.exportAccountingCsv}</span>
              </button>
            )}
          </div>
        </div>

        {scanMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{scanMessage}</span>
          </div>
        )}

        <form onSubmit={handleSaveCashFlow} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="grid grid-cols-2 rounded-xl border border-white/12 bg-[#070B14] p-1">
            <button
              type="button"
              onClick={() => setCfType('income')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                cfType === 'income' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.cfTypeIncome}
            </button>
            <button
              type="button"
              onClick={() => setCfType('expense')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                cfType === 'expense' ? 'bg-rose-500 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.cfTypeExpense}
            </button>
          </div>

          <input
            type="text"
            required
            placeholder={t.cfVendorLabel}
            value={cfVendor}
            onChange={(e) => setCfVendor(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />

          <input
            type="number"
            min="0.01"
            step="any"
            required
            placeholder={`${t.cfAmountLabel} (${org.currency})`}
            value={cfAmount}
            onChange={(e) => setCfAmount(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 font-mono text-xs text-white tabular-nums focus:border-cyan-500 focus:outline-none"
          />

          <input
            type="date"
            required
            value={cfDate}
            onChange={(e) => setCfDate(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3 py-2 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
          />

          <select
            value={cfDeptId}
            onChange={(e) => setCfDeptId(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
          >
            <option value="">{t.unassignedDept}</option>
            {orgDepartments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={savingCf}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{t.cfAddBtn}</span>
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-3 px-3 text-start font-medium">{t.cfDateLabel}</th>
                <th className="py-3 px-3 text-start font-medium">{t.cfVendorLabel}</th>
                <th className="py-3 px-3 text-start font-medium">{t.cfDeptLabel}</th>
                <th className="py-3 px-3 text-start font-medium">{t.cfAmountLabel}</th>
                <th className="py-3 px-3 text-end font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {orgCashFlow.map((entry) => {
                const isIncome = entry.type === 'income';
                return (
                  <tr key={entry.id} className="border-b border-white/6 hover:bg-white/[0.02]">
                    <td className="py-3 px-3 font-mono text-slate-400 whitespace-nowrap">
                      {entry.entry_date}
                    </td>
                    <td className="py-3 px-3 font-medium text-white whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {isIncome ? (
                          <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                        )}
                        <span>{entry.vendor_or_source}</span>
                        {entry.receipt_scanned && (
                          <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                            OCR
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-400 whitespace-nowrap">
                      {(entry.department_id && deptMap.get(entry.department_id)) || t.unassignedDept}
                    </td>
                    <td
                      className={`py-3 px-3 font-mono font-semibold tabular-nums whitespace-nowrap ${
                        isIncome ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isIncome ? '+' : '-'}
                      {formatFullMoney(
                        convertCurrency(entry.amount, org.currency, displayCurrency),
                        displayCurrency
                      )}
                    </td>
                    <td className="py-3 px-3 text-end">
                      <button
                        type="button"
                        onClick={() => handleDeleteCashFlow(entry.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Receivables & Payables */}
      <section className="sovereign-card rounded-2xl p-6 space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-amber-400" />
            <h2 className="font-display text-lg font-semibold text-white">
              {t.invoicesSectionTitle}
            </h2>
          </div>
          <p className="text-xs text-slate-400">{t.invoicesSubtitle}</p>
        </div>

        <form onSubmit={handleSaveInvoice} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <select
            value={invPartyType}
            onChange={(e) => setInvPartyType(e.target.value as InvoicePartyType)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
          >
            <option value="receivable">{t.invTypeReceivable}</option>
            <option value="payable">{t.invTypePayable}</option>
          </select>

          <input
            type="text"
            required
            placeholder={t.invPartyLabel}
            value={invPartyName}
            onChange={(e) => setInvPartyName(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />

          <input
            type="tel"
            placeholder={t.invPhoneLabel}
            value={invPhone}
            onChange={(e) => setInvPhone(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />

          <input
            type="number"
            min="0.01"
            step="any"
            required
            placeholder={`${t.cfAmountLabel} (${org.currency})`}
            value={invAmount}
            onChange={(e) => setInvAmount(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 font-mono text-xs text-white tabular-nums focus:border-cyan-500 focus:outline-none"
          />

          <div className="flex gap-2">
            <input
              type="date"
              required
              value={invDueDate}
              onChange={(e) => setInvDueDate(e.target.value)}
              className="flex-1 min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-2.5 py-2 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
            />
            <select
              value={invStatus}
              onChange={(e) => setInvStatus(e.target.value as InvoiceStatus)}
              className="w-28 min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-2 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
            >
              <option value="pending">{t.invStatusPending}</option>
              <option value="overdue">{t.invStatusOverdue}</option>
              <option value="paid">{t.invStatusPaid}</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={savingInv}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{t.invAddBtn}</span>
          </button>
        </form>

        <div className="space-y-2.5">
          {orgInvoices.map((inv) => {
            const isOverdue =
              inv.status === 'overdue' || (inv.status !== 'paid' && inv.due_date < today);
            return (
              <div
                key={inv.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition-colors ${
                  isOverdue
                    ? 'border-rose-500/55 bg-rose-950/25'
                    : inv.status === 'paid'
                    ? 'border-emerald-500/25 bg-[#070B14]/60'
                    : 'border-white/10 bg-[#070B14]/70'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-white">{inv.party_name}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        inv.party_type === 'receivable'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {inv.party_type === 'receivable' ? t.invTypeReceivable : t.invTypePayable}
                    </span>
                    {isOverdue && (
                      <span className="rounded bg-rose-500/25 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                        {t.invStatusOverdue}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                    <span>
                      {t.invDueDateLabel}: {inv.due_date}
                    </span>
                    {inv.phone && <span>{inv.phone}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-sm font-bold text-white tabular-nums">
                    {formatFullMoney(
                      convertCurrency(inv.amount, org.currency, displayCurrency),
                      displayCurrency
                    )}
                  </span>

                  <select
                    value={inv.status}
                    onChange={(e) =>
                      handleInvoiceStatusChange(inv.id, e.target.value as InvoiceStatus)
                    }
                    className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-semibold focus:outline-none ${
                      inv.status === 'paid'
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : isOverdue
                        ? 'border-rose-500/50 bg-rose-500/20 text-rose-200'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    <option value="paid" className="bg-[#0D1322]">
                      {t.invStatusPaid}
                    </option>
                    <option value="pending" className="bg-[#0D1322]">
                      {t.invStatusPending}
                    </option>
                    <option value="overdue" className="bg-[#0D1322]">
                      {t.invStatusOverdue}
                    </option>
                  </select>

                  {inv.status !== 'paid' && (
                    <a
                      href={buildWhatsAppReminderHref(inv)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>{t.invWhatsAppRemind}</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteInvoice(inv.id)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
