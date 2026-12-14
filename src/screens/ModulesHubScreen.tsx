import React from 'react';
import {
  Activity,
  ArrowLeft,
  BellRing,
  BookOpen,
  Bot,
  Camera,
  ClipboardList,
  Globe,
  Hand,
  HelpCircle,
  Languages,
  Palette,
  Puzzle,
  QrCode,
} from 'lucide-react';
import { ScreenId } from '../types/sara';

interface ModulesHubScreenProps {
  customShortcuts: ScreenId[];
  onNavigate: (screen: ScreenId) => void;
  onBack: () => void;
}

const MODULE_GROUPS: Array<{
  title: string;
  items: Array<{
    id: ScreenId;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }>;
}> = [
  {
    title: 'Research, Vision & Language',
    items: [
      {
        id: 'research',
        title: 'Smart Web Search & Research',
        description: 'Multi-source citations, verified vs uncertain claims & KB save.',
        icon: Globe,
        accent: 'text-cyan-300 bg-cyan-500/15',
      },
      {
        id: 'vision',
        title: 'Camera Vision AI',
        description: 'Capture or upload photos for OCR, diagrams & image Q&A.',
        icon: Camera,
        accent: 'text-blue-300 bg-blue-500/15',
      },
      {
        id: 'translator',
        title: 'Universal Translator',
        description: 'Text, voice & conversation mode with pronunciation + TTS.',
        icon: Languages,
        accent: 'text-violet-300 bg-violet-500/15',
      },
      {
        id: 'knowledge',
        title: 'Personal Knowledge Base',
        description: 'Searchable notes, research summaries & cited Q&A.',
        icon: BookOpen,
        accent: 'text-emerald-300 bg-emerald-500/15',
      },
    ],
  },
  {
    title: 'Productivity, Notes & Safety Scanning',
    items: [
      {
        id: 'notes',
        title: 'Clipboard & Quick Notes',
        description: 'Explicit clipboard import with credential guard, pin & reminders.',
        icon: ClipboardList,
        accent: 'text-amber-300 bg-amber-500/15',
      },
      {
        id: 'notifications_center',
        title: 'Smart Notification Center',
        description: 'App grouping, reminder highlights & strict OTP masking.',
        icon: BellRing,
        accent: 'text-rose-300 bg-rose-500/15',
      },
      {
        id: 'qr',
        title: 'QR & Barcode Assistant',
        description: 'Live scan with phishing URL preview before opening any link.',
        icon: QrCode,
        accent: 'text-cyan-300 bg-cyan-500/15',
      },
    ],
  },
  {
    title: 'Agents, Skills & System Intelligence',
    items: [
      {
        id: 'agents',
        title: 'Multi-Agent Workspace',
        description: '8 specialized agents with progress, cancel & approval gates.',
        icon: Bot,
        accent: 'text-violet-300 bg-violet-500/15',
      },
      {
        id: 'touch',
        title: 'Smart Touch Control',
        description: 'Permission-gated Android taps, scrolls, OCR checks & Skip Ad safety.',
        icon: Hand,
        accent: 'text-cyan-300 bg-cyan-500/15',
      },
      {
        id: 'skills',
        title: 'Skills & Extensions',
        description: 'Toggle skills & validate safe declarative JSON extensions.',
        icon: Puzzle,
        accent: 'text-emerald-300 bg-emerald-500/15',
      },
      {
        id: 'analytics',
        title: 'AI Usage & Performance',
        description: 'Real Gemini, Groq & ElevenLabs request/latency telemetry.',
        icon: Activity,
        accent: 'text-blue-300 bg-blue-500/15',
      },
      {
        id: 'personalize',
        title: 'Personalization Center',
        description: 'Tone, answer length, Hinglish, voice, orb & shortcuts.',
        icon: Palette,
        accent: 'text-amber-300 bg-amber-500/15',
      },
      {
        id: 'help',
        title: 'Help Center & Guides',
        description: 'Interactive tutorials, Android widgets & troubleshooting.',
        icon: HelpCircle,
        accent: 'text-cyan-300 bg-cyan-500/15',
      },
    ],
  },
];

export const ModulesHubScreen: React.FC<ModulesHubScreenProps> = ({
  customShortcuts,
  onNavigate,
  onBack,
}) => {
  const allItems = MODULE_GROUPS.flatMap((g) => g.items);
  const pinnedItems = customShortcuts
    .map((id) => allItems.find((i) => i.id === id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-4 md:px-6">
      <div className="mb-4 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/60 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-lg font-semibold text-white">Sara AI 2.0 Modules</h1>
          <p className="text-xs text-slate-400">
            Organized workspace for Research, Vision, Translation, Knowledge Base, Agents & Analytics
          </p>
        </div>
      </div>

      {pinnedItems.length > 0 && (
        <div className="mb-5">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-cyan-300">
            Your Pinned Shortcuts
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {pinnedItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={`pin-${item.id}`}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className="sara-glass flex items-center gap-3 rounded-2xl p-3 text-left transition hover:border-cyan-400/60"
                >
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.accent}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{item.title}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-5">
        {MODULE_GROUPS.map((group) => (
          <section key={group.title}>
            <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
              {group.title}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className="sara-glass flex items-start gap-3.5 rounded-2xl p-4 text-left transition hover:border-cyan-400/50"
                  >
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.accent}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white">{item.title}</div>
                      <div className="mt-0.5 text-xs text-slate-400">{item.description}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
