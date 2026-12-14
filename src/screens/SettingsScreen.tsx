import React, { useState } from 'react';
import {
  Activity,
  Bell,
  Brain,
  CalendarClock,
  Check,
  Cpu,
  Database,
  Download,
  FileText,
  Fingerprint,
  Hand,
  HelpCircle,
  Info,
  Instagram,
  ListChecks,
  Lock,
  MessageCircle,
  MessageSquare,
  Mic,
  MonitorUp,
  Orbit,
  Palette,
  Radio,
  RotateCcw,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Upload,
  User,
  Volume2,
  WifiOff,
  Workflow,
  Youtube,
} from 'lucide-react';
import {
  AccentColorId,
  AiProviderId,
  BrainConfig,
  BrainStatusResponse,
  DiagnosticLogEntry,
  LanguagePreference,
  ManagedProviderId,
  ManagedProviderStatus,
  MemoryItem,
  OrbColorPreset,
  OrbSizePreset,
  ResponseStyle,
  SaraSettings,
  ScreenId,
  SmartTouchStateSnapshot,
  ThemeMode,
  TtsProviderId,
} from '../types/sara';
import { DEFAULT_BRAIN, DEFAULT_SETTINGS } from '../services/storage';
import {
  openAndroidSettings,
  requestMicrophonePermission,
  sendLocalNotification,
} from '../services/capacitorBridge';
import { SaraOrb } from '../components/SaraOrb';
import { MemoriesScreen } from './MemoriesScreen';
import { ApiProvidersSection } from '../components/settings/ApiProvidersSection';
import {
  SettingsSectionCard,
  SettingSelectRow,
  SettingSliderRow,
  SettingToggleRow,
} from '../components/settings/SettingsControls';

type SettingsFilterCategory =
  | 'all'
  | 'core'
  | 'ai'
  | 'apps'
  | 'intelligence'
  | 'security';

interface SettingsScreenProps {
  settings: SaraSettings;
  brain: BrainConfig;
  brainStatus?: BrainStatusResponse | null;
  providerStatuses: Record<ManagedProviderId, ManagedProviderStatus>;
  onProviderStatusesChange: (next: Record<ManagedProviderId, ManagedProviderStatus>) => void;
  onRefreshBrainStatus: () => Promise<void>;
  memories: MemoryItem[];
  isSummarizing: boolean;
  isOffline?: boolean;
  wakeStatus?: string;
  voiceProfileEnrolled?: boolean;
  onUpdateSettings: (updates: Partial<SaraSettings>) => void;
  onUpdateBrain: (updates: Partial<BrainConfig>) => void;
  onAddMemory: (item: Omit<MemoryItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateMemory: (id: string, updates: Partial<MemoryItem>) => void;
  onDeleteMemory: (id: string) => void;
  onClearAllMemories: () => void;
  onSummarizeLatestChat: () => Promise<void>;
  onPreviewVoice: () => void;
  onTestWakeWord?: () => void;
  onNavigate: (screen: ScreenId) => void;
  onClearAllData: () => void;
  onExportFullBackup: () => Promise<void>;
  onImportFullBackup: (file: File) => Promise<void>;
  diagnostics: DiagnosticLogEntry[];
  onClearDiagnostics: () => Promise<void>;
  onReplayOnboarding: () => void;
  onNotify: (msg: string) => void;
  touchState: SmartTouchStateSnapshot;
  touchLogCount: number;
  onOpenTouchAccessibilitySettings: () => Promise<void>;
  onStartTouchControl: () => Promise<void>;
  onPauseTouchControl: () => Promise<void>;
  onResumeTouchControl: () => Promise<void>;
  onStopTouchControl: () => Promise<void>;
  onEmergencyStopTouch: () => Promise<void>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  brain,
  brainStatus,
  providerStatuses,
  onProviderStatusesChange,
  onRefreshBrainStatus,
  memories,
  isSummarizing,
  isOffline = false,
  wakeStatus = 'Hey Sara standby',
  voiceProfileEnrolled = false,
  onUpdateSettings,
  onUpdateBrain,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearAllMemories,
  onSummarizeLatestChat,
  onPreviewVoice,
  onTestWakeWord,
  onNavigate,
  onClearAllData,
  onExportFullBackup,
  onImportFullBackup,
  diagnostics,
  onClearDiagnostics,
  onReplayOnboarding,
  onNotify,
  touchState,
  touchLogCount,
  onOpenTouchAccessibilitySettings,
  onStartTouchControl,
  onPauseTouchControl,
  onResumeTouchControl,
  onStopTouchControl,
  onEmergencyStopTouch,
}) => {
  const [apkGuideOpen, setApkGuideOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(settings.userName);
  const [categoryFilter, setCategoryFilter] = useState<SettingsFilterCategory>('all');
  const [diagOpen, setDiagOpen] = useState(false);
  const backupInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setNameDraft(settings.userName);
  }, [settings.userName]);

  const commitPreferredName = (explicitToast = true) => {
    const trimmed = nameDraft.trim().slice(0, 40);
    if (!trimmed) {
      setNameDraft(settings.userName);
      return;
    }
    setNameDraft(trimmed);
    onUpdateSettings({ userName: trimmed });
    if (explicitToast) {
      onNotify(`Sara will now call you "${trimmed}".`);
    }
  };

  const showCategory = (cat: Exclude<SettingsFilterCategory, 'all'>) =>
    categoryFilter === 'all' || categoryFilter === cat;

  const filterTabs: Array<{ id: SettingsFilterCategory; label: string }> = [
    { id: 'all', label: 'All (28)' },
    { id: 'core', label: 'Core & Voice' },
    { id: 'ai', label: 'AI & Models' },
    { id: 'apps', label: 'Apps & Phone' },
    { id: 'intelligence', label: 'Intelligence & Files' },
    { id: 'security', label: 'Security & Privacy' },
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pb-28 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Settings Control Center
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Personalize your name, voice, AI brain, and all 28 independent assistant modules
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            onUpdateSettings(DEFAULT_SETTINGS);
            onUpdateBrain(DEFAULT_BRAIN);
            onNotify('All settings restored to defaults.');
          }}
          className="min-h-[42px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20"
        >
          Reset All Settings
        </button>
      </header>

      {/* Preferred User Name Card */}
      <section className="sara-glass rounded-3xl p-5 space-y-4 border border-cyan-500/25">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800/80 pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 shrink-0">
              <User className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                Your Name · Sara आपको क्या बुलाए?
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Currently calling you:{' '}
                <span className="font-semibold text-cyan-600 dark:text-cyan-300">
                  {settings.userName}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setNameDraft(DEFAULT_SETTINGS.userName);
              onUpdateSettings({ userName: DEFAULT_SETTINGS.userName });
              onNotify(`Name reset to "${DEFAULT_SETTINGS.userName}".`);
            }}
            className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-cyan-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Default
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitPreferredName(true);
          }}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            maxLength={40}
            value={nameDraft}
            onChange={(e) => {
              const val = e.target.value;
              setNameDraft(val);
              const trimmed = val.trim();
              if (trimmed) {
                onUpdateSettings({ userName: trimmed });
              }
            }}
            onBlur={() => commitPreferredName(false)}
            placeholder="अपना कोई भी नाम लिखें (जैसे: कृष्णा, बॉस, Alex...)"
            aria-label="Your preferred name for Sara"
            className="min-h-[44px] flex-1 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/80 px-4 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-cyan-500 px-5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
          >
            <Check className="h-4 w-4" />
            Save Name
          </button>
        </form>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          यहाँ कोई भी नाम डालें — जब भी आप Sara को चालू करेंगे या बात करेंगे, वह आपको इसी नाम से पुकारेगी। आप बोलकर भी कह सकते हैं: &ldquo;मुझे [नाम] बोलो&rdquo; या &ldquo;Call me [Name]&rdquo;।
        </p>
      </section>

      {/* AI Providers & API Connections */}
      <ApiProvidersSection
        statuses={providerStatuses}
        onStatusesChange={onProviderStatusesChange}
        onRefreshBrainStatus={onRefreshBrainStatus}
        onNotify={onNotify}
      />

      {/* Category Filter Strip */}
      <div className="flex flex-wrap gap-2">
        {filterTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategoryFilter(tab.id)}
            className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              categoryFilter === tab.id
                ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:border-cyan-400/50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 1. Appearance */}
      {showCategory('core') && (
        <SettingsSectionCard
          index={1}
          title="Appearance"
          subtitle={`Active: ${settings.themeMode === 'dark' ? 'Dark' : 'Light'} Mode · ${settings.accentColor}`}
          icon={Palette}
          onResetSection={() =>
            onUpdateSettings({
              themeMode: DEFAULT_SETTINGS.themeMode,
              accentColor: DEFAULT_SETTINGS.accentColor,
              rgbEffects: DEFAULT_SETTINGS.rgbEffects,
              glassmorphism: DEFAULT_SETTINGS.glassmorphism,
              animationsEnabled: DEFAULT_SETTINGS.animationsEnabled,
            })
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingSelectRow<ThemeMode>
              label="Color Mode"
              value={settings.themeMode}
              options={[
                { value: 'dark', label: 'Dark Mode (Obsidian)' },
                { value: 'light', label: 'Light Mode (Daylight)' },
              ]}
              onChange={(val) => onUpdateSettings({ themeMode: val })}
            />
            <SettingSelectRow<AccentColorId>
              label="Accent Color"
              value={settings.accentColor}
              options={[
                { value: 'cyan-core', label: 'Electric Cyan' },
                { value: 'electric-blue', label: 'Electric Blue' },
                { value: 'violet-pulse', label: 'Violet Pulse' },
                { value: 'emerald-matrix', label: 'Emerald Matrix' },
              ]}
              onChange={(val) => onUpdateSettings({ accentColor: val })}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SettingToggleRow
              label="RGB Effects"
              checked={settings.rgbEffects}
              onChange={(v) => onUpdateSettings({ rgbEffects: v })}
            />
            <SettingToggleRow
              label="Glassmorphism"
              checked={settings.glassmorphism}
              onChange={(v) => onUpdateSettings({ glassmorphism: v })}
            />
            <SettingToggleRow
              label="Animations"
              checked={settings.animationsEnabled}
              onChange={(v) => onUpdateSettings({ animationsEnabled: v })}
            />
          </div>
        </SettingsSectionCard>
      )}

      {/* 2. AI Orb Customization */}
      {showCategory('core') && (
        <SettingsSectionCard
          index={2}
          title="AI Orb Customization"
          subtitle={`Preset: ${settings.orbColor} · Size: ${settings.orbSize}`}
          icon={Orbit}
          onResetSection={() =>
            onUpdateSettings({
              orbColor: DEFAULT_SETTINGS.orbColor,
              orbSize: DEFAULT_SETTINGS.orbSize,
              orbGlowIntensity: DEFAULT_SETTINGS.orbGlowIntensity,
              orbAnimationSpeed: DEFAULT_SETTINGS.orbAnimationSpeed,
              orbListeningAnim: DEFAULT_SETTINGS.orbListeningAnim,
              orbThinkingAnim: DEFAULT_SETTINGS.orbThinkingAnim,
              orbSpeakingAnim: DEFAULT_SETTINGS.orbSpeakingAnim,
            })
          }
        >
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 py-4">
            <SaraOrb
              state="speaking"
              size={settings.orbSize === 'compact' ? 110 : settings.orbSize === 'large' ? 156 : 132}
              colorPreset={settings.orbColor}
              glowIntensity={settings.orbGlowIntensity}
              animationSpeed={settings.orbAnimationSpeed}
              listeningAnim={settings.orbListeningAnim}
              thinkingAnim={settings.orbThinkingAnim}
              speakingAnim={settings.orbSpeakingAnim}
            />
            <span className="mt-1 text-[11px] text-cyan-300 font-mono-tech">
              Live Orb Preview
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingSelectRow<OrbColorPreset>
              label="Energy Palette"
              value={settings.orbColor}
              options={[
                { value: 'blue-energy', label: 'Blue Energy' },
                { value: 'fire-energy', label: 'Fire Energy Plasma' },
                { value: 'purple-galaxy', label: 'Purple Galaxy' },
                { value: 'rgb-rainbow', label: 'RGB Rainbow' },
                { value: 'white-plasma', label: 'White Plasma' },
              ]}
              onChange={(v) => onUpdateSettings({ orbColor: v })}
            />
            <SettingSelectRow<OrbSizePreset>
              label="Orb Size"
              value={settings.orbSize}
              options={[
                { value: 'compact', label: 'Compact (184px)' },
                { value: 'standard', label: 'Standard (216px)' },
                { value: 'large', label: 'Large (244px)' },
              ]}
              onChange={(v) => onUpdateSettings({ orbSize: v })}
            />
            <SettingSliderRow
              label="Glow Intensity"
              valueLabel={`${Math.round(settings.orbGlowIntensity * 100)}%`}
              value={settings.orbGlowIntensity}
              min={0.3}
              max={1.5}
              step={0.1}
              onChange={(v) => onUpdateSettings({ orbGlowIntensity: v })}
            />
            <SettingSliderRow
              label="Animation Speed"
              valueLabel={`${settings.orbAnimationSpeed.toFixed(1)}x`}
              value={settings.orbAnimationSpeed}
              min={0.5}
              max={2.0}
              step={0.1}
              onChange={(v) => onUpdateSettings({ orbAnimationSpeed: v })}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SettingToggleRow
              label="Listening Animation"
              checked={settings.orbListeningAnim}
              onChange={(v) => onUpdateSettings({ orbListeningAnim: v })}
            />
            <SettingToggleRow
              label="Thinking Animation"
              checked={settings.orbThinkingAnim}
              onChange={(v) => onUpdateSettings({ orbThinkingAnim: v })}
            />
            <SettingToggleRow
              label="Speaking Animation"
              checked={settings.orbSpeakingAnim}
              onChange={(v) => onUpdateSettings({ orbSpeakingAnim: v })}
            />
          </div>
        </SettingsSectionCard>
      )}

      {/* 3. AI Brain */}
      {showCategory('ai') && (
        <SettingsSectionCard
          index={3}
          title="AI Brain"
          subtitle={`Provider: ${brain.provider} · Model: ${brain.model}`}
          icon={Brain}
          onResetSection={() => onUpdateBrain(DEFAULT_BRAIN)}
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('brain')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Open AI Brain
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingSelectRow<AiProviderId>
              label="Primary Provider"
              value={brain.provider}
              options={[
                { value: 'gemini', label: 'Google Gemini AI' },
                { value: 'groq', label: 'Groq AI' },
                { value: 'grok', label: 'xAI Grok' },
              ]}
              onChange={(v) =>
                onUpdateBrain({
                  provider: v,
                  model:
                    v === 'gemini'
                      ? 'gemini-4-hydrogen'
                      : v === 'groq'
                        ? 'llama-3.3-70b-versatile'
                        : 'grok-3-mini',
                })
              }
            />
            <SettingSelectRow<string>
              label="Active Model"
              value={brain.model}
              options={
                brain.provider === 'gemini'
                  ? [
                      { value: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
                      { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
                    ]
                  : brain.provider === 'groq'
                    ? [
                        { value: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile' },
                        { value: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant' },
                      ]
                    : [
                        { value: 'grok-3-mini', label: 'Grok 3 Mini' },
                        { value: 'grok-3', label: 'Grok 3' },
                      ]
              }
              onChange={(v) => onUpdateBrain({ model: v })}
            />
          </div>
          <SettingToggleRow
            label="Automatic Provider Fallback"
            description="Route seamlessly to Gemini if the selected provider key is disconnected"
            checked={brain.providerFallback}
            onChange={(v) => onUpdateBrain({ providerFallback: v })}
          />
        </SettingsSectionCard>
      )}

      {/* 4. Gemini Settings */}
      {showCategory('ai') && (
        <SettingsSectionCard
          index={4}
          title="Gemini Settings"
          subtitle={`Status: ${providerStatuses.gemini.status === 'connected' ? 'Connected' : providerStatuses.gemini.status === 'error' ? 'Error' : 'Disconnected'}`}
          icon={Sparkles}
          onResetSection={() =>
            onUpdateBrain({ provider: 'gemini', model: 'gemini-4-hydrogen' })
          }
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('brain')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Verify Gemini
            </button>
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3 text-xs">
            <span className="text-slate-700 dark:text-slate-300">
              Connection:{' '}
              <span className="font-mono-tech text-cyan-600 dark:text-cyan-300">
                {providerStatuses.gemini.maskedKey || 'Manage in AI Providers above'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                onUpdateBrain({ provider: 'gemini', model: 'gemini-4-hydrogen' });
                onNotify('Switched active brain to Google Gemini AI.');
              }}
              className="min-h-[34px] rounded-xl bg-cyan-500 px-3 text-xs font-semibold text-slate-950"
            >
              Use Gemini Primary
            </button>
          </div>
        </SettingsSectionCard>
      )}

      {/* 5. Groq AI Settings */}
      {showCategory('ai') && (
        <SettingsSectionCard
          index={5}
          title="Groq AI Settings"
          subtitle={`Status: ${providerStatuses.groq.status === 'connected' ? 'Connected' : providerStatuses.groq.status === 'error' ? 'Error' : 'Disconnected'} · ${brainStatus?.providers.groq?.configured ? 'Ready' : 'Key Required'}`}
          icon={Cpu}
          onResetSection={() =>
            onUpdateBrain({ provider: 'gemini', model: 'gemini-4-hydrogen' })
          }
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('brain')}
              className="min-h-[36px] rounded-xl bg-violet-500/15 border border-violet-500/40 px-3 text-xs font-semibold text-violet-700 dark:text-violet-200"
            >
              Open AI Brain
            </button>
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3 text-xs">
            <span className="text-slate-700 dark:text-slate-300">
              Connection:{' '}
              <span className="font-mono-tech text-violet-600 dark:text-violet-300">
                {providerStatuses.groq.maskedKey || 'Manage in AI Providers above'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                onUpdateBrain({ provider: 'groq', model: 'llama-3.3-70b-versatile' });
                onNotify('Switched active brain to Groq AI.');
              }}
              className="min-h-[34px] rounded-xl border border-violet-500/40 bg-violet-500/15 px-3 text-xs font-semibold text-violet-700 dark:text-violet-200"
            >
              Use Groq AI Primary
            </button>
          </div>
        </SettingsSectionCard>
      )}

      {/* 6. ElevenLabs Voice */}
      {showCategory('core') && (
        <SettingsSectionCard
          index={6}
          title="ElevenLabs Voice & Speech"
          subtitle={`Engine: ${brain.ttsProvider} · ElevenLabs: ${providerStatuses.elevenlabs.status === 'connected' ? 'Connected' : providerStatuses.elevenlabs.status === 'error' ? 'Error' : 'Disconnected'} · Voice: ${brain.voiceId}`}
          icon={Volume2}
          onResetSection={() => {
            onUpdateBrain({
              ttsProvider: DEFAULT_BRAIN.ttsProvider,
              voiceId: DEFAULT_BRAIN.voiceId,
            });
            onUpdateSettings({
              voiceSpeed: DEFAULT_SETTINGS.voiceSpeed,
              voicePitch: DEFAULT_SETTINGS.voicePitch,
              voiceVolume: DEFAULT_SETTINGS.voiceVolume,
              autoSpeakReplies: DEFAULT_SETTINGS.autoSpeakReplies,
            });
          }}
          actionButton={
            <button
              type="button"
              onClick={onPreviewVoice}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Preview Voice
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingSelectRow<TtsProviderId>
              label="Voice Provider"
              value={brain.ttsProvider}
              options={[
                { value: 'elevenlabs', label: 'ElevenLabs (with Gemini Fallback)' },
                { value: 'gemini-tts', label: 'Gemini Neural TTS' },
                { value: 'browser', label: 'Native Android / Browser TTS' },
              ]}
              onChange={(v) => onUpdateBrain({ ttsProvider: v })}
            />
            <SettingSelectRow<string>
              label="Female Voice"
              value={brain.voiceId}
              options={[
                { value: 'rachel', label: 'Rachel (ElevenLabs)' },
                { value: 'aria', label: 'Aria (ElevenLabs)' },
                { value: 'bella', label: 'Bella (ElevenLabs)' },
                { value: 'Kore', label: 'Kore (Gemini Female)' },
                { value: 'Zephyr', label: 'Zephyr (Gemini Female)' },
              ]}
              onChange={(v) => onUpdateBrain({ voiceId: v })}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SettingSliderRow
              label="Speaking Speed"
              valueLabel={`${settings.voiceSpeed.toFixed(2)}x`}
              value={settings.voiceSpeed}
              min={0.75}
              max={1.4}
              step={0.05}
              onChange={(v) => onUpdateSettings({ voiceSpeed: v })}
            />
            <SettingSliderRow
              label="Voice Pitch"
              valueLabel={settings.voicePitch.toFixed(2)}
              value={settings.voicePitch}
              min={0.85}
              max={1.25}
              step={0.05}
              onChange={(v) => onUpdateSettings({ voicePitch: v })}
            />
            <SettingSliderRow
              label="Voice Volume"
              valueLabel={`${Math.round(settings.voiceVolume * 100)}%`}
              value={settings.voiceVolume}
              min={0.2}
              max={1.0}
              step={0.05}
              onChange={(v) => onUpdateSettings({ voiceVolume: v })}
            />
          </div>
          <SettingToggleRow
            label="Auto-Speak Chat Replies"
            checked={settings.autoSpeakReplies}
            onChange={(v) => onUpdateSettings({ autoSpeakReplies: v })}
          />
        </SettingsSectionCard>
      )}

      {/* 7. Live Talk */}
      {showCategory('core') && (
        <SettingsSectionCard
          index={7}
          title="Live Talk"
          subtitle={`Continuous: ${settings.liveContinuousListening ? 'On' : 'Off'} · Auto Resume: ${settings.liveAutoResume ? 'On' : 'Off'}`}
          icon={Mic}
          onResetSection={() =>
            onUpdateSettings({
              liveContinuousListening: DEFAULT_SETTINGS.liveContinuousListening,
              liveAutoResume: DEFAULT_SETTINGS.liveAutoResume,
              liveInterruptSpeaking: DEFAULT_SETTINGS.liveInterruptSpeaking,
              liveVoiceActivityDetection: DEFAULT_SETTINGS.liveVoiceActivityDetection,
            })
          }
          actionButton={
            <button
              type="button"
              onClick={async () => {
                const ok = await requestMicrophonePermission();
                onNotify(ok ? 'Microphone permission granted.' : 'Microphone permission denied.');
              }}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Test Mic Permission
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingToggleRow
              label="Continuous Listening"
              checked={settings.liveContinuousListening}
              onChange={(v) => onUpdateSettings({ liveContinuousListening: v })}
            />
            <SettingToggleRow
              label="Auto Resume After Speaking"
              checked={settings.liveAutoResume}
              onChange={(v) => onUpdateSettings({ liveAutoResume: v })}
            />
            <SettingToggleRow
              label="Interrupt Sara Button"
              checked={settings.liveInterruptSpeaking}
              onChange={(v) => onUpdateSettings({ liveInterruptSpeaking: v })}
            />
            <SettingToggleRow
              label="Voice Activity Detection"
              checked={settings.liveVoiceActivityDetection}
              onChange={(v) => onUpdateSettings({ liveVoiceActivityDetection: v })}
            />
          </div>
        </SettingsSectionCard>
      )}

      {/* 8. Hey Sara */}
      {showCategory('core') && (
        <SettingsSectionCard
          index={8}
          title="Hey Sara Wake Word"
          subtitle={`${wakeStatus} · Timeout: ${settings.heySaraTimeoutSec}s`}
          icon={Radio}
          onResetSection={() =>
            onUpdateSettings({
              heySaraEnabled: DEFAULT_SETTINGS.heySaraEnabled,
              heySaraSensitivity: DEFAULT_SETTINGS.heySaraSensitivity,
              heySaraTimeoutSec: DEFAULT_SETTINGS.heySaraTimeoutSec,
              heySaraBatterySaver: DEFAULT_SETTINGS.heySaraBatterySaver,
            })
          }
          actionButton={
            <div className="flex gap-2">
              {onTestWakeWord && (
                <button
                  type="button"
                  onClick={onTestWakeWord}
                  className="min-h-[36px] rounded-xl bg-cyan-500 px-3 text-xs font-semibold text-slate-950"
                >
                  Test Wake
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('voiceguard')}
                className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
              >
                Open Hub
              </button>
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingToggleRow
              label='Enable "Hey Sara" Wake Word'
              checked={settings.heySaraEnabled}
              onChange={(v) => onUpdateSettings({ heySaraEnabled: v })}
            />
            <SettingToggleRow
              label="Battery Saving Poll Delay"
              checked={settings.heySaraBatterySaver}
              onChange={(v) => onUpdateSettings({ heySaraBatterySaver: v })}
            />
            <SettingSliderRow
              label="Wake Sensitivity"
              valueLabel={`${Math.round(settings.heySaraSensitivity * 100)}%`}
              value={settings.heySaraSensitivity}
              min={0.3}
              max={1.0}
              step={0.05}
              onChange={(v) => onUpdateSettings({ heySaraSensitivity: v })}
            />
            <SettingSliderRow
              label="Listening Timeout"
              valueLabel={`${settings.heySaraTimeoutSec}s`}
              value={settings.heySaraTimeoutSec}
              min={6}
              max={25}
              step={2}
              onChange={(v) => onUpdateSettings({ heySaraTimeoutSec: v })}
            />
          </div>
        </SettingsSectionCard>
      )}

      {/* 9. Voice Match */}
      {showCategory('core') && (
        <SettingsSectionCard
          index={9}
          title="Voice Match"
          subtitle={voiceProfileEnrolled ? 'Acoustic spectral profile enrolled' : 'Not enrolled yet'}
          icon={Fingerprint}
          onResetSection={() =>
            onUpdateSettings({ voiceMatchEnabled: DEFAULT_SETTINGS.voiceMatchEnabled })
          }
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('voiceguard')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Enroll Voice
            </button>
          }
        >
          <SettingToggleRow
            label="Enable Voice Match Profile"
            description="Local acoustic similarity hint only; sensitive actions still require confirmation"
            checked={settings.voiceMatchEnabled}
            onChange={(v) => onUpdateSettings({ voiceMatchEnabled: v })}
          />
        </SettingsSectionCard>
      )}

      {/* 10. Chat Settings */}
      {showCategory('ai') && (
        <SettingsSectionCard
          index={10}
          title="Chat Settings"
          subtitle={`Language: ${settings.language.toUpperCase()} · Style: ${brain.responseStyle}`}
          icon={MessageSquare}
          onResetSection={() => {
            onUpdateSettings({
              chatPlusMenuEnabled: DEFAULT_SETTINGS.chatPlusMenuEnabled,
              chatAttachmentsEnabled: DEFAULT_SETTINGS.chatAttachmentsEnabled,
              chatActionToolbarEnabled: DEFAULT_SETTINGS.chatActionToolbarEnabled,
              language: DEFAULT_SETTINGS.language,
            });
            onUpdateBrain({
              responseStyle: DEFAULT_BRAIN.responseStyle,
              language: DEFAULT_BRAIN.language,
            });
          }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingSelectRow<LanguagePreference>
              label="Language"
              value={settings.language}
              options={[
                { value: 'bilingual', label: 'English & Hindi' },
                { value: 'en', label: 'English' },
                { value: 'hi', label: 'Hindi' },
              ]}
              onChange={(v) => {
                onUpdateSettings({ language: v });
                onUpdateBrain({ language: v });
              }}
            />
            <SettingSelectRow<ResponseStyle>
              label="Response Length & Style"
              value={brain.responseStyle}
              options={[
                { value: 'concise', label: 'Concise (JARVIS)' },
                { value: 'detailed', label: 'Detailed' },
                { value: 'warm', label: 'Warm Companion' },
              ]}
              onChange={(v) => onUpdateBrain({ responseStyle: v })}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SettingToggleRow
              label="Plus (+) Menu"
              checked={settings.chatPlusMenuEnabled}
              onChange={(v) => onUpdateSettings({ chatPlusMenuEnabled: v })}
            />
            <SettingToggleRow
              label="Attachments & Camera"
              checked={settings.chatAttachmentsEnabled}
              onChange={(v) => onUpdateSettings({ chatAttachmentsEnabled: v })}
            />
            <SettingToggleRow
              label="Message Action Bar"
              checked={settings.chatActionToolbarEnabled}
              onChange={(v) => onUpdateSettings({ chatActionToolbarEnabled: v })}
            />
          </div>
        </SettingsSectionCard>
      )}

      {/* 11. Phone Control */}
      {showCategory('apps') && (
        <SettingsSectionCard
          index={11}
          title="Phone Control"
          subtitle="Hardware torch, dialer, SMS, contacts, camera, and haptics"
          icon={Smartphone}
          onResetSection={() =>
            onUpdateSettings({
              phoneAppsEnabled: true,
              phoneCallsEnabled: true,
              phoneContactsEnabled: true,
              phoneSmsEnabled: true,
              phoneCameraEnabled: true,
              phoneFlashlightEnabled: true,
              hapticsEnabled: true,
            })
          }
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('phone')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Open Phone Hub
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SettingToggleRow
              label="App Launching"
              checked={settings.phoneAppsEnabled}
              onChange={(v) => onUpdateSettings({ phoneAppsEnabled: v })}
            />
            <SettingToggleRow
              label="Calls & Dialer"
              checked={settings.phoneCallsEnabled}
              onChange={(v) => onUpdateSettings({ phoneCallsEnabled: v })}
            />
            <SettingToggleRow
              label="Contacts"
              checked={settings.phoneContactsEnabled}
              onChange={(v) => onUpdateSettings({ phoneContactsEnabled: v })}
            />
            <SettingToggleRow
              label="SMS Composer"
              checked={settings.phoneSmsEnabled}
              onChange={(v) => onUpdateSettings({ phoneSmsEnabled: v })}
            />
            <SettingToggleRow
              label="Camera"
              checked={settings.phoneCameraEnabled}
              onChange={(v) => onUpdateSettings({ phoneCameraEnabled: v })}
            />
            <SettingToggleRow
              label="Flashlight"
              checked={settings.phoneFlashlightEnabled}
              onChange={(v) => onUpdateSettings({ phoneFlashlightEnabled: v })}
            />
            <SettingToggleRow
              label="Haptics"
              checked={settings.hapticsEnabled}
              onChange={(v) => onUpdateSettings({ hapticsEnabled: v })}
            />
          </div>
        </SettingsSectionCard>
      )}

      {/* 12. YouTube Control */}
      {showCategory('apps') && (
        <SettingsSectionCard
          index={12}
          title="YouTube Control"
          subtitle="Search, playback controls, next/prev track, and official Skip Ad assistance"
          icon={Youtube}
          onResetSection={() =>
            onUpdateSettings({
              youtubeSearchEnabled: true,
              youtubePlaybackControls: true,
              youtubeNextPrevEnabled: true,
              youtubeOfficialSkipAd: true,
            })
          }
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('apps')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Open Hub
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingToggleRow
              label="Search Videos & Songs"
              checked={settings.youtubeSearchEnabled}
              onChange={(v) => onUpdateSettings({ youtubeSearchEnabled: v })}
            />
            <SettingToggleRow
              label="Playback Controls (Play/Pause)"
              checked={settings.youtubePlaybackControls}
              onChange={(v) => onUpdateSettings({ youtubePlaybackControls: v })}
            />
            <SettingToggleRow
              label="Next & Previous"
              checked={settings.youtubeNextPrevEnabled}
              onChange={(v) => onUpdateSettings({ youtubeNextPrevEnabled: v })}
            />
            <SettingToggleRow
              label="Official Skip Ad Button Support"
              checked={settings.youtubeOfficialSkipAd}
              onChange={(v) => onUpdateSettings({ youtubeOfficialSkipAd: v })}
            />
          </div>
        </SettingsSectionCard>
      )}

      {/* 13. Instagram Control */}
      {showCategory('apps') && (
        <SettingsSectionCard
          index={13}
          title="Instagram Control"
          subtitle="Reels navigation, search, and explicit Android Accessibility approval"
          icon={Instagram}
          onResetSection={() =>
            onUpdateSettings({
              instagramReelsEnabled: true,
              instagramScrollEnabled: true,
              instagramSearchEnabled: true,
              instagramAccessibilityApproved: false,
            })
          }
          actionButton={
            <button
              type="button"
              onClick={async () => {
                const ok = await openAndroidSettings('accessibility');
                if (!ok) onNotify('Android Accessibility settings open directly on Android APK.');
              }}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Accessibility
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingToggleRow
              label="Reels Navigation"
              checked={settings.instagramReelsEnabled}
              onChange={(v) => onUpdateSettings({ instagramReelsEnabled: v })}
            />
            <SettingToggleRow
              label="Scroll to Next Reel"
              checked={settings.instagramScrollEnabled}
              onChange={(v) => onUpdateSettings({ instagramScrollEnabled: v })}
            />
            <SettingToggleRow
              label="Search Accounts & Topics"
              checked={settings.instagramSearchEnabled}
              onChange={(v) => onUpdateSettings({ instagramSearchEnabled: v })}
            />
            <SettingToggleRow
              label="Accessibility Permission Approved"
              checked={settings.instagramAccessibilityApproved}
              onChange={(v) => onUpdateSettings({ instagramAccessibilityApproved: v })}
            />
          </div>
        </SettingsSectionCard>
      )}

      {/* 14. WhatsApp Assistant */}
      {showCategory('apps') && (
        <SettingsSectionCard
          index={14}
          title="WhatsApp Assistant"
          subtitle="Draft confirmation bridge, message summary & quick replies"
          icon={MessageCircle}
          onResetSection={() => onUpdateSettings({ phoneWhatsappEnabled: true })}
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('apps')}
              className="min-h-[36px] rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-200"
            >
              Open WhatsApp Hub
            </button>
          }
        >
          <SettingToggleRow
            label="WhatsApp Message Bridge"
            description="Require explicit confirmation before launching WhatsApp with a draft"
            checked={settings.phoneWhatsappEnabled}
            onChange={(v) => onUpdateSettings({ phoneWhatsappEnabled: v })}
          />
        </SettingsSectionCard>
      )}

      {/* 15. OTP Shield */}
      {showCategory('security') && (
        <SettingsSectionCard
          index={15}
          title="OTP Shield"
          subtitle="Local-only OTP detection, auto-masking, and zero AI leakage boundary"
          icon={ShieldCheck}
          onResetSection={() => onNotify('Configure retention & PIN rules inside OTP Shield.')}
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('otp')}
              className="min-h-[36px] rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-200"
            >
              Configure OTP Shield
            </button>
          }
        >
          <p className="text-xs text-slate-600 dark:text-slate-300">
            OTP codes are stripped automatically from prompts, Screen AI captures, and uploaded files before any cloud AI call. Manage SMS/Notification listeners in OTP Shield.
          </p>
        </SettingsSectionCard>
      )}

      {/* 16. Memories */}
      {showCategory('intelligence') && (
        <div id="settings-memories-section">
          <SettingsSectionCard
            index={16}
            title="Memories"
            subtitle="Manage saved preferences, personal details, instructions, summaries, and routines"
            icon={Database}
            onResetSection={() =>
              onUpdateSettings({
                autoLearnPreferences: DEFAULT_SETTINGS.autoLearnPreferences,
                autoSummarizeChats: DEFAULT_SETTINGS.autoSummarizeChats,
                requirePersonalApproval: DEFAULT_SETTINGS.requirePersonalApproval,
              })
            }
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <SettingToggleRow
                label="Auto Memory Suggestions"
                checked={settings.autoLearnPreferences}
                onChange={(v) => onUpdateSettings({ autoLearnPreferences: v })}
              />
              <SettingToggleRow
                label="Auto Summarize Chats"
                checked={settings.autoSummarizeChats}
                onChange={(v) => onUpdateSettings({ autoSummarizeChats: v })}
              />
              <SettingToggleRow
                label="Require Approval"
                checked={settings.requirePersonalApproval}
                onChange={(v) => onUpdateSettings({ requirePersonalApproval: v })}
              />
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80">
              <MemoriesScreen
                embedded
                memories={memories}
                onAddMemory={onAddMemory}
                onUpdateMemory={onUpdateMemory}
                onDeleteMemory={onDeleteMemory}
                onClearAllMemories={onClearAllMemories}
                onSummarizeLatestChat={onSummarizeLatestChat}
                isSummarizing={isSummarizing}
              />
            </div>
          </SettingsSectionCard>
        </div>
      )}

      {/* 17. Offline AI */}
      {showCategory('ai') && (
        <SettingsSectionCard
          index={17}
          title="Offline AI"
          subtitle={
            isOffline
              ? 'Offline Engine Active — Local commands, timers & saved files ready'
              : 'Online — Auto-switches to Offline Engine when connection drops'
          }
          icon={WifiOff}
          onResetSection={() =>
            onUpdateSettings({
              offlineModeForced: DEFAULT_SETTINGS.offlineModeForced,
              offlineAutoSwitch: DEFAULT_SETTINGS.offlineAutoSwitch,
            })
          }
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('voiceguard')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Open Offline Hub
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingToggleRow
              label="Auto-Switch on Connection Loss"
              checked={settings.offlineAutoSwitch}
              onChange={(v) => onUpdateSettings({ offlineAutoSwitch: v })}
            />
            <SettingToggleRow
              label="Force Offline Mode"
              description="Gemini, Grok, and ElevenLabs cloud APIs are paused when forced offline"
              checked={settings.offlineModeForced}
              onChange={(v) => onUpdateSettings({ offlineModeForced: v })}
            />
          </div>
        </SettingsSectionCard>
      )}

      {/* 18. Screen AI */}
      {showCategory('intelligence') && (
        <SettingsSectionCard
          index={18}
          title="Screen AI"
          subtitle={`Consent: ${settings.screenAiConsentGranted ? 'Granted' : 'Required'} · Auto OCR: ${settings.screenAiAutoOcr ? 'On' : 'Off'}`}
          icon={MonitorUp}
          onResetSection={() =>
            onUpdateSettings({
              screenAiConsentGranted: false,
              screenAiAutoOcr: true,
            })
          }
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('screenai')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Open Screen AI
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingToggleRow
              label="Allow Screen Capture Consent"
              checked={settings.screenAiConsentGranted}
              onChange={(v) => onUpdateSettings({ screenAiConsentGranted: v })}
            />
            <SettingToggleRow
              label="Extract OCR & UI Guidance"
              checked={settings.screenAiAutoOcr}
              onChange={(v) => onUpdateSettings({ screenAiAutoOcr: v })}
            />
          </div>
        </SettingsSectionCard>
      )}

      {/* 19. Files Assistant */}
      {showCategory('intelligence') && (
        <SettingsSectionCard
          index={19}
          title="Files Assistant"
          subtitle={`Saved history limit: ${settings.filesHistoryLimit} documents`}
          icon={FileText}
          onResetSection={() =>
            onUpdateSettings({ filesHistoryLimit: DEFAULT_SETTINGS.filesHistoryLimit })
          }
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('files')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Open Files AI
            </button>
          }
        >
          <SettingSliderRow
            label="Max Saved Files History"
            valueLabel={`${settings.filesHistoryLimit} items`}
            value={settings.filesHistoryLimit}
            min={5}
            max={50}
            step={5}
            onChange={(v) => onUpdateSettings({ filesHistoryLimit: v })}
          />
        </SettingsSectionCard>
      )}

      {/* 20. Smart Planner */}
      {showCategory('intelligence') && (
        <SettingsSectionCard
          index={20}
          title="Smart Planner"
          subtitle="Goal breakdown, priorities, dependencies, and reminders"
          icon={ListChecks}
          onResetSection={() => onNotify('Manage saved plans inside Smart Task Planner.')}
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Open Task Planner
            </button>
          }
        >
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Break down complex study plans, daily work schedules, or multi-step checklists with realistic durations and priority ordering.
          </p>
        </SettingsSectionCard>
      )}

      {/* 21. Daily Briefing */}
      {showCategory('intelligence') && (
        <SettingsSectionCard
          index={21}
          title="Daily Briefing"
          subtitle={`Schedule: ${settings.briefingTime} · Weather & Task Digest`}
          icon={CalendarClock}
          onResetSection={() =>
            onUpdateSettings({
              briefingEnabled: DEFAULT_SETTINGS.briefingEnabled,
              briefingTime: DEFAULT_SETTINGS.briefingTime,
              briefingWeather: DEFAULT_SETTINGS.briefingWeather,
              briefingTasks: DEFAULT_SETTINGS.briefingTasks,
              briefingReminders: DEFAULT_SETTINGS.briefingReminders,
              briefingNotificationsAloud: DEFAULT_SETTINGS.briefingNotificationsAloud,
            })
          }
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('briefing')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Open Briefing
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingToggleRow
              label="Enable Daily Briefing"
              checked={settings.briefingEnabled}
              onChange={(v) => onUpdateSettings({ briefingEnabled: v })}
            />
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/50 px-4 py-3">
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Morning Briefing Time
              </span>
              <input
                type="time"
                value={settings.briefingTime}
                onChange={(e) => onUpdateSettings({ briefingTime: e.target.value })}
                className="min-h-[36px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-mono-tech text-slate-900 dark:text-white"
              />
            </div>
            <SettingToggleRow
              label="Include Live Weather"
              checked={settings.briefingWeather}
              onChange={(v) => onUpdateSettings({ briefingWeather: v })}
            />
            <SettingToggleRow
              label="Include Tasks & Reminders"
              checked={settings.briefingTasks && settings.briefingReminders}
              onChange={(v) => onUpdateSettings({ briefingTasks: v, briefingReminders: v })}
            />
          </div>
          <SettingToggleRow
            label="Read Private Notifications Aloud"
            description="Disabled by default to prevent sensitive alerts from being spoken out loud"
            checked={settings.briefingNotificationsAloud}
            onChange={(v) => onUpdateSettings({ briefingNotificationsAloud: v })}
          />
        </SettingsSectionCard>
      )}

      {/* 22. Automation */}
      {showCategory('apps') && (
        <SettingsSectionCard
          index={22}
          title="Automation"
          subtitle="Create routines, manage execution history, or trigger Emergency Stop"
          icon={Workflow}
          onResetSection={() =>
            onNotify('Automation routines remain preserved; manage them in Automation Hub.')
          }
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('automation')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Open Automation
            </button>
          }
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Create and edit multi-step workflows, inspect execution history, or stop all active automations from the Automation dashboard.
          </p>
        </SettingsSectionCard>
      )}

      {/* 23. Security */}
      {showCategory('security') && (
        <SettingsSectionCard
          index={23}
          title="Security"
          subtitle="Permissions, action logs, Emergency Stop, and confirmation rules"
          icon={Shield}
          onResetSection={() =>
            onUpdateSettings({
              requireSensitiveConfirmation: DEFAULT_SETTINGS.requireSensitiveConfirmation,
            })
          }
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('security')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Security Center
            </button>
          }
        >
          <SettingToggleRow
            label="Require Confirmation Before Sensitive Actions"
            description="Always prompt before calls, SMS, WhatsApp dispatch, or Instagram account actions"
            checked={settings.requireSensitiveConfirmation}
            onChange={(v) => onUpdateSettings({ requireSensitiveConfirmation: v })}
          />
        </SettingsSectionCard>
      )}

      {/* 24. Notifications */}
      {showCategory('security') && (
        <SettingsSectionCard
          index={24}
          title="Notifications"
          subtitle="Timer alerts, briefing notifications, and system banners"
          icon={Bell}
          onResetSection={() =>
            onUpdateSettings({ notificationsEnabled: DEFAULT_SETTINGS.notificationsEnabled })
          }
          actionButton={
            <button
              type="button"
              onClick={async () => {
                await sendLocalNotification('SARA AI Notification Test', 'Timer and reminder alerts are active.');
                onNotify('Notification check dispatched.');
              }}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
            >
              Test Alert
            </button>
          }
        >
          <SettingToggleRow
            label="Enable Timer & Assistant Notifications"
            checked={settings.notificationsEnabled}
            onChange={(v) => onUpdateSettings({ notificationsEnabled: v })}
          />
        </SettingsSectionCard>
      )}

      {/* 25. Privacy */}
      {showCategory('security') && (
        <SettingsSectionCard
          index={25}
          title="Privacy"
          subtitle="Encrypted voice template storage, log masking, and local reset"
          icon={Lock}
          onResetSection={() =>
            onUpdateSettings({
              privacyMaskSensitiveLogs: DEFAULT_SETTINGS.privacyMaskSensitiveLogs,
              privacyClearTempOnExit: DEFAULT_SETTINGS.privacyClearTempOnExit,
            })
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingToggleRow
              label="Mask Sensitive Data in Logs"
              checked={settings.privacyMaskSensitiveLogs}
              onChange={(v) => onUpdateSettings({ privacyMaskSensitiveLogs: v })}
            />
            <SettingToggleRow
              label="Clear Temporary Screen Captures on Exit"
              checked={settings.privacyClearTempOnExit}
              onChange={(v) => onUpdateSettings({ privacyClearTempOnExit: v })}
            />
          </div>
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClearAllData}
              className="min-h-[40px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20"
            >
              Reset All Local & Encrypted Data
            </button>
          </div>
        </SettingsSectionCard>
      )}

      {/* 26. About Sara */}
      {showCategory('core') && (
        <SettingsSectionCard
          index={26}
          title="About Sara"
          subtitle="SARA AI · Package ID: com.krishna.sara.assistant"
          icon={Info}
          onResetSection={() => setApkGuideOpen(false)}
          actionButton={
            <button
              type="button"
              onClick={() => setApkGuideOpen((v) => !v)}
              className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-300"
            >
              <Terminal className="h-3.5 w-3.5" />
              {apkGuideOpen ? 'Hide APK Guide' : 'Android APK Guide'}
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5">
              <div className="text-slate-500">Application</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">SARA AI</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5">
              <div className="text-slate-500">Android Package ID</div>
              <div className="mt-1 font-mono-tech text-cyan-600 dark:text-cyan-300 truncate">
                com.krishna.sara.assistant
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5">
              <div className="text-slate-500">Architecture</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                React + Capacitor + Backend AI Proxy
              </div>
            </div>
          </div>

          {apkGuideOpen && (
            <pre className="overflow-x-auto rounded-2xl bg-slate-950 p-4 font-mono-tech text-[11px] text-cyan-200 leading-relaxed">
{`npm install
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk`}
            </pre>
          )}
        </SettingsSectionCard>
      )}

      {/* 27. Personalization, Backup, Accessibility & Diagnostics */}
      {showCategory('core') && (
        <SettingsSectionCard
          index={27}
          title="Upgrade 2.0 Centers, Backup & Diagnostics"
          subtitle="Full JSON backup/restore, Personalization Center, Usage Analytics, Help & Crash Logs"
          icon={Database}
          onResetSection={() =>
            onUpdateSettings({
              highContrastMode: DEFAULT_SETTINGS.highContrastMode,
              screenReaderHints: DEFAULT_SETTINGS.screenReaderHints,
              diagnosticsOptIn: DEFAULT_SETTINGS.diagnosticsOptIn,
              crashReportingOptIn: DEFAULT_SETTINGS.crashReportingOptIn,
            })
          }
        >
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('personalize')}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 py-2.5 font-semibold text-cyan-700 dark:text-cyan-200"
            >
              <Palette className="h-3.5 w-3.5" /> Personalization
            </button>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-500/10 py-2.5 font-semibold text-blue-700 dark:text-blue-200"
            >
              <Activity className="h-3.5 w-3.5" /> AI Analytics
            </button>
            <button
              type="button"
              onClick={() => onNavigate('help')}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/10 py-2.5 font-semibold text-violet-700 dark:text-violet-200"
            >
              <HelpCircle className="h-3.5 w-3.5" /> Help Center
            </button>
            <button
              type="button"
              onClick={onReplayOnboarding}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 py-2.5 font-semibold text-emerald-700 dark:text-emerald-200"
            >
              <Sparkles className="h-3.5 w-3.5" /> Walkthrough
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingToggleRow
              label="High-Contrast Accessibility Mode"
              checked={settings.highContrastMode}
              onChange={(v) => onUpdateSettings({ highContrastMode: v })}
            />
            <SettingToggleRow
              label="Screen-Reader & Keyboard Focus Hints"
              checked={settings.screenReaderHints}
              onChange={(v) => onUpdateSettings({ screenReaderHints: v })}
            />
            <SettingToggleRow
              label="Local Diagnostics Logging (Opt-in)"
              checked={settings.diagnosticsOptIn}
              onChange={(v) => onUpdateSettings({ diagnosticsOptIn: v })}
            />
            <SettingToggleRow
              label="Local Crash Reporting (Opt-in)"
              checked={settings.crashReportingOptIn}
              onChange={(v) => onUpdateSettings({ crashReportingOptIn: v })}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800/80 pt-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onExportFullBackup()}
                className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <Download className="h-3.5 w-3.5" /> Export Full Backup (JSON)
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <Upload className="h-3.5 w-3.5" /> Restore Backup
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept="application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onImportFullBackup(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>

            <button
              type="button"
              onClick={() => setDiagOpen((v) => !v)}
              className="rounded-xl border border-slate-700 px-3 py-2 text-xs text-slate-300"
            >
              {diagOpen ? 'Hide' : 'View'} Diagnostics ({diagnostics.length})
            </button>
          </div>

          {diagOpen && (
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-3 text-xs">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold text-slate-300">
                  Local Diagnostic & Crash Log ({diagnostics.length})
                </span>
                {diagnostics.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void onClearDiagnostics()}
                    className="text-[11px] text-rose-400 hover:underline"
                  >
                    Clear Logs
                  </button>
                )}
              </div>
              {diagnostics.length === 0 ? (
                <p className="text-slate-500">No crashes or diagnostic warnings recorded.</p>
              ) : (
                <div className="max-h-48 space-y-1.5 overflow-y-auto font-mono text-[11px]">
                  {diagnostics.map((d) => (
                    <div key={d.id} className="rounded bg-slate-900 p-2 text-slate-300">
                      <span className="text-cyan-400">[{d.level.toUpperCase()}]</span> {d.area}:{' '}
                      {d.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </SettingsSectionCard>
      )}

      {/* 28. Smart Touch Control */}
      {showCategory('apps') && (
        <SettingsSectionCard
          index={28}
          title="Smart Touch Control"
          subtitle="Let Sara interact with your screen with your permission."
          icon={Hand}
          onResetSection={() => {
            onUpdateSettings({
              smartTouchEnabled: DEFAULT_SETTINGS.smartTouchEnabled,
              smartTouchRequireConfirmForSkipAd: DEFAULT_SETTINGS.smartTouchRequireConfirmForSkipAd,
            });
            void onStopTouchControl();
          }}
          actionButton={
            <button
              type="button"
              onClick={() => onNavigate('touch')}
              className="min-h-[36px] rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200 whitespace-nowrap"
            >
              Open Touch Dashboard
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SettingToggleRow
              label="Enable Smart Touch"
              description="Allows permission-gated taps, scrolls, back navigation, and OCR checks"
              checked={settings.smartTouchEnabled}
              onChange={(v) => {
                onUpdateSettings({ smartTouchEnabled: v });
                if (!v) void onStopTouchControl();
              }}
            />
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/50 px-4 py-3">
              <div>
                <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Accessibility Permission Status
                </div>
                <div
                  className={`text-xs font-semibold ${
                    touchState.permissionGranted
                      ? 'text-emerald-600 dark:text-emerald-300'
                      : 'text-amber-600 dark:text-amber-300'
                  }`}
                >
                  {touchState.permissionGranted ? 'Granted' : 'Not Granted'} · State:{' '}
                  {touchState.controlState.replace('_', ' ')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onOpenTouchAccessibilitySettings()}
                className="min-h-[36px] rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-400 whitespace-nowrap"
              >
                Grant Access
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={!settings.smartTouchEnabled}
              onClick={() => void onStartTouchControl()}
              className="min-h-[40px] rounded-xl bg-emerald-600 dark:bg-emerald-500 px-3.5 text-xs font-semibold text-white dark:text-slate-950 disabled:opacity-40 whitespace-nowrap"
            >
              Start Screen Control
            </button>
            <button
              type="button"
              onClick={() =>
                void (touchState.controlState === 'paused'
                  ? onResumeTouchControl()
                  : onPauseTouchControl())
              }
              className="min-h-[40px] rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 text-xs font-semibold text-amber-800 dark:text-amber-200 whitespace-nowrap"
            >
              {touchState.controlState === 'paused'
                ? 'Resume Screen Control'
                : 'Pause Screen Control'}
            </button>
            <button
              type="button"
              onClick={() => void onStopTouchControl()}
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              Stop Screen Control
            </button>
            <button
              type="button"
              onClick={() => onNavigate('touch')}
              className="min-h-[40px] rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 whitespace-nowrap"
            >
              Screen Interaction History ({touchLogCount})
            </button>
            <button
              type="button"
              onClick={() => void onEmergencyStopTouch()}
              className="ml-auto min-h-[40px] rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
            >
              Emergency Stop
            </button>
          </div>
        </SettingsSectionCard>
      )}
    </div>
  );
};
