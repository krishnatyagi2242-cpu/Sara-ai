import React from 'react';
import { ArrowLeft, Palette, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import {
  AccentColorId,
  BrainConfig,
  LanguagePreference,
  OrbColorPreset,
  OrbSizePreset,
  SaraSettings,
  ScreenId,
  ThemeId,
  TtsProviderId,
} from '../types/sara';
import { DEFAULT_BRAIN, DEFAULT_SETTINGS } from '../services/storage';
import { voiceEngine } from '../services/voiceEngine';

interface PersonalizationScreenProps {
  settings: SaraSettings;
  brain: BrainConfig;
  onUpdateSettings: (next: SaraSettings) => void;
  onUpdateBrain: (next: BrainConfig) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const SHORTCUT_CANDIDATES: Array<{ id: ScreenId; label: string }> = [
  { id: 'research', label: 'Web Research' },
  { id: 'vision', label: 'Camera Vision' },
  { id: 'translator', label: 'Translator' },
  { id: 'knowledge', label: 'Knowledge Base' },
  { id: 'agents', label: 'Multi-Agent' },
  { id: 'notes', label: 'Quick Notes' },
  { id: 'qr', label: 'QR Scanner' },
  { id: 'planner', label: 'Smart Planner' },
  { id: 'briefing', label: 'Daily Briefing' },
  { id: 'notifications_center', label: 'Notifications' },
  { id: 'analytics', label: 'Analytics' },
];

export const PersonalizationScreen: React.FC<PersonalizationScreenProps> = ({
  settings,
  brain,
  onUpdateSettings,
  onUpdateBrain,
  onBack,
  onToast,
}) => {
  const toggleShortcut = (id: ScreenId) => {
    const exists = settings.customShortcuts.includes(id);
    let next: ScreenId[];
    if (exists) {
      next = settings.customShortcuts.filter((s) => s !== id);
    } else {
      next = [...settings.customShortcuts.slice(0, 3), id];
    }
    onUpdateSettings({ ...settings, customShortcuts: next });
  };

  const handleResetDefaults = () => {
    onUpdateSettings({
      ...settings,
      formalityMode: DEFAULT_SETTINGS.formalityMode,
      answerLength: DEFAULT_SETTINGS.answerLength,
      hinglishPreferred: DEFAULT_SETTINGS.hinglishPreferred,
      greetingStyle: DEFAULT_SETTINGS.greetingStyle,
      orbColor: DEFAULT_SETTINGS.orbColor,
      orbSize: DEFAULT_SETTINGS.orbSize,
      orbGlowIntensity: DEFAULT_SETTINGS.orbGlowIntensity,
      orbAnimationSpeed: DEFAULT_SETTINGS.orbAnimationSpeed,
      themeMode: DEFAULT_SETTINGS.themeMode,
      theme: DEFAULT_SETTINGS.theme,
      accentColor: DEFAULT_SETTINGS.accentColor,
      animationsEnabled: DEFAULT_SETTINGS.animationsEnabled,
      glassmorphism: DEFAULT_SETTINGS.glassmorphism,
      rgbEffects: DEFAULT_SETTINGS.rgbEffects,
      voiceSpeed: DEFAULT_SETTINGS.voiceSpeed,
      voicePitch: DEFAULT_SETTINGS.voicePitch,
      voiceVolume: DEFAULT_SETTINGS.voiceVolume,
      customShortcuts: DEFAULT_SETTINGS.customShortcuts,
      highContrastMode: DEFAULT_SETTINGS.highContrastMode,
      screenReaderHints: DEFAULT_SETTINGS.screenReaderHints,
    });
    onUpdateBrain({
      ...brain,
      voiceId: DEFAULT_BRAIN.voiceId,
      ttsProvider: DEFAULT_BRAIN.ttsProvider,
      responseStyle: DEFAULT_BRAIN.responseStyle,
      language: DEFAULT_BRAIN.language,
    });
    onToast('Personalization preferences reset to default.');
  };

  const handleTestVoice = () => {
    voiceEngine.unlockAudio();
    const sample =
      settings.language === 'en'
        ? `Hey ${settings.userName}, your personalized voice preset is ready.`
        : `नमस्ते ${settings.userName}, आपकी आवाज़ और स्टाइल सेटिंग तैयार है।`;
    void voiceEngine.speak({
      text: sample,
      provider: brain.ttsProvider,
      voice: brain.voiceId,
      language: settings.language,
      speed: settings.voiceSpeed,
      pitch: settings.voicePitch,
      volume: settings.voiceVolume,
      muted: false,
    });
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-4 md:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/60 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-lg font-semibold text-white">Advanced Personalization Center</h1>
            <p className="text-xs text-slate-400">
              Tone, answer length, Hinglish/Hindi/English, voice presets, orb style, theme & shortcuts
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleResetDefaults}
          className="flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset to Default
        </button>
      </div>

      <div className="space-y-4">
        {/* Conversation Personality & Language */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-cyan-300">
            <Sparkles className="h-4 w-4" /> Conversation Style & Language
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs">
              <span className="mb-1 block text-slate-400">Conversation Tone</span>
              <select
                value={settings.formalityMode}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    formalityMode: e.target.value as SaraSettings['formalityMode'],
                  })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="friendly">Friendly & Warm</option>
                <option value="balanced">Balanced Natural</option>
                <option value="formal">Formal & Professional</option>
              </select>
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-slate-400">Answer Length</span>
              <select
                value={settings.answerLength}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    answerLength: e.target.value as SaraSettings['answerLength'],
                  })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="short">Short & Direct</option>
                <option value="balanced">Balanced</option>
                <option value="detailed">Detailed Explanations</option>
              </select>
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-slate-400">Primary Language</span>
              <select
                value={settings.language}
                onChange={(e) => {
                  const lang = e.target.value as LanguagePreference;
                  onUpdateSettings({ ...settings, language: lang });
                  onUpdateBrain({ ...brain, language: lang });
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="bilingual">Hindi + English (Auto)</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="en">English</option>
              </select>
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-slate-400">Greeting Style</span>
              <select
                value={settings.greetingStyle}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    greetingStyle: e.target.value as SaraSettings['greetingStyle'],
                  })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="warm">Warm Personal</option>
                <option value="crisp">Crisp Minimal</option>
                <option value="motivational">Motivational</option>
              </select>
            </label>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
            <span className="text-slate-200">Prefer Natural Hinglish (conversational Hindi in Latin script)</span>
            <input
              type="checkbox"
              checked={settings.hinglishPreferred}
              onChange={(e) =>
                onUpdateSettings({ ...settings, hinglishPreferred: e.target.checked })
              }
              className="h-4 w-4 accent-cyan-400"
            />
          </label>
        </section>

        {/* Voice Presets */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-cyan-300">
              <Volume2 className="h-4 w-4" /> Voice Presets
            </div>
            <button
              type="button"
              onClick={handleTestVoice}
              className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1 text-xs text-cyan-200"
            >
              Preview Voice
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs">
              <span className="mb-1 block text-slate-400">TTS Engine</span>
              <select
                value={brain.ttsProvider}
                onChange={(e) =>
                  onUpdateBrain({ ...brain, ttsProvider: e.target.value as TtsProviderId })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="elevenlabs">ElevenLabs Voice AI</option>
                <option value="gemini-tts">Gemini Native Audio</option>
                <option value="browser">Device Native Voice</option>
              </select>
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-slate-400">Voice Preset</span>
              <select
                value={brain.voiceId}
                onChange={(e) => onUpdateBrain({ ...brain, voiceId: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="rachel">Rachel (Warm Expressive)</option>
                <option value="bella">Bella (Gentle Clear)</option>
                <option value="kore">Kore (Gemini Warm)</option>
                <option value="zephyr">Zephyr (Gemini Crisp)</option>
                <option value="adam">Adam (Calm Deep)</option>
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <label>
              <span className="text-slate-400">Speed ({settings.voiceSpeed.toFixed(2)}x)</span>
              <input
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={settings.voiceSpeed}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, voiceSpeed: Number(e.target.value) })
                }
                className="mt-1 w-full accent-cyan-400"
              />
            </label>
            <label>
              <span className="text-slate-400">Pitch ({settings.voicePitch.toFixed(2)})</span>
              <input
                type="range"
                min={0.75}
                max={1.3}
                step={0.05}
                value={settings.voicePitch}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, voicePitch: Number(e.target.value) })
                }
                className="mt-1 w-full accent-cyan-400"
              />
            </label>
            <label>
              <span className="text-slate-400">Volume ({Math.round(settings.voiceVolume * 100)}%)</span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={settings.voiceVolume}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, voiceVolume: Number(e.target.value) })
                }
                className="mt-1 w-full accent-cyan-400"
              />
            </label>
          </div>
        </section>

        {/* Orb & Visual Theme */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-cyan-300">
            <Palette className="h-4 w-4" /> Orb Customization & Theme
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <label>
              <span className="mb-1 block text-slate-400">Orb Preset</span>
              <select
                value={settings.orbColor}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, orbColor: e.target.value as OrbColorPreset })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="fire-energy">Fire Energy</option>
                <option value="blue-energy">Electric Blue</option>
                <option value="purple-galaxy">Violet Galaxy</option>
                <option value="rgb-rainbow">RGB Plasma</option>
                <option value="white-plasma">White Plasma</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-slate-400">Orb Size</span>
              <select
                value={settings.orbSize}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, orbSize: e.target.value as OrbSizePreset })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="compact">Compact</option>
                <option value="standard">Standard</option>
                <option value="large">Large</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-slate-400">Theme Surface</span>
              <select
                value={settings.theme}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, theme: e.target.value as ThemeId })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="obsidian-cyan">Obsidian Cyan</option>
                <option value="deep-navy-electric">Midnight Electric</option>
                <option value="ultraviolet-pulse">Ultraviolet Pulse</option>
                <option value="stealth-graphite">Stealth Graphite</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-slate-400">Accent Color</span>
              <select
                value={settings.accentColor}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, accentColor: e.target.value as AccentColorId })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="cyan-core">Cyan Core</option>
                <option value="electric-blue">Electric Blue</option>
                <option value="violet-pulse">Violet Pulse</option>
                <option value="emerald-matrix">Emerald Matrix</option>
              </select>
            </label>
          </div>

          <div className="grid gap-2 sm:grid-cols-3 text-xs">
            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <span className="text-slate-200">Smooth Animations</span>
              <input
                type="checkbox"
                checked={settings.animationsEnabled}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, animationsEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <span className="text-slate-200">High Contrast Accessibility</span>
              <input
                type="checkbox"
                checked={settings.highContrastMode}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, highContrastMode: e.target.checked })
                }
                className="h-4 w-4 accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <span className="text-slate-200">Screen-Reader Hints</span>
              <input
                type="checkbox"
                checked={settings.screenReaderHints}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, screenReaderHints: e.target.checked })
                }
                className="h-4 w-4 accent-cyan-400"
              />
            </label>
          </div>
        </section>

        {/* Custom Shortcuts */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-cyan-300">
            Custom Quick Shortcuts (Select up to 4)
          </h2>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4 text-xs">
            {SHORTCUT_CANDIDATES.map((item) => {
              const active = settings.customShortcuts.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleShortcut(item.id)}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
