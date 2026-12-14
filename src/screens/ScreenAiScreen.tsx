import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  Image as ImageIcon,
  MonitorUp,
  Send,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import { LanguagePreference, SaraSettings } from '../types/sara';
import { analyzeScreenApi, ScreenAnalysisResult } from '../services/api';

interface ScreenAiScreenProps {
  settings: SaraSettings;
  language: LanguagePreference;
  isOffline: boolean;
  onUpdateSettings: (updates: Partial<SaraSettings>) => void;
  onSpeakText: (text: string) => void;
  onLogSecurityAction: (action: string, status: 'allowed' | 'confirmed' | 'blocked') => void;
  onNotify: (msg: string) => void;
  onOpenInSmartTouch?: (payload: { ocrText: string; elements: string[] }) => void;
}

const SAMPLE_PROMPTS = [
  'Sara, screen par kya likha hai?',
  'Sara, is page ko samjhao.',
  'Sara, is form ko bharne mein meri madad karo.',
];

export const ScreenAiScreen: React.FC<ScreenAiScreenProps> = ({
  settings,
  language,
  isOffline,
  onUpdateSettings,
  onSpeakText,
  onLogSecurityAction,
  onNotify,
  onOpenInSmartTouch,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState('');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [question, setQuestion] = useState('Sara, screen par kya likha hai?');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScreenAnalysisResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const captureLiveScreen = async () => {
    if (!settings.screenAiConsentGranted) {
      onNotify('Please enable explicit Screen Capture Consent first.');
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      onNotify('Direct screen sharing is unavailable in this WebView; upload a screenshot instead.');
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
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      stream.getTracks().forEach((t) => t.stop());
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setPreviewUrl(dataUrl);
      setMimeType('image/jpeg');
      setImageBase64(dataUrl.split(',')[1] || '');
      onLogSecurityAction('User-authorized screen capture taken for Screen AI', 'confirmed');
      onNotify('Screen captured. Ask Sara anything about this screen.');
    } catch {
      onNotify('Screen capture cancelled or permission denied.');
    }
  };

  const handleUploadScreenshot = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      setPreviewUrl(url);
      setMimeType(file.type || 'image/png');
      setImageBase64(url.includes(',') ? url.split(',')[1] : url);
      onLogSecurityAction(`Uploaded screenshot "${file.name}" for Screen AI`, 'allowed');
    };
    reader.readAsDataURL(file);
  };

  const runAnalysis = async (customPrompt?: string) => {
    const prompt = (customPrompt ?? question).trim();
    if (!imageBase64) {
      onNotify('Capture your screen or upload a screenshot first.');
      return;
    }
    if (isOffline) {
      onNotify('Offline Mode active: Screen AI vision requires an internet connection.');
      return;
    }
    setLoading(true);
    try {
      const analysis = await analyzeScreenApi({
        imageBase64,
        mimeType,
        question: prompt,
        language,
      });
      setResult(analysis);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Screen analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pb-28 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Screen Understanding AI
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            User-initiated screen capture, OCR text extraction, UI breakdown, and form help
          </p>
        </div>

        <label className="flex items-center gap-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 px-4 py-2.5 cursor-pointer">
          <ShieldCheck className="h-4 w-4 text-cyan-500" />
          <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
            Explicit Capture Consent
          </span>
          <input
            type="checkbox"
            checked={settings.screenAiConsentGranted}
            onChange={(e) => {
              onUpdateSettings({ screenAiConsentGranted: e.target.checked });
              onLogSecurityAction(
                `Screen AI consent ${e.target.checked ? 'granted' : 'revoked'}`,
                e.target.checked ? 'confirmed' : 'blocked',
              );
            }}
            className="h-4 w-4 accent-cyan-500"
          />
        </label>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUploadScreenshot}
      />

      <section className="sara-glass rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void captureLiveScreen()}
            className="flex min-h-[44px] items-center gap-2 rounded-2xl bg-cyan-500 px-5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
          >
            <MonitorUp className="h-4 w-4" />
            Capture Screen Now
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap"
          >
            <ImageIcon className="h-4 w-4 text-cyan-500" />
            Upload Screenshot
          </button>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Android APK uses MediaProjection only when you explicitly start capture.
          </span>
        </div>

        {previewUrl && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-black/50">
            <img
              src={previewUrl}
              alt="Captured screen preview"
              className="max-h-72 w-full object-contain"
            />
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {SAMPLE_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setQuestion(p);
                if (imageBase64) void runAnalysis(p);
              }}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 text-xs text-slate-700 dark:text-slate-200 hover:border-cyan-400"
            >
              {p}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runAnalysis();
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask Sara about this screen (Hindi, Hinglish, or English)..."
            className="min-h-[44px] flex-1 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 text-sm text-slate-900 dark:text-white focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !imageBase64}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="h-4 w-4" />
            {loading ? 'Analyzing...' : 'Analyze Screen'}
          </button>
        </form>
      </section>

      {result && (
        <section className="sara-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Eye className="h-5 w-5 text-cyan-500" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Screen Summary & Guidance
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenInSmartTouch && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenInSmartTouch({
                      ocrText: result.ocrText || result.summary,
                      elements: result.detectedElements || [],
                    })
                  }
                  className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-500/15 px-3 text-xs font-semibold text-blue-700 dark:text-blue-200 whitespace-nowrap"
                >
                  Open in Smart Touch
                </button>
              )}
              <button
                type="button"
                onClick={() => onSpeakText(result.summary)}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-700 dark:text-cyan-200"
              >
                <Volume2 className="h-4 w-4" />
                Speak Summary
              </button>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
            {result.summary}
          </p>

          {result.cautionNote && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
              <span>{result.cautionNote}</span>
            </div>
          )}

          {result.detectedElements.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Visible UI Elements & Buttons
              </h3>
              <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs text-slate-700 dark:text-slate-300">
                {result.detectedElements.map((el, idx) => (
                  <li
                    key={`${el}-${idx}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-2"
                  >
                    {el}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.formGuidance && (
            <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                Form & Action Guidance
              </h3>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                {result.formGuidance}
              </p>
            </div>
          )}

          {result.ocrText && (
            <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Extracted OCR Text (OTP Redacted)
              </h3>
              <pre className="max-h-52 overflow-y-auto rounded-2xl bg-slate-100 dark:bg-slate-950 p-3 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap font-sans">
                {result.ocrText}
              </pre>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
