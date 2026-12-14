import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Fingerprint,
  Mic,
  Radio,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  OfflineQueuedTask,
  SaraSettings,
  VoiceMatchProfile,
} from '../types/sara';
import {
  buildVoiceProfile,
  captureVoiceSample,
  compareVoiceWithProfile,
  VoiceSampleResult,
} from '../phonematch/voiceMatchEngine';
import { requestMicrophonePermission } from '../services/capacitorBridge';

interface VoiceGuardScreenProps {
  initialTab?: 'heysara' | 'voicematch' | 'offline';
  settings: SaraSettings;
  wakeStatus: string;
  voiceProfile: VoiceMatchProfile;
  isOffline: boolean;
  offlineQueue: OfflineQueuedTask[];
  onUpdateSettings: (updates: Partial<SaraSettings>) => void;
  onTestWakeWord: () => void;
  onSaveVoiceProfile: (profile: VoiceMatchProfile) => Promise<void>;
  onDeleteVoiceProfile: () => void;
  onRunOfflineCommand: (cmd: string) => { replyText: string };
  onSyncOfflineQueue: () => Promise<void>;
  onClearOfflineQueue: () => void;
  onNotify: (msg: string) => void;
}

export const VoiceGuardScreen: React.FC<VoiceGuardScreenProps> = ({
  initialTab = 'heysara',
  settings,
  wakeStatus,
  voiceProfile,
  isOffline,
  offlineQueue,
  onUpdateSettings,
  onTestWakeWord,
  onSaveVoiceProfile,
  onDeleteVoiceProfile,
  onRunOfflineCommand,
  onSyncOfflineQueue,
  onClearOfflineQueue,
  onNotify,
}) => {
  const [tab, setTab] = useState<'heysara' | 'voicematch' | 'offline'>(initialTab);
  const [samples, setSamples] = useState<VoiceSampleResult[]>([]);
  const [recordingSample, setRecordingSample] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{ similarity: number; matched: boolean } | null>(
    null,
  );
  const [offlineInput, setOfflineInput] = useState('');
  const [offlineReply, setOfflineReply] = useState('');

  const handleRecordEnrollmentSample = async () => {
    setRecordingSample(true);
    try {
      const sample = await captureVoiceSample(2400);
      const next = [...samples, sample];
      setSamples(next);
      if (next.length >= 3) {
        const profile = buildVoiceProfile(settings.userName, next);
        await onSaveVoiceProfile(profile);
        setSamples([]);
        onNotify(`Voice Match enrolled with ${profile.sampleCount} samples.`);
      } else {
        onNotify(`Captured voice sample ${next.length}/3. Record ${3 - next.length} more.`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Voice sample failed.');
    } finally {
      setRecordingSample(false);
    }
  };

  const handleTestVoiceMatch = async () => {
    if (!voiceProfile.enrolled) {
      onNotify('Enroll 3 voice samples first.');
      return;
    }
    setRecordingSample(true);
    try {
      const sample = await captureVoiceSample(2400);
      const res = compareVoiceWithProfile(sample, voiceProfile);
      setVerifyResult(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Verification capture failed.');
    } finally {
      setRecordingSample(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pb-28 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Hey Sara, Voice Match & Offline AI
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Wake-word engine, encrypted acoustic voice template, and offline command processor
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-1">
          {(
            [
              { id: 'heysara', label: 'Hey Sara' },
              { id: 'voicematch', label: 'Voice Match' },
              { id: 'offline', label: 'Offline AI' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[38px] rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {tab === 'heysara' && (
        <section className="sara-glass rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-500">
                <Radio className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  &ldquo;Hey Sara&rdquo; Wake Word Engine
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{wakeStatus}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  const ok = await requestMicrophonePermission();
                  onNotify(ok ? 'Microphone permission granted.' : 'Microphone permission denied.');
                }}
                className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold"
              >
                Mic Permission
              </button>
              <button
                type="button"
                onClick={onTestWakeWord}
                className="min-h-[38px] rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950"
              >
                Test Wake Word
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3 cursor-pointer">
              <span className="text-sm font-medium">Enable &ldquo;Hey Sara&rdquo;</span>
              <input
                type="checkbox"
                checked={settings.heySaraEnabled}
                onChange={(e) => onUpdateSettings({ heySaraEnabled: e.target.checked })}
                className="h-4 w-4 accent-cyan-500"
              />
            </label>
            <label className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3 cursor-pointer">
              <span className="text-sm font-medium">Battery Saving Mode</span>
              <input
                type="checkbox"
                checked={settings.heySaraBatterySaver}
                onChange={(e) => onUpdateSettings({ heySaraBatterySaver: e.target.checked })}
                className="h-4 w-4 accent-cyan-500"
              />
            </label>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3">
              <div className="flex justify-between text-xs mb-1">
                <span>Wake Sensitivity</span>
                <span className="font-mono-tech text-cyan-500">
                  {Math.round(settings.heySaraSensitivity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1.0}
                step={0.05}
                value={settings.heySaraSensitivity}
                onChange={(e) =>
                  onUpdateSettings({ heySaraSensitivity: Number(e.target.value) })
                }
                className="w-full accent-cyan-500"
              />
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3">
              <div className="flex justify-between text-xs mb-1">
                <span>Listening Timeout</span>
                <span className="font-mono-tech text-cyan-500">{settings.heySaraTimeoutSec}s</span>
              </div>
              <input
                type="range"
                min={6}
                max={25}
                step={2}
                value={settings.heySaraTimeoutSec}
                onChange={(e) =>
                  onUpdateSettings({ heySaraTimeoutSec: Number(e.target.value) })
                }
                className="w-full accent-cyan-500"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-cyan-500" />
              Lock-Screen & Foreground Service Status
            </div>
            <p>
              In web preview, &ldquo;Hey Sara&rdquo; listens while this tab is active. On Android APK, background/screen-off wake-word requires Android&apos;s persistent Foreground Microphone Service notification and user-granted battery optimization exemption—Sara never bypasses OS privacy indicators.
            </p>
          </div>
        </section>
      )}

      {tab === 'voicematch' && (
        <section className="sara-glass rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
                <Fingerprint className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Voice Match Enrollment
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {voiceProfile.enrolled
                    ? `Enrolled for ${voiceProfile.ownerLabel} (${voiceProfile.sampleCount} samples · ${voiceProfile.centroidHz} Hz)`
                    : 'Not enrolled yet'}
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <span>Voice Match</span>
              <input
                type="checkbox"
                checked={settings.voiceMatchEnabled}
                onChange={(e) => onUpdateSettings({ voiceMatchEnabled: e.target.checked })}
                className="h-4 w-4 accent-cyan-500"
              />
            </label>
          </div>

          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
            <span>
              Voice matching checks acoustic spectral similarity locally and is never treated as guaranteed identity authentication. Sensitive device actions still require confirmation or Android biometrics.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={recordingSample}
              onClick={() => void handleRecordEnrollmentSample()}
              className="flex min-h-[44px] items-center gap-2 rounded-2xl bg-cyan-500 px-5 text-xs font-semibold text-slate-950 disabled:opacity-50"
            >
              <Mic className="h-4 w-4" />
              {recordingSample
                ? 'Listening (2.4s)... Speak now'
                : `Record Enrollment Sample (${samples.length}/3)`}
            </button>

            <button
              type="button"
              disabled={recordingSample || !voiceProfile.enrolled}
              onClick={() => void handleTestVoiceMatch()}
              className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-cyan-500/40 bg-cyan-500/15 px-4 text-xs font-semibold text-cyan-700 dark:text-cyan-200 disabled:opacity-40"
            >
              Verify My Voice
            </button>

            {voiceProfile.enrolled && (
              <button
                type="button"
                onClick={onDeleteVoiceProfile}
                className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-semibold text-rose-500"
              >
                <Trash2 className="h-4 w-4" />
                Delete Profile
              </button>
            )}
          </div>

          {verifyResult && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 flex items-center gap-3 text-sm">
              <CheckCircle2
                className={`h-5 w-5 ${verifyResult.matched ? 'text-emerald-500' : 'text-amber-500'}`}
              />
              <span>
                Acoustic similarity: <strong>{verifyResult.similarity}%</strong> —{' '}
                {verifyResult.matched ? 'Speaker matched profile.' : 'Low match confidence.'}
              </span>
            </div>
          )}
        </section>
      )}

      {tab === 'offline' && (
        <section className="sara-glass rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-500">
                {isOffline ? <WifiOff className="h-5 w-5 text-amber-500" /> : <Wifi className="h-5 w-5" />}
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Offline Assistant Engine
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isOffline
                    ? 'Offline Mode Active — Running local commands, timers, memories & files only'
                    : 'Online — Cloud AI active (Auto-switches to Offline Engine when connection drops)'}
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold">
              <span>Force Offline Mode</span>
              <input
                type="checkbox"
                checked={settings.offlineModeForced}
                onChange={(e) => onUpdateSettings({ offlineModeForced: e.target.checked })}
                className="h-4 w-4 accent-cyan-500"
              />
            </label>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!offlineInput.trim()) return;
              const res = onRunOfflineCommand(offlineInput.trim());
              setOfflineReply(res.replyText);
              setOfflineInput('');
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              type="text"
              value={offlineInput}
              onChange={(e) => setOfflineInput(e.target.value)}
              placeholder='Try offline: "2 minute timer", "time batao", "meri memory", "25 * 4"'
              className="min-h-[42px] flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 whitespace-nowrap"
            >
              Run Offline Command
            </button>
          </form>

          {offlineReply && (
            <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-3.5 text-xs text-slate-800 dark:text-cyan-100">
              {offlineReply}
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Queued Cloud Tasks ({offlineQueue.length})
              </span>
              <div className="flex gap-2">
                {offlineQueue.length > 0 && !isOffline && (
                  <button
                    type="button"
                    onClick={() => void onSyncOfflineQueue()}
                    className="flex items-center gap-1 rounded-lg bg-cyan-500/20 px-3 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-200"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Sync Now
                  </button>
                )}
                {offlineQueue.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearOfflineQueue}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px]"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            {offlineQueue.length === 0 ? (
              <p className="text-xs text-slate-400">
                No queued tasks. Eligible requests sent while offline appear here for sync when internet returns.
              </p>
            ) : (
              offlineQueue.map((q) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 text-xs space-y-1"
                >
                  <div className="font-semibold text-slate-900 dark:text-white">{q.prompt}</div>
                  <div className="text-[11px] text-slate-500">Status: {q.status}</div>
                  {q.result && <div className="text-slate-700 dark:text-slate-300">{q.result}</div>}
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
};
