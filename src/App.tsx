import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BellRing,
  BookOpen,
  Bot,
  Brain,
  CalendarClock,
  Camera,
  ClipboardList,
  Compass,
  FileText,
  Globe,
  Hand,
  HelpCircle,
  History,
  Home,
  Languages,
  LayoutGrid,
  ListChecks,
  MessageSquare,
  MonitorUp,
  Palette,
  Puzzle,
  QrCode,
  Radio,
  Settings,
  Shield,
  ShieldCheck,
  Smartphone,
  WifiOff,
  Workflow,
  X,
} from 'lucide-react';
import {
  AppNotification,
  AutomationRoutine,
  BrainConfig,
  BrainStatusResponse,
  ChatAttachment,
  ChatMessage,
  ContactItem,
  ContinuousMicSnapshot,
  Conversation,
  DetectedScreenElement,
  DeviceActionSuggestion,
  DiagnosticLogEntry,
  ExecutionHistoryEntry,
  FileHistoryEntry,
  GroundingSource,
  KnowledgeEntry,
  LanguagePreference,
  ManagedNotificationItem,
  ManagedProviderId,
  ManagedProviderStatus,
  MemoryItem,
  NotificationPrivacyConfig,
  OfflineQueuedTask,
  OrbState,
  OtpShieldConfig,
  PlannerTaskItem,
  ReminderItem,
  SaraSettings,
  ScreenId,
  SecurityActionLog,
  SmartTouchStateSnapshot,
  TimerItem,
  TouchActionType,
  TouchActivityLogEntry,
  VoiceMatchProfile,
  WhatsAppNotificationEntry,
} from './types/sara';
import {
  DEFAULT_BRAIN,
  DEFAULT_CONTACTS,
  DEFAULT_CONVERSATIONS,
  DEFAULT_EXEC_HISTORY,
  DEFAULT_FILE_HISTORY,
  DEFAULT_MANAGED_NOTIFICATIONS,
  DEFAULT_MEMORIES,
  DEFAULT_NOTIF_PRIVACY,
  DEFAULT_NOTIFICATIONS,
  DEFAULT_OFFLINE_QUEUE,
  DEFAULT_OTP_CONFIG,
  DEFAULT_PLANNER_TASKS,
  DEFAULT_REMINDERS,
  DEFAULT_ROUTINES,
  DEFAULT_SECURITY_LOGS,
  DEFAULT_SETTINGS,
  DEFAULT_TIMERS,
  DEFAULT_WA_NOTIFICATIONS,
  loadArrayFromStorage,
  loadFromStorage,
  saveToStorage,
  STORAGE_KEYS,
} from './services/storage';
import {
  fetchBrainStatus,
  fetchManagedProvidersStatus,
  streamChatCompletion,
  summarizeConversationApi,
} from './services/api';
import {
  addSmartTouchStateListener,
  addWidgetActionListener,
  capturePhotoNativeOrWeb,
  clearEmergencyHaltSmartTouch,
  consumePendingWidgetTarget,
  dispatchMediaControl,
  emergencyStopSmartTouch,
  getSmartTouchStatus,
  inspectCurrentScreenViaAccessibility,
  isNativeAndroid,
  launchTargetApp,
  openAccessibilitySettingsForTouch,
  openAndroidSettings,
  openInstagramTarget,
  openWhatsAppChat,
  openYouTubeSearch,
  pauseSmartTouchControl,
  performSmartTouchAction,
  resumeSmartTouchControl,
  sendLocalNotification,
  setFlashlightState,
  startSmartTouchControl,
  stopSmartTouchControl,
  triggerHaptic,
} from './services/capacitorBridge';
import { detectDeviceIntent, detectPreferredUserName } from './services/intentParser';
import { redactOtpForExternalAi } from './services/otpShield';
import { assessTouchActionSafety } from './services/smartTouchSafety';
import { voiceEngine } from './services/voiceEngine';
import { wakeWordEngine } from './wakeword/wakeWordEngine';
import {
  deleteEncryptedVoiceProfile,
  EMPTY_VOICE_PROFILE,
  loadEncryptedVoiceProfile,
  saveEncryptedVoiceProfile,
} from './phonematch/voiceMatchEngine';
import { processOfflineCommand } from './offline/offlineEngine';
import { SaraLogo } from './components/SaraLogo';
import { FireEnergyOrb } from './components/FireEnergyOrb';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { ContinuousMicHud } from './components/ContinuousMicHud';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OnboardingModal } from './components/OnboardingModal';
import { MessageTransformAction } from './components/MessageActionToolbar';
import { chatHistoryDb } from './storage/chatHistoryDb';
import { FullSaraBackupPayload, saraModulesDb } from './storage/saraModulesDb';
import { HomeScreen } from './screens/HomeScreen';
import { ChatScreen } from './screens/ChatScreen';
import { ChatHistoryScreen } from './screens/ChatHistoryScreen';
import { LiveTalkScreen } from './screens/LiveTalkScreen';
import { BrainScreen } from './screens/BrainScreen';
import { PhoneControlScreen } from './screens/PhoneControlScreen';
import { AutomationScreen } from './screens/AutomationScreen';
import { SecurityScreen } from './screens/SecurityScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { AppHubScreen, HubTab } from './screens/AppHubScreen';
import { OtpShieldScreen } from './screens/OtpShieldScreen';
import { ScreenAiScreen } from './screens/ScreenAiScreen';
import { FilesAssistantScreen } from './screens/FilesAssistantScreen';
import { PlannerBriefingScreen } from './screens/PlannerBriefingScreen';
import { VoiceGuardScreen } from './screens/VoiceGuardScreen';
import { ModulesHubScreen } from './screens/ModulesHubScreen';
import { ResearchScreen } from './screens/ResearchScreen';
import { CameraVisionScreen } from './screens/CameraVisionScreen';
import { TranslatorScreen } from './screens/TranslatorScreen';
import { KnowledgeBaseScreen } from './screens/KnowledgeBaseScreen';
import { AgentsScreen } from './screens/AgentsScreen';
import { SkillsManagerScreen } from './screens/SkillsManagerScreen';
import { NotificationsCenterScreen } from './screens/NotificationsCenterScreen';
import { QuickNotesScreen } from './screens/QuickNotesScreen';
import { QrAssistantScreen } from './screens/QrAssistantScreen';
import { AnalyticsScreen } from './screens/AnalyticsScreen';
import { PersonalizationScreen } from './screens/PersonalizationScreen';
import { HelpCenterScreen } from './screens/HelpCenterScreen';
import { SmartTouchScreen } from './screens/SmartTouchScreen';

function playTimerChime() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.62);
  } catch {
    // ignore
  }
}

export default function App() {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('home');
  const [previousScreen, setPreviousScreen] = useState<ScreenId>('home');

  // Persistent States
  const [settings, setSettings] = useState<SaraSettings>(() =>
    loadFromStorage(STORAGE_KEYS.settings, DEFAULT_SETTINGS),
  );
  const [brain, setBrain] = useState<BrainConfig>(() =>
    loadFromStorage(STORAGE_KEYS.brain, DEFAULT_BRAIN),
  );
  const [otpConfig, setOtpConfig] = useState<OtpShieldConfig>(() =>
    loadFromStorage(STORAGE_KEYS.otpConfig, DEFAULT_OTP_CONFIG),
  );
  const [memories, setMemories] = useState<MemoryItem[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.memories, DEFAULT_MEMORIES),
  );
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.conversations, DEFAULT_CONVERSATIONS),
  );
  const [activeConversationId, setActiveConversationId] = useState<string>(
    () => conversations[0]?.id || '',
  );
  const historyHydratedRef = useRef(false);
  const conversationsRef = useRef<Conversation[]>(conversations);
  conversationsRef.current = conversations;
  const activeConversationIdRef = useRef<string>(activeConversationId);
  activeConversationIdRef.current = activeConversationId;
  const [routines, setRoutines] = useState<AutomationRoutine[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.routines, DEFAULT_ROUTINES),
  );
  const [execHistory, setExecHistory] = useState<ExecutionHistoryEntry[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.execHistory, DEFAULT_EXEC_HISTORY),
  );
  const [securityLogs, setSecurityLogs] = useState<SecurityActionLog[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.securityLogs, DEFAULT_SECURITY_LOGS),
  );
  const [contacts] = useState<ContactItem[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.contacts, DEFAULT_CONTACTS),
  );
  const [timers, setTimers] = useState<TimerItem[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.timers, DEFAULT_TIMERS),
  );
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.notifications, DEFAULT_NOTIFICATIONS),
  );
  const [waNotifications, setWaNotifications] = useState<WhatsAppNotificationEntry[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.waNotifications, DEFAULT_WA_NOTIFICATIONS),
  );
  const [plannerTasks, setPlannerTasks] = useState<PlannerTaskItem[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.plannerTasks, DEFAULT_PLANNER_TASKS),
  );
  const [reminders, setReminders] = useState<ReminderItem[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.reminders, DEFAULT_REMINDERS),
  );
  const [fileHistory, setFileHistory] = useState<FileHistoryEntry[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.fileHistory, DEFAULT_FILE_HISTORY),
  );
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedTask[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.offlineQueue, DEFAULT_OFFLINE_QUEUE),
  );
  const [knowledgeEntries, setKnowledgeEntries] = useState<KnowledgeEntry[]>([]);
  const [managedNotifications, setManagedNotifications] = useState<ManagedNotificationItem[]>(() =>
    loadArrayFromStorage(STORAGE_KEYS.managedNotifications, DEFAULT_MANAGED_NOTIFICATIONS),
  );
  const [notifPrivacy, setNotifPrivacy] = useState<NotificationPrivacyConfig>(() =>
    loadFromStorage(STORAGE_KEYS.notifPrivacy, DEFAULT_NOTIF_PRIVACY),
  );
  const [diagnostics, setDiagnostics] = useState<DiagnosticLogEntry[]>([]);
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() => !settings.onboardingCompleted);
  const [voiceProfile, setVoiceProfile] = useState<VoiceMatchProfile>(EMPTY_VOICE_PROFILE);
  const [wakeStatus, setWakeStatus] = useState('Hey Sara standby');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  // Runtime & Composer States
  const [brainStatus, setBrainStatus] = useState<BrainStatusResponse | null>(null);
  const [providerStatuses, setProviderStatuses] = useState<
    Record<ManagedProviderId, ManagedProviderStatus>
  >({
    gemini: {
      provider: 'gemini',
      status: 'disconnected',
      source: 'none',
      maskedKey: '',
      lastError: null,
      updatedAt: null,
      lastTestedAt: null,
      latencyMs: null,
    },
    groq: {
      provider: 'groq',
      status: 'disconnected',
      source: 'none',
      maskedKey: '',
      lastError: null,
      updatedAt: null,
      lastTestedAt: null,
      latencyMs: null,
    },
    elevenlabs: {
      provider: 'elevenlabs',
      status: 'disconnected',
      source: 'none',
      maskedKey: '',
      lastError: null,
      updatedAt: null,
      lastTestedAt: null,
      latencyMs: null,
    },
  });
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micSnapshot, setMicSnapshot] = useState<ContinuousMicSnapshot>(() =>
    voiceEngine.getContinuousSnapshot(),
  );
  const [voiceCaptureMode, setVoiceCaptureMode] = useState<
    'continuous-native' | 'continuous-pcm' | 'speech-recognition' | 'gemini-mic'
  >('continuous-pcm');
  const [liveVoiceError, setLiveVoiceError] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [liveReplyText, setLiveReplyText] = useState('');
  const [isSummarizing, setIsSummarizing] = useState(false);

  const [webSearch, setWebSearch] = useState(false);
  const [deepResearch, setDeepResearch] = useState(false);
  const [memoryAccessEnabled, setMemoryAccessEnabled] = useState(true);
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [appHubTab, setAppHubTab] = useState<HubTab>('planner');

  // Chat Camera Capture Modal
  const [chatCameraOpen, setChatCameraOpen] = useState(false);
  const chatVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatCamStreamRef = useRef<MediaStream | null>(null);

  // Device Control States
  const [flashlightOn, setFlashlightOn] = useState(false);
  const [screenTorchFallback, setScreenTorchFallback] = useState(false);
  const [brightness, setBrightness] = useState(95);
  const [volume, setVolume] = useState(75);
  const [runningRoutineId, setRunningRoutineId] = useState<string | null>(null);
  const [emergencyHalted, setEmergencyHalted] = useState(false);

  // Smart Touch Control & Screen Interaction State
  const [touchState, setTouchState] = useState<SmartTouchStateSnapshot>({
    permissionGranted: false,
    serviceBound: false,
    enabled: false,
    controlState: 'disabled',
    currentPackage: '',
    currentAppName: '',
    lastDetectedElement: '',
    lastActionPerformed: '',
    indicatorVisible: false,
  });
  const [touchLogs, setTouchLogs] = useState<TouchActivityLogEntry[]>([]);
  const [pendingTouchDraft, setPendingTouchDraft] = useState<{
    appName?: string;
    ocrText?: string;
    elements?: DetectedScreenElement[];
  } | null>(null);

  // Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm',
    onConfirm: () => {},
  });

  const [toast, setToast] = useState<string | null>(null);

  const chatAbortRef = useRef<AbortController | null>(null);
  const routineAbortRef = useRef<boolean>(false);
  const activeScreenRef = useRef<ScreenId>(activeScreen);
  activeScreenRef.current = activeScreen;
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const emergencyRef = useRef(emergencyHalted);
  emergencyRef.current = emergencyHalted;
  const isStreamingRef = useRef(isStreaming);
  isStreamingRef.current = isStreaming;
  const userNameRef = useRef(settings.userName);
  userNameRef.current = settings.userName;
  const brainLanguageRef = useRef(brain.language);
  brainLanguageRef.current = brain.language;
  const smartTouchEnabledRef = useRef(settings.smartTouchEnabled);
  smartTouchEnabledRef.current = settings.smartTouchEnabled;
  const smartTouchConfirmSkipAdRef = useRef(settings.smartTouchRequireConfirmForSkipAd);
  smartTouchConfirmSkipAdRef.current = settings.smartTouchRequireConfirmForSkipAd;
  const touchStateRef = useRef(touchState);
  touchStateRef.current = touchState;
  const prevTouchPermRef = useRef<boolean | null>(null);
  const liveSessionActiveRef = useRef(false);
  const liveListenTimerRef = useRef<number | null>(null);
  const pendingNavigationAfterReplyRef = useRef<ScreenId | null>(null);
  const speakTextRef = useRef<
    (text: string, msgId?: string, afterEnd?: () => void) => Promise<void>
  >(async () => {});
  const sendMessageRef = useRef<
    (
      rawText: string,
      options?: {
        mode?: 'chat' | 'live';
        autoSpeak?: boolean;
        onLiveDone?: () => void;
        systemActionNote?: string;
        overrideUserName?: string;
      },
    ) => Promise<void>
  >(async () => {});
  const ensureContinuousLiveSessionRef = useRef<() => Promise<boolean>>(async () => false);

  // Sync Dual-Theme, Visual & Accessibility Settings on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.themeMode === 'dark');
    root.setAttribute('data-accent', settings.accentColor);
    root.setAttribute('data-glass', String(settings.glassmorphism));
    root.setAttribute('data-rgb', String(settings.rgbEffects));
    root.setAttribute('data-animations', String(settings.animationsEnabled));
    root.setAttribute('data-high-contrast', String(settings.highContrastMode));
    root.setAttribute('data-sr-hints', String(settings.screenReaderHints));
  }, [
    settings.themeMode,
    settings.accentColor,
    settings.glassmorphism,
    settings.rgbEffects,
    settings.animationsEnabled,
    settings.highContrastMode,
    settings.screenReaderHints,
  ]);

  // Persist states to localStorage
  useEffect(() => saveToStorage(STORAGE_KEYS.settings, settings), [settings]);
  useEffect(() => saveToStorage(STORAGE_KEYS.brain, brain), [brain]);
  useEffect(() => saveToStorage(STORAGE_KEYS.otpConfig, otpConfig), [otpConfig]);
  useEffect(() => saveToStorage(STORAGE_KEYS.memories, memories), [memories]);
  useEffect(() => {
    if (!historyHydratedRef.current) return;
    saveToStorage(STORAGE_KEYS.conversations, conversations);
  }, [conversations]);
  useEffect(() => saveToStorage(STORAGE_KEYS.routines, routines), [routines]);
  useEffect(() => saveToStorage(STORAGE_KEYS.execHistory, execHistory), [execHistory]);
  useEffect(() => saveToStorage(STORAGE_KEYS.securityLogs, securityLogs), [securityLogs]);
  useEffect(() => saveToStorage(STORAGE_KEYS.timers, timers), [timers]);
  useEffect(() => saveToStorage(STORAGE_KEYS.notifications, notifications), [notifications]);
  useEffect(() => saveToStorage(STORAGE_KEYS.waNotifications, waNotifications), [waNotifications]);
  useEffect(() => saveToStorage(STORAGE_KEYS.plannerTasks, plannerTasks), [plannerTasks]);
  useEffect(() => saveToStorage(STORAGE_KEYS.reminders, reminders), [reminders]);
  useEffect(() => saveToStorage(STORAGE_KEYS.fileHistory, fileHistory), [fileHistory]);
  useEffect(() => saveToStorage(STORAGE_KEYS.offlineQueue, offlineQueue), [offlineQueue]);
  useEffect(
    () => saveToStorage(STORAGE_KEYS.managedNotifications, managedNotifications),
    [managedNotifications],
  );
  useEffect(() => saveToStorage(STORAGE_KEYS.notifPrivacy, notifPrivacy), [notifPrivacy]);

  // Hydrate persistent IndexedDB v2 chat history + KB + Diagnostics on startup
  useEffect(() => {
    let cancelled = false;
    void chatHistoryDb.initAndLoad().then(async (loaded) => {
      if (cancelled) return;
      historyHydratedRef.current = true;
      setConversations(loaded.conversations);
      setActiveConversationId(loaded.activeConversationId);
      const [kbList, diagList, touchLogList] = await Promise.all([
        saraModulesDb.listKnowledge(),
        saraModulesDb.listDiagnostics(),
        saraModulesDb.listTouchLogs(),
      ]);
      if (!cancelled) {
        setKnowledgeEntries(kbList);
        setDiagnostics(diagList);
        setTouchLogs(touchLogList);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Subscribe to persistent Continuous Microphone Session state
  useEffect(() => {
    const unsubscribe = voiceEngine.subscribeContinuousState((snap) => {
      setMicSnapshot(snap);
      if (snap.transport === 'android-audiorecord-fg') {
        setVoiceCaptureMode('continuous-native');
      } else if (snap.transport === 'web-continuous-pcm') {
        setVoiceCaptureMode('continuous-pcm');
      }

      if (snap.captureActive) {
        liveSessionActiveRef.current = !snap.paused;
        setIsListening(!snap.paused);
        if (!isStreamingRef.current && !voiceEngine.getIsSpeaking()) {
          if (snap.paused) {
            setOrbState('idle');
          } else if (snap.speechDetected || snap.state === 'listening' || snap.state === 'speech-detected') {
            setOrbState('listening');
          } else if (snap.state === 'processing') {
            setOrbState('thinking');
          }
        }
      } else {
        liveSessionActiveRef.current = false;
        setIsListening(false);
        if (snap.state === 'error' && snap.error) {
          setLiveVoiceError(snap.error);
          if (!isStreamingRef.current && !voiceEngine.getIsSpeaking()) {
            setOrbState('error');
          }
        } else if (!isStreamingRef.current && !voiceEngine.getIsSpeaking()) {
          setOrbState('idle');
        }
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    void loadEncryptedVoiceProfile().then((prof) => setVoiceProfile(prof));
  }, []);

  const isOffline =
    settings.offlineModeForced || (settings.offlineAutoSwitch && !isOnline);
  const isOfflineRef = useRef(isOffline);
  isOfflineRef.current = isOffline;

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  const logSecurityAction = useCallback(
    (
      action: string,
      status: 'allowed' | 'confirmed' | 'blocked' | 'halted',
      category: SecurityActionLog['category'] = 'phone',
    ) => {
      setSecurityLogs((prev) => [
        {
          id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          category,
          action,
          status,
          timestamp: Date.now(),
        },
        ...prev.slice(0, 49),
      ]);
    },
    [],
  );

  const pushNotification = useCallback(
    (title: string, body: string, kind: AppNotification['kind'] = 'system') => {
      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          title,
          body,
          timestamp: Date.now(),
          read: false,
          kind,
        },
        ...prev.slice(0, 24),
      ]);
      if (settings.notificationsEnabled) {
        void sendLocalNotification(title, body);
      }
    },
    [settings.notificationsEnabled],
  );

  const refreshBrainStatus = useCallback(async () => {
    try {
      const [status, managed] = await Promise.all([
        fetchBrainStatus(),
        fetchManagedProvidersStatus().catch(() => null),
      ]);
      setBrainStatus(status);
      if (managed) setProviderStatuses(managed);
    } catch {
      // ignore initial offline error
    }
  }, []);

  useEffect(() => {
    void refreshBrainStatus();
  }, [refreshBrainStatus]);

  // Real Timer Countdown Tick
  useEffect(() => {
    const interval = setInterval(() => {
      setTimers((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (!t.running || t.remainingSec <= 0) return t;
          changed = true;
          const rem = t.remainingSec - 1;
          if (rem === 0) {
            playTimerChime();
            pushNotification('Timer Completed', `${t.label} has finished.`, 'timer');
            showToast(`Timer finished: ${t.label}`);
            return { ...t, remainingSec: 0, running: false };
          }
          return { ...t, remainingSec: rem };
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [pushNotification, showToast]);

  const navigate = useCallback(
    (next: ScreenId) => {
      void triggerHaptic(settings.hapticsEnabled);
      if (next === 'memories') {
        setActiveScreen('settings');
        setTimeout(() => {
          document
            .getElementById('settings-memories-section')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
        return;
      }
      if (next === 'live' && activeScreen !== 'live') {
        setPreviousScreen(activeScreen);
        voiceEngine.unlockAudio();
        setLiveVoiceError(null);
        liveSessionActiveRef.current = true;
        pendingNavigationAfterReplyRef.current = null;
        activeScreenRef.current = 'live';
        setActiveScreen('live');
        if (!emergencyRef.current) {
          const currentName = (userNameRef.current || settings.userName || 'Friend').trim();
          const welcomeGreeting =
            brainLanguageRef.current === 'en'
              ? `Hey ${currentName}, I'm listening.`
              : `हाँ ${currentName}, मैं सुन रही हूँ। बताओ क्या बात है?`;
          setLiveReplyText(welcomeGreeting);
          setTimeout(() => {
            if (activeScreenRef.current !== 'live' || !liveSessionActiveRef.current) return;
            void (async () => {
              // Start the single persistent microphone session BEFORE speaking greeting
              // so AudioRecord / MediaStream opens once and stays alive during greeting + all turns!
              await ensureContinuousLiveSessionRef.current();
              if (!isMutedRef.current && activeScreenRef.current === 'live') {
                await speakTextRef.current(welcomeGreeting, 'live-welcome');
              }
            })();
          }, 80);
        }
        return;
      }
      setActiveScreen(next);
    },
    [activeScreen, settings.hapticsEnabled, settings.userName],
  );

  const approvedMemoryContext = useMemo(() => {
    if (!memoryAccessEnabled) return '';
    return memories
      .filter((m) => m.approved)
      .slice(0, 15)
      .map((m) => `[${m.category}] ${m.title}: ${m.content}`)
      .join('\n');
  }, [memories, memoryAccessEnabled]);

  const speakText = useCallback(
    async (text: string, msgId?: string, afterEnd?: () => void) => {
      if (isMutedRef.current || emergencyRef.current) {
        setOrbState('idle');
        afterEnd?.();
        return;
      }
      setSpeakingMessageId(msgId || 'live');
      setOrbState('speaking');
      await voiceEngine.speak({
        text,
        provider: brain.ttsProvider,
        voice: brain.voiceId,
        language: brain.language,
        speed: settings.voiceSpeed,
        pitch: settings.voicePitch,
        volume: settings.voiceVolume,
        muted: isMutedRef.current,
        onPlaybackBlocked: () => {
          showToast('Tap anywhere or Unmute to allow audio playback in this browser.');
        },
        onEnd: () => {
          setSpeakingMessageId(null);
          setOrbState('idle');
          afterEnd?.();
        },
      });
    },
    [
      brain.ttsProvider,
      brain.voiceId,
      brain.language,
      settings.voiceSpeed,
      settings.voicePitch,
      settings.voiceVolume,
      showToast,
    ],
  );
  speakTextRef.current = speakText;

  const syncPreferredNameMemory = useCallback((cleanName: string) => {
    setMemories((prev) => {
      const now = Date.now();
      const content = `Address the user warmly as "${cleanName}" whenever greeting or talking with them.`;
      const exists = prev.some((m) => m.id === 'mem-user-preferred-name');
      if (exists) {
        return prev.map((m) =>
          m.id === 'mem-user-preferred-name'
            ? { ...m, content, approved: true, updatedAt: now }
            : m,
        );
      }
      return [
        {
          id: 'mem-user-preferred-name',
          category: 'personal',
          title: 'Preferred Name',
          content,
          approved: true,
          createdAt: now,
          updatedAt: now,
        },
        ...prev,
      ];
    });
  }, []);

  const applyPreferredUserName = useCallback(
    (rawName: string, notify = true): string | null => {
      const cleanName = rawName.trim().slice(0, 40);
      if (!cleanName) return null;
      const changed = userNameRef.current !== cleanName;
      userNameRef.current = cleanName;
      setSettings((prev) => (prev.userName === cleanName ? prev : { ...prev, userName: cleanName }));
      syncPreferredNameMemory(cleanName);
      if (notify && changed) {
        showToast(`Sara will now call you "${cleanName}".`);
      }
      return cleanName;
    },
    [showToast, syncPreferredNameMemory],
  );

  // Device & App Action Handlers
  const handleToggleFlashlight = useCallback(
    async (forceState?: boolean) => {
      if (emergencyRef.current) {
        showToast('Emergency Stop is active.');
        return;
      }
      const next = typeof forceState === 'boolean' ? forceState : !flashlightOn;
      const res = await setFlashlightState(next);
      setFlashlightOn(res.enabled);
      setScreenTorchFallback(res.enabled && res.mode === 'screen-light');
      logSecurityAction(`Flashlight turned ${res.enabled ? 'ON' : 'OFF'} (${res.mode})`, 'allowed');
      showToast(`Flashlight ${res.enabled ? 'enabled' : 'disabled'}`);
    },
    [flashlightOn, logSecurityAction, showToast],
  );

  const handleCreateTimer = useCallback(
    (label: string, seconds: number) => {
      const safeSec = Math.max(5, Math.min(seconds, 36000));
      const newTimer: TimerItem = {
        id: `tmr-${Date.now()}`,
        label,
        durationSec: safeSec,
        remainingSec: safeSec,
        running: true,
        createdAt: Date.now(),
      };
      setTimers((prev) => [newTimer, ...prev]);
      logSecurityAction(`Started timer "${label}" (${safeSec}s)`, 'allowed');
      showToast(`Timer started: ${label}`);
    },
    [logSecurityAction, showToast],
  );

  const handleOpenWhatsAppWithConfirm = useCallback(
    (prefillMessage = 'Hello from SARA AI.') => {
      if (emergencyRef.current) {
        showToast('Emergency Stop is active.');
        return;
      }
      setConfirmModal({
        open: true,
        title: 'Prepare WhatsApp Message',
        description: `Open WhatsApp with drafted message: "${prefillMessage}"?`,
        confirmLabel: 'Open WhatsApp',
        onConfirm: () => {
          setConfirmModal((m) => ({ ...m, open: false }));
          logSecurityAction('Prepared & launched WhatsApp draft', 'confirmed');
          void openWhatsAppChat('', prefillMessage);
        },
      });
    },
    [logSecurityAction, showToast],
  );

  const logTouchActivity = useCallback(
    (entry: Omit<TouchActivityLogEntry, 'id' | 'timestamp'>) => {
      const full: TouchActivityLogEntry = {
        ...entry,
        id: `touch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
      };
      setTouchLogs((prev) => [full, ...prev.slice(0, 199)]);
      void saraModulesDb.saveTouchLog(full);
    },
    [],
  );

  const refreshTouchState = useCallback(async () => {
    try {
      const snap = await getSmartTouchStatus();
      setTouchState(snap);
      if (
        prevTouchPermRef.current !== null &&
        prevTouchPermRef.current !== snap.permissionGranted
      ) {
        logTouchActivity({
          actionType: 'accessibility_permission',
          targetElement: 'SaraAccessibilityService',
          appName: 'Android Settings',
          status: 'permission_change',
          detail: snap.permissionGranted
            ? 'Accessibility permission granted by user.'
            : 'Accessibility permission revoked or inactive.',
          requestedBy: 'system',
        });
      }
      prevTouchPermRef.current = snap.permissionGranted;
    } catch {
      // ignore if native bridge unavailable
    }
  }, [logTouchActivity]);

  useEffect(() => {
    void refreshTouchState();
    let cleanup = async () => {};
    void addSmartTouchStateListener((ev) => {
      setTouchState({
        permissionGranted: Boolean(ev.permissionGranted),
        serviceBound: Boolean(ev.serviceBound),
        enabled: Boolean(ev.enabled),
        controlState: ev.controlState,
        currentPackage: ev.currentPackage || '',
        currentAppName: ev.currentAppName || '',
        lastDetectedElement: ev.lastDetectedElement || '',
        lastActionPerformed: ev.lastActionPerformed || '',
        indicatorVisible: Boolean(ev.indicatorVisible),
      });
    }).then((handle) => {
      cleanup = handle.remove;
    });
    return () => {
      void cleanup();
    };
  }, [refreshTouchState]);

  const handleOpenTouchAccessibilitySettings = useCallback(async () => {
    const opened = await openAccessibilitySettingsForTouch();
    if (!opened) {
      showToast(
        'Android Accessibility Settings are available after installing the Sara AI Android APK.',
      );
      return;
    }
    showToast('Opening Android Accessibility Settings. Enable Sara Smart Touch only if you consent.');
  }, [showToast]);

  const handleStartTouchControl = useCallback(async () => {
    if (emergencyRef.current) {
      showToast('Emergency Stop is active. Re-arm security systems first.');
      return;
    }
    if (!smartTouchEnabledRef.current) {
      showToast('Enable Smart Touch in Settings or the Smart Touch dashboard first.');
      navigate('touch');
      return;
    }
    try {
      const snap = await startSmartTouchControl();
      setTouchState(snap);
      logTouchActivity({
        actionType: 'start_control',
        targetElement: 'Smart Touch Session',
        appName: snap.currentAppName || 'Android',
        status: 'success',
        detail: 'Smart Touch screen control started with visible status notification.',
        requestedBy: 'user_tap',
      });
      logSecurityAction('Smart Touch screen control started by user', 'allowed', 'permission');
      showToast('Smart Touch screen control active.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not start Smart Touch control.';
      showToast(msg);
    }
  }, [logSecurityAction, logTouchActivity, navigate, showToast]);

  const handlePauseTouchControl = useCallback(async () => {
    const snap = await pauseSmartTouchControl();
    if (snap) {
      setTouchState(snap);
    } else {
      setTouchState((prev) => ({
        ...prev,
        controlState: 'paused',
        lastActionPerformed: 'Paused screen control',
      }));
    }
    logTouchActivity({
      actionType: 'pause_control',
      targetElement: 'Smart Touch Session',
      appName: touchStateRef.current.currentAppName || 'Sara AI',
      status: 'success',
      detail: 'Smart Touch screen control paused.',
      requestedBy: 'user_tap',
    });
    showToast('Smart Touch paused.');
  }, [logTouchActivity, showToast]);

  const handleResumeTouchControl = useCallback(async () => {
    if (emergencyRef.current) {
      showToast('Emergency Stop is active.');
      return;
    }
    const snap = await resumeSmartTouchControl();
    if (snap) {
      setTouchState(snap);
    } else {
      setTouchState((prev) => ({
        ...prev,
        controlState: smartTouchEnabledRef.current ? 'active' : prev.controlState,
        lastActionPerformed: 'Resumed screen control',
      }));
    }
    logTouchActivity({
      actionType: 'resume_control',
      targetElement: 'Smart Touch Session',
      appName: touchStateRef.current.currentAppName || 'Sara AI',
      status: 'success',
      detail: 'Smart Touch screen control resumed.',
      requestedBy: 'user_tap',
    });
    showToast('Smart Touch resumed.');
  }, [logTouchActivity, showToast]);

  const handleStopTouchControl = useCallback(async () => {
    const snap = await stopSmartTouchControl();
    if (snap) {
      setTouchState(snap);
    } else {
      setTouchState((prev) => ({
        ...prev,
        enabled: false,
        controlState: 'stopped',
        indicatorVisible: false,
        lastActionPerformed: 'Stopped screen control',
      }));
    }
    logTouchActivity({
      actionType: 'stop_control',
      targetElement: 'Smart Touch Session',
      appName: touchStateRef.current.currentAppName || 'Sara AI',
      status: 'success',
      detail: 'Smart Touch screen control stopped.',
      requestedBy: 'user_tap',
    });
    showToast('Smart Touch stopped.');
  }, [logTouchActivity, showToast]);

  const handleClearEmergencyHaltTouch = useCallback(async () => {
    const snap = await clearEmergencyHaltSmartTouch();
    if (snap) {
      setTouchState(snap);
    } else {
      setTouchState((prev) => ({
        ...prev,
        controlState: 'stopped',
        lastActionPerformed: 'Emergency halt cleared',
      }));
    }
  }, []);

  const handleExecuteTouchAction = useCallback(
    async (params: {
      actionType: TouchActionType;
      targetLabel?: string;
      targetElementId?: string;
      textInput?: string;
      confirmedByUser?: boolean;
      requestedBy?: TouchActivityLogEntry['requestedBy'];
    }): Promise<{
      ok: boolean;
      blocked?: boolean;
      requiresConfirmation?: boolean;
      error?: string;
      message?: string;
    }> => {
      const requestedBy = params.requestedBy || 'user_tap';
      const targetDesc = params.targetLabel || params.textInput || params.actionType;
      if (emergencyRef.current) {
        const error = 'Emergency Stop is active. Resume systems before running touch actions.';
        logTouchActivity({
          actionType: params.actionType,
          targetElement: targetDesc,
          appName: touchStateRef.current.currentAppName || 'Sara AI',
          status: 'blocked',
          detail: error,
          requestedBy,
        });
        showToast(error);
        return { ok: false, blocked: true, error };
      }

      if (!smartTouchEnabledRef.current) {
        const error = 'Smart Touch is disabled. Turn on Enable Smart Touch in Settings first.';
        logTouchActivity({
          actionType: params.actionType,
          targetElement: targetDesc,
          appName: touchStateRef.current.currentAppName || 'Sara AI',
          status: 'blocked',
          detail: error,
          requestedBy,
        });
        showToast(error);
        return { ok: false, blocked: true, error };
      }

      if (params.actionType === 'read_screen') {
        if (!isNativeAndroid()) {
          const msg =
            'Live Android screen reading requires the Sara Accessibility Service on an Android device. Use Screenshot OCR Upload below in browser mode.';
          return { ok: false, blocked: true, error: msg };
        }
        try {
          const snap = await inspectCurrentScreenViaAccessibility();
          const summary = snap.ocrText
            ? snap.ocrText.slice(0, 600)
            : `Detected ${snap.elements.length} visible UI element(s) on ${snap.appName || 'screen'}.`;
          logTouchActivity({
            actionType: 'read_screen',
            targetElement: `${snap.elements.length} elements`,
            appName: snap.appName || snap.packageName || 'Android',
            status: 'success',
            detail: summary.slice(0, 180),
            requestedBy,
          });
          setTouchState((prev) => ({
            ...prev,
            currentAppName: snap.appName || prev.currentAppName,
            currentPackage: snap.packageName || prev.currentPackage,
            lastActionPerformed: 'Read visible screen elements',
          }));
          return { ok: true, message: summary };
        } catch (err) {
          const error = err instanceof Error ? err.message : 'Unable to read active screen.';
          return { ok: false, error };
        }
      }

      const safety = assessTouchActionSafety({
        actionType: params.actionType,
        targetLabel: params.targetLabel,
        textInput: params.textInput,
        packageName: touchStateRef.current.currentPackage,
        requireConfirmForSkipAd: smartTouchConfirmSkipAdRef.current,
      });

      if (safety.blocked) {
        logTouchActivity({
          actionType: params.actionType,
          targetElement: targetDesc,
          appName: touchStateRef.current.currentAppName || 'Protected Screen',
          status: 'blocked',
          detail: safety.blockedReason,
          requestedBy,
        });
        logSecurityAction(
          `Blocked Smart Touch (${params.actionType}): ${safety.blockedReason}`,
          'blocked',
          'security',
        );
        showToast(safety.blockedReason);
        return { ok: false, blocked: true, error: safety.blockedReason };
      }

      const executeNow = async (confirmed: boolean) => {
        const res = await performSmartTouchAction({
          actionType: params.actionType,
          targetLabel: params.targetLabel,
          targetElementId: params.targetElementId,
          textInput: params.textInput,
          confirmedByUser: confirmed,
        });

        if (res.requiresConfirmation && !confirmed) {
          setConfirmModal({
            open: true,
            title:
              params.actionType === 'skip_ad'
                ? 'Confirm Skip Ad Interaction'
                : 'Confirm Sensitive Screen Interaction',
            description: `${res.error || 'Confirm this screen action before Sara interacts.'} Target: "${targetDesc}"`,
            confirmLabel: params.actionType === 'skip_ad' ? 'Skip Ad Now' : 'Allow Touch Action',
            danger: true,
            onConfirm: () => {
              setConfirmModal((m) => ({ ...m, open: false }));
              void executeNow(true);
            },
          });
          return { ok: false, requiresConfirmation: true, error: res.error };
        }

        if (res.ok) {
          logTouchActivity({
            actionType: params.actionType,
            targetElement: res.targetElement || targetDesc,
            appName: res.appName || touchStateRef.current.currentAppName || 'Android',
            status: confirmed ? 'confirmed' : 'success',
            detail: res.message || `Executed ${params.actionType}`,
            requestedBy,
          });
          logSecurityAction(
            `Smart Touch ${params.actionType} (${res.targetElement || targetDesc})`,
            confirmed ? 'confirmed' : 'allowed',
            'permission',
          );
          setTouchState((prev) => ({
            ...prev,
            currentAppName: res.appName || prev.currentAppName,
            lastDetectedElement: res.targetElement || prev.lastDetectedElement,
            lastActionPerformed: res.message || params.actionType,
          }));
          if (res.message) showToast(res.message);
          return { ok: true, message: res.message };
        }

        const errText = res.error || 'Touch action could not be completed.';
        logTouchActivity({
          actionType: params.actionType,
          targetElement: targetDesc,
          appName: res.appName || touchStateRef.current.currentAppName || 'Android',
          status: res.blocked ? 'blocked' : 'failed',
          detail: errText,
          requestedBy,
        });
        showToast(errText);
        return { ok: false, blocked: res.blocked, error: errText };
      };

      if (safety.requiresConfirmation && !params.confirmedByUser) {
        setConfirmModal({
          open: true,
          title:
            params.actionType === 'skip_ad'
              ? 'Skip Ad Button Detected'
              : 'Confirm Screen Interaction',
          description: `${safety.confirmationReason} Target: "${targetDesc}".`,
          confirmLabel: params.actionType === 'skip_ad' ? 'Press Skip Ad' : 'Confirm Action',
          danger: params.actionType !== 'skip_ad',
          onConfirm: () => {
            setConfirmModal((m) => ({ ...m, open: false }));
            void executeNow(true);
          },
        });
        return {
          ok: false,
          requiresConfirmation: true,
          message: safety.confirmationReason,
        };
      }

      return executeNow(Boolean(params.confirmedByUser));
    },
    [logSecurityAction, logTouchActivity, showToast],
  );

  const handleExecuteSuggestedAction = useCallback(
    (action: DeviceActionSuggestion) => {
      if (emergencyRef.current) {
        showToast('Emergency Stop is active.');
        return;
      }
      switch (action.type) {
        case 'flashlight_on':
          void handleToggleFlashlight(true);
          break;
        case 'flashlight_off':
          void handleToggleFlashlight(false);
          break;
        case 'set_timer':
          handleCreateTimer(
            String(action.payload?.label || 'SARA Timer'),
            Number(action.payload?.seconds || 300),
          );
          break;
        case 'open_youtube':
          void openYouTubeSearch(
            String(action.payload?.query || ''),
            Boolean(action.payload?.musicOnly),
          );
          break;
        case 'open_instagram':
          void openInstagramTarget(
            action.payload?.section === 'reels' ? 'reels' : 'home',
            String(action.payload?.query || ''),
          );
          break;
        case 'open_camera':
          navigate('phone');
          break;
        case 'prepare_whatsapp':
          handleOpenWhatsAppWithConfirm(String(action.payload?.message || 'Hello from SARA AI.'));
          break;
        case 'open_phone':
          navigate('phone');
          break;
        case 'open_apps_hub':
          navigate('apps');
          break;
        case 'open_otp_shield':
          navigate('otp');
          break;
        case 'volume_up':
          setVolume((v) => Math.min(100, v + 15));
          break;
        case 'volume_down':
          setVolume((v) => Math.max(0, v - 15));
          break;
        case 'brightness_up':
          setBrightness((b) => Math.min(100, b + 15));
          break;
        case 'brightness_down':
          setBrightness((b) => Math.max(40, b - 15));
          break;
        case 'open_settings':
          navigate('settings');
          break;
        case 'open_chat':
          navigate('chat');
          break;
        case 'open_home':
          navigate('home');
          break;
        case 'open_brain':
          navigate('brain');
          break;
        case 'open_automation':
          navigate('automation');
          break;
        case 'open_screen_ai':
          navigate('screenai');
          break;
        case 'open_files':
          navigate('files');
          break;
        case 'open_planner':
          navigate('planner');
          break;
        case 'open_briefing':
          navigate('briefing');
          break;
        case 'open_voice_guard':
          navigate('voiceguard');
          break;
        case 'open_smart_touch':
          navigate('touch');
          break;
        case 'touch_control_start':
          void handleStartTouchControl();
          break;
        case 'touch_control_pause':
          void handlePauseTouchControl();
          break;
        case 'touch_control_stop':
          void handleStopTouchControl();
          break;
        case 'touch_control_action':
          void handleExecuteTouchAction({
            actionType: String(action.payload?.actionType || 'tap') as TouchActionType,
            targetLabel: action.payload?.targetLabel
              ? String(action.payload.targetLabel)
              : undefined,
            textInput: action.payload?.textInput ? String(action.payload.textInput) : undefined,
            requestedBy: 'voice',
          });
          break;
        case 'exit_live':
          liveSessionActiveRef.current = false;
          navigate('home');
          break;
      }
    },
    [
      handleCreateTimer,
      handleExecuteTouchAction,
      handleOpenWhatsAppWithConfirm,
      handlePauseTouchControl,
      handleStartTouchControl,
      handleStopTouchControl,
      handleToggleFlashlight,
      navigate,
      showToast,
    ],
  );

  // Execute Smart Decision Engine Planned Steps
  const handleExecutePlannedStep = useCallback(
    async (actionKey: string, param?: string): Promise<string> => {
      switch (actionKey) {
        case 'open_youtube': {
          const url = await openYouTubeSearch(param || '', false);
          return `Opened YouTube (${url})`;
        }
        case 'youtube_music': {
          const url = await openYouTubeSearch(param || '', true);
          return `Opened YouTube Music (${url})`;
        }
        case 'media_play_pause': {
          const res = await dispatchMediaControl('play_pause');
          return res.detail;
        }
        case 'media_next': {
          const res = await dispatchMediaControl('next');
          return res.detail;
        }
        case 'media_prev': {
          const res = await dispatchMediaControl('previous');
          return res.detail;
        }
        case 'volume_down':
          setVolume((v) => Math.max(0, v - 15));
          return 'Reduced app volume slider by 15%.';
        case 'volume_up':
          setVolume((v) => Math.min(100, v + 15));
          return 'Increased app volume slider by 15%.';
        case 'open_instagram':
          await openInstagramTarget('home');
          return 'Opened Instagram.';
        case 'instagram_reels':
          await openInstagramTarget('reels');
          return 'Opened Instagram Reels.';
        case 'instagram_search':
          await openInstagramTarget('search', param || '');
          return `Opened Instagram search for "${param || 'explore'}"`;
        case 'open_whatsapp':
          await launchTargetApp('com.whatsapp', 'https://wa.me/');
          return 'Opened WhatsApp.';
        case 'open_camera':
          navigate('phone');
          return 'Navigated to Phone Camera.';
        case 'flashlight_on':
          await handleToggleFlashlight(true);
          return 'Flashlight turned ON.';
        case 'flashlight_off':
          await handleToggleFlashlight(false);
          return 'Flashlight turned OFF.';
        case 'set_timer':
          handleCreateTimer('SARA Planned Timer', Number(param) || 300);
          return `Timer started (${Number(param) || 300}s).`;
        case 'open_settings': {
          const opened = await openAndroidSettings('main');
          if (!opened) navigate('settings');
          return opened ? 'Opened Android Settings.' : 'Opened SARA Settings.';
        }
        default:
          return 'Unsupported app limitation: this target app does not expose a supported automation interface.';
      }
    },
    [handleCreateTimer, handleToggleFlashlight, navigate],
  );

  // Send Chat Message (supports attachments, Web Search, Deep Research, Live Action Notes, and OTP scrubbing)
  const sendMessage = useCallback(
    async (
      rawText: string,
      options?: {
        mode?: 'chat' | 'live';
        autoSpeak?: boolean;
        onLiveDone?: () => void;
        systemActionNote?: string;
        overrideUserName?: string;
        actionModifier?: MessageTransformAction;
        overrideHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
        overrideAttachments?: ChatAttachment[];
      },
    ) => {
      const text = rawText.trim();
      const attachmentsToSend = options?.overrideAttachments ?? pendingAttachments;
      const mode = options?.mode || 'chat';
      if ((!text && attachmentsToSend.length === 0) || isStreamingRef.current) {
        if (mode === 'live') options?.onLiveDone?.();
        return;
      }
      if (emergencyRef.current) {
        showToast('Emergency Stop is active. Re-arm in Security Dashboard.');
        return;
      }

      // OTP Shield privacy check before sending or storing in conversation logs
      const otpCheck = redactOtpForExternalAi(text);
      const safeText = otpCheck.sanitized;
      if (otpCheck.redacted && otpConfig.enabled) {
        showToast('OTP code masked locally by OTP Shield before AI transmission.');
        logSecurityAction('OTP value scrubbed locally before chat submission', 'blocked', 'otp');
      }

      const detectedName = !options?.actionModifier ? detectPreferredUserName(safeText) : null;
      if (detectedName) {
        applyPreferredUserName(detectedName, true);
      }
      const resolvedUserName =
        options?.overrideUserName || detectedName || userNameRef.current || settings.userName;

      const suggestedAction = detectDeviceIntent(safeText);
      const currentConvs = conversationsRef.current;
      let targetConv =
        currentConvs.find((c) => c.id === activeConversationIdRef.current) || currentConvs[0];

      let createdNewConv: Conversation | null = null;
      if (!targetConv) {
        const now = Date.now();
        createdNewConv = {
          id: `conv-${now}-${Math.random().toString(36).slice(2, 6)}`,
          title: (safeText || 'New Chat').slice(0, 34),
          createdAt: now,
          updatedAt: now,
          messages: [],
        };
        targetConv = createdNewConv;
        activeConversationIdRef.current = createdNewConv.id;
        setActiveConversationId(createdNewConv.id);
        void chatHistoryDb.setActiveConversationId(createdNewConv.id);
      }
      const targetConvId = targetConv.id;

      const userMsg: ChatMessage | null = options?.actionModifier
        ? null
        : {
            id: `msg-u-${Date.now()}`,
            role: 'user',
            content: safeText,
            timestamp: Date.now(),
            attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
          };

      const assistantId = `msg-a-${Date.now() + 1}`;
      const assistantPlaceholder: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        timestamp: Date.now() + 1,
        isStreaming: true,
        suggestedAction,
        webSearchUsed: webSearch,
        deepResearchUsed: deepResearch,
      };

      const historyForApi =
        options?.overrideHistory ??
        targetConv.messages
          .filter((m) => !m.isStreaming && m.content)
          .slice(-12)
          .map((m) => ({ role: m.role, content: m.content }));

      if (!options?.overrideAttachments) {
        setPendingAttachments([]);
      }

      const baseMessagesForTurn = [
        ...targetConv.messages,
        ...(userMsg ? [userMsg] : []),
        assistantPlaceholder,
      ];
      const nextTitle =
        !options?.actionModifier && targetConv.messages.length <= 1
          ? (safeText || 'Attachment Analysis').slice(0, 34)
          : targetConv.title;

      setConversations((prev) => {
        const list = createdNewConv ? [createdNewConv, ...prev] : prev;
        return list.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                title: nextTitle,
                updatedAt: Date.now(),
                messages: baseMessagesForTurn,
              }
            : c,
        );
      });

      // Offline AI Engine interception when offline or forced offline
      if (isOfflineRef.current && !options?.actionModifier) {
        const offlineRes = processOfflineCommand(safeText, {
          userName: resolvedUserName,
          language: brain.language,
          memories,
          files: fileHistory,
          tasks: plannerTasks,
          reminders,
        });

        if (offlineRes.suggestedAction) {
          handleExecuteSuggestedAction(offlineRes.suggestedAction);
        }

        if (offlineRes.queueForCloud && safeText) {
          setOfflineQueue((prev) => [
            {
              id: `off-${Date.now()}`,
              prompt: safeText,
              createdAt: Date.now(),
              status: 'queued',
            },
            ...prev.slice(0, 29),
          ]);
        }

        const offlineAssistantMsg: ChatMessage = {
          id: assistantId,
          role: 'assistant',
          content: offlineRes.replyText,
          timestamp: Date.now() + 1,
          suggestedAction: offlineRes.suggestedAction,
          isStreaming: false,
        };

        const completedOfflineConv: Conversation = {
          ...targetConv,
          title: nextTitle,
          updatedAt: Date.now(),
          messages: [
            ...targetConv.messages,
            ...(userMsg ? [userMsg] : []),
            offlineAssistantMsg,
          ],
        };

        setConversations((prev) =>
          prev.map((c) => (c.id === targetConvId ? completedOfflineConv : c)),
        );
        void chatHistoryDb.saveConversation(completedOfflineConv);

        if (mode === 'live') {
          setLiveReplyText(offlineRes.replyText);
        }

        if ((options?.autoSpeak || settings.autoSpeakReplies) && !isMutedRef.current) {
          setSpeakingMessageId(assistantId);
          setOrbState('speaking');
          await voiceEngine.speak({
            text: offlineRes.replyText,
            provider: 'browser',
            voice: brain.voiceId,
            language: brain.language,
            speed: settings.voiceSpeed,
            pitch: settings.voicePitch,
            volume: settings.voiceVolume,
            muted: isMutedRef.current,
            onEnd: () => {
              setSpeakingMessageId(null);
              const snap = voiceEngine.getContinuousSnapshot();
              setOrbState(snap.captureActive && !snap.paused ? 'listening' : 'idle');
              options?.onLiveDone?.();
            },
          });
        } else {
          const snap = voiceEngine.getContinuousSnapshot();
          setOrbState(snap.captureActive && !snap.paused ? 'listening' : 'idle');
          options?.onLiveDone?.();
        }
        return;
      }

      isStreamingRef.current = true;
      setIsStreaming(true);
      setOrbState('thinking');
      if (mode === 'live') {
        setLiveReplyText('Thinking...');
      }

      const abortController = new AbortController();
      chatAbortRef.current = abortController;
      let accumulated = '';
      let sourcesList: GroundingSource[] = [];

      const nameUpdateNote = detectedName
        ? `User asked to be called "${detectedName}". Saved permanently as their preferred name. Greet and confirm warmly using "${detectedName}" right away.`
        : '';
      const combinedNote = [options?.systemActionNote, nameUpdateNote].filter(Boolean).join(' ');
      const promptForModel = combinedNote
        ? `${safeText}\n\n[Executed Device/App Context: ${combinedNote} — Confirm concisely in your reply without inventing any unconfirmed external playback.]`
        : safeText;

      try {
        await streamChatCompletion({
          provider: brain.provider,
          model: brain.model,
          message: promptForModel,
          history: historyForApi,
          language: brain.language,
          responseStyle: brain.responseStyle,
          formalityMode: settings.formalityMode,
          answerLength: settings.answerLength,
          hinglishPreferred: settings.hinglishPreferred,
          memoriesContext: approvedMemoryContext,
          userName: resolvedUserName,
          mode,
          attachments: attachmentsToSend,
          webSearch,
          deepResearch,
          actionModifier: options?.actionModifier,
          providerFallback: brain.providerFallback,
          signal: abortController.signal,
          onSources: (srcs) => {
            sourcesList = srcs;
          },
          onToken: (token) => {
            accumulated += token;
            if (mode === 'live') {
              setLiveReplyText(accumulated);
            }
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetConvId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId ? { ...m, content: accumulated } : m,
                      ),
                    }
                  : c,
              ),
            );
          },
        });

        const finalMessages = baseMessagesForTurn.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: accumulated,
                isStreaming: false,
                sources: sourcesList.length > 0 ? sourcesList : undefined,
              }
            : m,
        );
        const completedConv: Conversation = {
          ...targetConv,
          title: nextTitle,
          updatedAt: Date.now(),
          messages: finalMessages,
        };

        setConversations((prev) =>
          prev.map((c) => (c.id === targetConvId ? completedConv : c)),
        );
        void chatHistoryDb.saveConversation(completedConv);

        isStreamingRef.current = false;
        setIsStreaming(false);
        chatAbortRef.current = null;

        if (accumulated && (options?.autoSpeak || settings.autoSpeakReplies)) {
          await speakText(accumulated, assistantId, options?.onLiveDone);
        } else {
          const snap = voiceEngine.getContinuousSnapshot();
          setOrbState(snap.captureActive && !snap.paused ? 'listening' : 'idle');
          options?.onLiveDone?.();
        }
      } catch (err) {
        const isAbort = err instanceof Error && err.name === 'AbortError';
        const errMsg = isAbort
          ? accumulated || 'Response interrupted.'
          : err instanceof Error
            ? err.message
            : 'Unable to reach AI server.';

        const failedMessages = baseMessagesForTurn.map((m) =>
          m.id === assistantId ? { ...m, content: errMsg, isStreaming: false } : m,
        );
        const failedConv: Conversation = {
          ...targetConv,
          title: nextTitle,
          updatedAt: Date.now(),
          messages: failedMessages,
        };

        setConversations((prev) =>
          prev.map((c) => (c.id === targetConvId ? failedConv : c)),
        );
        void chatHistoryDb.saveConversation(failedConv);

        if (mode === 'live') setLiveReplyText(errMsg);
        isStreamingRef.current = false;
        setIsStreaming(false);
        const snap = voiceEngine.getContinuousSnapshot();
        setOrbState(snap.captureActive && !snap.paused ? 'listening' : 'idle');
        chatAbortRef.current = null;
        if (!isAbort && mode === 'live') {
          setLiveVoiceError(errMsg);
          setTimeout(() => {
            options?.onLiveDone?.();
          }, 400);
        }
      }
    },
    [
      activeConversationId,
      approvedMemoryContext,
      brain.language,
      brain.model,
      brain.provider,
      brain.providerFallback,
      brain.responseStyle,
      conversations,
      deepResearch,
      isStreaming,
      logSecurityAction,
      otpConfig.enabled,
      pendingAttachments,
      settings.autoSpeakReplies,
      settings.userName,
      showToast,
      speakText,
      webSearch,
      applyPreferredUserName,
      memories,
      fileHistory,
      plannerTasks,
      reminders,
      handleExecuteSuggestedAction,
      brain.voiceId,
      settings.voiceSpeed,
      settings.voicePitch,
      settings.voiceVolume,
    ],
  );

  // Message Action Toolbar Transform Handler (Regenerate, Continue, Shorter, Detail, Translate)
  const handleTransformMessage = useCallback(
    (msgId: string, action: MessageTransformAction) => {
      const conv = conversations.find((c) => c.id === activeConversationId);
      if (!conv) return;
      const idx = conv.messages.findIndex((m) => m.id === msgId);
      if (idx === -1) return;
      const targetMsg = conv.messages[idx];

      if (action === 'regenerate') {
        const prevUser = [...conv.messages.slice(0, idx)]
          .reverse()
          .find((m) => m.role === 'user');
        if (!prevUser) return;
        const historyBefore = conv.messages
          .slice(0, idx)
          .filter((m) => !m.isStreaming && m.content)
          .map((m) => ({ role: m.role, content: m.content }));
        void sendMessage(prevUser.content, {
          actionModifier: 'regenerate',
          overrideHistory: historyBefore,
          overrideAttachments: prevUser.attachments || [],
        });
        return;
      }

      const instructionMap: Record<Exclude<MessageTransformAction, 'regenerate'>, string> = {
        continue: 'Continue your previous response seamlessly.',
        shorter: 'Make your previous response shorter and more concise.',
        detail: 'Explain your previous response in greater detail.',
        translate_hi: 'Translate your previous response into clear, natural Hindi.',
        translate_en: 'Translate your previous response into clear, natural English.',
      };

      void sendMessage(instructionMap[action], {
        actionModifier: action,
        overrideHistory: [
          { role: 'assistant', content: targetMsg.content },
        ],
        overrideAttachments: [],
      });
    },
    [activeConversationId, conversations, sendMessage],
  );

  // Camera capture for Chat Attachments
  const handleOpenChatCamera = async () => {
    if (isNativeAndroid()) {
      try {
        const dataUrl = await capturePhotoNativeOrWeb();
        if (dataUrl) {
          setPendingAttachments((prev) => [
            ...prev,
            {
              id: `att-cam-${Date.now()}`,
              name: `Camera_${Date.now()}.jpg`,
              mimeType: 'image/jpeg',
              sizeBytes: Math.round(dataUrl.length * 0.75),
              kind: 'image',
              previewUrl: dataUrl,
              dataBase64: dataUrl.split(',')[1],
            },
          ]);
          return;
        }
      } catch {
        // fallback to web camera modal
      }
    }

    setChatCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      chatCamStreamRef.current = stream;
      setTimeout(() => {
        if (chatVideoRef.current) chatVideoRef.current.srcObject = stream;
      }, 60);
    } catch {
      setChatCameraOpen(false);
      showToast('Camera permission denied or unavailable.');
    }
  };

  const snapChatPhoto = () => {
    if (!chatVideoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = chatVideoRef.current.videoWidth || 640;
    canvas.height = chatVideoRef.current.videoHeight || 480;
    canvas.getContext('2d')?.drawImage(chatVideoRef.current, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    chatCamStreamRef.current?.getTracks().forEach((t) => t.stop());
    chatCamStreamRef.current = null;
    setChatCameraOpen(false);
    setPendingAttachments((prev) => [
      ...prev,
      {
        id: `att-cam-${Date.now()}`,
        name: `Photo_${new Date().toLocaleTimeString().replace(/:/g, '-')}.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: Math.round(dataUrl.length * 0.75),
        kind: 'image',
        previewUrl: dataUrl,
        dataBase64: dataUrl.split(',')[1],
      },
    ]);
  };

  sendMessageRef.current = sendMessage;

  // Voice Input Handler
  const startOneShotVoice = useCallback(
    (navigateToChat = false) => {
      voiceEngine.unlockAudio();
      if (emergencyRef.current) {
        showToast('Emergency Stop is active.');
        return;
      }
      if (isListening) {
        voiceEngine.stopListening();
        setIsListening(false);
        setOrbState('idle');
        return;
      }
      setInterimTranscript('');
      setLiveVoiceError(null);
      const started = voiceEngine.startListening({
        language: brain.language,
        continuous: false,
        onModeChange: (mode) => setVoiceCaptureMode(mode),
        onProcessingVoice: () => {
          setIsListening(false);
          setOrbState('thinking');
        },
        onInterim: (t) => setInterimTranscript(t),
        onFinal: (finalText) => {
          setIsListening(false);
          setInterimTranscript('');
          if (navigateToChat) setActiveScreen('chat');
          void sendMessageRef.current(finalText, {
            mode: 'chat',
            autoSpeak: settings.autoSpeakReplies,
          });
        },
        onError: (err) => {
          setIsListening(false);
          setOrbState('idle');
          showToast(err);
        },
        onEnd: (meta) => {
          setIsListening(false);
          if (meta?.reason !== 'completed' && meta?.reason !== 'transcribed') {
            setOrbState((curr) => (curr === 'listening' ? 'idle' : curr));
          }
        },
      });
      if (started) {
        setIsListening(true);
        setOrbState('listening');
      }
    },
    [brain.language, isListening, settings.autoSpeakReplies, showToast],
  );

  // Execute voice command during Live Talk and return context so Sara confirms aloud
  const executeLiveVoiceCommand = useCallback(
    async (spokenText: string): Promise<{ closeLiveNow?: boolean; actionNote?: string }> => {
      const trimmed = spokenText.trim();
      if (!trimmed || emergencyRef.current) return {};

      const intent = detectDeviceIntent(trimmed);
      if (intent?.type === 'exit_live') {
        liveSessionActiveRef.current = false;
        return { closeLiveNow: true };
      }

      const lower = trimmed.toLowerCase();
      const matchedRoutine = routines.find(
        (r) => r.enabled && lower.includes(r.triggerPhrase.toLowerCase()),
      );
      if (matchedRoutine) {
        // Execute non-speech steps immediately, then Sara responds verbally
        for (const step of matchedRoutine.steps) {
          switch (step.type) {
            case 'open_youtube':
              await openYouTubeSearch(step.param || '', false);
              break;
            case 'set_timer':
              handleCreateTimer(matchedRoutine.name, Number(step.param || 300));
              break;
            case 'flashlight_on':
              await handleToggleFlashlight(true);
              break;
            case 'flashlight_off':
              await handleToggleFlashlight(false);
              break;
            case 'prepare_whatsapp':
              handleOpenWhatsAppWithConfirm(step.param || 'Hi from SARA AI.');
              break;
            case 'open_camera':
              pendingNavigationAfterReplyRef.current = 'phone';
              break;
            case 'smart_touch_action':
              await handleExecuteTouchAction({
                actionType: String(step.param || 'scroll_down') as TouchActionType,
                requestedBy: 'automation',
              });
              break;
          }
        }
        logSecurityAction(`Executed voice routine "${matchedRoutine.name}"`, 'allowed', 'automation');
        return { actionNote: `Ran automation routine "${matchedRoutine.name}".` };
      }

      if (!intent) return {};

      switch (intent.type) {
        case 'flashlight_on':
          await handleToggleFlashlight(true);
          return { actionNote: 'Flashlight turned ON.' };
        case 'flashlight_off':
          await handleToggleFlashlight(false);
          return { actionNote: 'Flashlight turned OFF.' };
        case 'set_timer': {
          const secs = Number(intent.payload?.seconds || 300);
          const lbl = String(intent.payload?.label || 'SARA Timer');
          handleCreateTimer(lbl, secs);
          return { actionNote: `Started ${lbl} (${secs} seconds).` };
        }
        case 'volume_up':
          setVolume((v) => Math.min(100, v + 15));
          showToast('Volume increased');
          return { actionNote: 'Increased SARA/app volume by 15%.' };
        case 'volume_down':
          setVolume((v) => Math.max(0, v - 15));
          showToast('Volume decreased');
          return { actionNote: 'Decreased SARA/app volume by 15%.' };
        case 'brightness_up':
          setBrightness((b) => Math.min(100, b + 15));
          showToast('Brightness increased');
          return { actionNote: 'Increased screen brightness by 15%.' };
        case 'brightness_down':
          setBrightness((b) => Math.max(40, b - 15));
          showToast('Brightness decreased');
          return { actionNote: 'Decreased screen brightness by 15%.' };
        case 'open_youtube': {
          const query = String(intent.payload?.query || '');
          const musicOnly = Boolean(intent.payload?.musicOnly);
          const url = await openYouTubeSearch(query, musicOnly);
          return {
            actionNote: `Opened ${musicOnly ? 'YouTube Music' : 'YouTube'} (${url})${query ? ` searching for "${query}"` : ''}.`,
          };
        }
        case 'open_instagram': {
          const section = intent.payload?.section === 'reels' ? 'reels' : 'home';
          const query = String(intent.payload?.query || '');
          const url = await openInstagramTarget(query ? 'search' : section, query);
          return { actionNote: `Opened Instagram (${url}).` };
        }
        case 'prepare_whatsapp': {
          const msg = String(intent.payload?.message || 'Hello from SARA AI.');
          handleOpenWhatsAppWithConfirm(msg);
          return { actionNote: 'Prepared WhatsApp confirmation dialog with message draft.' };
        }
        case 'open_camera':
        case 'open_phone':
          pendingNavigationAfterReplyRef.current = 'phone';
          return { actionNote: 'Opening Phone / Camera panel right after speaking.' };
        case 'open_settings':
          pendingNavigationAfterReplyRef.current = 'settings';
          return { actionNote: 'Opening Settings right after speaking.' };
        case 'open_otp_shield':
          pendingNavigationAfterReplyRef.current = 'otp';
          return { actionNote: 'Opening OTP Shield right after speaking.' };
        case 'open_apps_hub':
          pendingNavigationAfterReplyRef.current = 'apps';
          return { actionNote: 'Opening Smart App Hub right after speaking.' };
        case 'open_chat':
          pendingNavigationAfterReplyRef.current = 'chat';
          return { actionNote: 'Opening Chat screen right after speaking.' };
        case 'open_home':
          pendingNavigationAfterReplyRef.current = 'home';
          return { actionNote: 'Returning to Home screen right after speaking.' };
        case 'open_brain':
          pendingNavigationAfterReplyRef.current = 'brain';
          return { actionNote: 'Opening AI Brain screen right after speaking.' };
        case 'open_automation':
          pendingNavigationAfterReplyRef.current = 'automation';
          return { actionNote: 'Opening Automation screen right after speaking.' };
        case 'open_screen_ai':
          pendingNavigationAfterReplyRef.current = 'screenai';
          return { actionNote: 'Opening Screen Understanding AI right after speaking.' };
        case 'open_files':
          pendingNavigationAfterReplyRef.current = 'files';
          return { actionNote: 'Opening Files Assistant right after speaking.' };
        case 'open_planner':
          pendingNavigationAfterReplyRef.current = 'planner';
          return { actionNote: 'Opening Smart Task Planner right after speaking.' };
        case 'open_briefing':
          pendingNavigationAfterReplyRef.current = 'briefing';
          return { actionNote: 'Opening Daily Briefing right after speaking.' };
        case 'open_voice_guard':
          pendingNavigationAfterReplyRef.current = 'voiceguard';
          return { actionNote: 'Opening Hey Sara and Offline Assistant hub right after speaking.' };
        case 'open_smart_touch':
          pendingNavigationAfterReplyRef.current = 'touch';
          return { actionNote: 'Opening Smart Touch Control dashboard right after speaking.' };
        case 'touch_control_start': {
          if (!smartTouchEnabledRef.current) {
            pendingNavigationAfterReplyRef.current = 'touch';
            return {
              actionNote:
                'Smart Touch is currently disabled in Settings. Opening Smart Touch dashboard so you can enable it and grant Accessibility permission.',
            };
          }
          await handleStartTouchControl();
          return {
            actionNote: touchStateRef.current.permissionGranted
              ? 'Smart Touch screen control started.'
              : 'Attempted to start Smart Touch; Android Accessibility permission is still required.',
          };
        }
        case 'touch_control_pause':
          await handlePauseTouchControl();
          return { actionNote: 'Paused Smart Touch screen control.' };
        case 'touch_control_stop':
          await handleStopTouchControl();
          return { actionNote: 'Stopped Smart Touch screen control.' };
        case 'touch_control_action': {
          const actionType = String(intent.payload?.actionType || 'tap') as TouchActionType;
          const targetLabel = intent.payload?.targetLabel
            ? String(intent.payload.targetLabel)
            : undefined;
          const textInput = intent.payload?.textInput
            ? String(intent.payload.textInput)
            : undefined;
          const outcome = await handleExecuteTouchAction({
            actionType,
            targetLabel,
            textInput,
            requestedBy: 'voice',
          });
          if (outcome.requiresConfirmation) {
            return {
              actionNote: `Asking user for explicit confirmation before performing ${actionType}${targetLabel ? ` on "${targetLabel}"` : ''}.`,
            };
          }
          if (outcome.ok) {
            return {
              actionNote: outcome.message || `Executed Smart Touch action ${actionType}.`,
            };
          }
          return {
            actionNote:
              outcome.error || `Could not perform Smart Touch action ${actionType}.`,
          };
        }
        default:
          return {};
      }
    },
    [
      handleCreateTimer,
      handleExecuteTouchAction,
      handleOpenWhatsAppWithConfirm,
      handlePauseTouchControl,
      handleStartTouchControl,
      handleStopTouchControl,
      handleToggleFlashlight,
      logSecurityAction,
      routines,
      showToast,
    ],
  );

  // True Persistent Continuous Microphone Session (keeps AudioRecord / MediaStream alive across turns & TTS)
  const ensureContinuousLiveSession = useCallback(async (): Promise<boolean> => {
    voiceEngine.unlockAudio();
    if (emergencyRef.current) {
      liveSessionActiveRef.current = false;
      showToast('Emergency Stop is active.');
      return false;
    }

    setLiveVoiceError(null);
    liveSessionActiveRef.current = true;

    return voiceEngine.startContinuousSession({
      language: brainLanguageRef.current,
      onInterim: (t) => setInterimTranscript(t),
      onError: (err) => {
        setLiveVoiceError(err);
        showToast(err);
      },
      onCommand: async (finalText) => {
        setInterimTranscript(finalText);
        const cmdResult = await executeLiveVoiceCommand(finalText);
        if (cmdResult.closeLiveNow) {
          const byeText =
            brainLanguageRef.current === 'en'
              ? 'Okay, closing Live Talk now.'
              : 'ठीक है, मैं लाइव टॉक बंद कर रही हूँ।';
          setLiveReplyText(byeText);
          await speakTextRef.current(byeText);
          await voiceEngine.stopContinuousSession();
          setIsListening(false);
          setOrbState('idle');
          setActiveScreen(previousScreen === 'live' ? 'home' : previousScreen);
          return;
        }

        await sendMessageRef.current(finalText, {
          mode: 'live',
          autoSpeak: !isMutedRef.current,
          systemActionNote: cmdResult.actionNote,
          onLiveDone: () => {
            const targetScreen = pendingNavigationAfterReplyRef.current;
            if (targetScreen) {
              pendingNavigationAfterReplyRef.current = null;
              setActiveScreen(targetScreen);
            }
          },
        });
      },
    });
  }, [executeLiveVoiceCommand, previousScreen, showToast]);

  ensureContinuousLiveSessionRef.current = ensureContinuousLiveSession;

  const handleInterruptSara = useCallback(() => {
    voiceEngine.unlockAudio();
    chatAbortRef.current?.abort();
    voiceEngine.stopSpeaking();
    isStreamingRef.current = false;
    setIsStreaming(false);
    setSpeakingMessageId(null);
    const snap = voiceEngine.getContinuousSnapshot();
    setOrbState(snap.captureActive && !snap.paused ? 'listening' : 'idle');
  }, []);

  const handleRunRoutine = useCallback(
    async (routine: AutomationRoutine) => {
      if (emergencyRef.current || !routine.enabled) return;
      routineAbortRef.current = false;
      setRunningRoutineId(routine.id);

      let completedSteps = 0;
      for (const step of routine.steps) {
        if (routineAbortRef.current || emergencyRef.current) {
          setExecHistory((prev) => [
            {
              id: `hist-${Date.now()}`,
              routineId: routine.id,
              routineName: routine.name,
              status: 'stopped',
              detail: 'Execution stopped by user.',
              timestamp: Date.now(),
            },
            ...prev.slice(0, 29),
          ]);
          setRunningRoutineId(null);
          return;
        }

        switch (step.type) {
          case 'open_youtube':
            await openYouTubeSearch(step.param || '', false);
            break;
          case 'set_timer':
            handleCreateTimer(routine.name, Number(step.param || 300));
            break;
          case 'flashlight_on':
            await handleToggleFlashlight(true);
            break;
          case 'flashlight_off':
            await handleToggleFlashlight(false);
            break;
          case 'open_camera':
            navigate('phone');
            break;
          case 'prepare_whatsapp':
            handleOpenWhatsAppWithConfirm(step.param || 'Hi from SARA AI.');
            break;
          case 'speak_briefing':
            await speakText(step.param || `${routine.name} completed.`);
            break;
          case 'smart_touch_action':
            await handleExecuteTouchAction({
              actionType: String(step.param || 'scroll_down') as TouchActionType,
              requestedBy: 'automation',
            });
            break;
        }
        completedSteps++;
      }

      setRoutines((prev) =>
        prev.map((r) => (r.id === routine.id ? { ...r, lastRunAt: Date.now() } : r)),
      );
      setExecHistory((prev) => [
        {
          id: `hist-${Date.now()}`,
          routineId: routine.id,
          routineName: routine.name,
          status: 'completed',
          detail: `Executed ${completedSteps} step(s).`,
          timestamp: Date.now(),
        },
        ...prev.slice(0, 29),
      ]);
      logSecurityAction(`Executed routine "${routine.name}"`, 'allowed', 'automation');
      showToast(`Routine completed: ${routine.name}`);
      setRunningRoutineId(null);
    },
    [
      handleCreateTimer,
      handleExecuteTouchAction,
      handleOpenWhatsAppWithConfirm,
      handleToggleFlashlight,
      logSecurityAction,
      navigate,
      showToast,
      speakText,
    ],
  );

  const handleStopAllAutomations = useCallback(() => {
    routineAbortRef.current = true;
    setRunningRoutineId(null);
    setRoutines((prev) => prev.map((r) => ({ ...r, enabled: false })));
    logSecurityAction('All automation routines stopped and disabled', 'halted', 'automation');
    showToast('All automations stopped.');
  }, [logSecurityAction, showToast]);

  const handleEmergencyStop = useCallback(() => {
    setEmergencyHalted(true);
    routineAbortRef.current = true;
    chatAbortRef.current?.abort();
    void voiceEngine.stopContinuousSession();
    voiceEngine.stopListening();
    voiceEngine.stopSpeaking();
    void emergencyStopSmartTouch();
    setTouchState((prev) => ({
      ...prev,
      controlState: 'emergency_halted',
      indicatorVisible: false,
      lastActionPerformed: 'Emergency Stop activated',
    }));
    logTouchActivity({
      actionType: 'emergency_stop',
      targetElement: 'all_touch_controls',
      appName: 'Sara AI',
      status: 'blocked',
      detail: 'Emergency Stop immediately halted Smart Touch Control.',
      requestedBy: 'system',
    });
    setIsListening(false);
    setIsStreaming(false);
    setSpeakingMessageId(null);
    setRunningRoutineId(null);
    setOrbState('idle');
    void setFlashlightState(false);
    setFlashlightOn(false);
    setScreenTorchFallback(false);
    logSecurityAction('Emergency Stop triggered — voice, routines, Smart Touch & controls halted', 'halted', 'security');
    pushNotification('Emergency Stop Active', 'All voice, automation, Smart Touch, and device controls halted.', 'security');
    showToast('Emergency Stop Activated');
  }, [logSecurityAction, logTouchActivity, pushNotification, showToast]);

  const handleSummarizeLatestChat = useCallback(async () => {
    const activeConv =
      conversations.find((c) => c.id === activeConversationId) || conversations[0];
    if (!activeConv || activeConv.messages.length === 0) return;

    const transcript = activeConv.messages
      .map((m) => `${m.role === 'user' ? 'User' : 'SARA'}: ${m.content}`)
      .join('\n');

    setIsSummarizing(true);
    try {
      const summary = await summarizeConversationApi(transcript);
      setMemories((prev) => [
        {
          id: `mem-${Date.now()}`,
          category: 'summaries',
          title: `Summary: ${activeConv.title}`,
          content: summary,
          approved: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        ...prev,
      ]);
      showToast('Conversation summarized into Memories.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to summarize conversation.');
    } finally {
      setIsSummarizing(false);
    }
  }, [activeConversationId, conversations, showToast]);

  // Sync Hey Sara Wake Word Engine without microphone collision
  useEffect(() => {
    if (!settings.heySaraEnabled || emergencyHalted) {
      wakeWordEngine.stop();
      setWakeStatus(emergencyHalted ? 'Paused (Emergency Stop)' : 'Hey Sara standby');
      return;
    }
    if (activeScreen === 'live' || isListening || micSnapshot.captureActive) {
      wakeWordEngine.pause();
      setWakeStatus('Paused during active voice interaction');
      return;
    }

    const started = wakeWordEngine.start({
      language: brain.language,
      sensitivity: settings.heySaraSensitivity,
      batterySaver: settings.heySaraBatterySaver,
      onStatusChange: (_, detail) => {
        if (detail) setWakeStatus(detail);
      },
      onWakeDetected: (trailingCommand) => {
        voiceEngine.unlockAudio();
        navigate('live');
        if (trailingCommand) {
          setTimeout(() => {
            void (async () => {
              const cmdRes = await executeLiveVoiceCommand(trailingCommand);
              await sendMessageRef.current(trailingCommand, {
                mode: 'live',
                autoSpeak: !isMutedRef.current,
                systemActionNote: cmdRes.actionNote,
              });
            })();
          }, 320);
        }
      },
    });
    if (!started && wakeWordEngine.isRunning()) {
      wakeWordEngine.resume();
    }
    return () => {
      wakeWordEngine.stop();
    };
  }, [
    settings.heySaraEnabled,
    settings.heySaraSensitivity,
    settings.heySaraBatterySaver,
    brain.language,
    emergencyHalted,
    activeScreen,
    isListening,
    micSnapshot.captureActive,
    navigate,
    executeLiveVoiceCommand,
  ]);

  const handleSyncOfflineQueue = useCallback(async () => {
    if (isOfflineRef.current) {
      showToast('Connect to the internet first to sync queued tasks.');
      return;
    }
    const pending = offlineQueue.filter((q) => q.status === 'queued');
    if (pending.length === 0) return;

    for (const item of pending) {
      let answer = '';
      try {
        await streamChatCompletion({
          provider: brain.provider,
          model: brain.model,
          message: item.prompt,
          history: [],
          language: brain.language,
          responseStyle: brain.responseStyle,
          memoriesContext: approvedMemoryContext,
          userName: settings.userName,
          mode: 'chat',
          providerFallback: brain.providerFallback,
          onToken: (tok) => {
            answer += tok;
          },
        });
        setOfflineQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: 'synced', result: answer.trim() } : q,
          ),
        );
      } catch (err) {
        setOfflineQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'failed',
                  result: err instanceof Error ? err.message : 'Sync failed',
                }
              : q,
          ),
        );
      }
    }
    showToast(`Synced ${pending.length} queued offline task(s).`);
  }, [
    approvedMemoryContext,
    brain.language,
    brain.model,
    brain.provider,
    brain.providerFallback,
    brain.responseStyle,
    offlineQueue,
    settings.userName,
    showToast,
  ]);

  // Local Crash / Error Diagnostics Listener (strictly opt-in)
  const recordDiagnostic = useCallback(
    (level: DiagnosticLogEntry['level'], area: string, message: string, stack?: string) => {
      if (!settings.diagnosticsOptIn && !settings.crashReportingOptIn) return;
      const entry: DiagnosticLogEntry = {
        id: `diag-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        level,
        area,
        message: message.slice(0, 500),
        stack: stack?.slice(0, 1000),
        timestamp: Date.now(),
      };
      setDiagnostics((prev) => [entry, ...prev.slice(0, 99)]);
      void saraModulesDb.saveDiagnostic(entry);
    },
    [settings.diagnosticsOptIn, settings.crashReportingOptIn],
  );

  useEffect(() => {
    if (!settings.crashReportingOptIn) return;
    const onErr = (ev: ErrorEvent) => {
      recordDiagnostic('error', 'window.error', ev.message || 'Unhandled runtime error', ev.error?.stack);
    };
    const onRej = (ev: PromiseRejectionEvent) => {
      const reason = ev.reason instanceof Error ? ev.reason.message : String(ev.reason || 'Promise rejection');
      recordDiagnostic('error', 'unhandledrejection', reason);
    };
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    return () => {
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
    };
  }, [settings.crashReportingOptIn, recordDiagnostic]);

  // Android Widget & Quick Settings Tile Deep-Link Routing
  const routeWidgetTarget = useCallback(
    (target: string) => {
      if (target === 'voice') {
        navigate('live');
      } else if (target === 'new_chat') {
        const now = Date.now();
        const fresh: Conversation = {
          id: `conv-${now}-${Math.random().toString(36).slice(2, 6)}`,
          title: 'New Conversation',
          createdAt: now,
          updatedAt: now,
          messages: [],
        };
        setConversations((prev) => [fresh, ...prev]);
        setActiveConversationId(fresh.id);
        activeConversationIdRef.current = fresh.id;
        void chatHistoryDb.saveConversation(fresh);
        void chatHistoryDb.setActiveConversationId(fresh.id);
        navigate('chat');
      } else if (target === 'reminder') {
        navigate('planner');
      } else if (target === 'briefing') {
        navigate('briefing');
      } else if (target === 'touch') {
        navigate('touch');
      } else {
        navigate('home');
      }
    },
    [navigate],
  );

  useEffect(() => {
    let cleanup = async () => {};
    void consumePendingWidgetTarget().then((pending) => {
      if (pending) routeWidgetTarget(pending);
    });
    void addWidgetActionListener((target) => {
      routeWidgetTarget(target);
    }).then((handle) => {
      cleanup = handle.remove;
    });
    return () => {
      void cleanup();
    };
  }, [routeWidgetTarget]);

  const handleExportFullBackup = useCallback(async () => {
    const localSnapshot: Record<string, unknown> = {
      settings,
      brain,
      memories,
      routines,
      plannerTasks,
      reminders,
      conversations,
    };
    const payload = await saraModulesDb.exportFullBackup(localSnapshot);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sara-ai-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Full Sara AI backup downloaded.');
  }, [settings, brain, memories, routines, plannerTasks, reminders, conversations, showToast]);

  const handleImportFullBackup = useCallback(
    async (file: File) => {
      try {
        const raw = await file.text();
        const parsed = JSON.parse(raw) as FullSaraBackupPayload;
        await saraModulesDb.importFullBackup(parsed);
        const l = parsed.localStorageData || {};
        if (l.settings && typeof l.settings === 'object') {
          setSettings({ ...DEFAULT_SETTINGS, ...(l.settings as Partial<SaraSettings>) });
        }
        if (l.brain && typeof l.brain === 'object') {
          setBrain({ ...DEFAULT_BRAIN, ...(l.brain as Partial<BrainConfig>) });
        }
        if (Array.isArray(l.memories)) setMemories(l.memories as MemoryItem[]);
        if (Array.isArray(l.routines)) setRoutines(l.routines as AutomationRoutine[]);
        if (Array.isArray(l.plannerTasks)) setPlannerTasks(l.plannerTasks as PlannerTaskItem[]);
        if (Array.isArray(l.reminders)) setReminders(l.reminders as ReminderItem[]);
        if (Array.isArray(l.conversations)) {
          const restoredConvs = l.conversations as Conversation[];
          setConversations(restoredConvs);
          for (const conv of restoredConvs) {
            void chatHistoryDb.saveConversation(conv);
          }
          if (restoredConvs[0]?.id) {
            setActiveConversationId(restoredConvs[0].id);
            activeConversationIdRef.current = restoredConvs[0].id;
          }
        }
        const [refreshedKb, refreshedTouchLogs] = await Promise.all([
          saraModulesDb.listKnowledge(),
          saraModulesDb.listTouchLogs(),
        ]);
        setKnowledgeEntries(refreshedKb);
        setTouchLogs(refreshedTouchLogs);
        showToast('Backup restored cleanly.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to restore backup file.');
      }
    },
    [showToast],
  );

  const statusLabel = emergencyHalted
    ? 'Emergency Stop Active'
    : orbState === 'error'
      ? 'Action Error — Tap to Retry'
      : orbState === 'listening'
        ? 'Listening...'
        : orbState === 'thinking'
          ? 'Thinking...'
          : orbState === 'speaking'
            ? 'Speaking...'
            : isOffline
              ? 'Offline Mode Ready'
              : 'Ready & Listening';

  const navItems: Array<{
    id: ScreenId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    isCenterOrb?: boolean;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'live', label: 'Sara Orb', icon: Radio, isCenterOrb: true },
    { id: 'brain', label: 'AI Brain', icon: Brain },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const secondaryItems: Array<{
    id: ScreenId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'modules', label: '2.0 Tools Hub', icon: LayoutGrid },
    { id: 'history', label: 'Chat History', icon: History },
    { id: 'research', label: 'Web Research', icon: Globe },
    { id: 'vision', label: 'Camera Vision', icon: Camera },
    { id: 'translator', label: 'Translator', icon: Languages },
    { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen },
    { id: 'agents', label: 'Multi-Agent', icon: Bot },
    { id: 'skills', label: 'Skills & Extensions', icon: Puzzle },
    { id: 'notifications_center', label: 'Notification Center', icon: BellRing },
    { id: 'notes', label: 'Quick Notes', icon: ClipboardList },
    { id: 'qr', label: 'QR & Barcode', icon: QrCode },
    { id: 'analytics', label: 'AI Analytics', icon: Activity },
    { id: 'personalize', label: 'Personalization', icon: Palette },
    { id: 'help', label: 'Help Center', icon: HelpCircle },
    { id: 'screenai', label: 'Screen AI', icon: MonitorUp },
    { id: 'touch', label: 'Smart Touch Control', icon: Hand },
    { id: 'files', label: 'Files Assistant', icon: FileText },
    { id: 'planner', label: 'Task Planner', icon: ListChecks },
    { id: 'briefing', label: 'Daily Briefing', icon: CalendarClock },
    { id: 'voiceguard', label: 'Hey Sara & Offline', icon: Radio },
    { id: 'apps', label: 'Smart App Hub', icon: Compass },
    { id: 'otp', label: 'OTP Shield', icon: ShieldCheck },
    { id: 'phone', label: 'Phone Control', icon: Smartphone },
    { id: 'automation', label: 'Automation', icon: Workflow },
    { id: 'security', label: 'Security', icon: Shield },
  ];

  return (
    <ErrorBoundary
      onRecordCrash={(err, stack) => recordDiagnostic('error', 'React ErrorBoundary', err.message, stack)}
      onRecoverHome={() => setActiveScreen('home')}
    >
    <div
      className="min-h-dvh flex bg-[var(--sara-bg)] text-slate-900 dark:text-slate-100 transition-colors duration-200"
      style={{ filter: `brightness(${Math.max(40, brightness) / 100})` }}
    >
      {/* Web Screen-Torch Fallback Overlay */}
      {screenTorchFallback && (
        <div className="fixed inset-x-0 top-0 z-50 flex items-center justify-between bg-white px-4 py-3 text-slate-950 shadow-xl">
          <span className="text-sm font-semibold">
            Screen Torch Active (Rear hardware LED requires Android APK)
          </span>
          <button
            type="button"
            onClick={() => void handleToggleFlashlight(false)}
            className="flex h-9 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white"
          >
            <X className="h-3.5 w-3.5" />
            Turn Off
          </button>
        </div>
      )}

      {/* Desktop Left Sidebar Rail */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#03050c] p-5">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2">
            <SaraLogo size={36} />
            <div>
              <div className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                SARA AI
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Jarvis Assistant</div>
            </div>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeScreen === item.id;
              if (item.isCenterOrb) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate('live')}
                    className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl px-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-orange-500/15 text-orange-500 dark:text-orange-300 border border-orange-500/35'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5'
                    }`}
                  >
                    <span className="pointer-events-none flex h-8 w-8 items-center justify-center">
                      <FireEnergyOrb state={orbState} size={32} active={active} />
                    </span>
                    <span>Fire Energy Orb</span>
                  </button>
                );
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 space-y-1">
            <div className="px-3 pb-1 text-xs font-medium text-slate-500">Command Hubs</div>
            {secondaryItems.map((item) => {
              const Icon = item.icon;
              const active = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'apps') setAppHubTab('planner');
                    navigate(item.id);
                  }}
                  className={`flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/50 p-3.5 text-xs">
          <div className="text-slate-500 dark:text-slate-400">Active Brain</div>
          <div className="mt-1 font-semibold text-slate-900 dark:text-white">
            {brain.provider === 'gemini'
              ? 'Google Gemini AI'
              : brain.provider === 'groq'
                ? 'Groq AI'
                : 'xAI Grok'}
          </div>
          <div className="font-mono-tech text-[11px] text-cyan-600 dark:text-cyan-300 truncate">
            {brain.model}
          </div>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <main className="min-w-0 flex-1">
        {isOffline && (
          <div className="mx-auto max-w-4xl px-4 pt-3 lg:px-8">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs text-amber-200">
              <span className="flex items-center gap-2">
                <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                {settings.offlineModeForced
                  ? 'Offline Mode Enabled — Cloud search & vision are paused; local tools remain active.'
                  : 'Network Offline — Local tools, Quick Notes & Knowledge Base remain ready.'}
              </span>
            </div>
          </div>
        )}
        {activeScreen !== 'live' && (micSnapshot.captureActive || micSnapshot.state === 'error') && (
          <div className="mx-auto max-w-4xl px-4 pt-3 lg:px-8">
            <ContinuousMicHud
              snapshot={micSnapshot}
              compact
              onPause={() => void voiceEngine.pauseContinuousSession()}
              onResume={() => void voiceEngine.resumeContinuousSession()}
              onStop={() => {
                liveSessionActiveRef.current = false;
                void voiceEngine.stopContinuousSession();
                setIsListening(false);
                setOrbState('idle');
              }}
              onRetry={() => void ensureContinuousLiveSession()}
            />
          </div>
        )}

        {activeScreen === 'home' && (
          <HomeScreen
            settings={settings}
            orbState={orbState}
            statusLabel={statusLabel}
            brain={brain}
            brainStatus={brainStatus}
            flashlightOn={flashlightOn}
            notifications={notifications}
            isStreaming={isStreaming}
            isListening={isListening}
            interimTranscript={interimTranscript}
            webSearch={webSearch}
            deepResearch={deepResearch}
            memoryAccessEnabled={memoryAccessEnabled}
            attachments={pendingAttachments}
            onToggleWebSearch={() => setWebSearch((v) => !v)}
            onToggleDeepResearch={() => setDeepResearch((v) => !v)}
            onToggleMemoryAccess={() => setMemoryAccessEnabled((v) => !v)}
            onAddAttachment={(att) => setPendingAttachments((prev) => [...prev, att])}
            onRemoveAttachment={(id) =>
              setPendingAttachments((prev) => prev.filter((a) => a.id !== id))
            }
            onOpenCameraCapture={() => void handleOpenChatCamera()}
            onNavigate={navigate}
            onQuickPrompt={(text) => {
              navigate('chat');
              void sendMessage(text, { mode: 'chat', autoSpeak: settings.autoSpeakReplies });
            }}
            onStopStreaming={() => {
              chatAbortRef.current?.abort();
              setIsStreaming(false);
              setOrbState('idle');
            }}
            onStartVoiceInput={() => startOneShotVoice(true)}
            onToggleFlashlight={() => void handleToggleFlashlight()}
            onOpenCamera={() => navigate('phone')}
            onOpenWhatsApp={() => {
              setAppHubTab('whatsapp');
              navigate('apps');
            }}
            onOpenYouTube={() => {
              setAppHubTab('youtube');
              navigate('apps');
            }}
            onOpenInstagram={() => {
              setAppHubTab('instagram');
              navigate('apps');
            }}
            onOpenTimer={() => navigate('phone')}
            onMarkNotificationsRead={() =>
              setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
            }
            onClearNotifications={() => setNotifications([])}
            onNotify={showToast}
            emergencyHalted={emergencyHalted}
            isOffline={isOffline}
            heySaraActive={settings.heySaraEnabled}
          />
        )}

        {activeScreen === 'chat' && (
          <ChatScreen
            settings={settings}
            orbState={orbState}
            conversations={conversations}
            activeConversationId={activeConversationId}
            isStreaming={isStreaming}
            isListening={isListening}
            interimTranscript={interimTranscript}
            speakingMessageId={speakingMessageId}
            language={brain.language}
            plusMenuEnabled={settings.chatPlusMenuEnabled}
            attachmentsEnabled={settings.chatAttachmentsEnabled}
            actionToolbarEnabled={settings.chatActionToolbarEnabled}
            webSearch={webSearch}
            deepResearch={deepResearch}
            memoryAccessEnabled={memoryAccessEnabled}
            attachments={pendingAttachments}
            onToggleWebSearch={() => setWebSearch((v) => !v)}
            onToggleDeepResearch={() => setDeepResearch((v) => !v)}
            onToggleMemoryAccess={() => setMemoryAccessEnabled((v) => !v)}
            onAddAttachment={(att) => setPendingAttachments((prev) => [...prev, att])}
            onRemoveAttachment={(id) =>
              setPendingAttachments((prev) => prev.filter((a) => a.id !== id))
            }
            onOpenCameraCapture={() => void handleOpenChatCamera()}
            onSelectConversation={(id) => {
              setActiveConversationId(id);
              activeConversationIdRef.current = id;
              void chatHistoryDb.setActiveConversationId(id);
            }}
            onNewConversation={() => {
              const now = Date.now();
              const newConv: Conversation = {
                id: `conv-${now}-${Math.random().toString(36).slice(2, 6)}`,
                title: 'New Conversation',
                createdAt: now,
                updatedAt: now,
                messages: [],
              };
              setConversations((prev) => [newConv, ...prev]);
              setActiveConversationId(newConv.id);
              activeConversationIdRef.current = newConv.id;
              void chatHistoryDb.saveConversation(newConv);
              void chatHistoryDb.setActiveConversationId(newConv.id);
              showToast('Started a new chat.');
            }}
            onRenameConversation={(id, title) => {
              const clean = title.trim().slice(0, 80);
              if (!clean) return;
              setConversations((prev) =>
                prev.map((c) => (c.id === id ? { ...c, title: clean, updatedAt: Date.now() } : c)),
              );
              void chatHistoryDb.renameConversation(id, clean);
              showToast('Chat renamed.');
            }}
            onDeleteConversation={(id) => {
              setConversations((prev) => {
                const next = prev.filter((c) => c.id !== id);
                if (activeConversationIdRef.current === id) {
                  const fallbackId = next[0]?.id || '';
                  setActiveConversationId(fallbackId);
                  activeConversationIdRef.current = fallbackId;
                  void chatHistoryDb.setActiveConversationId(fallbackId);
                }
                return next;
              });
              void chatHistoryDb.deleteConversation(id);
              showToast('Chat deleted.');
            }}
            onDeleteAllConversations={() => {
              setConfirmModal({
                open: true,
                title: 'Delete All Chat History',
                description:
                  'Permanently delete every saved conversation and message from your device? This action cannot be undone.',
                confirmLabel: 'Delete All',
                danger: true,
                onConfirm: () => {
                  setConfirmModal((m) => ({ ...m, open: false }));
                  setConversations([]);
                  setActiveConversationId('');
                  activeConversationIdRef.current = '';
                  void chatHistoryDb.deleteAllConversations();
                  showToast('All chat history deleted.');
                },
              });
            }}
            onOpenChatHistory={() => navigate('history')}
            onOpenLiveOrb={() => navigate('live')}
            onSendMessage={(text) =>
              void sendMessage(text, { mode: 'chat', autoSpeak: settings.autoSpeakReplies })
            }
            onStopStreaming={() => {
              chatAbortRef.current?.abort();
              setIsStreaming(false);
              setOrbState('idle');
            }}
            onToggleVoiceInput={() => startOneShotVoice(false)}
            onSpeakMessage={(msg) => {
              if (speakingMessageId === msg.id) {
                voiceEngine.stopSpeaking();
                setSpeakingMessageId(null);
                setOrbState('idle');
              } else {
                void speakText(msg.content, msg.id);
              }
            }}
            onFeedback={(msgId, feedback) => {
              const target = conversationsRef.current.find(
                (c) => c.id === activeConversationIdRef.current,
              );
              if (target) {
                const updated: Conversation = {
                  ...target,
                  messages: target.messages.map((m) =>
                    m.id === msgId
                      ? { ...m, feedback: m.feedback === feedback ? null : feedback }
                      : m,
                  ),
                };
                setConversations((prev) =>
                  prev.map((c) => (c.id === updated.id ? updated : c)),
                );
                void chatHistoryDb.saveConversation(updated);
              }
              showToast(`Feedback saved (${feedback}).`);
            }}
            onTransformMessage={handleTransformMessage}
            onReportMessage={(msgId) => {
              const target = conversationsRef.current.find(
                (c) => c.id === activeConversationIdRef.current,
              );
              if (target) {
                const updated: Conversation = {
                  ...target,
                  messages: target.messages.map((m) =>
                    m.id === msgId ? { ...m, reported: true } : m,
                  ),
                };
                setConversations((prev) =>
                  prev.map((c) => (c.id === updated.id ? updated : c)),
                );
                void chatHistoryDb.saveConversation(updated);
              }
              logSecurityAction(`User flagged response ${msgId} for quality review`, 'confirmed', 'brain');
              showToast('Response report recorded.');
            }}
            onChangeLanguage={(lang: LanguagePreference) => {
              setBrain((prev) => ({ ...prev, language: lang }));
              setSettings((prev) => ({ ...prev, language: lang }));
            }}
            onExecuteSuggestedAction={handleExecuteSuggestedAction}
            onNavigateTool={navigate}
            onNotify={showToast}
          />
        )}

        {activeScreen === 'history' && (
          <ChatHistoryScreen
            conversations={conversations}
            activeConversationId={activeConversationId}
            onOpenConversation={(id) => {
              setActiveConversationId(id);
              activeConversationIdRef.current = id;
              void chatHistoryDb.setActiveConversationId(id);
              navigate('chat');
            }}
            onNewChat={() => {
              const now = Date.now();
              const newConv: Conversation = {
                id: `conv-${now}-${Math.random().toString(36).slice(2, 6)}`,
                title: 'New Conversation',
                createdAt: now,
                updatedAt: now,
                messages: [],
              };
              setConversations((prev) => [newConv, ...prev]);
              setActiveConversationId(newConv.id);
              activeConversationIdRef.current = newConv.id;
              void chatHistoryDb.saveConversation(newConv);
              void chatHistoryDb.setActiveConversationId(newConv.id);
              navigate('chat');
            }}
            onRenameConversation={(id, title) => {
              const clean = title.trim().slice(0, 80);
              if (!clean) return;
              setConversations((prev) =>
                prev.map((c) => (c.id === id ? { ...c, title: clean, updatedAt: Date.now() } : c)),
              );
              void chatHistoryDb.renameConversation(id, clean);
              showToast('Chat renamed.');
            }}
            onDeleteConversation={(id) => {
              setConversations((prev) => {
                const next = prev.filter((c) => c.id !== id);
                if (activeConversationIdRef.current === id) {
                  const fallbackId = next[0]?.id || '';
                  setActiveConversationId(fallbackId);
                  activeConversationIdRef.current = fallbackId;
                  void chatHistoryDb.setActiveConversationId(fallbackId);
                }
                return next;
              });
              void chatHistoryDb.deleteConversation(id);
              showToast('Chat deleted.');
            }}
            onDeleteAllHistory={() => {
              setConfirmModal({
                open: true,
                title: 'Delete All Chat History',
                description:
                  'Permanently delete every saved conversation and message from your device? This action cannot be undone.',
                confirmLabel: 'Delete All',
                danger: true,
                onConfirm: () => {
                  setConfirmModal((m) => ({ ...m, open: false }));
                  setConversations([]);
                  setActiveConversationId('');
                  activeConversationIdRef.current = '';
                  void chatHistoryDb.deleteAllConversations();
                  showToast('All chat history deleted.');
                },
              });
            }}
            onBackToChat={() => navigate('chat')}
            onNotify={showToast}
          />
        )}

        {activeScreen === 'live' && (
          <LiveTalkScreen
            settings={settings}
            orbState={orbState}
            language={brain.language}
            isMuted={isMuted}
            voiceCaptureMode={voiceCaptureMode}
            micSnapshot={micSnapshot}
            liveError={liveVoiceError}
            liveTranscript={interimTranscript}
            saraReplyText={liveReplyText}
            onStartListening={() => {
              liveSessionActiveRef.current = true;
              void ensureContinuousLiveSession();
            }}
            onPauseListening={() => {
              void voiceEngine.pauseContinuousSession();
            }}
            onResumeListening={() => {
              void voiceEngine.resumeContinuousSession();
            }}
            onFinishSpeaking={() => voiceEngine.finishCurrentUtterance()}
            onStopListening={() => {
              liveSessionActiveRef.current = false;
              void voiceEngine.stopContinuousSession();
              setIsListening(false);
              setOrbState('idle');
            }}
            onToggleMute={() => {
              voiceEngine.unlockAudio();
              const next = !isMuted;
              setIsMuted(next);
              if (next) voiceEngine.stopSpeaking();
            }}
            onChangeLanguage={(lang) => {
              setBrain((prev) => ({ ...prev, language: lang }));
              setSettings((prev) => ({ ...prev, language: lang }));
              brainLanguageRef.current = lang;
              if (micSnapshot.captureActive) {
                void ensureContinuousLiveSession();
              }
            }}
            onInterruptSara={handleInterruptSara}
            onEndConversation={() => {
              liveSessionActiveRef.current = false;
              pendingNavigationAfterReplyRef.current = null;
              void voiceEngine.stopContinuousSession();
              voiceEngine.stopSpeaking();
              setIsListening(false);
              setOrbState('idle');
              setActiveScreen(previousScreen === 'live' ? 'home' : previousScreen);
            }}
            onManualPrompt={(text) => {
              voiceEngine.unlockAudio();
              setLiveVoiceError(null);
              setInterimTranscript(text);
              void (async () => {
                const cmdResult = await executeLiveVoiceCommand(text);
                if (cmdResult.closeLiveNow) {
                  const byeText =
                    brain.language === 'en'
                      ? 'Okay, closing Live Talk now.'
                      : 'ठीक है, मैं लाइव टॉक बंद कर रही हूँ।';
                  setLiveReplyText(byeText);
                  await speakText(byeText);
                  await voiceEngine.stopContinuousSession();
                  setOrbState('idle');
                  setActiveScreen(previousScreen === 'live' ? 'home' : previousScreen);
                  return;
                }
                await sendMessageRef.current(text, {
                  mode: 'live',
                  autoSpeak: !isMutedRef.current,
                  systemActionNote: cmdResult.actionNote,
                  onLiveDone: () => {
                    const targetScreen = pendingNavigationAfterReplyRef.current;
                    if (targetScreen) {
                      pendingNavigationAfterReplyRef.current = null;
                      setActiveScreen(targetScreen);
                    }
                  },
                });
              })();
            }}
          />
        )}

        {activeScreen === 'apps' && (
          <AppHubScreen
            initialTab={appHubTab}
            settings={settings}
            contacts={contacts}
            waNotifications={waNotifications}
            volume={volume}
            emergencyHalted={emergencyHalted}
            onChangeVolume={setVolume}
            onAddWaNotification={(entry) =>
              setWaNotifications((prev) => [entry, ...prev])
            }
            onUpdateWaNotification={(id, updates) =>
              setWaNotifications((prev) =>
                prev.map((w) => (w.id === id ? { ...w, ...updates } : w)),
              )
            }
            onExecuteBuiltInAction={handleExecutePlannedStep}
            onRequestConfirmation={(opts) =>
              setConfirmModal({
                open: true,
                title: opts.title,
                description: opts.description,
                confirmLabel: opts.confirmLabel,
                onConfirm: () => {
                  setConfirmModal((m) => ({ ...m, open: false }));
                  opts.onConfirm();
                },
              })
            }
            onLogSecurityAction={(action, status) => logSecurityAction(action, status, 'apps')}
            onNotify={showToast}
          />
        )}

        {activeScreen === 'otp' && (
          <OtpShieldScreen
            config={otpConfig}
            recentLogs={securityLogs}
            onUpdateConfig={(updates) =>
              setOtpConfig((prev) => ({ ...prev, ...updates }))
            }
            onLogSecurityAction={(action, status) =>
              logSecurityAction(action, status, 'otp')
            }
            onNotify={showToast}
          />
        )}

        {activeScreen === 'brain' && (
          <BrainScreen
            brain={brain}
            brainStatus={brainStatus}
            onUpdateBrain={(updates) => setBrain((prev) => ({ ...prev, ...updates }))}
            onRefreshStatus={refreshBrainStatus}
            onTestVoice={() =>
              void speakText(
                'Hello. I am Sara, your neural assistant. My voice engine is active and calibrated.',
              )
            }
            onOpenApiSettings={() => {
              navigate('settings');
              setTimeout(() => {
                document
                  .getElementById('settings-api-providers')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 80);
            }}
          />
        )}

        {activeScreen === 'phone' && (
          <PhoneControlScreen
            flashlightOn={flashlightOn}
            brightness={brightness}
            volume={volume}
            contacts={contacts}
            timers={timers}
            emergencyHalted={emergencyHalted}
            onToggleFlashlight={() => void handleToggleFlashlight()}
            onChangeBrightness={setBrightness}
            onChangeVolume={setVolume}
            onCreateTimer={handleCreateTimer}
            onToggleTimer={(id) =>
              setTimers((prev) =>
                prev.map((t) => (t.id === id ? { ...t, running: !t.running } : t)),
              )
            }
            onResetTimer={(id) =>
              setTimers((prev) =>
                prev.map((t) =>
                  t.id === id ? { ...t, remainingSec: t.durationSec, running: false } : t,
                ),
              )
            }
            onDeleteTimer={(id) =>
              setTimers((prev) => prev.filter((t) => t.id !== id))
            }
            onRequestConfirmation={(opts) =>
              setConfirmModal({
                open: true,
                title: opts.title,
                description: opts.description,
                confirmLabel: opts.confirmLabel,
                onConfirm: () => {
                  setConfirmModal((m) => ({ ...m, open: false }));
                  opts.onConfirm();
                },
              })
            }
            onLogSecurityAction={(action, status) => logSecurityAction(action, status, 'phone')}
          />
        )}

        {activeScreen === 'automation' && (
          <AutomationScreen
            routines={routines}
            history={execHistory}
            runningRoutineId={runningRoutineId}
            emergencyHalted={emergencyHalted}
            onCreateRoutine={(r) =>
              setRoutines((prev) => [{ ...r, id: `rtn-${Date.now()}` }, ...prev])
            }
            onUpdateRoutine={(id, updates) =>
              setRoutines((prev) =>
                prev.map((r) => (r.id === id ? { ...r, ...updates } : r)),
              )
            }
            onDeleteRoutine={(id) =>
              setRoutines((prev) => prev.filter((r) => r.id !== id))
            }
            onRunRoutine={(r) => void handleRunRoutine(r)}
            onStopAllAutomations={handleStopAllAutomations}
            onClearHistory={() => setExecHistory([])}
          />
        )}

        {activeScreen === 'security' && (
          <SecurityScreen
            brainStatus={brainStatus}
            automationEnabledCount={routines.filter((r) => r.enabled).length}
            totalAutomationCount={routines.length}
            emergencyHalted={emergencyHalted}
            securityLogs={securityLogs}
            onEmergencyStop={handleEmergencyStop}
            onResumeSystems={() => {
              setEmergencyHalted(false);
              void handleClearEmergencyHaltTouch();
              logSecurityAction('SARA systems re-armed by user', 'allowed', 'security');
              showToast('SARA systems re-armed.');
            }}
            onLogAction={(action, status) => logSecurityAction(action, status, 'permission')}
            touchState={touchState}
            onOpenTouchSettings={handleOpenTouchAccessibilitySettings}
          />
        )}

        {activeScreen === 'screenai' && (
          <ScreenAiScreen
            settings={settings}
            language={brain.language}
            isOffline={isOffline}
            onUpdateSettings={(updates) => setSettings((prev) => ({ ...prev, ...updates }))}
            onSpeakText={(txt) => void speakText(txt)}
            onLogSecurityAction={(action, status) => logSecurityAction(action, status, 'security')}
            onNotify={showToast}
            onOpenInSmartTouch={({ ocrText, elements }) => {
              setPendingTouchDraft({
                appName: 'Screen Understanding AI',
                ocrText,
                elements: elements.map((label, idx) => ({
                  id: `screen-el-${idx}`,
                  role: 'button',
                  label,
                  clickable: true,
                })),
              });
              navigate('touch');
            }}
          />
        )}

        {activeScreen === 'touch' && (
          <SmartTouchScreen
            settings={settings}
            aiProvider={brain.provider}
            isOffline={isOffline}
            touchState={touchState}
            touchLogs={touchLogs}
            pendingDraft={pendingTouchDraft}
            onConsumePendingDraft={() => setPendingTouchDraft(null)}
            onUpdateSettings={(updates) => setSettings((prev) => ({ ...prev, ...updates }))}
            onRefreshStatus={refreshTouchState}
            onOpenAccessibilitySettings={handleOpenTouchAccessibilitySettings}
            onStartControl={handleStartTouchControl}
            onPauseControl={handlePauseTouchControl}
            onResumeControl={handleResumeTouchControl}
            onStopControl={handleStopTouchControl}
            onEmergencyStop={async () => {
              handleEmergencyStop();
            }}
            onClearEmergencyHalt={async () => {
              setEmergencyHalted(false);
              await handleClearEmergencyHaltTouch();
              logSecurityAction('Smart Touch & SARA systems re-armed by user', 'allowed', 'security');
              showToast('Emergency halt cleared.');
            }}
            onExecuteTouchAction={handleExecuteTouchAction}
            onLogActivity={logTouchActivity}
            onClearLogs={async () => {
              await saraModulesDb.clearTouchLogs();
              setTouchLogs([]);
              showToast('Smart Touch activity logs cleared.');
            }}
            onSpeakText={(txt) => void speakText(txt)}
            onNavigate={navigate}
            onNotify={showToast}
          />
        )}

        {activeScreen === 'files' && (
          <FilesAssistantScreen
            files={fileHistory}
            language={brain.language}
            isOffline={isOffline}
            onAddFile={(entry) =>
              setFileHistory((prev) =>
                [entry, ...prev].slice(0, Math.max(5, settings.filesHistoryLimit)),
              )
            }
            onUpdateFile={(id, updates) =>
              setFileHistory((prev) =>
                prev.map((f) => (f.id === id ? { ...f, ...updates } : f)),
              )
            }
            onDeleteFile={(id) =>
              setFileHistory((prev) => prev.filter((f) => f.id !== id))
            }
            onNotify={showToast}
          />
        )}

        {(activeScreen === 'planner' || activeScreen === 'briefing') && (
          <PlannerBriefingScreen
            initialTab={activeScreen === 'briefing' ? 'briefing' : 'planner'}
            settings={settings}
            language={brain.language}
            isOffline={isOffline}
            tasks={plannerTasks}
            reminders={reminders}
            notifications={notifications}
            onAddTasks={(items) => setPlannerTasks((prev) => [...items, ...prev])}
            onUpdateTask={(id, updates) =>
              setPlannerTasks((prev) =>
                prev.map((t) => (t.id === id ? { ...t, ...updates } : t)),
              )
            }
            onDeleteTask={(id) =>
              setPlannerTasks((prev) => prev.filter((t) => t.id !== id))
            }
            onAddReminder={(item) => setReminders((prev) => [item, ...prev])}
            onToggleReminder={(id) =>
              setReminders((prev) =>
                prev.map((r) => (r.id === id ? { ...r, completed: !r.completed } : r)),
              )
            }
            onDeleteReminder={(id) =>
              setReminders((prev) => prev.filter((r) => r.id !== id))
            }
            onUpdateSettings={(updates) => setSettings((prev) => ({ ...prev, ...updates }))}
            onSpeakText={(txt) => void speakText(txt)}
            onNotify={showToast}
          />
        )}

        {activeScreen === 'voiceguard' && (
          <VoiceGuardScreen
            settings={settings}
            wakeStatus={wakeStatus}
            voiceProfile={voiceProfile}
            isOffline={isOffline}
            offlineQueue={offlineQueue}
            onUpdateSettings={(updates) => setSettings((prev) => ({ ...prev, ...updates }))}
            onTestWakeWord={() => wakeWordEngine.simulateWakePhrase()}
            onSaveVoiceProfile={async (profile) => {
              await saveEncryptedVoiceProfile(profile);
              setVoiceProfile(profile);
            }}
            onDeleteVoiceProfile={() => {
              deleteEncryptedVoiceProfile();
              setVoiceProfile(EMPTY_VOICE_PROFILE);
              showToast('Encrypted voice profile deleted.');
            }}
            onRunOfflineCommand={(cmd) => {
              const res = processOfflineCommand(cmd, {
                userName: settings.userName,
                language: brain.language,
                memories,
                files: fileHistory,
                tasks: plannerTasks,
                reminders,
              });
              if (res.suggestedAction) {
                handleExecuteSuggestedAction(res.suggestedAction);
              }
              if (res.queueForCloud) {
                setOfflineQueue((prev) => [
                  {
                    id: `off-${Date.now()}`,
                    prompt: cmd,
                    createdAt: Date.now(),
                    status: 'queued',
                  },
                  ...prev.slice(0, 29),
                ]);
              }
              return { replyText: res.replyText };
            }}
            onSyncOfflineQueue={handleSyncOfflineQueue}
            onClearOfflineQueue={() => setOfflineQueue([])}
            onNotify={showToast}
          />
        )}

        {activeScreen === 'settings' && (
          <SettingsScreen
            settings={settings}
            brain={brain}
            brainStatus={brainStatus}
            providerStatuses={providerStatuses}
            onProviderStatusesChange={setProviderStatuses}
            onRefreshBrainStatus={refreshBrainStatus}
            memories={memories}
            isSummarizing={isSummarizing}
            isOffline={isOffline}
            wakeStatus={wakeStatus}
            voiceProfileEnrolled={voiceProfile.enrolled}
            onUpdateSettings={(updates) => {
              if (typeof updates.userName === 'string' && updates.userName.trim()) {
                const clean = updates.userName.trim().slice(0, 40);
                userNameRef.current = clean;
                syncPreferredNameMemory(clean);
                setSettings((prev) => ({ ...prev, ...updates, userName: clean }));
                return;
              }
              setSettings((prev) => ({ ...prev, ...updates }));
            }}
            onUpdateBrain={(updates) => setBrain((prev) => ({ ...prev, ...updates }))}
            onAddMemory={(item) =>
              setMemories((prev) => [
                {
                  ...item,
                  id: `mem-${Date.now()}`,
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                },
                ...prev,
              ])
            }
            onUpdateMemory={(id, updates) =>
              setMemories((prev) =>
                prev.map((m) =>
                  m.id === id ? { ...m, ...updates, updatedAt: Date.now() } : m,
                ),
              )
            }
            onDeleteMemory={(id) =>
              setMemories((prev) => prev.filter((m) => m.id !== id))
            }
            onClearAllMemories={() =>
              setConfirmModal({
                open: true,
                title: 'Clear All Memories',
                description:
                  'Remove all stored preferences, personal details, summaries, and learned commands? This cannot be undone.',
                confirmLabel: 'Clear Memories',
                danger: true,
                onConfirm: () => {
                  setConfirmModal((m) => ({ ...m, open: false }));
                  setMemories([]);
                  showToast('Memories cleared.');
                },
              })
            }
            onSummarizeLatestChat={handleSummarizeLatestChat}
            onPreviewVoice={() =>
              void speakText(
                `Hello ${settings.userName}. Voice speed and pitch calibration complete.`,
              )
            }
            onTestWakeWord={() => wakeWordEngine.simulateWakePhrase()}
            onNavigate={navigate}
            onClearAllData={() =>
              setConfirmModal({
                open: true,
                title: 'Reset All Local Data',
                description:
                  'This clears conversations, custom memories, routines, voice profiles, planner tasks, and security logs back to defaults.',
                confirmLabel: 'Reset Everything',
                danger: true,
                onConfirm: () => {
                  setConfirmModal((m) => ({ ...m, open: false }));
                  localStorage.clear();
                  void chatHistoryDb.deleteAllConversations();
                  deleteEncryptedVoiceProfile();
                  userNameRef.current = DEFAULT_SETTINGS.userName;
                  setVoiceProfile(EMPTY_VOICE_PROFILE);
                  setSettings(DEFAULT_SETTINGS);
                  setBrain(DEFAULT_BRAIN);
                  setOtpConfig(DEFAULT_OTP_CONFIG);
                  setMemories(DEFAULT_MEMORIES);
                  setConversations(DEFAULT_CONVERSATIONS);
                  setActiveConversationId(DEFAULT_CONVERSATIONS[0]?.id || '');
                  DEFAULT_CONVERSATIONS.forEach((c) => void chatHistoryDb.saveConversation(c));
                  setRoutines(DEFAULT_ROUTINES);
                  setExecHistory(DEFAULT_EXEC_HISTORY);
                  setSecurityLogs(DEFAULT_SECURITY_LOGS);
                  setTimers(DEFAULT_TIMERS);
                  setNotifications(DEFAULT_NOTIFICATIONS);
                  setWaNotifications(DEFAULT_WA_NOTIFICATIONS);
                  setPlannerTasks(DEFAULT_PLANNER_TASKS);
                  setReminders(DEFAULT_REMINDERS);
                  setFileHistory(DEFAULT_FILE_HISTORY);
                  setOfflineQueue(DEFAULT_OFFLINE_QUEUE);
                  setManagedNotifications(DEFAULT_MANAGED_NOTIFICATIONS);
                  setNotifPrivacy(DEFAULT_NOTIF_PRIVACY);
                  void saraModulesDb.clearTouchLogs();
                  setTouchLogs([]);
                  showToast('Local data reset.');
                },
              })
            }
            onExportFullBackup={handleExportFullBackup}
            onImportFullBackup={handleImportFullBackup}
            diagnostics={diagnostics}
            onClearDiagnostics={async () => {
              await saraModulesDb.clearDiagnostics();
              setDiagnostics([]);
              showToast('Diagnostics cleared.');
            }}
            onReplayOnboarding={() => setOnboardingOpen(true)}
            onNotify={showToast}
            touchState={touchState}
            touchLogCount={touchLogs.length}
            onOpenTouchAccessibilitySettings={handleOpenTouchAccessibilitySettings}
            onStartTouchControl={handleStartTouchControl}
            onPauseTouchControl={handlePauseTouchControl}
            onResumeTouchControl={handleResumeTouchControl}
            onStopTouchControl={handleStopTouchControl}
            onEmergencyStopTouch={async () => {
              handleEmergencyStop();
            }}
          />
        )}

        {activeScreen === 'modules' && (
          <ModulesHubScreen
            customShortcuts={settings.customShortcuts}
            onNavigate={navigate}
            onBack={() => navigate('home')}
          />
        )}

        {activeScreen === 'research' && (
          <ResearchScreen
            defaultLanguage={brain.language}
            isOffline={isOffline}
            onBack={() => navigate('modules')}
            onSaveToKnowledgeBase={async (entry) => {
              await saraModulesDb.saveKnowledge(entry);
              setKnowledgeEntries((prev) => [entry, ...prev]);
            }}
            onToast={showToast}
          />
        )}

        {activeScreen === 'vision' && (
          <CameraVisionScreen
            language={brain.language}
            isOffline={isOffline}
            onBack={() => navigate('modules')}
            onToast={showToast}
          />
        )}

        {activeScreen === 'translator' && (
          <TranslatorScreen
            defaultProvider={brain.provider}
            ttsProvider={brain.ttsProvider}
            voiceId={brain.voiceId}
            voiceSpeed={settings.voiceSpeed}
            voicePitch={settings.voicePitch}
            voiceVolume={settings.voiceVolume}
            providerStatuses={providerStatuses}
            isOffline={isOffline}
            onBack={() => navigate('modules')}
            onToast={showToast}
          />
        )}

        {activeScreen === 'knowledge' && (
          <KnowledgeBaseScreen
            entries={knowledgeEntries}
            defaultProvider={brain.provider}
            isOffline={isOffline}
            onSaveEntry={async (entry) => {
              await saraModulesDb.saveKnowledge(entry);
              setKnowledgeEntries((prev) => {
                const exists = prev.some((e) => e.id === entry.id);
                return exists
                  ? prev.map((e) => (e.id === entry.id ? entry : e))
                  : [entry, ...prev];
              });
            }}
            onDeleteEntry={async (id) => {
              await saraModulesDb.deleteKnowledge(id);
              setKnowledgeEntries((prev) => prev.filter((e) => e.id !== id));
              showToast('Knowledge entry deleted.');
            }}
            onImportEntries={async (items) => {
              for (const it of items) {
                await saraModulesDb.saveKnowledge(it);
              }
              setKnowledgeEntries(await saraModulesDb.listKnowledge());
            }}
            onBack={() => navigate('modules')}
            onToast={showToast}
          />
        )}

        {activeScreen === 'agents' && (
          <AgentsScreen
            defaultProvider={brain.provider}
            language={brain.language}
            knowledgeEntries={knowledgeEntries}
            fileHistory={fileHistory}
            onRunApprovedPhoneCommand={async (goal) => {
              const suggested = detectDeviceIntent(goal);
              if (!suggested) return;
              if (suggested.type === 'touch_control_action') {
                await handleExecuteTouchAction({
                  actionType: String(suggested.payload?.actionType || 'tap') as TouchActionType,
                  targetLabel: suggested.payload?.targetLabel
                    ? String(suggested.payload.targetLabel)
                    : undefined,
                  textInput: suggested.payload?.textInput
                    ? String(suggested.payload.textInput)
                    : undefined,
                  confirmedByUser: true,
                  requestedBy: 'agent',
                });
                return;
              }
              handleExecuteSuggestedAction(suggested);
            }}
            onBack={() => navigate('modules')}
            onToast={showToast}
          />
        )}

        {activeScreen === 'skills' && (
          <SkillsManagerScreen
            onNavigate={navigate}
            onBack={() => navigate('modules')}
            onToast={showToast}
          />
        )}

        {activeScreen === 'notifications_center' && (
          <NotificationsCenterScreen
            items={managedNotifications}
            privacy={notifPrivacy}
            onUpdatePrivacy={setNotifPrivacy}
            onUpdateItems={setManagedNotifications}
            onBack={() => navigate('modules')}
            onToast={showToast}
          />
        )}

        {activeScreen === 'notes' && (
          <QuickNotesScreen
            onAddReminderFromNote={(title, dueAtText) =>
              setReminders((prev) => [
                {
                  id: `rem-note-${Date.now()}`,
                  title,
                  dueAtText,
                  completed: false,
                  createdAt: Date.now(),
                },
                ...prev,
              ])
            }
            onBack={() => navigate('modules')}
            onToast={showToast}
          />
        )}

        {activeScreen === 'qr' && (
          <QrAssistantScreen
            isOffline={isOffline}
            onBack={() => navigate('modules')}
            onToast={showToast}
          />
        )}

        {activeScreen === 'analytics' && (
          <AnalyticsScreen onBack={() => navigate('modules')} onToast={showToast} />
        )}

        {activeScreen === 'personalize' && (
          <PersonalizationScreen
            settings={settings}
            brain={brain}
            onUpdateSettings={setSettings}
            onUpdateBrain={setBrain}
            onBack={() => navigate('settings')}
            onToast={showToast}
          />
        )}

        {activeScreen === 'help' && (
          <HelpCenterScreen
            onNavigate={navigate}
            onReplayOnboarding={() => setOnboardingOpen(true)}
            onBack={() => navigate('modules')}
          />
        )}
      </main>

      {/* Mobile 5-Item Bottom Navigation: Home, Chat, Central Fire Energy Orb, AI Brain, Settings */}
      {activeScreen !== 'live' && (
        <nav
          aria-label="Primary Bottom Navigation"
          className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-5 items-center border-t border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#03050c]/95 backdrop-blur-xl pb-safe lg:hidden"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeScreen === item.id;
            if (item.isCenterOrb) {
              return (
                <div
                  key={item.id}
                  className="relative flex h-full items-center justify-center"
                >
                  <div className="-mt-7 rounded-full bg-white/95 dark:bg-[#020307] p-1 border border-orange-500/45 shadow-[0_-6px_28px_rgba(249,115,22,0.5),0_0_22px_rgba(0,229,255,0.3)]">
                    <FireEnergyOrb
                      state={orbState}
                      size={64}
                      active={active}
                      onClick={() => navigate('live')}
                      ariaLabel="Open full-screen AI interaction interface"
                    />
                  </div>
                </div>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'text-cyan-600 dark:text-cyan-300'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[11px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Chat Camera Snapshot Modal */}
      {chatCameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="sara-glass w-full max-w-md rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Attach Camera Photo
              </h3>
              <button
                type="button"
                onClick={() => {
                  chatCamStreamRef.current?.getTracks().forEach((t) => t.stop());
                  chatCamStreamRef.current = null;
                  setChatCameraOpen(false);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <video
              ref={chatVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full rounded-2xl bg-black max-h-72 object-cover"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={snapChatPhoto}
                className="min-h-[42px] rounded-xl bg-cyan-500 px-5 text-xs font-semibold text-slate-950"
              >
                Capture & Attach
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sensitive Action Confirmation Modal */}
      <ConfirmActionModal
        open={confirmModal.open}
        title={confirmModal.title}
        description={confirmModal.description}
        confirmLabel={confirmModal.confirmLabel}
        danger={confirmModal.danger}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal((m) => ({ ...m, open: false }))}
      />

      {/* First-Time Onboarding & Discovery Modal */}
      <OnboardingModal
        open={onboardingOpen}
        userName={settings.userName}
        onComplete={() => {
          setOnboardingOpen(false);
          setSettings((prev) => ({ ...prev, onboardingCompleted: true }));
        }}
        onSkip={() => {
          setOnboardingOpen(false);
          setSettings((prev) => ({ ...prev, onboardingCompleted: true }));
        }}
        onLaunchTutorial={(screen) => navigate(screen)}
      />

      {/* Non-intrusive Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-cyan-500/35 bg-slate-950/95 px-4 py-2.5 text-xs font-medium text-cyan-100 shadow-2xl backdrop-blur-md lg:bottom-6 whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
    </ErrorBoundary>
  );
}
