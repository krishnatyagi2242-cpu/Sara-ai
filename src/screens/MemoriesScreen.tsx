import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { MemoryCategory, MemoryItem } from '../types/sara';

interface MemoriesScreenProps {
  embedded?: boolean;
  memories: MemoryItem[];
  onAddMemory: (item: Omit<MemoryItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateMemory: (id: string, updates: Partial<MemoryItem>) => void;
  onDeleteMemory: (id: string) => void;
  onClearAllMemories: () => void;
  onSummarizeLatestChat: () => Promise<void>;
  isSummarizing: boolean;
}

const CATEGORIES: Array<{ id: MemoryCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All Sections' },
  { id: 'preferences', label: 'User Preferences' },
  { id: 'personal', label: 'Personal Info' },
  { id: 'instructions', label: 'Important Instructions' },
  { id: 'summaries', label: 'Conversation Summaries' },
  { id: 'commands', label: 'Learned Commands' },
  { id: 'routines', label: 'Saved Routines' },
];

export const MemoriesScreen: React.FC<MemoriesScreenProps> = ({
  embedded = false,
  memories,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearAllMemories,
  onSummarizeLatestChat,
  isSummarizing,
}) => {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<MemoryCategory | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MemoryItem | null>(null);

  const [formCategory, setFormCategory] = useState<MemoryCategory>('preferences');
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formApproved, setFormApproved] = useState(true);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return memories.filter((m) => {
      if (activeCategory !== 'all' && m.category !== activeCategory) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.content.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [memories, search, activeCategory]);

  const openAdd = () => {
    setEditingItem(null);
    setFormCategory(activeCategory === 'all' ? 'preferences' : activeCategory);
    setFormTitle('');
    setFormContent('');
    setFormApproved(true);
    setModalOpen(true);
  };

  const openEdit = (item: MemoryItem) => {
    setEditingItem(item);
    setFormCategory(item.category);
    setFormTitle(item.title);
    setFormContent(item.content);
    setFormApproved(item.approved);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formContent.trim()) return;
    if (editingItem) {
      onUpdateMemory(editingItem.id, {
        category: formCategory,
        title: formTitle.trim(),
        content: formContent.trim(),
        approved: formApproved,
      });
    } else {
      onAddMemory({
        category: formCategory,
        title: formTitle.trim(),
        content: formContent.trim(),
        approved: formApproved,
      });
    }
    setModalOpen(false);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(memories, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sara-memories-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className={
        embedded
          ? 'flex w-full flex-col gap-4'
          : 'mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-28 pt-4 lg:px-8 lg:pb-10 lg:pt-6'
      }
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        {!embedded ? (
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
              Memories
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Approved personal context, instructions, summaries, and learned routines
            </p>
          </div>
        ) : (
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {memories.length} stored memory item{memories.length === 1 ? '' : 's'}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSummarizeLatestChat}
            disabled={isSummarizing}
            className="flex min-h-[42px] items-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-700 dark:text-violet-200 hover:bg-violet-500/25 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4" />
            {isSummarizing ? 'Summarizing...' : 'Summarize Chat'}
          </button>

          <button
            type="button"
            onClick={handleExport}
            className="flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Export
          </button>

          <button
            type="button"
            onClick={onClearAllMemories}
            className="flex min-h-[42px] items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition-colors whitespace-nowrap"
          >
            <Trash2 className="h-4 w-4" />
            Clear History
          </button>

          <button
            type="button"
            onClick={openAdd}
            className="flex min-h-[42px] items-center gap-2 rounded-xl bg-cyan-600 dark:bg-cyan-500 px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 dark:hover:bg-cyan-400 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Memory
          </button>
        </div>
      </header>

      {/* Search + Category Tabs */}
      <div className="sara-glass rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 px-3">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search preferences, personal details, instructions, or routines..."
            className="min-h-[42px] w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`min-h-[36px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeCategory === cat.id
                  ? 'bg-cyan-600 dark:bg-cyan-500 text-white dark:text-slate-950 font-semibold'
                  : 'bg-slate-100 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Memory Cards Grid */}
      {filtered.length === 0 ? (
        <div className="sara-glass flex flex-col items-center justify-center rounded-3xl p-12 text-center">
          <p className="text-base font-medium text-slate-800 dark:text-slate-200">
            No memories in this view
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Add an instruction, preference, or summarize a chat for Sara to remember.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 min-h-[44px] rounded-xl bg-cyan-600 dark:bg-cyan-500 px-5 py-2 text-sm font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 dark:hover:bg-cyan-400"
          >
            Add First Memory
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((item) => {
            const catLabel =
              CATEGORIES.find((c) => c.id === item.category)?.label || item.category;
            return (
              <article
                key={item.id}
                className="sara-glass flex flex-col justify-between rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-cyan-700 dark:text-cyan-300 font-medium">
                        {catLabel} · {item.approved ? 'Approved' : 'Pending Approval'}
                      </div>
                      <h3 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMemory(item.id, { approved: !item.approved })
                        }
                        aria-label={item.approved ? 'Revoke approval' : 'Approve memory'}
                        className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                          item.approved
                            ? 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/15'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        aria-label="Edit memory"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory(item.id)}
                        aria-label="Delete memory"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {item.content}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 font-mono-tech">
                  Updated {new Date(item.updatedAt).toLocaleString()}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Memory Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="sara-glass w-full max-w-lg rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {editingItem ? 'Edit Memory' : 'Add New Memory'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Memory Section
              </label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as MemoryCategory)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
              >
                {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Title
              </label>
              <input
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g., Morning Briefing Format"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Memory Content
              </label>
              <textarea
                required
                rows={4}
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                placeholder="Write what Sara should remember..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={formApproved}
                onChange={(e) => setFormApproved(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
              Approve for active AI prompt context
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-cyan-600 dark:bg-cyan-500 px-5 py-2 text-sm font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 dark:hover:bg-cyan-400"
              >
                Save Memory
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
