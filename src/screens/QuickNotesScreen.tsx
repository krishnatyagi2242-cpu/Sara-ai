import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BellPlus,
  ClipboardPaste,
  Copy,
  Download,
  Edit3,
  Pin,
  Plus,
  Search,
  Share2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { Clipboard as CapacitorClipboard } from '@capacitor/clipboard';
import { Capacitor } from '@capacitor/core';
import { QuickNoteItem } from '../types/sara';
import { copyText, shareText } from '../services/capacitorBridge';
import { containsSensitiveCredential, saraModulesDb } from '../storage/saraModulesDb';

interface QuickNotesScreenProps {
  onAddReminderFromNote: (title: string, dueAtText: string) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const QuickNotesScreen: React.FC<QuickNotesScreenProps> = ({
  onAddReminderFromNote,
  onBack,
  onToast,
}) => {
  const [notes, setNotes] = useState<QuickNoteItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Quick');
  const [content, setContent] = useState('');
  const [reminderDue, setReminderDue] = useState('');
  const [securityWarning, setSecurityWarning] = useState<string | null>(null);

  useEffect(() => {
    void saraModulesDb.listQuickNotes().then(setNotes);
  }, []);

  const categories = useMemo(() => {
    const set = new Set(['All', 'Quick', 'Ideas', 'Clipboard', 'Tasks']);
    notes.forEach((n) => set.add(n.category));
    return Array.from(set);
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (categoryFilter !== 'All' && n.category !== categoryFilter) return false;
      if (!q) return true;
      return `${n.title} ${n.content} ${n.category}`.toLowerCase().includes(q);
    });
  }, [notes, searchQuery, categoryFilter]);

  const handleSaveNote = async (overrideSource: 'manual' | 'clipboard' = 'manual') => {
    setSecurityWarning(null);
    if (!content.trim()) {
      onToast('Enter note content first.');
      return;
    }

    const now = Date.now();
    const existing = editingId ? notes.find((n) => n.id === editingId) : undefined;
    const item: QuickNoteItem = {
      id: editingId || `note-${now}-${Math.random().toString(36).slice(2, 5)}`,
      title: title.trim() || content.trim().slice(0, 42),
      content: content.trim(),
      category: category.trim() || 'Quick',
      pinned: existing?.pinned ?? false,
      source: existing?.source || overrideSource,
      reminderDueText: reminderDue.trim() || undefined,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    const res = await saraModulesDb.saveQuickNote(item);
    if (!res.saved) {
      setSecurityWarning(res.error || 'Sensitive credential detected and blocked.');
      return;
    }

    if (reminderDue.trim()) {
      onAddReminderFromNote(item.title, reminderDue.trim());
    }

    const refreshed = await saraModulesDb.listQuickNotes();
    setNotes(refreshed);
    setEditingId(null);
    setTitle('');
    setContent('');
    setReminderDue('');
    onToast(editingId ? 'Quick note updated.' : 'Quick note saved.');
  };

  // Explicit user-initiated clipboard import ONLY (never automatic background polling)
  const handleExplicitClipboardImport = async () => {
    setSecurityWarning(null);
    try {
      let clipText = '';
      if (Capacitor.isNativePlatform()) {
        const res = await CapacitorClipboard.read();
        clipText = res.value || '';
      } else if (navigator.clipboard?.readText) {
        clipText = await navigator.clipboard.readText();
      } else {
        onToast('Clipboard read API requires HTTPS or Android native environment.');
        return;
      }

      if (!clipText.trim()) {
        onToast('Clipboard is currently empty.');
        return;
      }

      const guard = containsSensitiveCredential(clipText);
      if (guard.sensitive) {
        setSecurityWarning(guard.reason || 'Clipboard contains OTP/password and was NOT saved.');
        return;
      }

      const now = Date.now();
      const item: QuickNoteItem = {
        id: `clip-${now}-${Math.random().toString(36).slice(2, 5)}`,
        title: clipText.trim().split('\n')[0].slice(0, 48) || 'Clipboard Clip',
        content: clipText.trim(),
        category: 'Clipboard',
        pinned: false,
        source: 'clipboard',
        createdAt: now,
        updatedAt: now,
      };
      const saveRes = await saraModulesDb.saveQuickNote(item);
      if (!saveRes.saved) {
        setSecurityWarning(saveRes.error || 'Sensitive item blocked.');
        return;
      }
      setNotes(await saraModulesDb.listQuickNotes());
      onToast('Imported clipboard text as a Quick Note.');
    } catch {
      onToast('Clipboard permission denied. Paste manually below instead.');
    }
  };

  const handleTogglePin = async (note: QuickNoteItem) => {
    const updated: QuickNoteItem = { ...note, pinned: !note.pinned, updatedAt: Date.now() };
    await saraModulesDb.saveQuickNote(updated);
    setNotes(await saraModulesDb.listQuickNotes());
  };

  const handleDelete = async (id: string) => {
    await saraModulesDb.deleteQuickNote(id);
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const handleExportAll = () => {
    const text = notes
      .map((n) => `## ${n.title} [${n.category}]${n.pinned ? ' (PINNED)' : ''}\n${n.content}`)
      .join('\n\n---\n\n');
    const blob = new Blob([text || 'No notes'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sara-quick-notes-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Quick notes exported.');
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
            <h1 className="text-lg font-semibold text-white">Clipboard & Quick Notes</h1>
            <p className="text-xs text-slate-400">
              Manual paste/import only • Password & OTP guard • Pin, categorize & share
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExplicitClipboardImport()}
            className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <ClipboardPaste className="h-3.5 w-3.5" /> Import Clipboard
          </button>
          <button
            type="button"
            onClick={handleExportAll}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
        </div>
      </div>

      {securityWarning && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{securityWarning}</span>
        </div>
      )}

      {/* Composer */}
      <div className="mb-4 space-y-2.5 rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note title (optional)"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category (Quick, Ideas, Tasks)"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={reminderDue}
            onChange={(e) => setReminderDue(e.target.value)}
            placeholder="Optional reminder (e.g. Today 6 PM)"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
        </div>
        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write or paste a quick note (passwords, OTPs, and card CVVs are automatically blocked)..."
          className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-white"
        />
        <div className="flex justify-end gap-2">
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setTitle('');
                setContent('');
                setReminderDue('');
              }}
              className="rounded-xl border border-slate-700 px-3 py-2 text-xs text-slate-300"
            >
              Cancel Edit
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSaveNote('manual')}
            className="flex items-center gap-1.5 rounded-xl bg-violet-500 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-400"
          >
            <Plus className="h-3.5 w-3.5" /> {editingId ? 'Update Note' : 'Save Quick Note'}
          </button>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search quick notes..."
            className="w-full rounded-xl border border-slate-800 bg-slate-900/70 py-2 pl-9 pr-3 text-xs text-white"
          />
        </div>
        <select
          aria-label="Filter Quick Notes category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-200"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Notes List */}
      <div className="grid gap-3 md:grid-cols-2">
        {filteredNotes.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
            No quick notes yet. Save a note or import from clipboard when needed.
          </div>
        ) : (
          filteredNotes.map((note) => (
            <div
              key={note.id}
              className={`rounded-2xl border p-4 ${
                note.pinned
                  ? 'border-cyan-500/45 bg-slate-900/85'
                  : 'border-slate-800 bg-slate-900/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-cyan-400">
                    {note.category} • {note.source}
                    {note.reminderDueText ? ` • Reminder: ${note.reminderDueText}` : ''}
                  </div>
                  <h3 className="text-sm font-semibold text-white">{note.title}</h3>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Pin note"
                    onClick={() => void handleTogglePin(note)}
                    className={`rounded-lg p-1.5 hover:bg-slate-800 ${
                      note.pinned ? 'text-cyan-300' : 'text-slate-400'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Edit note"
                    onClick={() => {
                      setEditingId(note.id);
                      setTitle(note.title);
                      setCategory(note.category);
                      setContent(note.content);
                      setReminderDue(note.reminderDueText || '');
                    }}
                    className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete note"
                    onClick={() => void handleDelete(note.id)}
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-slate-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-2 whitespace-pre-line text-xs text-slate-200">{note.content}</p>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800/80 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    void copyText(note.content);
                    onToast('Copied to clipboard.');
                  }}
                  className="flex items-center gap-1 text-[11px] text-slate-300 hover:text-cyan-300"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
                <button
                  type="button"
                  onClick={() => void shareText(note.title, note.content)}
                  className="flex items-center gap-1 text-[11px] text-slate-300 hover:text-cyan-300"
                >
                  <Share2 className="h-3 w-3" /> Share
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddReminderFromNote(note.title, note.reminderDueText || 'Soon');
                    onToast('Added note to Reminders.');
                  }}
                  className="flex items-center gap-1 text-[11px] text-amber-300 hover:underline"
                >
                  <BellPlus className="h-3 w-3" /> Add Reminder
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
