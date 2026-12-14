import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  OtpDetectionEntry,
  OtpShieldConfig,
  SecurityActionLog,
} from '../types/sara';
import { analyzeLocalMessageForOtp } from '../services/otpShield';
import { isNativeAndroid, openAndroidSettings } from '../services/capacitorBridge';

interface OtpShieldScreenProps {
  config: OtpShieldConfig;
  recentLogs: SecurityActionLog[];
  onUpdateConfig: (updates: Partial<OtpShieldConfig>) => void;
  onLogSecurityAction: (
    action: string,
    status: 'allowed' | 'confirmed' | 'blocked' | 'halted',
  ) => void;
  onNotify: (msg: string) => void;
}

export const OtpShieldScreen: React.FC<OtpShieldScreenProps> = ({
  config,
  recentLogs,
  onUpdateConfig,
  onLogSecurityAction,
  onNotify,
}) => {
  // Ephemeral in-memory only OTP detections (NEVER written to localStorage or AI servers)
  const [detections, setDetections] = useState<OtpDetectionEntry[]>([]);
  const [unlockedId, setUnlockedId] = useState<string | null>(null);
  const [pinPromptForId, setPinPromptForId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [userPin, setUserPin] = useState('2580');

  // Local test message input for verifying OTP detection & phishing defense
  const [testSender, setTestSender] = useState('HDFC-BANK');
  const [testMessage, setTestMessage] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());

  // Auto-discard expired OTPs every second
  useEffect(() => {
    const id = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      setDetections((prev) => prev.filter((item) => item.expiresAt > current));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const handleInspectLocalMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!config.enabled) {
      onNotify('Turn on OTP Shield first.');
      return;
    }
    if (!config.smsPermissionGranted && !config.notificationAccessGranted) {
      onNotify('Grant SMS or Notification permission below before scanning messages.');
      return;
    }
    if (!testMessage.trim()) return;

    const result = analyzeLocalMessageForOtp({
      sender: testSender.trim(),
      body: testMessage.trim(),
      source: config.smsPermissionGranted ? 'sms' : 'notification',
      retentionSeconds: config.retentionSeconds,
    });

    if (result.isOtp && result.entry) {
      setDetections((prev) => [result.entry!, ...prev]);
      onLogSecurityAction(
        `OTP Shield isolated ${result.entry.serviceName} verification notice locally (auto-discard in ${config.retentionSeconds}s)`,
        result.suspiciousReason ? 'blocked' : 'allowed',
      );
      if (result.suspiciousReason) {
        onNotify('Suspicious OTP request warning triggered.');
      } else {
        onNotify(`Protected OTP from ${result.entry.serviceName} isolated locally.`);
      }
    } else if (result.suspiciousReason) {
      onLogSecurityAction(`Blocked suspicious message warning: ${result.suspiciousReason}`, 'blocked');
      onNotify(result.suspiciousReason);
    } else {
      onNotify('Classified as ordinary non-OTP message. No authentication code found.');
    }
    setTestMessage('');
  };

  const handleRequestReveal = (entryId: string) => {
    if (unlockedId === entryId) {
      setUnlockedId(null);
      return;
    }
    if (!config.requirePinToReveal) {
      setUnlockedId(entryId);
      return;
    }
    setPinInput('');
    setPinPromptForId(entryId);
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === userPin) {
      setUnlockedId(pinPromptForId);
      setPinPromptForId(null);
      onLogSecurityAction('Device PIN verified to view protected local OTP', 'confirmed');
    } else {
      onNotify('Incorrect verification PIN (default test PIN: 2580).');
    }
  };

  const otpLogs = recentLogs.filter((l) => l.category === 'otp' || l.action.toLowerCase().includes('otp'));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-24 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      {/* Header + Master Shield Toggle */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            OTP Shield
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Zero-leakage local authentication code protection & phishing defense
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !config.enabled;
            onUpdateConfig({ enabled: next });
            onLogSecurityAction(`OTP Shield turned ${next ? 'ON' : 'OFF'}`, next ? 'allowed' : 'halted');
          }}
          className={`flex min-h-[46px] items-center gap-2.5 rounded-2xl px-5 py-2.5 text-sm font-semibold transition-all whitespace-nowrap ${
            config.enabled
              ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          {config.enabled ? <ShieldCheck className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />}
          {config.enabled ? 'OTP Shield: ON' : 'OTP Shield: OFF'}
        </button>
      </header>

      {/* Hero Animated Shield Visualization & Security Metrics */}
      <section className="sara-glass rounded-3xl p-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
        <div className="flex flex-col items-center justify-center text-center lg:col-span-4">
          <div className="relative flex h-36 w-36 items-center justify-center">
            <div
              className={`absolute inset-0 rounded-full blur-2xl transition-opacity duration-500 ${
                config.enabled ? 'bg-emerald-400/25 animate-pulse' : 'bg-slate-500/10'
              }`}
            />
            <div
              className={`relative flex h-28 w-28 items-center justify-center rounded-3xl border-2 transition-colors ${
                config.enabled
                  ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-400'
                  : 'border-slate-500/40 bg-slate-800/30 text-slate-400'
              }`}
            >
              <Shield className="h-14 w-14" />
            </div>
          </div>
          <div className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white">
            {config.enabled ? 'Privacy Boundary Active' : 'Protection Paused'}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Zero AI cloud transmission · Ephemeral RAM storage only
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-8">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Recent Ephemeral OTPs</div>
            <div className="mt-1 font-mono-tech text-2xl font-semibold text-slate-900 dark:text-white">
              {detections.length}
            </div>
            <div className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-300">
              Auto-discarded after {config.retentionSeconds}s
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">AI Privacy Status</div>
            <div className="mt-1 text-sm font-semibold text-emerald-600 dark:text-emerald-300">
              Never Sent to Gemini or Grok
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Scrubbed from prompts, memories & logs
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">SMS Permission</div>
              <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                {config.smsPermissionGranted ? 'Granted' : 'Not Granted'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !config.smsPermissionGranted;
                onUpdateConfig({ smsPermissionGranted: next });
                onLogSecurityAction(
                  `OTP Shield SMS permission ${next ? 'granted' : 'revoked'}`,
                  next ? 'confirmed' : 'blocked',
                );
              }}
              className="min-h-[36px] rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold text-slate-800 dark:text-cyan-300"
            >
              {config.smsPermissionGranted ? 'Revoke' : 'Grant'}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Notification Access</div>
              <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                {config.notificationAccessGranted ? 'Granted' : 'Not Granted'}
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                if (isNativeAndroid()) {
                  await openAndroidSettings('notifications');
                }
                const next = !config.notificationAccessGranted;
                onUpdateConfig({ notificationAccessGranted: next });
                onLogSecurityAction(
                  `OTP Shield notification access ${next ? 'granted' : 'revoked'}`,
                  next ? 'confirmed' : 'blocked',
                );
              }}
              className="min-h-[36px] rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold text-slate-800 dark:text-cyan-300"
            >
              {config.notificationAccessGranted ? 'Revoke' : 'Grant'}
            </button>
          </div>
        </div>
      </section>

      {/* Local OTP Classifier & Phishing Shield Tester + Ephemeral Vault */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="sara-glass rounded-3xl p-5 space-y-4 lg:col-span-6">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Local On-Device OTP & Phishing Analyzer
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Runs 100% locally in memory. Distinguishes OTP notices from ordinary texts and warns against suspicious sharing requests.
          </p>

          <form onSubmit={handleInspectLocalMessage} className="space-y-3">
            <input
              type="text"
              value={testSender}
              onChange={(e) => setTestSender(e.target.value)}
              placeholder="Sender / Service (e.g., HDFC-BANK, Google)"
              className="min-h-[42px] w-full rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
            />
            <textarea
              rows={3}
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
              placeholder='Test locally: "Your HDFC OTP is 482910. Do not share." or "Urgent account blocked, share this OTP 123456"'
              className="w-full rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="min-h-[42px] w-full rounded-xl bg-cyan-500 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Inspect Locally (Zero Cloud Upload)
            </button>
          </form>

          {/* Ephemeral Protected OTP List */}
          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Ephemeral Protected Detections
              </span>
              {detections.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDetections([])}
                  className="flex items-center gap-1 text-rose-500 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Discard Now
                </button>
              )}
            </div>

            {detections.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-800 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No active OTPs in ephemeral memory. Lock-screen previews remain hidden.
              </p>
            ) : (
              detections.map((item) => {
                const secondsLeft = Math.max(0, Math.ceil((item.expiresAt - nowMs) / 1000));
                const isRevealed = unlockedId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/75 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {item.serviceName} · {item.sender}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tech">
                          {item.source.toUpperCase()} · Auto-discard in {secondsLeft}s
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRequestReveal(item.id)}
                        className="flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold text-slate-800 dark:text-cyan-300"
                      >
                        {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        {isRevealed ? item.rawCodeInMemoryOnly : item.maskedCode}
                      </button>
                    </div>

                    {item.suspiciousWarning && (
                      <div className="flex items-start gap-2 rounded-xl bg-rose-500/15 border border-rose-500/30 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{item.suspiciousWarning}</span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* OTP Shield Privacy & Security Settings */}
        <section className="sara-glass rounded-3xl p-5 space-y-4 lg:col-span-6">
          <div className="flex items-center gap-2 font-display text-base font-semibold text-slate-900 dark:text-white">
            <Lock className="h-5 w-5 text-emerald-500" />
            Privacy & Security Controls
          </div>

          <div className="space-y-2.5 text-sm">
            <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3 cursor-pointer">
              <span className="text-slate-800 dark:text-slate-200 text-xs sm:text-sm">
                Hide OTP values from lock screen
              </span>
              <input
                type="checkbox"
                checked={config.lockScreenHidden}
                onChange={(e) => onUpdateConfig({ lockScreenHidden: e.target.checked })}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3 cursor-pointer">
              <span className="text-slate-800 dark:text-slate-200 text-xs sm:text-sm">
                Require device PIN before revealing masked OTP
              </span>
              <input
                type="checkbox"
                checked={config.requirePinToReveal}
                onChange={(e) => onUpdateConfig({ requirePinToReveal: e.target.checked })}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3 cursor-pointer">
              <span className="text-slate-800 dark:text-slate-200 text-xs sm:text-sm">
                Warn about suspicious OTP requests
              </span>
              <input
                type="checkbox"
                checked={config.alertOnSuspicious}
                onChange={(e) => onUpdateConfig({ alertOnSuspicious: e.target.checked })}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3">
              <span className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                Temporary retention before auto-discard
              </span>
              <select
                value={config.retentionSeconds}
                onChange={(e) =>
                  onUpdateConfig({ retentionSeconds: Number(e.target.value) as 30 | 60 | 120 })
                }
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-mono-tech text-slate-900 dark:text-white"
              >
                <option value={30}>30s</option>
                <option value={60}>60s</option>
                <option value={120}>120s</option>
              </select>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3">
              <span className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                Unlock PIN (for OTP reveal)
              </span>
              <input
                type="password"
                maxLength={8}
                value={userPin}
                onChange={(e) => setUserPin(e.target.value)}
                className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-mono-tech text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
            Non-negotiable safeguards: Never share OTPs with unknown callers. SARA never forwards OTPs, never auto-fills third-party apps, and never sends OTP values to Gemini, Grok, or logs.
          </div>

          {otpLogs.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Recent OTP Security Activity
              </div>
              {otpLogs.slice(0, 4).map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between rounded-xl bg-slate-100 dark:bg-slate-900/70 px-3 py-2 text-[11px]"
                >
                  <span className="truncate text-slate-700 dark:text-slate-200">{l.action}</span>
                  <span className="font-mono-tech text-slate-500 ml-2 shrink-0">
                    {new Date(l.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* PIN Verification Dialog */}
      {pinPromptForId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form onSubmit={handleVerifyPin} className="sara-glass w-full max-w-sm rounded-3xl p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Device Authentication Required
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter your OTP Shield PIN to reveal this code temporarily (default: 2580).
            </p>
            <input
              type="password"
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter PIN"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-tech text-slate-900 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPinPromptForId(null)}
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-slate-950"
              >
                Verify & Reveal
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
