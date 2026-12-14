import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Conversation } from '../types/sara';
import { formatConversationExport, searchConversations } from '../storage/chatHistoryDb';

interface ChatHistoryScreenProps {
  conversations: Conversation[];
  activeConversationId: string;
  onOpenConversation: (id: string) => void;
  onNewChat: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onDeleteAllHistory: () => void;
  onBackToChat: () => void;
  onNotify: (msg: string) => void;
}

export const ChatHistoryScreen: React.FC<ChatHistoryScreenProps> = ({
  conversations,
  activeConversationId,
  onOpenConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  onDeleteAllHistory,
  onBackToChat,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');

  const matches = useMemo(
    () => searchConversations(conversations, searchQuery),
    [conversations, searchQuery],
  );

  const totalMessages = useMemo(
    () => conversations.reduce((acc, c) => acc + c.messages.length, 0),
    [conversations],
  );

  const handleStartRename = (conv: Conversation) => {
    setEditingId(conv.id);
    setTitleDraft(conv.title);
  };

  const handleCommitRename = (id: string) => {
    const clean = titleDraft.trim();
    if (clean) {
      onRenameConversation(id, clean);
    }
    setEditingId(null);
    setTitleDraft('');
  };

  const handleExport = (conv: Conversation, format: 'txt' | 'json') => {
    const exported = formatConversationExport(conv, format);
    try {
      const blob = new Blob([exported.content], { type: exported.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = exported.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify(`Exported "${conv.title}" (${format.toUpperCase()}).`);
    } catch {
      onNotify('Unable to export conversation on this device.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 space-y-5">
      {/* Header Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToChat}
            aria-label="Back to Chat"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:border-cyan-400/50 transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white truncate">
              Chat History
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {conversations.length} conversation{conversations.length === 1 ? '' : 's'} ·{' '}
              {totalMessages} saved message{totalMessages === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onNewChat}
            className="flex min-h-[44px] items-center gap-2 rounded-2xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </button>

          {conversations.length > 0 && (
            <button
              type="button"
              onClick={onDeleteAllHistory}
              className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition-colors whitespace-nowrap"
            >
              <Trash2 className="h-4 w-4" />
              Delete All
            </button>
          )}
        </div>
      </header>

      {/* Search Bar */}
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search Chat History by title or message text..."
          aria-label="Search Chat History"
          className="min-h-[46px] w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/85 pl-10 pr-10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="absolute right-2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Conversations List */}
      {matches.length === 0 ? (
        <section className="sara-glass rounded-3xl p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-500">
            <MessageSquare className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {searchQuery ? 'No matching chats found' : 'No saved conversations yet'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {searchQuery
                ? 'Try a different keyword or clear the search filter.'
                : 'Start a fresh conversation with Sara to save messages persistently.'}
            </p>
          </div>
          <div className="flex justify-center gap-2">
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Clear Search
              </button>
            ) : (
              <button
                type="button"
                onClick={onNewChat}
                className="flex min-h-[44px] items-center gap-2 rounded-2xl bg-cyan-500 px-5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <Plus className="h-4 w-4" />
                Start New Chat
              </button>
            )}
          </div>
        </section>
      ) : (
        <div className="space-y-3">
          {matches.map(({ conversation: conv, matchedSnippet }) => {
            const isActive = conv.id === activeConversationId;
            const isEditing = editingId === conv.id;

            return (
              <article
                key={conv.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  isActive
                    ? 'border-cyan-500/55 bg-cyan-500/10 dark:bg-cyan-950/25'
                    : 'border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#070b17]/90 hover:border-cyan-400/40'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleCommitRename(conv.id);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={titleDraft}
                          maxLength={80}
                          autoFocus
                          onChange={(e) => setTitleDraft(e.target.value)}
                          aria-label="Conversation title"
                          className="min-h-[40px] flex-1 rounded-xl border border-cyan-400 bg-white dark:bg-slate-950 px-3 text-sm font-medium text-slate-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Save rename"
                          className="flex min-h-[40px] items-center gap-1 rounded-xl bg-cyan-500 px-3 text-xs font-semibold text-slate-950"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel rename"
                          className="flex min-h-[40px] items-center rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 text-xs text-slate-600 dark:text-slate-300"
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenConversation(conv.id)}
                        className="text-left block w-full group"
                      >
                        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-cyan-500 transition-colors truncate">
                          {conv.title}
                        </h2>
                      </button>
                    )}

                    {/* Clean Unboxed Metadata */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{conv.messages.length} msgs</span>
                      <span aria-hidden="true">·</span>
                      <span>Created {new Date(conv.createdAt).toLocaleDateString()}</span>
                      <span aria-hidden="true">·</span>
                      <span>Updated {new Date(conv.updatedAt).toLocaleString()}</span>
                      {isActive && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-cyan-600 dark:text-cyan-300">
                            Active
                          </span>
                        </>
                      )}
                    </div>

                    {matchedSnippet && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {matchedSnippet}
                      </p>
                    )}
                  </div>

                  {/* Conversation Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenConversation(conv.id)}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/35 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200 hover:bg-cyan-500/25 transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Open
                    </button>

                    <button
                      type="button"
                      onClick={() => handleStartRename(conv)}
                      aria-label={`Rename ${conv.title}`}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-400/50 transition-colors whitespace-nowrap"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Rename
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExport(conv, 'txt')}
                      aria-label={`Export ${conv.title}`}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-400/50 transition-colors whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conv.id)}
                      aria-label={`Delete ${conv.title}`}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
