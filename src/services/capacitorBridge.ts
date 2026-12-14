import { Capacitor, registerPlugin } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Clipboard } from '@capacitor/clipboard';
import { Device } from '@capacitor/device';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import {
  DetectedScreenElement,
  PermissionSummary,
  SmartTouchStateSnapshot,
  TouchActionType,
} from '../types/sara';

interface SaraDeviceControlPluginInterface {
  setFlashlight(opts: { enabled: boolean }): Promise<{ enabled: boolean }>;
  setVolume(opts: { stream: 'music' | 'ring' | 'alarm'; level: number }): Promise<{ stream: string; level: number }>;
  dispatchMediaCommand(opts: {
    command: 'play' | 'pause' | 'play_pause' | 'next' | 'previous';
  }): Promise<{ dispatched: string; confirmedByTargetApp: boolean }>;
  setBrightness(opts: { level: number }): Promise<{ level: number }>;
  launchApp(opts: { packageName: string; fallbackUrl?: string }): Promise<{ launched: string }>;
  openSystemSettings(opts: { section: 'main' | 'accessibility' | 'notifications' }): Promise<{ opened: string }>;
  openDialer(opts: { phoneNumber: string }): Promise<{ dialed: string }>;
  composeSms(opts: { phoneNumber: string; message: string }): Promise<{ composed: boolean }>;
  setSystemTimer(opts: { seconds: number; label: string }): Promise<{ seconds: number }>;
  getContacts(): Promise<{ contacts: Array<{ name: string; phone: string }> }>;
  getOtpPermissionStatus(): Promise<{ smsGranted: boolean; notificationAccessGranted: boolean }>;
  getPendingWidgetAction(): Promise<{ target?: string | null }>;
  addListener(
    eventName: 'widgetAction',
    listenerFunc: (event: { target?: string }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

export interface NativeContinuousMicDiagnostics {
  running: boolean;
  paused: boolean;
  ttsShielded: boolean;
  sessionId: string | null;
  audioSessionId: number;
  createCount: number;
  aecEnabled: boolean;
  nsEnabled: boolean;
}

export interface NativeMicEventPayload {
  type: 'state' | 'level' | 'utterance' | 'error';
  state?: string;
  sessionId?: string | null;
  audioSessionId?: number;
  createCount?: number;
  aecEnabled?: boolean;
  nsEnabled?: boolean;
  detail?: string | null;
  level?: number;
  speechDetected?: boolean;
  wavBase64?: string;
  mimeType?: string;
  durationMs?: number;
  message?: string;
  recoverable?: boolean;
}

interface SaraContinuousMicPluginInterface {
  startSession(): Promise<NativeContinuousMicDiagnostics>;
  pauseSession(): Promise<NativeContinuousMicDiagnostics>;
  resumeSession(): Promise<NativeContinuousMicDiagnostics>;
  stopSession(): Promise<NativeContinuousMicDiagnostics>;
  setTtsShield(opts: { shielded: boolean }): Promise<{ shielded: boolean }>;
  getSessionDiagnostics(): Promise<NativeContinuousMicDiagnostics>;
  addListener(
    eventName: 'micEvent',
    listenerFunc: (event: NativeMicEventPayload) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

interface SaraTouchControlPluginInterface {
  getStatus(): Promise<SmartTouchStateSnapshot>;
  openAccessibilitySettings(): Promise<{ opened: boolean }>;
  startControl(): Promise<SmartTouchStateSnapshot>;
  pauseControl(): Promise<SmartTouchStateSnapshot>;
  resumeControl(): Promise<SmartTouchStateSnapshot>;
  stopControl(): Promise<SmartTouchStateSnapshot>;
  emergencyStop(): Promise<SmartTouchStateSnapshot>;
  clearEmergencyHalt(): Promise<SmartTouchStateSnapshot>;
  inspectCurrentScreen(): Promise<{
    ok: boolean;
    packageName: string;
    appName: string;
    elements: DetectedScreenElement[];
    ocrText: string;
    hasSkipAdButton: boolean;
    skipAdLabel: string;
    blockedPackage: boolean;
    capturedAt: number;
  }>;
  performAction(opts: {
    actionType: TouchActionType;
    targetLabel?: string;
    targetElementId?: string;
    textInput?: string;
    confirmedByUser?: boolean;
  }): Promise<{
    ok: boolean;
    blocked?: boolean;
    requiresConfirmation?: boolean;
    error?: string;
    message?: string;
    appName?: string;
    targetElement?: string;
  }>;
  addListener(
    eventName: 'touchStateChanged',
    listenerFunc: (event: SmartTouchStateSnapshot & { reason?: string }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const SaraDeviceControl = registerPlugin<SaraDeviceControlPluginInterface>('SaraDeviceControl');
const SaraContinuousMic = registerPlugin<SaraContinuousMicPluginInterface>('SaraContinuousMic');
const SaraTouchControl = registerPlugin<SaraTouchControlPluginInterface>('SaraTouchControl');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function consumePendingWidgetTarget(): Promise<string | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await SaraDeviceControl.getPendingWidgetAction();
    return res.target || null;
  } catch {
    return null;
  }
}

export async function addWidgetActionListener(
  listener: (target: string) => void,
): Promise<{ remove: () => Promise<void> }> {
  if (!isNativeAndroid()) {
    return { remove: async () => {} };
  }
  return SaraDeviceControl.addListener('widgetAction', (ev) => {
    if (ev.target) listener(ev.target);
  });
}

export async function startNativeContinuousMic(): Promise<NativeContinuousMicDiagnostics> {
  return SaraContinuousMic.startSession();
}

export async function pauseNativeContinuousMic(): Promise<NativeContinuousMicDiagnostics> {
  return SaraContinuousMic.pauseSession();
}

export async function resumeNativeContinuousMic(): Promise<NativeContinuousMicDiagnostics> {
  return SaraContinuousMic.resumeSession();
}

export async function stopNativeContinuousMic(): Promise<NativeContinuousMicDiagnostics> {
  return SaraContinuousMic.stopSession();
}

export async function setNativeTtsShield(shielded: boolean): Promise<void> {
  if (!isNativeAndroid()) return;
  await SaraContinuousMic.setTtsShield({ shielded });
}

export async function getNativeMicDiagnostics(): Promise<NativeContinuousMicDiagnostics | null> {
  if (!isNativeAndroid()) return null;
  return SaraContinuousMic.getSessionDiagnostics();
}

export async function addNativeMicEventListener(
  listener: (event: NativeMicEventPayload) => void,
): Promise<{ remove: () => Promise<void> }> {
  return SaraContinuousMic.addListener('micEvent', listener);
}

// =========================================================================
// Smart Touch Control (Android Accessibility Service Bridge)
// =========================================================================

export async function getSmartTouchStatus(): Promise<SmartTouchStateSnapshot> {
  if (!isNativeAndroid()) {
    return {
      permissionGranted: false,
      serviceBound: false,
      enabled: false,
      controlState: 'disabled',
      currentPackage: '',
      currentAppName: 'Web Browser (Android APK required for cross-app touch)',
      lastDetectedElement: '',
      lastActionPerformed: '',
      indicatorVisible: false,
    };
  }
  return SaraTouchControl.getStatus();
}

export async function openAccessibilitySettingsForTouch(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  const res = await SaraTouchControl.openAccessibilitySettings();
  return Boolean(res.opened);
}

export async function startSmartTouchControl(): Promise<SmartTouchStateSnapshot> {
  if (!isNativeAndroid()) {
    throw new Error(
      'Cross-app Smart Touch gestures require installing the Android APK and manually enabling Sara Smart Touch in Android Accessibility Settings.',
    );
  }
  return SaraTouchControl.startControl();
}

export async function pauseSmartTouchControl(): Promise<SmartTouchStateSnapshot | null> {
  if (!isNativeAndroid()) return null;
  return SaraTouchControl.pauseControl();
}

export async function resumeSmartTouchControl(): Promise<SmartTouchStateSnapshot | null> {
  if (!isNativeAndroid()) return null;
  return SaraTouchControl.resumeControl();
}

export async function stopSmartTouchControl(): Promise<SmartTouchStateSnapshot | null> {
  if (!isNativeAndroid()) return null;
  return SaraTouchControl.stopControl();
}

export async function emergencyStopSmartTouch(): Promise<SmartTouchStateSnapshot | null> {
  if (!isNativeAndroid()) return null;
  return SaraTouchControl.emergencyStop();
}

export async function clearEmergencyHaltSmartTouch(): Promise<SmartTouchStateSnapshot | null> {
  if (!isNativeAndroid()) return null;
  return SaraTouchControl.clearEmergencyHalt();
}

export async function inspectCurrentScreenViaAccessibility(): Promise<{
  ok: boolean;
  packageName: string;
  appName: string;
  elements: DetectedScreenElement[];
  ocrText: string;
  hasSkipAdButton: boolean;
  skipAdLabel: string;
  blockedPackage: boolean;
  capturedAt: number;
}> {
  if (!isNativeAndroid()) {
    throw new Error(
      'Live system accessibility window tree inspection is only available on Android when Sara Accessibility Service is enabled.',
    );
  }
  return SaraTouchControl.inspectCurrentScreen();
}

export async function performSmartTouchAction(opts: {
  actionType: TouchActionType;
  targetLabel?: string;
  targetElementId?: string;
  textInput?: string;
  confirmedByUser?: boolean;
}): Promise<{
  ok: boolean;
  blocked?: boolean;
  requiresConfirmation?: boolean;
  error?: string;
  message?: string;
  appName?: string;
  targetElement?: string;
}> {
  if (!isNativeAndroid()) {
    return {
      ok: false,
      blocked: true,
      error:
        'Cross-app touch gestures cannot run inside a web browser tab. Install the Sara AI Android APK and enable Accessibility permission to interact with Android apps.',
    };
  }
  return SaraTouchControl.performAction(opts);
}

export async function addSmartTouchStateListener(
  listener: (event: SmartTouchStateSnapshot & { reason?: string }) => void,
): Promise<{ remove: () => Promise<void> }> {
  if (!isNativeAndroid()) {
    return { remove: async () => {} };
  }
  return SaraTouchControl.addListener('touchStateChanged', listener);
}

export async function triggerHaptic(enabled = true): Promise<void> {
  if (!enabled) return;
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.impact({ style: ImpactStyle.Light });
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(12);
    }
  } catch {
    // ignore
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Clipboard.write({ string: text });
      return true;
    }
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function shareText(title: string, text: string): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ title, text });
      return true;
    }
    if (navigator.share) {
      await navigator.share({ title, text });
      return true;
    }
    return await copyText(text);
  } catch {
    return false;
  }
}

let activeTorchStream: MediaStream | null = null;

export async function setFlashlightState(
  enabled: boolean,
): Promise<{ enabled: boolean; mode: 'native' | 'web-torch' | 'screen-light' }> {
  if (isNativeAndroid()) {
    const res = await SaraDeviceControl.setFlashlight({ enabled });
    return { enabled: res.enabled, mode: 'native' };
  }

  if (!enabled && activeTorchStream) {
    activeTorchStream.getTracks().forEach((t) => t.stop());
    activeTorchStream = null;
    return { enabled: false, mode: 'web-torch' };
  }

  if (enabled && navigator.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
      if (capabilities && capabilities.torch) {
        await track.applyConstraints({
          advanced: [{ torch: true } as MediaTrackConstraintSet],
        });
        activeTorchStream = stream;
        return { enabled: true, mode: 'web-torch' };
      }
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      // Fallback to high-luminance screen torch overlay
    }
  }

  return { enabled, mode: 'screen-light' };
}

export async function setDeviceVolume(
  stream: 'music' | 'ring' | 'alarm',
  level: number,
): Promise<void> {
  if (isNativeAndroid()) {
    await SaraDeviceControl.setVolume({ stream, level });
  }
}

export async function dispatchMediaControl(
  command: 'play' | 'pause' | 'play_pause' | 'next' | 'previous',
): Promise<{ dispatched: boolean; confirmedByTargetApp: boolean; detail: string }> {
  if (isNativeAndroid()) {
    const res = await SaraDeviceControl.dispatchMediaCommand({ command });
    return {
      dispatched: true,
      confirmedByTargetApp: res.confirmedByTargetApp,
      detail:
        'Media key event sent to Android AudioManager. Confirmation depends on active player session.',
    };
  }
  return {
    dispatched: false,
    confirmedByTargetApp: false,
    detail:
      'Web browser cannot remotely control external YouTube/Instagram tabs without Android native media session permissions.',
  };
}

export async function setDeviceBrightness(level: number): Promise<void> {
  if (isNativeAndroid()) {
    await SaraDeviceControl.setBrightness({ level });
  }
}

export async function launchTargetApp(packageName: string, fallbackUrl: string): Promise<void> {
  if (isNativeAndroid()) {
    await SaraDeviceControl.launchApp({ packageName, fallbackUrl });
    return;
  }
  if (fallbackUrl) {
    window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
  }
}

export async function openYouTubeSearch(query: string, musicOnly = false): Promise<string> {
  const url = musicOnly
    ? `https://music.youtube.com/search?q=${encodeURIComponent(query)}`
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  const pkg = musicOnly
    ? 'com.google.android.apps.youtube.music'
    : 'com.google.android.youtube';
  await launchTargetApp(isNativeAndroid() ? '' : pkg, url);
  return url;
}

export async function openInstagramTarget(
  section: 'home' | 'reels' | 'search' | 'account',
  query?: string,
): Promise<string> {
  let url = 'https://www.instagram.com/';
  if (section === 'reels') {
    url = 'https://www.instagram.com/reels/';
  } else if (section === 'account' && query) {
    const cleanHandle = query.replace(/^@/, '').trim();
    url = `https://www.instagram.com/${encodeURIComponent(cleanHandle)}/`;
  } else if (section === 'search' && query) {
    const tag = query.replace(/^#/, '').replace(/\s+/g, '').trim();
    url = `https://www.instagram.com/explore/tags/${encodeURIComponent(tag)}/`;
  }
  await launchTargetApp(isNativeAndroid() && section === 'home' ? 'com.instagram.android' : '', url);
  return url;
}

export async function openAndroidSettings(
  section: 'main' | 'accessibility' | 'notifications' = 'main',
): Promise<boolean> {
  if (isNativeAndroid()) {
    await SaraDeviceControl.openSystemSettings({ section });
    return true;
  }
  return false;
}

export async function openPhoneDialer(phoneNumber: string): Promise<void> {
  const cleaned = phoneNumber.replace(/[^\d+*#]/g, '');
  if (isNativeAndroid()) {
    await SaraDeviceControl.openDialer({ phoneNumber: cleaned });
    return;
  }
  window.location.href = `tel:${cleaned}`;
}

export async function openSmsComposer(phoneNumber: string, message: string): Promise<void> {
  const cleaned = phoneNumber.replace(/[^\d+]/g, '');
  if (isNativeAndroid()) {
    await SaraDeviceControl.composeSms({ phoneNumber: cleaned, message });
    return;
  }
  const body = encodeURIComponent(message);
  window.location.href = `sms:${cleaned}?body=${body}`;
}

export async function openWhatsAppChat(phoneNumber: string, message: string): Promise<void> {
  const digits = phoneNumber.replace(/\D/g, '');
  const encoded = encodeURIComponent(message);
  const url = digits
    ? `https://wa.me/${digits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
  if (isNativeAndroid()) {
    await SaraDeviceControl.launchApp({ packageName: 'com.whatsapp', fallbackUrl: url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function capturePhotoNativeOrWeb(): Promise<string | null> {
  if (Capacitor.isNativePlatform()) {
    const photo = await Camera.getPhoto({
      quality: 85,
      allowEditing: false,
      resultType: CameraResultType.DataUrl,
      source: CameraSource.Camera,
    });
    return photo.dataUrl || null;
  }
  return null;
}

export async function sendLocalNotification(title: string, body: string): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 100000),
            title,
            body,
            schedule: { at: new Date(Date.now() + 100) },
          },
        ],
      });
      return;
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  } catch {
    // ignore
  }
}

export interface DeviceTelemetryInfo {
  platform: string;
  model: string;
  osVersion: string;
  manufacturer: string;
  batteryLevel: number | null;
  isCharging: boolean | null;
  online: boolean;
  cores: number;
  screen: string;
}

export async function getRealDeviceTelemetry(): Promise<DeviceTelemetryInfo> {
  let platform = 'Web Browser';
  let model = navigator.platform || 'Desktop / Mobile Web';
  let osVersion = 'Web Runtime';
  let manufacturer = 'Standard';
  let batteryLevel: number | null = null;
  let isCharging: boolean | null = null;

  try {
    if (Capacitor.isNativePlatform()) {
      const info = await Device.getInfo();
      const batt = await Device.getBatteryInfo();
      platform = info.platform;
      model = info.model;
      osVersion = info.osVersion;
      manufacturer = info.manufacturer;
      batteryLevel = typeof batt.batteryLevel === 'number' ? Math.round(batt.batteryLevel * 100) : null;
      isCharging = typeof batt.isCharging === 'boolean' ? batt.isCharging : null;
    } else {
      const navWithBattery = navigator as Navigator & {
        getBattery?: () => Promise<{ level: number; charging: boolean }>;
      };
      if (navWithBattery.getBattery) {
        const batt = await navWithBattery.getBattery();
        batteryLevel = Math.round(batt.level * 100);
        isCharging = batt.charging;
      }
      if (/Android/i.test(navigator.userAgent)) {
        platform = 'Android WebView / Browser';
      } else if (/iPhone|iPad/i.test(navigator.userAgent)) {
        platform = 'iOS Safari';
      }
    }
  } catch {
    // fallback
  }

  return {
    platform,
    model,
    osVersion,
    manufacturer,
    batteryLevel,
    isCharging,
    online: navigator.onLine,
    cores: navigator.hardwareConcurrency || 4,
    screen: `${window.screen.width}×${window.screen.height}`,
  };
}

export async function checkAllPermissions(): Promise<PermissionSummary> {
  const result: PermissionSummary = {
    microphone: 'prompt',
    camera: 'prompt',
    contacts: isNativeAndroid() ? 'prompt' : 'contacts' in navigator ? 'prompt' : 'unsupported',
    notifications: 'Notification' in window ? Notification.permission : 'unsupported',
  };

  if (navigator.permissions?.query) {
    try {
      const mic = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      result.microphone = mic.state;
    } catch {
      result.microphone = 'unknown';
    }
    try {
      const cam = await navigator.permissions.query({ name: 'camera' as PermissionName });
      result.camera = cam.state;
    } catch {
      result.camera = 'unknown';
    }
  }

  return result;
}

export async function requestMicrophonePermission(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return true;
  } catch {
    return false;
  }
}

export async function requestCameraPermission(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    stream.getTracks().forEach((t) => t.stop());
    return true;
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (Capacitor.isNativePlatform()) {
    const perm = await LocalNotifications.requestPermissions();
    return perm.display === 'granted' ? 'granted' : 'denied';
  }
  if ('Notification' in window) {
    return await Notification.requestPermission();
  }
  return 'unsupported';
}
