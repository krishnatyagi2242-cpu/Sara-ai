import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Copy,
  ExternalLink,
  ImagePlus,
  Loader2,
  QrCode,
  Search,
  ShieldAlert,
  Square,
  Trash2,
} from 'lucide-react';
import { GroundingSource, QrScanEntry } from '../types/sara';
import { lookupQrProductApi } from '../services/api';
import { copyText } from '../services/capacitorBridge';
import { assessQrPayloadSafety, decodeBarcodeOrQrFromSource } from '../services/qrSafety';
import { saraModulesDb } from '../storage/saraModulesDb';

interface QrAssistantScreenProps {
  isOffline: boolean;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const QrAssistantScreen: React.FC<QrAssistantScreenProps> = ({
  isOffline,
  onBack,
  onToast,
}) => {
  const [scanning, setScanning] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [activeScan, setActiveScan] = useState<QrScanEntry | null>(null);
  const [previewConfirmUrl, setPreviewConfirmUrl] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [productSources, setProductSources] = useState<GroundingSource[]>([]);
  const [history, setHistory] = useState<QrScanEntry[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopScanner = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    void saraModulesDb.listQrHistory().then(setHistory);
    return () => stopScanner();
  }, []);

  const recordDecodedPayload = async (rawValue: string, format: string) => {
    const assessment = assessQrPayloadSafety(rawValue);
    const entry: QrScanEntry = {
      id: `qr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      rawValue: rawValue.trim(),
      format,
      kind: assessment.kind,
      safetyLevel: assessment.safetyLevel,
      safetyReasons: assessment.safetyReasons,
      createdAt: Date.now(),
    };
    setActiveScan(entry);
    setProductSources([]);
    setPreviewConfirmUrl(null);
    await saraModulesDb.saveQrScan(entry);
    setHistory((prev) => [entry, ...prev]);
  };

  const handleStartLiveScan = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);
      setTimeout(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        void video.play();
        timerRef.current = window.setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          const hit = await decodeBarcodeOrQrFromSource(
            videoRef.current,
            videoRef.current.videoWidth,
            videoRef.current.videoHeight,
          );
          if (hit) {
            stopScanner();
            void recordDecodedPayload(hit.rawValue, hit.format);
            onToast(`Decoded ${hit.format}. Review safety preview before opening.`);
          }
        }, 420);
      }, 80);
    } catch {
      onToast('Camera permission denied or unavailable. Select a QR image or paste payload instead.');
    }
  };

  const handleScanImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      const hit = await decodeBarcodeOrQrFromSource(img, img.naturalWidth, img.naturalHeight);
      URL.revokeObjectURL(url);
      if (hit) {
        await recordDecodedPayload(hit.rawValue, hit.format);
        onToast(`Decoded ${hit.format} from image.`);
      } else {
        onToast('No readable QR code detected in that image.');
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      onToast('Unable to read image file.');
    };
    img.src = url;
    e.target.value = '';
  };

  const handleProductLookup = async () => {
    if (!activeScan) return;
    if (isOffline) {
      onToast('Internet access is needed for online product lookup.');
      return;
    }
    setLookingUp(true);
    try {
      const res = await lookupQrProductApi(activeScan.rawValue);
      const updated: QrScanEntry = { ...activeScan, productSummary: res.summary };
      setActiveScan(updated);
      setProductSources(res.sources);
      await saraModulesDb.saveQrScan(updated);
      setHistory((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Product lookup failed.');
    } finally {
      setLookingUp(false);
    }
  };

  const activeSafety = activeScan ? assessQrPayloadSafety(activeScan.rawValue) : null;

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-4 md:px-6">
      <div className="mb-4 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            stopScanner();
            onBack();
          }}
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/60 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-lg font-semibold text-white">QR & Barcode Assistant</h1>
          <p className="text-xs text-slate-400">
            Scan codes safely with URL security inspection & preview before opening links
          </p>
        </div>
      </div>

      {scanning && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
          <span className="flex items-center gap-2 font-medium">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
            Camera Active — Scanning for QR / Barcodes
          </span>
          <button
            type="button"
            onClick={stopScanner}
            className="flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
          >
            <Square className="h-3 w-3" /> Stop Scanner
          </button>
        </div>
      )}

      <div className="mb-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => (scanning ? stopScanner() : void handleStartLiveScan())}
            className="flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Camera className="h-4 w-4" />
            {scanning ? 'Stop Live Scanner' : 'Start Camera Scanner'}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs text-slate-200"
          >
            <ImagePlus className="h-4 w-4" />
            Scan QR Image
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleScanImageFile}
            className="hidden"
          />
        </div>

        {scanning && (
          <div className="mb-3 overflow-hidden rounded-xl border border-slate-700 bg-black">
            <video ref={videoRef} playsInline muted className="max-h-64 w-full object-contain" />
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Or inspect a URL / barcode number safely..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={() => {
              if (!manualInput.trim()) return;
              void recordDecodedPayload(manualInput.trim(), 'MANUAL_INSPECT');
              setManualInput('');
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-medium text-cyan-200"
          >
            <QrCode className="h-3.5 w-3.5" /> Inspect Payload
          </button>
        </div>
      </div>

      {/* Decoded Preview & Security Gate */}
      {activeScan && activeSafety && (
        <div
          className={`mb-4 rounded-2xl border p-4 ${
            activeScan.safetyLevel === 'suspicious'
              ? 'border-rose-500/50 bg-rose-950/20'
              : activeScan.safetyLevel === 'caution'
                ? 'border-amber-500/50 bg-amber-950/20'
                : 'border-emerald-500/40 bg-emerald-950/15'
          }`}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              {activeScan.safetyLevel === 'suspicious' ? (
                <ShieldAlert className="h-4 w-4 text-rose-400" />
              ) : activeScan.safetyLevel === 'caution' ? (
                <AlertTriangle className="h-4 w-4 text-amber-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              )}
              <span className="uppercase text-white">
                {activeScan.kind} • Safety: {activeScan.safetyLevel}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                void copyText(activeScan.rawValue);
                onToast('Decoded value copied.');
              }}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200"
            >
              <Copy className="h-3 w-3" /> Copy
            </button>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 font-mono text-xs text-white break-all">
            {activeScan.rawValue}
          </div>

          <ul className="mt-2 space-y-1 text-xs text-slate-200">
            {activeScan.safetyReasons.map((r, i) => (
              <li key={i}>• {r}</li>
            ))}
          </ul>

          <div className="mt-3 flex flex-wrap gap-2">
            {activeSafety.normalizedUrl && (
              <button
                type="button"
                onClick={() => setPreviewConfirmUrl(activeSafety.normalizedUrl!)}
                className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-slate-700"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Preview & Open Link
              </button>
            )}
            <button
              type="button"
              disabled={lookingUp || isOffline}
              onClick={() => void handleProductLookup()}
              className="flex items-center gap-1.5 rounded-xl bg-violet-500 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-400 disabled:opacity-50"
            >
              {lookingUp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Look Up Info Online
            </button>
          </div>

          {previewConfirmUrl && (
            <div className="mt-3 rounded-xl border border-amber-500/40 bg-slate-950 p-3 text-xs">
              <div className="font-semibold text-amber-300">
                Confirm External Link Destination Before Opening:
              </div>
              <div className="mt-1 break-all font-mono text-slate-200">{previewConfirmUrl}</div>
              <div className="mt-2 flex gap-2">
                <a
                  href={previewConfirmUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setPreviewConfirmUrl(null)}
                  className="rounded-lg bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950"
                >
                  Open in Browser
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewConfirmUrl(null)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {activeScan.productSummary && (
            <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs text-slate-200">
              <div className="mb-1 font-semibold text-cyan-300">Online Info Summary</div>
              <p className="whitespace-pre-line">{activeScan.productSummary}</p>
              {productSources.length > 0 && (
                <div className="mt-2 space-y-1">
                  {productSources.map((s, idx) => (
                    <a
                      key={idx}
                      href={s.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate text-[11px] text-cyan-400 hover:underline"
                    >
                      {s.title}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* History */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-300">
          Scan History ({history.length})
        </h2>
        {history.length === 0 ? (
          <p className="text-xs text-slate-500">No QR or barcode scans recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {history.slice(0, 15).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setActiveScan(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate font-mono text-white">{item.rawValue}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {item.kind.toUpperCase()} • Safety: {item.safetyLevel}
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Delete QR entry"
                  onClick={() => {
                    void saraModulesDb.deleteQrScan(item.id);
                    setHistory((prev) => prev.filter((x) => x.id !== item.id));
                  }}
                  className="rounded p-1 text-rose-400 hover:bg-slate-800"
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
