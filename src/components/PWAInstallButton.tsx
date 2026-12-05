import React, { useState } from 'react';
import { Download, Monitor, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { LanguageCode } from '../types';
import { translations } from '../i18n';

interface Props {
  lang: LanguageCode;
}

export const PWAInstallButton: React.FC<Props> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const t = translations[lang];

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
      >
        <Download className="h-3.5 w-3.5" />
        <span>{t.installApp}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="sovereign-card w-full max-w-md rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
              <h3 className="font-display text-base font-semibold text-white">{t.installModalTitle}</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white"
                aria-label={t.installModalClose}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm text-slate-300">
              {isIOS ? (
                <div className="space-y-2 rounded-xl border border-white/10 bg-[#070B14]/70 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400">
                    <Smartphone className="h-4 w-4" />
                    <span>iOS Safari</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{t.iosStep1}</p>
                  <p className="text-xs leading-relaxed text-slate-300">{t.iosStep2}</p>
                </div>
              ) : (
                <>
                  <div className="space-y-2 rounded-xl border border-white/10 bg-[#070B14]/70 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400">
                      <Monitor className="h-4 w-4" />
                      <span>Desktop (Windows / macOS)</span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">{t.desktopStep1}</p>
                  </div>
                  <div className="space-y-2 rounded-xl border border-white/10 bg-[#070B14]/70 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                      <Smartphone className="h-4 w-4" />
                      <span>Mobile (Android / iOS)</span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">{t.desktopStep2}</p>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
            >
              {t.installModalClose}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const SmartInstallBanner: React.FC<Props> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);
  const t = translations[lang];

  if (isInstalled || dismissed) return null;

  return (
    <div className="no-print mx-auto max-w-7xl px-4 pt-3 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/25 bg-[#0B1424]/90 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2.5 text-slate-200">
          <Smartphone className="h-4 w-4 text-cyan-400 shrink-0" />
          <span>
            {isIOS ? `${t.iosStep1} ${t.iosStep2}` : t.installBannerText}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isInstallable && (
            <button
              type="button"
              onClick={install}
              className="min-h-[34px] rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              {t.installApp}
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="min-h-[34px] rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:text-white"
          >
            {t.installDismiss}
          </button>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC<Props> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  const t = translations[lang];

  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-950/90 px-3 py-2 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md lg:bottom-4">
      <WifiOff className="h-3.5 w-3.5 text-amber-400" />
      <span>{t.offlineBanner}</span>
    </div>
  );
};
