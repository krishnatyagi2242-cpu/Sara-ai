import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  HelpCircle,
  PlayCircle,
  Search,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { ScreenId } from '../types/sara';

interface HelpCenterScreenProps {
  onNavigate: (screen: ScreenId) => void;
  onReplayOnboarding: () => void;
  onBack: () => void;
}

interface HelpArticle {
  id: string;
  category: string;
  title: string;
  answer: string;
  tryScreen?: ScreenId;
  tryLabel?: string;
}

const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'h-live',
    category: 'Voice & Audio',
    title: 'How Continuous Microphone works in Live Talk',
    answer:
      'Tap the Sara Orb to enter Live Talk. One continuous microphone session opens and stays active while Sara listens, thinks, and speaks—with built-in TTS shielding so Sara does not trigger on her own voice. Use Pause, Resume, or Stop Listening anytime.',
    tryScreen: 'live',
    tryLabel: 'Open Live Talk',
  },
  {
    id: 'h-providers',
    category: 'AI & API Keys',
    title: 'Connecting Gemini, Groq, and ElevenLabs safely',
    answer:
      'Go to Settings > AI Providers & API Connections. Keys are validated and encrypted on the backend proxy—never embedded in client bundles or Android APK source.',
    tryScreen: 'settings',
    tryLabel: 'Open API Settings',
  },
  {
    id: 'h-research',
    category: 'Research & KB',
    title: 'Using Smart Web Search & Saving to Knowledge Base',
    answer:
      'Smart Web Search separates Verified Facts from Uncertain Claims and lists clickable real citations. Tap "Save to Knowledge Base" to keep any report offline and ask source-cited questions later.',
    tryScreen: 'research',
    tryLabel: 'Open Web Research',
  },
  {
    id: 'h-vision',
    category: 'Vision & QR',
    title: 'Camera Vision AI & QR Link Safety Preview',
    answer:
      'Camera Vision displays a visible Camera Active indicator and never saves photos unless you explicitly click Save. QR Assistant always inspects URLs for phishing, IP links, or dangerous schemes before you confirm opening a link.',
    tryScreen: 'qr',
    tryLabel: 'Open QR Assistant',
  },
  {
    id: 'h-widgets',
    category: 'Android Native',
    title: 'Adding Android Home Screen Widgets & Quick Settings Tile',
    answer:
      'Long-press your Android Home Screen > Widgets > SARA AI to place "Sara Quick Launch" or "Sara Quick Shortcuts" (Voice, New Chat, Reminder, Briefing). Pull down Quick Settings > Edit Tiles to add "Ask Sara". Widgets never start microphone recording in the background—they open Sara first.',
    tryScreen: 'personalize',
    tryLabel: 'Personalize Shortcuts',
  },
  {
    id: 'h-backup',
    category: 'Backup & Privacy',
    title: 'Backing up and restoring your Sara AI data',
    answer:
      'In Settings > Backup, Diagnostics & Privacy, export a JSON backup containing your conversations, Knowledge Base, Quick Notes, Research History, Translations, and Personalization settings (encrypted API keys are excluded for safety).',
    tryScreen: 'settings',
    tryLabel: 'Open Backup Settings',
  },
];

export const HelpCenterScreen: React.FC<HelpCenterScreenProps> = ({
  onNavigate,
  onReplayOnboarding,
  onBack,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HELP_ARTICLES;
    return HELP_ARTICLES.filter((a) =>
      `${a.category} ${a.title} ${a.answer}`.toLowerCase().includes(q),
    );
  }, [query]);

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
            <h1 className="text-lg font-semibold text-white">Help Center & Tutorials</h1>
            <p className="text-xs text-slate-400">
              Guides, privacy protections, Android widget setup & feature walkthroughs
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onReplayOnboarding}
          className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
        >
          <PlayCircle className="h-3.5 w-3.5" /> Replay Walkthrough
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search help topics (e.g. voice, widget, OTP, backup, research)..."
          className="w-full rounded-xl border border-slate-800 bg-slate-900/75 py-2.5 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3 text-xs">
        <button
          type="button"
          onClick={() => onNavigate('modules')}
          className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 text-left hover:border-cyan-400/50"
        >
          <Compass className="h-5 w-5 text-cyan-400 shrink-0" />
          <div>
            <div className="font-semibold text-white">Discover 2.0 Tools</div>
            <div className="text-[11px] text-slate-400">Explore all 12 new modules</div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('security')}
          className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 text-left hover:border-cyan-400/50"
        >
          <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
          <div>
            <div className="font-semibold text-white">Privacy & OTP Shield</div>
            <div className="text-[11px] text-slate-400">Audit logs & Emergency Stop</div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 text-left hover:border-cyan-400/50"
        >
          <Smartphone className="h-5 w-5 text-violet-400 shrink-0" />
          <div>
            <div className="font-semibold text-white">API Performance</div>
            <div className="text-[11px] text-slate-400">Inspect real latency & requests</div>
          </div>
        </button>
      </div>

      <div className="space-y-3">
        {filtered.map((art) => (
          <div
            key={art.id}
            className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4"
          >
            <div className="flex items-center gap-2 text-[11px] font-medium text-cyan-400">
              <HelpCircle className="h-3.5 w-3.5" />
              {art.category}
            </div>
            <h2 className="mt-1 text-sm font-semibold text-white">{art.title}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{art.answer}</p>
            {art.tryScreen && (
              <button
                type="button"
                onClick={() => onNavigate(art.tryScreen!)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20"
              >
                <BookOpen className="h-3 w-3" /> {art.tryLabel}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
