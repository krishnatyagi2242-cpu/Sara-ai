import {
  AppNotification,
  AutomationRoutine,
  BrainConfig,
  ContactItem,
  Conversation,
  ExecutionHistoryEntry,
  FileHistoryEntry,
  ManagedNotificationItem,
  NotificationPrivacyConfig,
  OfflineQueuedTask,
  OtpShieldConfig,
  PlannerTaskItem,
  ReminderItem,
  SaraSettings,
  ScreenId,
  SecurityActionLog,
  TimerItem,
  WhatsAppNotificationEntry,
} from '../types/sara';

const KEYS = {
  conversations: 'sara_conversations_v1',
  memories: 'sara_memories_v1',
  brain: 'sara_brain_v1',
  routines: 'sara_routines_v1',
  execHistory: 'sara_exec_history_v1',
  securityLogs: 'sara_security_logs_v1',
  settings: 'sara_settings_v2',
  contacts: 'sara_contacts_v1',
  timers: 'sara_timers_v1',
  notifications: 'sara_notifications_v1',
  otpConfig: 'sara_otp_config_v1',
  waNotifications: 'sara_wa_notifications_v1',
  plannerTasks: 'sara_planner_tasks_v1',
  reminders: 'sara_reminders_v1',
  fileHistory: 'sara_file_history_v1',
  offlineQueue: 'sara_offline_queue_v1',
  voiceMatchProfile: 'sara_voice_match_enc_v1',
  notifPrivacy: 'sara_notif_privacy_v1',
  managedNotifications: 'sara_managed_notifs_v1',
};

export function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...(typeof fallback === 'object' && !Array.isArray(fallback) ? fallback : {}), ...JSON.parse(raw) } as T;
  } catch {
    return fallback;
  }
}

export function loadArrayFromStorage<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export const STORAGE_KEYS = KEYS;

export const DEFAULT_SETTINGS: SaraSettings = {
  userName: 'Commander',
  theme: 'obsidian-cyan',
  themeMode: 'dark',
  accentColor: 'cyan-core',
  rgbEffects: true,
  glassmorphism: true,
  animationsEnabled: true,
  orbColor: 'blue-energy',
  orbSize: 'standard',
  orbGlowIntensity: 1.0,
  orbAnimationSpeed: 1.0,
  orbListeningAnim: true,
  orbThinkingAnim: true,
  orbSpeakingAnim: true,
  language: 'bilingual',
  voiceSpeed: 1.02,
  voicePitch: 1.05,
  voiceVolume: 0.95,
  autoSpeakReplies: false,
  liveContinuousListening: true,
  liveAutoResume: true,
  liveInterruptSpeaking: true,
  liveVoiceActivityDetection: true,
  chatPlusMenuEnabled: true,
  chatAttachmentsEnabled: true,
  chatActionToolbarEnabled: true,
  phoneAppsEnabled: true,
  phoneCallsEnabled: true,
  phoneContactsEnabled: true,
  phoneSmsEnabled: true,
  phoneWhatsappEnabled: true,
  phoneCameraEnabled: true,
  phoneFlashlightEnabled: true,
  hapticsEnabled: true,
  notificationsEnabled: true,
  youtubeSearchEnabled: true,
  youtubePlaybackControls: true,
  youtubeNextPrevEnabled: true,
  youtubeOfficialSkipAd: true,
  instagramReelsEnabled: true,
  instagramScrollEnabled: true,
  instagramSearchEnabled: true,
  instagramAccessibilityApproved: false,
  autoLearnPreferences: true,
  autoSummarizeChats: false,
  requirePersonalApproval: true,
  requireSensitiveConfirmation: true,
  heySaraEnabled: false,
  heySaraSensitivity: 0.72,
  heySaraTimeoutSec: 12,
  heySaraBackgroundEnabled: false,
  heySaraBatterySaver: true,
  voiceMatchEnabled: false,
  offlineModeForced: false,
  offlineAutoSwitch: true,
  localOfflinePackReady: true,
  screenAiConsentGranted: false,
  screenAiAutoOcr: true,
  filesHistoryLimit: 20,
  briefingEnabled: true,
  briefingTime: '08:00',
  briefingWeather: true,
  briefingTasks: true,
  briefingReminders: true,
  briefingNotificationsAloud: false,
  privacyMaskSensitiveLogs: true,
  privacyClearTempOnExit: false,
  formalityMode: 'balanced',
  answerLength: 'balanced',
  hinglishPreferred: false,
  greetingStyle: 'warm',
  customShortcuts: ['research', 'vision', 'translator', 'notes', 'qr', 'knowledge'] as ScreenId[],
  onboardingCompleted: false,
  highContrastMode: false,
  screenReaderHints: true,
  diagnosticsOptIn: true,
  crashReportingOptIn: true,
  smartTouchEnabled: false,
  smartTouchRequireConfirmForSkipAd: true,
};

export const DEFAULT_NOTIF_PRIVACY: NotificationPrivacyConfig = {
  accessGranted: false,
  allowCloudSummary: false,
  maskOtpStrict: true,
  groupByApp: true,
  mutedPackages: [],
};

export const DEFAULT_MANAGED_NOTIFICATIONS: ManagedNotificationItem[] = [];

export const DEFAULT_BRAIN: BrainConfig = {
  provider: 'gemini',
  model: 'gemini-4-hydrogen',
  ttsProvider: 'elevenlabs',
  voiceId: 'rachel',
  language: 'bilingual',
  responseStyle: 'concise',
  providerFallback: true,
};

export const DEFAULT_OTP_CONFIG: OtpShieldConfig = {
  enabled: true,
  smsPermissionGranted: false,
  notificationAccessGranted: false,
  privacyProtectionStrict: true,
  retentionSeconds: 60,
  alertOnSuspicious: true,
  lockScreenHidden: true,
  requirePinToReveal: true,
};

export const DEFAULT_WA_NOTIFICATIONS: WhatsAppNotificationEntry[] = [
  {
    id: 'wa-1',
    sender: 'Aarav Sharma',
    phone: '+91 98765 43210',
    message: 'Bhai, aaj 5 baje client demo call hai. Kya presentation deck ready hai?',
    timestamp: Date.now() - 480000,
  },
  {
    id: 'wa-2',
    sender: 'Priya Verma',
    phone: '+91 98111 22334',
    message: 'Hey! Could you pick up coffee on your way back home?',
    timestamp: Date.now() - 1200000,
  },
];

export const DEFAULT_MEMORIES = [
  {
    id: 'mem-1',
    category: 'preferences' as const,
    title: 'Preferred Greeting & Tone',
    content: 'Address me clearly with concise, intelligent JARVIS-style responses in English or Hindi.',
    approved: true,
    createdAt: Date.now() - 86400000 * 3,
    updatedAt: Date.now() - 86400000 * 3,
  },
  {
    id: 'mem-2',
    category: 'instructions' as const,
    title: 'Sensitive Action Confirmation',
    content: 'Always request explicit confirmation before initiating phone calls, SMS messages, or WhatsApp sends.',
    approved: true,
    createdAt: Date.now() - 86400000 * 2,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'mem-3',
    category: 'commands' as const,
    title: 'Quick Focus Timer Phrase',
    content: 'When asked to start a focus session, launch a 25-minute countdown timer and silence distractions.',
    approved: true,
    createdAt: Date.now() - 86400000,
    updatedAt: Date.now() - 86400000,
  },
];

export const DEFAULT_ROUTINES: AutomationRoutine[] = [
  {
    id: 'rtn-youtube',
    name: 'Open YouTube Briefing',
    triggerPhrase: 'Open YouTube',
    description: 'Launch YouTube directly for tech briefings or media playback.',
    enabled: true,
    approved: true,
    steps: [
      { id: 'st-1', type: 'open_youtube', label: 'Open YouTube', param: 'AI technology news' },
    ],
  },
  {
    id: 'rtn-timer',
    name: '25-Minute Deep Work Timer',
    triggerPhrase: 'Start focus timer',
    description: 'Set a 25-minute timer with audio alert and local notification.',
    enabled: true,
    approved: true,
    steps: [
      { id: 'st-2', type: 'set_timer', label: 'Set 25m Focus Timer', param: '1500' },
      { id: 'st-3', type: 'speak_briefing', label: 'Speak confirmation', param: 'Deep work timer set for 25 minutes.' },
    ],
  },
  {
    id: 'rtn-flash',
    name: 'Night Torch Assist',
    triggerPhrase: 'Turn flashlight on',
    description: 'Activate the Android LED camera torch or high-luminance screen light.',
    enabled: true,
    approved: true,
    steps: [{ id: 'st-4', type: 'flashlight_on', label: 'Turn Flashlight On' }],
  },
  {
    id: 'rtn-camera',
    name: 'Instant Visual Capture',
    triggerPhrase: 'Open camera',
    description: 'Open the live camera viewfinder for photo capture.',
    enabled: true,
    approved: true,
    steps: [{ id: 'st-5', type: 'open_camera', label: 'Open Camera' }],
  },
  {
    id: 'rtn-whatsapp',
    name: 'Prepare WhatsApp Check-In',
    triggerPhrase: 'Prepare WhatsApp message',
    description: 'Draft a quick WhatsApp message and open the confirmation composer.',
    enabled: true,
    approved: true,
    steps: [
      {
        id: 'st-6',
        type: 'prepare_whatsapp',
        label: 'Prepare WhatsApp Message',
        param: 'Hi, checking in via SARA AI.',
      },
    ],
  },
];

export const DEFAULT_CONTACTS: ContactItem[] = [
  { id: 'ct-1', name: 'Aarav Sharma', phone: '+91 98765 43210', relation: 'Team' },
  { id: 'ct-2', name: 'Priya Verma', phone: '+91 98111 22334', relation: 'Family' },
  { id: 'ct-3', name: 'Rohan Mehta', phone: '+91 99000 55667', relation: 'Work' },
];

export const DEFAULT_CONVERSATIONS: Conversation[] = [
  {
    id: 'conv-initial',
    title: 'JARVIS Command Link',
    createdAt: Date.now() - 3600000,
    updatedAt: Date.now() - 3600000,
    messages: [
      {
        id: 'msg-welcome',
        role: 'assistant',
        content:
          'Good to see you. I am SARA, your voice-first AI assistant. Use the + menu below to attach images, PDFs, or enable Web Search & Deep Research—or open the App Hub for YouTube, Instagram, WhatsApp, and the Smart Decision Engine.',
        timestamp: Date.now() - 3600000,
      },
    ],
  },
];

export const DEFAULT_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-1',
    title: 'SARA Core & OTP Shield Ready',
    body: 'Voice engine, multimodal composer, app controllers, and OTP privacy shield are active.',
    timestamp: Date.now() - 600000,
    read: false,
    kind: 'system',
  },
];

export const DEFAULT_SECURITY_LOGS: SecurityActionLog[] = [
  {
    id: 'sec-1',
    category: 'security',
    action: 'Permission guard & OTP Shield zero-leakage boundary initialized',
    status: 'allowed',
    timestamp: Date.now() - 600000,
  },
];

export const DEFAULT_EXEC_HISTORY: ExecutionHistoryEntry[] = [];
export const DEFAULT_TIMERS: TimerItem[] = [];
export const DEFAULT_PLANNER_TASKS: PlannerTaskItem[] = [];
export const DEFAULT_REMINDERS: ReminderItem[] = [];
export const DEFAULT_FILE_HISTORY: FileHistoryEntry[] = [];
export const DEFAULT_OFFLINE_QUEUE: OfflineQueuedTask[] = [];

