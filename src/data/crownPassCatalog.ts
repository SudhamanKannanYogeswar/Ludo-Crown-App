import { MatchSummary } from '../types';

export const CROWN_PASS_MAX_TIER = 30;
/** Progressive 30-day XP curve total: Tiers 1–10 (250) + 11–20 (450) + 21–30 (700) = 14,000 XP */
export const CROWN_PASS_TOTAL_XP = 14000;
/** Virtual Gem unlock cost for Royal Track (ready to swap cleanly to Apple/Google Store IAP on native release) */
export const CROWN_PASS_ROYAL_UNLOCK_GEMS = 450;
export const CROWN_PASS_AD_BOOST_XP = 120;
/** Max optional rewarded-video Crown XP boosts per player per UTC day */
export const CROWN_PASS_AD_BOOST_DAILY_CAP = 2;
export const CROWN_PASS_DAILY_STREAK_XP = 40;
export const CROWN_PASS_DAILY_CHALLENGE_XP = 35;

export interface CrownPassSeasonInfo {
  seasonId: string;
  seasonNumber: number;
  title: string;
  subtitle: string;
  daysLeft: number;
  hoursLeft: number;
  countdownLabel: string;
  endsAtMs: number;
}

const SEASON_THEMES = [
  { title: 'Golden Dynasty', subtitle: '30-Day Crown Pass · Earn Crown XP from every match & Cup to unlock Tier 30!' },
  { title: 'Emerald Citadel', subtitle: '30-Day Crown Pass · Climb 30 tiers of coins, gems, Cup passes & exclusive crests.' },
  { title: 'Sapphire Throne', subtitle: '30-Day Crown Pass · Play Classic, No Mercy & Cups to claim royal rewards.' },
  { title: 'Crimson Vanguard', subtitle: '30-Day Crown Pass · Battle across 30 tiers for the Crown Sovereign Pin.' },
];

// Rolling 30-day cycles anchored to Dec 1, 2026 UTC so seasons rotate automatically forever
const SEASON_EPOCH_MS = Date.UTC(2026, 11, 1, 0, 0, 0);
const SEASON_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export function getCurrentCrownPassSeason(now: Date = new Date()): CrownPassSeasonInfo {
  const nowMs = now.getTime();
  const elapsed = Math.max(0, nowMs - SEASON_EPOCH_MS);
  const index = Math.floor(elapsed / SEASON_DURATION_MS);
  const seasonNumber = index + 1;
  const endsAtMs = SEASON_EPOCH_MS + (index + 1) * SEASON_DURATION_MS;
  const remainingMs = Math.max(0, endsAtMs - nowMs);
  const daysLeft = Math.floor(remainingMs / 86_400_000);
  const hoursLeft = Math.floor((remainingMs % 86_400_000) / 3_600_000);
  const theme = SEASON_THEMES[index % SEASON_THEMES.length];

  return {
    seasonId: `cp_s${seasonNumber}`,
    seasonNumber,
    title: `Season ${seasonNumber}: ${theme.title}`,
    subtitle: theme.subtitle,
    daysLeft,
    hoursLeft,
    countdownLabel: daysLeft > 0 ? `${daysLeft}d ${hoursLeft}h left` : `${Math.max(1, hoursLeft)}h left`,
    endsAtMs,
  };
}

export interface CrownPassReward {
  coins?: number;
  gems?: number;
  tickets?: number;
  rerollTokens?: number;
  cosmeticId?: string;
  cosmeticLabel?: string;
  label: string;
  highlight?: boolean;
}

export interface CrownPassTierDef {
  tier: number;
  xpRequired: number;
  xpStep: number;
  free: CrownPassReward;
  royal: CrownPassReward;
}

/**
 * Balanced 30-Day Crown Pass Table
 * - Progressive XP curve:
 *     Tiers 1–10:  250 XP/tier (quick early milestones)
 *     Tiers 11–20: 450 XP/tier (mid-season climb)
 *     Tiers 21–30: 700 XP/tier (prestige finale — 14,000 XP total)
 * - Currency pacing (~1 shop cosmetic/month for active Free players):
 *     Free Track total:  5,450 Coins · 46 Gems · 2 Cup Passes · 2 Re-Rolls · Crown Sovereign Pin
 *     Royal Track total: 11,000 Coins · 160 Gems · 3 Cup Passes · 3 Re-Rolls · Royal Monarch Pin
 */
export const CROWN_PASS_TIERS: CrownPassTierDef[] = [
  // ---- TIERS 1–10 (250 XP each) ----
  {
    tier: 1,
    xpRequired: 250,
    xpStep: 250,
    free: { coins: 100, label: '100 Coins' },
    royal: { coins: 200, gems: 4, label: '200 Coins + 4 Gems' },
  },
  {
    tier: 2,
    xpRequired: 500,
    xpStep: 250,
    free: { coins: 100, label: '100 Coins' },
    royal: { coins: 250, label: '250 Coins' },
  },
  {
    tier: 3,
    xpRequired: 750,
    xpStep: 250,
    free: { gems: 2, label: '2 Gems' },
    royal: { gems: 5, label: '5 Gems' },
  },
  {
    tier: 4,
    xpRequired: 1000,
    xpStep: 250,
    free: { coins: 125, label: '125 Coins' },
    royal: { coins: 250, label: '250 Coins' },
  },
  {
    tier: 5,
    xpRequired: 1250,
    xpStep: 250,
    free: { coins: 250, gems: 2, label: '250 Coins + 2 Gems', highlight: true },
    royal: { coins: 500, gems: 8, label: '500 Coins + 8 Gems', highlight: true },
  },
  {
    tier: 6,
    xpRequired: 1500,
    xpStep: 250,
    free: { coins: 125, label: '125 Coins' },
    royal: { rerollTokens: 1, coins: 200, label: '1 Re-Roll + 200 Coins' },
  },
  {
    tier: 7,
    xpRequired: 1750,
    xpStep: 250,
    free: { gems: 2, label: '2 Gems' },
    royal: { gems: 6, label: '6 Gems' },
  },
  {
    tier: 8,
    xpRequired: 2000,
    xpStep: 250,
    free: { coins: 150, label: '150 Coins' },
    royal: { coins: 300, label: '300 Coins' },
  },
  {
    tier: 9,
    xpRequired: 2250,
    xpStep: 250,
    free: { coins: 150, label: '150 Coins' },
    royal: { coins: 300, gems: 5, label: '300 Coins + 5 Gems' },
  },
  {
    tier: 10,
    xpRequired: 2500,
    xpStep: 250,
    free: { coins: 300, tickets: 1, label: '300 Coins + 1 Cup Pass', highlight: true },
    royal: { coins: 600, gems: 10, tickets: 1, label: '600 Coins + 10 Gems + Cup Pass', highlight: true },
  },

  // ---- TIERS 11–20 (450 XP each) ----
  {
    tier: 11,
    xpRequired: 2950,
    xpStep: 450,
    free: { coins: 150, label: '150 Coins' },
    royal: { coins: 300, label: '300 Coins' },
  },
  {
    tier: 12,
    xpRequired: 3400,
    xpStep: 450,
    free: { gems: 3, label: '3 Gems' },
    royal: { gems: 6, label: '6 Gems' },
  },
  {
    tier: 13,
    xpRequired: 3850,
    xpStep: 450,
    free: { coins: 150, label: '150 Coins' },
    royal: { coins: 350, label: '350 Coins' },
  },
  {
    tier: 14,
    xpRequired: 4300,
    xpStep: 450,
    free: { rerollTokens: 1, label: '1 Re-Roll Token' },
    royal: { rerollTokens: 1, gems: 6, label: '1 Re-Roll + 6 Gems' },
  },
  {
    tier: 15,
    xpRequired: 4750,
    xpStep: 450,
    free: { coins: 350, gems: 4, label: '350 Coins + 4 Gems', highlight: true },
    royal: { coins: 750, gems: 12, label: '750 Coins + 12 Gems', highlight: true },
  },
  {
    tier: 16,
    xpRequired: 5200,
    xpStep: 450,
    free: { coins: 175, label: '175 Coins' },
    royal: { coins: 350, label: '350 Coins' },
  },
  {
    tier: 17,
    xpRequired: 5650,
    xpStep: 450,
    free: { gems: 3, label: '3 Gems' },
    royal: { gems: 7, label: '7 Gems' },
  },
  {
    tier: 18,
    xpRequired: 6100,
    xpStep: 450,
    free: { coins: 175, label: '175 Coins' },
    royal: { coins: 400, label: '400 Coins' },
  },
  {
    tier: 19,
    xpRequired: 6550,
    xpStep: 450,
    free: { coins: 200, label: '200 Coins' },
    royal: { coins: 400, gems: 6, label: '400 Coins + 6 Gems' },
  },
  {
    tier: 20,
    xpRequired: 7000,
    xpStep: 450,
    free: { coins: 450, gems: 5, label: '450 Coins + 5 Gems', highlight: true },
    royal: { coins: 950, gems: 15, tickets: 1, label: '950 Coins + 15 Gems + Cup Pass', highlight: true },
  },

  // ---- TIERS 21–30 (700 XP each) ----
  {
    tier: 21,
    xpRequired: 7700,
    xpStep: 700,
    free: { coins: 200, label: '200 Coins' },
    royal: { coins: 400, label: '400 Coins' },
  },
  {
    tier: 22,
    xpRequired: 8400,
    xpStep: 700,
    free: { gems: 4, label: '4 Gems' },
    royal: { gems: 8, label: '8 Gems' },
  },
  {
    tier: 23,
    xpRequired: 9100,
    xpStep: 700,
    free: { coins: 225, label: '225 Coins' },
    royal: { coins: 450, label: '450 Coins' },
  },
  {
    tier: 24,
    xpRequired: 9800,
    xpStep: 700,
    free: { tickets: 1, coins: 150, label: '1 Cup Pass + 150 Coins' },
    royal: { rerollTokens: 1, gems: 8, label: '1 Re-Roll + 8 Gems' },
  },
  {
    tier: 25,
    xpRequired: 10500,
    xpStep: 700,
    free: { coins: 500, gems: 5, label: '500 Coins + 5 Gems', highlight: true },
    royal: { coins: 1100, gems: 14, label: '1,100 Coins + 14 Gems', highlight: true },
  },
  {
    tier: 26,
    xpRequired: 11200,
    xpStep: 700,
    free: { coins: 225, label: '225 Coins' },
    royal: { coins: 450, label: '450 Coins' },
  },
  {
    tier: 27,
    xpRequired: 11900,
    xpStep: 700,
    free: { gems: 4, label: '4 Gems' },
    royal: { gems: 8, label: '8 Gems' },
  },
  {
    tier: 28,
    xpRequired: 12600,
    xpStep: 700,
    free: { rerollTokens: 1, coins: 150, label: '1 Re-Roll + 150 Coins' },
    royal: { coins: 500, label: '500 Coins' },
  },
  {
    tier: 29,
    xpRequired: 13300,
    xpStep: 700,
    free: { coins: 250, gems: 2, label: '250 Coins + 2 Gems' },
    royal: { coins: 500, gems: 10, label: '500 Coins + 10 Gems' },
  },
  {
    tier: 30,
    xpRequired: 14000,
    xpStep: 700,
    free: {
      coins: 800,
      gems: 10,
      cosmeticId: 'pin_crown_sovereign',
      cosmeticLabel: 'Crown Sovereign Pin',
      label: 'Crown Sovereign Pin + 800 Coins + 10 Gems',
      highlight: true,
    },
    royal: {
      coins: 1500,
      gems: 22,
      tickets: 1,
      cosmeticId: 'pin_royal_monarch',
      cosmeticLabel: 'Royal Monarch Pin',
      label: 'Royal Monarch Pin + 1,500 Coins + 22 Gems + Cup Pass',
      highlight: true,
    },
  },
];

export function computeCrownPassTier(xp: number): number {
  const safeXp = Math.max(0, Math.floor(xp || 0));
  let tier = 0;
  for (const def of CROWN_PASS_TIERS) {
    if (safeXp >= def.xpRequired) {
      tier = def.tier;
    } else {
      break;
    }
  }
  return Math.min(CROWN_PASS_MAX_TIER, tier);
}

export interface CrownPassTierProgress {
  tier: number;
  isMaxTier: boolean;
  currentTierFloorXp: number;
  nextTierTargetXp: number;
  xpIntoTier: number;
  xpNeededForTier: number;
  xpRemaining: number;
  progressPct: number;
}

export function getCrownPassTierProgress(xp: number): CrownPassTierProgress {
  const safeXp = Math.max(0, Math.floor(xp || 0));
  const tier = computeCrownPassTier(safeXp);
  const isMaxTier = tier >= CROWN_PASS_MAX_TIER;

  if (isMaxTier) {
    const last = CROWN_PASS_TIERS[CROWN_PASS_TIERS.length - 1];
    return {
      tier: CROWN_PASS_MAX_TIER,
      isMaxTier: true,
      currentTierFloorXp: last.xpRequired,
      nextTierTargetXp: last.xpRequired,
      xpIntoTier: last.xpStep,
      xpNeededForTier: last.xpStep,
      xpRemaining: 0,
      progressPct: 100,
    };
  }

  const currentTierFloorXp = tier === 0 ? 0 : CROWN_PASS_TIERS[tier - 1].xpRequired;
  const nextDef = CROWN_PASS_TIERS[tier];
  const nextTierTargetXp = nextDef.xpRequired;
  const xpNeededForTier = nextDef.xpStep;
  const xpIntoTier = Math.max(0, safeXp - currentTierFloorXp);
  const xpRemaining = Math.max(0, nextTierTargetXp - safeXp);
  const progressPct = Math.min(100, Math.round((xpIntoTier / Math.max(1, xpNeededForTier)) * 100));

  return {
    tier,
    isMaxTier: false,
    currentTierFloorXp,
    nextTierTargetXp,
    xpIntoTier,
    xpNeededForTier,
    xpRemaining,
    progressPct,
  };
}

export function getCrownPassClaimKey(tier: number, track: 'free' | 'royal'): string {
  return `${track === 'royal' ? 'r' : 'f'}_${tier}`;
}

export function computeMatchCrownXp(summary: MatchSummary): number {
  let xp = summary.won ? 120 : 65;
  if (summary.isOnline) xp += 25;
  if (summary.noMercy?.enabled) xp += 30;
  if (summary.isTournament) xp += 55;
  return xp;
}

// ============================================================================
// INVITE & EARN REFERRAL REWARDS & MILESTONES
// ============================================================================

export const REFERRAL_INVITEE_REWARD = {
  coins: 1200,
  gems: 8,
  crownXp: 150,
} as const;

export const REFERRAL_INVITER_REWARD = {
  coins: 1500,
  gems: 10,
  crownXp: 200,
} as const;

export interface ReferralMilestoneDef {
  id: string;
  requiredFriends: number;
  title: string;
  rewardLabel: string;
  coins: number;
  gems: number;
  tickets?: number;
  cosmeticId?: string;
  cosmeticLabel?: string;
}

export const REFERRAL_MILESTONES: ReferralMilestoneDef[] = [
  {
    id: 'ref_m1',
    requiredFriends: 1,
    title: 'First Squadmate',
    rewardLabel: '1,000 Coins + 1 Cup Pass',
    coins: 1000,
    gems: 0,
    tickets: 1,
  },
  {
    id: 'ref_m3',
    requiredFriends: 3,
    title: 'Crown Ambassador',
    rewardLabel: 'Exclusive Ambassador Pin + 1,500 Coins',
    coins: 1500,
    gems: 8,
    cosmeticId: 'pin_ambassador',
    cosmeticLabel: 'Crown Ambassador Pin',
  },
  {
    id: 'ref_m5',
    requiredFriends: 5,
    title: 'Parlor Captain',
    rewardLabel: '2,500 Coins + 20 Gems',
    coins: 2500,
    gems: 20,
  },
  {
    id: 'ref_m10',
    requiredFriends: 10,
    title: 'Grand Recruiter',
    rewardLabel: '6,000 Coins + 45 Gems',
    coins: 6000,
    gems: 45,
  },
];
