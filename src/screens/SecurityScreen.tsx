import React, { useEffect, useState } from 'react';
import {
  Bell,
  Camera,
  Contact,
  Hand,
  Mic,
  OctagonAlert,
  RefreshCw,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import {
  BrainStatusResponse,
  PermissionSummary,
  SecurityActionLog,
  SmartTouchStateSnapshot,
} from '../types/sara';
import {
  checkAllPermissions,
  requestCameraPermission,
  requestMicrophonePermission,
  requestNotificationPermission,
} from '../services/capacitorBridge';

interface SecurityScreenProps {
  brainStatus: BrainStatusResponse | null;
  automationEnabledCount: number;
  totalAutomationCount: number;
  emergencyHalted: boolean;
  securityLogs: SecurityActionLog[];
  onEmergencyStop: () => void;
  onResumeSystems: () => void;
  onLogAction: (action: string, status: 'allowed' | 'confirmed' | 'blocked' | 'halted') => void;
  touchState?: SmartTouchStateSnapshot;
  onOpenTouchSettings?: () => Promise<void>;
}

export const SecurityScreen: React.FC<SecurityScreenProps> = ({
  brainStatus,
  automationEnabledCount,
  totalAutomationCount,
  emergencyHalted,
  securityLogs,
  onEmergencyStop,
  onResumeSystems,
  onLogAction,
  touchState,
  onOpenTouchSettings,
}) => {
  const [perms, setPerms] = useState<PermissionSummary>({
    microphone: 'prompt',
    camera: 'prompt',
    contacts: 'prompt',
    notifications: 'default',
  });

  const refreshPermissions = async () => {
    const res = await checkAllPermissions();
    setPerms(res);
  };

  useEffect(() => {
    void refreshPermissions();
  }, []);

  const handleRequestMic = async () => {
    const ok = await requestMicrophonePermission();
    onLogAction(
      ok ? 'Microphone permission granted' : 'Microphone permission denied',
      ok ? 'allowed' : 'blocked',
    );
    await refreshPermissions();
  };

  const handleRequestCamera = async () => {
    const ok = await requestCameraPermission();
    onLogAction(
      ok ? 'Camera permission granted' : 'Camera permission denied',
      ok ? 'allowed' : 'blocked',
    );
    await refreshPermissions();
  };

  const handleRequestNotifications = async () => {
    const res = await requestNotificationPermission();
    onLogAction(
      `Notification permission status: ${res}`,
      res === 'granted' ? 'allowed' : 'blocked',
    );
    await refreshPermissions();
  };

  const permRows = [
    {
      id: 'mic',
      label: 'Microphone Permission',
      status: perms.microphone,
      icon: Mic,
      actionLabel: 'Request Mic',
      onRequest: handleRequestMic,
    },
    {
      id: 'cam',
      label: 'Camera Permission',
      status: perms.camera,
      icon: Camera,
      actionLabel: 'Request Camera',
      onRequest: handleRequestCamera,
    },
    {
      id: 'contacts',
      label: 'Contacts Access',
      status: perms.contacts,
      icon: Contact,
      actionLabel: 'Verify Access',
      onRequest: () => {
        onLogAction('Contacts access requires Android APK READ_CONTACTS grant', 'allowed');
        void refreshPermissions();
      },
    },
    {
      id: 'notif',
      label: 'Notification Access',
      status: perms.notifications,
      icon: Bell,
      actionLabel: 'Enable Alerts',
      onRequest: handleRequestNotifications,
    },
    {
      id: 'accessibility',
      label: 'Smart Touch Accessibility',
      status: touchState?.permissionGranted
        ? `granted (${touchState.controlState})`
        : 'not granted',
      icon: Hand,
      actionLabel: 'Open Accessibility',
      onRequest: () => {
        if (onOpenTouchSettings) {
          void onOpenTouchSettings();
        }
        onLogAction('Opened Android Accessibility Settings for Smart Touch', 'allowed');
      },
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-24 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Security Dashboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Live permission status, API boundary health, audit log, and Emergency Stop
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void refreshPermissions()}
            className="flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" />
            Recheck
          </button>

          {emergencyHalted ? (
            <button
              type="button"
              onClick={onResumeSystems}
              className="flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:bg-emerald-500 dark:hover:bg-emerald-400"
            >
              <ShieldCheck className="h-4 w-4" />
              Re-Arm SARA Systems
            </button>
          ) : (
            <button
              type="button"
              onClick={onEmergencyStop}
              className="flex min-h-[42px] items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 shadow-lg shadow-rose-600/20"
            >
              <OctagonAlert className="h-4 w-4" />
              Emergency Stop
            </button>
          )}
        </div>
      </header>

      {/* Permission Management Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {permRows.map((row) => {
          const Icon = row.icon;
          const granted = row.status === 'granted';
          return (
            <div
              key={row.id}
              className="sara-glass flex items-center justify-between gap-4 rounded-2xl p-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl shrink-0 ${
                    granted
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-cyan-700 dark:text-cyan-300'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {row.label}
                  </div>
                  <div
                    className={`text-xs capitalize ${
                      granted
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : row.status === 'denied'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Status: {row.status}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={row.onRequest}
                className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {row.actionLabel}
              </button>
            </div>
          );
        })}
      </section>

      {/* API Status + Automation Status */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="sara-glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-semibold">
            <ShieldCheck className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
            Server API Boundary Status
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 border border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-700 dark:text-slate-300">
                Google Gemini Server Proxy
              </span>
              <span
                className={
                  brainStatus?.providers.gemini.configured
                    ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                    : 'text-amber-700 dark:text-amber-300 font-medium'
                }
              >
                {brainStatus?.providers.gemini.configured ? 'Protected & Active' : 'Secret Unset'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 border border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-700 dark:text-slate-300">Grok xAI Server Proxy</span>
              <span
                className={
                  brainStatus?.providers.grok.configured
                    ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                    : 'text-slate-500 dark:text-slate-400'
                }
              >
                {brainStatus?.providers.grok.configured ? 'Protected & Active' : 'Standby'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 border border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-700 dark:text-slate-300">ElevenLabs TTS Proxy</span>
              <span
                className={
                  brainStatus?.providers.elevenlabs.configured
                    ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                    : 'text-slate-500 dark:text-slate-400'
                }
              >
                {brainStatus?.providers.elevenlabs.configured
                  ? 'Protected & Active'
                  : 'Gemini Fallback'}
              </span>
            </div>
          </div>
        </div>

        <div className="sara-glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-semibold">
            <Workflow className="h-5 w-5 text-violet-600 dark:text-violet-300" />
            Automation & Guardrail Status
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 border border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-700 dark:text-slate-300">Master Guard State</span>
              <span
                className={
                  emergencyHalted
                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                    : 'text-emerald-700 dark:text-emerald-300 font-semibold'
                }
              >
                {emergencyHalted ? 'HALTED (Emergency Stop)' : 'Armed & Protected'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 border border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-700 dark:text-slate-300">Enabled Routines</span>
              <span className="font-mono-tech text-slate-900 dark:text-white">
                {automationEnabledCount} / {totalAutomationCount}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 border border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-700 dark:text-slate-300">
                Sensitive Action Prompting
              </span>
              <span className="text-cyan-700 dark:text-cyan-300 font-medium">
                Mandatory Confirmation
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Actions Audit Log */}
      <section className="sara-glass rounded-3xl p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Recent Actions
        </h2>
        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {securityLogs.map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800/70 bg-slate-50 dark:bg-slate-900/60 px-4 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`font-semibold uppercase ${
                    log.status === 'halted' || log.status === 'blocked'
                      ? 'text-rose-600 dark:text-rose-400'
                      : log.status === 'confirmed'
                        ? 'text-cyan-700 dark:text-cyan-300'
                        : 'text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {log.status}
                </span>
                <span className="text-slate-400 dark:text-slate-500">·</span>
                <span className="text-slate-800 dark:text-slate-200 truncate">{log.action}</span>
              </div>
              <span className="font-mono-tech text-slate-500 dark:text-slate-400">
                {new Date(log.timestamp).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
