import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import { useLanguage } from '../contexts/LanguageContext';
import { DEFAULT_AWARENESS_ARTICLES } from '../lib/awarenessData';
import { fetchAwarenessArticles } from '../lib/complaints';
import type { AwarenessArticle } from '../types/aqua';

export function AwarenessPage() {
  const { language } = useLanguage();
  const [articles, setArticles] = useState<AwarenessArticle[]>(DEFAULT_AWARENESS_ARTICLES);
  const [query, setQuery] = useState('');

  useEffect(() => {
    fetchAwarenessArticles().then(setArticles).catch(() => {});
  }, []);

  const filtered = articles.filter((a) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      a.title.toLowerCase().includes(q) ||
      a.titleKn.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q) ||
      a.content.toLowerCase().includes(q)
    );
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Safe Drinking-Water Awareness Centre
          </h1>
          <p className="text-sm text-slate-700 sm:text-base">
            Bilingual public-health guidance curated from WHO, CDC, BIS IS 10500, and Jal Jeevan Mission.
          </p>
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search awareness guides..."
          className="w-full sm:w-72 rounded-lg border border-sky-200 bg-white/95 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
        />
      </div>

      <DisclaimerBanner compact />

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((article) => {
          const title = language === 'kn' ? article.titleKn : article.title;
          const content = language === 'kn' ? article.contentKn : article.content;
          return (
            <article
              key={article.articleId}
              className="aqua-surface flex flex-col overflow-hidden rounded-xl border border-sky-200/80"
            >
              {article.imageUrl && (
                <div className="h-44 overflow-hidden bg-sky-100">
                  <img
                    src={article.imageUrl}
                    alt={title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
              <div className="flex flex-1 flex-col p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{article.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{article.lastReviewedAt}</span>
                </div>
                <h2 className="font-display text-base font-bold text-slate-900 leading-snug">{title}</h2>
                <p className="text-sm leading-relaxed text-slate-600 flex-1">{content}</p>
                <div className="border-t border-sky-100 pt-3 flex items-center justify-between gap-2 text-xs">
                  <span className="text-sky-800 font-medium truncate">{article.sourceName}</span>
                  {article.sourceUrl && (
                    <a
                      href={article.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 font-semibold text-sky-700 hover:underline"
                    >
                      <span>Source</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <section className="aqua-surface rounded-2xl border border-sky-200/80 p-6 space-y-2">
        <h2 className="font-display text-base font-bold text-slate-900">
          Local PHED &amp; Water-Supply Engineer Review Requirement
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Community awareness articles serve educational purposes. Always follow official advisories issued by your
          local Grama Panchayat, Municipal Water Board, and authorized Public Health Engineering Department (PHED)
          during supply disruptions or water-quality testing alerts.
        </p>
      </section>
    </div>
  );
}
