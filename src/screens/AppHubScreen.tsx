import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  FastForward,
  Instagram,
  Languages,
  MessageCircle,
  MonitorUp,
  Music,
  Pause,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings as SettingsIcon,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  Youtube,
} from 'lucide-react';
import {
  ContactItem,
  SaraSettings,
  SmartPlan,
  WhatsAppNotificationEntry,
} from '../types/sara';
import {
  analyzeWhatsAppMessageApi,
  planSmartCommand,
  streamChatCompletion,
} from '../services/api';
import {
  dispatchMediaControl,
  isNativeAndroid,
  launchTargetApp,
  openAndroidSettings,
  openInstagramTarget,
  openWhatsAppChat,
  openYouTubeSearch,
  setDeviceVolume,
} from '../services/capacitorBridge';
import { containsOtpPattern } from '../services/otpShield';

export type HubTab = 'planner' | 'youtube' | 'instagram' | 'whatsapp';

interface AppHubScreenProps {
  initialTab?: HubTab;
  settings: SaraSettings;
  contacts: ContactItem[];
  waNotifications: WhatsAppNotificationEntry[];
  volume: number;
  emergencyHalted: boolean;
  onChangeVolume: (val: number) => void;
  onAddWaNotification: (entry: WhatsAppNotificationEntry) => void;
  onUpdateWaNotification: (id: string, updates: Partial<WhatsAppNotificationEntry>) => void;
  onExecuteBuiltInAction: (actionKey: string, param?: string) => Promise<string>;
  onRequestConfirmation: (opts: {
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  }) => void;
  onLogSecurityAction: (
    action: string,
    status: 'allowed' | 'confirmed' | 'blocked',
  ) => void;
  onNotify: (msg: string) => void;
}

export const AppHubScreen: React.FC<AppHubScreenProps> = ({
  initialTab = 'planner',
  settings,
  contacts,
  waNotifications,
  volume,
  emergencyHalted,
  onChangeVolume,
  onAddWaNotification,
  onUpdateWaNotification,
  onExecuteBuiltInAction,
  onRequestConfirmation,
  onLogSecurityAction,
  onNotify,
}) => {
  const [tab, setTab] = useState<HubTab>(initialTab);

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Universal App & Smart Decision Engine state
  const [plannerInput, setPlannerInput] = useState('');
  const [clarificationReply, setClarificationReply] = useState('');
  const [planning, setPlanning] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<SmartPlan | null>(null);
  const [stepStatuses, setStepStatuses] = useState<Record<number, string>>({});

  // YouTube state
  const [ytQuery, setYtQuery] = useState('');
  const [ytType, setYtType] = useState<'video' | 'song'>('video');
  const [ytStatusNote, setYtStatusNote] = useState<string | null>(null);

  // Instagram state
  const [igQuery, setIgQuery] = useState('');
  const [igSearchMode, setIgSearchMode] = useState<'topic' | 'account'>('topic');
  const [igScreenExplanation, setIgScreenExplanation] = useState<string | null>(null);
  const [igExplaining, setIgExplaining] = useState(false);

  // WhatsApp Smart Assistant state
  const [waPermissionGranted, setWaPermissionGranted] = useState(false);
  const [waSimSender, setWaSimSender] = useState('');
  const [waSimText, setWaSimText] = useState('');
  const [waDraftPhone, setWaDraftPhone] = useState('');
  const [waDraftBody, setWaDraftBody] = useState('');
  const [waTargetLang, setWaTargetLang] = useState<'en' | 'hi'>('en');
  const [waAnalyzingId, setWaAnalyzingId] = useState<string | null>(null);

  // 1. Smart Decision Engine handlers
  const handleRunPlanner = async (commandText: string, extraContext?: string) => {
    if (!commandText.trim() || emergencyHalted) return;
    setPlanning(true);
    setStepStatuses({});
    try {
      const plan = await planSmartCommand(commandText, extraContext);
      setCurrentPlan(plan);
      onLogSecurityAction(`Smart Decision Engine planned: ${plan.intentSummary}`, 'allowed');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to plan command.');
    } finally {
      setPlanning(false);
    }
  };

  const executePlanStep = async (idx: number, step: SmartPlan['steps'][number]) => {
    if (emergencyHalted) return;
    const run = async () => {
      setStepStatuses((prev) => ({ ...prev, [idx]: 'Running...' }));
      try {
        const result = await onExecuteBuiltInAction(step.actionKey, step.param);
        setStepStatuses((prev) => ({ ...prev, [idx]: result }));
      } catch (err) {
        setStepStatuses((prev) => ({
          ...prev,
          [idx]: `Failed: ${err instanceof Error ? err.message : 'Unsupported'}`,
        }));
      }
    };

    if (step.sensitive && settings.requireSensitiveConfirmation) {
      onRequestConfirmation({
        title: `Confirm Step: ${step.title}`,
        description: `SARA wants to execute "${step.title}"${step.param ? ` (${step.param})` : ''}. Approve this action?`,
        confirmLabel: 'Approve Step',
        onConfirm: () => {
          onLogSecurityAction(`Approved planned step: ${step.title}`, 'confirmed');
          void run();
        },
      });
    } else {
      await run();
    }
  };

  // 2. YouTube AI Controller handlers
  const handleYtSearch = async (musicOnly = false) => {
    if (!settings.youtubeSearchEnabled) {
      onNotify('YouTube Search is disabled in Settings.');
      return;
    }
    const q = ytQuery.trim();
    if (!q) return;
    const finalQuery = ytType === 'song' && !musicOnly ? `${q} song` : q;
    const url = await openYouTubeSearch(finalQuery, musicOnly);
    onLogSecurityAction(`Opened YouTube search: ${finalQuery}`, 'allowed');
    setYtStatusNote(
      `Opened ${musicOnly ? 'YouTube Music' : 'YouTube'} search (${url}). Playback confirmation stays inside YouTube.`,
    );
  };

  const handleYtMediaControl = async (cmd: 'play' | 'pause' | 'next' | 'previous') => {
    if (!settings.youtubePlaybackControls) {
      onNotify('YouTube playback controls are disabled in Settings.');
      return;
    }
    if ((cmd === 'next' || cmd === 'previous') && !settings.youtubeNextPrevEnabled) {
      onNotify('Next/Previous controls are disabled in Settings.');
      return;
    }
    const res = await dispatchMediaControl(cmd);
    setYtStatusNote(
      res.dispatched
        ? `Sent "${cmd}" media key. Verified playback state: ${res.confirmedByTargetApp ? 'Confirmed' : 'Unconfirmed by YouTube'}.`
        : res.detail,
    );
  };

  // 3. Instagram AI Controller handlers
  const handleExplainSharedScreen = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      onNotify('Explicit screen sharing capture is not supported in this browser/WebView.');
      return;
    }
    setIgExplaining(true);
    setIgScreenExplanation(null);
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

      const base64 = canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
      let explanation = '';
      await streamChatCompletion({
        provider: 'gemini',
        model: 'gemini-4-hydrogen',
        message:
          'Explain what is visible on this shared screen clearly and concisely (e.g., Instagram Reel topic, creator context, or visual elements).',
        history: [],
        language: settings.language,
        responseStyle: 'concise',
        memoriesContext: '',
        userName: settings.userName,
        attachments: [
          {
            id: 'ig-screen',
            name: 'shared-screen.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: base64.length,
            kind: 'screen',
            dataBase64: base64,
          },
        ],
        onToken: (tok) => {
          explanation += tok;
          setIgScreenExplanation(explanation);
        },
      });
      onLogSecurityAction('Analyzed explicitly shared screen frame', 'allowed');
    } catch {
      onNotify('Screen sharing cancelled or unavailable.');
    } finally {
      setIgExplaining(false);
    }
  };

  // 4. WhatsApp Smart Assistant handlers
  const handleAnalyzeWa = async (entry: WhatsAppNotificationEntry) => {
    if (!waPermissionGranted) {
      onNotify('Enable notification reading permission above first.');
      return;
    }
    if (containsOtpPattern(entry.message)) {
      onNotify('OTP detected in notification — blocked from external AI by OTP Shield.');
      onUpdateWaNotification(entry.id, {
        summary: 'Protected OTP message detected locally. Never forwarded to external AI.',
        translation: 'Masked by OTP Shield privacy boundary.',
        suggestedReplies: ['Cannot share OTP codes.'],
      });
      return;
    }
    setWaAnalyzingId(entry.id);
    try {
      const res = await analyzeWhatsAppMessageApi({
        sender: entry.sender,
        messageText: entry.message,
        targetLanguage: waTargetLang,
      });
      onUpdateWaNotification(entry.id, {
        summary: res.summary,
        translation: res.translation,
        suggestedReplies: res.suggestedReplies,
      });
      onLogSecurityAction(`Analyzed WhatsApp notification from ${entry.sender}`, 'allowed');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to analyze notification.');
    } finally {
      setWaAnalyzingId(null);
    }
  };

  const tabs: Array<{ id: HubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'planner', label: 'Smart Planner & Apps', icon: Compass },
    { id: 'youtube', label: 'YouTube AI', icon: Youtube },
    { id: 'instagram', label: 'Instagram AI', icon: Instagram },
    { id: 'whatsapp', label: 'WhatsApp Assistant', icon: MessageCircle },
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-24 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Smart App Control & Decision Hub
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Universal multi-step planner, YouTube, Instagram, and WhatsApp assistant
          </p>
        </div>
      </header>

      {/* Hub Tab Selector */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-2xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'border-cyan-500 bg-cyan-500 text-slate-950'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:border-cyan-400/50'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: SMART DECISION ENGINE & UNIVERSAL APP ASSISTANT */}
      {tab === 'planner' && (
        <div className="space-y-5">
          <section className="sara-glass rounded-3xl p-5 space-y-4">
            <div className="flex items-center gap-2.5 font-display font-semibold text-slate-900 dark:text-white">
              <Sparkles className="h-5 w-5 text-cyan-500 dark:text-cyan-300" />
              Smart Decision Engine & Universal App Assistant
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleRunPlanner(plannerInput);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={plannerInput}
                onChange={(e) => setPlannerInput(e.target.value)}
                placeholder='Try: "Open YouTube and search for cricket" or "Instagram par technology reels search karo"'
                className="min-h-[46px] flex-1 rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={planning || !plannerInput.trim()}
                className="min-h-[46px] rounded-xl bg-cyan-500 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 whitespace-nowrap"
              >
                {planning ? 'Planning...' : 'Plan & Verify'}
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {[
                'Open YouTube and search for cricket',
                'Instagram par technology reels search karo',
                'WhatsApp open karo',
                'Phone settings kholo',
                'Open camera',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setPlannerInput(preset);
                    void handleRunPlanner(preset);
                  }}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:border-cyan-400/50"
                >
                  {preset}
                </button>
              ))}
            </div>
          </section>

          {/* Structured Plan Breakdown */}
          {currentPlan && (
            <section className="sara-glass rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-cyan-600 dark:text-cyan-300 font-semibold uppercase tracking-wide">
                    Target: {currentPlan.targetApp}
                  </div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    {currentPlan.intentSummary}
                  </h2>
                </div>
                {currentPlan.requiresConfirmation && (
                  <span className="text-xs font-medium text-amber-600 dark:text-amber-300">
                    Confirmation Required for Sensitive Steps
                  </span>
                )}
              </div>

              {currentPlan.limitationNote && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{currentPlan.limitationNote}</span>
                </div>
              )}

              {currentPlan.needsClarification && currentPlan.clarifyingQuestion && (
                <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-cyan-800 dark:text-cyan-200">
                    Clarification Needed: {currentPlan.clarifyingQuestion}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={clarificationReply}
                      onChange={(e) => setClarificationReply(e.target.value)}
                      placeholder="Provide missing detail..."
                      className="min-h-[40px] flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void handleRunPlanner(
                          `${plannerInput} — Clarification: ${clarificationReply}`,
                        );
                        setClarificationReply('');
                      }}
                      className="min-h-[40px] rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950"
                    >
                      Re-Plan
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {currentPlan.steps.map((step, idx) => (
                  <div
                    key={`${step.actionKey}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-white">
                        {idx + 1}. {step.title}
                      </div>
                      {step.param && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tech">
                          Param: {step.param}
                        </div>
                      )}
                      {stepStatuses[idx] && (
                        <div className="mt-1 text-xs text-cyan-700 dark:text-cyan-300">
                          {stepStatuses[idx]}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void executePlanStep(idx, step)}
                      className="min-h-[38px] rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap"
                    >
                      Execute Step
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Direct Universal Deep Links */}
          <section className="sara-glass rounded-3xl p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Supported App Deep Links & System Intents
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => void openYouTubeSearch('')}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400"
              >
                <Youtube className="h-4 w-4 text-rose-500" />
                YouTube
              </button>
              <button
                type="button"
                onClick={() => void openInstagramTarget('home')}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400"
              >
                <Instagram className="h-4 w-4 text-pink-500" />
                Instagram
              </button>
              <button
                type="button"
                onClick={() =>
                  void launchTargetApp('com.whatsapp', 'https://wa.me/')
                }
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400"
              >
                <MessageCircle className="h-4 w-4 text-emerald-500" />
                WhatsApp
              </button>
              <button
                type="button"
                onClick={async () => {
                  const opened = await openAndroidSettings('main');
                  if (!opened) {
                    onNotify(
                      'System Phone Settings intent runs on Android APK; use the Settings tab in web preview.',
                    );
                  }
                }}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400"
              >
                <SettingsIcon className="h-4 w-4 text-cyan-500" />
                Phone Settings
              </button>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: YOUTUBE AI CONTROLLER */}
      {tab === 'youtube' && (
        <div className="space-y-5">
          <section className="sara-glass rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 font-display font-semibold text-slate-900 dark:text-white">
                <Youtube className="h-5 w-5 text-rose-500" />
                YouTube & YouTube Music Controller
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setYtType('video')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    ytType === 'video' ? 'bg-cyan-500 text-slate-950' : 'text-slate-500'
                  }`}
                >
                  Videos
                </button>
                <button
                  type="button"
                  onClick={() => setYtType('song')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    ytType === 'song' ? 'bg-cyan-500 text-slate-950' : 'text-slate-500'
                  }`}
                >
                  Songs
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={ytQuery}
                onChange={(e) => setYtQuery(e.target.value)}
                placeholder='Search YouTube (e.g., "Arijit Singh hits" or "cricket highlights")'
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleYtSearch(false)}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
              >
                <Search className="h-4 w-4" />
                Search YouTube
              </button>
              <button
                type="button"
                onClick={() => void handleYtSearch(true)}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 text-xs font-semibold text-rose-600 dark:text-rose-200 hover:bg-rose-500/25 whitespace-nowrap"
              >
                <Music className="h-4 w-4" />
                YouTube Music
              </button>
            </div>

            {/* Playback & Media Session Controls */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 pt-2">
              <button
                type="button"
                onClick={() => void handleYtMediaControl('previous')}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400"
              >
                <SkipBack className="h-4 w-4" />
                Previous
              </button>
              <button
                type="button"
                onClick={() => void handleYtMediaControl('play')}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400"
              >
                <Play className="h-4 w-4" />
                Play / Resume
              </button>
              <button
                type="button"
                onClick={() => void handleYtMediaControl('pause')}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400"
              >
                <Pause className="h-4 w-4" />
                Pause
              </button>
              <button
                type="button"
                onClick={() => void handleYtMediaControl('next')}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400"
              >
                <SkipForward className="h-4 w-4" />
                Next
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!settings.youtubeOfficialSkipAd) {
                    onNotify('Official Skip Ad interaction is disabled in Settings.');
                    return;
                  }
                  setYtStatusNote(
                    'Official Skip Ad support only interacts with YouTube’s visible "Skip Ad" button via Android Accessibility when enabled—it never bypasses ads programmatically.',
                  );
                }}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400 col-span-2 sm:col-span-1"
              >
                <FastForward className="h-4 w-4" />
                Official Skip Ad
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <Volume2 className="h-4 w-4 text-cyan-500" />
                  Media Volume
                </span>
                <span className="font-mono-tech text-cyan-600 dark:text-cyan-300">{volume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onChangeVolume(v);
                  void setDeviceVolume('music', v);
                }}
                className="w-full accent-cyan-400"
              />
            </div>

            {ytStatusNote && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/80 p-3.5 text-xs text-slate-700 dark:text-slate-300">
                {ytStatusNote}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: INSTAGRAM AI CONTROLLER */}
      {tab === 'instagram' && (
        <div className="space-y-5">
          <section className="sara-glass rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 font-display font-semibold text-slate-900 dark:text-white">
                <Instagram className="h-5 w-5 text-pink-500" />
                Instagram Assistant
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Accessibility: {settings.instagramAccessibilityApproved ? 'User Approved' : 'Manual Navigation Only'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => void openInstagramTarget('home')}
                className="min-h-[46px] rounded-xl bg-gradient-to-r from-pink-500 to-violet-600 px-3 text-xs font-semibold text-white"
              >
                Open Instagram
              </button>
              <button
                type="button"
                disabled={!settings.instagramReelsEnabled}
                onClick={() => void openInstagramTarget('reels')}
                className="min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 text-xs font-semibold text-slate-800 dark:text-white disabled:opacity-40"
              >
                Open Reels
              </button>
              <button
                type="button"
                disabled={!settings.instagramScrollEnabled}
                onClick={async () => {
                  if (!settings.instagramAccessibilityApproved) {
                    const opened = await openAndroidSettings('accessibility');
                    if (!opened) {
                      onNotify(
                        'Scrolling Reels requires user-enabled Android Accessibility Service in Settings > Instagram.',
                      );
                    }
                    return;
                  }
                  onLogSecurityAction('Requested Next Reel scroll via Accessibility', 'allowed');
                  onNotify('Next Reel scroll dispatched (requires active Android Accessibility Service).');
                }}
                className="min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 text-xs font-semibold text-slate-800 dark:text-white disabled:opacity-40"
              >
                Next Reel
              </button>
              <button
                type="button"
                onClick={() => void handleYtMediaControl('pause')}
                className="min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 text-xs font-semibold text-slate-800 dark:text-white"
              >
                Pause / Resume
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={igSearchMode}
                onChange={(e) => setIgSearchMode(e.target.value as 'topic' | 'account')}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              >
                <option value="topic">Topic / Hashtag</option>
                <option value="account">Account (@handle)</option>
              </select>
              <input
                type="text"
                value={igQuery}
                onChange={(e) => setIgQuery(e.target.value)}
                placeholder={
                  igSearchMode === 'account' ? 'e.g., nasa' : 'e.g., technology'
                }
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={!igQuery.trim() || !settings.instagramSearchEnabled}
                onClick={() =>
                  void openInstagramTarget(
                    igSearchMode === 'account' ? 'account' : 'search',
                    igQuery.trim(),
                  )
                }
                className="min-h-[44px] rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 disabled:opacity-40"
              >
                Search Instagram
              </button>
            </div>

            {/* Screen Sharing Explanation + Sensitive Action Guards */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={igExplaining}
                onClick={() => void handleExplainSharedScreen()}
                className="flex min-h-[42px] items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
              >
                <MonitorUp className="h-4 w-4" />
                {igExplaining ? 'Analyzing Shared Screen...' : 'Explain Shared Screen'}
              </button>

              <button
                type="button"
                onClick={() =>
                  onRequestConfirmation({
                    title: 'Confirm Instagram Account Action',
                    description:
                      'Likes, comments, follows, and DMs alter your Instagram account and always require explicit confirmation before proceeding.',
                    confirmLabel: 'Open Instagram Manually',
                    onConfirm: () => {
                      onLogSecurityAction('User approved opening Instagram for manual account action', 'confirmed');
                      void openInstagramTarget('home');
                    },
                  })
                }
                className="min-h-[42px] rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 text-xs font-semibold text-amber-700 dark:text-amber-300"
              >
                Like / Comment / DM (Guarded)
              </button>
            </div>

            {igScreenExplanation && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 p-4 text-sm text-slate-800 dark:text-slate-200">
                {igScreenExplanation}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: WHATSAPP SMART ASSISTANT */}
      {tab === 'whatsapp' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="sara-glass rounded-3xl p-5 space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 font-display font-semibold text-slate-900 dark:text-white">
                <MessageCircle className="h-5 w-5 text-emerald-500" />
                Notification Reader & Translation
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (isNativeAndroid()) {
                    await openAndroidSettings('notifications');
                  }
                  setWaPermissionGranted((v) => !v);
                  onLogSecurityAction(
                    `WhatsApp notification access toggled: ${!waPermissionGranted}`,
                    'confirmed',
                  );
                }}
                className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold ${
                  waPermissionGranted
                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-500/40'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {waPermissionGranted ? 'Notification Access Enabled' : 'Grant Notification Access'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Translate & summarize incoming notifications into:
              </span>
              <div className="flex rounded-xl border border-slate-200 dark:border-slate-800 p-0.5">
                <button
                  type="button"
                  onClick={() => setWaTargetLang('en')}
                  className={`rounded-lg px-2.5 py-1 font-semibold ${
                    waTargetLang === 'en' ? 'bg-cyan-500 text-slate-950' : 'text-slate-500'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setWaTargetLang('hi')}
                  className={`rounded-lg px-2.5 py-1 font-semibold ${
                    waTargetLang === 'hi' ? 'bg-cyan-500 text-slate-950' : 'text-slate-500'
                  }`}
                >
                  Hindi
                </button>
              </div>
            </div>

            {/* Test incoming notification input */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 space-y-2">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Add / Simulate Accessible Notification
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={waSimSender}
                  onChange={(e) => setWaSimSender(e.target.value)}
                  placeholder="Sender name"
                  className="min-h-[38px] sm:w-36 rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={waSimText}
                  onChange={(e) => setWaSimText(e.target.value)}
                  placeholder="Incoming message..."
                  className="min-h-[38px] flex-1 rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!waSimText.trim()) return;
                    onAddWaNotification({
                      id: `wa-${Date.now()}`,
                      sender: waSimSender.trim() || 'Unknown Contact',
                      message: waSimText.trim(),
                      timestamp: Date.now(),
                    });
                    setWaSimSender('');
                    setWaSimText('');
                  }}
                  className="min-h-[38px] rounded-xl bg-slate-800 px-3 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {waNotifications.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {entry.sender}
                    </div>
                    <button
                      type="button"
                      disabled={waAnalyzingId === entry.id}
                      onClick={() => void handleAnalyzeWa(entry)}
                      className="flex min-h-[34px] items-center gap-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
                    >
                      {waAnalyzingId === entry.id ? (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Languages className="h-3.5 w-3.5" />
                      )}
                      Summarize & Translate
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300">{entry.message}</p>

                  {entry.summary && (
                    <div className="rounded-xl bg-slate-100 dark:bg-slate-950/80 p-3 space-y-1.5 text-xs">
                      <div>
                        <span className="font-semibold text-cyan-600 dark:text-cyan-300">Summary: </span>
                        <span className="text-slate-700 dark:text-slate-200">{entry.summary}</span>
                      </div>
                      {entry.translation && (
                        <div>
                          <span className="font-semibold text-blue-600 dark:text-blue-300">Translation: </span>
                          <span className="text-slate-700 dark:text-slate-200">{entry.translation}</span>
                        </div>
                      )}
                      {entry.suggestedReplies && entry.suggestedReplies.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-1.5">
                          {entry.suggestedReplies.map((rep) => (
                            <button
                              key={rep}
                              type="button"
                              onClick={() => {
                                setWaDraftPhone(entry.phone || '');
                                setWaDraftBody(rep);
                              }}
                              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-200 hover:bg-emerald-500/20"
                            >
                              Use: &quot;{rep}&quot;
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Draft & Confirmation-Gated Sender */}
          <section className="sara-glass rounded-3xl p-5 space-y-4 lg:col-span-5 h-fit">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Draft & Open WhatsApp Chat
            </h3>

            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                Quick Contact
              </label>
              <select
                value={waDraftPhone}
                onChange={(e) => setWaDraftPhone(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              >
                <option value="">Enter phone manually or pick contact...</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.phone}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                value={waDraftPhone}
                onChange={(e) => setWaDraftPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="min-h-[42px] w-full rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm font-mono-tech text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                Message Draft
              </label>
              <textarea
                rows={4}
                value={waDraftBody}
                onChange={(e) => setWaDraftBody(e.target.value)}
                placeholder="Write or pick a suggested reply..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="button"
              disabled={!waDraftBody.trim()}
              onClick={() =>
                onRequestConfirmation({
                  title: 'Confirm WhatsApp Dispatch',
                  description: `Open WhatsApp chat${waDraftPhone ? ` with ${waDraftPhone}` : ''} and prefill: "${waDraftBody.trim()}"?`,
                  confirmLabel: 'Open WhatsApp',
                  onConfirm: () => {
                    onLogSecurityAction('Opened WhatsApp draft with user confirmation', 'confirmed');
                    void openWhatsAppChat(waDraftPhone, waDraftBody.trim());
                  },
                })
              }
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
              Confirm & Open WhatsApp
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
              <span>Sara never sends WhatsApp messages silently or reads chats without permission.</span>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
