import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  FileText,
  Globe,
  History,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  ChatAttachment,
  ChatMessage,
  Conversation,
  DeviceActionSuggestion,
  LanguagePreference,
  OrbState,
  SaraSettings,
  ScreenId,
} from '../types/sara';
import { SaraOrb } from '../components/SaraOrb';
import { MessageComposer } from '../components/MessageComposer';
import {
  MessageActionToolbar,
  MessageTransformAction,
} from '../components/MessageActionToolbar';
import { searchConversations } from '../storage/chatHistoryDb';

interface ChatScreenProps {
  settings: SaraSettings;
  orbState: OrbState;
  conversations: Conversation[];
  activeConversationId: string;
  isStreaming: boolean;
  isListening: boolean;
  interimTranscript: string;
  speakingMessageId: string | null;
  language: LanguagePreference;
  plusMenuEnabled: boolean;
  attachmentsEnabled: boolean;
  actionToolbarEnabled: boolean;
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
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onDeleteAllConversations: () => void;
  onOpenChatHistory: () => void;
  onOpenLiveOrb: () => void;
  onSendMessage: (text: string) => void;
  onStopStreaming: () => void;
  onToggleVoiceInput: () => void;
  onSpeakMessage: (msg: ChatMessage) => void;
  onFeedback: (msgId: string, feedback: 'like' | 'dislike') => void;
  onTransformMessage: (msgId: string, action: MessageTransformAction) => void;
  onReportMessage: (msgId: string) => void;
  onChangeLanguage: (lang: LanguagePreference) => void;
  onExecuteSuggestedAction: (action: DeviceActionSuggestion) => void;
  onNavigateTool: (screen: ScreenId) => void;
  onNotify: (msg: string) => void;
}

export const ChatScreen: React.FC<ChatScreenProps> = ({
  settings,
  orbState,
  conversations,
  activeConversationId,
  isStreaming,
  isListening,
  interimTranscript,
  speakingMessageId,
  language,
  plusMenuEnabled,
  attachmentsEnabled,
  actionToolbarEnabled,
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
  onSelectConversation,
  onNewConversation,
  onRenameConversation,
  onDeleteConversation,
  onDeleteAllConversations,
  onOpenChatHistory,
  onOpenLiveOrb,
  onSendMessage,
  onStopStreaming,
  onToggleVoiceInput,
  onSpeakMessage,
  onFeedback,
  onTransformMessage,
  onReportMessage,
  onChangeLanguage,
  onExecuteSuggestedAction,
  onNavigateTool,
  onNotify,
}) => {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeConv =
    conversations.find((c) => c.id === activeConversationId) || conversations[0];

  const filteredConversations = useMemo(
    () => searchConversations(conversations, searchQuery),
    [conversations, searchQuery],
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv?.messages.length, isStreaming]);

  const startRename = (conv: Conversation) => {
    setEditingId(conv.id);
    setRenameDraft(conv.title);
  };

  const commitRename = (id: string) => {
    const clean = renameDraft.trim();
    if (clean) {
      onRenameConversation(id, clean);
    }
    setEditingId(null);
    setRenameDraft('');
  };

  return (
    <div className="mx-auto flex h-[calc(100dvh-86px)] w-full max-w-6xl gap-4 px-3 pb-2 pt-3 lg:h-dvh lg:px-8 lg:py-6">
      {/* Desktop Conversation Sidebar */}
      <aside className="hidden w-76 shrink-0 flex-col rounded-3xl sara-glass p-4 lg:flex">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onNewConversation}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-cyan-500 px-3.5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </button>

          <button
            type="button"
            onClick={onOpenChatHistory}
            title="Open full Chat History"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-400/50 transition-colors whitespace-nowrap"
          >
            <History className="h-4 w-4 text-cyan-500" />
            History
          </button>
        </div>

        {/* Sidebar Search */}
        <div className="relative mt-3 flex items-center">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            aria-label="Search chats"
            className="min-h-[38px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 pl-8 pr-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
          {filteredConversations.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {searchQuery ? 'No matching chats.' : 'No saved chats.'}
            </p>
          ) : (
            filteredConversations.map(({ conversation: conv }) => (
              <div
                key={conv.id}
                className={`group flex items-center justify-between gap-1.5 rounded-xl border p-2.5 transition-colors ${
                  conv.id === activeConv?.id
                    ? 'border-cyan-500/50 bg-cyan-500/12 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800/70 bg-slate-50 dark:bg-slate-900/40 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
                }`}
              >
                {editingId === conv.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename(conv.id);
                    }}
                    className="flex flex-1 items-center gap-1"
                  >
                    <input
                      type="text"
                      value={renameDraft}
                      maxLength={80}
                      autoFocus
                      onChange={(e) => setRenameDraft(e.target.value)}
                      className="min-h-[32px] w-full rounded-lg border border-cyan-400 bg-white dark:bg-slate-950 px-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Save rename"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500 text-slate-950"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conv.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-xs font-semibold">{conv.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {conv.messages.length} msgs ·{' '}
                        {new Date(conv.updatedAt).toLocaleDateString()}
                      </div>
                    </button>
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => startRename(conv)}
                        aria-label={`Rename ${conv.title}`}
                        title="Rename"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-cyan-500 transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteConversation(conv.id)}
                        aria-label={`Delete ${conv.title}`}
                        title="Delete Chat"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>

        {conversations.length > 0 && (
          <button
            type="button"
            onClick={onDeleteAllConversations}
            className="mt-3 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition-colors whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete All History
          </button>
        )}
      </aside>

      {/* Active Chat Column */}
      <section className="sara-glass flex min-w-0 flex-1 flex-col rounded-3xl overflow-hidden">
        {/* Chat Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800/80 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onOpenChatHistory}
              aria-label="Chat History"
              title="Chat History"
              className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/80 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-400/50 transition-colors shrink-0 whitespace-nowrap"
            >
              <History className="h-4 w-4 text-cyan-500" />
              <span className="hidden sm:inline">Chat History</span>
            </button>

            <button
              type="button"
              onClick={() => setHistoryOpen(!historyOpen)}
              aria-label="Search chats"
              title="Search"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 lg:hidden shrink-0"
            >
              <Search className="h-4 w-4" />
            </button>

            {activeConv && editingId === activeConv.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitRename(activeConv.id);
                }}
                className="flex items-center gap-1.5 min-w-0"
              >
                <input
                  type="text"
                  value={renameDraft}
                  maxLength={80}
                  autoFocus
                  onChange={(e) => setRenameDraft(e.target.value)}
                  className="min-h-[36px] w-40 sm:w-56 rounded-xl border border-cyan-400 bg-white dark:bg-slate-950 px-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Save title"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500 text-slate-950"
                >
                  <Check className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  aria-label="Cancel rename"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div className="min-w-0 flex items-center gap-1.5">
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                    {activeConv?.title || 'Sara Chat'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Persistent History · Hindi &amp; English
                  </p>
                </div>
                {activeConv && (
                  <button
                    type="button"
                    onClick={() => startRename(activeConv)}
                    aria-label="Rename conversation"
                    title="Rename"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-cyan-500"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950/80 p-1">
              {(
                [
                  { id: 'en', label: 'EN' },
                  { id: 'hi', label: 'हिंदी' },
                  { id: 'bilingual', label: 'EN/HI' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeLanguage(opt.id)}
                  className={`min-h-[32px] rounded-lg px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    language === opt.id
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onNewConversation}
              aria-label="New Chat"
              className="flex h-10 items-center gap-1.5 rounded-xl bg-cyan-500 px-3 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New Chat</span>
            </button>

            {activeConv && (
              <button
                type="button"
                onClick={() => onDeleteConversation(activeConv.id)}
                aria-label="Delete Chat"
                title="Delete Chat"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition-colors"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Search & Quick History Drawer */}
        {historyOpen && (
          <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/90 p-3 space-y-2.5 lg:hidden">
            <div className="flex items-center justify-between gap-2">
              <div className="relative flex flex-1 items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search saved chats..."
                  className="min-h-[36px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-8 pr-3 text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
              {conversations.length > 0 && (
                <button
                  type="button"
                  onClick={onDeleteAllConversations}
                  className="min-h-[36px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-500 whitespace-nowrap"
                >
                  Delete All
                </button>
              )}
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 px-1"
              >
                Done
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {filteredConversations.map(({ conversation: conv }) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    onSelectConversation(conv.id);
                    setHistoryOpen(false);
                  }}
                  className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-medium ${
                    conv.id === activeConv?.id
                      ? 'border-cyan-500 bg-cyan-500/15 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {conv.title}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Messages Feed (Preserves Central Sara Orb on fresh/empty chats) */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {(!activeConv || activeConv.messages.length === 0) && (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center py-6 space-y-4">
              <div className="rounded-full bg-[#020307] p-2 shadow-[0_0_40px_-10px_rgba(0,229,255,0.45)]">
                <SaraOrb
                  state={orbState}
                  size={148}
                  colorPreset={settings.orbColor}
                  glowIntensity={settings.orbGlowIntensity}
                  animationSpeed={settings.orbAnimationSpeed}
                  listeningAnim={settings.orbListeningAnim}
                  thinkingAnim={settings.orbThinkingAnim}
                  speakingAnim={settings.orbSpeakingAnim}
                  onClick={onOpenLiveOrb}
                  ariaLabel="Open continuous Live Talk"
                />
              </div>
              <div className="space-y-1 max-w-md">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {activeConv ? activeConv.title : 'Start a New Conversation'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Every message is saved automatically in your persistent Chat History. Tap the Sara Orb for continuous voice conversation or type below.
                </p>
              </div>
            </div>
          )}

          {activeConv?.messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isSpeakingThis = speakingMessageId === msg.id;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                {isUser && msg.attachments && msg.attachments.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap justify-end gap-2">
                    {msg.attachments.map((att) =>
                      att.previewUrl ? (
                        <img
                          key={att.id}
                          src={att.previewUrl}
                          alt={att.name}
                          className="h-24 w-24 rounded-xl border border-slate-700 object-cover"
                        />
                      ) : (
                        <div
                          key={att.id}
                          className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                        >
                          <FileText className="h-3.5 w-3.5 text-cyan-500" />
                          <span className="max-w-[160px] truncate">{att.name}</span>
                        </div>
                      ),
                    )}
                  </div>
                )}

                <div
                  className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[80%] ${
                    isUser
                      ? 'bg-gradient-to-br from-blue-600 to-cyan-600 text-white shadow-md'
                      : 'border border-slate-200 dark:border-slate-800/90 bg-slate-100/90 dark:bg-slate-900/75 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {!isUser && (msg.webSearchUsed || msg.deepResearchUsed) && (
                    <div className="mb-2 flex items-center gap-2 text-[11px] font-medium text-cyan-700 dark:text-cyan-300">
                      {msg.deepResearchUsed ? (
                        <span className="inline-flex items-center gap-1">
                          <Sparkles className="h-3 w-3" />
                          Deep Research
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3 w-3" />
                          Web Grounded
                        </span>
                      )}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap break-words">
                    {msg.content || (msg.isStreaming ? 'Thinking...' : '')}
                    {msg.isStreaming && (
                      <span className="ml-1 inline-block h-4 w-1.5 animate-pulse bg-cyan-400 align-middle" />
                    )}
                  </div>

                  {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-300/70 dark:border-slate-700/60 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Sources
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.sources.map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-950/60 px-2.5 py-1 text-[11px] text-cyan-700 dark:text-cyan-300 hover:underline"
                          >
                            <span className="max-w-[180px] truncate">{src.title}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.suggestedAction && (
                    <div className="mt-3 pt-2.5 border-t border-slate-300/70 dark:border-slate-700/60">
                      <button
                        type="button"
                        onClick={() => onExecuteSuggestedAction(msg.suggestedAction!)}
                        className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-cyan-500/15 border border-cyan-500/40 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-200 hover:bg-cyan-500/25 transition-colors"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        {msg.suggestedAction.label}
                      </button>
                    </div>
                  )}
                </div>

                {/* Copy, Like, Dislike, Listen, Share & More Toolbar */}
                {!isUser && !msg.isStreaming && msg.content && actionToolbarEnabled && (
                  <MessageActionToolbar
                    message={msg}
                    isSpeaking={isSpeakingThis}
                    onSpeak={() => onSpeakMessage(msg)}
                    onFeedback={(fb) => onFeedback(msg.id, fb)}
                    onTransform={(action) => onTransformMessage(msg.id, action)}
                    onReport={() => onReportMessage(msg.id)}
                  />
                )}
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {/* Voice Interim Transcript Banner */}
        {isListening && (
          <div className="border-t border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs text-cyan-800 dark:text-cyan-200 flex items-center justify-between">
            <span>
              Listening ({language === 'hi' ? 'Hindi' : 'English / Bilingual'}):{' '}
              {interimTranscript || 'Speak now...'}
            </span>
            <button
              type="button"
              onClick={onToggleVoiceInput}
              className="font-semibold text-cyan-600 dark:text-cyan-300 hover:underline"
            >
              Stop
            </button>
          </div>
        )}

        {/* Existing Message Composer */}
        <MessageComposer
          isStreaming={isStreaming}
          isListening={isListening}
          plusMenuEnabled={plusMenuEnabled}
          attachmentsEnabled={attachmentsEnabled}
          webSearch={webSearch}
          deepResearch={deepResearch}
          memoryAccessEnabled={memoryAccessEnabled}
          attachments={attachments}
          onToggleWebSearch={onToggleWebSearch}
          onToggleDeepResearch={onToggleDeepResearch}
          onToggleMemoryAccess={onToggleMemoryAccess}
          onAddAttachment={onAddAttachment}
          onRemoveAttachment={onRemoveAttachment}
          onOpenCameraCapture={onOpenCameraCapture}
          onToggleVoiceInput={onToggleVoiceInput}
          onSend={onSendMessage}
          onStopStreaming={onStopStreaming}
          onNavigateTool={onNavigateTool}
          onNotify={onNotify}
        />
      </section>
    </div>
  );
};
