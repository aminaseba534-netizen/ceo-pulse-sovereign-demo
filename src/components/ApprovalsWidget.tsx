import React, { useState } from 'react';
import { Check, CheckSquare, Clock, Send, ShieldAlert, X } from 'lucide-react';
import {
  ApprovalCategory,
  ApprovalRequest,
  CurrencyCode,
  LanguageCode,
  Organization,
} from '../types';
import { convertCurrency, formatMoney, getDateLocale, translations } from '../i18n';

interface ApprovalsWidgetProps {
  org: Organization;
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  approvals: ApprovalRequest[];
  canDecide: boolean;
  authedFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onMutated: () => Promise<void>;
  compact?: boolean;
}

export const ApprovalsWidget: React.FC<ApprovalsWidgetProps> = ({
  org,
  displayCurrency,
  lang,
  approvals,
  canDecide,
  authedFetch,
  onMutated,
  compact = false,
}) => {
  const t = translations[lang];
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ApprovalCategory>('expense');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const visibleList = compact ? approvals.slice(0, 4) : approvals;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!title.trim() || !Number.isFinite(numeric) || numeric <= 0) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const baseAmount = convertCurrency(numeric, displayCurrency, org.currency);
      const res = await authedFetch('/api/approvals', {
        method: 'POST',
        body: JSON.stringify({
          org_id: org.id,
          title: title.trim(),
          category,
          amount: Math.round(baseAmount * 100) / 100,
          notes: notes.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to submit request.');
      setTitle('');
      setAmount('');
      setNotes('');
      await onMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (id: string, status: 'approved' | 'rejected') => {
    if (!canDecide) return;
    setProcessingId(id);
    setErrorMsg('');
    try {
      const res = await authedFetch(`/api/approvals/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to process approval.');
      await onMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Decision failed');
    } finally {
      setProcessingId(null);
    }
  };

  const catLabel = (c: ApprovalCategory) => {
    if (c === 'budget') return t.approvalCatBudget;
    if (c === 'hiring') return t.approvalCatHiring;
    return t.approvalCatExpense;
  };

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-[#D4AF37]" />
            <h3 className="text-sm font-bold text-white">{t.approvalsTitle}</h3>
          </div>
          <p className="mt-1 text-xs text-slate-400">{t.approvalsSubtitle}</p>
        </div>
        {!canDecide && (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            {t.approvalCeoOnlyHint}
          </span>
        )}
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-12">
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t.approvalRequestTitle}
          className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none sm:col-span-4"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as ApprovalCategory)}
          className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none sm:col-span-2"
        >
          <option value="expense">{t.approvalCatExpense}</option>
          <option value="budget">{t.approvalCatBudget}</option>
          <option value="hiring">{t.approvalCatHiring}</option>
        </select>
        <input
          type="number"
          required
          min="1"
          step="any"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={`${t.approvalAmountLabel} (${displayCurrency})`}
          className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none sm:col-span-2 tabular-nums"
        />
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t.approvalNotesLabel}
          className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none sm:col-span-2"
        />
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D4AF37] px-3 py-2 text-xs font-bold text-slate-950 hover:bg-[#e3c155] disabled:opacity-50 sm:col-span-2"
        >
          <Send className="h-3.5 w-3.5" />
          <span className="truncate">{t.approvalSubmitBtn}</span>
        </button>
      </form>

      {visibleList.length === 0 ? (
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 px-4 py-6 text-center text-xs text-slate-400">
          {t.approvalEmpty}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleList.map((item) => {
            const converted = convertCurrency(item.amount, org.currency, displayCurrency);
            const statusStyle =
              item.status === 'approved'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : item.status === 'rejected'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300';
            const statusText =
              item.status === 'approved'
                ? t.approvalApproved
                : item.status === 'rejected'
                  ? t.approvalRejected
                  : t.approvalPending;

            return (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-white">{item.title}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusStyle}`}>
                      <Clock className="h-3 w-3" />
                      {statusText}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                    <span className="font-semibold text-[#D4AF37] tabular-nums">
                      {formatMoney(converted, displayCurrency, lang)}
                    </span>
                    <span>· {catLabel(item.category)}</span>
                    <span>· {item.requested_by_email}</span>
                    <span>· {new Date(item.created_at).toLocaleDateString(getDateLocale(lang))}</span>
                  </div>
                  {item.notes && <p className="mt-1 text-xs text-slate-300">{item.notes}</p>}
                </div>

                {item.status === 'pending' && canDecide && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={processingId === item.id}
                      onClick={() => void handleDecision(item.id, 'approved')}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {t.approvalApproveBtn}
                    </button>
                    <button
                      type="button"
                      disabled={processingId === item.id}
                      onClick={() => void handleDecision(item.id, 'rejected')}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      {t.approvalRejectBtn}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
