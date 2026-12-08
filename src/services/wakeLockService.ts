import { App as CapacitorApp } from '@capacitor/app';
import { isCapacitorNativeApp } from '../firebase';

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface NativeScreenBridge {
  setKeepScreenOn?: (keepOn: boolean) => void;
}

declare global {
  interface Window {
    LudoNativeScreen?: NativeScreenBridge;
  }
}

let desiredKeepAwake = false;
let webSentinel: WakeLockSentinelLike | null = null;
let listenersBound = false;
let capacitorAppHandle: { remove: () => Promise<void> } | null = null;

function applyNativeKeepScreenOn(keepOn: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.LudoNativeScreen?.setKeepScreenOn?.(Boolean(keepOn));
  } catch {
    // Native bridge unavailable (web/browser) — fall through to Web Wake Lock API
  }
}

async function acquireWebWakeLock(): Promise<void> {
  if (!desiredKeepAwake) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  if (typeof navigator === 'undefined') return;

  const nav = navigator as Navigator & {
    wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
  };
  if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') return;
  if (webSentinel && !webSentinel.released) return;

  try {
    const sentinel = await nav.wakeLock.request('screen');
    if (!desiredKeepAwake) {
      sentinel.release().catch(() => {});
      return;
    }
    webSentinel = sentinel;
    sentinel.addEventListener?.('release', () => {
      if (webSentinel === sentinel) {
        webSentinel = null;
      }
    });
  } catch {
    // Some mobile browsers defer wakeLock until a user gesture or low-power mode permits it.
    // Our gesture & visibility listeners will re-attempt cleanly.
  }
}

async function releaseWebWakeLock(): Promise<void> {
  const current = webSentinel;
  webSentinel = null;
  if (!current) return;
  try {
    await current.release();
  } catch {
    // Ignore already-released sentinel errors
  }
}

function handleVisibilityOrFocus(): void {
  if (!desiredKeepAwake) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  applyNativeKeepScreenOn(true);
  void acquireWebWakeLock();
}

function handleUserGesture(): void {
  if (!desiredKeepAwake) return;
  if (webSentinel && !webSentinel.released) return;
  void acquireWebWakeLock();
}

function ensureLifecycleListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  document.addEventListener('visibilitychange', handleVisibilityOrFocus);
  window.addEventListener('focus', handleVisibilityOrFocus);
  window.addEventListener('pointerdown', handleUserGesture, { passive: true });
  window.addEventListener('keydown', handleUserGesture, { passive: true });

  if (isCapacitorNativeApp()) {
    CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive && desiredKeepAwake) {
        applyNativeKeepScreenOn(true);
        void acquireWebWakeLock();
      }
    })
      .then((handle) => {
        capacitorAppHandle = handle;
      })
      .catch(() => {});
  }
}

function teardownLifecycleListeners(): void {
  if (!listenersBound || typeof window === 'undefined') return;
  listenersBound = false;

  document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
  window.removeEventListener('focus', handleVisibilityOrFocus);
  window.removeEventListener('pointerdown', handleUserGesture);
  window.removeEventListener('keydown', handleUserGesture);
  capacitorAppHandle?.remove().catch(() => {});
  capacitorAppHandle = null;
}

/**
 * Keeps the phone/device screen awake while the user is actively playing or waiting at a table.
 * Supports both native Android (Capacitor MainActivity FLAG_KEEP_SCREEN_ON bridge) and mobile
 * browsers / PWAs (Screen Wake Lock API with automatic visibility + gesture re-acquisition).
 */
export function setGameplayScreenWakeLock(active: boolean): void {
  desiredKeepAwake = Boolean(active);
  applyNativeKeepScreenOn(desiredKeepAwake);

  if (desiredKeepAwake) {
    ensureLifecycleListeners();
    void acquireWebWakeLock();
  } else {
    teardownLifecycleListeners();
    void releaseWebWakeLock();
  }
}
