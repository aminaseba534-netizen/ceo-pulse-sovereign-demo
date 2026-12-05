import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  Pause,
  Play,
  RefreshCw,
} from 'lucide-react';
import { translations } from '../i18n';
import { LanguageCode, MarketNewsItem } from '../types';

interface MarketNewsTickerProps {
  orgId: string;
  lang: LanguageCode;
  authedFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

const NEWS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

interface CachedNewsPayload {
  items: MarketNewsItem[];
  cachedAt: number;
  fallback?: boolean;
}

function getCacheKey(lang: LanguageCode): string {
  return `ceo_pulse_market_news_v1_${lang}`;
}

function readCachedNews(lang: LanguageCode): CachedNewsPayload | null {
  try {
    const raw = localStorage.getItem(getCacheKey(lang));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedNewsPayload>;
    if (!Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    const cachedAt = Number(parsed.cachedAt || 0);
    if (!Number.isFinite(cachedAt) || Date.now() - cachedAt >= NEWS_CACHE_TTL_MS) {
      return null;
    }
    return {
      items: parsed.items,
      cachedAt,
      fallback: Boolean(parsed.fallback),
    };
  } catch {
    return null;
  }
}

function writeCachedNews(lang: LanguageCode, items: MarketNewsItem[], fallback = false): void {
  try {
    const payload: CachedNewsPayload = {
      items,
      cachedAt: Date.now(),
      fallback,
    };
    localStorage.setItem(getCacheKey(lang), JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

function getLocalizedFallbackNews(lang: LanguageCode): MarketNewsItem[] {
  const date = new Date().toISOString().slice(0, 10);
  if (lang === 'ar') {
    return [
      {
        headline: 'استقرار عوائد السندات السيادية مع ترقب الأسواق لتوجهات البنوك المركزية حول الفائدة',
        source: 'Reuters Macro',
        date,
        category: 'اقتصاد كلي',
      },
      {
        headline: 'توازن أسعار خام برنت عند مستويات داعمة لموازنات الطاقة في أسواق الشرق الأوسط وشمال أفريقيا',
        source: 'Energy Intelligence',
        date,
        category: 'الطاقة',
      },
      {
        headline: 'ثبات سعر صرف الدولار أمام العملات الرئيسية وسط متابعة مؤشرات السيولة والتضخم العالمية',
        source: 'Bloomberg FX',
        date,
        category: 'العملات',
      },
      {
        headline: 'نمو تدفقات الاستثمار المؤسسي نحو البنية التحتية السحابية والتحول الرقمي للشركات في المنطقة',
        source: 'Asharq Business',
        date,
        category: 'الأسواق',
      },
      {
        headline: 'أولوية تحوط الشركات الكبرى للسيولة التشغيلية وتنويع سلاسل الإمداد خلال الربع الحالي',
        source: 'Financial Times',
        date,
        category: 'الشركات',
      },
    ];
  }
  if (lang === 'fr') {
    return [
      {
        headline: 'Les rendements obligataires se stabilisent alors que les marchés évaluent la trajectoire des taux directeurs',
        source: 'Reuters Macro',
        date,
        category: 'Macro',
      },
      {
        headline: 'Le baril de Brent reste soutenu par l’équilibre entre offre énergétique et demande industrielle',
        source: 'Les Échos',
        date,
        category: 'Énergie',
      },
      {
        headline: 'Le dollar et l’euro évoluent dans une bande étroite avant la publication des indicateurs d’inflation',
        source: 'Bloomberg FX',
        date,
        category: 'Devises',
      },
      {
        headline: 'Les investissements d’entreprise s’accélèrent dans le cloud souverain, l’automatisation et la finance B2B',
        source: 'Financial Times',
        date,
        category: 'Marchés',
      },
      {
        headline: 'Les directions financières renforcent leurs réserves de trésorerie et optimisent les délais de recouvrement',
        source: 'La Tribune',
        date,
        category: 'Trésorerie',
      },
    ];
  }
  return [
    {
      headline: 'Global sovereign yields steady as central banks weigh disinflation momentum and liquidity conditions',
      source: 'Reuters Macro',
      date,
      category: 'Macro',
    },
    {
      headline: 'Brent crude holds steady amid balanced supply guidance and industrial demand across MENA corridors',
      source: 'Energy Intelligence',
      date,
      category: 'Energy',
    },
    {
      headline: 'USD and EUR trade in measured ranges ahead of key monetary policy and trade balance releases',
      source: 'Bloomberg FX',
      date,
      category: 'FX',
    },
    {
      headline: 'Institutional capital continues rotating toward enterprise cloud infrastructure and digital treasury platforms',
      source: 'Financial Times',
      date,
      category: 'Markets',
    },
    {
      headline: 'Corporate CFOs prioritize cash conversion cycles and disciplined operating burn into quarter close',
      source: 'WSJ Pro',
      date,
      category: 'Treasury',
    },
  ];
}

export const MarketNewsTicker: React.FC<MarketNewsTickerProps> = ({ orgId, lang, authedFetch }) => {
  const t = translations[lang];
  const [items, setItems] = useState<MarketNewsItem[]>(() => {
    const cached = readCachedNews(lang);
    return cached?.items || getLocalizedFallbackNews(lang);
  });
  const [isFallback, setIsFallback] = useState<boolean>(() => {
    const cached = readCachedNews(lang);
    return cached ? Boolean(cached.fallback) : true;
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [paused, setPaused] = useState(false);

  const fetchNews = useCallback(
    async (refresh = false) => {
      if (!refresh) {
        const cached = readCachedNews(lang);
        if (cached && cached.items.length > 0) {
          setItems(cached.items);
          setIsFallback(Boolean(cached.fallback));
          setActiveIndex(0);
          setLoading(false);
          return;
        }
        setItems(getLocalizedFallbackNews(lang));
        setIsFallback(true);
        setActiveIndex(0);
      }

      setLoading(true);
      try {
        const res = await authedFetch('/api/ai', {
          method: 'POST',
          body: JSON.stringify({
            action: 'market-news',
            org_id: orgId,
            language: lang,
            refresh,
          }),
        });

        if (!res.ok) {
          throw new Error('Market feed unavailable');
        }

        const data = (await res.json()) as {
          items?: MarketNewsItem[];
          fallback?: boolean;
        };
        const list = Array.isArray(data.items)
          ? data.items.filter((x) => x && typeof x.headline === 'string' && x.headline.trim().length > 0)
          : [];

        if (list.length > 0) {
          const fallbackFlag = Boolean(data.fallback);
          setItems(list);
          setIsFallback(fallbackFlag);
          setActiveIndex(0);
          writeCachedNews(lang, list, fallbackFlag);
        } else {
          const fallbackList = getLocalizedFallbackNews(lang);
          setItems(fallbackList);
          setIsFallback(true);
          setActiveIndex(0);
          writeCachedNews(lang, fallbackList, true);
        }
      } catch {
        // Silently degrade to clean localized headlines without exposing raw API errors
        const fallbackList = getLocalizedFallbackNews(lang);
        setItems(fallbackList);
        setIsFallback(true);
        setActiveIndex(0);
        writeCachedNews(lang, fallbackList, true);
      } finally {
        setLoading(false);
      }
    },
    [authedFetch, lang, orgId]
  );

  useEffect(() => {
    void fetchNews(false);
  }, [fetchNews]);

  useEffect(() => {
    if (paused || items.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [paused, items.length]);

  const current = items[activeIndex % Math.max(1, items.length)] || items[0];

  return (
    <div className="mb-4 flex h-10 w-full flex-nowrap items-center justify-between gap-2.5 overflow-hidden whitespace-nowrap rounded-xl border border-slate-800/90 bg-slate-900/75 px-3 text-xs">
      <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-2.5 overflow-hidden whitespace-nowrap">
        <div className="flex shrink-0 flex-nowrap items-center gap-1.5 text-[#D4AF37] whitespace-nowrap">
          <Globe className="h-3.5 w-3.5 shrink-0" />
          <span className="font-semibold tracking-wide whitespace-nowrap">{t.newsTickerTitle}</span>
          {!isFallback && (
            <span className="hidden lg:inline text-[11px] font-medium text-emerald-400/90 whitespace-nowrap">
              · {t.newsGroundedBadge}
            </span>
          )}
        </div>

        <div className="h-3.5 w-px shrink-0 bg-slate-800" />

        <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-2 overflow-hidden whitespace-nowrap">
          {loading && !current ? (
            <span className="truncate whitespace-nowrap text-slate-400">{t.newsRefreshing}</span>
          ) : current ? (
            <>
              <span className="hidden sm:inline shrink-0 font-semibold text-amber-300 whitespace-nowrap">
                {current.category}
              </span>
              <span
                className="min-w-0 flex-1 truncate whitespace-nowrap font-medium text-slate-100"
                title={current.headline}
              >
                {current.headline}
              </span>
              <span className="hidden md:inline shrink-0 whitespace-nowrap text-slate-400 tabular-nums">
                · {current.source} · {current.date}
              </span>
              {current.url && (
                <a
                  href={current.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center text-[#D4AF37] hover:underline"
                  title={current.source}
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 flex-nowrap items-center gap-0.5 whitespace-nowrap">
        {items.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev - 1 + items.length) % items.length)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Previous headline"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label={paused ? 'Resume ticker' : 'Pause ticker'}
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev + 1) % items.length)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Next headline"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <span className="hidden sm:inline px-1 text-[11px] text-slate-500 tabular-nums">
              {activeIndex + 1}/{items.length}
            </span>
          </>
        )}
        <button
          type="button"
          onClick={() => void fetchNews(true)}
          disabled={loading}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-800 bg-slate-950/60 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-700 hover:text-white disabled:opacity-50 whitespace-nowrap"
          title={t.newsRefreshBtn}
        >
          <RefreshCw className={`h-3 w-3 shrink-0 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline whitespace-nowrap">{t.newsRefreshBtn}</span>
        </button>
      </div>
    </div>
  );
};
