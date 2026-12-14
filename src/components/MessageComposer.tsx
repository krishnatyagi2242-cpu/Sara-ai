import React, { useEffect, useRef, useState } from 'react';
import {
  Brain,
  Camera,
  FileText,
  Globe,
  Image as ImageIcon,
  Mic,
  MicOff,
  MonitorUp,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  Square,
  Wrench,
  X,
} from 'lucide-react';
import { ChatAttachment, ScreenId } from '../types/sara';

interface MessageComposerProps {
  variant?: 'default' | 'hero';
  isStreaming: boolean;
  isListening: boolean;
  plusMenuEnabled: boolean;
  attachmentsEnabled: boolean;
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
  onToggleVoiceInput: () => void;
  onSend: (text: string) => void;
  onStopStreaming: () => void;
  onNavigateTool: (screen: ScreenId) => void;
  onNotify: (msg: string) => void;
}

export const MessageComposer: React.FC<MessageComposerProps> = ({
  variant = 'default',
  isStreaming,
  isListening,
  plusMenuEnabled,
  attachmentsEnabled,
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
  onToggleVoiceInput,
  onSend,
  onStopStreaming,
  onNavigateTool,
  onNotify,
}) => {
  const [text, setText] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [toolsSubOpen, setToolsSubOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 148)}px`;
  }, [text]);

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'pdf' | 'file',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 6 * 1024 * 1024) {
      onNotify('Attachment exceeds 6MB limit.');
      return;
    }

    const reader = new FileReader();
    if (kind === 'image' || file.type === 'application/pdf') {
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        onAddAttachment({
          id: `att-${Date.now()}`,
          name: file.name,
          mimeType: file.type || (kind === 'pdf' ? 'application/pdf' : 'image/png'),
          sizeBytes: file.size,
          kind,
          previewUrl: kind === 'image' ? result : undefined,
          dataBase64: base64,
        });
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = () => {
        onAddAttachment({
          id: `att-${Date.now()}`,
          name: file.name,
          mimeType: file.type || 'text/plain',
          sizeBytes: file.size,
          kind: 'file',
          textContent: String(reader.result || '').slice(0, 12000),
        });
      };
      reader.readAsText(file);
    }
    setMenuOpen(false);
  };

  const handleScreenCapture = async () => {
    setMenuOpen(false);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      onNotify('Screen sharing capture is not supported in this browser/WebView.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(1280, video.videoWidth || 1280);
      canvas.height = Math.min(720, video.videoHeight || 720);
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
      stream.getTracks().forEach((t) => t.stop());
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      onAddAttachment({
        id: `att-screen-${Date.now()}`,
        name: `Screen_${new Date().toLocaleTimeString().replace(/:/g, '-')}.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: Math.round(dataUrl.length * 0.75),
        kind: 'screen',
        previewUrl: dataUrl,
        dataBase64: dataUrl.split(',')[1],
      });
      onNotify('Screen frame attached for Sara to analyze.');
    } catch {
      onNotify('Screen sharing cancelled or permission denied.');
    }
  };

  const submitMessage = () => {
    if (isStreaming) return;
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) return;
    setText('');
    setMenuOpen(false);
    onSend(trimmed || 'Analyze the attached content.');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  };

  const menuActions = [
    {
      id: 'image',
      label: 'Upload Image',
      icon: ImageIcon,
      disabled: !attachmentsEnabled,
      onClick: () => imageInputRef.current?.click(),
    },
    {
      id: 'camera',
      label: 'Open Camera',
      icon: Camera,
      disabled: !attachmentsEnabled,
      onClick: () => {
        setMenuOpen(false);
        onOpenCameraCapture();
      },
    },
    {
      id: 'files',
      label: 'Upload Files',
      icon: Paperclip,
      disabled: !attachmentsEnabled,
      onClick: () => fileInputRef.current?.click(),
    },
    {
      id: 'pdf',
      label: 'Upload PDF',
      icon: FileText,
      disabled: !attachmentsEnabled,
      onClick: () => pdfInputRef.current?.click(),
    },
    {
      id: 'search',
      label: webSearch ? 'Web Search: On' : 'Web Search',
      icon: Globe,
      active: webSearch,
      onClick: () => {
        onToggleWebSearch();
        setMenuOpen(false);
      },
    },
    {
      id: 'voice',
      label: isListening ? 'Stop Voice' : 'Voice Input',
      icon: Mic,
      active: isListening,
      onClick: () => {
        setMenuOpen(false);
        onToggleVoiceInput();
      },
    },
    {
      id: 'memory',
      label: memoryAccessEnabled ? 'Memory Access: On' : 'Memory Access: Off',
      icon: Brain,
      active: memoryAccessEnabled,
      onClick: () => {
        onToggleMemoryAccess();
        setMenuOpen(false);
      },
    },
    {
      id: 'research',
      label: deepResearch ? 'Deep Research: On' : 'Deep Research',
      icon: Sparkles,
      active: deepResearch,
      onClick: () => {
        onToggleDeepResearch();
        setMenuOpen(false);
      },
    },
    {
      id: 'screen',
      label: 'Screen Sharing',
      icon: MonitorUp,
      disabled: !attachmentsEnabled,
      onClick: () => void handleScreenCapture(),
    },
    {
      id: 'tools',
      label: 'Additional Tools',
      icon: Wrench,
      onClick: () => setToolsSubOpen((v) => !v),
    },
  ];

  return (
    <div
      className={
        variant === 'hero'
          ? 'relative w-full'
          : 'relative border-t border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-950/75 p-3 sm:p-4'
      }
    >
      {/* Hidden File Inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleFileChange(e, 'image')}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => void handleFileChange(e, 'pdf')}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.json,.csv,.js,.ts,.py,.log"
        className="hidden"
        onChange={(e) => void handleFileChange(e, 'file')}
      />

      {/* Animated Plus Menu Popover */}
      {menuOpen && plusMenuEnabled && (
        <div
          className={`sara-glass absolute bottom-full mb-2 z-50 rounded-3xl p-4 shadow-2xl transition-all duration-200 sm:right-auto sm:w-[420px] ${
            variant === 'hero' ? 'left-0 right-0' : 'left-3 right-3'
          }`}
          role="menu"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Attachments & AI Tools
            </span>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {menuActions.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.disabled}
                  onClick={item.onClick}
                  className={`flex min-h-[42px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors disabled:opacity-40 ${
                    item.active
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-200'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 hover:border-cyan-400/50'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-300" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {toolsSubOpen && (
            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigateTool('apps');
                }}
                className="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-cyan-200 hover:bg-cyan-500/20"
              >
                YouTube / Instagram / Planner
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigateTool('otp');
                }}
                className="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-cyan-200 hover:bg-cyan-500/20"
              >
                OTP Shield
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigateTool('phone');
                }}
                className="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-cyan-200 hover:bg-cyan-500/20"
              >
                Phone Control
              </button>
            </div>
          )}
        </div>
      )}

      {/* Active Modes & Attachment Previews */}
      {(attachments.length > 0 || webSearch || deepResearch || !memoryAccessEnabled) && (
        <div className="mb-2.5 flex flex-wrap items-center gap-2">
          {webSearch && (
            <button
              type="button"
              onClick={onToggleWebSearch}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-2.5 py-1 text-xs font-medium text-cyan-700 dark:text-cyan-200"
            >
              <Globe className="h-3.5 w-3.5" />
              Web Search
              <X className="h-3 w-3" />
            </button>
          )}
          {deepResearch && (
            <button
              type="button"
              onClick={onToggleDeepResearch}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-500/15 border border-violet-500/40 px-2.5 py-1 text-xs font-medium text-violet-700 dark:text-violet-200"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Deep Research
              <X className="h-3 w-3" />
            </button>
          )}
          {!memoryAccessEnabled && (
            <button
              type="button"
              onClick={onToggleMemoryAccess}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-200"
            >
              Memory Paused
            </button>
          )}
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-2.5 py-1 text-xs"
            >
              {att.previewUrl ? (
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  className="h-6 w-6 rounded object-cover"
                />
              ) : (
                <FileText className="h-4 w-4 text-cyan-500" />
              )}
              <span className="max-w-[140px] truncate text-slate-800 dark:text-slate-200">
                {att.name}
              </span>
              <button
                type="button"
                onClick={() => onRemoveAttachment(att.id)}
                aria-label="Remove attachment"
                className="text-slate-400 hover:text-rose-500"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Composer Row */}
      <div
        className={`flex items-end gap-2 p-2 transition-all ${
          variant === 'hero'
            ? 'rounded-3xl border border-cyan-500/35 bg-white/95 dark:bg-[#060914]/92 shadow-[0_0_32px_-10px_rgba(0,229,255,0.38),0_0_26px_-14px_rgba(249,115,22,0.3)] backdrop-blur-xl focus-within:border-cyan-400/80'
            : 'rounded-2xl border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/75 p-1.5 focus-within:border-cyan-500/60'
        }`}
      >
        {plusMenuEnabled && (
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Open attachments and AI tools"
            aria-expanded={menuOpen}
            className={`flex h-11 w-11 items-center justify-center rounded-full border transition-all duration-200 shrink-0 ${
              menuOpen
                ? 'rotate-45 border-orange-400 bg-gradient-to-tr from-cyan-400 via-blue-500 to-orange-500 text-slate-950 shadow-[0_0_22px_rgba(249,115,22,0.65)]'
                : 'border-cyan-400/70 bg-gradient-to-tr from-cyan-500/20 via-blue-600/20 to-violet-600/20 text-cyan-700 dark:text-cyan-200 shadow-[0_0_16px_rgba(0,229,255,0.45)] hover:shadow-[0_0_22px_rgba(0,229,255,0.7)] hover:border-cyan-300'
            }`}
          >
            <Plus className="h-5 w-5" />
          </button>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Sara anything..."
          className="max-h-[148px] min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
        />

        <button
          type="button"
          onClick={onToggleVoiceInput}
          aria-label={isListening ? 'Stop voice input' : 'Voice input'}
          className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors shrink-0 ${
            isListening
              ? 'bg-rose-500/20 text-rose-500 border border-rose-500/40 shadow-[0_0_16px_rgba(244,63,94,0.35)]'
              : 'bg-slate-200 dark:bg-slate-800/90 text-slate-700 dark:text-cyan-300 hover:bg-slate-300 dark:hover:bg-slate-700'
          }`}
        >
          {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        {isStreaming ? (
          <button
            type="button"
            onClick={onStopStreaming}
            aria-label="Stop generating"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-600 text-white hover:bg-rose-500 transition-colors shrink-0"
          >
            <Square className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={submitMessage}
            aria-label="Send message"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-tr from-cyan-500 via-blue-500 to-violet-600 text-white shadow-[0_0_18px_rgba(0,229,255,0.4)] hover:brightness-110 transition-all shrink-0"
          >
            <Send className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
};
