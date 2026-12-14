import React, { useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  Battery,
  Camera,
  Contact,
  Flashlight,
  MessageCircle,
  MessageSquare,
  Pause,
  Phone,
  Play,
  RotateCcw,
  Sliders,
  Smartphone,
  Sun,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import { ContactItem, TimerItem } from '../types/sara';
import {
  capturePhotoNativeOrWeb,
  DeviceTelemetryInfo,
  getRealDeviceTelemetry,
  isNativeAndroid,
  launchTargetApp,
  openPhoneDialer,
  openSmsComposer,
  openWhatsAppChat,
  setDeviceBrightness,
  setDeviceVolume,
} from '../services/capacitorBridge';

interface PhoneControlScreenProps {
  flashlightOn: boolean;
  brightness: number;
  volume: number;
  contacts: ContactItem[];
  timers: TimerItem[];
  emergencyHalted: boolean;
  onToggleFlashlight: () => void;
  onChangeBrightness: (val: number) => void;
  onChangeVolume: (val: number) => void;
  onCreateTimer: (label: string, seconds: number) => void;
  onToggleTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onDeleteTimer: (id: string) => void;
  onRequestConfirmation: (opts: {
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  }) => void;
  onLogSecurityAction: (action: string, status: 'allowed' | 'confirmed' | 'blocked') => void;
}

export const PhoneControlScreen: React.FC<PhoneControlScreenProps> = ({
  flashlightOn,
  brightness,
  volume,
  contacts,
  timers,
  emergencyHalted,
  onToggleFlashlight,
  onChangeBrightness,
  onChangeVolume,
  onCreateTimer,
  onToggleTimer,
  onResetTimer,
  onDeleteTimer,
  onRequestConfirmation,
  onLogSecurityAction,
}) => {
  const [telemetry, setTelemetry] = useState<DeviceTelemetryInfo | null>(null);
  const [dialNumber, setDialNumber] = useState('');
  const [smsNumber, setSmsNumber] = useState('');
  const [smsText, setSmsText] = useState('');
  const [waNumber, setWaNumber] = useState('');
  const [waText, setWaText] = useState('Hi! Sent via SARA AI.');
  const [timerMinutes, setTimerMinutes] = useState(5);
  const [timerLabel, setTimerLabel] = useState('Focus Timer');

  const [cameraOpen, setCameraOpen] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    getRealDeviceTelemetry().then(setTelemetry).catch(() => {});
  }, []);

  const stopCameraStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const handleOpenCamera = async () => {
    if (emergencyHalted) {
      onLogSecurityAction('Camera blocked while Emergency Stop active', 'blocked');
      return;
    }
    setCameraError(null);
    setCapturedImage(null);
    if (isNativeAndroid()) {
      try {
        const dataUrl = await capturePhotoNativeOrWeb();
        if (dataUrl) {
          setCapturedImage(dataUrl);
          setCameraOpen(true);
          onLogSecurityAction('Captured photo via Capacitor Android Camera', 'allowed');
          return;
        }
      } catch (err) {
        setCameraError(err instanceof Error ? err.message : 'Camera error');
      }
    }

    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
      onLogSecurityAction('Opened live camera viewfinder', 'allowed');
    } catch {
      setCameraError('Camera permission denied or camera hardware unavailable in this browser.');
    }
  };

  const takeSnapshot = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    setCapturedImage(canvas.toDataURL('image/jpeg', 0.88));
    stopCameraStream();
  };

  const guardSensitive = (
    title: string,
    description: string,
    confirmLabel: string,
    exec: () => void,
  ) => {
    if (emergencyHalted) {
      onLogSecurityAction(`Blocked sensitive action: ${title}`, 'blocked');
      return;
    }
    onRequestConfirmation({
      title,
      description,
      confirmLabel,
      onConfirm: () => {
        onLogSecurityAction(title, 'confirmed');
        exec();
      },
    });
  };

  const appShortcuts = [
    { name: 'YouTube', pkg: 'com.google.android.youtube', url: 'https://www.youtube.com' },
    { name: 'WhatsApp', pkg: 'com.whatsapp', url: 'https://wa.me/' },
    { name: 'Google Maps', pkg: 'com.google.android.apps.maps', url: 'https://maps.google.com' },
    { name: 'Chrome', pkg: 'com.android.chrome', url: 'https://www.google.com' },
  ];

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-24 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Phone Control
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Android Capacitor hardware controls, device telemetry, calls, SMS, and timers
          </p>
        </div>
        <span className="font-mono-tech text-xs text-cyan-700 dark:text-cyan-300">
          {isNativeAndroid() ? 'Android Native Bridge' : 'Web + Capacitor Hybrid'}
        </span>
      </header>

      {emergencyHalted && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
          Emergency Stop is active. Sensitive phone actions are locked until you re-arm Sara in the Security Dashboard.
        </div>
      )}

      {/* Top Hardware & Telemetry Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* Flashlight & Camera */}
        <section className="sara-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-semibold">
            <Flashlight className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
            Optics & Flashlight
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onToggleFlashlight}
              className={`flex min-h-[72px] flex-col items-start justify-between rounded-2xl border p-3.5 transition-all ${
                flashlightOn
                  ? 'border-cyan-500 bg-cyan-500/15 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
              }`}
            >
              <Flashlight className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
              <div className="text-left">
                <div className="text-sm font-semibold">Flashlight</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {flashlightOn ? 'On' : 'Off'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleOpenCamera}
              className="flex min-h-[72px] flex-col items-start justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3.5 text-slate-700 dark:text-slate-300 hover:border-cyan-500/40 hover:bg-slate-100 dark:hover:bg-slate-900 transition-all"
            >
              <Camera className="h-5 w-5 text-blue-600 dark:text-blue-300" />
              <div className="text-left">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  Camera
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Capture Photo</div>
              </div>
            </button>
          </div>
        </section>

        {/* Brightness & Volume */}
        <section className="sara-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-semibold">
            <Sliders className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
            Brightness & Volume
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <Sun className="h-3.5 w-3.5 text-amber-500 dark:text-amber-300" />
                  Brightness
                </span>
                <span className="font-mono-tech text-cyan-700 dark:text-cyan-300">
                  {brightness}%
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                value={brightness}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChangeBrightness(val);
                  void setDeviceBrightness(val);
                }}
                className="w-full accent-cyan-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <Volume2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
                  Media Volume
                </span>
                <span className="font-mono-tech text-cyan-700 dark:text-cyan-300">{volume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChangeVolume(val);
                  void setDeviceVolume('music', val);
                }}
                className="w-full accent-cyan-500"
              />
            </div>
          </div>
        </section>

        {/* Battery & Device Information */}
        <section className="sara-glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-semibold">
            <Smartphone className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
            Battery & Device Info
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200 dark:border-slate-800/80">
              <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <Battery className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
                Battery
              </div>
              <div className="mt-1 font-mono-tech text-sm font-semibold text-slate-900 dark:text-white">
                {telemetry?.batteryLevel !== null && telemetry?.batteryLevel !== undefined
                  ? `${telemetry.batteryLevel}% ${telemetry.isCharging ? '· Charging' : ''}`
                  : 'Web Managed'}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200 dark:border-slate-800/80">
              <div className="text-slate-500 dark:text-slate-400">Platform</div>
              <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
                {telemetry?.platform || 'Detecting...'}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200 dark:border-slate-800/80">
              <div className="text-slate-500 dark:text-slate-400">Display</div>
              <div className="mt-1 font-mono-tech text-sm font-semibold text-slate-900 dark:text-white">
                {telemetry?.screen || '—'}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200 dark:border-slate-800/80">
              <div className="text-slate-500 dark:text-slate-400">CPU Cores</div>
              <div className="mt-1 font-mono-tech text-sm font-semibold text-slate-900 dark:text-white">
                {telemetry?.cores || '—'} threads
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Applications + Contacts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="sara-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-semibold">
            <AppWindow className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
            Applications Launcher
          </div>
          <div className="grid grid-cols-2 gap-3">
            {appShortcuts.map((app) => (
              <button
                key={app.name}
                type="button"
                onClick={() => {
                  onLogSecurityAction(`Launched ${app.name}`, 'allowed');
                  void launchTargetApp(app.pkg, app.url);
                }}
                className="flex min-h-[54px] items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-3 text-sm font-medium text-slate-900 dark:text-white hover:border-cyan-500/40 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
              >
                <span>{app.name}</span>
                <span className="text-xs text-cyan-600 dark:text-cyan-400">Open</span>
              </button>
            ))}
          </div>
        </section>

        <section className="sara-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-semibold">
              <Contact className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
              Quick Contacts
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Tap to fill dialer / SMS
            </span>
          </div>
          <div className="space-y-2">
            {contacts.map((ct) => (
              <div
                key={ct.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {ct.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tech">
                    {ct.phone} · {ct.relation}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setDialNumber(ct.phone);
                      setSmsNumber(ct.phone);
                      setWaNumber(ct.phone);
                    }}
                    className="min-h-[36px] rounded-lg bg-slate-200 dark:bg-slate-800 px-3 text-xs font-medium text-cyan-700 dark:text-cyan-300 hover:bg-slate-300 dark:hover:bg-slate-700"
                  >
                    Select
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Calls, SMS & WhatsApp */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Calls */}
        <section className="sara-glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-semibold">
            <Phone className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
            Calls
          </div>
          <input
            type="tel"
            value={dialNumber}
            onChange={(e) => setDialNumber(e.target.value)}
            placeholder="+91 98765 43210"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white font-mono-tech placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={!dialNumber.trim()}
            onClick={() =>
              guardSensitive(
                'Confirm Phone Call',
                `Open phone dialer for ${dialNumber.trim()}?`,
                'Open Dialer',
                () => void openPhoneDialer(dialNumber.trim()),
              )
            }
            className="min-h-[44px] w-full rounded-xl bg-cyan-600 dark:bg-cyan-500 text-sm font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 dark:hover:bg-cyan-400 disabled:opacity-40 transition-colors"
          >
            Call Number
          </button>
        </section>

        {/* SMS */}
        <section className="sara-glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-semibold">
            <MessageSquare className="h-5 w-5 text-blue-600 dark:text-blue-300" />
            SMS
          </div>
          <input
            type="tel"
            value={smsNumber}
            onChange={(e) => setSmsNumber(e.target.value)}
            placeholder="Recipient phone"
            className="min-h-[42px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white font-mono-tech placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <input
            type="text"
            value={smsText}
            onChange={(e) => setSmsText(e.target.value)}
            placeholder="SMS text..."
            className="min-h-[42px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={!smsNumber.trim() || !smsText.trim()}
            onClick={() =>
              guardSensitive(
                'Confirm SMS Dispatch',
                `Prepare SMS to ${smsNumber.trim()}: "${smsText.trim()}"`,
                'Open SMS App',
                () => void openSmsComposer(smsNumber.trim(), smsText.trim()),
              )
            }
            className="min-h-[44px] w-full rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-40 transition-colors"
          >
            Compose SMS
          </button>
        </section>

        {/* WhatsApp */}
        <section className="sara-glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-semibold">
            <MessageCircle className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            WhatsApp
          </div>
          <input
            type="tel"
            value={waNumber}
            onChange={(e) => setWaNumber(e.target.value)}
            placeholder="Phone with country code (optional)"
            className="min-h-[42px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white font-mono-tech placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <input
            type="text"
            value={waText}
            onChange={(e) => setWaText(e.target.value)}
            placeholder="WhatsApp message..."
            className="min-h-[42px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={!waText.trim()}
            onClick={() =>
              guardSensitive(
                'Confirm WhatsApp Message',
                `Launch WhatsApp with prepared message: "${waText.trim()}"`,
                'Open WhatsApp',
                () => void openWhatsAppChat(waNumber.trim(), waText.trim()),
              )
            }
            className="min-h-[44px] w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 transition-colors"
          >
            Prepare WhatsApp
          </button>
        </section>
      </div>

      {/* Timers & Reminders */}
      <section className="sara-glass rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-display font-semibold">
            <Timer className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
            Timers & Reminders
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={timerLabel}
              onChange={(e) => setTimerLabel(e.target.value)}
              placeholder="Label"
              className="min-h-[40px] w-36 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={180}
              value={timerMinutes}
              onChange={(e) => setTimerMinutes(Math.max(1, Number(e.target.value)))}
              className="min-h-[40px] w-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white font-mono-tech focus:border-cyan-500 focus:outline-none"
            />
            <span className="text-xs text-slate-600 dark:text-slate-400">min</span>
            <button
              type="button"
              onClick={() => onCreateTimer(timerLabel.trim() || 'SARA Timer', timerMinutes * 60)}
              className="min-h-[40px] rounded-xl bg-cyan-600 dark:bg-cyan-500 px-4 text-xs font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 dark:hover:bg-cyan-400 transition-colors whitespace-nowrap"
            >
              Start Timer
            </button>
          </div>
        </div>

        {timers.length === 0 ? (
          <p className="text-xs text-slate-600 dark:text-slate-400">
            No active timers. Create one above or ask Sara in Chat (e.g., &quot;Set a 5 minute timer&quot;).
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {timers.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4"
              >
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{t.label}</div>
                  <div className="mt-1 font-mono-tech text-2xl font-semibold text-slate-900 dark:text-white">
                    {formatTimer(t.remainingSec)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleTimer(t.id)}
                    aria-label={t.running ? 'Pause timer' : 'Resume timer'}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 text-cyan-700 dark:text-cyan-300 hover:bg-slate-300 dark:hover:bg-slate-700"
                  >
                    {t.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onResetTimer(t.id)}
                    aria-label="Reset timer"
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTimer(t.id)}
                    aria-label="Delete timer"
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Camera Modal */}
      {cameraOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="sara-glass w-full max-w-lg rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                SARA Camera
              </h3>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraOpen(false);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {cameraError ? (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
                {cameraError}
              </div>
            ) : capturedImage ? (
              <img
                src={capturedImage}
                alt="Captured camera snapshot"
                className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 object-cover max-h-80"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-black max-h-80 object-cover"
              />
            )}

            <div className="flex justify-end gap-3">
              {!capturedImage && !cameraError && (
                <button
                  type="button"
                  onClick={takeSnapshot}
                  className="min-h-[44px] rounded-xl bg-cyan-600 dark:bg-cyan-500 px-5 py-2 text-sm font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 dark:hover:bg-cyan-400"
                >
                  Capture Photo
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraOpen(false);
                }}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
