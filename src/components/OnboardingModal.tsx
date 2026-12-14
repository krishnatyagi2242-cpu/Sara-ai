import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  Mic,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { ScreenId } from '../types/sara';

interface OnboardingModalProps {
  open: boolean;
  userName: string;
  onComplete: () => void;
  onSkip: () => void;
  onLaunchTutorial: (screen: ScreenId) => void;
}

const SLIDES = [
  {
    title: 'Welcome to SARA AI',
    subtitle: 'Your Private, Continuous-Voice Personal Assistant',
    icon: Sparkles,
    body: 'Talk naturally in Hindi, English, or Hinglish. Your name, preferences, and chat history stay saved locally on your device.',
    actionLabel: 'Explore AI Settings',
    screen: 'settings' as ScreenId,
  },
  {
    title: 'True Continuous Microphone & Live Talk',
    subtitle: 'Speak freely with pause, resume & TTS echo shielding',
    icon: Mic,
    body: 'Start Listening once in Live Talk. Sara listens continuously through your conversation and speaks aloud without hearing her own voice.',
    actionLabel: 'Try Live Talk',
    screen: 'live' as ScreenId,
  },
  {
    title: 'Web Research, Vision & Universal Translator',
    subtitle: 'Grounded answers, OCR, and multilingual translation',
    icon: Eye,
    body: 'Search live facts with clickable citations, analyze camera photos safely, or translate conversations via Gemini or Groq.',
    actionLabel: 'Open 2.0 Tools Hub',
    screen: 'modules' as ScreenId,
  },
  {
    title: 'Personal Knowledge Base & Privacy Shield',
    subtitle: 'OTP protection, QR URL inspection & zero secret leaks',
    icon: ShieldCheck,
    body: 'OTP codes and passwords are scrubbed locally before AI calls. Knowledge Base and Quick Notes never auto-import private chats.',
    actionLabel: 'Open Knowledge Base',
    screen: 'knowledge' as ScreenId,
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  userName,
  onComplete,
  onSkip,
  onLaunchTutorial,
}) => {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const slide = SLIDES[step];
  const Icon = slide.icon;
  const isLast = step === SLIDES.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sara AI Onboarding"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="sara-glass w-full max-w-lg rounded-3xl p-6 shadow-2xl border border-cyan-500/35">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium text-cyan-300">
            <BookOpen className="h-4 w-4" />
            Quick Walkthrough • Step {step + 1} of {SLIDES.length}
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip onboarding"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
          <Icon className="h-6 w-6" />
        </div>

        <h2 className="text-xl font-semibold text-white">
          {step === 0 ? `Namaste ${userName} — ${slide.title}` : slide.title}
        </h2>
        <p className="mt-1 text-xs font-medium text-cyan-300">{slide.subtitle}</p>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">{slide.body}</p>

        <div className="mt-5 flex gap-1.5">
          {SLIDES.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Go to step ${idx + 1}`}
              onClick={() => setStep(idx)}
              className={`h-1.5 flex-1 rounded-full transition ${
                idx === step ? 'bg-cyan-400' : 'bg-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onComplete();
              onLaunchTutorial(slide.screen);
            }}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400"
          >
            {slide.actionLabel}
          </button>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onSkip}
              className="rounded-xl px-3 py-2 text-xs text-slate-400 hover:text-white"
            >
              Skip
            </button>
            {isLast ? (
              <button
                type="button"
                onClick={onComplete}
                className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <CheckCircle2 className="h-4 w-4" /> Get Started
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(SLIDES.length - 1, s + 1))}
                className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Next <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
