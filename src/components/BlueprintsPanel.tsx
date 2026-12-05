import React, { useEffect, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { LanguageCode } from '../types';
import { translations } from '../i18n';
import { isGuestDemoToken } from '../lib/guestDemoData';

interface Props {
  lang: LanguageCode;
  token: string;
}

const FILE_NAMES = ['schema.sql', 'requirements.txt', 'main.py', 'index.html'] as const;

export const BlueprintsPanel: React.FC<Props> = ({ lang, token }) => {
  const t = translations[lang];
  const [files, setFiles] = useState<Record<string, string>>({});
  const [activeFile, setActiveFile] = useState<string>('schema.sql');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isGuestDemoToken(token)) {
      setFiles({
        'schema.sql':
          '-- Cloud Deployment Blueprints are unlocked for registered organizations.\n-- Sign in or start a 7-Day Sovereign Trial to download full PostgreSQL RLS & FastAPI artifacts.',
        'requirements.txt': '# Sign in to download deployment requirements.',
        'main.py': '# Sign in to download FastAPI deployment blueprint.',
        'index.html': '<!-- Sign in to download standalone PWA deployment blueprint. -->',
      });
      return;
    }
    fetch('/api/blueprints', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.files) {
          setFiles(data.files);
        }
      })
      .catch(() => {});
  }, [token]);

  const activeContent = files[activeFile] || '';

  const handleCopy = async () => {
    if (!activeContent) return;
    try {
      await navigator.clipboard.writeText(activeContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleDownload = () => {
    if (!activeContent) return;
    const blob = new Blob([activeContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="sovereign-card rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">{t.blueprintsTitle}</h2>
          <p className="mt-1 text-xs text-slate-400">{t.blueprintsSubtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/12 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/5 whitespace-nowrap"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? t.copied : t.copyCode}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.downloadFile}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2" dir="ltr">
        {FILE_NAMES.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setActiveFile(name)}
            className={`min-h-[40px] rounded-lg px-4 py-2 font-mono text-xs font-medium transition-colors whitespace-nowrap ${
              activeFile === name
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                : 'border border-white/8 bg-[#070B14] text-slate-400 hover:text-white'
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-white/10 bg-[#050811] p-4 overflow-x-auto max-h-[540px]" dir="ltr">
        <pre className="font-mono text-xs leading-relaxed text-slate-200 whitespace-pre">
          {activeContent || 'Loading blueprint...'}
        </pre>
      </div>
    </div>
  );
};
