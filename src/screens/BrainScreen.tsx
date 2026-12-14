import React, { useState } from 'react';
import {
  Activity,
  AudioLines,
  Brain,
  CheckCircle2,
  Cpu,
  Lock,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import {
  AiProviderId,
  BrainConfig,
  BrainStatusResponse,
  LanguagePreference,
  ResponseStyle,
  TtsProviderId,
} from '../types/sara';
import { testBrainConnection } from '../services/api';

interface BrainScreenProps {
  brain: BrainConfig;
  brainStatus: BrainStatusResponse | null;
  onUpdateBrain: (updates: Partial<BrainConfig>) => void;
  onRefreshStatus: () => Promise<void>;
  onTestVoice: () => void;
  onOpenApiSettings?: () => void;
}

export const BrainScreen: React.FC<BrainScreenProps> = ({
  brain,
  brainStatus,
  onUpdateBrain,
  onRefreshStatus,
  onTestVoice,
  onOpenApiSettings,
}) => {
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; latencyMs: number; message: string }>
  >({});

  const runTest = async (provider: AiProviderId | 'elevenlabs', model?: string) => {
    setTestingProvider(provider);
    try {
      const res = await testBrainConnection(provider, model);
      setTestResults((prev) => ({ ...prev, [provider]: res }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          latencyMs: 0,
          message: err instanceof Error ? err.message : 'Test failed.',
        },
      }));
    } finally {
      setTestingProvider(null);
    }
  };

  const geminiConfigured = Boolean(brainStatus?.providers.gemini.configured);
  const groqConfigured = Boolean(brainStatus?.providers.groq?.configured);
  const elevenConfigured = Boolean(brainStatus?.providers.elevenlabs.configured);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-24 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            AI Brain
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Neural providers, model selection, female voice engine, and diagnostics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenApiSettings && (
            <button
              type="button"
              onClick={onOpenApiSettings}
              className="flex min-h-[42px] items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-700 dark:text-cyan-200 hover:bg-cyan-500/25 transition-colors whitespace-nowrap"
            >
              <Lock className="h-4 w-4" />
              API Connections
            </button>
          )}
          <button
            type="button"
            onClick={onRefreshStatus}
            className="flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh Status
          </button>
        </div>
      </header>

      {/* Provider Cards Grid */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Google Gemini Card */}
        <div
          className={`sara-glass flex flex-col justify-between rounded-3xl p-5 transition-colors ${
            brain.provider === 'gemini' ? 'border-cyan-500/70 dark:border-cyan-400/60 sara-glow-accent' : ''
          }`}
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">
                  <Brain className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Google Gemini
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {geminiConfigured ? 'Connected via Server' : 'Key Pending in Secrets'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateBrain({
                    provider: 'gemini',
                    model:
                      brain.provider === 'gemini' ? brain.model : 'gemini-4-hydrogen',
                  })
                }
                className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  brain.provider === 'gemini'
                    ? 'bg-cyan-600 dark:bg-cyan-500 text-white dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {brain.provider === 'gemini' ? 'Active' : 'Select'}
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Model
                </label>
                <select
                  value={brain.provider === 'gemini' ? brain.model : 'gemini-4-hydrogen'}
                  onChange={(e) =>
                    onUpdateBrain({ provider: 'gemini', model: e.target.value })
                  }
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
                >
                  <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Default)</option>
                  <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite</option>
                </select>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <Lock className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span className="font-mono-tech truncate">Server env: GEMINI_API_KEY</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
            <button
              type="button"
              onClick={() => runTest('gemini', 'gemini-4-hydrogen')}
              disabled={testingProvider === 'gemini'}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <Activity className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              {testingProvider === 'gemini' ? 'Testing...' : 'Test Connection'}
            </button>
            {testResults.gemini && (
              <p
                className={`text-xs leading-relaxed ${
                  testResults.gemini.ok
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {testResults.gemini.ok ? `OK (${testResults.gemini.latencyMs}ms): ` : ''}
                {testResults.gemini.message}
              </p>
            )}
          </div>
        </div>

        {/* Groq AI Card */}
        <div
          className={`sara-glass flex flex-col justify-between rounded-3xl p-5 transition-colors ${
            brain.provider === 'groq' ? 'border-violet-500/70 dark:border-violet-400/60 sara-glow-accent' : ''
          }`}
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-700 dark:text-violet-300">
                  <Cpu className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Groq AI
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {groqConfigured ? 'Connected via Vault' : 'Connect in Settings'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateBrain({
                    provider: 'groq',
                    model:
                      brain.provider === 'groq' ? brain.model : 'llama-3.3-70b-versatile',
                  })
                }
                className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  brain.provider === 'groq'
                    ? 'bg-cyan-600 dark:bg-cyan-500 text-white dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {brain.provider === 'groq' ? 'Active' : 'Select'}
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Model
                </label>
                <select
                  value={
                    brain.provider === 'groq' ? brain.model : 'llama-3.3-70b-versatile'
                  }
                  onChange={(e) =>
                    onUpdateBrain({ provider: 'groq', model: e.target.value })
                  }
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
                >
                  <option value="llama-3.3-70b-versatile">Llama 3.3 70B Versatile</option>
                  <option value="llama-3.1-8b-instant">Llama 3.1 8B Instant</option>
                </select>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <Lock className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
                <span className="font-mono-tech truncate">Encrypted Groq Vault</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
            <button
              type="button"
              onClick={() => runTest('groq', 'llama-3.3-70b-versatile')}
              disabled={testingProvider === 'groq'}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <Activity className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              {testingProvider === 'groq' ? 'Testing...' : 'Test Connection'}
            </button>
            {testResults.groq && (
              <p
                className={`text-xs leading-relaxed ${
                  testResults.groq.ok
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {testResults.groq.ok ? `OK (${testResults.groq.latencyMs}ms): ` : ''}
                {testResults.groq.message}
              </p>
            )}
          </div>
        </div>

        {/* ElevenLabs + Voice Engine Card */}
        <div className="sara-glass flex flex-col justify-between rounded-3xl p-5">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-700 dark:text-violet-300">
                  <AudioLines className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    ElevenLabs & Voice
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {elevenConfigured
                      ? 'ElevenLabs Connected'
                      : 'Gemini TTS + Device Fallback'}
                  </p>
                </div>
              </div>
              <CheckCircle2 className="h-5 w-5 text-cyan-600 dark:text-cyan-400 shrink-0" />
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Voice Engine
                </label>
                <select
                  value={brain.ttsProvider}
                  onChange={(e) =>
                    onUpdateBrain({ ttsProvider: e.target.value as TtsProviderId })
                  }
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
                >
                  <option value="elevenlabs">ElevenLabs (with Gemini Fallback)</option>
                  <option value="gemini-tts">Gemini 3.8 Neural Female TTS</option>
                  <option value="browser">Device Native Female Voice</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Female Persona
                </label>
                <select
                  value={brain.voiceId}
                  onChange={(e) => onUpdateBrain({ voiceId: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
                >
                  <option value="rachel">Rachel (Warm & Composed)</option>
                  <option value="aria">Aria (Expressive & Clear)</option>
                  <option value="bella">Bella (Soft & Natural)</option>
                  <option value="Kore">Kore (Gemini Female)</option>
                  <option value="Zephyr">Zephyr (Gemini Bright)</option>
                </select>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <Lock className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
                <span className="font-mono-tech truncate">Server env: ELEVENLABS_API_KEY</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => runTest('elevenlabs')}
                disabled={testingProvider === 'elevenlabs'}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <Activity className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                {testingProvider === 'elevenlabs' ? 'Testing...' : 'Test'}
              </button>
              <button
                type="button"
                onClick={onTestVoice}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-violet-500/15 border border-violet-500/40 px-3.5 text-xs font-semibold text-violet-700 dark:text-violet-200 hover:bg-violet-500/25"
              >
                <Volume2 className="h-4 w-4" />
                Preview
              </button>
            </div>
            {testResults.elevenlabs && (
              <p
                className={`text-xs leading-relaxed ${
                  testResults.elevenlabs.ok
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {testResults.elevenlabs.message}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Language, Response Style & Security Assurance */}
      <section className="sara-glass rounded-3xl p-6 grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Language & Bilingual Routing
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Configure Sara&apos;s spoken and written language mode
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'en', label: 'English' },
                { id: 'hi', label: 'Hindi' },
                { id: 'bilingual', label: 'EN + HI' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateBrain({ language: opt.id as LanguagePreference })}
                className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                  brain.language === opt.id
                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-800 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Response Personality
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Tune response depth and conversational cadence
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'concise', label: 'JARVIS Crisp' },
                { id: 'detailed', label: 'Detailed' },
                { id: 'warm', label: 'Warm' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateBrain({ responseStyle: opt.id as ResponseStyle })}
                className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                  brain.responseStyle === opt.id
                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-800 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
