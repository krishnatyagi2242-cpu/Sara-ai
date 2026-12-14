import React, { useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Unplug,
  XCircle,
} from 'lucide-react';
import { ManagedProviderId, ManagedProviderStatus } from '../../types/sara';
import {
  connectManagedProvider,
  disconnectManagedProvider,
  testManagedProvider,
} from '../../services/api';

interface ApiProvidersSectionProps {
  statuses: Record<ManagedProviderId, ManagedProviderStatus>;
  onStatusesChange: (next: Record<ManagedProviderId, ManagedProviderStatus>) => void;
  onRefreshBrainStatus: () => Promise<void>;
  onNotify: (msg: string) => void;
}

interface ProviderMeta {
  id: ManagedProviderId;
  name: string;
  roleLabel: string;
  officialUrl: string;
  placeholder: string;
  accentBorder: string;
  accentGlow: string;
  badgeClass: string;
}

const PROVIDER_META: ProviderMeta[] = [
  {
    id: 'gemini',
    name: 'Google Gemini AI',
    roleLabel: 'AI Brain · Vision · Search',
    officialUrl: 'https://aistudio.google.com/app/apikey',
    placeholder: 'Paste Gemini API Key (AIza...)',
    accentBorder: 'border-cyan-500/35',
    accentGlow: 'shadow-[0_0_32px_-12px_rgba(6,182,212,0.45)]',
    badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
  },
  {
    id: 'groq',
    name: 'Groq AI',
    roleLabel: 'Ultra-Fast LLM Brain',
    officialUrl: 'https://console.groq.com/keys',
    placeholder: 'Paste Groq API Key (gsk_...)',
    accentBorder: 'border-violet-500/35',
    accentGlow: 'shadow-[0_0_32px_-12px_rgba(139,92,246,0.45)]',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
  },
  {
    id: 'elevenlabs',
    name: 'ElevenLabs Voice AI',
    roleLabel: 'Neural Female TTS Engine',
    officialUrl: 'https://elevenlabs.io/app/settings/api-keys',
    placeholder: 'Paste ElevenLabs API Key',
    accentBorder: 'border-fuchsia-500/35',
    accentGlow: 'shadow-[0_0_32px_-12px_rgba(217,70,239,0.4)]',
    badgeClass: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30',
  },
];

const ProviderLogo: React.FC<{ id: ManagedProviderId }> = ({ id }) => {
  if (id === 'gemini') {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/25 via-blue-500/20 to-indigo-500/25 border border-cyan-400/40">
        <svg viewBox="0 0 24 24" className="h-6 w-6 text-cyan-400" fill="none" aria-hidden="true">
          <path
            d="M12 2C12.5 7.5 16.5 11.5 22 12C16.5 12.5 12.5 16.5 12 22C11.5 16.5 7.5 12.5 2 12C7.5 11.5 11.5 7.5 12 2Z"
            fill="currentColor"
          />
        </svg>
      </div>
    );
  }
  if (id === 'groq') {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/25 via-indigo-500/20 to-cyan-500/20 border border-violet-400/40">
        <svg viewBox="0 0 24 24" className="h-6 w-6 text-violet-400" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2.2" />
          <path
            d="M12 8.5V12L15.2 13.8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500/25 via-violet-500/20 to-blue-500/20 border border-fuchsia-400/40">
      <svg viewBox="0 0 24 24" className="h-6 w-6 text-fuchsia-400" fill="none" aria-hidden="true">
        <rect x="7" y="4" width="3.5" height="16" rx="1.75" fill="currentColor" />
        <rect x="13.5" y="4" width="3.5" height="16" rx="1.75" fill="currentColor" />
      </svg>
    </div>
  );
};

export const ApiProvidersSection: React.FC<ApiProvidersSectionProps> = ({
  statuses,
  onStatusesChange,
  onRefreshBrainStatus,
  onNotify,
}) => {
  const [inputs, setInputs] = useState<Record<ManagedProviderId, string>>({
    gemini: '',
    groq: '',
    elevenlabs: '',
  });
  const [showKey, setShowKey] = useState<Record<ManagedProviderId, boolean>>({
    gemini: false,
    groq: false,
    elevenlabs: false,
  });
  const [editingKey, setEditingKey] = useState<Record<ManagedProviderId, boolean>>({
    gemini: false,
    groq: false,
    elevenlabs: false,
  });
  const [busyAction, setBusyAction] = useState<
    Record<ManagedProviderId, 'connect' | 'test' | 'disconnect' | null>
  >({
    gemini: null,
    groq: null,
    elevenlabs: null,
  });
  const [feedback, setFeedback] = useState<
    Record<ManagedProviderId, { ok: boolean; text: string; latencyMs?: number } | null>
  >({
    gemini: null,
    groq: null,
    elevenlabs: null,
  });

  const inputRefs = useRef<Record<ManagedProviderId, HTMLInputElement | null>>({
    gemini: null,
    groq: null,
    elevenlabs: null,
  });

  const handleConnect = async (provider: ManagedProviderId, label: string) => {
    const rawKey = inputs[provider].trim();
    if (!rawKey) {
      setFeedback((prev) => ({
        ...prev,
        [provider]: { ok: false, text: `Please paste your ${label} API key first.` },
      }));
      return;
    }

    setBusyAction((prev) => ({ ...prev, [provider]: 'connect' }));
    setFeedback((prev) => ({ ...prev, [provider]: null }));

    try {
      const res = await connectManagedProvider(provider, rawKey);
      if (res.providers) onStatusesChange(res.providers);
      await onRefreshBrainStatus();

      if (res.ok) {
        setInputs((prev) => ({ ...prev, [provider]: '' }));
        setShowKey((prev) => ({ ...prev, [provider]: false }));
        setEditingKey((prev) => ({ ...prev, [provider]: false }));
        setFeedback((prev) => ({
          ...prev,
          [provider]: { ok: true, text: res.message, latencyMs: res.latencyMs },
        }));
        onNotify(`${label} connected cleanly.`);
      } else {
        setFeedback((prev) => ({
          ...prev,
          [provider]: { ok: false, text: res.message },
        }));
        onNotify(`${label} validation failed.`);
      }
    } catch (err) {
      setFeedback((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          text: err instanceof Error ? err.message : 'Connection error.',
        },
      }));
    } finally {
      setBusyAction((prev) => ({ ...prev, [provider]: null }));
    }
  };

  const handleTest = async (provider: ManagedProviderId, label: string) => {
    setBusyAction((prev) => ({ ...prev, [provider]: 'test' }));
    setFeedback((prev) => ({ ...prev, [provider]: null }));
    try {
      const res = await testManagedProvider(provider);
      if (res.providers) onStatusesChange(res.providers);
      await onRefreshBrainStatus();
      setFeedback((prev) => ({
        ...prev,
        [provider]: { ok: res.ok, text: res.message, latencyMs: res.latencyMs },
      }));
      onNotify(
        res.ok
          ? `${label} test passed (${res.latencyMs}ms).`
          : `${label} test failed.`,
      );
    } catch (err) {
      setFeedback((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          text: err instanceof Error ? err.message : 'Test request failed.',
        },
      }));
    } finally {
      setBusyAction((prev) => ({ ...prev, [provider]: null }));
    }
  };

  const handleDisconnect = async (provider: ManagedProviderId, label: string) => {
    setBusyAction((prev) => ({ ...prev, [provider]: 'disconnect' }));
    setFeedback((prev) => ({ ...prev, [provider]: null }));
    try {
      const res = await disconnectManagedProvider(provider);
      if (res.providers) onStatusesChange(res.providers);
      await onRefreshBrainStatus();
      setInputs((prev) => ({ ...prev, [provider]: '' }));
      setEditingKey((prev) => ({ ...prev, [provider]: false }));
      setFeedback((prev) => ({
        ...prev,
        [provider]: { ok: true, text: `${label} disconnected.` },
      }));
      onNotify(`${label} disconnected.`);
    } catch (err) {
      setFeedback((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          text: err instanceof Error ? err.message : 'Disconnect failed.',
        },
      }));
    } finally {
      setBusyAction((prev) => ({ ...prev, [provider]: null }));
    }
  };

  return (
    <section
      id="settings-api-providers"
      className="rounded-3xl border border-cyan-500/30 bg-white/90 dark:bg-[#050814]/90 p-5 sm:p-6 shadow-[0_0_45px_-16px_rgba(0,229,255,0.3),0_0_38px_-16px_rgba(139,92,246,0.28)] backdrop-blur-xl space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800/90 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-500/20 via-blue-500/20 to-violet-500/20 border border-cyan-400/35 text-cyan-600 dark:text-cyan-300 shrink-0">
            <PlugZap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              AI Providers &amp; API Connections
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Connect Google Gemini AI, Groq AI, and ElevenLabs Voice AI independently via encrypted backend routing
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>Encrypted Server Vault</span>
        </div>
      </div>

      {/* Three Separate Provider Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {PROVIDER_META.map((meta) => {
          const st = statuses[meta.id] || {
            provider: meta.id,
            status: 'disconnected',
            source: 'none',
            maskedKey: '',
            lastError: null,
            updatedAt: null,
            lastTestedAt: null,
            latencyMs: null,
          };

          const isConnected = st.status === 'connected';
          const isError = st.status === 'error';
          const isBusy = Boolean(busyAction[meta.id]);
          const showInputBox = !isConnected || editingKey[meta.id];
          const localFeedback = feedback[meta.id];

          const statusLabel = isConnected
            ? 'Connected'
            : isError
              ? 'Error'
              : 'Disconnected';

          const statusStyle = isConnected
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            : isError
              ? 'border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300'
              : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400';

          return (
            <article
              key={meta.id}
              className={`flex flex-col justify-between rounded-3xl border bg-slate-50/90 dark:bg-[#080d1e]/95 p-4 sm:p-5 transition-all duration-200 ${meta.accentBorder} ${
                isConnected ? meta.accentGlow : ''
              }`}
            >
              <div className="space-y-4">
                {/* Provider Logo, Name & Status */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProviderLogo id={meta.id} />
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {meta.name}
                      </h3>
                      <span
                        className={`mt-1 inline-block rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.roleLabel}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-semibold shrink-0 whitespace-nowrap ${statusStyle}`}
                  >
                    {isConnected ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : isError ? (
                      <XCircle className="h-3 w-3" />
                    ) : (
                      <Unplug className="h-3 w-3" />
                    )}
                    {statusLabel}
                  </span>
                </div>

                {/* Masked Active Key Summary when Connected */}
                {isConnected && st.maskedKey && (
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/75 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Lock className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <span className="font-mono-tech text-slate-700 dark:text-slate-200 truncate">
                        {st.maskedKey}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {st.source === 'custom' ? 'Vault Key' : 'Server Secret'}
                    </span>
                  </div>
                )}

                {/* Password Input + Show/Hide API Key */}
                {showInputBox && (
                  <div className="space-y-2">
                    <label
                      htmlFor={`api-key-${meta.id}`}
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                    >
                      {editingKey[meta.id] ? 'Enter New API Key' : 'API Key'}
                    </label>
                    <div className="relative flex items-center">
                      <KeyRound className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
                      <input
                        id={`api-key-${meta.id}`}
                        ref={(el) => {
                          inputRefs.current[meta.id] = el;
                        }}
                        type={showKey[meta.id] ? 'text' : 'password'}
                        value={inputs[meta.id]}
                        onChange={(e) =>
                          setInputs((prev) => ({ ...prev, [meta.id]: e.target.value }))
                        }
                        placeholder={meta.placeholder}
                        autoComplete="off"
                        spellCheck={false}
                        className="min-h-[42px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-10 font-mono-tech text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowKey((prev) => ({ ...prev, [meta.id]: !prev[meta.id] }))
                        }
                        aria-label={showKey[meta.id] ? 'Hide API Key' : 'Show API Key'}
                        title={showKey[meta.id] ? 'Hide API Key' : 'Show API Key'}
                        className="absolute right-1.5 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                      >
                        {showKey[meta.id] ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Status / Validation Feedback */}
                {(localFeedback || st.lastError) && (
                  <div
                    className={`rounded-2xl border px-3 py-2.5 text-xs leading-relaxed ${
                      localFeedback?.ok
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                        : 'border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {localFeedback ? (
                      <>
                        {localFeedback.ok && typeof localFeedback.latencyMs === 'number'
                          ? `OK (${localFeedback.latencyMs}ms): `
                          : ''}
                        {localFeedback.text}
                      </>
                    ) : (
                      st.lastError
                    )}
                  </div>
                )}
              </div>

              {/* Action Controls */}
              <div className="mt-4 pt-3.5 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  {showInputBox ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleConnect(meta.id, meta.name)}
                      className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 px-3 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 transition-all whitespace-nowrap"
                    >
                      {busyAction[meta.id] === 'connect' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      {editingKey[meta.id] ? 'Save & Connect' : 'Connect'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setEditingKey((prev) => ({ ...prev, [meta.id]: true }));
                        setTimeout(() => inputRefs.current[meta.id]?.focus(), 40);
                      }}
                      className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Update API Key
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleTest(meta.id, meta.name)}
                    className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    {busyAction[meta.id] === 'test' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-500" />
                    ) : (
                      <Activity className="h-3.5 w-3.5 text-cyan-500" />
                    )}
                    Test Connection
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <a
                    href={meta.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 px-3 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:border-violet-400/60 hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    Get API Key
                  </a>

                  {isConnected ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDisconnect(meta.id, meta.name)}
                      className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-[11px] font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      {busyAction[meta.id] === 'disconnect' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Unplug className="h-3.5 w-3.5" />
                      )}
                      Disconnect
                    </button>
                  ) : (
                    editingKey[meta.id] && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingKey((prev) => ({ ...prev, [meta.id]: false }));
                          setInputs((prev) => ({ ...prev, [meta.id]: '' }));
                        }}
                        className="min-h-[36px] rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                    )
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Security Boundary Note */}
      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
        Security guarantee: Each provider key is validated only against its own official endpoint, stored encrypted on the backend (never hardcoded in APK or frontend bundles, never shared across providers, and automatically masked in all logs and error messages).
      </p>
    </section>
  );
};
