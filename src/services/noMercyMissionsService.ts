import { getTodayDateString } from '../data/catalog';

export type NoMercyMissionMetric = 'powersUsed' | 'noMercyPlayed' | 'noMercyWon';

export interface NoMercyMissionDef {
  id: string;
  title: string;
  description: string;
  metric: NoMercyMissionMetric;
  target: number;
  rewardCoins: number;
  rewardGems: number;
}

export interface NoMercyDailyState {
  date: string;
  progress: Record<NoMercyMissionMetric, number>;
  claimedIds: string[];
}

export const NO_MERCY_DAILY_MISSIONS: NoMercyMissionDef[] = [
  {
    id: 'nm_cast_powers',
    title: 'Power Play',
    description: 'Cast 2 No Mercy powers during any match.',
    metric: 'powersUsed',
    target: 2,
    rewardCoins: 220,
    rewardGems: 2,
  },
  {
    id: 'nm_play_match',
    title: 'Chaos Contender',
    description: 'Finish 1 full No Mercy match (Online or Offline).',
    metric: 'noMercyPlayed',
    target: 1,
    rewardCoins: 250,
    rewardGems: 2,
  },
  {
    id: 'nm_win_match',
    title: 'No Mercy Victor',
    description: 'Win 1 No Mercy match and dominate the arena.',
    metric: 'noMercyWon',
    target: 1,
    rewardCoins: 400,
    rewardGems: 4,
  },
];

const STORAGE_PREFIX = 'ludo_crown_nm_missions_v1_';

function storageKey(uid?: string | null): string {
  const safeUid = (uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'guest';
  return `${STORAGE_PREFIX}${safeUid}`;
}

export function createEmptyNoMercyDailyState(date = getTodayDateString()): NoMercyDailyState {
  return {
    date,
    progress: {
      powersUsed: 0,
      noMercyPlayed: 0,
      noMercyWon: 0,
    },
    claimedIds: [],
  };
}

export function loadNoMercyDailyState(uid?: string | null): NoMercyDailyState {
  const today = getTodayDateString();
  if (typeof window === 'undefined') return createEmptyNoMercyDailyState(today);
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return createEmptyNoMercyDailyState(today);
    const parsed = JSON.parse(raw) as Partial<NoMercyDailyState>;
    if (parsed.date !== today) return createEmptyNoMercyDailyState(today);
    return {
      date: today,
      progress: {
        powersUsed: Math.max(0, Math.floor(Number(parsed.progress?.powersUsed) || 0)),
        noMercyPlayed: Math.max(0, Math.floor(Number(parsed.progress?.noMercyPlayed) || 0)),
        noMercyWon: Math.max(0, Math.floor(Number(parsed.progress?.noMercyWon) || 0)),
      },
      claimedIds: Array.isArray(parsed.claimedIds)
        ? parsed.claimedIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return createEmptyNoMercyDailyState(today);
  }
}

export function saveNoMercyDailyState(uid: string | null | undefined, state: NoMercyDailyState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(uid), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeWinStreakBonusCoins(nextWinStreak: number): number {
  if (nextWinStreak < 2) return 0;
  return Math.min(150, (nextWinStreak - 1) * 25);
}
