import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Camera,
  Copy,
  Eye,
  ImagePlus,
  Loader2,
  Square,
  Trash2,
  Video,
  WifiOff,
} from 'lucide-react';
import { LanguagePreference, VisionHistoryEntry, VisionMode } from '../types/sara';
import { analyzeCameraVisionApi, CameraVisionResponse } from '../services/api';
import { capturePhotoNativeOrWeb, copyText, isNativeAndroid } from '../services/capacitorBridge';
import { saraModulesDb } from '../storage/saraModulesDb';

interface CameraVisionScreenProps {
  language: LanguagePreference;
  isOffline: boolean;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const MODE_OPTIONS: Array<{ id: VisionMode; label: string; promptHint: string }> = [
  { id: 'describe', label: 'Describe Scene / Objects', promptHint: 'Describe visible objects, scene, and key details.' },
  { id: 'ocr', label: 'Extract Text (OCR)', promptHint: 'Extract all visible text accurately.' },
  { id: 'diagram', label: 'Explain Diagram / Study', promptHint: 'Explain the diagram, chart, equations, or educational visual step by step.' },
  { id: 'document', label: 'Analyze Document', promptHint: 'Summarize the photographed document and highlight key items.' },
  { id: 'qa', label: 'Ask About Image', promptHint: 'Answer my specific question about this image.' },
];

export const CameraVisionScreen: React.FC<CameraVisionScreenProps> = ({
  language,
  isOffline,
  onBack,
  onToast,
}) => {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [mode, setMode] = useState<VisionMode>('describe');
  const [question, setQuestion] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<CameraVisionResponse | null>(null);
  const [history, setHistory] = useState<VisionHistoryEntry[]>([]);
  const [tab, setTab] = useState<'camera' | 'history'>('camera');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    void saraModulesDb.listVisionHistory().then(setHistory);
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleOpenCamera = async () => {
    if (isNativeAndroid()) {
      try {
        const dataUrl = await capturePhotoNativeOrWeb();
        if (dataUrl) {
          setPreviewDataUrl(dataUrl);
          setMimeType('image/jpeg');
          setResult(null);
          return;
        }
      } catch {
        // fallback to WebView video camera if native plugin prompts fallback
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      onToast('Camera permission denied or unavailable on this device. You can upload an image instead.');
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    setPreviewDataUrl(dataUrl);
    setMimeType('image/jpeg');
    setResult(null);
    stopCameraStream();
  };

  const handlePickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewDataUrl(reader.result);
        setMimeType(file.type || 'image/jpeg');
        setResult(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAnalyze = async () => {
    if (!previewDataUrl) {
      onToast('Capture or select an image first.');
      return;
    }
    if (isOffline) {
      onToast('Internet connection is required for Camera Vision AI.');
      return;
    }
    const base64 = previewDataUrl.split(',')[1];
    if (!base64) return;

    setAnalyzing(true);
    try {
      const selectedPrompt =
        question.trim() || MODE_OPTIONS.find((m) => m.id === mode)?.promptHint || 'Analyze image.';
      const res = await analyzeCameraVisionApi({
        imageBase64: base64,
        mimeType,
        mode,
        question: selectedPrompt,
        language,
      });
      setResult(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Vision analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleExplicitSaveToHistory = async () => {
    if (!previewDataUrl || !result) return;
    const entry: VisionHistoryEntry = {
      id: `vis-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      mode,
      question: question.trim() || MODE_OPTIONS.find((m) => m.id === mode)?.label || 'Vision Scan',
      description: result.description,
      ocrText: result.ocrText,
      diagramExplanation: result.diagramExplanation,
      answer: result.answer,
      previewUrl: previewDataUrl,
      mimeType,
      savedAt: Date.now(),
    };
    await saraModulesDb.saveVisionEntry(entry);
    setHistory((prev) => [entry, ...prev]);
    onToast('Image & Vision analysis saved to History.');
  };

  const handleDeleteHistory = async (id: string) => {
    await saraModulesDb.deleteVisionEntry(id);
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-4 md:px-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onBack();
            }}
            aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/60 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-lg font-semibold text-white">Camera Vision AI</h1>
            <p className="text-xs text-slate-400">
              Permission-based object description, OCR, diagram study & image Q&A
            </p>
          </div>
        </div>

        <div className="flex rounded-xl border border-slate-700/60 bg-slate-900/80 p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab('camera')}
            className={`rounded-lg px-3 py-1.5 font-medium ${
              tab === 'camera' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            Capture & Analyze
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-lg px-3 py-1.5 font-medium ${
              tab === 'history' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            Saved ({history.length})
          </button>
        </div>
      </div>

      {cameraOpen && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
          <span className="flex items-center gap-2 font-medium">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
            Camera Active — visible indicator on while live preview is open
          </span>
          <button
            type="button"
            onClick={stopCameraStream}
            className="flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
          >
            <Square className="h-3 w-3" /> Stop Camera
          </button>
        </div>
      )}

      {isOffline && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Camera capture still works offline, while AI Vision analysis requires internet access.</span>
        </div>
      )}

      {tab === 'camera' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="mb-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleOpenCamera()}
                className="flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <Camera className="h-4 w-4" />
                Open Camera
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/50"
              >
                <ImagePlus className="h-4 w-4" />
                Select Photo
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePickImage}
                className="hidden"
              />
            </div>

            {cameraOpen && (
              <div className="mb-3 overflow-hidden rounded-xl border border-slate-700 bg-black">
                <video ref={videoRef} playsInline muted className="max-h-72 w-full object-contain" />
                <div className="flex justify-center gap-3 bg-slate-950 p-3">
                  <button
                    type="button"
                    onClick={handleCaptureFrame}
                    className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-slate-950"
                  >
                    <Video className="h-4 w-4" />
                    Capture Frame
                  </button>
                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {previewDataUrl && !cameraOpen && (
              <div className="mb-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/70 p-2">
                <img
                  src={previewDataUrl}
                  alt="Captured preview"
                  className="mx-auto max-h-64 rounded-lg object-contain"
                />
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                    mode === opt.id
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Optional custom question about this photo..."
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={!previewDataUrl || analyzing || isOffline}
                onClick={() => void handleAnalyze()}
                className="flex items-center justify-center gap-2 rounded-xl bg-violet-500 px-5 py-2.5 text-xs font-semibold text-white hover:bg-violet-400 disabled:opacity-50"
              >
                {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                {analyzing ? 'Analyzing...' : 'Analyze Photo'}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Privacy: Images are NOT saved to Image History automatically unless you click Save.
            </p>
          </div>

          {result && (
            <div className="space-y-3 rounded-2xl border border-cyan-500/30 bg-slate-900/75 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-cyan-300">Vision Analysis Result</h2>
                <button
                  type="button"
                  onClick={() => void handleExplicitSaveToHistory()}
                  className="flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs text-cyan-200 hover:bg-cyan-500/25"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  Save to Image History (Opt-in)
                </button>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-300">Answer & Insights</h3>
                <p className="mt-1 whitespace-pre-line text-sm text-white">{result.answer}</p>
              </div>

              {result.description && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-300">Scene / Objects</h3>
                  <p className="mt-1 whitespace-pre-line text-xs text-slate-300">{result.description}</p>
                </div>
              )}

              {result.diagramExplanation && (
                <div className="rounded-xl border border-violet-500/30 bg-violet-950/20 p-3">
                  <h3 className="text-xs font-semibold text-violet-300">Diagram / Study Explanation</h3>
                  <p className="mt-1 whitespace-pre-line text-xs text-slate-200">
                    {result.diagramExplanation}
                  </p>
                </div>
              )}

              {result.ocrText && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <div className="mb-1 flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-300">Extracted Text (OCR)</h3>
                    <button
                      type="button"
                      onClick={() => {
                        void copyText(result.ocrText);
                        onToast('OCR text copied.');
                      }}
                      className="flex items-center gap-1 text-[11px] text-cyan-300 hover:underline"
                    >
                      <Copy className="h-3 w-3" /> Copy OCR
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap font-mono text-xs text-slate-200">
                    {result.ocrText}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {history.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
              No saved Vision photos. Nothing is saved unless you explicitly opt in after scanning.
            </div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="flex gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3"
              >
                <img
                  src={item.previewUrl}
                  alt={item.question}
                  className="h-20 w-20 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-cyan-400">
                        {item.mode}
                      </span>
                      <h3 className="text-xs font-semibold text-white">{item.question}</h3>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete saved vision entry"
                      onClick={() => void handleDeleteHistory(item.id)}
                      className="rounded-lg p-1.5 text-rose-400 hover:bg-slate-800"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-300">{item.answer}</p>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
