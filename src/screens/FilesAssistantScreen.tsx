import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileText,
  FolderOpen,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FileHistoryEntry, LanguagePreference } from '../types/sara';
import { analyzeFileApi, FileAnalysisResult } from '../services/api';
import { shareText } from '../services/capacitorBridge';

interface FilesAssistantScreenProps {
  files: FileHistoryEntry[];
  language: LanguagePreference;
  isOffline: boolean;
  onAddFile: (entry: FileHistoryEntry) => void;
  onUpdateFile: (id: string, updates: Partial<FileHistoryEntry>) => void;
  onDeleteFile: (id: string) => void;
  onNotify: (msg: string) => void;
}

async function extractDocxText(arrayBuffer: ArrayBuffer): Promise<string> {
  // Parse ZIP entries locally to find word/document.xml and inflate if DEFLATE
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  let offset = 0;

  while (offset + 30 <= bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const compression = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const name = new TextDecoder().decode(bytes.slice(nameStart, nameStart + nameLen));
    const dataStart = nameStart + nameLen + extraLen;
    const dataSlice = bytes.slice(dataStart, dataStart + compSize);

    if (name === 'word/document.xml') {
      let xmlText = '';
      if (compression === 0) {
        xmlText = new TextDecoder().decode(dataSlice);
      } else if (compression === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const stream = new Blob([dataSlice]).stream().pipeThrough(ds);
        xmlText = await new Response(stream).text();
      }
      if (xmlText) {
        return xmlText
          .replace(/<\/w:p>/g, '\n')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+\n/g, '\n')
          .replace(/[ \t]+/g, ' ')
          .trim();
      }
    }
    offset = dataStart + compSize;
  }
  return '';
}

export const FilesAssistantScreen: React.FC<FilesAssistantScreenProps> = ({
  files,
  language,
  isOffline,
  onAddFile,
  onUpdateFile,
  onDeleteFile,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(files[0]?.id || null);
  const [question, setQuestion] = useState('Summarize the key points from this file.');
  const [searchQuery, setSearchQuery] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<FileAnalysisResult | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [pendingBinary, setPendingBinary] = useState<
    Record<string, { mimeType: string; dataBase64: string }>
  >({});
  const pickerRef = useRef<HTMLInputElement | null>(null);

  const selectedFile = files.find((f) => f.id === selectedId) || files[0] || null;

  const matchingLines = useMemo(() => {
    if (!selectedFile || !searchQuery.trim()) return [];
    const q = searchQuery.trim().toLowerCase();
    return selectedFile.textContent
      .split(/\r?\n/)
      .filter((line) => line.toLowerCase().includes(q))
      .slice(0, 20);
  }, [searchQuery, selectedFile]);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      onNotify('Selected file exceeds 8MB limit.');
      return;
    }

    const lowerName = file.name.toLowerCase();
    const id = `file-${Date.now()}`;

    if (lowerName.endsWith('.docx')) {
      try {
        const buf = await file.arrayBuffer();
        const extracted = await extractDocxText(buf);
        const entry: FileHistoryEntry = {
          id,
          name: file.name,
          kind: 'docx',
          sizeBytes: file.size,
          textContent: extracted || 'DOCX opened (no plain XML text extracted).',
          createdAt: Date.now(),
        };
        onAddFile(entry);
        setSelectedId(id);
        onNotify(`Loaded DOCX "${file.name}".`);
      } catch {
        onNotify('Could not parse this DOCX file.');
      }
      return;
    }

    if (file.type === 'application/pdf' || file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        setPendingBinary((prev) => ({
          ...prev,
          [id]: {
            mimeType: file.type || (file.type.startsWith('image/') ? 'image/jpeg' : 'application/pdf'),
            dataBase64: base64,
          },
        }));
        const entry: FileHistoryEntry = {
          id,
          name: file.name,
          kind: file.type === 'application/pdf' ? 'pdf' : 'image',
          sizeBytes: file.size,
          textContent: 'Run AI Analyze to extract OCR/PDF text.',
          createdAt: Date.now(),
        };
        onAddFile(entry);
        setSelectedId(id);
        onNotify(`Selected "${file.name}". Tap AI Analyze to extract & summarize.`);
      };
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const kind: FileHistoryEntry['kind'] = lowerName.endsWith('.csv') ? 'csv' : 'txt';
      const entry: FileHistoryEntry = {
        id,
        name: file.name,
        kind,
        sizeBytes: file.size,
        textContent: String(reader.result || '').slice(0, 40000),
        createdAt: Date.now(),
      };
      onAddFile(entry);
      setSelectedId(id);
      onNotify(`Loaded "${file.name}" into Files Assistant.`);
    };
    reader.readAsText(file);
  };

  const handleAnalyzeSelected = async () => {
    if (!selectedFile) return;
    if (isOffline) {
      onNotify('Offline Mode: You can still search local text and create notes, but AI PDF/OCR requires internet.');
      return;
    }
    const bin = pendingBinary[selectedFile.id];
    setAnalyzing(true);
    try {
      const res = await analyzeFileApi({
        fileName: selectedFile.name,
        mimeType: bin?.mimeType || 'text/plain',
        dataBase64: bin?.dataBase64,
        textContent: bin ? undefined : selectedFile.textContent,
        question,
        language,
      });
      setAnalysis(res);
      onUpdateFile(selectedFile.id, {
        summary: res.summary,
        textContent: res.extractedText || selectedFile.textContent,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'File analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteBody.trim()) return;
    const title = noteTitle.trim() || `Sara Note ${new Date().toLocaleTimeString()}`;
    const body = noteBody.trim();
    const entry: FileHistoryEntry = {
      id: `note-${Date.now()}`,
      name: title.endsWith('.txt') || title.endsWith('.md') ? title : `${title}.txt`,
      kind: 'note',
      sizeBytes: body.length,
      textContent: body,
      createdAt: Date.now(),
    };
    onAddFile(entry);
    setSelectedId(entry.id);
    setNoteTitle('');
    setNoteBody('');
    onNotify(`Note "${entry.name}" saved locally.`);
  };

  const exportFileText = (entry: FileHistoryEntry) => {
    const content = entry.summary
      ? `# ${entry.name}\n\nSummary:\n${entry.summary}\n\nContent:\n${entry.textContent}`
      : entry.textContent;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = entry.name.includes('.') ? entry.name : `${entry.name}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported "${entry.name}".`);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pb-28 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Files & Notes Assistant
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Browse user-selected PDF, DOCX, TXT, CSV, and Images · OCR, search, notes, and export
          </p>
        </div>

        <button
          type="button"
          onClick={() => pickerRef.current?.click()}
          className="flex min-h-[44px] items-center gap-2 rounded-2xl bg-cyan-500 px-5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
        >
          <FolderOpen className="h-4 w-4" />
          Select File
        </button>
      </header>

      <input
        ref={pickerRef}
        type="file"
        accept=".pdf,.txt,.csv,.docx,.md,.json,image/*"
        className="hidden"
        onChange={(e) => void handleFilePick(e)}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: File History & Quick Note Creator */}
        <div className="space-y-5 lg:col-span-5">
          <section className="sara-glass rounded-3xl p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Create Note / Text Document
            </h2>
            <form onSubmit={handleCreateNote} className="space-y-2.5">
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Document title (e.g. Meeting_Notes)"
                className="min-h-[42px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              />
              <textarea
                rows={3}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Write notes or paste text to save locally and search..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-cyan-500/20 border border-cyan-500/40 px-4 text-xs font-semibold text-white dark:text-cyan-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Document
              </button>
            </form>
          </section>

          <section className="sara-glass rounded-3xl p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              File History ({files.length})
            </h2>
            {files.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No files opened yet. Select a PDF, DOCX, TXT, CSV, or image to inspect.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {files.map((f) => (
                  <div
                    key={f.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-3 transition-colors ${
                      selectedFile?.id === f.id
                        ? 'border-cyan-500/60 bg-cyan-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(f.id);
                        setAnalysis(null);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <FileText className="h-4 w-4 shrink-0 text-cyan-500" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {f.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {f.kind.toUpperCase()} · {Math.max(1, Math.round(f.sizeBytes / 1024))} KB
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${f.name}`}
                      onClick={() => onDeleteFile(f.id)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Active Document Search, AI Analysis, Export & Share */}
        <div className="lg:col-span-7">
          {selectedFile ? (
            <section className="sara-glass rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                    {selectedFile.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedFile.kind.toUpperCase()} · Added{' '}
                    {new Date(selectedFile.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportFileText(selectedFile)}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={() => void shareText(selectedFile.name, selectedFile.summary || selectedFile.textContent)}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Share
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask Sara to summarize, translate, or extract data..."
                  className="min-h-[42px] flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => void handleAnalyzeSelected()}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {analyzing ? 'Analyzing...' : 'AI Analyze & OCR'}
                </button>
              </div>

              {(analysis?.summary || selectedFile.summary) && (
                <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4 space-y-2">
                  <div className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                    Summary
                  </div>
                  <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                    {analysis?.summary || selectedFile.summary}
                  </p>
                  {analysis?.keyPoints && analysis.keyPoints.length > 0 && (
                    <ul className="list-disc pl-4 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                      {analysis.keyPoints.map((kp, i) => (
                        <li key={i}>{kp}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search inside this document locally..."
                  className="min-h-[40px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {searchQuery.trim() && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-1">
                  <div className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-300">
                    Search matches ({matchingLines.length})
                  </div>
                  {matchingLines.length === 0 ? (
                    <p className="text-xs text-slate-400">No matching lines found.</p>
                  ) : (
                    matchingLines.map((line, idx) => (
                      <p key={idx} className="text-xs text-slate-700 dark:text-slate-200">
                        {line}
                      </p>
                    ))
                  )}
                </div>
              )}

              <pre className="max-h-80 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap font-sans">
                {selectedFile.textContent}
              </pre>
            </section>
          ) : (
            <section className="sara-glass rounded-3xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Select a PDF, DOCX, TXT, CSV, or image—or create a note on the left—to inspect, search, summarize, and export it.
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
