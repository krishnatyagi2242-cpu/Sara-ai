import React, { useState } from 'react';
import {
  Check,
  Copy,
  Flag,
  Languages,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  RefreshCw,
  Share2,
  StepForward,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import { ChatMessage } from '../types/sara';
import { copyText, shareText } from '../services/capacitorBridge';

export type MessageTransformAction =
  | 'regenerate'
  | 'continue'
  | 'shorter'
  | 'detail'
  | 'translate_hi'
  | 'translate_en';

interface MessageActionToolbarProps {
  message: ChatMessage;
  isSpeaking: boolean;
  onSpeak: () => void;
  onFeedback: (feedback: 'like' | 'dislike') => void;
  onTransform: (action: MessageTransformAction) => void;
  onReport: () => void;
}

export const MessageActionToolbar: React.FC<MessageActionToolbarProps> = ({
  message,
  isSpeaking,
  onSpeak,
  onFeedback,
  onTransform,
  onReport,
}) => {
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const handleCopy = async () => {
    const ok = await copyText(message.content);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const handleShare = async () => {
    const ok = await shareText('SARA AI Response', message.content);
    if (ok) {
      setShared(true);
      setTimeout(() => setShared(false), 1600);
    }
  };

  return (
    <div className="relative mt-1.5 flex flex-wrap items-center gap-1 text-slate-500 dark:text-slate-400">
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy response"
        title="Copy"
        className="flex h-9 items-center gap-1 rounded-lg px-2 text-xs hover:bg-slate-200/70 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-500" />
            <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            <span>Copy</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => onFeedback('like')}
        aria-label="Like response"
        title="Like"
        className={`flex h-9 items-center gap-1 rounded-lg px-2 text-xs transition-colors whitespace-nowrap ${
          message.feedback === 'like'
            ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
            : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <ThumbsUp className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Like</span>
      </button>

      <button
        type="button"
        onClick={() => onFeedback('dislike')}
        aria-label="Dislike response"
        title="Dislike"
        className={`flex h-9 items-center gap-1 rounded-lg px-2 text-xs transition-colors whitespace-nowrap ${
          message.feedback === 'dislike'
            ? 'bg-rose-500/15 text-rose-500 dark:text-rose-400'
            : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <ThumbsDown className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Dislike</span>
      </button>

      <button
        type="button"
        onClick={onSpeak}
        aria-label={isSpeaking ? 'Stop speaking' : 'Listen to response'}
        title="Listen"
        className={`flex h-9 items-center gap-1 rounded-lg px-2 text-xs transition-colors whitespace-nowrap ${
          isSpeaking
            ? 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-300'
            : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <Volume2 className="h-3.5 w-3.5" />
        <span>{isSpeaking ? 'Speaking' : 'Listen'}</span>
      </button>

      <button
        type="button"
        onClick={handleShare}
        aria-label="Share response"
        title="Share"
        className="flex h-9 items-center gap-1 rounded-lg px-2 text-xs hover:bg-slate-200/70 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
      >
        {shared ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-500" />
            <span className="text-emerald-600 dark:text-emerald-400">Shared</span>
          </>
        ) : (
          <>
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => setMoreOpen((v) => !v)}
        aria-label="More response options"
        aria-expanded={moreOpen}
        className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-colors"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {message.reported && (
        <span className="ml-1 text-[11px] text-amber-500 font-medium">Reported</span>
      )}

      {moreOpen && (
        <div
          className="sara-glass absolute bottom-full left-0 mb-1.5 z-30 w-52 rounded-2xl p-1.5 shadow-2xl space-y-0.5"
          role="menu"
        >
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onTransform('regenerate');
            }}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5 text-cyan-500" />
            Regenerate response
          </button>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onTransform('continue');
            }}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <StepForward className="h-3.5 w-3.5 text-cyan-500" />
            Continue response
          </button>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onTransform('shorter');
            }}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Minimize2 className="h-3.5 w-3.5 text-cyan-500" />
            Make shorter
          </button>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onTransform('detail');
            }}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Maximize2 className="h-3.5 w-3.5 text-cyan-500" />
            Explain in detail
          </button>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onTransform('translate_hi');
            }}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Languages className="h-3.5 w-3.5 text-cyan-500" />
            Translate to Hindi
          </button>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onTransform('translate_en');
            }}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Languages className="h-3.5 w-3.5 text-blue-500" />
            Translate to English
          </button>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onReport();
            }}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs text-rose-500 dark:text-rose-400 hover:bg-rose-500/10"
          >
            <Flag className="h-3.5 w-3.5" />
            Report response
          </button>
        </div>
      )}
    </div>
  );
};
