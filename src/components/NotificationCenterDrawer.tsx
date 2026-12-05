import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  BellRing,
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  FileSignature,
  FileText,
  Landmark,
  Loader2,
  Plus,
  Share2,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatFullMoney, translations } from '../i18n';
import { DailyReportSummary } from '../lib/riskEngine';
import {
  CeoAgendaCategory,
  CeoAgendaItem,
  CurrencyCode,
  ExecutiveRiskAlert,
  LanguageCode,
  Organization,
} from '../types';

interface NotificationCenterDrawerProps {
  open: boolean;
  org: Organization;
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  alerts: ExecutiveRiskAlert[];
  dailyReport: DailyReportSummary;
  agendaItems: CeoAgendaItem[];
  authedFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
  onOpenDailyReport: () => void;
  onNavigateTab: (tab: 'overview' | 'cashflow' | 'workforce') => void;
  onAgendaAdded: (item: CeoAgendaItem) => void;
  onAgendaUpdated: (item: CeoAgendaItem) => void;
  onAgendaDeleted: (id: string) => void;
}

export const NotificationCenterDrawer: React.FC<NotificationCenterDrawerProps> = ({
  open,
  org,
  displayCurrency,
  lang,
  alerts,
  dailyReport,
  agendaItems,
  authedFetch,
  onClose,
  onOpenDailyReport,
  onNavigateTab,
  onAgendaAdded,
  onAgendaUpdated,
  onAgendaDeleted,
}) => {
  const t = translations[lang];
  const [pushState, setPushState] = useState<'default' | 'granted' | 'denied' | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const [showAddForm, setShowAddForm] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCategory, setTaskCategory] = useState<CeoAgendaCategory>('meeting');
  const [taskDueTime, setTaskDueTime] = useState('14:00');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleRequestPushPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushState('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPushState(result);
      if (result === 'granted') {
        new Notification(`${org.name} — ${t.brand}`, {
          body: `${t.notifDailyCardTitle} · ${alerts.length} ${t.dailyReportAlertsCount}`,
        });
      }
    } catch {
      // Ignore restricted notification context errors
    }
  };

  const handleCreateAgenda = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = taskTitle.trim();
    if (!cleanTitle) return;
    setSubmitting(true);
    setFormError('');
    try {
      const res = await authedFetch('/api/agenda', {
        method: 'POST',
        body: JSON.stringify({
          org_id: org.id,
          title: cleanTitle,
          category: taskCategory,
          due_time: taskDueTime || '14:00',
          priority: taskCategory === 'gap' || taskCategory === 'decision' ? 'high' : 'normal',
        }),
      });
      const data = (await res.json()) as { item?: CeoAgendaItem; error?: string };
      if (!res.ok || !data.item) {
        setFormError(data.error || 'Unable to save task.');
        return;
      }
      onAgendaAdded(data.item);
      setTaskTitle('');
      setShowAddForm(false);
    } catch {
      setFormError('Network error saving agenda item.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleCompleted = async (item: CeoAgendaItem) => {
    setBusyId(item.id);
    try {
      const res = await authedFetch(`/api/agenda/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !item.completed }),
      });
      const data = (await res.json()) as { item?: CeoAgendaItem };
      if (res.ok && data.item) {
        onAgendaUpdated(data.item);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAgenda = async (id: string) => {
    setBusyId(id);
    try {
      const res = await authedFetch(`/api/agenda/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        onAgendaDeleted(id);
      }
    } finally {
      setBusyId(null);
    }
  };

  const categoryMeta = (cat: CeoAgendaCategory) => {
    if (cat === 'meeting') {
      return {
        label: t.agendaCatMeeting,
        color: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10',
        Icon: Users,
      };
    }
    if (cat === 'contract') {
      return {
        label: t.agendaCatContract,
        color: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
        Icon: FileSignature,
      };
    }
    if (cat === 'decision') {
      return {
        label: t.agendaCatDecision,
        color: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
        Icon: Landmark,
      };
    }
    return {
      label: t.agendaCatGap,
      color: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
      Icon: Briefcase,
    };
  };

  const sortedAgenda = [...agendaItems].sort((a, b) => Number(a.completed) - Number(b.completed));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t.notifCenterTitle}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col border-s border-white/10 bg-[#080E1B] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#D4AF37]" />
              <h2 className="font-display text-sm font-bold text-white">{t.notifCenterTitle}</h2>
            </div>
            <p className="text-[11px] text-slate-400">{t.notifCenterSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Browser Push Opt-In Bar */}
        {pushState !== 'unsupported' && (
          <div className="flex items-center justify-between gap-3 border-b border-white/6 bg-[#0B1222] px-5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              <BellRing className="h-3.5 w-3.5 text-cyan-400" />
              <span>
                {pushState === 'granted'
                  ? t.notifPushEnabled
                  : pushState === 'denied'
                    ? t.notifPushDenied
                    : t.notifEnablePushBtn}
              </span>
            </div>
            {pushState === 'default' && (
              <button
                type="button"
                onClick={() => void handleRequestPushPermission()}
                className="rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-3 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/25"
              >
                {t.notifEnablePushBtn}
              </button>
            )}
            {pushState === 'granted' && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                <Check className="h-3 w-3" />
                {t.notifPushEnabled}
              </span>
            )}
          </div>
        )}

        {/* Drawer Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Section (b): Highlighted Daily Report Notification Card */}
          <section className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
              {t.notifSectionDailyTitle}
            </div>
            <div className="rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#D4AF37]/15 via-slate-900/90 to-emerald-950/30 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D4AF37]/20 text-[#D4AF37]">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-display text-xs font-bold text-white">
                      {t.notifDailyCardTitle}
                    </div>
                    <div className="text-[11px] font-mono text-slate-300">
                      {org.name} · {dailyReport.date}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenDailyReport}
                  className="shrink-0 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:brightness-110"
                >
                  {t.notifDailyCardCta}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-lg bg-black/25 px-2.5 py-2">
                  <div className="text-slate-400">{t.dailyReportInflow}</div>
                  <div className="font-mono font-bold text-emerald-300 tabular-nums">
                    {formatFullMoney(dailyReport.todayInflow, displayCurrency)}
                  </div>
                </div>
                <div className="rounded-lg bg-black/25 px-2.5 py-2">
                  <div className="text-slate-400">{t.dailyReportExpenses}</div>
                  <div className="font-mono font-bold text-rose-300 tabular-nums">
                    {formatFullMoney(dailyReport.todayExpenses, displayCurrency)}
                  </div>
                </div>
                <div className="rounded-lg bg-black/25 px-2.5 py-2">
                  <div className="text-slate-400">{t.dailyReportNetCash}</div>
                  <div className="font-mono font-bold text-cyan-300 tabular-nums">
                    {formatFullMoney(dailyReport.todayNetCash, displayCurrency)}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section (a): Automated Risk & Violation Alerts */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                {t.notifSectionRisksTitle}
              </span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {alerts.length}
              </span>
            </div>

            {alerts.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3.5 text-xs text-emerald-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{t.notifRisksEmpty}</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {alerts.map((alert) => {
                  const isCrit = alert.severity === 'critical';
                  return (
                    <div
                      key={alert.id}
                      className={`rounded-xl border p-3.5 space-y-2 ${
                        isCrit
                          ? 'border-rose-500/40 bg-rose-950/25'
                          : 'border-amber-500/40 bg-amber-950/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          {isCrit ? (
                            <AlertOctagon className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                          ) : (
                            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                          )}
                          <div>
                            <div className="text-xs font-semibold text-white">{alert.title}</div>
                            <p className="mt-0.5 text-[11px] text-slate-300 leading-relaxed">
                              {alert.detail}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                            isCrit
                              ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                              : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {isCrit ? t.notifBadgeCritical : t.notifBadgeWarning}
                        </span>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        {alert.targetTab && (
                          <button
                            type="button"
                            onClick={() => {
                              onNavigateTab(alert.targetTab!);
                              onClose();
                            }}
                            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
                          >
                            {alert.targetTab === 'cashflow'
                              ? t.navCashflow
                              : alert.targetTab === 'workforce'
                                ? t.navWorkforce
                                : t.navOverview}
                          </button>
                        )}
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(alert.whatsappText)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                        >
                          <Share2 className="h-3 w-3" />
                          <span>{t.notifSendWhatsappAlert}</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section (c): CEO Agenda & Pending Priorities */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                {t.notifSectionAgendaTitle}
              </span>
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20"
              >
                <Plus className="h-3 w-3" />
                <span>{t.notifAddTaskBtn}</span>
              </button>
            </div>

            {showAddForm && (
              <form
                onSubmit={(e) => void handleCreateAgenda(e)}
                className="space-y-2.5 rounded-xl border border-cyan-500/30 bg-[#0C1526] p-3.5"
              >
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder={t.notifTaskTitlePlaceholder}
                  className="w-full rounded-lg border border-white/12 bg-[#070B14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400">
                      {t.notifTaskCategoryLabel}
                    </label>
                    <select
                      value={taskCategory}
                      onChange={(e) => setTaskCategory(e.target.value as CeoAgendaCategory)}
                      className="w-full rounded-lg border border-white/12 bg-[#070B14] px-2.5 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                    >
                      <option value="meeting">{t.agendaCatMeeting}</option>
                      <option value="contract">{t.agendaCatContract}</option>
                      <option value="decision">{t.agendaCatDecision}</option>
                      <option value="gap">{t.agendaCatGap}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400">
                      {t.notifTaskTimeLabel}
                    </label>
                    <input
                      type="time"
                      value={taskDueTime}
                      onChange={(e) => setTaskDueTime(e.target.value)}
                      className="w-full rounded-lg border border-white/12 bg-[#070B14] px-2.5 py-1.5 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                </div>
                {formError && <p className="text-[11px] text-rose-300">{formError}</p>}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="rounded-lg px-3 py-1.5 text-[11px] text-slate-400 hover:text-white"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>{t.saveChanges}</span>
                  </button>
                </div>
              </form>
            )}

            {sortedAgenda.length === 0 ? (
              <div className="rounded-xl border border-white/8 bg-white/[0.02] p-4 text-center text-xs text-slate-400">
                {t.agendaEmpty}
              </div>
            ) : (
              <div className="space-y-2">
                {sortedAgenda.map((item) => {
                  const meta = categoryMeta(item.category);
                  const CatIcon = meta.Icon;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-3 transition-colors ${
                        item.completed
                          ? 'border-white/5 bg-white/[0.015] opacity-65'
                          : 'border-white/10 bg-[#0D1526]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.color}`}
                            >
                              <CatIcon className="h-3 w-3" />
                              <span>{meta.label}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400">
                              <Clock className="h-3 w-3" />
                              {item.due_time}
                            </span>
                          </div>
                          <div
                            className={`text-xs font-medium ${
                              item.completed ? 'line-through text-slate-400' : 'text-white'
                            }`}
                          >
                            {item.title}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleToggleCompleted(item)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              item.completed
                                ? 'border-white/15 bg-white/5 text-slate-300 hover:text-white'
                                : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{item.completed ? t.agendaReopen : t.agendaMarkDone}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleDeleteAgenda(item.id)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                            aria-label="Delete task"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
