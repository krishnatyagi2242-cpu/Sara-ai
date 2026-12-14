import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  Info,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { AnalyticsSnapshot } from '../types/sara';
import { fetchAnalyticsApi, resetAnalyticsApi } from '../services/api';

interface AnalyticsScreenProps {
  onBack: () => void;
  onToast: (msg: string) => void;
}

const PROVIDER_LABELS: Record<'gemini' | 'groq' | 'elevenlabs' | 'grok', string> = {
  gemini: 'Google Gemini AI',
  groq: 'Groq AI',
  elevenlabs: 'ElevenLabs Voice AI',
  grok: 'xAI Grok',
};

export const AnalyticsScreen: React.FC<AnalyticsScreenProps> = ({ onBack, onToast }) => {
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAnalyticsApi();
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load usage analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const handleReset = async () => {
    try {
      const next = await resetAnalyticsApi();
      setSnapshot(next);
      onToast('Analytics counters reset.');
    } catch {
      onToast('Unable to reset analytics right now.');
    }
  };

  const maxDailyCount = snapshot
    ? Math.max(
        1,
        ...snapshot.daily.map((d) => d.gemini + d.groq + d.elevenlabs + d.errors),
      )
    : 1;

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-4 md:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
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
            <h1 className="text-lg font-semibold text-white">AI Usage & Performance Dashboard</h1>
            <p className="text-xs text-slate-400">
              Real tracked API requests, errors, latency & availability — zero synthetic metrics
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200 hover:border-cyan-400"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleReset()}
            className="flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Counters
          </button>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-200">
        <ShieldCheck className="h-4 w-4 shrink-0 text-cyan-300" />
        <span>
          Privacy Guarantee: Telemetry tracks only request counts, error counts, and response latency (ms). API keys, prompts, and chat contents are never logged.
        </span>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {loading && !snapshot ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
          Loading real usage telemetry...
        </div>
      ) : snapshot ? (
        <div className="space-y-4">
          {/* Totals Row */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Activity className="h-4 w-4 text-cyan-400" />
                Total Tracked Requests
              </div>
              <div className="mt-1 text-2xl font-bold text-white">{snapshot.totalRequests}</div>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <XCircle className="h-4 w-4 text-rose-400" />
                Total Errors
              </div>
              <div className="mt-1 text-2xl font-bold text-white">{snapshot.totalErrors}</div>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Clock className="h-4 w-4 text-violet-400" />
                Tracking Window Started
              </div>
              <div className="mt-1 text-xs font-medium text-slate-200">
                {new Date(snapshot.startedAt).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Per-Provider Cards */}
          <div className="grid gap-3 md:grid-cols-2">
            {(['gemini', 'groq', 'elevenlabs', 'grok'] as const).map((pid) => {
              const bucket = snapshot.providers[pid];
              return (
                <div
                  key={pid}
                  className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-white">{PROVIDER_LABELS[pid]}</h2>
                    <span
                      className={`flex items-center gap-1 text-[11px] font-medium ${
                        bucket.available ? 'text-emerald-300' : 'text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {bucket.available ? 'Available' : 'Not Configured'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl bg-slate-950/70 p-2.5">
                      <div className="text-[10px] text-slate-400">Requests</div>
                      <div className="text-base font-semibold text-white">{bucket.requests}</div>
                    </div>
                    <div className="rounded-xl bg-slate-950/70 p-2.5">
                      <div className="text-[10px] text-slate-400">Errors</div>
                      <div className="text-base font-semibold text-rose-300">{bucket.errors}</div>
                    </div>
                    <div className="rounded-xl bg-slate-950/70 p-2.5">
                      <div className="text-[10px] text-slate-400">Avg Latency</div>
                      <div className="text-base font-semibold text-cyan-300">
                        {bucket.avgLatencyMs > 0 ? `${bucket.avgLatencyMs}ms` : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-start gap-1.5 rounded-xl border border-slate-800/80 bg-slate-950/60 p-2.5 text-[11px] text-slate-400">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                    <span>
                      Estimated Cost: Unavailable (non-fabricated). {bucket.costNote}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Daily Breakdown */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-300">
              <BarChart3 className="h-4 w-4 text-cyan-400" />
              Daily Usage Breakdown
            </div>
            {snapshot.daily.length === 0 ? (
              <p className="text-xs text-slate-500">
                No tracked API calls in this window yet. Counts appear live as you use Sara AI.
              </p>
            ) : (
              <div className="space-y-2.5">
                {snapshot.daily.map((day) => {
                  const total = day.gemini + day.groq + day.elevenlabs + day.errors;
                  const pct = Math.max(4, Math.round((total / maxDailyCount) * 100));
                  return (
                    <div key={day.date} className="space-y-1 text-xs">
                      <div className="flex justify-between text-slate-300">
                        <span>{day.date}</span>
                        <span>
                          Gemini: {day.gemini} • Groq: {day.groq} • ElevenLabs: {day.elevenlabs} • Errors: {day.errors}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full bg-cyan-400" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};
