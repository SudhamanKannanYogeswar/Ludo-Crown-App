import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  getNetworkQuality,
  handleFirestoreError,
  OperationType,
  reconnectFirestore,
  reportNetworkDegraded,
  reportNetworkSuccess,
} from '../firebase';
import {
  BOT_ROSTER,
  computeLeagueFromElo,
  getTodayDateString,
  LEAGUE_META,
} from '../data/catalog';
import {
  createInitialTokens,
  finalizeMatchStandings,
  isSeatFinished,
  shouldMatchBeCompleted,
} from '../game/ludoEngine';
import { ALL_NO_MERCY_POWER_IDS } from '../data/noMercyCatalog';
import { createInitialNoMercyState } from '../game/noMercyEngine';
import {
  AdminPermission,
  AdminRoleDoc,
  AdminRoleType,
  ChallengeProgressMap,
  ChatMessageDoc,
  GameMode,
  LeagueTier,
  NoMercyConfig,
  NoMercyPowerId,
  NoMercyRoomState,
  PlayerColor,
  PlayerProfile,
  PresenceStatus,
  ReferralClaimDoc,
  ReferralCodeDoc,
  RoomDoc,
  RoomInviteDoc,
  RoomSeat,
  TokenPositions,
  TournamentDoc,
  UserWallet,
} from '../types';

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function createDefaultProfile(uid: string, rawName: string): PlayerProfile {
  const cleanName = clampString(rawName || 'Club Player', 32);
  const displayName = cleanName.length >= 2 ? cleanName : 'Club Player';
  return {
    uid,
    displayName,
    avatarId: 'maharaja',
    avatarFrame: 'frame_brass',
    boardTheme: 'board_emerald',
    diceTheme: 'dice_ivory',
    pinSkin: 'pin_classic',
    moveFxId: 'move_classic',
    captureFxId: 'capture_classic',
    elo: 1050,
    gamesPlayed: 0,
    wins: 0,
    captures: 0,
    sixesRolled: 0,
    winStreak: 0,
    bestStreak: 0,
    trophies: 0,
    level: 1,
    xp: 0,
    league: 'bronze',
    isPublic: true,
    presenceStatus: 'online',
    lastActiveMs: Date.now(),
  };
}

export const FRIEND_ONLINE_STALE_MS = 180_000;

export function normalizeProfileDoc(raw: Record<string, unknown>): PlayerProfile {
  const updatedAt = raw.updatedAt;
  const serverUpdatedAtMs =
    updatedAt instanceof Timestamp
      ? updatedAt.toMillis()
      : typeof raw.serverUpdatedAtMs === 'number' && Number.isFinite(raw.serverUpdatedAtMs)
        ? raw.serverUpdatedAtMs
        : undefined;
  return {
    ...(raw as unknown as PlayerProfile),
    ...(serverUpdatedAtMs !== undefined ? { serverUpdatedAtMs } : {}),
  };
}

export interface PlayerPresenceInfo {
  isOnline: boolean;
  status: PresenceStatus;
  label: string;
  lastSeenText: string;
}

export function resolvePlayerPresence(
  profile: PlayerProfile | undefined,
  nowMs: number = Date.now()
): PlayerPresenceInfo {
  const clientLastActive =
    typeof profile?.lastActiveMs === 'number' && Number.isFinite(profile.lastActiveMs)
      ? profile.lastActiveMs
      : 0;
  const serverUpdated =
    typeof profile?.serverUpdatedAtMs === 'number' && Number.isFinite(profile.serverUpdatedAtMs)
      ? profile.serverUpdatedAtMs
      : 0;
  // Prefer Firestore server timestamp when available to eliminate cross-device clock skew,
  // while taking the fresher value if a local optimistic update just landed.
  const lastActive =
    serverUpdated > 0 && clientLastActive > 0
      ? Math.max(serverUpdated, Math.min(clientLastActive, nowMs + 15_000))
      : serverUpdated > 0
        ? serverUpdated
        : clientLastActive;
  const ageMs = lastActive > 0 ? Math.max(0, nowMs - lastActive) : Number.POSITIVE_INFINITY;
  const isFresh = ageMs <= FRIEND_ONLINE_STALE_MS;

  if (profile && profile.presenceStatus !== 'offline' && isFresh) {
    if (profile.presenceStatus === 'in_match') {
      return {
        isOnline: true,
        status: 'in_match',
        label: 'In a match',
        lastSeenText: 'In a match',
      };
    }
    return {
      isOnline: true,
      status: 'online',
      label: 'In lobby',
      lastSeenText: 'Online now',
    };
  }

  let lastSeenText = 'Offline';
  if (lastActive > 0 && Number.isFinite(ageMs)) {
    const mins = Math.floor(ageMs / 60_000);
    if (mins < 1) {
      lastSeenText = 'Offline · just now';
    } else if (mins < 60) {
      lastSeenText = `Offline · ${mins}m ago`;
    } else {
      const hours = Math.floor(mins / 60);
      if (hours < 24) {
        lastSeenText = `Offline · ${hours}h ago`;
      } else {
        const days = Math.floor(hours / 24);
        lastSeenText = `Offline · ${days}d ago`;
      }
    }
  }

  return {
    isOnline: false,
    status: 'offline',
    label: lastSeenText,
    lastSeenText,
  };
}

export async function updateUserPresence(
  uid: string,
  presenceStatus: PresenceStatus
): Promise<void> {
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      presenceStatus,
      lastActiveMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Best-effort heartbeat — never interrupt gameplay or sign-out if offline/transitioning
  }
}

export function createDefaultWallet(uid: string): UserWallet {
  const today = getTodayDateString();
  return {
    uid,
    coins: 1200,
    gems: 15,
    unlockedCosmetics: ['board_emerald', 'dice_ivory', 'frame_brass'],
    dailyStreak: 0,
    lastDailyClaimDate: '',
    dailyChallengesDate: today,
    challengeProgress: {
      rollSixes: 0,
      captures: 0,
      matchesPlayed: 0,
      matchesWon: 0,
    },
    claimedChallenges: [],
    adRewardedCountToday: 0,
    adDate: today,
    freeTournamentTickets: 1,
    rerollTokens: 1,
  };
}

export async function ensureUserDocs(
  uid: string,
  displayName: string
): Promise<{ profile: PlayerProfile; wallet: UserWallet }> {
  const profilePath = `profiles/${uid}`;
  const walletPath = `userWallets/${uid}`;

  let profile: PlayerProfile;
  try {
    const pSnap = await getDoc(doc(db, 'profiles', uid));
    if (pSnap.exists()) {
      profile = pSnap.data() as PlayerProfile;
    } else {
      profile = createDefaultProfile(uid, displayName);
      await setDoc(doc(db, 'profiles', uid), {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  let wallet: UserWallet;
  try {
    const wSnap = await getDoc(doc(db, 'userWallets', uid));
    if (wSnap.exists()) {
      wallet = wSnap.data() as UserWallet;
    } else {
      wallet = createDefaultWallet(uid);
      await setDoc(doc(db, 'userWallets', uid), {
        ...wallet,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, walletPath);
  }

  return { profile, wallet };
}

export function subscribeProfile(
  uid: string,
  onData: (profile: PlayerProfile) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'profiles', uid),
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as PlayerProfile);
      }
    },
    (error) => {
      console.warn('Profile subscription warning:', error?.message || error);
    }
  );
}

export function subscribeWallet(
  uid: string,
  onData: (wallet: UserWallet) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'userWallets', uid),
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as UserWallet);
      }
    },
    (error) => {
      console.warn('Wallet subscription warning:', error?.message || error);
    }
  );
}

export function subscribePublicProfiles(
  onData: (profiles: PlayerProfile[]) => void
): Unsubscribe {
  const q = query(collection(db, 'profiles'), where('isPublic', '==', true), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeProfileDoc(d.data() as Record<string, unknown>)));
    },
    (error) => {
      console.warn('Public profiles subscription warning:', error?.message || error);
    }
  );
}

/**
 * Subscribes directly to each accepted friend's profile document (up to 30 friends) so
 * friend online/in-match presence is always accurate even when total players exceed 80,
 * with zero composite indexes and zero updates while friends are offline.
 */
export function subscribeFriendProfiles(
  friendUids: string[],
  onData: (profilesByUid: Record<string, PlayerProfile>) => void
): Unsubscribe {
  const uniqueUids = Array.from(new Set(friendUids.filter(Boolean))).slice(0, 30);
  if (uniqueUids.length === 0) {
    onData({});
    return () => {};
  }
  const latest: Record<string, PlayerProfile> = {};
  const unsubs = uniqueUids.map((friendUid) =>
    onSnapshot(
      doc(db, 'profiles', friendUid),
      (snap) => {
        if (snap.exists()) {
          latest[friendUid] = normalizeProfileDoc(snap.data() as Record<string, unknown>);
        } else {
          delete latest[friendUid];
        }
        onData({ ...latest });
      },
      () => {
        // Benign if a friend set profile private or deleted their account
      }
    )
  );
  return () => {
    unsubs.forEach((u) => u());
  };
}

function sanitizeCosmeticId(val: unknown, fallback: string): string {
  if (typeof val === 'string') {
    const clean = val.trim().slice(0, 64);
    if (clean.length >= 1 && /^[a-zA-Z0-9_-]+$/.test(clean)) {
      return clean;
    }
  }
  return fallback;
}

export async function updateProfileCustomization(
  uid: string,
  updates: Pick<PlayerProfile, 'displayName' | 'avatarId' | 'avatarFrame' | 'boardTheme' | 'diceTheme'> & {
    pinSkin?: string;
    moveFxId?: string;
    captureFxId?: string;
  }
) {
  const path = `profiles/${uid}`;
  const cleanName = clampString(updates.displayName, 32);
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      displayName: cleanName.length >= 2 ? cleanName : 'Club Player',
      avatarId: sanitizeCosmeticId(updates.avatarId, 'maharaja'),
      avatarFrame: sanitizeCosmeticId(updates.avatarFrame, 'frame_brass'),
      boardTheme: sanitizeCosmeticId(updates.boardTheme, 'board_emerald'),
      diceTheme: sanitizeCosmeticId(updates.diceTheme, 'dice_ivory'),
      ...(updates.pinSkin !== undefined ? { pinSkin: sanitizeCosmeticId(updates.pinSkin, 'pin_classic') } : {}),
      ...(updates.moveFxId !== undefined ? { moveFxId: sanitizeCosmeticId(updates.moveFxId, 'move_classic') } : {}),
      ...(updates.captureFxId !== undefined
        ? { captureFxId: sanitizeCosmeticId(updates.captureFxId, 'capture_classic') }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProfileStats(
  uid: string,
  stats: Pick<
    PlayerProfile,
    'elo' | 'gamesPlayed' | 'wins' | 'captures' | 'sixesRolled' | 'winStreak' | 'bestStreak' | 'trophies' | 'level' | 'xp'
  >
) {
  const path = `profiles/${uid}`;
  const clampedElo = Math.max(100, Math.min(5000, Math.round(stats.elo)));
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      elo: clampedElo,
      gamesPlayed: Math.max(0, Math.floor(stats.gamesPlayed)),
      wins: Math.max(0, Math.min(Math.floor(stats.gamesPlayed), Math.floor(stats.wins))),
      captures: Math.max(0, Math.floor(stats.captures)),
      sixesRolled: Math.max(0, Math.floor(stats.sixesRolled)),
      winStreak: Math.max(0, Math.floor(stats.winStreak)),
      bestStreak: Math.max(0, Math.floor(stats.bestStreak)),
      trophies: Math.max(0, Math.floor(stats.trophies)),
      level: Math.max(1, Math.min(500, Math.floor(stats.level))),
      xp: Math.max(0, Math.floor(stats.xp)),
      league: computeLeagueFromElo(clampedElo),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWalletEconomy(
  uid: string,
  payload: Pick<UserWallet, 'coins' | 'gems' | 'unlockedCosmetics' | 'freeTournamentTickets'> & {
    rerollTokens?: number;
  }
) {
  const path = `userWallets/${uid}`;
  try {
    await updateDoc(doc(db, 'userWallets', uid), {
      coins: Math.max(0, Math.min(10000000, Math.floor(payload.coins))),
      gems: Math.max(0, Math.min(1000000, Math.floor(payload.gems))),
      unlockedCosmetics: payload.unlockedCosmetics.slice(0, 100),
      freeTournamentTickets: Math.max(0, Math.min(20, Math.floor(payload.freeTournamentTickets))),
      ...(typeof payload.rerollTokens === 'number'
        ? { rerollTokens: Math.max(0, Math.min(3, Math.floor(payload.rerollTokens))) }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWalletRewardsAndChallenges(
  uid: string,
  payload: Pick<
    UserWallet,
    'coins' | 'gems' | 'dailyStreak' | 'lastDailyClaimDate' | 'dailyChallengesDate' | 'challengeProgress' | 'claimedChallenges'
  > & {
    unlockedCosmetics?: string[];
    crownPassSeasonId?: string;
    crownPassXp?: number;
    crownPassClaimed?: string[];
    crownPassRoyalUnlocked?: boolean;
  }
) {
  const path = `userWallets/${uid}`;
  const cleanProgress: ChallengeProgressMap = {
    rollSixes: Math.max(0, Math.floor(payload.challengeProgress.rollSixes)),
    captures: Math.max(0, Math.floor(payload.challengeProgress.captures)),
    matchesPlayed: Math.max(0, Math.floor(payload.challengeProgress.matchesPlayed)),
    matchesWon: Math.max(0, Math.floor(payload.challengeProgress.matchesWon)),
  };
  const updateBody: Record<string, unknown> = {
    coins: Math.max(0, Math.min(10000000, Math.floor(payload.coins))),
    gems: Math.max(0, Math.min(1000000, Math.floor(payload.gems))),
    dailyStreak: Math.max(0, Math.min(365, Math.floor(payload.dailyStreak))),
    lastDailyClaimDate: clampString(payload.lastDailyClaimDate, 16),
    dailyChallengesDate: clampString(payload.dailyChallengesDate, 16),
    challengeProgress: cleanProgress,
    claimedChallenges: payload.claimedChallenges.slice(0, 10),
    updatedAt: serverTimestamp(),
  };
  if (Array.isArray(payload.unlockedCosmetics)) {
    updateBody.unlockedCosmetics = payload.unlockedCosmetics.slice(0, 100);
  }
  if (typeof payload.crownPassSeasonId === 'string') {
    updateBody.crownPassSeasonId = payload.crownPassSeasonId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  }
  if (typeof payload.crownPassXp === 'number') {
    updateBody.crownPassXp = Math.max(0, Math.min(100000, Math.floor(payload.crownPassXp)));
  }
  if (Array.isArray(payload.crownPassClaimed)) {
    updateBody.crownPassClaimed = payload.crownPassClaimed.slice(0, 64);
  }
  if (typeof payload.crownPassRoyalUnlocked === 'boolean') {
    updateBody.crownPassRoyalUnlocked = payload.crownPassRoyalUnlocked;
  }
  try {
    await updateDoc(doc(db, 'userWallets', uid), updateBody);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWalletAdReward(
  uid: string,
  payload: Pick<UserWallet, 'coins' | 'gems' | 'adRewardedCountToday' | 'adDate' | 'freeTournamentTickets'> & {
    rerollTokens?: number;
    crownPassSeasonId?: string;
    crownPassXp?: number;
    crownPassClaimed?: string[];
    crownPassRoyalUnlocked?: boolean;
  }
) {
  const path = `userWallets/${uid}`;
  const updateBody: Record<string, unknown> = {
    coins: Math.max(0, Math.min(10000000, Math.floor(payload.coins))),
    gems: Math.max(0, Math.min(1000000, Math.floor(payload.gems))),
    adRewardedCountToday: Math.max(0, Math.min(50, Math.floor(payload.adRewardedCountToday))),
    adDate: clampString(payload.adDate, 16),
    freeTournamentTickets: Math.max(0, Math.min(20, Math.floor(payload.freeTournamentTickets))),
    updatedAt: serverTimestamp(),
  };
  if (typeof payload.rerollTokens === 'number') {
    updateBody.rerollTokens = Math.max(0, Math.min(3, Math.floor(payload.rerollTokens)));
  }
  if (typeof payload.crownPassSeasonId === 'string') {
    updateBody.crownPassSeasonId = payload.crownPassSeasonId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  }
  if (typeof payload.crownPassXp === 'number') {
    updateBody.crownPassXp = Math.max(0, Math.min(100000, Math.floor(payload.crownPassXp)));
  }
  if (Array.isArray(payload.crownPassClaimed)) {
    updateBody.crownPassClaimed = payload.crownPassClaimed.slice(0, 64);
  }
  if (typeof payload.crownPassRoyalUnlocked === 'boolean') {
    updateBody.crownPassRoyalUnlocked = payload.crownPassRoyalUnlocked;
  }
  try {
    await updateDoc(doc(db, 'userWallets', uid), updateBody);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWalletCrownPassAndReferral(
  uid: string,
  payload: {
    coins: number;
    gems: number;
    unlockedCosmetics?: string[];
    freeTournamentTickets?: number;
    rerollTokens?: number;
    crownPassSeasonId?: string;
    crownPassXp?: number;
    crownPassClaimed?: string[];
    crownPassRoyalUnlocked?: boolean;
    referredByCode?: string;
    claimedReferralMilestones?: string[];
  }
) {
  const path = `userWallets/${uid}`;
  const updateBody: Record<string, unknown> = {
    coins: Math.max(0, Math.min(10000000, Math.floor(payload.coins))),
    gems: Math.max(0, Math.min(1000000, Math.floor(payload.gems))),
    updatedAt: serverTimestamp(),
  };
  if (Array.isArray(payload.unlockedCosmetics)) {
    updateBody.unlockedCosmetics = payload.unlockedCosmetics.slice(0, 100);
  }
  if (typeof payload.freeTournamentTickets === 'number') {
    updateBody.freeTournamentTickets = Math.max(0, Math.min(20, Math.floor(payload.freeTournamentTickets)));
  }
  if (typeof payload.rerollTokens === 'number') {
    updateBody.rerollTokens = Math.max(0, Math.min(3, Math.floor(payload.rerollTokens)));
  }
  if (typeof payload.crownPassSeasonId === 'string') {
    updateBody.crownPassSeasonId = payload.crownPassSeasonId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  }
  if (typeof payload.crownPassXp === 'number') {
    updateBody.crownPassXp = Math.max(0, Math.min(100000, Math.floor(payload.crownPassXp)));
  }
  if (Array.isArray(payload.crownPassClaimed)) {
    updateBody.crownPassClaimed = payload.crownPassClaimed.slice(0, 64);
  }
  if (typeof payload.crownPassRoyalUnlocked === 'boolean') {
    updateBody.crownPassRoyalUnlocked = payload.crownPassRoyalUnlocked;
  }
  if (typeof payload.referredByCode === 'string' && payload.referredByCode.length > 0) {
    updateBody.referredByCode = payload.referredByCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  }
  if (Array.isArray(payload.claimedReferralMilestones)) {
    updateBody.claimedReferralMilestones = payload.claimedReferralMilestones.slice(0, 32);
  }
  try {
    await updateDoc(doc(db, 'userWallets', uid), updateBody);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// REAL-TIME MULTIPLAYER ROOMS & SECURE MATCHMAKING
// ============================================================================

function seatColorsForMax(maxPlayers: 2 | 3 | 4): PlayerColor[] {
  if (maxPlayers === 2) return ['red', 'yellow'];
  if (maxPlayers === 3) return ['red', 'green', 'yellow'];
  return ['red', 'green', 'yellow', 'blue'];
}

function sanitizeBonusPowerId(powerId?: NoMercyPowerId | null): NoMercyPowerId | undefined {
  if (!powerId) return undefined;
  return ALL_NO_MERCY_POWER_IDS.includes(powerId) ? powerId : undefined;
}

function isValidPlayerColor(color: unknown): color is PlayerColor {
  return color === 'red' || color === 'green' || color === 'yellow' || color === 'blue';
}

function sanitizeNoMercyConfigForFirestore(cfg: NoMercyConfig): NoMercyConfig {
  const validVariant =
    cfg.variant === 'classic_chaos' ||
    cfg.variant === 'custom_draft' ||
    cfg.variant === 'battle_royale' ||
    cfg.variant === 'chase_leader'
      ? cfg.variant
      : 'classic_chaos';
  const cleanPowers: NoMercyPowerId[] = Array.isArray(cfg.enabledPowers)
    ? Array.from(
        new Set(
          cfg.enabledPowers.filter(
            (id): id is NoMercyPowerId =>
              typeof id === 'string' &&
              id.length > 0 &&
              id.length <= 32 &&
              ALL_NO_MERCY_POWER_IDS.includes(id as NoMercyPowerId)
          )
        )
      ).slice(0, 24)
    : [];
  const rawChase = Number(cfg.chaseDurationMs);
  const chaseDurationMs = Math.max(
    180_000,
    Math.min(300_000, Number.isFinite(rawChase) && rawChase > 0 ? Math.floor(rawChase) : 240_000)
  );
  return {
    enabled: true,
    variant: validVariant,
    enabledPowers: cleanPowers,
    chaseDurationMs,
  };
}

export async function createMultiplayerRoom(
  profile: PlayerProfile,
  options: {
    visibility: 'public' | 'private';
    mode: GameMode;
    maxPlayers: 2 | 3 | 4;
    entryStake: number;
    noMercy?: NoMercyConfig;
    bonusPowerId?: NoMercyPowerId | null;
    teamMode?: boolean;
  }
): Promise<string> {
  const effectiveTeamMode = Boolean(options.teamMode);
  const resolvedMaxPlayers: 2 | 3 | 4 = effectiveTeamMode ? 4 : options.maxPlayers;
  const roomCode = generateRoomCode();
  const roomPath = `rooms/${roomCode}`;
  const activeColors = seatColorsForMax(resolvedMaxPlayers);
  const cleanBonusPower = options.noMercy?.enabled
    ? sanitizeBonusPowerId(options.bonusPowerId)
    : undefined;
  const hostSeat: RoomSeat = {
    uid: profile.uid,
    name: clampString(profile.displayName, 32),
    avatarId: profile.avatarId,
    avatarFrame: profile.avatarFrame,
    color: activeColors[0],
    pinSkin: sanitizeCosmeticId(profile.pinSkin, 'pin_classic'),
    moveFxId: sanitizeCosmeticId(profile.moveFxId, 'move_classic'),
    captureFxId: sanitizeCosmeticId(profile.captureFxId, 'capture_classic'),
    isBot: false,
    elo: profile.elo,
    autoPlay: false,
    away: false,
    lastSeenMs: Date.now(),
    completedWithAutoPlay: false,
    forfeited: false,
    dryRolls: 0,
    missedTurns: 0,
    timedOutCurrentTurn: false,
    ...(cleanBonusPower ? { bonusPowerId: cleanBonusPower } : {}),
  };

  try {
    // Hard server-side invariant: exit any lingering active online match before opening a new table
    await forfeitAllOtherActiveRoomsForUser(profile.uid, profile.displayName, roomCode);

    const noMercyClean = options.noMercy?.enabled
      ? sanitizeNoMercyConfigForFirestore(options.noMercy)
      : undefined;

    await setDoc(doc(db, 'rooms', roomCode), {
      roomCode,
      hostUid: profile.uid,
      visibility: options.visibility,
      mode: options.mode,
      maxPlayers: resolvedMaxPlayers,
      entryStake: Math.max(0, Math.min(10000, Math.floor(options.entryStake))),
      status: 'waiting',
      openPublic: options.visibility === 'public',
      playerUids: [profile.uid],
      seats: [hostSeat],
      tokens: createInitialTokens(noMercyClean ? 'classic' : options.mode, activeColors),
      turnIndex: 0,
      diceValue: 0,
      turnPhase: 'roll',
      consecutiveSixes: 0,
      winnerColor: '',
      winnerUid: '',
      lastActionText: clampString(
        effectiveTeamMode
          ? `${profile.displayName} opened 2v2 Team Up table ${roomCode}.`
          : `${profile.displayName} opened table ${roomCode}.`,
        100
      ),
      turnCount: 0,
      ...(effectiveTeamMode ? { teamMode: true } : {}),
      ...(noMercyClean ? { noMercy: noMercyClean } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return roomCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, roomPath);
  }
}

export const PUBLIC_ROOM_STALE_MS = 90_000;

export async function listOpenPublicRooms(): Promise<RoomDoc[]> {
  const path = 'rooms';
  try {
    const q = query(collection(db, 'rooms'), where('openPublic', '==', true), limit(25));
    const snap = await getDocs(q);
    const now = Date.now();
    return snap.docs
      .map((d) => {
        const data = d.data();
        const updatedAtMs =
          data.updatedAt instanceof Timestamp
            ? data.updatedAt.toMillis()
            : data.createdAt instanceof Timestamp
              ? data.createdAt.toMillis()
              : 0;
        return {
          ...(data as Omit<RoomDoc, 'id'>),
          id: d.id,
          updatedAtMs,
        };
      })
      .filter(
        (r) =>
          r.status === 'waiting' &&
          r.openPublic === true &&
          r.updatedAtMs > 0 &&
          now - r.updatedAtMs <= PUBLIC_ROOM_STALE_MS
      )
      .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function cleanupOwnStaleWaitingRooms(
  uid: string,
  keepRoomId?: string | null
): Promise<void> {
  if (!uid) return;
  try {
    const q = query(collection(db, 'rooms'), where('openPublic', '==', true), limit(25));
    const snap = await getDocs(q);
    const staleOwnDocs = snap.docs.filter((d) => {
      if (keepRoomId && d.id === keepRoomId) return false;
      const data = d.data();
      return data.hostUid === uid && data.status === 'waiting';
    });
    if (staleOwnDocs.length > 0) {
      await Promise.allSettled(staleOwnDocs.map((d) => deleteDoc(doc(db, 'rooms', d.id))));
    }
  } catch {
    // Best-effort cleanup of abandoned rooms owned by the current user
  }
}

export async function touchWaitingRoomHeartbeat(roomId: string): Promise<void> {
  if (!roomId) return;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Benign if room already started or closed
  }
}

export async function peekRoomByCode(roomCodeRaw: string): Promise<RoomDoc | null> {
  const roomCode = roomCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (roomCode.length !== 6) return null;
  try {
    const snap = await getDoc(doc(db, 'rooms', roomCode));
    if (!snap.exists()) return null;
    return normalizeRoomDocSnapshot(snap.id, snap.data() as Record<string, unknown>, Date.now());
  } catch {
    return null;
  }
}

export async function fetchFreshRoomDoc(roomId: string): Promise<RoomDoc | null> {
  if (!roomId) return null;
  const ref = doc(db, 'rooms', roomId);
  const t0 = Date.now();
  const serverTimeoutMs = getNetworkQuality() === 'good' ? 5500 : 8500;
  try {
    const snap = await withOpTimeout(getDocFromServer(ref), serverTimeoutMs, 'fetch_room_server');
    reportNetworkSuccess(Date.now() - t0);
    if (!snap.exists()) return null;
    return normalizeRoomDocSnapshot(snap.id, snap.data() as Record<string, unknown>, Date.now());
  } catch {
    reportNetworkDegraded(14_000);
    try {
      const snap = await withOpTimeout(getDoc(ref), 3500, 'fetch_room_cache');
      if (!snap.exists()) return null;
      return normalizeRoomDocSnapshot(snap.id, snap.data() as Record<string, unknown>, Date.now());
    } catch {
      return null;
    }
  }
}

export async function joinRoomByCode(
  roomCodeRaw: string,
  profile: PlayerProfile,
  bonusPowerId?: NoMercyPowerId | null
): Promise<RoomDoc> {
  const roomCode = roomCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (roomCode.length !== 6) {
    throw new Error('Enter a valid 6-character table code.');
  }
  const path = `rooms/${roomCode}`;
  try {
    const ref = doc(db, 'rooms', roomCode);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error(`Table ${roomCode} was not found.`);
    }
    const room = { ...(snap.data() as Omit<RoomDoc, 'id'>), id: snap.id };
    if (room.status === 'finished') {
      throw new Error(`Table ${roomCode} has already finished.`);
    }
    if (room.playerUids.includes(profile.uid)) {
      return room;
    }
    if (room.status !== 'waiting') {
      throw new Error('This table has already started playing.');
    }
    if (room.seats.length >= room.maxPlayers) {
      throw new Error('This table is full.');
    }

    const palette = seatColorsForMax(room.maxPlayers);
    const takenColors = new Set(room.seats.map((s) => s.color));
    const nextColor = palette.find((c) => !takenColors.has(c)) || 'yellow';

    const newSeat: RoomSeat = {
      uid: profile.uid,
      name: clampString(profile.displayName, 32),
      avatarId: profile.avatarId,
      avatarFrame: profile.avatarFrame,
      color: nextColor,
      pinSkin: sanitizeCosmeticId(profile.pinSkin, 'pin_classic'),
      moveFxId: sanitizeCosmeticId(profile.moveFxId, 'move_classic'),
      captureFxId: sanitizeCosmeticId(profile.captureFxId, 'capture_classic'),
      isBot: false,
      elo: profile.elo,
      autoPlay: false,
      away: false,
      lastSeenMs: Date.now(),
      completedWithAutoPlay: false,
      forfeited: false,
      dryRolls: 0,
      missedTurns: 0,
      timedOutCurrentTurn: false,
    };

    // Hard server-side invariant: exit any other active online match before joining this table
    await forfeitAllOtherActiveRoomsForUser(profile.uid, profile.displayName, roomCode);

    // Re-read fresh snapshot in case another player filled a seat while forfeiting older tables
    const freshSnap = await getDoc(ref);
    if (!freshSnap.exists()) {
      throw new Error(`Table ${roomCode} was closed.`);
    }
    const freshRoom = { ...(freshSnap.data() as Omit<RoomDoc, 'id'>), id: freshSnap.id };
    if (freshRoom.status === 'finished') {
      throw new Error(`Table ${roomCode} has already finished.`);
    }
    if (freshRoom.playerUids.includes(profile.uid)) {
      return freshRoom;
    }
    if (freshRoom.status !== 'waiting') {
      throw new Error('This table has already started playing.');
    }
    if (freshRoom.seats.length >= freshRoom.maxPlayers) {
      throw new Error('This table is full.');
    }
    const freshPalette = seatColorsForMax(freshRoom.maxPlayers);
    const freshTaken = new Set(freshRoom.seats.map((s) => s.color));
    const freshColor = freshPalette.find((c) => !freshTaken.has(c)) || nextColor;
    const cleanBonusPower = freshRoom.noMercy?.enabled
      ? sanitizeBonusPowerId(bonusPowerId)
      : undefined;
    const seatToInsert: RoomSeat = {
      ...newSeat,
      color: freshColor,
      ...(cleanBonusPower ? { bonusPowerId: cleanBonusPower } : {}),
    };

    const nextPlayerUids = [...freshRoom.playerUids, profile.uid];
    const nextSeats = [...freshRoom.seats, seatToInsert];

    await updateDoc(ref, {
      playerUids: nextPlayerUids,
      seats: nextSeats,
      lastActionText: clampString(`${profile.displayName} joined the table.`, 110),
      updatedAt: serverTimestamp(),
    });

    return { ...freshRoom, playerUids: nextPlayerUids, seats: nextSeats };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Table ') || error.message.includes('This table'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function findOrCreateQuickMatch(
  profile: PlayerProfile,
  options: {
    mode: GameMode;
    maxPlayers: 2 | 3 | 4;
    entryStake: number;
    noMercy?: NoMercyConfig;
    bonusPowerId?: NoMercyPowerId | null;
    teamMode?: boolean;
  }
): Promise<string> {
  // Clean up any abandoned waiting rooms left behind by this user first
  await cleanupOwnStaleWaitingRooms(profile.uid);

  const wantNoMercy = Boolean(options.noMercy?.enabled);
  const wantTeamMode = Boolean(options.teamMode);
  const resolvedMaxPlayers: 2 | 3 | 4 = wantTeamMode ? 4 : options.maxPlayers;
  // Only match into actively heartbeating public waiting rooms (updated within the last 45s)
  const openRooms = await listOpenPublicRooms();
  const candidates = openRooms.filter(
    (r) =>
      r.status === 'waiting' &&
      r.mode === options.mode &&
      r.maxPlayers === resolvedMaxPlayers &&
      Boolean(r.teamMode) === wantTeamMode &&
      Boolean(r.noMercy?.enabled) === wantNoMercy &&
      (!wantNoMercy || r.noMercy?.variant === options.noMercy?.variant) &&
      r.seats.length < r.maxPlayers &&
      !r.playerUids.includes(profile.uid) &&
      r.hostUid !== profile.uid
  );

  for (const candidate of candidates) {
    try {
      await joinRoomByCode(candidate.roomCode, profile, options.bonusPowerId);
      return candidate.roomCode;
    } catch {
      // Room may have just started, filled, or closed — try next candidate or open a fresh room
    }
  }

  return createMultiplayerRoom(profile, {
    visibility: 'public',
    mode: options.mode,
    maxPlayers: resolvedMaxPlayers,
    entryStake: options.entryStake,
    noMercy: options.noMercy,
    bonusPowerId: options.bonusPowerId,
    teamMode: wantTeamMode,
  });
}

export async function addBotToWaitingRoom(
  room: RoomDoc,
  preferredColor?: PlayerColor
): Promise<void> {
  if (!room || room.status !== 'waiting') return;
  const path = `rooms/${room.id}`;
  const ref = doc(db, 'rooms', room.id);

  let latestRoom = room;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const fresh = snap.data() as Omit<RoomDoc, 'id'>;
    if (fresh.status !== 'waiting') return;
    latestRoom = { ...fresh, id: snap.id };
  } catch {
    // Fall back to provided snapshot
  }

  const palette = seatColorsForMax(latestRoom.maxPlayers);
  const takenColors = new Set(latestRoom.seats.map((s) => s.color));
  if (latestRoom.seats.length >= latestRoom.maxPlayers) return;

  const targetColor =
    preferredColor && !takenColors.has(preferredColor)
      ? preferredColor
      : palette.find((c) => !takenColors.has(c));
  if (!targetColor) return;

  const usedBotUids = new Set(latestRoom.seats.map((s) => s.uid));
  const nextBot =
    BOT_ROSTER.find(
      (b) => !usedBotUids.has(`bot_${b.uid}_${targetColor}`) && !latestRoom.seats.some((s) => s.name === b.name)
    ) || BOT_ROSTER[latestRoom.seats.length % BOT_ROSTER.length];

  const botSeat: RoomSeat = {
    uid: `bot_${nextBot.uid}_${targetColor}`,
    name: nextBot.name,
    avatarId: nextBot.avatarId,
    avatarFrame: nextBot.avatarFrame,
    color: targetColor,
    isBot: true,
    elo: nextBot.elo,
    dryRolls: 0,
  };

  try {
    await updateDoc(ref, {
      seats: [...latestRoom.seats, botSeat],
      lastActionText: clampString(`${nextBot.name} joined the waiting seat.`, 110),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeBotFromWaitingRoom(
  room: RoomDoc,
  botUid: string
): Promise<void> {
  if (!room || room.status !== 'waiting') return;
  const path = `rooms/${room.id}`;
  const ref = doc(db, 'rooms', room.id);

  let latestRoom = room;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const fresh = snap.data() as Omit<RoomDoc, 'id'>;
    if (fresh.status !== 'waiting') return;
    latestRoom = { ...fresh, id: snap.id };
  } catch {
    // Fall back to provided snapshot
  }

  const target = latestRoom.seats.find((s) => s.uid === botUid && s.isBot);
  if (!target) return;
  const nextSeats = latestRoom.seats.filter((s) => s.uid !== botUid);
  if (nextSeats.length < latestRoom.playerUids.length) return;
  try {
    await updateDoc(ref, {
      seats: nextSeats,
      lastActionText: clampString(`${target.name} vacated the seat.`, 110),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWaitingRoomNoMercy(
  room: RoomDoc,
  nextNoMercy: NoMercyConfig
): Promise<void> {
  if (!room || room.status !== 'waiting' || !nextNoMercy.enabled) return;
  const path = `rooms/${room.id}`;
  const ref = doc(db, 'rooms', room.id);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const fresh = snap.data() as Omit<RoomDoc, 'id'>;
    if (fresh.status !== 'waiting') return;
  } catch {
    // Proceed with update attempt if read failed transiently
  }

  const noMercyClean = sanitizeNoMercyConfigForFirestore(nextNoMercy);
  try {
    await updateDoc(ref, {
      noMercy: noMercyClean,
      lastActionText: clampString('Updated No Mercy power deck.', 110),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, {
      action: 'updateWaitingRoomNoMercy',
      variant: noMercyClean.variant,
      enabledPowersCount: noMercyClean.enabledPowers.length,
      chaseDurationMs: noMercyClean.chaseDurationMs,
    });
  }
}

export async function setWaitingRoomSeatBonusPower(
  room: RoomDoc,
  uid: string,
  bonusPowerId: NoMercyPowerId
): Promise<void> {
  if (!room || room.status !== 'waiting' || !room.noMercy?.enabled) return;
  const cleanBonus = sanitizeBonusPowerId(bonusPowerId);
  if (!cleanBonus) return;
  const path = `rooms/${room.id}`;
  const ref = doc(db, 'rooms', room.id);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const fresh = snap.data() as Omit<RoomDoc, 'id'>;
      if (fresh.status !== 'waiting') return;
      if (!Array.isArray(fresh.seats) || !fresh.playerUids.includes(uid)) return;
      const nextSeats = fresh.seats.map((s) =>
        !s.isBot && s.uid === uid ? { ...s, bonusPowerId: cleanBonus } : s
      );
      tx.update(ref, {
        seats: nextSeats,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Allows any seated waiting-room player to switch to an open color/team seat cleanly via transaction.
 * Updates only `seats` and `updatedAt` (matches Firestore Action 3c for seated waiting members).
 */
export async function switchWaitingRoomSeatColor(
  room: RoomDoc,
  uid: string,
  targetColor: PlayerColor
): Promise<{ ok: boolean; message?: string }> {
  if (!room || room.status !== 'waiting') {
    return { ok: false, message: 'The match has already started.' };
  }
  const ref = doc(db, 'rooms', room.id);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        return { ok: false, message: 'This table is no longer available.' };
      }
      const fresh = snap.data() as Omit<RoomDoc, 'id'>;
      if (fresh.status !== 'waiting') {
        return { ok: false, message: 'This table has already started playing.' };
      }
      if (!Array.isArray(fresh.seats) || !fresh.playerUids.includes(uid)) {
        return { ok: false, message: 'You are not seated at this table.' };
      }
      const palette = seatColorsForMax(fresh.maxPlayers);
      if (!palette.includes(targetColor)) {
        return { ok: false, message: 'That seat is not available in this table format.' };
      }
      const mySeat = fresh.seats.find((s) => !s.isBot && s.uid === uid);
      if (!mySeat) {
        return { ok: false, message: 'Seat not found.' };
      }
      if (mySeat.color === targetColor) {
        return { ok: true };
      }
      if (fresh.seats.some((s) => s.color === targetColor)) {
        return { ok: false, message: 'That seat was just taken!' };
      }
      const nextSeats = fresh.seats.map((s) =>
        !s.isBot && s.uid === uid ? { ...s, color: targetColor } : s
      );
      tx.update(ref, {
        seats: nextSeats,
        updatedAt: serverTimestamp(),
      });
      return { ok: true };
    });
  } catch {
    return { ok: false, message: 'Could not switch team seat right now. Please try again.' };
  }
}

async function withOpTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`NETWORK_TIMEOUT:${label}`)), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function startMultiplayerRoom(
  room: RoomDoc,
  fillEmptyWithBots: boolean
): Promise<RoomDoc | null> {
  const path = `rooms/${room.id}`;
  const ref = doc(db, 'rooms', room.id);

  let lastDiag: Record<string, unknown> = { action: 'startMultiplayerRoom' };
  const attemptStart = async (): Promise<RoomDoc | null> => {
    const t0 = Date.now();
    const result = await withOpTimeout(
      runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return null;
        const latestRoom = normalizeRoomDocSnapshot(
          snap.id,
          snap.data() as Record<string, unknown>,
          Date.now()
        );

        // Already started on server (e.g. previous attempt succeeded while snapshot lagged) — return it!
        if (latestRoom.status !== 'waiting') {
          return latestRoom;
        }

        const palette = seatColorsForMax(latestRoom.maxPlayers);
        const takenColors = new Set(latestRoom.seats.map((s) => s.color));
        const nowMs = Date.now();
        const seats: RoomSeat[] = latestRoom.seats.map((s) => ({
          ...s,
          isBot: Boolean(s.isBot),
          autoPlay: false,
          away: false,
          lastSeenMs: nowMs,
          completedWithAutoPlay: false,
          forfeited: false,
          dryRolls: 0,
          missedTurns: 0,
          timedOutCurrentTurn: false,
        }));

        if (fillEmptyWithBots || seats.length < 2 || latestRoom.teamMode) {
          let botIdx = 0;
          for (const color of palette) {
            if (seats.length >= latestRoom.maxPlayers) break;
            if (!takenColors.has(color)) {
              const bot = BOT_ROSTER[botIdx % BOT_ROSTER.length];
              botIdx++;
              seats.push({
                uid: `bot_${bot.uid}_${color}`,
                name: bot.name,
                avatarId: bot.avatarId,
                avatarFrame: bot.avatarFrame,
                color,
                isBot: true,
                elo: bot.elo,
                dryRolls: 0,
              });
              takenColors.add(color);
            }
          }
        }

        // In 2v2 Team Up, order seats clockwise [red, green, yellow, blue] so turns alternate Team Gold -> Team Blue
        const orderedSeats = latestRoom.teamMode
          ? [...seats].sort((a, b) => palette.indexOf(a.color) - palette.indexOf(b.color))
          : seats;
        const boundedSeats = orderedSeats.slice(0, latestRoom.maxPlayers);
        const activeColors = boundedSeats.map((s) => s.color);
        const initialTokens = createInitialTokens(
          latestRoom.noMercy?.enabled ? 'classic' : latestRoom.mode,
          activeColors
        );
        const initialNoMercyState = latestRoom.noMercy?.enabled
          ? createInitialNoMercyState(
              sanitizeNoMercyConfigForFirestore(latestRoom.noMercy),
              boundedSeats,
              initialTokens,
              nowMs
            )
          : undefined;
        const sanitizedNoMercyState = initialNoMercyState
          ? sanitizeNoMercyStateForFirestore(initialNoMercyState)
          : undefined;
        const startActionText = clampString(
          latestRoom.teamMode
            ? `2v2 TEAM UP! ${boundedSeats[0]?.name || 'Team Gold'} rolls first.`
            : latestRoom.noMercy?.enabled
              ? `NO MERCY! ${boundedSeats[0]?.name || 'Host'} rolls first.`
              : `Match started! ${boundedSeats[0]?.name || 'Host'} rolls first.`,
          100
        );

        const updatePayload: Record<string, unknown> = {
          status: 'playing',
          openPublic: false,
          seats: boundedSeats,
          tokens: initialTokens,
          turnIndex: 0,
          diceValue: 0,
          turnPhase: 'roll',
          ...(sanitizedNoMercyState ? { noMercyState: sanitizedNoMercyState } : {}),
          lastActionText: startActionText,
          updatedAt: serverTimestamp(),
        };

        lastDiag = {
          action: 'startMultiplayerRoom',
          existingStatus: latestRoom.status,
          isNoMercy: Boolean(latestRoom.noMercy?.enabled),
          noMercyVariant: latestRoom.noMercy?.variant || null,
          enabledPowersCount: Array.isArray(latestRoom.noMercy?.enabledPowers)
            ? latestRoom.noMercy.enabledPowers.length
            : 0,
          updateKeys: Object.keys(updatePayload),
          nmStateKeys: sanitizedNoMercyState ? Object.keys(sanitizedNoMercyState) : [],
          mysteryCount: Array.isArray(sanitizedNoMercyState?.mysteryTiles)
            ? (sanitizedNoMercyState.mysteryTiles as unknown[]).length
            : 0,
          seatCount: boundedSeats.length,
          maxPlayers: latestRoom.maxPlayers,
          visibility: latestRoom.visibility,
        };

        tx.update(ref, updatePayload);

        const startedRoom: RoomDoc = {
          ...latestRoom,
          status: 'playing',
          openPublic: false,
          seats: boundedSeats,
          tokens: initialTokens,
          turnIndex: 0,
          diceValue: 0,
          turnPhase: 'roll',
          ...(initialNoMercyState ? { noMercyState: initialNoMercyState } : {}),
          lastActionText: startActionText,
          updatedAtMs: nowMs,
        };
        return startedRoom;
      }),
      8500,
      'start_room'
    );
    reportNetworkSuccess(Date.now() - t0);
    return result;
  };

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const started = await attemptStart();
      if (started && started.status === 'playing') {
        expireOutgoingInvitesForRoom(started.hostUid, started.roomCode).catch(() => {});
      }
      return started;
    } catch (error) {
      lastErr = error;
      const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
      const isPermission = msg.includes('permission') || msg.includes('denied');
      if (!isPermission) {
        reportNetworkDegraded(16_000);
      }
      if (attempt === 0 && !isPermission) {
        await reconnectFirestore().catch(() => {});
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      // Before failing, check if the room actually started on the server despite timeout
      try {
        const fresh = await fetchFreshRoomDoc(room.id);
        if (fresh && fresh.status === 'playing') {
          return fresh;
        }
      } catch {
        // Proceed to error handler
      }
      handleFirestoreError(lastErr, OperationType.UPDATE, path, lastDiag);
    }
  }
  return null;
}

function sanitizeColorNumberMap(
  raw: Partial<Record<PlayerColor, number>> | undefined
): Record<PlayerColor, number> {
  return {
    red: Math.max(0, Math.floor(Number(raw?.red ?? 0) || 0)),
    green: Math.max(0, Math.floor(Number(raw?.green ?? 0) || 0)),
    yellow: Math.max(0, Math.floor(Number(raw?.yellow ?? 0) || 0)),
    blue: Math.max(0, Math.floor(Number(raw?.blue ?? 0) || 0)),
  };
}

function sanitizeColorBoolMap(
  raw: Partial<Record<PlayerColor, boolean>> | undefined
): Record<PlayerColor, boolean> {
  return {
    red: Boolean(raw?.red),
    green: Boolean(raw?.green),
    yellow: Boolean(raw?.yellow),
    blue: Boolean(raw?.blue),
  };
}

function sanitizeNoMercyStateForFirestore(state: NoMercyRoomState): Record<string, unknown> {
  const validVariant =
    state.variant === 'classic_chaos' ||
    state.variant === 'custom_draft' ||
    state.variant === 'battle_royale' ||
    state.variant === 'chase_leader'
      ? state.variant
      : 'classic_chaos';
  const leaderColor: PlayerColor | '' =
    state.leaderColor === 'red' ||
    state.leaderColor === 'green' ||
    state.leaderColor === 'yellow' ||
    state.leaderColor === 'blue'
      ? state.leaderColor
      : '';
  const sanitizeHeldList = (raw: NoMercyPowerId[] | undefined): NoMercyPowerId[] =>
    Array.isArray(raw)
      ? raw
          .filter(
            (id): id is NoMercyPowerId =>
              typeof id === 'string' && ALL_NO_MERCY_POWER_IDS.includes(id as NoMercyPowerId)
          )
          .slice(0, 4)
      : [];

  const out: Record<string, unknown> = {
    variant: validVariant,
    turnDirection: state.turnDirection === -1 ? -1 : 1,
    mysteryTiles: (state.mysteryTiles || [])
      .slice(0, 10)
      .map((idx) => Math.max(0, Math.min(51, Math.floor(Number(idx) || 0)))),
    walls: (state.walls || [])
      .filter((w) => w && isValidPlayerColor(w.ownerColor))
      .slice(0, 8)
      .map((w) => ({
        id: clampString(String(w.id || ''), 48),
        trackIdx: Math.max(0, Math.min(51, Math.floor(Number(w.trackIdx) || 0))),
        ownerColor: w.ownerColor,
        turnsRemaining: Math.max(0, Math.min(20, Math.floor(Number(w.turnsRemaining) || 0))),
      })),
    heldPowers: {
      red: sanitizeHeldList(state.heldPowers?.red),
      green: sanitizeHeldList(state.heldPowers?.green),
      yellow: sanitizeHeldList(state.heldPowers?.yellow),
      blue: sanitizeHeldList(state.heldPowers?.blue),
    },
    shields: sanitizeColorNumberMap(state.shields),
    dodges: sanitizeColorNumberMap(state.dodges),
    frozenTurns: sanitizeColorNumberMap(state.frozenTurns),
    scores: sanitizeColorNumberMap(state.scores),
    lives: sanitizeColorNumberMap(state.lives),
    eliminated: sanitizeColorBoolMap(state.eliminated),
    nitroBonus: sanitizeColorNumberMap(state.nitroBonus),
    startedAtMs: Math.max(0, Math.min(9_999_999_999_999, Math.floor(Number(state.startedAtMs || 0)))),
    chaseDurationMs: Math.max(180_000, Math.min(300_000, Math.floor(Number(state.chaseDurationMs || 240_000)))),
    leaderPhaseActive: Boolean(state.leaderPhaseActive),
    leaderColor,
  };
  const cleanLuckySix = sanitizeColorBoolMap(state.luckySix);
  if (cleanLuckySix.red || cleanLuckySix.green || cleanLuckySix.yellow || cleanLuckySix.blue) {
    out.luckySix = cleanLuckySix;
  }
  const cleanLandmines = (state.landmines || [])
    .filter((m) => m && isValidPlayerColor(m.ownerColor))
    .slice(0, 6)
    .map((m) => ({
      id: clampString(String(m.id || ''), 48),
      trackIdx: Math.max(0, Math.min(51, Math.floor(Number(m.trackIdx) || 0))),
      ownerColor: m.ownerColor,
    }));
  if (cleanLandmines.length > 0) {
    out.landmines = cleanLandmines;
  }
  const cleanWormholes = (state.wormholes || [])
    .filter((w) => w && isValidPlayerColor(w.ownerColor))
    .slice(0, 4)
    .map((w) => ({
      id: clampString(String(w.id || ''), 48),
      entryIdx: Math.max(0, Math.min(51, Math.floor(Number(w.entryIdx) || 0))),
      exitIdx: Math.max(0, Math.min(51, Math.floor(Number(w.exitIdx) || 0))),
      ownerColor: w.ownerColor,
      turnsRemaining: Math.max(0, Math.min(20, Math.floor(Number(w.turnsRemaining) || 0))),
    }));
  if (cleanWormholes.length > 0) {
    out.wormholes = cleanWormholes;
  }
  const cleanTrailGuards = (state.trailGuards || [])
    .filter((t) => t && isValidPlayerColor(t.ownerColor))
    .slice(0, 6)
    .map((t) => ({
      id: clampString(String(t.id || ''), 48),
      ownerColor: t.ownerColor,
      tokenIdx: Math.max(0, Math.min(3, Math.floor(Number(t.tokenIdx) || 0))),
      rollsRemaining: Math.max(0, Math.min(4, Math.floor(Number(t.rollsRemaining) || 0))),
      trailTiles: (t.trailTiles || [])
        .slice(0, 8)
        .map((idx) => Math.max(0, Math.min(51, Math.floor(Number(idx) || 0)))),
    }));
  if (cleanTrailGuards.length > 0) {
    out.trailGuards = cleanTrailGuards;
  }
  if (state.lastFx && isValidPlayerColor(state.lastFx.actorColor)) {
    const rawFxId = Number(state.lastFx.id);
    const numericFxId = Number.isFinite(rawFxId) && rawFxId > 0 ? Math.floor(rawFxId) : Date.now();
    const cleanFx: Record<string, unknown> = {
      id: numericFxId,
      powerId: clampString(String(state.lastFx.powerId || 'mystery_pickup'), 32),
      actorColor: state.lastFx.actorColor,
      trackIndices: (state.lastFx.trackIndices || [])
        .slice(0, 8)
        .map((idx) => Math.max(0, Math.min(51, Math.floor(Number(idx) || 0)))),
    };
    if (isValidPlayerColor(state.lastFx.targetColor)) {
      cleanFx.targetColor = state.lastFx.targetColor;
    }
    if (typeof state.lastFx.targetTokenIdx === 'number' && Number.isFinite(state.lastFx.targetTokenIdx)) {
      cleanFx.targetTokenIdx = Math.max(0, Math.min(3, Math.floor(state.lastFx.targetTokenIdx)));
    }
    if (typeof state.lastFx.secondaryTokenIdx === 'number' && Number.isFinite(state.lastFx.secondaryTokenIdx)) {
      cleanFx.secondaryTokenIdx = Math.max(0, Math.min(3, Math.floor(state.lastFx.secondaryTokenIdx)));
    }
    if (state.lastFx.outcomeTag) {
      cleanFx.outcomeTag = clampString(String(state.lastFx.outcomeTag), 40);
    }
    out.lastFx = cleanFx;
  }
  return out;
}

export interface ExpectedTurnState {
  turnCount: number;
  turnIndex: number;
  turnPhase: 'roll' | 'move';
  diceValue?: number;
}

export async function updateMultiplayerTurn(
  roomId: string,
  payload: {
    seats?: RoomSeat[];
    tokens: TokenPositions;
    turnIndex: number;
    diceValue: number;
    turnPhase: 'roll' | 'move';
    consecutiveSixes: number;
    status: 'playing' | 'finished';
    winnerColor: string;
    winnerUid: string;
    lastActionText: string;
    turnCount: number;
    noMercyState?: NoMercyRoomState;
    expectedState?: ExpectedTurnState;
    silentPermissionFallback?: boolean;
  }
): Promise<boolean> {
  const path = `rooms/${roomId}`;
  const incomingTurnCount = Math.max(0, Math.min(10000, Math.floor(payload.turnCount || 0)));
  const clampedTurnIndex = Math.max(0, Math.min(3, Math.floor(payload.turnIndex || 0)));
  const clampedDiceValue = Math.max(0, Math.min(6, Math.floor(payload.diceValue || 0)));
  const expected = payload.expectedState;
  const baseUpdateBody: Record<string, unknown> = {
    tokens: payload.tokens,
    turnIndex: clampedTurnIndex,
    diceValue: clampedDiceValue,
    turnPhase: payload.turnPhase,
    consecutiveSixes: Math.max(0, Math.min(3, Math.floor(payload.consecutiveSixes || 0))),
    status: payload.status,
    winnerColor: clampString(payload.winnerColor, 16),
    winnerUid: clampString(payload.winnerUid, 128),
    lastActionText: clampString(payload.lastActionText, 100),
    turnCount: incomingTurnCount,
    updatedAt: serverTimestamp(),
  };
  if (payload.noMercyState) {
    baseUpdateBody.noMercyState = sanitizeNoMercyStateForFirestore(payload.noMercyState);
  }

  const ref = doc(db, 'rooms', roomId);
  const retryDelays = [0, 260, 620];
  let lastError: unknown = null;

  for (let attempt = 0; attempt < retryDelays.length; attempt++) {
    if (retryDelays[attempt] > 0) {
      const jitter = Math.floor(Math.random() * 120);
      await new Promise((r) => setTimeout(r, retryDelays[attempt] + jitter));
    }

    const t0 = Date.now();
    const timeoutMs = getNetworkQuality() === 'good' ? 9000 : 12_500;
    try {
      const committed = await withOpTimeout(
        runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return false;
          const current = snap.data() as Partial<RoomDoc>;
          // Hard invariant: NEVER resurrect a finished room or accept a stale turn from a rejoining/competing device!
          if (current.status !== 'playing') return false;
          const serverTurnCount = typeof current.turnCount === 'number' ? current.turnCount : 0;
          const serverTurnIndex = typeof current.turnIndex === 'number' ? current.turnIndex : 0;
          const serverTurnPhase = current.turnPhase === 'move' ? 'move' : 'roll';
          const serverDiceValue = typeof current.diceValue === 'number' ? current.diceValue : 0;

          if (incomingTurnCount < serverTurnCount) return false;

          if (expected) {
            if (
              serverTurnCount !== expected.turnCount ||
              serverTurnIndex !== expected.turnIndex ||
              serverTurnPhase !== expected.turnPhase ||
              (expected.diceValue !== undefined && serverDiceValue !== expected.diceValue)
            ) {
              // Another client or a newer phase already advanced this turn — reject stale write cleanly!
              return false;
            }
          } else if (
            incomingTurnCount === serverTurnCount &&
            serverTurnPhase === 'move' &&
            payload.turnPhase === 'move' &&
            serverDiceValue > 0
          ) {
            // Even without expectedState, never let a duplicate roll overwrite an already-rolled move phase!
            return false;
          }

          const updateBody: Record<string, unknown> = { ...baseUpdateBody };
          if (Array.isArray(payload.seats) && payload.seats.length > 0) {
            const serverSeats = Array.isArray(current.seats) ? current.seats : [];
            // Merge per-seat presence safely so an in-flight auto-play turn NEVER overwrites
            // a human player's newer manual "Take Control" reclaim back to autoPlay: true!
            updateBody.seats = payload.seats.map((incSeat) => {
              if (incSeat.isBot) return incSeat;
              const srvSeat = serverSeats.find(
                (s) => !s.isBot && s.uid === incSeat.uid && s.color === incSeat.color
              );
              if (!srvSeat) return incSeat;

              const merged: RoomSeat = { ...incSeat };
              if (typeof srvSeat.lastSeenMs === 'number' || typeof incSeat.lastSeenMs === 'number') {
                merged.lastSeenMs = Math.max(srvSeat.lastSeenMs || 0, incSeat.lastSeenMs || 0);
              }
              if (srvSeat.forfeited) {
                merged.forfeited = true;
                merged.autoPlay = true;
                merged.away = true;
                return merged;
              }
              const serverHasNewerManualControl =
                payload.status === 'playing' &&
                !incSeat.forfeited &&
                srvSeat.autoPlay === false &&
                srvSeat.away === false &&
                (srvSeat.lastSeenMs || 0) > (incSeat.lastSeenMs || 0);
              if (serverHasNewerManualControl && (incSeat.autoPlay || incSeat.away)) {
                merged.autoPlay = false;
                merged.away = false;
                merged.missedTurns = 0;
                merged.timedOutCurrentTurn = false;
              }
              return merged;
            });
          }

          tx.update(ref, updateBody);
          return true;
        }),
        timeoutMs,
        'update_turn'
      );
      reportNetworkSuccess(Date.now() - t0);
      return committed;
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
      const isPermission = msg.includes('permission') || msg.includes('denied');
      if (isPermission) {
        if (payload.silentPermissionFallback) {
          throw error;
        }
        handleFirestoreError(error, OperationType.UPDATE, path, {
          action: 'updateMultiplayerTurn',
          status: payload.status,
          turnCount: incomingTurnCount,
          hasNoMercyState: Boolean(baseUpdateBody.noMercyState),
          nmStateKeys:
            baseUpdateBody.noMercyState && typeof baseUpdateBody.noMercyState === 'object'
              ? Object.keys(baseUpdateBody.noMercyState as Record<string, unknown>)
              : [],
        });
      }

      reportNetworkDegraded(14_000);

      // Idempotent check on slow/minimal networks: the server may have committed the turn
      // even if the response ACK packet was dropped over cellular.
      if (msg.includes('network_timeout') || msg.includes('unavailable') || msg.includes('deadline')) {
        const latest = await fetchFreshRoomDoc(roomId).catch(() => null);
        if (latest) {
          const alreadyAdvanced =
            latest.status !== 'playing' ||
            latest.turnCount > incomingTurnCount ||
            (latest.turnCount === incomingTurnCount &&
              latest.turnIndex === clampedTurnIndex &&
              latest.turnPhase === payload.turnPhase &&
              latest.diceValue === clampedDiceValue);
          if (alreadyAdvanced) {
            return true;
          }
        }
      }

      if (attempt < retryDelays.length - 1) {
        await reconnectFirestore().catch(() => {});
      }
    }
  }

  handleFirestoreError(lastError, OperationType.UPDATE, path, {
    action: 'updateMultiplayerTurn',
    status: payload.status,
    turnCount: incomingTurnCount,
  });
}

export async function updateRoomSeatPresence(
  roomId: string,
  targetUid: string,
  updates: {
    autoPlay?: boolean;
    away?: boolean;
    lastSeenMs?: number;
    missedTurns?: number;
    timedOutCurrentTurn?: boolean;
  },
  actionText?: string
): Promise<boolean> {
  if (!roomId || !targetUid) return false;
  const ref = doc(db, 'rooms', roomId);
  const retryDelays = [0, 160, 320, 560];

  for (let attempt = 0; attempt < retryDelays.length; attempt++) {
    if (retryDelays[attempt] > 0) {
      const jitter = Math.floor(Math.random() * 90);
      await new Promise((r) => setTimeout(r, retryDelays[attempt] + jitter));
    }
    const t0 = Date.now();
    try {
      const status = await withOpTimeout<'updated' | 'already_matched' | 'inactive'>(
        runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return 'inactive';
          const data = snap.data() as Omit<RoomDoc, 'id'>;
          if (data.status !== 'playing' || !Array.isArray(data.seats)) return 'inactive';

          let foundSeat = false;
          let changed = false;
          const stampNow = Math.max(Date.now(), updates.lastSeenMs || 0);
          const nextSeats: RoomSeat[] = data.seats.map((seat) => {
            if (seat.uid !== targetUid || seat.isBot || seat.forfeited) return seat;
            foundSeat = true;
            const nextLastSeen =
              updates.lastSeenMs !== undefined
                ? Math.max(seat.lastSeenMs || 0, stampNow)
                : seat.lastSeenMs;
            const nextSeat: RoomSeat = {
              ...seat,
              ...(updates.autoPlay !== undefined ? { autoPlay: updates.autoPlay } : {}),
              ...(updates.away !== undefined ? { away: updates.away } : {}),
              ...(nextLastSeen !== undefined ? { lastSeenMs: nextLastSeen } : {}),
              ...(updates.missedTurns !== undefined ? { missedTurns: updates.missedTurns } : {}),
              ...(updates.timedOutCurrentTurn !== undefined
                ? { timedOutCurrentTurn: updates.timedOutCurrentTurn }
                : {}),
            };
            if (
              nextSeat.autoPlay !== seat.autoPlay ||
              nextSeat.away !== seat.away ||
              nextSeat.lastSeenMs !== seat.lastSeenMs ||
              nextSeat.missedTurns !== seat.missedTurns ||
              nextSeat.timedOutCurrentTurn !== seat.timedOutCurrentTurn
            ) {
              changed = true;
            }
            return nextSeat;
          });

          if (!foundSeat) return 'inactive';
          if (!changed) return 'already_matched';

          const updateBody: Record<string, unknown> = {
            seats: nextSeats,
            updatedAt: serverTimestamp(),
          };
          if (actionText) {
            updateBody.lastActionText = clampString(actionText, 100);
          }
          tx.update(ref, updateBody);
          return 'updated';
        }),
        getNetworkQuality() === 'good' ? 6500 : 10_500,
        'seat_presence'
      );
      reportNetworkSuccess(Date.now() - t0);
      return status === 'updated' || status === 'already_matched';
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      const isPermission = msg.includes('permission') || msg.includes('denied');
      if (isPermission) return false;
      if (attempt >= 1) {
        reportNetworkDegraded(14_000);
      }
      if (attempt === retryDelays.length - 2) {
        await reconnectFirestore().catch(() => {});
      }
    }
  }
  return false;
}

export const ACTIVE_PLAYING_ROOM_TTL_MS = 2 * 60 * 60 * 1000;
export const PUBLIC_SELF_WAITING_ROOM_TTL_MS = 5 * 60 * 1000;
export const PRIVATE_WAITING_ROOM_TTL_MS = 15 * 60 * 1000;

function normalizeRoomDocSnapshot(id: string, data: Record<string, unknown>, nowMs: number): RoomDoc {
  const updatedAtMs =
    data.updatedAt instanceof Timestamp
      ? data.updatedAt.toMillis()
      : data.createdAt instanceof Timestamp
        ? data.createdAt.toMillis()
        : typeof data.updatedAtMs === 'number'
          ? data.updatedAtMs
          : nowMs;
  const rawRoom = {
    ...(data as Omit<RoomDoc, 'id'>),
    id,
    updatedAtMs,
  };
  // Normalize any legacy string lastFx.id back to a number so optimistic local FX and
  // Firestore snapshots always share the exact same primitive ID type.
  if (rawRoom.noMercyState?.lastFx && typeof rawRoom.noMercyState.lastFx.id !== 'number') {
    const parsedFxId = Number(rawRoom.noMercyState.lastFx.id);
    if (Number.isFinite(parsedFxId) && parsedFxId > 0) {
      rawRoom.noMercyState = {
        ...rawRoom.noMercyState,
        lastFx: {
          ...rawRoom.noMercyState.lastFx,
          id: Math.floor(parsedFxId),
        },
      };
    }
  }
  return rawRoom;
}

export function isRoomActiveForUser(room: RoomDoc, uid: string, nowMs: number = Date.now()): boolean {
  if (!room || room.status === 'finished') return false;
  const mySeat = room.seats?.find((s) => !s.isBot && s.uid === uid);
  if (!mySeat || mySeat.forfeited) return false;
  const age = Math.max(0, nowMs - (room.updatedAtMs || nowMs));
  if (room.status === 'playing') {
    return age <= ACTIVE_PLAYING_ROOM_TTL_MS;
  }
  if (room.status === 'waiting') {
    return room.visibility === 'public'
      ? age <= PUBLIC_SELF_WAITING_ROOM_TTL_MS
      : age <= PRIVATE_WAITING_ROOM_TTL_MS;
  }
  return false;
}

export function isRoomBlockingNewMatch(
  room: RoomDoc,
  uid: string,
  nowMs: number = Date.now()
): boolean {
  if (!isRoomActiveForUser(room, uid, nowMs)) return false;
  if (room.status === 'waiting') {
    // Only block for a waiting table if other real players are waiting with you;
    // an empty solo waiting table never started and is cleaned up automatically.
    const humanCount = Array.isArray(room.playerUids) ? room.playerUids.length : 0;
    return humanCount > 1;
  }
  if (room.status === 'playing') {
    const eliminated = room.noMercy?.enabled ? room.noMercyState?.eliminated : undefined;
    if (shouldMatchBeCompleted(room.seats || [], room.tokens, eliminated)) {
      return false;
    }
    const mySeat = room.seats?.find((s) => !s.isBot && s.uid === uid);
    return Boolean(
      mySeat &&
        !mySeat.forfeited &&
        !isSeatFinished(mySeat, room.tokens) &&
        !eliminated?.[mySeat.color]
    );
  }
  return false;
}

export function subscribeUserActiveRooms(
  uid: string,
  onData: (rooms: RoomDoc[]) => void
): Unsubscribe {
  // Generous limit avoids alphabetical cutoff once a player completes 15+ historical matches
  // (paired with direct per-room doc subscriptions for pinned active rooms so scaling is unbounded).
  const q = query(collection(db, 'rooms'), where('playerUids', 'array-contains', uid), limit(300));
  let disposed = false;
  let currentUnsub: Unsubscribe | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryAttempt = 0;

  const attach = () => {
    if (disposed) return;
    currentUnsub?.();
    currentUnsub = onSnapshot(
      q,
      (snap) => {
        if (disposed) return;
        retryAttempt = 0;
        if (!snap.metadata.fromCache) {
          reportNetworkSuccess();
        }
        const now = Date.now();
        const active = snap.docs
          .map((d) => normalizeRoomDocSnapshot(d.id, d.data() as Record<string, unknown>, now))
          .filter((room) => isRoomActiveForUser(room, uid, now))
          .sort((a, b) => {
            if (a.status !== b.status) return a.status === 'playing' ? -1 : 1;
            return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
          });
        onData(active);
      },
      (error) => {
        if (disposed) return;
        console.warn('Active rooms subscription warning:', error?.message || error);
        reportNetworkDegraded(15_000);
        const delayMs = Math.min(8000, 1400 * Math.pow(1.8, retryAttempt));
        retryAttempt = Math.min(retryAttempt + 1, 5);
        reconnectFirestore().catch(() => {});
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(attach, delayMs);
      }
    );
  };

  attach();

  return () => {
    disposed = true;
    if (retryTimer) clearTimeout(retryTimer);
    currentUnsub?.();
  };
}

export async function fetchAllBlockingActiveRooms(
  uid: string,
  pinnedRoomIds: string[] = []
): Promise<RoomDoc[]> {
  if (!uid) return [];
  const now = Date.now();
  const byId = new Map<string, RoomDoc>();

  const consider = (room: RoomDoc) => {
    if (!isRoomBlockingNewMatch(room, uid, now)) return;
    const prev = byId.get(room.id);
    if (!prev || (room.updatedAtMs || 0) >= (prev.updatedAtMs || 0)) {
      byId.set(room.id, room);
    }
  };

  // 1. Direct O(1) lookup for every pinned room ID (100% immune to historical room count or query limits)
  const uniquePinned = Array.from(new Set(pinnedRoomIds.filter(Boolean))).slice(0, 8);
  if (uniquePinned.length > 0) {
    const snaps = await Promise.allSettled(
      uniquePinned.map((roomId) => getDoc(doc(db, 'rooms', roomId)))
    );
    for (const res of snaps) {
      if (res.status === 'fulfilled' && res.value.exists()) {
        consider(
          normalizeRoomDocSnapshot(res.value.id, res.value.data() as Record<string, unknown>, now)
        );
      }
    }
  }

  // 2. Always also scan server rooms for this user so ALL active matches (even legacy or multi-device) are caught
  try {
    const snap = await getDocs(
      query(collection(db, 'rooms'), where('playerUids', 'array-contains', uid), limit(300))
    );
    for (const d of snap.docs) {
      consider(normalizeRoomDocSnapshot(d.id, d.data() as Record<string, unknown>, now));
    }
  } catch {
    // Offline or transient failure: rely on pinned checks
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.status !== b.status) return a.status === 'playing' ? -1 : 1;
    return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
  });
}

export async function fetchBlockingActiveRoom(
  uid: string,
  pinnedRoomIds: string[] = []
): Promise<RoomDoc | null> {
  const all = await fetchAllBlockingActiveRooms(uid, pinnedRoomIds);
  return all[0] || null;
}

export async function forfeitAllOtherActiveRoomsForUser(
  uid: string,
  playerName: string,
  excludeRoomId?: string | null,
  pinnedRoomIds: string[] = []
): Promise<string[]> {
  if (!uid) return [];
  try {
    const now = Date.now();
    const byId = new Map<string, RoomDoc>();
    const blocking = await fetchAllBlockingActiveRooms(uid, pinnedRoomIds);
    for (const r of blocking) {
      byId.set(r.id, r);
    }
    // Also clean up any lingering solo waiting tables (public or private) owned by this user
    try {
      const snap = await getDocs(
        query(collection(db, 'rooms'), where('playerUids', 'array-contains', uid), limit(60))
      );
      for (const d of snap.docs) {
        const room = normalizeRoomDocSnapshot(d.id, d.data() as Record<string, unknown>, now);
        if (room.status === 'waiting' && isRoomActiveForUser(room, uid, now)) {
          byId.set(room.id, room);
        }
      }
    } catch {
      // Best-effort solo waiting cleanup
    }
    const toForfeit = Array.from(byId.values()).filter(
      (r) => !excludeRoomId || r.id !== excludeRoomId
    );
    if (toForfeit.length === 0) return [];
    await Promise.allSettled(
      toForfeit.map((r) => forfeitActiveRoomDoc(r, uid, playerName || 'Player'))
    );
    return toForfeit.map((r) => r.id);
  } catch {
    return [];
  }
}

export async function leaveWaitingRoom(room: RoomDoc, uid: string, playerName: string) {
  const path = `rooms/${room.id}`;
  const ref = doc(db, 'rooms', room.id);
  try {
    let latestRoom = room;
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const fresh = snap.data() as Omit<RoomDoc, 'id'>;
      if (fresh.status !== 'waiting') return;
      latestRoom = { ...fresh, id: snap.id };
    } catch {
      // Proceed with passed snapshot if read fails transiently
    }

    if (latestRoom.hostUid === uid && latestRoom.status === 'waiting') {
      await deleteDoc(ref);
      expireOutgoingInvitesForRoom(uid, latestRoom.roomCode).catch(() => {});
    } else if (latestRoom.status === 'waiting' && latestRoom.playerUids.includes(uid)) {
      const nextUids = latestRoom.playerUids.filter((id) => id !== uid);
      const nextSeats = latestRoom.seats.filter((s) => s.uid !== uid);
      if (nextUids.length === 0) return;
      await updateDoc(ref, {
        playerUids: nextUids,
        seats: nextSeats,
        lastActionText: clampString(`${playerName} left the table.`, 110),
        updatedAt: serverTimestamp(),
      });
      expireOutgoingInvitesForRoom(uid, latestRoom.roomCode).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function forfeitActiveRoomDoc(
  room: RoomDoc,
  uid: string,
  playerName: string
): Promise<void> {
  if (!room?.id || !uid) return;
  const ref = doc(db, 'rooms', room.id);

  let latestRoom = room;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    latestRoom = { ...(snap.data() as Omit<RoomDoc, 'id'>), id: snap.id };
  } catch {
    // Fall back to passed snapshot
  }

  if (latestRoom.status === 'finished') return;

  if (latestRoom.status === 'waiting') {
    await leaveWaitingRoom(latestRoom, uid, playerName);
    return;
  }

  if (latestRoom.status !== 'playing') return;

  const updatedSeats: RoomSeat[] = latestRoom.seats.map((seat) => {
    if (!seat.isBot && seat.uid === uid) {
      return {
        ...seat,
        forfeited: true,
        autoPlay: true,
        away: true,
        completedWithAutoPlay: true,
      };
    }
    return seat;
  });

  const eliminated = latestRoom.noMercy?.enabled ? latestRoom.noMercyState?.eliminated : undefined;
  const scores = latestRoom.noMercy?.enabled ? latestRoom.noMercyState?.scores : undefined;

  const isSoleHuman =
    Array.isArray(latestRoom.playerUids) &&
    latestRoom.playerUids.length <= 1 &&
    latestRoom.playerUids.includes(uid);

  if (shouldMatchBeCompleted(updatedSeats, latestRoom.tokens, eliminated)) {
    const finalized = finalizeMatchStandings({
      seats: updatedSeats,
      tokens: latestRoom.tokens,
      eliminatedColors: eliminated,
      scores,
      existingWinnerColor: latestRoom.winnerColor || '',
      existingWinnerUid: latestRoom.winnerUid || '',
    });
    const finalSeats = finalized.finalSeats;
    const safeTurnIndex = Math.min(Math.max(0, latestRoom.turnIndex || 0), Math.max(0, finalSeats.length - 1));
    const safeTurnCount = Math.min(10000, Math.max(0, (latestRoom.turnCount || 0) + 1));
    try {
      const ended = await updateMultiplayerTurn(latestRoom.id, {
        seats: finalSeats,
        tokens: latestRoom.tokens,
        turnIndex: safeTurnIndex,
        diceValue: 0,
        turnPhase: 'roll',
        consecutiveSixes: 0,
        status: 'finished',
        winnerColor: finalized.winnerColor,
        winnerUid: finalized.winnerUid,
        lastActionText: clampString(`${playerName} exited — match ended.`, 100),
        turnCount: safeTurnCount,
        silentPermissionFallback: true,
      });
      if (ended) return;
    } catch {
      // Fall through to seat-forfeit or solo-room cleanup fallback below
    }
  }

  // Other real players are still playing (or finish write failed) — mark this seat forfeited/Auto-Play
  const path = `rooms/${latestRoom.id}`;
  try {
    await updateDoc(ref, {
      seats: updatedSeats,
      lastActionText: clampString(`${playerName} exited the match — Auto-Play taking over.`, 100),
      updatedAt: serverTimestamp(),
    });
    return;
  } catch (error) {
    // Final self-healing fallback for stuck/legacy solo+bot rooms where the user is the sole human
    if (isSoleHuman) {
      try {
        await deleteDoc(ref);
        return;
      } catch {
        // Report original update error below
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path, {
      action: 'forfeitActiveRoomDoc',
      status: latestRoom.status,
      isSoleHuman,
    });
  }
}

export function subscribeRoom(
  roomId: string,
  onData: (room: RoomDoc | null) => void
): Unsubscribe {
  const path = `rooms/${roomId}`;
  const ref = doc(db, 'rooms', roomId);
  let disposed = false;
  let currentUnsub: Unsubscribe | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryAttempt = 0;

  const attach = () => {
    if (disposed) return;
    currentUnsub?.();
    currentUnsub = onSnapshot(
      ref,
      (snap) => {
        if (disposed) return;
        retryAttempt = 0;
        if (!snap.metadata.fromCache) {
          reportNetworkSuccess();
        }
        if (!snap.exists()) {
          onData(null);
          return;
        }
        const data = snap.data();
        onData({
          ...(data as Omit<RoomDoc, 'id'>),
          id: snap.id,
          updatedAtMs: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now(),
        });
      },
      (error) => {
        if (disposed) return;
        console.warn(`Room subscription warning (${path}):`, error?.message || error);
        reportNetworkDegraded(16_000);
        const delayMs = Math.min(8000, 1200 * Math.pow(1.8, retryAttempt));
        retryAttempt = Math.min(retryAttempt + 1, 5);
        reconnectFirestore().catch(() => {});
        // Pull fresh server snapshot immediately while re-establishing live stream
        fetchFreshRoomDoc(roomId)
          .then((fresh) => {
            if (!disposed && fresh) onData(fresh);
          })
          .catch(() => {});
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(attach, delayMs);
      }
    );
  };

  attach();

  return () => {
    disposed = true;
    if (retryTimer) clearTimeout(retryTimer);
    currentUnsub?.();
  };
}

export async function verifyRoomExistsOnServer(roomId: string): Promise<boolean> {
  if (!roomId) return false;
  const t0 = Date.now();
  try {
    const snap = await withOpTimeout(getDocFromServer(doc(db, 'rooms', roomId)), 5500, 'verify_room');
    reportNetworkSuccess(Date.now() - t0);
    return snap.exists();
  } catch {
    reportNetworkDegraded(12_000);
    try {
      const cacheSnap = await withOpTimeout(getDoc(doc(db, 'rooms', roomId)), 3000, 'verify_room_cache');
      return cacheSnap.exists();
    } catch {
      // On transient offline/unavailable errors, assume the room still exists so active rooms aren't dropped
      return true;
    }
  }
}

// ============================================================================
// REAL-TIME TABLE CHAT
// ============================================================================

export function subscribeRoomMessages(
  room: RoomDoc,
  currentUid: string,
  onMessages: (messages: ChatMessageDoc[]) => void
): Unsubscribe {
  const path = `rooms/${room.id}/messages`;
  const colRef = collection(db, 'rooms', room.id, 'messages');
  // Single-field where queries guarantee zero missing-index errors while enforcing rules.
  // Keep chat window compact (25 msgs) to minimize bandwidth on slow mobile networks.
  const q =
    room.visibility === 'public'
      ? query(colRef, where('visibility', '==', 'public'), limit(25))
      : query(colRef, where('participantUids', 'array-contains', currentUid), limit(25));

  return onSnapshot(
    q,
    (snap) => {
      const msgs: ChatMessageDoc[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          roomId: data.roomId,
          senderUid: data.senderUid,
          senderName: data.senderName,
          senderColor: data.senderColor,
          text: data.text,
          kind: data.kind,
          visibility: data.visibility,
          participantUids: data.participantUids || [],
          createdAtMs: data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now(),
        };
      });
      msgs.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onMessages(msgs);
    },
    (error) => {
      console.warn(`Chat subscription warning (${path}):`, error?.message || error);
    }
  );
}

export async function sendRoomMessage(
  room: RoomDoc,
  sender: { uid: string; name: string; color: PlayerColor },
  text: string,
  kind: 'chat' | 'emote'
) {
  const cleanText = clampString(text, 160);
  if (!cleanText) return;
  const messageId = generateDocId('msg');
  const path = `rooms/${room.id}/messages/${messageId}`;
  try {
    await setDoc(doc(db, 'rooms', room.id, 'messages', messageId), {
      roomId: room.id,
      senderUid: sender.uid,
      senderName: clampString(sender.name, 32) || 'Player',
      senderColor: sender.color,
      text: cleanText,
      kind,
      visibility: room.visibility,
      participantUids: room.playerUids.slice(0, 4),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ============================================================================
// LEADERBOARD & COMPETITIVE TOURNAMENTS
// ============================================================================

export async function fetchPublicLeaderboard(): Promise<PlayerProfile[]> {
  const path = 'profiles';
  try {
    const q = query(collection(db, 'profiles'), where('isPublic', '==', true), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => normalizeProfileDoc(d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicTournaments(): Promise<TournamentDoc[]> {
  const path = 'tournaments';
  try {
    const q = query(collection(db, 'tournaments'), where('isPublic', '==', true), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<TournamentDoc, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTournament(
  profile: PlayerProfile,
  title: string,
  tier: LeagueTier,
  maxEntrants: 4 | 8
): Promise<TournamentDoc> {
  const tournamentId = generateDocId('trn');
  const path = `tournaments/${tournamentId}`;
  const meta = LEAGUE_META[tier];
  const cleanTitle = clampString(title, 64);
  const entrant = {
    uid: profile.uid,
    name: clampString(profile.displayName, 32),
    avatarId: profile.avatarId,
    elo: profile.elo,
    seed: 1,
  };

  const payload: Omit<TournamentDoc, 'id'> = {
    title: cleanTitle.length >= 3 ? cleanTitle : `${meta.name} Cup`,
    tier,
    entryFee: meta.entryFee,
    prizePool: meta.prizePool,
    maxEntrants,
    status: 'open',
    creatorUid: profile.uid,
    entrantUids: [profile.uid],
    entrants: [entrant],
    winnerUid: '',
    winnerName: '',
    isPublic: true,
  };

  try {
    await setDoc(doc(db, 'tournaments', tournamentId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ...payload, id: tournamentId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinTournamentDoc(
  tournament: TournamentDoc,
  profile: PlayerProfile
): Promise<TournamentDoc> {
  const path = `tournaments/${tournament.id}`;
  if (tournament.entrantUids.includes(profile.uid)) return tournament;
  if (tournament.entrantUids.length >= tournament.maxEntrants) {
    throw new Error('This tournament bracket is already full.');
  }

  const nextUids = [...tournament.entrantUids, profile.uid];
  const nextEntrants = [
    ...tournament.entrants,
    {
      uid: profile.uid,
      name: clampString(profile.displayName, 32),
      avatarId: profile.avatarId,
      elo: profile.elo,
      seed: nextUids.length,
    },
  ];
  const nextStatus = nextUids.length >= tournament.maxEntrants ? 'active' : 'open';

  try {
    await updateDoc(doc(db, 'tournaments', tournament.id), {
      entrantUids: nextUids,
      entrants: nextEntrants,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    return { ...tournament, entrantUids: nextUids, entrants: nextEntrants, status: nextStatus };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeTournamentDoc(
  tournamentId: string,
  winner: { uid: string; name: string }
) {
  const path = `tournaments/${tournamentId}`;
  try {
    await updateDoc(doc(db, 'tournaments', tournamentId), {
      status: 'completed',
      winnerUid: winner.uid,
      winnerName: clampString(winner.name, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// REAL-TIME FRIENDS & ROOM INVITATIONS
// ============================================================================

export function makeFriendshipId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export function subscribeFriendships(
  uid: string,
  onData: (items: import('../types').FriendshipDoc[]) => void
): Unsubscribe {
  const path = 'friendships';
  const q = query(collection(db, 'friendships'), where('pairUids', 'array-contains', uid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          pairUids: data.pairUids || [],
          requesterUid: data.requesterUid,
          recipientUid: data.recipientUid,
          requesterName: data.requesterName,
          requesterAvatarId: data.requesterAvatarId,
          recipientName: data.recipientName,
          recipientAvatarId: data.recipientAvatarId,
          status: data.status,
          updatedAtMs: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now(),
        } as import('../types').FriendshipDoc;
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      console.warn(`Friendships subscription warning (${path}):`, error?.message || error);
    }
  );
}

export type FriendTarget = Pick<PlayerProfile, 'uid' | 'displayName' | 'avatarId'>;

export async function sendFriendRequestDoc(
  me: PlayerProfile,
  target: FriendTarget
): Promise<'sent' | 'accepted'> {
  if (me.uid === target.uid) {
    throw new Error('You cannot add yourself as a friend.');
  }
  const friendshipId = makeFriendshipId(me.uid, target.uid);
  const path = `friendships/${friendshipId}`;
  const ref = doc(db, 'friendships', friendshipId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData.status === 'accepted') {
        throw new Error(`${target.displayName} is already in your squad.`);
      }
      if (existingData.recipientUid === me.uid) {
        await updateDoc(ref, {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
        return 'accepted';
      }
      throw new Error(`Friend request already sent to ${target.displayName}.`);
    }

    await setDoc(ref, {
      pairUids: [me.uid, target.uid].sort(),
      requesterUid: me.uid,
      recipientUid: target.uid,
      requesterName: clampString(me.displayName, 32) || 'Player',
      requesterAvatarId: clampString(me.avatarId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || 'maharaja',
      recipientName: clampString(target.displayName, 32) || 'Player',
      recipientAvatarId: clampString(target.avatarId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || 'maharaja',
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return 'sent';
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already') || error.message.includes('yourself'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptFriendRequestDoc(friendshipId: string): Promise<void> {
  const path = `friendships/${friendshipId}`;
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeFriendshipDoc(friendshipId: string): Promise<void> {
  const path = `friendships/${friendshipId}`;
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const ROOM_INVITE_TTL_MS = 2 * 60 * 1000;

export function getInviteRemainingMs(invite: RoomInviteDoc, nowMs: number = Date.now()): number {
  return Math.max(0, invite.createdAtMs + ROOM_INVITE_TTL_MS - nowMs);
}

export function formatInviteCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export async function deleteRoomInviteDoc(inviteId: string): Promise<void> {
  if (!inviteId) return;
  try {
    await deleteDoc(doc(db, 'roomInvites', inviteId));
  } catch {
    // Benign if already removed or expired
  }
}

export async function expireOutgoingInvitesForRoom(
  fromUid: string,
  roomCode: string
): Promise<void> {
  if (!fromUid || !roomCode) return;
  try {
    const q = query(collection(db, 'roomInvites'), where('fromUid', '==', fromUid), limit(30));
    const snap = await getDocs(q);
    const matching = snap.docs.filter((d) => {
      const data = d.data();
      return data.roomCode === roomCode && data.status === 'pending';
    });
    if (matching.length > 0) {
      await Promise.allSettled(matching.map((d) => deleteDoc(doc(db, 'roomInvites', d.id))));
    }
  } catch {
    // Best-effort cleanup of outgoing invites
  }
}

export function subscribeIncomingRoomInvites(
  uid: string,
  onData: (invites: RoomInviteDoc[]) => void
): Unsubscribe {
  const path = 'roomInvites';
  const q = query(collection(db, 'roomInvites'), where('toUid', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const allMapped: RoomInviteDoc[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          roomId: data.roomId,
          roomCode: data.roomCode,
          fromUid: data.fromUid,
          fromName: data.fromName,
          fromAvatarId: data.fromAvatarId,
          toUid: data.toUid,
          mode: data.mode,
          maxPlayers: data.maxPlayers,
          seatsCount: data.seatsCount,
          status: data.status,
          createdAtMs: data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : now,
          ...(data.noMercy ? { noMercy: data.noMercy as NoMercyConfig } : {}),
        };
      });

      const active: RoomInviteDoc[] = [];
      for (const inv of allMapped) {
        if (inv.status !== 'pending') continue;
        if (now - inv.createdAtMs < ROOM_INVITE_TTL_MS) {
          active.push(inv);
        } else {
          // Silently clean up expired invites so offline/stale invites never accumulate
          deleteRoomInviteDoc(inv.id).catch(() => {});
        }
      }

      active.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(active);
    },
    (error) => {
      console.warn(`Room invites subscription warning (${path}):`, error?.message || error);
    }
  );
}

export async function sendRoomInviteDoc(
  room: RoomDoc,
  fromProfile: PlayerProfile,
  toUid: string
): Promise<string> {
  // Replace any older pending invite from this host to this friend for the same room
  try {
    const q = query(collection(db, 'roomInvites'), where('fromUid', '==', fromProfile.uid), limit(30));
    const snap = await getDocs(q);
    const stale = snap.docs.filter((d) => {
      const data = d.data();
      const createdAtMs = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : 0;
      const isExpired = createdAtMs > 0 && Date.now() - createdAtMs >= ROOM_INVITE_TTL_MS;
      return (
        data.status === 'pending' &&
        (isExpired || (data.toUid === toUid && data.roomCode === room.roomCode))
      );
    });
    if (stale.length > 0) {
      await Promise.allSettled(stale.map((d) => deleteDoc(doc(db, 'roomInvites', d.id))));
    }
  } catch {
    // Non-blocking pre-cleanup
  }

  const inviteId = generateDocId('inv');
  const path = `roomInvites/${inviteId}`;
  try {
    await setDoc(doc(db, 'roomInvites', inviteId), {
      roomId: room.roomCode,
      roomCode: room.roomCode,
      fromUid: fromProfile.uid,
      fromName: clampString(fromProfile.displayName, 32) || 'Player',
      fromAvatarId: clampString(fromProfile.avatarId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || 'maharaja',
      toUid,
      mode: room.mode,
      maxPlayers: room.maxPlayers,
      seatsCount: Math.max(1, Math.min(4, room.seats.length)),
      status: 'pending',
      ...(room.teamMode ? { teamMode: true } : {}),
      ...(room.noMercy?.enabled
        ? { noMercy: sanitizeNoMercyConfigForFirestore(room.noMercy) }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondToRoomInviteDoc(
  inviteId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const path = `roomInvites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'roomInvites', inviteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function savePushSubscriptionDoc(
  uid: string,
  payload: {
    token: string;
    platform: 'android' | 'ios' | 'web';
    enabled: boolean;
    roomInvites: boolean;
    friendRequests: boolean;
    dailyRewards: boolean;
  }
): Promise<void> {
  const path = `pushSubscriptions/${uid}`;
  try {
    await setDoc(doc(db, 'pushSubscriptions', uid), {
      uid,
      token: clampString(payload.token, 512),
      platform: payload.platform,
      enabled: Boolean(payload.enabled),
      roomInvites: Boolean(payload.roomInvites),
      friendRequests: Boolean(payload.friendRequests),
      dailyRewards: Boolean(payload.dailyRewards),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserAccountDocs(uid: string): Promise<void> {
  if (!uid) return;

  // Clean up any waiting rooms hosted by this user first
  await cleanupOwnStaleWaitingRooms(uid);

  // Best-effort removal of user's friendships and room invites
  try {
    const friendsSnap = await getDocs(
      query(collection(db, 'friendships'), where('pairUids', 'array-contains', uid), limit(60))
    );
    if (friendsSnap.docs.length > 0) {
      await Promise.allSettled(friendsSnap.docs.map((d) => deleteDoc(doc(db, 'friendships', d.id))));
    }
  } catch {
    // Best-effort cleanup
  }

  try {
    const sentInvites = await getDocs(
      query(collection(db, 'roomInvites'), where('fromUid', '==', uid), limit(40))
    );
    const recvInvites = await getDocs(
      query(collection(db, 'roomInvites'), where('toUid', '==', uid), limit(40))
    );
    const allInvites = [...sentInvites.docs, ...recvInvites.docs];
    if (allInvites.length > 0) {
      await Promise.allSettled(allInvites.map((d) => deleteDoc(doc(db, 'roomInvites', d.id))));
    }
  } catch {
    // Best-effort cleanup
  }

  // Best-effort cleanup of referral code and referral claim doc
  const ownRefCode = generateUserReferralCode(uid);
  await Promise.allSettled([
    deleteDoc(doc(db, 'referralCodes', ownRefCode)),
    deleteDoc(doc(db, 'referralClaims', uid)),
    deleteDoc(doc(db, 'pushSubscriptions', uid)),
    deleteDoc(doc(db, 'userWallets', uid)),
    deleteDoc(doc(db, 'profiles', uid)),
  ]);
}

// ============================================================================
// SUPER USER ROLE VERIFICATION & QA ADMIN HELPERS (ZERO PLAINTEXT CREDENTIALS)
// ============================================================================

const SUPER_ADMIN_EMAIL_SHA256 =
  '0595cbfd5b9e01e5b4ec5aafccd700542b8b590d1040544222fa5d97c9300193';

async function sha256HexLower(input: string): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle || typeof TextEncoder === 'undefined') {
    return null;
  }
  try {
    const encoded = new TextEncoder().encode(input.trim().toLowerCase());
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  'qa_studio',
  'grant_resources',
  'unlock_cosmetics',
  'fx_cache_tools',
  'league_simulator',
  'daily_reset',
  'practice_dice_override',
  'manage_roles',
];

export interface SuperUserSyncResult {
  isSuperUser: boolean;
  role: AdminRoleType | null;
  permissions: AdminPermission[];
  isProtectedRoot: boolean;
}

const EMPTY_SYNC_RESULT: SuperUserSyncResult = {
  isSuperUser: false,
  role: null,
  permissions: [],
  isProtectedRoot: false,
};

function normalizePermissions(raw: unknown, role: AdminRoleType): AdminPermission[] {
  if (role === 'super_admin') return [...ALL_ADMIN_PERMISSIONS];
  if (!Array.isArray(raw)) return [];
  const valid = new Set<AdminPermission>(ALL_ADMIN_PERMISSIONS.filter((p) => p !== 'manage_roles'));
  return Array.from(
    new Set(raw.filter((item): item is AdminPermission => typeof item === 'string' && valid.has(item as AdminPermission)))
  );
}

/**
 * Non-blocking check & server-validated /admins/{uid} sync.
 * Always fails closed cleanly on errors so regular sign-in/out never breaks.
 */
export async function syncSuperUserAdminDoc(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean
): Promise<SuperUserSyncResult> {
  if (!uid) return EMPTY_SYNC_RESULT;
  try {
    const adminRef = doc(db, 'admins', uid);
    const snap = await getDoc(adminRef);
    const digest = emailVerified && email ? await sha256HexLower(email) : null;
    const isPrimaryEmail = digest === SUPER_ADMIN_EMAIL_SHA256;

    if (snap.exists()) {
      const data = snap.data();
      const rawRole = data?.role === 'super_admin' ? 'super_admin' : data?.role === 'qa_tester' ? 'qa_tester' : null;
      if (rawRole) {
        const permissions = normalizePermissions(data?.permissions, rawRole);
        // Upgrade legacy root super_admin doc cleanly if missing RBAC fields
        if (isPrimaryEmail && (!Array.isArray(data?.permissions) || !data?.isProtectedRoot)) {
          await updateDoc(adminRef, {
            role: 'super_admin',
            permissions: ALL_ADMIN_PERMISSIONS,
            displayLabel: clampString(String(data?.displayLabel || 'Primary Super Admin'), 40),
            grantedByUid: uid,
            isProtectedRoot: true,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        return {
          isSuperUser: rawRole === 'super_admin' || permissions.length > 0,
          role: rawRole,
          permissions,
          isProtectedRoot: Boolean(data?.isProtectedRoot || isPrimaryEmail),
        };
      }
    }

    if (!isPrimaryEmail) {
      return EMPTY_SYNC_RESULT;
    }

    await setDoc(adminRef, {
      uid,
      role: 'super_admin',
      permissions: ALL_ADMIN_PERMISSIONS,
      displayLabel: 'Primary Super Admin',
      grantedByUid: uid,
      isProtectedRoot: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      isSuperUser: true,
      role: 'super_admin',
      permissions: [...ALL_ADMIN_PERMISSIONS],
      isProtectedRoot: true,
    };
  } catch {
    // Non-blocking fail-closed: never throw into auth lifecycle
    return EMPTY_SYNC_RESULT;
  }
}

export async function listAdminRoles(): Promise<AdminRoleDoc[]> {
  const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
  return snap.docs.map((d) => {
    const data = d.data();
    const role: AdminRoleType = data.role === 'super_admin' ? 'super_admin' : 'qa_tester';
    return {
      uid: String(data.uid || d.id),
      role,
      permissions: normalizePermissions(data.permissions, role),
      displayLabel: String(data.displayLabel || 'Team Member'),
      grantedByUid: String(data.grantedByUid || ''),
      isProtectedRoot: Boolean(data.isProtectedRoot),
      updatedAtMs: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : 0,
    };
  });
}

export async function upsertAdminRole(params: {
  targetUid: string;
  role: AdminRoleType;
  permissions: AdminPermission[];
  displayLabel: string;
  grantedByUid: string;
}): Promise<void> {
  const cleanTargetUid = params.targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanTargetUid) throw new Error('Valid Player UID is required.');
  const path = `admins/${cleanTargetUid}`;
  const cleanRole: AdminRoleType = params.role === 'super_admin' ? 'super_admin' : 'qa_tester';
  const cleanPerms = normalizePermissions(
    cleanRole === 'super_admin' ? ALL_ADMIN_PERMISSIONS : Array.from(new Set(['qa_studio', ...params.permissions])),
    cleanRole
  );
  const cleanLabel = clampString(params.displayLabel || 'QA Tester', 40) || 'QA Tester';
  const ref = doc(db, 'admins', cleanTargetUid);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      if (existingSnap.data()?.isProtectedRoot) {
        throw new Error('Primary Super Admin role cannot be modified here.');
      }
      await updateDoc(ref, {
        role: cleanRole,
        permissions: cleanPerms,
        displayLabel: cleanLabel,
        grantedByUid: params.grantedByUid,
        isProtectedRoot: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: cleanTargetUid,
        role: cleanRole,
        permissions: cleanPerms,
        displayLabel: cleanLabel,
        grantedByUid: params.grantedByUid,
        isProtectedRoot: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeAdminRole(targetUid: string): Promise<void> {
  const cleanTargetUid = targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanTargetUid) return;
  const path = `admins/${cleanTargetUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanTargetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateProfilePublicVisibility(uid: string, isPublic: boolean): Promise<void> {
  const path = `profiles/${uid}`;
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      isPublic: Boolean(isPublic),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWalletAdminSnapshot(
  uid: string,
  wallet: UserWallet
): Promise<void> {
  const path = `userWallets/${uid}`;
  const cleanProgress: ChallengeProgressMap = {
    rollSixes: Math.max(0, Math.floor(wallet.challengeProgress.rollSixes)),
    captures: Math.max(0, Math.floor(wallet.challengeProgress.captures)),
    matchesPlayed: Math.max(0, Math.floor(wallet.challengeProgress.matchesPlayed)),
    matchesWon: Math.max(0, Math.floor(wallet.challengeProgress.matchesWon)),
  };
  try {
    await updateDoc(doc(db, 'userWallets', uid), {
      coins: Math.max(0, Math.min(10000000, Math.floor(wallet.coins))),
      gems: Math.max(0, Math.min(1000000, Math.floor(wallet.gems))),
      unlockedCosmetics: wallet.unlockedCosmetics.slice(0, 100),
      dailyStreak: Math.max(0, Math.min(365, Math.floor(wallet.dailyStreak))),
      lastDailyClaimDate: clampString(wallet.lastDailyClaimDate, 16),
      dailyChallengesDate: clampString(wallet.dailyChallengesDate, 16),
      challengeProgress: cleanProgress,
      claimedChallenges: wallet.claimedChallenges.slice(0, 10),
      adRewardedCountToday: Math.max(0, Math.min(50, Math.floor(wallet.adRewardedCountToday))),
      adDate: clampString(wallet.adDate, 16),
      freeTournamentTickets: Math.max(0, Math.min(20, Math.floor(wallet.freeTournamentTickets))),
      rerollTokens: Math.max(0, Math.min(3, Math.floor(wallet.rerollTokens ?? 0))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProfileAdminStatsPreset(
  uid: string,
  preset: {
    elo: number;
    level: number;
    xp: number;
    wins: number;
    gamesPlayed: number;
    trophies: number;
  }
): Promise<void> {
  const path = `profiles/${uid}`;
  const clampedElo = Math.max(100, Math.min(5000, Math.round(preset.elo)));
  const gamesPlayed = Math.max(0, Math.floor(preset.gamesPlayed));
  const wins = Math.max(0, Math.min(gamesPlayed, Math.floor(preset.wins)));
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      elo: clampedElo,
      league: computeLeagueFromElo(clampedElo),
      level: Math.max(1, Math.min(500, Math.floor(preset.level))),
      xp: Math.max(0, Math.floor(preset.xp)),
      gamesPlayed,
      wins,
      trophies: Math.max(0, Math.floor(preset.trophies)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// INVITE & EARN REFERRAL PROGRAM HELPERS
// ============================================================================

const REFERRAL_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateUserReferralCode(uid: string, salt = 0): string {
  const input = `${uid}::ludo_crown_ref::${salt}`;
  let h1 = 2166136261 >>> 0;
  let h2 = 0x9e3779b9 >>> 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619) >>> 0;
    h2 ^= ch + (i << 3);
    h2 = Math.imul(h2, 2246822519) >>> 0;
  }
  let suffix = '';
  let state = (h1 ^ (h2 >>> 1)) >>> 0;
  for (let i = 0; i < 6; i++) {
    state = (Math.imul(state, 1664525) + 1013904223 + (i % 2 === 0 ? h1 : h2)) >>> 0;
    suffix += REFERRAL_ALPHABET[state % REFERRAL_ALPHABET.length];
  }
  return `LC${suffix}`;
}

export async function ensureUserReferralCode(
  uid: string,
  displayName: string,
  avatarId: string
): Promise<string> {
  if (!uid) return '';
  const cleanName = clampString(displayName, 32) || 'Crown Player';
  const cleanAvatar = sanitizeCosmeticId(avatarId, 'maharaja');

  for (let salt = 0; salt < 4; salt++) {
    const code = generateUserReferralCode(uid, salt);
    try {
      const ref = doc(db, 'referralCodes', code);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data() as ReferralCodeDoc;
        if (data.ownerUid === uid) {
          return code;
        }
        // Rare hash collision with another player — try next salt
        continue;
      }
      await setDoc(ref, {
        code,
        ownerUid: uid,
        ownerName: cleanName,
        ownerAvatarId: cleanAvatar,
        createdAt: serverTimestamp(),
      });
      return code;
    } catch {
      // Fail-closed & non-blocking: return deterministic code so UI remains usable
      return generateUserReferralCode(uid, 0);
    }
  }
  return generateUserReferralCode(uid, 0);
}

export async function redeemReferralCodeDoc(opts: {
  inviteeUid: string;
  inviteeName: string;
  inviteeAvatarId: string;
  codeRaw: string;
}): Promise<{ ok: boolean; code?: string; inviterName?: string; error?: string }> {
  const cleanCode = opts.codeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{6,10}$/.test(cleanCode)) {
    return { ok: false, error: 'Please enter a valid 6–10 character invite code (e.g. LC7K4P9X).' };
  }

  try {
    const codeSnap = await getDoc(doc(db, 'referralCodes', cleanCode));
    if (!codeSnap.exists()) {
      return { ok: false, error: 'Invite code not found. Double-check with your friend and try again.' };
    }
    const codeDoc = codeSnap.data() as ReferralCodeDoc;
    if (codeDoc.ownerUid === opts.inviteeUid) {
      return { ok: false, error: 'You cannot redeem your own invite code — share it with a friend instead!' };
    }

    const claimRef = doc(db, 'referralClaims', opts.inviteeUid);
    const existingClaim = await getDoc(claimRef);
    if (existingClaim.exists()) {
      return { ok: false, error: 'Your account has already claimed a friend invite reward.' };
    }

    await setDoc(claimRef, {
      inviteeUid: opts.inviteeUid,
      inviteeName: clampString(opts.inviteeName, 32) || 'Crown Player',
      inviteeAvatarId: sanitizeCosmeticId(opts.inviteeAvatarId, 'maharaja'),
      inviterUid: codeDoc.ownerUid,
      referralCode: cleanCode,
      inviterRewardClaimed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ok: true,
      code: cleanCode,
      inviterName: codeDoc.ownerName || 'your friend',
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error || '');
    if (msg.toLowerCase().includes('permission')) {
      return { ok: false, error: 'Could not verify invite code right now. Ensure your account is signed in.' };
    }
    return { ok: false, error: 'Unable to redeem invite code right now. Please try again.' };
  }
}

export async function fetchMyReferralClaims(uid: string): Promise<ReferralClaimDoc[]> {
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'referralClaims'), where('inviterUid', '==', uid), limit(50))
    );
    const rows: ReferralClaimDoc[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const createdAt = data.createdAt as Timestamp | undefined;
      return {
        id: d.id,
        inviteeUid: String(data.inviteeUid || d.id),
        inviteeName: String(data.inviteeName || 'Friend'),
        inviteeAvatarId: String(data.inviteeAvatarId || 'maharaja'),
        inviterUid: String(data.inviterUid || uid),
        referralCode: String(data.referralCode || ''),
        inviterRewardClaimed: Boolean(data.inviterRewardClaimed),
        createdAtMs: createdAt && typeof createdAt.toMillis === 'function' ? createdAt.toMillis() : Date.now(),
      };
    });
    return rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    return [];
  }
}

export async function markReferralClaimRewarded(claimId: string): Promise<void> {
  const path = `referralClaims/${claimId}`;
  try {
    await updateDoc(doc(db, 'referralClaims', claimId), {
      inviterRewardClaimed: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}




