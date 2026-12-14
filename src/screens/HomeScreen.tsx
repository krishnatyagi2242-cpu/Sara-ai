import React, { useState } from 'react';
import {
  Bell,
  CalendarClock,
  Camera,
  Compass,
  FileText,
  Flashlight,
  History,
  Instagram,
  LayoutGrid,
  ListChecks,
  MessageCircle,
  MonitorUp,
  Phone,
  Radio,
  Settings,
  Shield,
  ShieldCheck,
  Timer,
  Workflow,
  Youtube,
} from 'lucide-react';
import { SaraLogo } from '../components/SaraLogo';
import { SaraOrb } from '../components/SaraOrb';
import { MessageComposer } from '../components/MessageComposer';
import {
  AppNotification,
  BrainConfig,
  BrainStatusResponse,
  ChatAttachment,
  OrbState,
  SaraSettings,
  ScreenId,
} from '../types/sara';

interface HomeScreenProps {
  settings: SaraSettings;
  orbState: OrbState;
  statusLabel: string;
  brain: BrainConfig;
  brainStatus: BrainStatusResponse | null;
  flashlightOn: boolean;
  notifications: AppNotification[];
  isStreaming: boolean;
  isListening: boolean;
  interimTranscript: string;
  webSearch: boolean;
  deepResearch: boolean;
  memoryAccessEnabled: boolean;
  attachments: ChatAttachment[];
  onToggleWebSearch: () => void;
  onToggleDeepResearch: () => void;
  onToggleMemoryAccess: () => void;
  onAddAttachment: (att: ChatAttachment) => void;
  onRemoveAttachment: (id: string) => void;
  onOpenCameraCapture: () => void;
  onNavigate: (screen: ScreenId) => void;
  onQuickPrompt: (text: string) => void;
  onStopStreaming: () => void;
  onStartVoiceInput: () => void;
  onToggleFlashlight: () => void;
  onOpenCamera: () => void;
  onOpenWhatsApp: () => void;
  onOpenYouTube: () => void;
  onOpenInstagram: () => void;
  onOpenTimer: () => void;
  onMarkNotificationsRead: () => void;
  onClearNotifications: () => void;
  onNotify: (msg: string) => void;
  emergencyHalted: boolean;
  isOffline: boolean;
  heySaraActive: boolean;
}

function getGreeting(
  language: SaraSettings['language'],
  style: SaraSettings['greetingStyle'] = 'warm',
): string {
  const hour = new Date().getHours();
  if (style === 'motivational') {
    return language === 'hi' ? 'चलो आज कुछ कमाल करते हैं' : 'Ready to make progress today';
  }
  if (style === 'crisp') {
    return language === 'hi' ? 'सारा तैयार है' : 'Sara Ready';
  }
  if (language === 'hi') {
    if (hour < 12) return 'सुप्रभात';
    if (hour < 17) return 'नमस्ते';
    return 'शुभ संध्या';
  }
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  settings,
  orbState,
  statusLabel,
  brain,
  brainStatus,
  flashlightOn,
  notifications,
  isStreaming,
  isListening,
  interimTranscript,
  webSearch,
  deepResearch,
  memoryAccessEnabled,
  attachments,
  onToggleWebSearch,
  onToggleDeepResearch,
  onToggleMemoryAccess,
  onAddAttachment,
  onRemoveAttachment,
  onOpenCameraCapture,
  onNavigate,
  onQuickPrompt,
  onStopStreaming,
  onStartVoiceInput,
  onToggleFlashlight,
  onOpenCamera,
  onOpenWhatsApp,
  onOpenYouTube,
  onOpenInstagram,
  onOpenTimer,
  onMarkNotificationsRead,
  onClearNotifications,
  onNotify,
  emergencyHalted,
  isOffline,
  heySaraActive,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const isSelectedProviderConnected =
    brain.provider === 'gemini'
      ? Boolean(brainStatus?.providers.gemini.configured)
      : brain.provider === 'groq'
        ? Boolean(brainStatus?.providers.groq?.configured)
        : Boolean(brainStatus?.providers.grok.configured);

  const [isCompactViewport, setIsCompactViewport] = React.useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

  React.useEffect(() => {
    const onResize = () => setIsCompactViewport(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const baseOrbSize =
    settings.orbSize === 'compact' ? 184 : settings.orbSize === 'large' ? 244 : 216;
  const orbPixelSize = isCompactViewport ? Math.min(baseOrbSize, 180) : baseOrbSize;

  const appShortcuts = [
    {
      id: 'phone',
      label: 'Phone',
      icon: Phone,
      active: false,
      accentClass:
        'text-cyan-600 dark:text-cyan-300 bg-cyan-500/15 border-cyan-500/25',
      onClick: () => onNavigate('phone'),
    },
    {
      id: 'camera',
      label: 'Camera',
      icon: Camera,
      active: false,
      accentClass:
        'text-blue-600 dark:text-blue-300 bg-blue-500/15 border-blue-500/25',
      onClick: onOpenCamera,
    },
    {
      id: 'flashlight',
      label: 'Flashlight',
      icon: Flashlight,
      active: flashlightOn,
      accentClass: flashlightOn
        ? 'text-slate-950 bg-gradient-to-tr from-amber-400 to-orange-500 border-orange-400 shadow-[0_0_20px_rgba(249,115,22,0.5)]'
        : 'text-orange-600 dark:text-orange-300 bg-orange-500/15 border-orange-500/25',
      onClick: onToggleFlashlight,
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      icon: MessageCircle,
      active: false,
      accentClass:
        'text-emerald-600 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/25',
      onClick: onOpenWhatsApp,
    },
    {
      id: 'youtube',
      label: 'YouTube',
      icon: Youtube,
      active: false,
      accentClass:
        'text-rose-600 dark:text-rose-300 bg-rose-500/15 border-rose-500/25',
      onClick: onOpenYouTube,
    },
    {
      id: 'instagram',
      label: 'Instagram',
      icon: Instagram,
      active: false,
      accentClass:
        'text-violet-600 dark:text-violet-300 bg-violet-500/15 border-violet-500/25',
      onClick: onOpenInstagram,
    },
    {
      id: 'timer',
      label: 'Timer',
      icon: Timer,
      active: false,
      accentClass:
        'text-amber-600 dark:text-amber-300 bg-amber-500/15 border-amber-500/25',
      onClick: onOpenTimer,
    },
  ];

  const featureCards: Array<{
    id: ScreenId;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    tint: string;
  }> = [
    {
      id: 'apps',
      title: 'Smart App Hub',
      subtitle: 'YouTube, Instagram, WhatsApp & Planner',
      icon: Compass,
      tint: 'text-cyan-600 dark:text-cyan-300 bg-cyan-500/15',
    },
    {
      id: 'otp',
      title: 'OTP Shield',
      subtitle: 'Zero-leakage local OTP guard',
      icon: ShieldCheck,
      tint: 'text-emerald-600 dark:text-emerald-300 bg-emerald-500/15',
    },
    {
      id: 'automation',
      title: 'Automation',
      subtitle: 'Multi-step routines & Emergency Stop',
      icon: Workflow,
      tint: 'text-violet-600 dark:text-violet-300 bg-violet-500/15',
    },
    {
      id: 'security',
      title: 'Security Center',
      subtitle: 'Permissions, logs & privacy controls',
      icon: Shield,
      tint: 'text-blue-600 dark:text-blue-300 bg-blue-500/15',
    },
  ];

  const assistantModules: Array<{
    id: ScreenId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'modules', label: '2.0 Tools Hub', icon: LayoutGrid },
    { id: 'screenai', label: 'Screen AI', icon: MonitorUp },
    { id: 'files', label: 'Files AI', icon: FileText },
    { id: 'planner', label: 'Task Planner', icon: ListChecks },
    { id: 'briefing', label: 'Daily Briefing', icon: CalendarClock },
    { id: 'voiceguard', label: isOffline ? 'Offline Mode' : 'Hey Sara & Voice', icon: Radio },
  ];

  return (
    <div className="sara-home-atmosphere min-h-dvh w-full">
      <div className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col justify-between gap-4 sm:gap-5 px-4 pb-32 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
        {/* 1. Top Header Bar */}
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <SaraLogo size={36} />
            <div className="min-w-0">
              <h1 className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                SARA AI
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {getGreeting(brain.language, settings.greetingStyle)}, {settings.userName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => onNavigate('history')}
              aria-label="Chat History"
              title="Chat History"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#070b16] text-slate-700 dark:text-slate-300 hover:border-cyan-400/50 transition-colors"
            >
              <History className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !notifOpen;
                setNotifOpen(next);
                if (next) onMarkNotificationsRead();
              }}
              aria-label="Notifications"
              className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#070b16] text-slate-700 dark:text-slate-300 hover:border-cyan-400/50 transition-colors"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute right-2 top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-cyan-500 px-1 text-[10px] font-bold text-slate-950 font-mono-tech">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              aria-label="Open Settings"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#070b16] text-slate-700 dark:text-slate-300 hover:border-cyan-400/50 transition-colors"
            >
              <Settings className="h-5 w-5" />
            </button>

            {notifOpen && (
              <div className="sara-glass absolute right-0 top-14 z-50 w-80 rounded-2xl p-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    Notifications
                  </span>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearNotifications}
                      className="text-xs text-cyan-600 dark:text-cyan-400"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                <div className="mt-3 max-h-64 space-y-2.5 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">
                      No active alerts.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200 dark:border-slate-800/70"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {n.title}
                          </span>
                          <span className="text-[11px] text-slate-500 font-mono-tech">
                            {new Date(n.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          {n.body}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* 2. Central AI Orb + Provider Status */}
        <section className="flex flex-1 flex-col items-center justify-center gap-4 sm:gap-6 py-1 sm:py-2">
          <div className="flex flex-col items-center text-center">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2 sm:mb-3">
              <span className="font-mono-tech">
                {isOffline
                  ? 'Offline Engine Active'
                  : `${
                      brain.provider === 'gemini'
                        ? 'Google Gemini AI'
                        : brain.provider === 'groq'
                          ? 'Groq AI'
                          : 'xAI Grok'
                    } · ${brain.model}`}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  emergencyHalted
                    ? 'text-rose-500 font-medium'
                    : isOffline
                      ? 'text-amber-500 font-medium'
                      : isSelectedProviderConnected
                        ? 'text-cyan-600 dark:text-cyan-300 font-medium'
                        : 'text-amber-500 font-medium'
                }
              >
                {emergencyHalted
                  ? 'Emergency Stop Active'
                  : isOffline
                    ? 'Local Mode'
                    : isSelectedProviderConnected
                      ? 'Connected'
                      : 'Key Needed in Secrets'}
              </span>
              {heySaraActive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-500 font-medium">Hey Sara On</span>
                </>
              )}
            </div>

            {/* Multi-chromatic Cyan / Electric Blue / Violet / Fiery Orange Plasma Aura */}
            <div className="relative flex items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-4 rounded-full bg-gradient-to-tr from-cyan-500/20 via-violet-600/20 to-orange-500/25 blur-2xl"
              />
              <div className="relative rounded-full bg-[#020307] p-2 sm:p-2.5 shadow-[0_0_48px_-12px_rgba(0,229,255,0.45),0_0_40px_-14px_rgba(249,115,22,0.35)]">
                <SaraOrb
                  state={orbState}
                  size={orbPixelSize}
                  colorPreset={settings.orbColor}
                  glowIntensity={settings.orbGlowIntensity}
                  animationSpeed={settings.orbAnimationSpeed}
                  listeningAnim={settings.orbListeningAnim}
                  thinkingAnim={settings.orbThinkingAnim}
                  speakingAnim={settings.orbSpeakingAnim}
                  onClick={() => onNavigate('live')}
                  ariaLabel="Open full-screen AI interaction interface"
                />
              </div>
            </div>

            <p className="mt-2.5 sm:mt-3 text-sm font-medium tracking-wide text-cyan-700 dark:text-cyan-200">
              {statusLabel}
            </p>
            {isListening && interimTranscript && (
              <p className="mt-1 max-w-md text-xs text-slate-600 dark:text-slate-300 italic">
                &ldquo;{interimTranscript}&rdquo;
              </p>
            )}
          </div>

          {/* 3. Message Composer Directly Below the Central AI Orb */}
          <div className="w-full max-w-2xl">
            <MessageComposer
              variant="hero"
              isStreaming={isStreaming}
              isListening={isListening}
              plusMenuEnabled={settings.chatPlusMenuEnabled}
              attachmentsEnabled={settings.chatAttachmentsEnabled}
              webSearch={webSearch}
              deepResearch={deepResearch}
              memoryAccessEnabled={memoryAccessEnabled}
              attachments={attachments}
              onToggleWebSearch={onToggleWebSearch}
              onToggleDeepResearch={onToggleDeepResearch}
              onToggleMemoryAccess={onToggleMemoryAccess}
              onAddAttachment={onAddAttachment}
              onRemoveAttachment={onRemoveAttachment}
              onOpenCameraCapture={onOpenCameraCapture}
              onToggleVoiceInput={onStartVoiceInput}
              onSend={onQuickPrompt}
              onStopStreaming={onStopStreaming}
              onNavigateTool={onNavigate}
              onNotify={onNotify}
            />
          </div>

          {/* 4. Shortcuts Below the Message Composer: Phone, Camera, Flashlight, WhatsApp, YouTube, Instagram, Timer */}
          <div className="w-full max-w-2xl pt-0.5 space-y-4">
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7 sm:gap-2.5">
              {appShortcuts.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className={`group flex min-h-[64px] sm:min-h-[70px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center transition-all ${
                      item.active
                        ? 'border-orange-400/70 bg-orange-500/12 text-slate-900 dark:text-white shadow-[0_0_24px_-8px_rgba(249,115,22,0.5)]'
                        : 'border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-[#070b16]/90 text-slate-800 dark:text-slate-200 hover:border-cyan-400/50 hover:bg-slate-50 dark:hover:bg-[#0c1326]'
                    }`}
                  >
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-transform group-hover:scale-105 ${item.accentClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 5. Feature Cards: Smart App Hub, OTP Shield, Automation, Security Center */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {featureCards.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onNavigate(card.id)}
                    className="sara-glass flex flex-col items-start gap-2 rounded-2xl p-3 text-left transition-all hover:border-cyan-400/50"
                  >
                    <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${card.tint}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 w-full">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {card.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        {card.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 6. Intelligent Assistant Engines Strip */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {assistantModules.map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onNavigate(mod.id)}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-[#070b16]/85 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-400/50 transition-colors whitespace-nowrap"
                  >
                    <Icon className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
                    <span className="truncate">{mod.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
