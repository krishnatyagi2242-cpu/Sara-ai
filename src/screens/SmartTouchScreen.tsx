import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Eye,
  FastForward,
  Hand,
  Image as ImageIcon,
  Keyboard,
  Menu as MenuIcon,
  MonitorUp,
  OctagonAlert,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  AiProviderId,
  DetectedScreenElement,
  SaraSettings,
  ScreenId,
  SmartTouchStateSnapshot,
  TouchActivityLogEntry,
  TouchActionType,
  TouchUnderstandingResult,
} from '../types/sara';
import { understandScreenForTouchApi } from '../services/api';
import {
  dispatchMediaControl,
  inspectCurrentScreenViaAccessibility,
  isNativeAndroid,
} from '../services/capacitorBridge';
import { assessTouchActionSafety, verifyTargetElement } from '../services/smartTouchSafety';

interface SmartTouchScreenProps {
  settings: SaraSettings;
  aiProvider: AiProviderId;
  isOffline: boolean;
  touchState: SmartTouchStateSnapshot;
  touchLogs: TouchActivityLogEntry[];
  pendingDraft?: {
    appName?: string;
    ocrText?: string;
    elements?: DetectedScreenElement[];
  } | null;
  onConsumePendingDraft?: () => void;
  onUpdateSettings: (updates: Partial<SaraSettings>) => void;
  onRefreshStatus: () => Promise<void>;
  onOpenAccessibilitySettings: () => Promise<void>;
  onStartControl: () => Promise<void>;
  onPauseControl: () => Promise<void>;
  onResumeControl: () => Promise<void>;
  onStopControl: () => Promise<void>;
  onEmergencyStop: () => Promise<void>;
  onClearEmergencyHalt: () => Promise<void>;
  onExecuteTouchAction: (params: {
    actionType: TouchActionType;
    targetLabel?: string;
    targetElementId?: string;
    textInput?: string;
    confirmedByUser?: boolean;
    requestedBy?: TouchActivityLogEntry['requestedBy'];
  }) => Promise<{
    ok: boolean;
    blocked?: boolean;
    requiresConfirmation?: boolean;
    error?: string;
    message?: string;
  }>;
  onLogActivity: (entry: Omit<TouchActivityLogEntry, 'id' | 'timestamp'>) => void;
  onClearLogs: () => Promise<void>;
  onSpeakText: (text: string) => void;
  onNavigate: (screen: ScreenId) => void;
  onNotify: (msg: string) => void;
}

export const SmartTouchScreen: React.FC<SmartTouchScreenProps> = ({
  settings,
  aiProvider,
  isOffline,
  touchState,
  touchLogs,
  pendingDraft,
  onConsumePendingDraft,
  onUpdateSettings,
  onRefreshStatus,
  onOpenAccessibilitySettings,
  onStartControl,
  onPauseControl,
  onResumeControl,
  onStopControl,
  onEmergencyStop,
  onClearEmergencyHalt,
  onExecuteTouchAction,
  onLogActivity,
  onClearLogs,
  onSpeakText,
  onNavigate,
  onNotify,
}) => {
  const nativeAndroid = isNativeAndroid();
  const [elements, setElements] = useState<DetectedScreenElement[]>([]);
  const [ocrText, setOcrText] = useState('');
  const [inspectedAppName, setInspectedAppName] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState('');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [targetLabelInput, setTargetLabelInput] = useState('');
  const [typeTextInput, setTypeTextInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [understanding, setUnderstanding] = useState<TouchUnderstandingResult | null>(null);
  const [skipAdOfferLabel, setSkipAdOfferLabel] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<{
    actionType: TouchActionType;
    targetLabel?: string;
    targetElementId?: string;
    textInput?: string;
    reason: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void onRefreshStatus();
  }, [onRefreshStatus]);

  useEffect(() => {
    if (pendingDraft) {
      if (pendingDraft.ocrText) setOcrText(pendingDraft.ocrText);
      if (pendingDraft.appName) setInspectedAppName(pendingDraft.appName);
      if (pendingDraft.elements && pendingDraft.elements.length > 0) {
        setElements(pendingDraft.elements);
      }
      onConsumePendingDraft?.();
    }
  }, [pendingDraft, onConsumePendingDraft]);

  const handleInspectLiveScreen = async () => {
    if (!nativeAndroid) {
      onNotify(
        'Live Accessibility inspection requires Android APK. Capture or upload a screenshot below for AI screen element analysis.',
      );
      return;
    }
    try {
      const snap = await inspectCurrentScreenViaAccessibility();
      setElements(snap.elements || []);
      setOcrText(snap.ocrText || '');
      setInspectedAppName(snap.appName || snap.packageName || 'Android App');
      setSkipAdOfferLabel(snap.hasSkipAdButton ? snap.skipAdLabel || 'Skip Ad' : '');
      onLogActivity({
        actionType: 'inspect_screen',
        targetElement: `${snap.elements.length} elements`,
        appName: snap.appName || 'Android App',
        status: snap.blockedPackage ? 'blocked' : 'success',
        detail: snap.blockedPackage
          ? 'Detected security-restricted package (payments/biometrics/installer).'
          : `Inspected ${snap.elements.length} visible elements.`,
        requestedBy: 'user_tap',
      });
      await onRefreshStatus();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to inspect Android screen.');
    }
  };

  const handleCaptureScreenshot = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      fileInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(1280, video.videoWidth || 1280);
      canvas.height = Math.min(720, video.videoHeight || 720);
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      stream.getTracks().forEach((t) => t.stop());
      const url = canvas.toDataURL('image/jpeg', 0.85);
      setPreviewUrl(url);
      setMimeType('image/jpeg');
      setImageBase64(url.split(',')[1] || '');
      onNotify('Screen captured for AI UI element verification.');
    } catch {
      onNotify('Screen capture cancelled.');
    }
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      setPreviewUrl(url);
      setMimeType(file.type || 'image/png');
      setImageBase64(url.includes(',') ? url.split(',')[1] : url);
    };
    reader.readAsDataURL(file);
  };

  const handleRunAiVerification = async (targetQuery = targetLabelInput) => {
    if (!imageBase64 && !ocrText.trim() && elements.length === 0) {
      onNotify('Inspect the live screen or capture/upload a screenshot first.');
      return;
    }
    if (isOffline) {
      onNotify('Offline Mode active: AI screen understanding requires an internet connection.');
      return;
    }
    setAnalyzing(true);
    try {
      const providerChoice: 'gemini' | 'groq' = aiProvider === 'groq' ? 'groq' : 'gemini';
      const result = await understandScreenForTouchApi({
        provider: providerChoice,
        imageBase64: imageBase64 || undefined,
        mimeType,
        ocrText,
        elements,
        appName: inspectedAppName || touchState.currentAppName,
        targetQuery,
        requestedAction: 'tap',
      });
      setUnderstanding(result);
      if (result.ocrText && !ocrText) {
        setOcrText(result.ocrText);
      }
      if (result.legitimateSkipAd?.available) {
        setSkipAdOfferLabel(result.legitimateSkipAd.label || 'Skip Ad');
      }
      onLogActivity({
        actionType: 'ai_verify_screen',
        targetElement: result.verifiedTarget?.found
          ? result.verifiedTarget.label
          : `${result.categories.buttons.length} buttons`,
        appName: result.appName || inspectedAppName || 'Screen',
        status: result.blocked ? 'blocked' : 'success',
        detail: result.screenSummary,
        requestedBy: 'user_tap',
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Screen understanding failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const requestAction = async (
    actionType: TouchActionType,
    opts?: { targetLabel?: string; targetElementId?: string; textInput?: string },
  ) => {
    const label = (opts?.targetLabel ?? targetLabelInput).trim();
    const safety = assessTouchActionSafety({
      actionType,
      targetLabel: label,
      textInput: opts?.textInput ?? typeTextInput,
      packageName: touchState.currentPackage,
      appName: touchState.currentAppName,
      requireConfirmForSkipAd: settings.smartTouchRequireConfirmForSkipAd,
    });

    if (safety.blocked) {
      onNotify(safety.blockedReason);
      onLogActivity({
        actionType,
        targetElement: label || actionType,
        appName: touchState.currentAppName || 'Unknown',
        status: 'blocked',
        detail: safety.blockedReason,
        requestedBy: 'user_tap',
      });
      return;
    }

    if (actionType === 'tap' && elements.length > 0 && label) {
      const verification = verifyTargetElement(elements, label);
      if (!verification.found) {
        onNotify(verification.reason);
        onLogActivity({
          actionType: 'tap',
          targetElement: label,
          appName: touchState.currentAppName || 'Unknown',
          status: 'failed',
          detail: verification.reason,
          requestedBy: 'user_tap',
        });
        return;
      }
    }

    if (safety.requiresConfirmation) {
      setPendingConfirm({
        actionType,
        targetLabel: label,
        targetElementId: opts?.targetElementId,
        textInput: opts?.textInput ?? typeTextInput,
        reason: safety.confirmationReason,
      });
      return;
    }

    const res = await onExecuteTouchAction({
      actionType,
      targetLabel: label,
      targetElementId: opts?.targetElementId,
      textInput: opts?.textInput ?? typeTextInput,
      confirmedByUser: false,
      requestedBy: 'user_tap',
    });

    if (res.requiresConfirmation) {
      setPendingConfirm({
        actionType,
        targetLabel: label,
        targetElementId: opts?.targetElementId,
        textInput: opts?.textInput ?? typeTextInput,
        reason: res.error || 'Explicit user confirmation required for this UI target.',
      });
    }
  };

  const confirmAndRunPending = async () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm;
    setPendingConfirm(null);
    await onExecuteTouchAction({
      actionType: action.actionType,
      targetLabel: action.targetLabel,
      targetElementId: action.targetElementId,
      textInput: action.textInput,
      confirmedByUser: true,
      requestedBy: 'user_tap',
    });
    if (action.actionType === 'skip_ad') {
      setSkipAdOfferLabel('');
    }
  };

  const handleMediaAction = async (cmd: 'play_pause' | 'next' | 'previous') => {
    const res = await dispatchMediaControl(cmd);
    onLogActivity({
      actionType: `media_${cmd}`,
      targetElement: `Media ${cmd}`,
      appName: touchState.currentAppName || 'Media Player',
      status: res.dispatched ? 'success' : 'blocked',
      detail: res.detail,
      requestedBy: 'user_tap',
    });
    onNotify(res.detail);
  };

  const stateColor =
    touchState.controlState === 'active'
      ? 'text-emerald-700 dark:text-emerald-300'
      : touchState.controlState === 'paused'
        ? 'text-amber-700 dark:text-amber-300'
        : touchState.controlState === 'emergency_halted'
          ? 'text-rose-700 dark:text-rose-300'
          : 'text-slate-600 dark:text-slate-300';

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pb-28 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUploadImage}
      />

      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 shrink-0">
            <Hand className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
              Smart Touch Control
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Let Sara interact with your screen with your permission.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void onRefreshStatus()}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 whitespace-nowrap"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh Status
          </button>

          {touchState.controlState === 'emergency_halted' ? (
            <button
              type="button"
              onClick={() => void onClearEmergencyHalt()}
              className="flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 px-4 text-xs font-semibold text-white dark:text-slate-950 hover:bg-emerald-500 whitespace-nowrap"
            >
              <ShieldCheck className="h-4 w-4" />
              Re-Arm Smart Touch
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onEmergencyStop()}
              className="flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500 shadow-lg shadow-rose-600/20 whitespace-nowrap"
            >
              <OctagonAlert className="h-4 w-4" />
              Emergency Stop
            </button>
          )}
        </div>
      </header>

      {/* Live Status & Telemetry Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sara-glass rounded-2xl p-4 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Live Control Status</div>
          <div className={`text-base font-semibold capitalize ${stateColor}`}>
            {touchState.controlState.replace('_', ' ')}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Status Indicator: {touchState.indicatorVisible ? 'Visible in Notification Bar' : 'Hidden'}
          </div>
        </div>

        <div className="sara-glass rounded-2xl p-4 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Accessibility Permission</div>
          <div
            className={`text-base font-semibold ${
              touchState.permissionGranted
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-amber-700 dark:text-amber-300'
            }`}
          >
            {touchState.permissionGranted ? 'Granted by User' : 'Not Granted'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {nativeAndroid ? 'Android Accessibility Service' : 'Requires Android APK'}
          </div>
        </div>

        <div className="sara-glass rounded-2xl p-4 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Current App Name</div>
          <div className="text-base font-semibold text-slate-900 dark:text-white truncate">
            {inspectedAppName || touchState.currentAppName || 'Standby'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {touchState.currentPackage || 'Foreground context tracked when active'}
          </div>
        </div>

        <div className="sara-glass rounded-2xl p-4 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Last Element / Action</div>
          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {touchState.lastDetectedElement || 'No element detected yet'}
          </div>
          <div className="text-xs text-cyan-700 dark:text-cyan-300 truncate">
            {touchState.lastActionPerformed || 'Waiting for user command'}
          </div>
        </div>
      </section>

      {/* Master Enable, Permission Rationale & Session Controls */}
      <section className="sara-glass rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.smartTouchEnabled}
              onChange={(e) => {
                const enabled = e.target.checked;
                onUpdateSettings({ smartTouchEnabled: enabled });
                if (!enabled) void onStopControl();
                onLogActivity({
                  actionType: 'toggle_smart_touch',
                  targetElement: 'Master Smart Touch Switch',
                  appName: 'Sara Settings',
                  status: 'permission_change',
                  detail: enabled
                    ? 'User enabled Smart Touch Control setting.'
                    : 'User disabled Smart Touch Control setting.',
                  requestedBy: 'user_tap',
                });
              }}
              className="h-5 w-5 accent-cyan-500"
            />
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Enable Smart Touch Control
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Disabled by default. Never triggers hidden background actions.
              </div>
            </div>
          </label>

          <button
            type="button"
            onClick={() => void onOpenAccessibilitySettings()}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 text-xs font-semibold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/25 whitespace-nowrap"
          >
            <ShieldCheck className="h-4 w-4" />
            {nativeAndroid ? 'Open Android Accessibility Settings' : 'Android Accessibility Info'}
          </button>
        </div>

        {/* Permission Rationale & Safeguards Notice */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            Strict Accessibility & User Safety Guarantee
          </div>
          <p>
            Sara only inspects active UI elements or dispatches taps/swipes after you explicitly turn on
            Android Accessibility Service and press Start. Whenever active or paused, an ongoing Android
            notification stays visible with instant Pause and Stop controls.
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Blocked automatically: CAPTCHAs, biometric/PIN prompts, banking/UPI/billing apps, password
            fields, FLAG_SECURE screens, and non-skippable ad countdowns.
          </p>
        </div>

        {/* Control Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!settings.smartTouchEnabled}
            onClick={() => void onStartControl()}
            className="flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 px-4 text-xs font-semibold text-white dark:text-slate-950 hover:bg-emerald-500 disabled:opacity-40 whitespace-nowrap"
          >
            <Play className="h-4 w-4" />
            Start Screen Control
          </button>

          {touchState.controlState === 'paused' ? (
            <button
              type="button"
              onClick={() => void onResumeControl()}
              className="flex min-h-[44px] items-center gap-2 rounded-xl bg-cyan-600 dark:bg-cyan-500 px-4 text-xs font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              Resume Control
            </button>
          ) : (
            <button
              type="button"
              disabled={touchState.controlState !== 'active'}
              onClick={() => void onPauseControl()}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 text-xs font-semibold text-amber-800 dark:text-amber-200 disabled:opacity-40 whitespace-nowrap"
            >
              <Pause className="h-4 w-4" />
              Pause Screen Control
            </button>
          )}

          <button
            type="button"
            onClick={() => void onStopControl()}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-4 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-rose-400 whitespace-nowrap"
          >
            <Square className="h-4 w-4" />
            Stop Screen Control
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="ml-auto flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
          >
            Open Settings Section
          </button>
        </div>
      </section>

      {/* Legitimate Skip Ad Prompt Banner */}
      {skipAdOfferLabel && (
        <section className="rounded-3xl border border-amber-500/50 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <FastForward className="h-5 w-5 text-amber-600 dark:text-amber-300 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Visible &quot;{skipAdOfferLabel}&quot; button detected
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Sara verified a legitimate clickable Skip Ad button. Confirm below if you want Sara to press it.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSkipAdOfferLabel('')}
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={() => void requestAction('skip_ad', { targetLabel: skipAdOfferLabel })}
              className="min-h-[40px] rounded-xl bg-amber-500 px-4 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap"
            >
              Press {skipAdOfferLabel}
            </button>
          </div>
        </section>
      )}

      {/* Confirmation Modal */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="sara-glass w-full max-w-md rounded-3xl p-6 space-y-4 border border-amber-500/40">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-6 w-6 text-amber-500 shrink-0" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Confirm Screen Interaction
              </h2>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300">{pendingConfirm.reason}</p>
            <div className="rounded-2xl bg-slate-100 dark:bg-slate-950 p-3 text-xs text-slate-700 dark:text-slate-300 space-y-1">
              <div>
                Action: <strong className="uppercase">{pendingConfirm.actionType}</strong>
              </div>
              {pendingConfirm.targetLabel && (
                <div>
                  Verified Target: <strong>{pendingConfirm.targetLabel}</strong>
                </div>
              )}
              {pendingConfirm.textInput && (
                <div>
                  Text to Enter: <strong>{pendingConfirm.textInput}</strong>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmAndRunPending()}
                className="min-h-[44px] rounded-xl bg-cyan-600 dark:bg-cyan-500 px-4 text-xs font-semibold text-white dark:text-slate-950 hover:bg-cyan-500"
              >
                Confirm &amp; Execute
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Split Workspace: AI Element Inspector & Touch Gesture Console */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left: AI Screen Understanding & OCR Verification */}
        <div className="sara-glass rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Eye className="h-4 w-4 text-cyan-500" />
              AI Screen Understanding &amp; OCR
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Engine: {aiProvider === 'groq' ? 'Groq + Gemini Vision' : 'Google Gemini'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {nativeAndroid && (
              <button
                type="button"
                onClick={() => void handleInspectLiveScreen()}
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-cyan-600 dark:bg-cyan-500 px-3.5 text-xs font-semibold text-white dark:text-slate-950 whitespace-nowrap"
              >
                <Hand className="h-4 w-4" />
                Inspect Live Screen
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCaptureScreenshot()}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-cyan-400 whitespace-nowrap"
            >
              <MonitorUp className="h-4 w-4 text-cyan-500" />
              Capture Screen
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-cyan-400 whitespace-nowrap"
            >
              <ImageIcon className="h-4 w-4 text-cyan-500" />
              Upload Screenshot
            </button>
            <button
              type="button"
              disabled={analyzing}
              onClick={() => void handleRunAiVerification()}
              className="flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
            >
              <CheckCircle2 className="h-4 w-4" />
              {analyzing ? 'Verifying UI...' : 'Identify Elements (AI)'}
            </button>
          </div>

          {previewUrl && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-black/50">
              <img
                src={previewUrl}
                alt="Screen under inspection"
                className="max-h-56 w-full object-contain"
              />
            </div>
          )}

          {understanding && (
            <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">
                  AI Screen Breakdown · {understanding.providerUsed.toUpperCase()}
                </span>
                {understanding.screenSummary && (
                  <button
                    type="button"
                    onClick={() => onSpeakText(understanding.screenSummary)}
                    className="flex items-center gap-1 text-cyan-700 dark:text-cyan-300 font-medium"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Read Summary
                  </button>
                )}
              </div>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {understanding.screenSummary}
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    ['Buttons', understanding.categories.buttons],
                    ['Text Fields', understanding.categories.textFields],
                    ['Menus & Options', understanding.categories.menus],
                    ['Dialogs & Prompts', understanding.categories.dialogs],
                    ['Navigation Controls', understanding.categories.navigationControls],
                    ['Skip Ad Buttons', understanding.categories.skipAdButtons],
                    ['Loading States', understanding.categories.loadingStates],
                    ['Error Messages', understanding.categories.errorMessages],
                  ] as const
                ).map(([catTitle, list]) =>
                  list.length > 0 ? (
                    <div
                      key={catTitle}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5"
                    >
                      <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                        {catTitle}
                      </div>
                      <div className="space-y-1 text-slate-600 dark:text-slate-400">
                        {list.slice(0, 5).map((item, idx) => (
                          <button
                            key={`${catTitle}-${idx}`}
                            type="button"
                            onClick={() => setTargetLabelInput(item)}
                            className="block w-full truncate text-left hover:text-cyan-600 dark:hover:text-cyan-300"
                          >
                            • {item}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null,
                )}
              </div>
            </div>
          )}

          {elements.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Detected Interactive Elements ({elements.length})
              </div>
              <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                {elements.map((el) => (
                  <div
                    key={el.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-white truncate">
                        {el.label}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {el.role.replace('_', ' ')} {el.clickable ? '· Tap ready' : ''}{' '}
                        {el.editable ? '· Editable' : ''}
                      </div>
                    </div>
                    {!el.isPassword && (
                      <button
                        type="button"
                        onClick={() => {
                          setTargetLabelInput(el.label);
                          if (el.role === 'skip_ad') {
                            void requestAction('skip_ad', {
                              targetLabel: el.label,
                              targetElementId: el.id,
                            });
                          } else {
                            void requestAction('tap', {
                              targetLabel: el.label,
                              targetElementId: el.id,
                            });
                          }
                        }}
                        className="min-h-[34px] rounded-lg bg-cyan-500/15 px-3 font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/25 shrink-0"
                      >
                        {el.role === 'skip_ad' ? 'Skip Ad' : 'Tap'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {ocrText && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Visible OCR Text (Sensitive Passwords/OTPs Redacted)
                </span>
                <button
                  type="button"
                  onClick={() => onSpeakText(ocrText.slice(0, 600))}
                  className="text-xs font-medium text-cyan-700 dark:text-cyan-300 flex items-center gap-1"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Speak Text
                </button>
              </div>
              <pre className="max-h-36 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans">
                {ocrText}
              </pre>
            </div>
          )}
        </div>

        {/* Right: Verified Gesture & Interaction Executor */}
        <div className="sara-glass rounded-3xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Hand className="h-4 w-4 text-cyan-500" />
            Verified Screen Interactions
          </h2>

          {/* Tap Target Form */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tap Visible Button or Option (Verified Before Tapping)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={targetLabelInput}
                onChange={(e) => setTargetLabelInput(e.target.value)}
                placeholder="e.g., Next, Subscribe, Settings, Play"
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void requestAction('tap', { targetLabel: targetLabelInput })}
                className="min-h-[44px] rounded-xl bg-cyan-600 dark:bg-cyan-500 px-4 text-xs font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 whitespace-nowrap"
              >
                Verify &amp; Tap
              </button>
            </div>
          </div>

          {/* Type Into Field */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Type Text into User-Selected Field (Password fields blocked)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={typeTextInput}
                onChange={(e) => setTypeTextInput(e.target.value)}
                placeholder="Text to type into active/target field..."
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  void requestAction('type_text', {
                    targetLabel: targetLabelInput,
                    textInput: typeTextInput,
                  })
                }
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-4 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-cyan-400 whitespace-nowrap"
              >
                <Keyboard className="h-4 w-4 text-cyan-500" />
                Type Text
              </button>
            </div>
          </div>

          {/* Directional & Navigation Controls */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Navigation, Scroll &amp; Swipe Controls
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => void requestAction('scroll_down')}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-cyan-400"
              >
                <ArrowDown className="h-4 w-4 text-cyan-500" /> Scroll Down
              </button>
              <button
                type="button"
                onClick={() => void requestAction('scroll_up')}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-cyan-400"
              >
                <ArrowUp className="h-4 w-4 text-cyan-500" /> Scroll Up
              </button>
              <button
                type="button"
                onClick={() => void requestAction('back')}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-cyan-400"
              >
                <ArrowLeft className="h-4 w-4 text-cyan-500" /> Navigate Back
              </button>
              <button
                type="button"
                onClick={() => void requestAction('swipe_left')}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-cyan-400"
              >
                <ArrowLeft className="h-4 w-4 text-blue-500" /> Swipe Left
              </button>
              <button
                type="button"
                onClick={() => void requestAction('swipe_right')}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-cyan-400"
              >
                <ArrowRight className="h-4 w-4 text-blue-500" /> Swipe Right
              </button>
              <button
                type="button"
                onClick={() => void requestAction('open_menu')}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-cyan-400"
              >
                <MenuIcon className="h-4 w-4 text-violet-500" /> Open Menu
              </button>
            </div>
          </div>

          {/* Media & Safe Skip Ad Controls */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Supported Media &amp; Skip Ad Controls
              </span>
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.smartTouchRequireConfirmForSkipAd}
                  onChange={(e) =>
                    onUpdateSettings({ smartTouchRequireConfirmForSkipAd: e.target.checked })
                  }
                  className="accent-cyan-500"
                />
                Confirm before Skip Ad
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleMediaAction('play_pause')}
                className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <Play className="h-3.5 w-3.5 text-cyan-500" /> Play / Pause
              </button>
              <button
                type="button"
                onClick={() => void handleMediaAction('next')}
                className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <SkipForward className="h-3.5 w-3.5 text-cyan-500" /> Next Track
              </button>
              <button
                type="button"
                onClick={() => void requestAction('skip_ad', { targetLabel: 'Skip Ad' })}
                className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 text-xs font-semibold text-amber-800 dark:text-amber-200"
              >
                <FastForward className="h-3.5 w-3.5" /> Detect &amp; Offer Skip Ad
              </button>
            </div>
          </div>

          {/* Quick Voice Phrase Reference */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 text-xs space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Supported Voice Commands
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              &quot;Sara, screen control start karo&quot; · &quot;Sara, is button par click karo&quot; ·
              &quot;Sara, page scroll karo&quot; · &quot;Sara, back jao&quot; · &quot;Sara, skip ad button dabao&quot; ·
              &quot;Sara, screen control pause karo&quot; · &quot;Sara, screen control band karo&quot;
            </p>
          </div>
        </div>
      </section>

      {/* Screen Interaction Activity Logs */}
      <section className="sara-glass rounded-3xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Screen Interaction History ({touchLogs.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              User-requested actions, timestamps, success/failure outcomes, and permission changes
            </p>
          </div>
          {touchLogs.length > 0 && (
            <button
              type="button"
              onClick={() => void onClearLogs()}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Logs
            </button>
          )}
        </div>

        {touchLogs.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No screen interactions or permission changes recorded yet.
          </p>
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {touchLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-2.5 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`font-semibold uppercase ${
                        log.status === 'blocked' || log.status === 'failed'
                          ? 'text-rose-600 dark:text-rose-400'
                          : log.status === 'confirmed' || log.status === 'permission_change'
                            ? 'text-cyan-700 dark:text-cyan-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {log.status.replace('_', ' ')}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {log.actionType}
                    </span>
                    {log.targetElement && (
                      <>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-700 dark:text-slate-200">
                          {log.targetElement}
                        </span>
                      </>
                    )}
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {log.appName} ({log.requestedBy})
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{log.detail}</div>
                </div>
                <span className="font-mono-tech text-slate-500 dark:text-slate-400 shrink-0">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
