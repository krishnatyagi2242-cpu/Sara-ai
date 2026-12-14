import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Download,
  Edit3,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { AiProviderId, KnowledgeAnswerCitation, KnowledgeEntry } from '../types/sara';
import { askKnowledgeBaseApi } from '../services/api';

interface KnowledgeBaseScreenProps {
  entries: KnowledgeEntry[];
  defaultProvider: AiProviderId;
  isOffline: boolean;
  onSaveEntry: (entry: KnowledgeEntry) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onImportEntries: (items: KnowledgeEntry[]) => Promise<void>;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const KnowledgeBaseScreen: React.FC<KnowledgeBaseScreenProps> = ({
  entries,
  defaultProvider,
  isOffline,
  onSaveEntry,
  onDeleteEntry,
  onImportEntries,
  onBack,
  onToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Study');
  const [tagsText, setTagsText] = useState('');
  const [content, setContent] = useState('');

  // Ask Knowledge Base State
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaResult, setQaResult] = useState<{
    answer: string;
    insufficientEvidence: boolean;
    citations: KnowledgeAnswerCitation[];
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(['All', 'Study', 'Research', 'Documents', 'Personal']);
    entries.forEach((e) => {
      if (e.category) set.add(e.category);
    });
    return Array.from(set);
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (selectedCategory !== 'All' && e.category !== selectedCategory) return false;
      if (!q) return true;
      return `${e.title} ${e.content} ${e.category} ${e.tags.join(' ')}`.toLowerCase().includes(q);
    });
  }, [entries, searchQuery, selectedCategory]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('Study');
    setTagsText('');
    setContent('');
    setShowForm(false);
  };

  const handleSave = async () => {
    if (!title.trim() || !content.trim()) {
      onToast('Title and content are required.');
      return;
    }
    const now = Date.now();
    const existing = editingId ? entries.find((e) => e.id === editingId) : undefined;
    const entry: KnowledgeEntry = {
      id: editingId || `kb-${now}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      content: content.trim(),
      category: category.trim() || 'General',
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      sourceType: existing?.sourceType || 'manual',
      sourceRef: existing?.sourceRef,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    await onSaveEntry(entry);
    onToast(editingId ? 'Knowledge entry updated.' : 'Saved to Knowledge Base.');
    resetForm();
  };

  const handleStartEdit = (entry: KnowledgeEntry) => {
    setEditingId(entry.id);
    setTitle(entry.title);
    setCategory(entry.category);
    setTagsText(entry.tags.join(', '));
    setContent(entry.content);
    setShowForm(true);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify({ schema: 'sara-kb-v1', entries }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sara-knowledge-base-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Knowledge Base exported as JSON.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as { entries?: KnowledgeEntry[] };
        if (!Array.isArray(parsed.entries)) {
          onToast('Invalid Knowledge Base JSON file.');
          return;
        }
        await onImportEntries(parsed.entries);
        onToast(`Imported ${parsed.entries.length} Knowledge Base entries.`);
      } catch {
        onToast('Unable to parse Knowledge Base import JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAskKb = async () => {
    const q = question.trim();
    if (!q) return;
    if (isOffline) {
      onToast('Online AI is needed to synthesize answers, or use the search box for offline lookup.');
      return;
    }
    const qWords = q
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 2);
    const matched = entries.filter((e) => {
      const hay = `${e.title} ${e.category} ${e.tags.join(' ')} ${e.content}`.toLowerCase();
      return qWords.length === 0 || qWords.some((w) => hay.includes(w));
    });
    const payloadEntries = (matched.length > 0 ? matched : entries).slice(0, 12).map((e) => ({
      id: e.id,
      title: e.title,
      category: e.category,
      content: e.content,
    }));

    setAsking(true);
    try {
      const res = await askKnowledgeBaseApi({
        question: q,
        entries: payloadEntries,
        provider: defaultProvider === 'groq' ? 'groq' : 'gemini',
      });
      setQaResult(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to query Knowledge Base.');
    } finally {
      setAsking(false);
    }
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
            <h1 className="text-lg font-semibold text-white">Personal Knowledge Base</h1>
            <p className="text-xs text-slate-400">
              Notes, research & document summaries with source-cited Q&A (never auto-captures private chats)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Plus className="h-3.5 w-3.5" /> Add Note
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" /> Import
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {/* Ask Knowledge Base Q&A */}
      <div className="mb-4 rounded-2xl border border-violet-500/35 bg-slate-900/75 p-4">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-violet-300">
          <Sparkles className="h-4 w-4" />
          Ask Your Knowledge Base (Answers with Supporting Citations)
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleAskKb();
            }}
            placeholder="Ask a question answered from your saved notes & research..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-violet-400 focus:outline-none"
          />
          <button
            type="button"
            disabled={asking || isOffline || entries.length === 0}
            onClick={() => void handleAskKb()}
            className="flex items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-400 disabled:opacity-50"
          >
            {asking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookOpen className="h-3.5 w-3.5" />}
            Ask KB
          </button>
        </div>

        {qaResult && (
          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <p className="whitespace-pre-line text-xs leading-relaxed text-slate-100">
              {qaResult.answer}
            </p>
            {qaResult.citations.length > 0 && (
              <div className="mt-3 border-t border-slate-800 pt-2">
                <div className="mb-1.5 text-[11px] font-semibold text-cyan-300">
                  Supporting Saved Sources:
                </div>
                <div className="space-y-1.5">
                  {qaResult.citations.map((cite) => (
                    <div
                      key={cite.entryId}
                      className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 text-[11px]"
                    >
                      <div className="font-semibold text-white">{cite.title}</div>
                      <div className="text-slate-400">"{cite.excerpt}"</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <div className="mb-4 space-y-3 rounded-2xl border border-cyan-500/40 bg-slate-900/85 p-4">
          <h2 className="text-sm font-semibold text-white">
            {editingId ? 'Edit Knowledge Entry' : 'New Knowledge Base Entry'}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title..."
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category (e.g. Study, Work, Health)"
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Tags comma-separated (e.g. exam, physics, formulas)"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Detailed note, summary, or reference content..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              Save Entry
            </button>
          </div>
        </div>
      )}

      {/* Search & Category Tabs */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved notes, research & tags..."
            className="w-full rounded-xl border border-slate-800 bg-slate-900/70 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter Knowledge Base category"
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-200"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Entries */}
      <div className="space-y-3">
        {filteredEntries.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
            No matching Knowledge Base entries found.
          </div>
        ) : (
          filteredEntries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-cyan-400">
                    <span>{entry.category}</span>
                    <span>•</span>
                    <span className="uppercase">{entry.sourceType}</span>
                    {entry.tags.length > 0 && (
                      <span className="text-slate-400">[{entry.tags.join(', ')}]</span>
                    )}
                  </div>
                  <h3 className="mt-0.5 text-sm font-semibold text-white">{entry.title}</h3>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Edit entry"
                    onClick={() => handleStartEdit(entry)}
                    className="rounded-lg p-1.5 text-cyan-300 hover:bg-slate-800"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete entry"
                    onClick={() => void onDeleteEntry(entry.id)}
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-slate-800"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                {entry.content}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
