import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Copy,
  History,
  Languages,
  Loader2,
  Mic,
  Share2,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  AiProviderId,
  LanguagePreference,
  ManagedProviderId,
  ManagedProviderStatus,
  TranslationHistoryEntry,
  TranslationLanguageCode,
  TtsProviderId,
} from '../types/sara';
import { translateTextApi } from '../services/api';
import { copyText, shareText } from '../services/capacitorBridge';
import { voiceEngine } from '../services/voiceEngine';
import { saraModulesDb } from '../storage/saraModulesDb';

interface TranslatorScreenProps {
  defaultProvider: AiProviderId;
  ttsProvider: TtsProviderId;
  voiceId: string;
  voiceSpeed: number;
  voicePitch: number;
  voiceVolume: number;
  providerStatuses: Record<ManagedProviderId, ManagedProviderStatus>;
  isOffline: boolean;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const LANGUAGES: Array<{ code: TranslationLanguageCode; label: string }> = [
  { code: 'auto', label: 'Auto Detect' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'hinglish', label: 'Hinglish' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ar', label: 'Arabic' },
  { code: 'bn', label: 'Bengali' },
  { code: 'mr', label: 'Marathi' },
  { code: 'ta', label: 'Tamil' },
];

export const TranslatorScreen: React.FC<TranslatorScreenProps> = ({
  defaultProvider,
  ttsProvider,
  voiceId,
  voiceSpeed,
  voicePitch,
  voiceVolume,
  providerStatuses,
  isOffline,
  onBack,
  onToast,
}) => {
  const [provider, setProvider] = useState<'gemini' | 'groq'>(
    defaultProvider === 'groq' ? 'groq' : 'gemini',
  );
  const [mode, setMode] = useState<'text' | 'voice' | 'conversation'>('text');
  const [sourceLang, setSourceLang] = useState<TranslationLanguageCode>('auto');
  const [targetLang, setTargetLang] = useState<TranslationLanguageCode>('hi');
  const [sourceText, setSourceText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [detectedSourceLang, setDetectedSourceLang] = useState('');
  const [pronunciation, setPronunciation] = useState('');
  const [loading, setLoading] = useState(false);
  const [listeningMic, setListeningMic] = useState(false);
  const [history, setHistory] = useState<TranslationHistoryEntry[]>([]);
  const [convoTurns, setConvoTurns] = useState<
    Array<{ speaker: 'A' | 'B'; original: string; translated: string; pronunciation: string }>
  >([]);

  useEffect(() => {
    void saraModulesDb.listTranslations().then(setHistory);
  }, []);

  const runTranslate = async (
    textToTranslate: string,
    src: TranslationLanguageCode,
    tgt: TranslationLanguageCode,
    speakerTurn?: 'A' | 'B',
  ) => {
    const clean = textToTranslate.trim();
    if (!clean) {
      onToast('Enter or speak text to translate.');
      return;
    }
    if (isOffline) {
      onToast('Translation requires an internet connection.');
      return;
    }

    setLoading(true);
    try {
      const res = await translateTextApi({
        text: clean,
        sourceLang: src,
        targetLang: tgt,
        provider,
      });
      setTranslatedText(res.translatedText);
      setDetectedSourceLang(res.detectedSourceLang);
      setPronunciation(res.pronunciation);

      const entry: TranslationHistoryEntry = {
        id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sourceText: clean,
        translatedText: res.translatedText,
        detectedSourceLang: res.detectedSourceLang,
        targetLang: tgt,
        pronunciation: res.pronunciation,
        mode,
        providerUsed: res.providerUsed,
        createdAt: Date.now(),
      };
      await saraModulesDb.saveTranslation(entry);
      setHistory((prev) => [entry, ...prev]);

      if (speakerTurn) {
        setConvoTurns((prev) => [
          {
            speaker: speakerTurn,
            original: clean,
            translated: res.translatedText,
            pronunciation: res.pronunciation,
          },
          ...prev,
        ]);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwapLanguages = () => {
    if (sourceLang === 'auto') {
      setSourceLang(targetLang);
      setTargetLang('en');
    } else {
      const prevSrc = sourceLang;
      setSourceLang(targetLang);
      setTargetLang(prevSrc);
    }
    if (translatedText) {
      setSourceText(translatedText);
      setTranslatedText('');
      setPronunciation('');
    }
  };

  const handleVoiceCapture = async (speakerTurn?: 'A' | 'B') => {
    if (listeningMic) {
      await voiceEngine.stopContinuousSession();
      setListeningMic(false);
      return;
    }
    voiceEngine.unlockAudio();
    setListeningMic(true);
    const listenLang: LanguagePreference =
      targetLang === 'en' && sourceLang === 'hi' ? 'hi' : 'bilingual';
    const started = await voiceEngine.startContinuousSession({
      language: listenLang,
      onInterim: (txt) => setSourceText(txt),
      onCommand: (txt) => {
        setSourceText(txt);
        void voiceEngine.stopContinuousSession();
        setListeningMic(false);
        const src = speakerTurn === 'B' ? targetLang : sourceLang;
        const tgt = speakerTurn === 'B' ? (sourceLang === 'auto' ? 'en' : sourceLang) : targetLang;
        void runTranslate(txt, src, tgt, speakerTurn);
      },
      onError: (msg) => {
        setListeningMic(false);
        onToast(msg);
      },
    });
    if (!started) setListeningMic(false);
  };

  const handleSpeakOutput = (textToSpeak: string, langCode: TranslationLanguageCode) => {
    if (!textToSpeak) return;
    voiceEngine.unlockAudio();
    void voiceEngine.speak({
      text: textToSpeak,
      provider: ttsProvider,
      voice: voiceId,
      language: langCode === 'hi' || langCode === 'hinglish' ? 'hi' : 'en',
      speed: voiceSpeed,
      pitch: voicePitch,
      volume: voiceVolume,
      muted: false,
    });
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
            <h1 className="text-lg font-semibold text-white">Universal Translator</h1>
            <p className="text-xs text-slate-400">
              Text, Voice & Conversation Mode • Gemini or Groq • Pronunciation & TTS
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Translation AI Provider"
            value={provider}
            onChange={(e) => setProvider(e.target.value as 'gemini' | 'groq')}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="gemini">
              Gemini ({providerStatuses.gemini.status === 'connected' ? 'Connected' : 'Check Key'})
            </option>
            <option value="groq">
              Groq ({providerStatuses.groq.status === 'connected' ? 'Connected' : 'Disconnected'})
            </option>
          </select>
        </div>
      </div>

      {/* Mode Switch */}
      <div className="mb-4 flex gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-1 text-xs">
        {(['text', 'voice', 'conversation'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`flex-1 rounded-lg py-2 font-medium capitalize transition ${
              mode === m ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            {m} Mode
          </button>
        ))}
      </div>

      {/* Language Selector Row */}
      <div className="mb-4 flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
        <select
          aria-label="Source language"
          value={sourceLang}
          onChange={(e) => setSourceLang(e.target.value as TranslationLanguageCode)}
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        >
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          aria-label="Swap languages"
          onClick={handleSwapLanguages}
          className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-cyan-300 hover:border-cyan-400"
        >
          <ArrowLeftRight className="h-4 w-4" />
        </button>

        <select
          aria-label="Target language"
          value={targetLang}
          onChange={(e) => setTargetLang(e.target.value as TranslationLanguageCode)}
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        >
          {LANGUAGES.filter((l) => l.code !== 'auto').map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      </div>

      {mode === 'conversation' ? (
        <div className="mb-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="mb-3 text-xs text-slate-300">
            Two-way live conversation helper: tap Speaker A or Speaker B mic to translate alternating turns aloud.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void handleVoiceCapture('A')}
              className="flex items-center justify-center gap-2 rounded-xl bg-cyan-500 py-3 text-xs font-semibold text-slate-950"
            >
              {listeningMic ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              Speak Person A ({LANGUAGES.find((l) => l.code === sourceLang)?.label})
            </button>
            <button
              type="button"
              onClick={() => void handleVoiceCapture('B')}
              className="flex items-center justify-center gap-2 rounded-xl bg-violet-500 py-3 text-xs font-semibold text-white"
            >
              {listeningMic ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              Speak Person B ({LANGUAGES.find((l) => l.code === targetLang)?.label})
            </button>
          </div>
          {convoTurns.length > 0 && (
            <div className="mt-4 space-y-2">
              {convoTurns.map((turn, idx) => (
                <div key={idx} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
                  <div className="font-semibold text-cyan-300">Speaker {turn.speaker}</div>
                  <div className="mt-1 text-slate-400">{turn.original}</div>
                  <div className="mt-1 text-sm font-medium text-white">{turn.translated}</div>
                  {turn.pronunciation && (
                    <div className="mt-1 text-[11px] italic text-slate-400">
                      Pronunciation: {turn.pronunciation}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mb-4 space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <textarea
            rows={3}
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            placeholder="Enter text or tap Mic to dictate..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleVoiceCapture()}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium ${
                listeningMic
                  ? 'bg-rose-500 text-white'
                  : 'border border-slate-700 bg-slate-800 text-slate-200 hover:border-cyan-400/50'
              }`}
            >
              {listeningMic ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              {listeningMic ? 'Stop Listening' : 'Voice Input'}
            </button>
            <button
              type="button"
              disabled={loading || isOffline}
              onClick={() => void runTranslate(sourceText, sourceLang, targetLang)}
              className="flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4" />}
              {loading ? 'Translating...' : 'Translate'}
            </button>
          </div>
        </div>
      )}

      {translatedText && (
        <div className="mb-5 rounded-2xl border border-cyan-500/35 bg-slate-900/80 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-cyan-400">
              {detectedSourceLang ? `Detected: ${detectedSourceLang} → ` : ''}
              {LANGUAGES.find((l) => l.code === targetLang)?.label}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Listen pronunciation"
                onClick={() => handleSpeakOutput(translatedText, targetLang)}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-cyan-300 hover:border-cyan-400"
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Copy translation"
                onClick={() => {
                  void copyText(translatedText);
                  onToast('Translation copied.');
                }}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:border-cyan-400"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Share translation"
                onClick={() => void shareText('SARA Translation', translatedText)}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:border-cyan-400"
              >
                <Share2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <p className="text-base font-medium text-white">{translatedText}</p>
          {pronunciation && (
            <p className="mt-2 text-xs italic text-slate-300">Pronunciation: {pronunciation}</p>
          )}
        </div>
      )}

      {/* History */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-300">
            <History className="h-4 w-4 text-cyan-400" />
            Translation History ({history.length})
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => {
                void saraModulesDb.clearTranslations();
                setHistory([]);
              }}
              className="text-[11px] text-rose-400 hover:underline"
            >
              Clear All
            </button>
          )}
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-slate-500">No saved translations yet.</p>
        ) : (
          <div className="space-y-2">
            {history.slice(0, 20).map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-slate-400">
                    {item.detectedSourceLang} → {item.targetLang.toUpperCase()} ({item.providerUsed})
                  </div>
                  <div className="mt-0.5 text-slate-300">{item.sourceText}</div>
                  <div className="mt-1 font-medium text-white">{item.translatedText}</div>
                </div>
                <button
                  type="button"
                  aria-label="Delete translation"
                  onClick={() => {
                    void saraModulesDb.deleteTranslation(item.id);
                    setHistory((prev) => prev.filter((x) => x.id !== item.id));
                  }}
                  className="rounded-lg p-1.5 text-rose-400 hover:bg-slate-800"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
