import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { initializeApp } from 'firebase/app';
import {
  Auth,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  deleteUser,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  signInWithCredential,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentSingleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);

function createResilientFirestore(): Firestore {
  const baseSettings = {
    // Force HTTP long-polling with a snappy 15s cycle so restrictive proxies, VPNs,
    // mobile carriers, and cross-origin preview iframes never stall for 10s on buffered
    // WebChannel streams and flip the client into offline mode.
    experimentalForceLongPolling: true,
    experimentalLongPollingOptions: { timeoutSeconds: 15 },
    ignoreUndefinedProperties: true,
  };

  // On native mobile (single-process WebView), enable single-tab IndexedDB cache with
  // forced ownership for instant resume. On web / embedded iframes, use memoryLocalCache()
  // to prevent multi-tab IndexedDB primary-lease deadlocks that stall getDocFromServer().
  const preferSingleTabPersistentCache = Capacitor.isNativePlatform();

  if (preferSingleTabPersistentCache) {
    try {
      return initializeFirestore(
        app,
        {
          ...baseSettings,
          localCache: persistentLocalCache({
            tabManager: persistentSingleTabManager({ forceOwnership: true }),
          }),
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      // Fall through to memory cache if IndexedDB is unavailable
    }
  }

  try {
    return initializeFirestore(
      app,
      {
        ...baseSettings,
        localCache: memoryLocalCache(),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db: Firestore = createResilientFirestore();

function createResilientAuth(): Auth {
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const auth: Auth = createResilientAuth();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isCapacitorNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

const SIGN_IN_WATCHDOG_MS = 75_000;
let activeSignInPromise: Promise<User | null> | null = null;

function isUserCancelledSignIn(err: unknown): boolean {
  const errObj = err as { code?: string; message?: string } | null;
  const code = String(errObj?.code || '').toLowerCase();
  const rawMsg = err instanceof Error ? err.message : String(errObj?.message || err || '');
  const lower = `${code} ${rawMsg}`.toLowerCase();
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    lower.includes('popup-closed-by-user') ||
    lower.includes('cancelled-popup-request') ||
    lower.includes('12501') ||
    lower.includes('user cancelled') ||
    lower.includes('user canceled') ||
    lower.includes('canceled by the user') ||
    lower.includes('cancelled by the user') ||
    lower.includes('canceled') ||
    lower.includes('dismissed')
  );
}

function isAndroidSignInDeveloperError(err: unknown): boolean {
  const errObj = err as { code?: string; message?: string } | null;
  const code = String(errObj?.code || '').trim().toLowerCase();
  const rawMsg = err instanceof Error ? err.message : String(errObj?.message || err || '');
  const lower = `${code} ${rawMsg}`.toLowerCase();

  if (
    code === '10' ||
    rawMsg === 'NATIVE_AUTH_NO_ID_TOKEN' ||
    lower.includes('default_web_client_id') ||
    lower.includes('will_be_overridden') ||
    lower.includes('developer_error') ||
    lower.includes('statuscode=10') ||
    lower.includes('apiexception: 10') ||
    lower.includes('12500')
  ) {
    return true;
  }

  // Android GoogleSignIn ApiException.getMessage() often returns just "10: " or "10:"
  return /(?:^|[\s(:=])10(?:\s*:|$)/.test(rawMsg.trim());
}

async function finishFirebaseSignInFromTokens(
  idToken: string | null,
  accessToken: string | null
): Promise<User> {
  if (!idToken && !accessToken) {
    throw new Error('NATIVE_AUTH_NO_ID_TOKEN');
  }
  const credential = GoogleAuthProvider.credential(idToken, accessToken);
  const userCred = await signInWithCredential(auth, credential);
  try {
    await userCred.user.getIdToken();
  } catch {
    // Proceed with freshly minted credential
  }
  return userCred.user;
}

async function performNativeGoogleWebFallback(): Promise<User> {
  const result = await FirebaseAuthentication.signInWithOpenIdConnect({
    providerId: 'google.com',
    scopes: ['email', 'profile'],
    customParameters: [{ key: 'prompt', value: 'select_account' }],
  });
  const idToken = result?.credential?.idToken || null;
  const accessToken = result?.credential?.accessToken || null;
  return finishFirebaseSignInFromTokens(idToken, accessToken);
}

async function performNativeGoogleSignIn(): Promise<User> {
  const attemptNativeSheet = async (): Promise<User> => {
    const result = await FirebaseAuthentication.signInWithGoogle();
    const idToken = result?.credential?.idToken || null;
    const accessToken = result?.credential?.accessToken || null;
    return finishFirebaseSignInFromTokens(idToken, accessToken);
  };

  try {
    return await attemptNativeSheet();
  } catch (err) {
    if (isUserCancelledSignIn(err)) {
      throw err;
    }

    const code = String((err as { code?: string } | null)?.code || '').toLowerCase();
    // Retry once cleanly if Android returned a stale cached token
    if (code === 'auth/invalid-credential' || code === 'auth/user-token-expired') {
      await FirebaseAuthentication.signOut().catch(() => {});
      return attemptNativeSheet();
    }

    // Automatic recovery from Google Play Services Error 10 (e.g. Play App Signing SHA-1 or Debug SHA-1 mismatch):
    // Fall back seamlessly to Firebase Auth's Chrome Custom Tab Google OAuth flow so players can still sign in.
    if (isAndroidSignInDeveloperError(err)) {
      console.warn(
        'Native Google Sign-In returned config code 10; falling back to Chrome Custom Tab Google OAuth.'
      );
      try {
        return await performNativeGoogleWebFallback();
      } catch (fallbackErr) {
        if (isUserCancelledSignIn(fallbackErr)) {
          throw fallbackErr;
        }
        // Surface the original error 10 diagnostic if fallback also cannot complete
        console.error('Chrome Custom Tab Google OAuth fallback failed:', fallbackErr);
        throw err;
      }
    }

    throw err;
  }
}

export async function recoverPendingNativeSignIn(): Promise<void> {
  if (!isCapacitorNativeApp() || auth.currentUser) return;
  try {
    const pending = await FirebaseAuthentication.getPendingAuthResult();
    const idToken = pending?.credential?.idToken || null;
    const accessToken = pending?.credential?.accessToken || null;
    if (idToken || accessToken) {
      await finishFirebaseSignInFromTokens(idToken, accessToken);
    }
  } catch {
    // No pending OAuth redirect result to recover
  }
}

export async function signInWithGoogleAuto(): Promise<User | null> {
  if (auth.currentUser) {
    try {
      await auth.currentUser.getIdToken();
    } catch {
      // Keep active signed-in session
    }
    return auth.currentUser;
  }

  if (activeSignInPromise) {
    return activeSignInPromise;
  }

  const runSignIn = async (): Promise<User | null> => {
    if (isCapacitorNativeApp()) {
      return performNativeGoogleSignIn();
    }

    const userCred = await signInWithPopup(auth, googleProvider);
    try {
      await userCred.user.getIdToken();
    } catch {
      // Proceed with active popup session
    }
    return userCred.user;
  };

  let watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  const watchdogPromise = new Promise<never>((_, reject) => {
    watchdogTimer = setTimeout(() => {
      reject(new Error('SIGN_IN_TIMEOUT'));
    }, SIGN_IN_WATCHDOG_MS);
  });

  activeSignInPromise = Promise.race([runSignIn(), watchdogPromise]);

  try {
    return await activeSignInPromise;
  } finally {
    if (watchdogTimer) clearTimeout(watchdogTimer);
    activeSignInPromise = null;
  }
}

export function formatGoogleSignInError(err: unknown): { silent: boolean; message: string } {
  const errObj = err as { code?: string; message?: string } | null;
  const code = String(errObj?.code || '').toLowerCase();
  const rawMsg = err instanceof Error ? err.message : String(errObj?.message || err || '');
  const lower = `${code} ${rawMsg}`.toLowerCase();

  // User intentionally closed/cancelled sign-in prompt
  if (isUserCancelledSignIn(err)) {
    return { silent: true, message: '' };
  }

  if (rawMsg === 'SIGN_IN_TIMEOUT') {
    return {
      silent: false,
      message: 'Google Sign-In timed out. Please tap Sign In again and complete the prompt.',
    };
  }

  if (code === 'auth/user-disabled') {
    return {
      silent: false,
      message: 'This Google account is currently disabled for Ludo Crown.',
    };
  }

  if (isCapacitorNativeApp()) {
    if (isAndroidSignInDeveloperError(err)) {
      return {
        silent: false,
        message:
          'Google Sign-In configuration mismatch (code 10). Add both Upload Key & Play App Signing SHA-1 in Firebase Console, then rebuild with updated google-services.json.',
      };
    }
    if (lower.includes('network') || lower.includes('statuscode=7') || lower.includes('timeout')) {
      return {
        silent: false,
        message: 'Network issue during Google Sign-In. Please check your connection and try again.',
      };
    }
    return {
      silent: false,
      message: `Google Sign-In failed (${code || rawMsg || 'network issue'}). Please try again.`,
    };
  }

  if (code === 'auth/popup-blocked' || lower.includes('popup-blocked')) {
    return {
      silent: false,
      message: 'Sign-In popup was blocked by your browser. Please allow popups and tap Sign In again.',
    };
  }
  if (code === 'auth/unauthorized-domain' || lower.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return {
      silent: false,
      message: `Sign-In domain "${host}" is not authorized in Firebase Auth settings.`,
    };
  }
  if (code === 'auth/network-request-failed' || lower.includes('network-request-failed')) {
    return {
      silent: false,
      message: 'Network error during Google Sign-In. Please check your internet connection and retry.',
    };
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return {
      silent: false,
      message: 'This in-app browser restricts Google Sign-In popups. Please open Ludo Crown in Chrome or Safari.',
    };
  }
  if (code === 'auth/too-many-requests') {
    return {
      silent: false,
      message: 'Too many sign-in attempts right now. Please wait a moment and try again.',
    };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/internal-error') {
    return {
      silent: false,
      message: 'Google Sign-In session expired. Please tap Sign In again.',
    };
  }

  return {
    silent: false,
    message: `Unable to complete Google Sign-In${code ? ` (${code})` : ''}. Please try again.`,
  };
}

export async function signOutGoogleAuto(): Promise<void> {
  if (isCapacitorNativeApp()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // Proceed to Firebase JS SDK signOut even if native signOut fails
    }
  }
  await signOut(auth);
}

export async function deleteCurrentAuthUser(): Promise<void> {
  const current = auth.currentUser;
  if (!current) return;
  await deleteUser(current);
  if (isCapacitorNativeApp()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // Native cache cleanup is best-effort after Firebase Auth deletion
    }
  }
}


export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export type NetworkQuality = 'good' | 'poor' | 'offline';

interface NavigatorConnectionLike {
  effectiveType?: string;
  rtt?: number;
  downlink?: number;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

const networkQualityListeners = new Set<(quality: NetworkQuality) => void>();
let firestoreDegradedUntilMs = 0;
let degradedClearTimer: ReturnType<typeof setTimeout> | null = null;
let currentNetworkQuality: NetworkQuality = computeNetworkQuality();
let networkListenersBound = false;

function getNavigatorConnection(): NavigatorConnectionLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: NavigatorConnectionLike;
    mozConnection?: NavigatorConnectionLike;
    webkitConnection?: NavigatorConnectionLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

function isBrowserConnectionPoor(): boolean {
  const conn = getNavigatorConnection();
  if (!conn) return false;
  const eff = String(conn.effectiveType || '').toLowerCase();
  if (eff === 'slow-2g' || eff === '2g') return true;
  if (typeof conn.rtt === 'number' && conn.rtt >= 950) return true;
  if (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink <= 0.3) return true;
  return false;
}

function computeNetworkQuality(): NetworkQuality {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'offline';
  }
  if (Date.now() < firestoreDegradedUntilMs || isBrowserConnectionPoor()) {
    return 'poor';
  }
  return 'good';
}

function emitNetworkQualityIfChanged(): void {
  const next = computeNetworkQuality();
  if (next !== currentNetworkQuality) {
    currentNetworkQuality = next;
    networkQualityListeners.forEach((cb) => {
      try {
        cb(next);
      } catch {
        // Ignore subscriber error
      }
    });
  }
}

function ensureNetworkListenersBound(): void {
  if (networkListenersBound || typeof window === 'undefined') return;
  networkListenersBound = true;
  window.addEventListener('online', emitNetworkQualityIfChanged);
  window.addEventListener('offline', emitNetworkQualityIfChanged);
  const conn = getNavigatorConnection();
  conn?.addEventListener?.('change', emitNetworkQualityIfChanged);
}

export function getNetworkQuality(): NetworkQuality {
  ensureNetworkListenersBound();
  currentNetworkQuality = computeNetworkQuality();
  return currentNetworkQuality;
}

export function subscribeNetworkQuality(listener: (quality: NetworkQuality) => void): () => void {
  ensureNetworkListenersBound();
  networkQualityListeners.add(listener);
  listener(getNetworkQuality());
  return () => {
    networkQualityListeners.delete(listener);
  };
}

export function reportNetworkDegraded(durationMs = 16_000): void {
  const until = Date.now() + Math.max(5_000, durationMs);
  if (until > firestoreDegradedUntilMs) {
    firestoreDegradedUntilMs = until;
  }
  if (degradedClearTimer) {
    clearTimeout(degradedClearTimer);
  }
  degradedClearTimer = setTimeout(() => {
    degradedClearTimer = null;
    if (Date.now() >= firestoreDegradedUntilMs) {
      firestoreDegradedUntilMs = 0;
      emitNetworkQualityIfChanged();
    }
  }, Math.max(5_000, firestoreDegradedUntilMs - Date.now() + 120));
  emitNetworkQualityIfChanged();
}

export function reportNetworkSuccess(latencyMs?: number): void {
  if (typeof latencyMs === 'number' && latencyMs >= 3800) {
    reportNetworkDegraded(12_000);
    return;
  }
  if (firestoreDegradedUntilMs > 0) {
    firestoreDegradedUntilMs = 0;
    if (degradedClearTimer) {
      clearTimeout(degradedClearTimer);
      degradedClearTimer = null;
    }
  }
  emitNetworkQualityIfChanged();
}

/**
 * Refreshes local network quality state without calling Firestore's `enableNetwork(db)`.
 *
 * IMPORTANT: In @firebase/firestore 13.4.0, calling `enableNetwork(db)` redundantly while
 * Firestore is already online invokes `writeStream.inhibitBackoff()` on an open WriteStream,
 * resetting its state to `Initial` without closing the active WebChannel. If a mutation is
 * in-flight, the next response hits `PersistentWriteStream.onFirst` with non-empty
 * `writeResults` and crashes with `INTERNAL ASSERTION FAILED: Unexpected state (ID: da08)`.
 * Because this app never calls `disableNetwork(db)`, Firestore's built-in connectivity monitor
 * already reconnects streams automatically and safely.
 */
export async function reconnectFirestore(): Promise<void> {
  emitNetworkQualityIfChanged();
}

let activeConnectionTest: Promise<boolean> | null = null;

export async function testConnection(): Promise<boolean> {
  if (connectionTested) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    emitNetworkQualityIfChanged();
    return false;
  }
  if (activeConnectionTest) {
    return activeConnectionTest;
  }

  activeConnectionTest = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const t0 = Date.now();
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
        connectionTested = true;
        reportNetworkSuccess(Date.now() - t0);
        return true;
      } catch (error) {
        const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
        const isOfflineErr =
          msg.includes('the client is offline') ||
          msg.includes('could not reach cloud firestore') ||
          msg.includes('unavailable');

        if (!isOfflineErr) {
          // Permission denied on test/connection confirms live server reachability
          connectionTested = true;
          reportNetworkSuccess(Date.now() - t0);
          return true;
        }

        reportNetworkDegraded(18_000);
        if (attempt === 0) {
          await reconnectFirestore();
          await new Promise((resolve) => setTimeout(resolve, 2200));
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            return false;
          }
          continue;
        }

        connectionTested = false;
        if (typeof navigator === 'undefined' || navigator.onLine !== false) {
          console.error('Please check your Firebase configuration: client is offline.');
        }
        return false;
      }
    }
    return true;
  })().finally(() => {
    activeConnectionTest = null;
  });

  return activeConnectionTest;
}
