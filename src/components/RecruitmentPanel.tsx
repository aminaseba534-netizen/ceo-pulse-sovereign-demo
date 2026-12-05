import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Trash2, UserCheck } from 'lucide-react';
import { HrCandidate, LanguageCode, Organization } from '../types';
import { translations } from '../i18n';
import { isGuestDemoToken } from '../lib/guestDemoData';

interface Props {
  org: Organization;
  candidates: HrCandidate[];
  lang: LanguageCode;
  token: string;
  onCandidateAdded: (candidate: HrCandidate) => void;
  onCandidateDeleted: (id: string) => void;
}

export const RecruitmentPanel: React.FC<Props> = ({
  org,
  candidates,
  lang,
  token,
  onCandidateAdded,
  onCandidateDeleted,
}) => {
  const t = translations[lang];
  const [jobTitle, setJobTitle] = useState('');
  const [cvText, setCvText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadSample = () => {
    if (lang === 'ar') {
      setJobTitle('مدير العمليات التنفيذي (COO)');
      setCvText(
        'الاسم: سارة العتيبي\nالخبرة: 11 عاماً في قيادة التحول التشغيلي وسلاسل الإمداد لمجموعات القابضة في الرياض ودبي.\nالإنجازات: خفض التكاليف التشغيلية بنسبة 22% خلال 18 شهراً، وإدارة ميزانية تشغيلية بقيمة 140 مليون ريال، وقيادة فريق من 320 موظفاً.\nالمؤهل: ماجستير إدارة الأعمال التنفيذي (EMBA)، شهادة Six Sigma Black Belt.'
      );
    } else if (lang === 'fr') {
      setJobTitle('Directrice des Opérations (COO)');
      setCvText(
        'Nom : Nadia Benali\nExpérience : 11 ans à la direction des opérations et de la chaîne logistique pour des groupes industriels à Paris, Alger et Dubaï.\nRésultats clés : Réduction des charges opérationnelles de 22 % en 18 mois tout en doublant la capacité B2B. Gestion d’un P&L de 35 M€ et de 320 collaborateurs.\nFormation : Executive MBA, certification Lean Six Sigma Black Belt.'
      );
    } else {
      setJobTitle('Chief Operating Officer (COO)');
      setCvText(
        'Name: Layla Al-Harbi\nExperience: 11 years leading multi-entity operations and supply chain transformation across Riyadh and Dubai holding groups.\nKey Results: Reduced operating burn by 22% over 18 months while scaling B2B fulfillment capacity by 2.4x. Managed SAR 140M annual P&L and 320+ staff.\nEducation: Executive MBA, Lean Six Sigma Black Belt.'
      );
    }
  };

  const handleScreen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobTitle.trim() || !cvText.trim()) return;
    if (isGuestDemoToken(token)) {
      const firstLine = cvText.trim().split('\n')[0] || 'Executive Candidate';
      const candName = firstLine.replace(/^(name:|candidate:)/i, '').trim().slice(0, 48) || 'Executive Candidate';
      const hasFinance = /cfo|finance|treasury|revenue|margin|saas|coo|scaling|growth/i.test(cvText);
      const score = hasFinance ? 92 : 84;
      const guestCand: HrCandidate = {
        id: `guest-cand-${Date.now()}`,
        org_id: org.id,
        job_title: jobTitle.trim(),
        candidate_name: candName,
        match_score: score,
        summary:
          lang === 'ar'
            ? `تقييم المعاينة (${score}%): خبرة قيادية متوافقة مع دور ${jobTitle.trim()} في بيئة الشركات السريعة النمو.`
            : lang === 'fr'
              ? `Évaluation aperçu (${score} %) : profil de direction solide pour le poste ${jobTitle.trim()}.`
              : `Guest Preview Evaluation (${score}%): Strong executive alignment for ${jobTitle.trim()} with scalable operational track record.`,
        whatsapp_invite:
          lang === 'ar'
            ? `مرحباً ${candName}، يسر مكتب الإدارة العليا في ${org.name} دعوتك لمقابلة دور ${jobTitle.trim()}.`
            : lang === 'fr'
              ? `Bonjour ${candName}, la direction de ${org.name} souhaite vous convier à un entretien pour le poste ${jobTitle.trim()}.`
              : `Hello ${candName}, the Executive Office at ${org.name} invites you to interview for ${jobTitle.trim()}.`,
        created_at: new Date().toISOString(),
      };
      onCandidateAdded(guestCand);
      setCvText('');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'parse-cv',
          org_id: org.id,
          job_title: jobTitle.trim(),
          cv_text: cvText.trim(),
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Candidate screening failed.');
        setLoading(false);
        return;
      }
      if (data.candidate) {
        onCandidateAdded(data.candidate);
        setCvText('');
      }
    } catch {
      setError('Network error while evaluating candidate.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDelete = async (id: string) => {
    if (isGuestDemoToken(token)) {
      onCandidateDeleted(id);
      return;
    }
    try {
      const res = await fetch(`/api/candidates/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        onCandidateDeleted(id);
      }
    } catch {
      // Ignore error
    }
  };

  const orgCandidates = candidates.filter((c) => c.org_id === org.id);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="sovereign-card rounded-2xl p-6 lg:col-span-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">{t.talentTitle}</h2>
            <p className="mt-1 text-xs text-slate-400">{t.talentSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={loadSample}
            className="min-h-[36px] rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-white/5 whitespace-nowrap shrink-0"
          >
            {t.loadSampleCv}
          </button>
        </div>

        <form onSubmit={handleScreen} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              {t.jobTitleLabel}
            </label>
            <input
              type="text"
              required
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder={t.jobTitlePlaceholder}
              className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              {t.cvTextLabel}
            </label>
            <textarea
              rows={8}
              required
              value={cvText}
              onChange={(e) => setCvText(e.target.value)}
              placeholder={t.cvPlaceholder}
              className="w-full rounded-xl border border-white/12 bg-[#070B14] p-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !jobTitle.trim() || !cvText.trim()}
            className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
          >
            <UserCheck className="h-4 w-4" />
            <span>{loading ? t.screening : t.screenCandidateBtn}</span>
          </button>
        </form>
      </div>

      <div className="sovereign-card rounded-2xl p-6 lg:col-span-7 flex flex-col">
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-white/10 pb-3">
          <h3 className="font-display text-sm font-semibold text-white">{t.candidateRoster}</h3>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {orgCandidates.length}
          </span>
        </div>

        {orgCandidates.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-12 text-xs text-slate-400">
            {t.noCandidates}
          </div>
        ) : (
          <div className="space-y-4 overflow-y-auto max-h-[600px] pr-1">
            {orgCandidates.map((cand) => (
              <article
                key={cand.id}
                className="rounded-xl border border-white/8 bg-[#070B14]/75 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="font-display text-base font-semibold text-white">
                      {cand.candidate_name}
                    </h4>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {cand.job_title}
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono text-emerald-400 tabular-nums">
                        {t.matchScore}: {cand.match_score}%
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(cand.id)}
                    aria-label="Delete candidate"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-white/5 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-slate-200">{cand.summary}</p>

                <div className="rounded-lg border border-white/6 bg-[#0B1221] p-3 text-xs leading-relaxed text-slate-300">
                  {cand.whatsapp_invite}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(cand.whatsapp_invite)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{t.sendWhatsApp}</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleCopy(cand.id, cand.whatsapp_invite)}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/12 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/5 whitespace-nowrap"
                  >
                    {copiedId === cand.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>{t.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>{t.copyInvite}</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
