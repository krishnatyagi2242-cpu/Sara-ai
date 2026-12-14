export type ScreenId =
  | 'home'
  | 'chat'
  | 'history'
  | 'live'
  | 'memories'
  | 'brain'
  | 'phone'
  | 'automation'
  | 'security'
  | 'settings'
  | 'apps'
  | 'otp'
  | 'screenai'
  | 'files'
  | 'planner'
  | 'briefing'
  | 'voiceguard'
  | 'modules'
  | 'research'
  | 'vision'
  | 'translator'
  | 'knowledge'
  | 'agents'
  | 'skills'
  | 'notifications_center'
  | 'notes'
  | 'qr'
  | 'analytics'
  | 'personalize'
  | 'help'
  | 'touch';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

export type ContinuousMicState =
  | 'inactive'
  | 'listening'
  | 'speech-detected'
  | 'processing'
  | 'paused'
  | 'shielded-speaking'
  | 'error';

export type ContinuousMicTransport = 'android-audiorecord-fg' | 'web-continuous-pcm';

export interface ContinuousMicSnapshot {
  state: ContinuousMicState;
  captureActive: boolean;
  paused: boolean;
  ttsShielded: boolean;
  audioLevel: number;
  speechDetected: boolean;
  sessionId: string | null;
  audioRecordSessionId: number | null;
  captureCreationCount: number;
  commandsProcessed: number;
  transport: ContinuousMicTransport;
  aecEnabled: boolean;
  nsEnabled: boolean;
  error: string | null;
}

export type AiProviderId = 'gemini' | 'groq' | 'grok';
export type ManagedProviderId = 'gemini' | 'groq' | 'elevenlabs';
export type ProviderConnectionState = 'connected' | 'disconnected' | 'error';

export interface ManagedProviderStatus {
  provider: ManagedProviderId;
  status: ProviderConnectionState;
  source: 'custom' | 'env' | 'none';
  maskedKey: string;
  lastError: string | null;
  updatedAt: number | null;
  lastTestedAt: number | null;
  latencyMs: number | null;
}
export type TtsProviderId = 'elevenlabs' | 'gemini-tts' | 'browser';
export type LanguagePreference = 'en' | 'hi' | 'bilingual';
export type ResponseStyle = 'concise' | 'detailed' | 'warm';
export type ThemeMode = 'dark' | 'light';
export type AccentColorId = 'cyan-core' | 'electric-blue' | 'violet-pulse' | 'emerald-matrix';
export type OrbColorPreset =
  | 'blue-energy'
  | 'purple-galaxy'
  | 'rgb-rainbow'
  | 'white-plasma'
  | 'fire-energy';
export type OrbSizePreset = 'compact' | 'standard' | 'large';

export type ThemeId =
  | 'obsidian-cyan'
  | 'deep-navy-electric'
  | 'ultraviolet-pulse'
  | 'stealth-graphite';

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'pdf' | 'file' | 'screen';
  previewUrl?: string;
  dataBase64?: string;
  textContent?: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface DeviceActionSuggestion {
  type:
    | 'flashlight_on'
    | 'flashlight_off'
    | 'set_timer'
    | 'open_youtube'
    | 'open_camera'
    | 'prepare_whatsapp'
    | 'open_phone'
    | 'open_instagram'
    | 'open_apps_hub'
    | 'open_otp_shield'
    | 'volume_up'
    | 'volume_down'
    | 'brightness_up'
    | 'brightness_down'
    | 'open_settings'
    | 'open_chat'
    | 'open_home'
    | 'open_brain'
    | 'open_automation'
    | 'open_screen_ai'
    | 'open_files'
    | 'open_planner'
    | 'open_briefing'
    | 'open_voice_guard'
    | 'open_smart_touch'
    | 'touch_control_start'
    | 'touch_control_pause'
    | 'touch_control_stop'
    | 'touch_control_action'
    | 'exit_live';
  label: string;
  payload?: Record<string, string | number | boolean>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  feedback?: 'like' | 'dislike' | null;
  reported?: boolean;
  attachments?: ChatAttachment[];
  sources?: GroundingSource[];
  suggestedAction?: DeviceActionSuggestion | null;
  isStreaming?: boolean;
  webSearchUsed?: boolean;
  deepResearchUsed?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export type MemoryCategory =
  | 'preferences'
  | 'personal'
  | 'instructions'
  | 'summaries'
  | 'commands'
  | 'routines';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  title: string;
  content: string;
  approved: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface BrainConfig {
  provider: AiProviderId;
  model: string;
  ttsProvider: TtsProviderId;
  voiceId: string;
  language: LanguagePreference;
  responseStyle: ResponseStyle;
  providerFallback: boolean;
}

export interface BrainStatusResponse {
  ok: boolean;
  providers: {
    gemini: { configured: boolean; models: string[]; envVar: string };
    groq?: { configured: boolean; models: string[]; envVar: string };
    grok: { configured: boolean; models: string[]; envVar: string };
    elevenlabs: { configured: boolean; voices: string[]; envVar: string };
    geminiTts: { configured: boolean; voices: string[]; model: string };
  };
}

export type RoutineActionType =
  | 'open_youtube'
  | 'set_timer'
  | 'flashlight_on'
  | 'flashlight_off'
  | 'open_camera'
  | 'prepare_whatsapp'
  | 'speak_briefing'
  | 'smart_touch_action';

export interface RoutineStep {
  id: string;
  type: RoutineActionType;
  label: string;
  param?: string;
}

export interface AutomationRoutine {
  id: string;
  name: string;
  triggerPhrase: string;
  description: string;
  enabled: boolean;
  approved: boolean;
  steps: RoutineStep[];
  lastRunAt?: number;
}

export interface ExecutionHistoryEntry {
  id: string;
  routineId: string;
  routineName: string;
  status: 'completed' | 'stopped' | 'error';
  detail: string;
  timestamp: number;
}

export interface SecurityActionLog {
  id: string;
  category: 'permission' | 'phone' | 'automation' | 'brain' | 'security' | 'otp' | 'apps';
  action: string;
  status: 'allowed' | 'confirmed' | 'blocked' | 'halted';
  timestamp: number;
}

export interface PermissionSummary {
  microphone: 'granted' | 'denied' | 'prompt' | 'unknown';
  camera: 'granted' | 'denied' | 'prompt' | 'unknown';
  contacts: 'granted' | 'prompt' | 'unsupported';
  notifications: 'granted' | 'denied' | 'default' | 'unsupported';
}

export interface TimerItem {
  id: string;
  label: string;
  durationSec: number;
  remainingSec: number;
  running: boolean;
  createdAt: number;
}

export interface ContactItem {
  id: string;
  name: string;
  phone: string;
  relation: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  timestamp: number;
  read: boolean;
  kind: 'timer' | 'automation' | 'security' | 'system';
}

export interface SmartPlanStep {
  title: string;
  actionKey: string;
  param?: string;
  sensitive?: boolean;
}

export interface SmartPlan {
  intentSummary: string;
  targetApp: string;
  needsClarification: boolean;
  clarifyingQuestion?: string;
  requiresConfirmation: boolean;
  limitationNote?: string;
  steps: SmartPlanStep[];
}

export interface WhatsAppNotificationEntry {
  id: string;
  sender: string;
  phone?: string;
  message: string;
  timestamp: number;
  summary?: string;
  translation?: string;
  suggestedReplies?: string[];
}

export interface OtpDetectionEntry {
  id: string;
  serviceName: string;
  sender: string;
  source: 'sms' | 'notification';
  maskedCode: string;
  rawCodeInMemoryOnly: string; // Never persisted or sent to external AI
  suspiciousWarning: string | null;
  detectedAt: number;
  expiresAt: number;
}

export interface OtpShieldConfig {
  enabled: boolean;
  smsPermissionGranted: boolean;
  notificationAccessGranted: boolean;
  privacyProtectionStrict: boolean;
  retentionSeconds: 30 | 60 | 120;
  alertOnSuspicious: boolean;
  lockScreenHidden: boolean;
  requirePinToReveal: boolean;
}

export interface SaraSettings {
  userName: string;
  theme: ThemeId;
  themeMode: ThemeMode;
  accentColor: AccentColorId;
  rgbEffects: boolean;
  glassmorphism: boolean;
  animationsEnabled: boolean;
  // AI Orb settings
  orbColor: OrbColorPreset;
  orbSize: OrbSizePreset;
  orbGlowIntensity: number;
  orbAnimationSpeed: number;
  orbListeningAnim: boolean;
  orbThinkingAnim: boolean;
  orbSpeakingAnim: boolean;
  // Language & Voice
  language: LanguagePreference;
  voiceSpeed: number;
  voicePitch: number;
  voiceVolume: number;
  autoSpeakReplies: boolean;
  // Live Talk
  liveContinuousListening: boolean;
  liveAutoResume: boolean;
  liveInterruptSpeaking: boolean;
  liveVoiceActivityDetection: boolean;
  // Chat settings
  chatPlusMenuEnabled: boolean;
  chatAttachmentsEnabled: boolean;
  chatActionToolbarEnabled: boolean;
  // Phone & App toggles
  phoneAppsEnabled: boolean;
  phoneCallsEnabled: boolean;
  phoneContactsEnabled: boolean;
  phoneSmsEnabled: boolean;
  phoneWhatsappEnabled: boolean;
  phoneCameraEnabled: boolean;
  phoneFlashlightEnabled: boolean;
  hapticsEnabled: boolean;
  notificationsEnabled: boolean;
  // YouTube & Instagram settings
  youtubeSearchEnabled: boolean;
  youtubePlaybackControls: boolean;
  youtubeNextPrevEnabled: boolean;
  youtubeOfficialSkipAd: boolean;
  instagramReelsEnabled: boolean;
  instagramScrollEnabled: boolean;
  instagramSearchEnabled: boolean;
  instagramAccessibilityApproved: boolean;
  // Memory & Security
  autoLearnPreferences: boolean;
  autoSummarizeChats: boolean;
  requirePersonalApproval: boolean;
  requireSensitiveConfirmation: boolean;
  // Hey Sara Wake Word
  heySaraEnabled: boolean;
  heySaraSensitivity: number;
  heySaraTimeoutSec: number;
  heySaraBackgroundEnabled: boolean;
  heySaraBatterySaver: boolean;
  // Voice Match
  voiceMatchEnabled: boolean;
  // Offline AI
  offlineModeForced: boolean;
  offlineAutoSwitch: boolean;
  localOfflinePackReady: boolean;
  // Screen AI & Files
  screenAiConsentGranted: boolean;
  screenAiAutoOcr: boolean;
  filesHistoryLimit: number;
  // Daily Briefing & Planner
  briefingEnabled: boolean;
  briefingTime: string;
  briefingWeather: boolean;
  briefingTasks: boolean;
  briefingReminders: boolean;
  briefingNotificationsAloud: boolean;
  // Privacy Controls
  privacyMaskSensitiveLogs: boolean;
  privacyClearTempOnExit: boolean;
  // Advanced Personalization & System 2.0
  formalityMode: 'friendly' | 'balanced' | 'formal';
  answerLength: 'short' | 'balanced' | 'detailed';
  hinglishPreferred: boolean;
  greetingStyle: 'warm' | 'crisp' | 'motivational';
  customShortcuts: ScreenId[];
  onboardingCompleted: boolean;
  highContrastMode: boolean;
  screenReaderHints: boolean;
  diagnosticsOptIn: boolean;
  crashReportingOptIn: boolean;
  // Smart Touch Control & Screen Interaction
  smartTouchEnabled: boolean;
  smartTouchRequireConfirmForSkipAd: boolean;
}

export interface PlannerTaskItem {
  id: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
  estimatedMinutes: number;
  scheduledFor: string;
  dependencies: string[];
  status: 'pending' | 'completed' | 'cancelled';
  createdAt: number;
}

export interface ReminderItem {
  id: string;
  title: string;
  dueAtText: string;
  completed: boolean;
  createdAt: number;
}

export interface FileHistoryEntry {
  id: string;
  name: string;
  kind: 'pdf' | 'txt' | 'csv' | 'docx' | 'image' | 'note';
  sizeBytes: number;
  textContent: string;
  summary?: string;
  createdAt: number;
}

export interface OfflineQueuedTask {
  id: string;
  prompt: string;
  createdAt: number;
  status: 'queued' | 'synced' | 'failed';
  result?: string;
}

export interface VoiceMatchProfile {
  enrolled: boolean;
  ownerLabel: string;
  sampleCount: number;
  spectralTemplate: number[];
  centroidHz: number;
  updatedAt: number;
}

// Feature 1: Smart Web Search & Research
export interface ResearchSourceItem {
  title: string;
  uri: string;
  publishedDate?: string;
  snippet?: string;
}

export interface ResearchEntry {
  id: string;
  query: string;
  language: LanguagePreference;
  summary: string;
  sourceComparison: string;
  verifiedFacts: string[];
  uncertainClaims: string[];
  sources: ResearchSourceItem[];
  createdAt: number;
}

// Feature 2: Camera Vision AI
export type VisionMode = 'describe' | 'ocr' | 'diagram' | 'document' | 'qa';

export interface VisionHistoryEntry {
  id: string;
  mode: VisionMode;
  question: string;
  description: string;
  ocrText: string;
  diagramExplanation: string;
  answer: string;
  previewUrl: string;
  mimeType: string;
  savedAt: number;
}

// Feature 3: Universal Translator
export type TranslationLanguageCode =
  | 'auto'
  | 'en'
  | 'hi'
  | 'hinglish'
  | 'es'
  | 'fr'
  | 'de'
  | 'ja'
  | 'ar'
  | 'bn'
  | 'mr'
  | 'ta';

export interface TranslationHistoryEntry {
  id: string;
  sourceText: string;
  translatedText: string;
  detectedSourceLang: string;
  targetLang: TranslationLanguageCode;
  pronunciation: string;
  mode: 'text' | 'voice' | 'conversation';
  providerUsed: AiProviderId;
  createdAt: number;
}

// Feature 4: Personal Knowledge Base
export interface KnowledgeEntry {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  sourceType: 'note' | 'research' | 'document' | 'manual';
  sourceRef?: string;
  createdAt: number;
  updatedAt: number;
}

export interface KnowledgeAnswerCitation {
  entryId: string;
  title: string;
  excerpt: string;
}

// Feature 5: Multi-Agent System
export type AgentId =
  | 'research'
  | 'study'
  | 'planner'
  | 'phone'
  | 'file'
  | 'voice'
  | 'security'
  | 'touch';

export type AgentTaskStatus =
  | 'queued'
  | 'running'
  | 'awaiting_approval'
  | 'completed'
  | 'cancelled'
  | 'error';

export interface AgentExecutionLog {
  id: string;
  agentId: AgentId;
  agentName: string;
  goal: string;
  status: AgentTaskStatus;
  progress: number;
  steps: string[];
  requiresApproval: boolean;
  approved?: boolean;
  result?: string;
  error?: string;
  providerUsed?: string;
  createdAt: number;
  finishedAt?: number;
}

// Feature 6: Skills & Extensions
export type SkillPermission =
  | 'microphone'
  | 'camera'
  | 'notifications'
  | 'network'
  | 'storage'
  | 'device';

export interface SkillManifest {
  id: string;
  name: string;
  description: string;
  version: string;
  builtIn: boolean;
  enabled: boolean;
  trusted: boolean;
  permissions: SkillPermission[];
  lastStatus: 'idle' | 'success' | 'blocked' | 'error';
  lastRunAt?: number;
  lastDetail?: string;
  targetScreen?: ScreenId;
  validationError?: string;
}

// Feature 7: Smart Notification Center
export interface ManagedNotificationItem {
  id: string;
  appName: string;
  packageName: string;
  title: string;
  body: string;
  summary?: string;
  isReminder: boolean;
  priority: 'high' | 'normal' | 'low';
  read: boolean;
  redactedOtp: boolean;
  timestamp: number;
}

export interface NotificationPrivacyConfig {
  accessGranted: boolean;
  allowCloudSummary: boolean;
  maskOtpStrict: boolean;
  groupByApp: boolean;
  mutedPackages: string[];
}

// Feature 8: Clipboard & Quick Notes
export interface QuickNoteItem {
  id: string;
  title: string;
  content: string;
  category: string;
  pinned: boolean;
  source: 'manual' | 'clipboard';
  reminderDueText?: string;
  createdAt: number;
  updatedAt: number;
}

// Feature 9: QR & Barcode Assistant
export type QrSafetyLevel = 'safe' | 'caution' | 'suspicious';

export interface QrScanEntry {
  id: string;
  rawValue: string;
  format: string;
  kind: 'url' | 'text' | 'wifi' | 'contact' | 'product';
  safetyLevel: QrSafetyLevel;
  safetyReasons: string[];
  productSummary?: string;
  createdAt: number;
}

// Feature 10: AI Usage & Performance Dashboard
export interface ProviderTelemetryBucket {
  provider: 'gemini' | 'groq' | 'elevenlabs' | 'grok';
  requests: number;
  errors: number;
  totalLatencyMs: number;
  avgLatencyMs: number;
  lastStatus: 'ok' | 'error' | 'idle';
  lastRequestAt: number | null;
  available: boolean;
  pricingReliable: boolean;
  estimatedCostUsd: number | null;
  costNote: string;
}

export interface DailyUsagePoint {
  date: string;
  gemini: number;
  groq: number;
  elevenlabs: number;
  errors: number;
}

export interface AnalyticsSnapshot {
  startedAt: number;
  totalRequests: number;
  totalErrors: number;
  providers: Record<'gemini' | 'groq' | 'elevenlabs' | 'grok', ProviderTelemetryBucket>;
  daily: DailyUsagePoint[];
}

// System Improvement 10: App Diagnostics & Crash Logs
export interface DiagnosticLogEntry {
  id: string;
  level: 'info' | 'warn' | 'error';
  area: string;
  message: string;
  stack?: string;
  timestamp: number;
}

// Smart Touch Control & Screen Interaction Module
export type TouchControlStatus =
  | 'disabled'
  | 'stopped'
  | 'active'
  | 'paused'
  | 'emergency_halted';

export type TouchActionType =
  | 'tap'
  | 'scroll_down'
  | 'scroll_up'
  | 'swipe_left'
  | 'swipe_right'
  | 'back'
  | 'open_menu'
  | 'type_text'
  | 'skip_ad'
  | 'media_control'
  | 'read_screen';

export type TouchElementRole =
  | 'button'
  | 'text_field'
  | 'menu'
  | 'dialog'
  | 'navigation'
  | 'skip_ad'
  | 'media_control'
  | 'loading'
  | 'error'
  | 'other';

export interface DetectedScreenElement {
  id: string;
  role: TouchElementRole;
  label: string;
  viewId?: string;
  clickable?: boolean;
  editable?: boolean;
  scrollable?: boolean;
  isPassword?: boolean;
  bounds?: number[];
}

export interface SmartTouchStateSnapshot {
  permissionGranted: boolean;
  serviceBound: boolean;
  enabled: boolean;
  controlState: TouchControlStatus;
  currentPackage: string;
  currentAppName: string;
  lastDetectedElement: string;
  lastActionPerformed: string;
  indicatorVisible: boolean;
}

export interface TouchActivityLogEntry {
  id: string;
  actionType: string;
  targetElement: string;
  appName: string;
  status: 'success' | 'failed' | 'blocked' | 'confirmed' | 'permission_change';
  detail: string;
  requestedBy: 'user_tap' | 'voice' | 'automation' | 'agent' | 'system';
  timestamp: number;
}

export interface TouchUnderstandingResult {
  providerUsed: AiProviderId;
  appName: string;
  ocrText: string;
  screenSummary: string;
  categories: {
    buttons: string[];
    textFields: string[];
    menus: string[];
    dialogs: string[];
    navigationControls: string[];
    skipAdButtons: string[];
    loadingStates: string[];
    errorMessages: string[];
  };
  verifiedTarget: {
    found: boolean;
    elementId: string;
    label: string;
    role: string;
    confidence: number;
    reason: string;
  };
  requiresConfirmation: boolean;
  confirmationReason: string;
  blocked: boolean;
  blockedReason: string;
  legitimateSkipAd: {
    available: boolean;
    label: string;
  };
}



