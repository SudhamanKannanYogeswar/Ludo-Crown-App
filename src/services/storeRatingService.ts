import { PLAY_STORE_URL } from './shareService';

const RATING_STORAGE_KEY = 'ludo_crown_store_rating_v1';
const LATER_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 days between reminders

interface StoreRatingState {
  completed: boolean;
  neverAsk: boolean;
  lastPromptMs: number;
  eligibleAfterWinCount: number;
}

const DEFAULT_STATE: StoreRatingState = {
  completed: false,
  neverAsk: false,
  lastPromptMs: 0,
  eligibleAfterWinCount: 0,
};

function readState(): StoreRatingState {
  if (typeof window === 'undefined') return { ...DEFAULT_STATE };
  try {
    const raw = window.localStorage.getItem(RATING_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<StoreRatingState>;
    return {
      completed: Boolean(parsed.completed),
      neverAsk: Boolean(parsed.neverAsk),
      lastPromptMs: Number(parsed.lastPromptMs) || 0,
      eligibleAfterWinCount: Number(parsed.eligibleAfterWinCount) || 0,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function writeState(next: StoreRatingState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RATING_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export const APP_STORE_URL =
  (import.meta.env.VITE_APP_STORE_URL as string | undefined)?.trim() || '';

export function getPreferredStoreReviewUrl(): string {
  if (typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent) && APP_STORE_URL) {
    return APP_STORE_URL;
  }
  return PLAY_STORE_URL;
}

/**
 * Policy-compliant eligibility check:
 * - Never triggers before at least 2 total wins
 * - Never triggers if already rated or permanently dismissed
 * - Enforces a strict 30-day cooldown if user tapped "Not Now"
 */
export function shouldPromptStoreRating(totalWins: number): boolean {
  if (totalWins < 2) return false;
  const st = readState();
  if (st.completed || st.neverAsk) return false;
  if (st.lastPromptMs > 0 && Date.now() - st.lastPromptMs < LATER_COOLDOWN_MS) {
    return false;
  }
  return true;
}

export function markStoreRatingShown(): void {
  const st = readState();
  writeState({ ...st, lastPromptMs: Date.now() });
}

export function markStoreRatingCompleted(): void {
  const st = readState();
  writeState({ ...st, completed: true, lastPromptMs: Date.now() });
}

export function markStoreRatingNeverAsk(): void {
  const st = readState();
  writeState({ ...st, neverAsk: true, lastPromptMs: Date.now() });
}
