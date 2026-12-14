import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkPlus,
  CheckCircle2,
  ExternalLink,
  Globe,
  History,
  Loader2,
  Search,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { KnowledgeEntry, LanguagePreference, ResearchEntry } from '../types/sara';
import { runWebResearchApi } from '../services/api';
import { saraModulesDb } from '../storage/saraModulesDb';

interface ResearchScreenProps {
  defaultLanguage: LanguagePreference;
  isOffline: boolean;
  onBack: () => void;
  onSaveToKnowledgeBase: (entry: KnowledgeEntry) => Promise<void>;
  onToast: (msg: string) => void;
}

export const ResearchScreen: React.FC<ResearchScreenProps> = ({
  defaultLanguage,
  isOffline,
  onBack,
  onSaveToKnowledgeBase,
  onToast,
}) => {
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState<LanguagePreference>(defaultLanguage);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<ResearchEntry | null>(null);
  const [history, setHistory] = useState<ResearchEntry[]>([]);
  const [tab, setTab] = useState<'research' | 'history'>('research');

  useEffect(() => {
    void saraModulesDb.listResearch().then(setHistory);
  }, []);

  const handleSearch = async () => {
    const clean = query.trim();
    if (!clean) {
      onToast('Enter a topic or question to research.');
      return;
    }
    if (isOffline) {
      setError('Internet connection is unavailable. Smart Web Research requires online access.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await runWebResearchApi({ query: clean, language });
      const entry: ResearchEntry = {
        id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        query: clean,
        language,
        summary: res.summary,
        sourceComparison: res.sourceComparison,
        verifiedFacts: res.verifiedFacts,
        uncertainClaims: res.uncertainClaims,
        sources: res.sources,
        createdAt: Date.now(),
      };
      setActiveResult(entry);
      await saraModulesDb.saveResearch(entry);
      setHistory((prev) => [entry, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete web research.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveResultToKb = async (entry: ResearchEntry) => {
    const now = Date.now();
    const formatted = [
      entry.summary,
      entry.sourceComparison ? `\nSource Comparison:\n${entry.sourceComparison}` : '',
      entry.verifiedFacts.length ? `\nVerified Facts:\n- ${entry.verifiedFacts.join('\n- ')}` : '',
      entry.uncertainClaims.length
        ? `\nUncertain / Needs Verification:\n- ${entry.uncertainClaims.join('\n- ')}`
        : '',
      entry.sources.length
        ? `\nSources:\n${entry.sources.map((s) => `- ${s.title}: ${s.uri}`).join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    await onSaveToKnowledgeBase({
      id: `kb-res-${now}-${Math.random().toString(36).slice(2, 5)}`,
      title: `Research: ${entry.query.slice(0, 72)}`,
      content: formatted,
      category: 'Research',
      tags: ['web-research', entry.language],
      sourceType: 'research',
      sourceRef: entry.sources[0]?.uri,
      createdAt: now,
      updatedAt: now,
    });
    onToast('Saved research report to Personal Knowledge Base.');
  };

  const handleDeleteHistory = async (id: string) => {
    await saraModulesDb.deleteResearch(id);
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (activeResult?.id === id) setActiveResult(null);
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-4 md:px-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/60 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-lg font-semibold text-white">Smart Web Search & Research</h1>
            <p className="text-xs text-slate-400">
              Grounded sources, verified facts vs uncertain claims, clickable citations
            </p>
          </div>
        </div>

        <div className="flex rounded-xl border border-slate-700/60 bg-slate-900/80 p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab('research')}
            className={`rounded-lg px-3 py-1.5 font-medium transition ${
              tab === 'research' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            Search
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`flex items-center gap-1 rounded-lg px-3 py-1.5 font-medium transition ${
              tab === 'history' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            History ({history.length})
          </button>
        </div>
      </div>

      {isOffline && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            You are currently offline. Live web search is disabled; you can still browse previously saved Research History or Knowledge Base entries.
          </span>
        </div>
      )}

      {tab === 'research' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSearch();
                  }}
                  placeholder="Ask anything requiring current web facts (EN or Hindi)..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/80 py-2.5 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <select
                aria-label="Research output language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguagePreference)}
                className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
              >
                <option value="bilingual">Auto (EN / HI)</option>
                <option value="en">English</option>
                <option value="hi">Hindi (हिन्दी)</option>
              </select>
              <button
                type="button"
                disabled={loading || isOffline}
                onClick={() => void handleSearch()}
                className="flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}
                {loading ? 'Researching...' : 'Research Web'}
              </button>
            </div>
            {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}
          </div>

          {activeResult && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/75 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-medium uppercase tracking-wider text-cyan-400">
                      Synthesized Summary
                    </span>
                    <h2 className="text-base font-semibold text-white">{activeResult.query}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveResultToKb(activeResult)}
                    className="flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Save to Knowledge Base
                  </button>
                </div>
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-200">
                  {activeResult.summary}
                </p>

                {activeResult.sourceComparison && (
                  <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-300">
                      Multi-Source Comparison
                    </h3>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-300">
                      {activeResult.sourceComparison}
                    </p>
                  </div>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/15 p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Verified Facts (Grounded)
                  </div>
                  {activeResult.verifiedFacts.length > 0 ? (
                    <ul className="space-y-1.5 text-xs text-slate-200">
                      {activeResult.verifiedFacts.map((fact, idx) => (
                        <li key={idx} className="flex gap-2">
                          <span className="text-emerald-400">•</span>
                          <span>{fact}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-400">No distinct verified bullet points returned.</p>
                  )}
                </div>

                <div className="rounded-2xl border border-amber-500/30 bg-amber-950/15 p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-amber-300">
                    <AlertTriangle className="h-4 w-4" />
                    Uncertain / Unverified Claims
                  </div>
                  {activeResult.uncertainClaims.length > 0 ? (
                    <ul className="space-y-1.5 text-xs text-slate-200">
                      {activeResult.uncertainClaims.map((claim, idx) => (
                        <li key={idx} className="flex gap-2">
                          <span className="text-amber-400">•</span>
                          <span>{claim}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-400">
                      No conflicting or uncertain claims flagged for this query.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-300">
                  Real Grounded Sources ({activeResult.sources.length})
                </h3>
                {activeResult.sources.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {activeResult.sources.map((src, idx) => (
                      <a
                        key={`${src.uri}-${idx}`}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-cyan-400/50"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-cyan-300">{src.title}</div>
                          <div className="truncate text-[11px] text-slate-400">{src.uri}</div>
                          {src.publishedDate && (
                            <div className="mt-1 text-[10px] text-slate-300">
                              Published: {src.publishedDate}
                            </div>
                          )}
                        </div>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    No direct web source URLs were attached by the search index for this response.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {history.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
              No saved research reports yet. Run a web research query to save one.
            </div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveResult(item);
                    setTab('research');
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-sm font-medium text-white">{item.query}</div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-400">{item.summary}</p>
                  <div className="mt-2 text-[11px] text-slate-500">
                    {new Date(item.createdAt).toLocaleString()} • {item.sources.length} sources
                  </div>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Save to Knowledge Base"
                    onClick={() => void handleSaveResultToKb(item)}
                    className="rounded-lg p-2 text-cyan-300 hover:bg-slate-800"
                  >
                    <BookmarkPlus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete research item"
                    onClick={() => void handleDeleteHistory(item.id)}
                    className="rounded-lg p-2 text-rose-400 hover:bg-slate-800"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
