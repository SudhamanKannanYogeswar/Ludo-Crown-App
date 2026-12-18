import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  deleteCurrentAuthUser,
  formatGoogleSignInError,
  getNetworkQuality,
  isCapacitorNativeApp,
  NetworkQuality,
  reconnectFirestore,
  recoverPendingNativeSignIn,
  signInWithGoogleAuto,
  signOutGoogleAuto,
  subscribeNetworkQuality,
  testConnection,
} from '../firebase';
import {
  applyTokenMove,
  chooseAiTokenMove,
  finalizeMatchStandings,
  findNextActiveTurnIndex,
  getEffectiveControlColor,
  getMovableTokenIndices,
  isEffectiveTeamMatch,
  isSeatContending,
  isSeatFinished,
  resolveSeatFinishState,
  rollDiceWithPity,
  shouldMatchBeCompleted,
  updateSeatDryRolls,
} from '../game/ludoEngine';
import {
  activateNoMercyPower,
  chooseNoMercyBotAction,
  cloneNoMercyState,
  decrementTrailGuardsOnDryRoll,
  decrementWallsOnTurnEnd,
  expireStaleTrailGuardsForColor,
  findNextNoMercyTurnIndex,
  getNoMercyMovableTokenIndices,
  maybeTriggerChaseLeaderPhase,
  maybeTriggerSuddenDeathStorm,
  resolveNoMercyTokenMove,
} from '../game/noMercyEngine';
import {
  ActiveAdModalState,
  ADMOB_CONFIG,
  hasNativeAndroidAdBridge,
  initNativeAdMob,
  isTestAdUnitId,
  preloadNativeInterstitialAd,
  preloadNativeRewardedAd,
  preloadNativeRewardedInterstitialAd,
  refreshNativeAdsOnResume,
  REWARDED_PLACEMENTS,
  RewardedPlacementId,
  showNativeInterstitialAd,
  showNativeRewardedAd,
  showNativeRewardedInterstitialAd,
  syncNativeBannerVisibility,
} from '../services/adMobService';
import {
  initAnalytics,
  resetAnalyticsData,
  setAnalyticsUser,
  trackAnalyticsEvent,
  trackScreenView,
} from '../services/analyticsService';
import { getAllDownloadableRemotePackIds } from '../services/fxPackService';
import {
  getNotificationPermissionState,
  getStoredFcmToken,
  loadNotificationPrefs,
  markDailyResetAlertShown,
  NotificationPermissionState,
  NotificationPreferences,
  registerForPushNotifications,
  saveNotificationPrefsLocal,
  shouldTriggerDailyResetAlert,
  showDeviceNotificationAlert,
  syncPushIfAlreadyGranted,
} from '../services/pushNotificationService';
import {
  loadNoMercyDailyState,
  NO_MERCY_DAILY_MISSIONS,
  NoMercyDailyState,
  saveNoMercyDailyState,
} from '../services/noMercyMissionsService';
import { listenForIncomingDeepLinks } from '../services/shareService';
import { markStoreRatingShown, shouldPromptStoreRating } from '../services/storeRatingService';
import {
  acceptFriendRequestDoc,
  addBotToWaitingRoom,
  cleanupOwnStaleWaitingRooms,
  completeTournamentDoc,
  createDefaultProfile,
  createDefaultWallet,
  createMultiplayerRoom,
  createTournament,
  deleteRoomInviteDoc,
  deleteUserAccountDocs,
  ensureUserDocs,
  ensureUserReferralCode,
  ExpectedTurnState,
  fetchAllBlockingActiveRooms,
  fetchBlockingActiveRoom,
  fetchFreshRoomDoc,
  fetchMyReferralClaims,
  fetchPublicLeaderboard,
  fetchPublicTournaments,
  findOrCreateQuickMatch,
  forfeitActiveRoomDoc,
  getInviteRemainingMs,
  isRoomActiveForUser,
  isRoomBlockingNewMatch,
  joinRoomByCode,
  joinTournamentDoc,
  leaveWaitingRoom,
  listAdminRoles,
  listOpenPublicRooms,
  markReferralClaimRewarded,
  redeemReferralCodeDoc,
  removeBotFromWaitingRoom,
  removeFriendshipDoc,
  resolvePlayerPresence,
  respondToRoomInviteDoc,
  revokeAdminRole,
  savePushSubscriptionDoc,
  sendFriendRequestDoc,
  sendRoomInviteDoc,
  sendRoomMessage,
  setWaitingRoomSeatBonusPower,
  startMultiplayerRoom,
  switchWaitingRoomSeatColor,
  subscribeFriendProfiles,
  subscribeFriendships,
  subscribeIncomingRoomInvites,
  subscribeProfile,
  subscribePublicProfiles,
  subscribeRoom,
  subscribeRoomMessages,
  subscribeUserActiveRooms,
  subscribeWallet,
  syncSuperUserAdminDoc,
  touchWaitingRoomHeartbeat,
  updateMultiplayerTurn,
  updateProfileAdminStatsPreset,
  updateProfileCustomization,
  updateProfilePublicVisibility,
  updateProfileStats,
  updateRoomSeatPresence,
  updateUserPresence,
  updateWaitingRoomNoMercy,
  updateWalletAdReward,
  updateWalletAdminSnapshot,
  updateWalletCrownPassAndReferral,
  updateWalletEconomy,
  updateWalletRewardsAndChallenges,
  upsertAdminRole,
  verifyRoomExistsOnServer,
} from '../services/firestoreService';
import {
  computeCrownPassTier,
  computeMatchCrownXp,
  CROWN_PASS_AD_BOOST_DAILY_CAP,
  CROWN_PASS_AD_BOOST_XP,
  CROWN_PASS_DAILY_CHALLENGE_XP,
  CROWN_PASS_DAILY_STREAK_XP,
  CROWN_PASS_ROYAL_UNLOCK_GEMS,
  CROWN_PASS_TIERS,
  CrownPassSeasonInfo,
  getCrownPassClaimKey,
  getCurrentCrownPassSeason,
  REFERRAL_INVITEE_REWARD,
  REFERRAL_INVITER_REWARD,
  REFERRAL_MILESTONES,
} from '../data/crownPassCatalog';
import {
  AVATAR_FRAMES,
  BACKDROP_THEMES,
  BOARD_THEMES,
  CAPTURE_FX_PACKS,
  computeLeagueFromElo,
  DAILY_CHALLENGES,
  DAILY_STREAK_REWARDS,
  DICE_THEMES,
  getTodayDateString,
  MOVE_FX_PACKS,
  PIN_SKINS,
  SEASONAL_CHIBI_PIN_SKINS,
} from '../data/catalog';
import { ALL_NO_MERCY_POWER_IDS, getNoMercyPowerDef } from '../data/noMercyCatalog';
import { tabletopAudio } from '../game/sound';
import {
  ActiveTab,
  AdminPermission,
  AdminRoleDoc,
  AdminRoleType,
  AiDifficulty,
  AtelierSection,
  ChatMessageDoc,
  FriendshipDoc,
  GameMode,
  LeagueTier,
  MatchSummary,
  NoMercyConfig,
  NoMercyPowerId,
  NoMercyRoomState,
  PlayerColor,
  PlayerProfile,
  ReferralClaimDoc,
  RoomDoc,
  RoomInviteDoc,
  RoomSeat,
  TokenPositions,
  TournamentDoc,
  UserWallet,
} from '../types';

const GUEST_PROFILE_KEY = 'ludo_crown_guest_profile_v1';
const GUEST_WALLET_KEY = 'ludo_crown_guest_wallet_v1';
const BACKDROP_THEME_KEY = 'ludo_crown_backdrop_theme_v1';
const LAST_ACTIVE_ROOM_KEY = 'ludo_crown_last_active_room_v1';
const OFFLINE_MATCH_STORAGE_KEY = 'ludo_crown_offline_match_v1';
const PAUSED_OFFLINE_STORAGE_KEY = 'ludo_crown_paused_offline_v1';
const ARENA_TAB_STORAGE_KEY = 'ludo_crown_arena_tab_v1';
const NM_BONUS_POWER_STORAGE_KEY = 'ludo_crown_nm_bonus_power_v1';
export const MAX_REROLL_TOKENS = 3;

export interface OfflineMatchConfig {
  mode: GameMode;
  playerCount: 2 | 3 | 4;
  difficulty: AiDifficulty;
  teamMode?: boolean;
  noMercy?: NoMercyConfig;
  bonusPowerId?: NoMercyPowerId;
  passAndPlay?: {
    playerCount: 2 | 3 | 4;
    playerNames: string[];
    seatIsBot?: boolean[];
  };
  tournamentContext?: {
    tournamentId: string;
    tournamentTitle: string;
    round: 'semifinal' | 'final';
    prizePool: number;
    opponentName: string;
  };
}

export interface PausedOfflineSnapshot {
  config: OfflineMatchConfig;
  seats: RoomSeat[];
  tokens: TokenPositions;
  turnIndex: number;
  diceValue: number;
  turnPhase: 'roll' | 'move';
  consecutiveSixes: number;
  status: 'playing' | 'finished';
  winnerColor: PlayerColor | '';
  winnerName: string;
  lastActionText: string;
  turnCount: number;
  noMercy?: NoMercyConfig;
  noMercyState?: NoMercyRoomState;
  capturesByPlayer: number;
  sixesByPlayer: number;
  savedAtMs: number;
}

function loadStoredOfflineMatch(): OfflineMatchConfig | null {
  try {
    const raw = sessionStorage.getItem(OFFLINE_MATCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineMatchConfig;
    if (parsed && (parsed.mode === 'classic' || parsed.mode === 'quick')) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function loadStoredPausedOfflineSnapshot(): PausedOfflineSnapshot | null {
  try {
    const raw = sessionStorage.getItem(PAUSED_OFFLINE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PausedOfflineSnapshot;
    if (
      parsed &&
      parsed.status === 'playing' &&
      parsed.config &&
      Array.isArray(parsed.seats) &&
      parsed.tokens
    ) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

export interface ActiveMatchConflict {
  actionLabel: string;
  room: RoomDoc;
  onConfirmNewMatch: () => Promise<void> | void;
}

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  isSignedIn: boolean;
  isSuperUser: boolean;
  adminRole: AdminRoleType | null;
  adminPermissions: AdminPermission[];
  hasAdminPermission: (perm: AdminPermission) => boolean;
  presenceNowMs: number;
  profile: PlayerProfile;
  wallet: UserWallet;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  arenaMode: 'classic' | 'no_mercy';
  setArenaMode: (mode: 'classic' | 'no_mercy') => void;
  atelierSection: AtelierSection;
  setAtelierSection: (section: AtelierSection) => void;
  soundMuted: boolean;
  toggleSoundMuted: () => void;
  backdropThemeId: string;
  setBackdropThemeId: (id: string) => void;
  cycleBackdropTheme: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  deleteAccountAndData: () => Promise<{ ok: boolean; requiresRecentLogin?: boolean; message: string }>;
  resetGuestLocalData: () => void;
  // Profile & Cosmetics
  saveCustomization: (
    updates: Pick<PlayerProfile, 'displayName' | 'avatarId' | 'avatarFrame' | 'boardTheme' | 'diceTheme'> & {
      pinSkin?: string;
      moveFxId?: string;
      captureFxId?: string;
    }
  ) => Promise<void>;
  purchaseCosmetic: (itemId: string, price: number, currency: 'coins' | 'gems') => Promise<boolean>;
  // Rewards & Daily Challenges
  claimDailyStreak: () => Promise<boolean>;
  claimDailyChallenge: (challengeId: string) => Promise<boolean>;
  noMercyMissions: NoMercyDailyState;
  recordNoMercyPowerCast: () => void;
  claimNoMercyMission: (missionId: string) => Promise<boolean>;
  pendingStoreRatingPrompt: boolean;
  dismissStoreRatingPrompt: () => void;
  grantWheelReward: (coinsDelta: number, gemsDelta: number, ticketsDelta: number) => Promise<void>;
  recordGameplayEvent: (delta: { rollSixes?: number; captures?: number }) => void;
  recordMatchCompletion: (summary: MatchSummary) => Promise<void>;
  // Multiplayer Rooms & Network Resilience
  networkOnline: boolean;
  networkQuality: NetworkQuality;
  reconnecting: boolean;
  syncActiveRoomNow: () => Promise<boolean>;
  lastSteppedOutRoomId: string | null;
  activeRoomId: string | null;
  activeRoom: RoomDoc | null;
  myActiveRooms: RoomDoc[];
  blockingActiveRoom: RoomDoc | null;
  activeMatchConflict: ActiveMatchConflict | null;
  dismissActiveMatchConflict: () => void;
  confirmExitAndStartNewMatch: () => Promise<void>;
  roomMessages: ChatMessageDoc[];
  openRooms: RoomDoc[];
  refreshOpenRooms: () => Promise<void>;
  startQuickMatchmaking: (opts: {
    mode: GameMode;
    maxPlayers: 2 | 3 | 4;
    entryStake: number;
    noMercy?: NoMercyConfig;
    teamMode?: boolean;
  }) => Promise<void>;
  createPrivateRoom: (opts: {
    mode: GameMode;
    maxPlayers: 2 | 3 | 4;
    entryStake: number;
    noMercy?: NoMercyConfig;
    teamMode?: boolean;
  }) => Promise<void>;
  joinRoom: (code: string) => Promise<void>;
  rejoinActiveRoom: (roomId: string) => Promise<void>;
  setMySeatAutoPlay: (enabled: boolean) => Promise<void>;
  hostStartRoom: (fillBots: boolean) => Promise<void>;
  addWaitingRoomBot: (preferredColor?: PlayerColor) => Promise<void>;
  removeWaitingRoomBot: (botUid: string) => Promise<void>;
  switchWaitingRoomTeam: (targetColor: PlayerColor) => Promise<boolean>;
  updateWaitingRoomNoMercyConfig: (cfg: NoMercyConfig) => Promise<void>;
  submitMultiplayerTurn: (payload: {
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
  }) => Promise<boolean>;
  sendChat: (text: string, kind: 'chat' | 'emote') => Promise<void>;
  exitActiveRoom: () => Promise<void>;
  cancelRoomConnection: () => void;
  forfeitActiveRoom: (roomId?: string) => Promise<void>;
  rematchOnlineRoom: (finishedRoom: RoomDoc) => Promise<void>;
  pendingDeepLinkRoomCode: string | null;
  clearPendingDeepLinkRoom: () => void;
  // Offline Practice & Tournament Matches (with Pause/Save/Resume)
  offlineMatch: OfflineMatchConfig | null;
  pausedOfflineSnapshot: PausedOfflineSnapshot | null;
  launchOfflinePractice: (config: OfflineMatchConfig) => void;
  closeOfflineMatch: () => void;
  saveOfflineGameSnapshot: (snapshot: PausedOfflineSnapshot) => void;
  pauseOfflineMatchToHome: (snapshot: PausedOfflineSnapshot) => void;
  clearOfflineGameSnapshot: () => void;
  resumeOfflineMatch: () => void;
  // Leaderboard & Tournaments
  leaderboard: PlayerProfile[];
  refreshLeaderboard: () => Promise<void>;
  tournaments: TournamentDoc[];
  refreshTournaments: () => Promise<void>;
  hostNewTournament: (title: string, tier: LeagueTier, maxEntrants: 4 | 8) => Promise<void>;
  registerForTournament: (tournament: TournamentDoc, useFreeTicket: boolean) => Promise<boolean>;
  // Friends & Real-Time Room Invites
  friendships: FriendshipDoc[];
  incomingInvites: RoomInviteDoc[];
  sendFriendRequest: (
    target: Pick<PlayerProfile, 'uid' | 'displayName' | 'avatarId'>
  ) => Promise<void>;
  acceptFriend: (friendshipId: string, friendName: string) => Promise<void>;
  removeFriend: (friendshipId: string) => Promise<void>;
  inviteFriendToPlay: (friendUid: string, friendName: string) => Promise<void>;
  acceptRoomInvite: (invite: RoomInviteDoc) => Promise<void>;
  declineRoomInvite: (inviteId: string) => Promise<void>;
  // Push Notifications (FCM / Web Opt-In)
  notificationPrefs: NotificationPreferences;
  notificationPermission: NotificationPermissionState;
  enablePushNotifications: () => Promise<boolean>;
  updateNotificationPref: (
    key: keyof Omit<NotificationPreferences, 'enabled'>,
    value: boolean
  ) => Promise<void>;
  // AdMob Placements & Re-Roll Tokens
  adModal: ActiveAdModalState | null;
  triggerRewardedAd: (placementId: RewardedPlacementId, onRewardEarned: () => void) => void;
  pendingNoMercyBonusPower: NoMercyPowerId | null;
  claimNoMercyStarterPowerAd: (options?: {
    enabledPowers?: NoMercyPowerId[];
    room?: RoomDoc | null;
  }) => void;
  consumeRerollToken: () => boolean;
  maybeShowInterstitialAfterMatch: () => void;
  doubleSummaryCoinsWithAd: (summary: MatchSummary, onDoubled: () => void) => void;
  matchesSinceLastInterstitial: number;
  // Super User QA Controls (server-verified /admins/{uid} only)
  superUserGrantResources: (opts: {
    coinsDelta?: number;
    gemsDelta?: number;
    ticketsDelta?: number;
    setRerollTokens?: number;
  }) => Promise<void>;
  superUserUnlockAllCosmetics: () => Promise<void>;
  superUserResetDailyState: (opts: { streakDay: number }) => Promise<void>;
  superUserSetLeaguePreset: (preset: {
    elo: number;
    level: number;
    xp: number;
    wins: number;
    gamesPlayed: number;
    trophies: number;
  }) => Promise<void>;
  superUserTogglePublicVisibility: (isPublic: boolean) => Promise<void>;
  superUserListRoles: () => Promise<AdminRoleDoc[]>;
  superUserGrantAccess: (params: {
    targetUid: string;
    role: AdminRoleType;
    permissions: AdminPermission[];
    displayLabel: string;
  }) => Promise<void>;
  superUserRevokeAccess: (targetUid: string) => Promise<void>;
  // 30-Day Crown Pass
  crownPassSeason: CrownPassSeasonInfo;
  crownPassXp: number;
  crownPassTier: number;
  crownPassClaimed: string[];
  crownPassRoyalUnlocked: boolean;
  crownPassClaimableCount: number;
  crownPassAdBoostsRemainingToday: number;
  claimCrownPassTier: (tier: number, track: 'free' | 'royal') => Promise<boolean>;
  claimAllCrownPassRewards: () => Promise<number>;
  unlockRoyalCrownPass: () => Promise<boolean>;
  claimCrownPassAdBoost: () => void;
  // Invite & Earn Referral Program
  myReferralCode: string;
  referralClaims: ReferralClaimDoc[];
  referralClaimableCount: number;
  pendingReferralCode: string | null;
  clearPendingReferralCode: () => void;
  refreshReferralClaims: () => Promise<void>;
  redeemFriendReferralCode: (codeRaw: string) => Promise<{ ok: boolean; message: string }>;
  claimInviterReferralReward: (claimId: string) => Promise<boolean>;
  claimReferralMilestone: (milestoneId: string) => Promise<boolean>;
  // Toasts
  toast: ToastMessage | null;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function formatFirestoreActionError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  let innerError = raw;
  let emailVerified: boolean | undefined;
  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        authInfo?: { emailVerified?: boolean | null };
      };
      if (parsed?.error) innerError = String(parsed.error);
      if (typeof parsed?.authInfo?.emailVerified === 'boolean') {
        emailVerified = parsed.authInfo.emailVerified;
      }
    } catch {
      // Keep raw string
    }
  }
  const lower = innerError.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    if (emailVerified === false) {
      return 'Your Google account email must be verified to start online tables. You can play Offline vs Bot anytime.';
    }
    return 'Server permission check blocked this action. Please try again or play Offline vs Bot.';
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Daily cloud database quota reached. Play Offline vs Bot or try again later.';
  }
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline')) {
    return 'Network connection interrupted while reaching the table. Check your signal and retry.';
  }
  return innerError && innerError !== '[object Object]' ? innerError : fallback;
}

function loadGuestProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(GUEST_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlayerProfile;
      if (parsed && parsed.uid === 'guest_local') {
        return parsed;
      }
      localStorage.removeItem(GUEST_PROFILE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return createDefaultProfile('guest_local', 'Guest Strategist');
}

function loadGuestWallet(): UserWallet {
  try {
    const raw = localStorage.getItem(GUEST_WALLET_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserWallet;
      if (parsed && parsed.uid === 'guest_local') {
        const today = getTodayDateString();
        if (parsed.dailyChallengesDate !== today) {
          parsed.dailyChallengesDate = today;
          parsed.challengeProgress = { rollSixes: 0, captures: 0, matchesPlayed: 0, matchesWon: 0 };
          parsed.claimedChallenges = [];
        }
        if (parsed.adDate !== today) {
          parsed.adDate = today;
          parsed.adRewardedCountToday = 0;
        }
        return parsed;
      }
      localStorage.removeItem(GUEST_WALLET_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return createDefaultWallet('guest_local');
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [isSuperUser, setIsSuperUser] = useState(false);
  const [adminRole, setAdminRole] = useState<AdminRoleType | null>(null);
  const [adminPermissions, setAdminPermissions] = useState<AdminPermission[]>([]);
  const [userDocsReadyUid, setUserDocsReadyUid] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile>(() => loadGuestProfile());
  const [wallet, setWallet] = useState<UserWallet>(() => loadGuestWallet());
  const [activeTab, setActiveTab] = useState<ActiveTab>('lobby');
  const [arenaMode, setArenaModeState] = useState<'classic' | 'no_mercy'>(() => {
    try {
      return sessionStorage.getItem(ARENA_TAB_STORAGE_KEY) === 'no_mercy' ? 'no_mercy' : 'classic';
    } catch {
      return 'classic';
    }
  });
  const setArenaMode = useCallback((mode: 'classic' | 'no_mercy') => {
    setArenaModeState(mode);
    try {
      sessionStorage.setItem(ARENA_TAB_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [atelierSection, setAtelierSection] = useState<AtelierSection>('profile');
  const [soundMuted, setSoundMuted] = useState(false);
  const [backdropThemeId, setBackdropThemeIdState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(BACKDROP_THEME_KEY);
      if (saved && BACKDROP_THEMES.some((t) => t.id === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return BACKDROP_THEMES[0].id;
  });

  const setBackdropThemeId = useCallback((id: string) => {
    if (!BACKDROP_THEMES.some((t) => t.id === id)) return;
    setBackdropThemeIdState(id);
    try {
      localStorage.setItem(BACKDROP_THEME_KEY, id);
    } catch {
      // ignore storage errors
    }
  }, []);

  const cycleBackdropTheme = useCallback(() => {
    setBackdropThemeIdState((prev) => {
      const idx = BACKDROP_THEMES.findIndex((t) => t.id === prev);
      const next = BACKDROP_THEMES[(idx + 1) % BACKDROP_THEMES.length];
      try {
        localStorage.setItem(BACKDROP_THEME_KEY, next.id);
      } catch {
        // ignore storage errors
      }
      return next.id;
    });
  }, []);

  const [noMercyMissions, setNoMercyMissions] = useState<NoMercyDailyState>(() =>
    loadNoMercyDailyState(null)
  );
  const [pendingStoreRatingPrompt, setPendingStoreRatingPrompt] = useState(false);

  // 30-Day Crown Pass & Invite-and-Earn Referral State
  const crownPassSeason = useMemo(() => getCurrentCrownPassSeason(), []);
  const [myReferralCode, setMyReferralCode] = useState<string>('');
  const [referralClaims, setReferralClaims] = useState<ReferralClaimDoc[]>([]);
  const [pendingReferralCode, setPendingReferralCode] = useState<string | null>(() => {
    try {
      const saved = sessionStorage.getItem('ludo_crown_pending_ref_code');
      return saved && /^[A-Z0-9]{6,10}$/.test(saved) ? saved : null;
    } catch {
      return null;
    }
  });

  const [networkOnline, setNetworkOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [networkQuality, setNetworkQuality] = useState<NetworkQuality>(() => getNetworkQuality());
  const [reconnecting, setReconnecting] = useState(false);
  const [lastSteppedOutRoomId, setLastSteppedOutRoomId] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<RoomDoc | null>(null);
  const [subscribedActiveRooms, setSubscribedActiveRooms] = useState<RoomDoc[]>([]);
  const [pinnedRoomIds, setPinnedRoomIds] = useState<string[]>([]);
  const [pinnedRoomDocs, setPinnedRoomDocs] = useState<Record<string, RoomDoc>>({});
  const pinnedRoomIdsRef = React.useRef<string[]>([]);
  pinnedRoomIdsRef.current = pinnedRoomIds;
  const [activeMatchConflict, setActiveMatchConflict] = useState<ActiveMatchConflict | null>(null);
  const [roomMessages, setRoomMessages] = useState<ChatMessageDoc[]>([]);
  const [openRooms, setOpenRooms] = useState<RoomDoc[]>([]);
  const [offlineMatch, setOfflineMatchState] = useState<OfflineMatchConfig | null>(() =>
    loadStoredOfflineMatch()
  );
  const [pausedOfflineSnapshot, setPausedOfflineSnapshot] = useState<PausedOfflineSnapshot | null>(
    () => loadStoredPausedOfflineSnapshot()
  );
  const pausedOfflineSnapshotRef = React.useRef<PausedOfflineSnapshot | null>(pausedOfflineSnapshot);
  pausedOfflineSnapshotRef.current = pausedOfflineSnapshot;

  const [pendingNoMercyBonusPower, setPendingNoMercyBonusPowerState] =
    useState<NoMercyPowerId | null>(() => {
      try {
        const saved = sessionStorage.getItem(NM_BONUS_POWER_STORAGE_KEY) as NoMercyPowerId | null;
        return saved && ALL_NO_MERCY_POWER_IDS.includes(saved) ? saved : null;
      } catch {
        return null;
      }
    });
  const pendingNoMercyBonusPowerRef = React.useRef<NoMercyPowerId | null>(pendingNoMercyBonusPower);
  pendingNoMercyBonusPowerRef.current = pendingNoMercyBonusPower;

  const setPendingNoMercyBonusPower = useCallback((next: NoMercyPowerId | null) => {
    pendingNoMercyBonusPowerRef.current = next;
    setPendingNoMercyBonusPowerState(next);
    try {
      if (next) {
        sessionStorage.setItem(NM_BONUS_POWER_STORAGE_KEY, next);
      } else {
        sessionStorage.removeItem(NM_BONUS_POWER_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const setOfflineMatch = useCallback((next: OfflineMatchConfig | null) => {
    setOfflineMatchState(next);
    try {
      if (next) {
        sessionStorage.setItem(OFFLINE_MATCH_STORAGE_KEY, JSON.stringify(next));
      } else {
        sessionStorage.removeItem(OFFLINE_MATCH_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);
  const bypassActiveMatchGuardRef = React.useRef<boolean>(false);
  const blockingActiveRoomRef = React.useRef<RoomDoc | null>(null);
  const forfeitingRoomIdsRef = React.useRef<Set<string>>(new Set());
  const matchEntryLockRef = React.useRef<boolean>(false);

  const persistPinnedRoomIds = useCallback((uid: string, nextIds: string[]) => {
    const clean = Array.from(new Set(nextIds.filter(Boolean))).slice(0, 6);
    pinnedRoomIdsRef.current = clean;
    setPinnedRoomIds(clean);
    try {
      const storageKey = `${LAST_ACTIVE_ROOM_KEY}_${uid}`;
      if (clean.length > 0) {
        localStorage.setItem(storageKey, JSON.stringify(clean));
        localStorage.setItem(LAST_ACTIVE_ROOM_KEY, clean[0]);
      } else {
        localStorage.removeItem(storageKey);
        localStorage.removeItem(LAST_ACTIVE_ROOM_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const pinActiveRoomId = useCallback(
    (uid: string | undefined, roomId: string | null | undefined) => {
      if (!uid || !roomId) return;
      forfeitingRoomIdsRef.current.delete(roomId);
      const next = [roomId, ...pinnedRoomIdsRef.current.filter((id) => id !== roomId)].slice(0, 6);
      persistPinnedRoomIds(uid, next);
    },
    [persistPinnedRoomIds]
  );

  const replacePinnedActiveRoomId = useCallback(
    (uid: string | undefined, roomId: string | null | undefined) => {
      if (!uid) return;
      if (!roomId) {
        persistPinnedRoomIds(uid, []);
        setPinnedRoomDocs({});
        return;
      }
      forfeitingRoomIdsRef.current.delete(roomId);
      persistPinnedRoomIds(uid, [roomId]);
      setPinnedRoomDocs((prev) => (roomId in prev ? { [roomId]: prev[roomId] } : {}));
    },
    [persistPinnedRoomIds]
  );

  const unpinActiveRoomId = useCallback(
    (uid: string | undefined, roomId: string | null | undefined) => {
      if (!uid || !roomId) return;
      const next = pinnedRoomIdsRef.current.filter((id) => id !== roomId);
      persistPinnedRoomIds(uid, next);
      setPinnedRoomDocs((prev) => {
        if (!(roomId in prev)) return prev;
        const copy = { ...prev };
        delete copy[roomId];
        return copy;
      });
    },
    [persistPinnedRoomIds]
  );

  // Authoritative merged active rooms list (direct pinned room listeners + collection query),
  // prioritizing the currently open room first, then active playing rooms, then newest updated.
  const rawActiveRooms = useMemo<RoomDoc[]>(() => {
    if (!user) return [];
    const now = Date.now();
    const byId = new Map<string, RoomDoc>();
    const consider = (room: RoomDoc | null | undefined) => {
      if (!room || forfeitingRoomIdsRef.current.has(room.id)) return;
      if (!isRoomActiveForUser(room, user.uid, now)) return;
      const prev = byId.get(room.id);
      if (
        !prev ||
        (room.turnCount || 0) > (prev.turnCount || 0) ||
        (room.updatedAtMs || 0) >= (prev.updatedAtMs || 0)
      ) {
        byId.set(room.id, room);
      }
    };
    for (const r of subscribedActiveRooms) consider(r);
    for (const r of Object.values(pinnedRoomDocs)) consider(r);
    return Array.from(byId.values()).sort((a, b) => {
      if (activeRoomId && a.id !== b.id) {
        if (a.id === activeRoomId) return -1;
        if (b.id === activeRoomId) return 1;
      }
      if (a.status !== b.status) return a.status === 'playing' ? -1 : 1;
      return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
    });
  }, [user, activeRoomId, subscribedActiveRooms, pinnedRoomDocs]);

  // Strict Single-Active-Match Invariant: expose at most 1 active room at any instant
  const myActiveRooms = useMemo<RoomDoc[]>(() => rawActiveRooms.slice(0, 1), [rawActiveRooms]);
  const [pendingDeepLinkRoomCode, setPendingDeepLinkRoomCode] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem('ludo_crown_pending_join_code') || null;
    } catch {
      return null;
    }
  });

  const [rawLeaderboard, setRawLeaderboard] = useState<PlayerProfile[]>([]);
  const [friendProfilesByUid, setFriendProfilesByUid] = useState<Record<string, PlayerProfile>>({});
  const leaderboard = useMemo<PlayerProfile[]>(() => {
    const byUid = new Map<string, PlayerProfile>();
    for (const p of rawLeaderboard) {
      byUid.set(p.uid, p);
    }
    for (const [uid, fp] of Object.entries(friendProfilesByUid)) {
      const existing = byUid.get(uid);
      if (!existing) {
        byUid.set(uid, fp);
      } else {
        const existingFresh = Math.max(existing.serverUpdatedAtMs || 0, existing.lastActiveMs || 0);
        const friendFresh = Math.max(fp.serverUpdatedAtMs || 0, fp.lastActiveMs || 0);
        byUid.set(uid, friendFresh >= existingFresh ? fp : existing);
      }
    }
    return Array.from(byUid.values());
  }, [rawLeaderboard, friendProfilesByUid]);
  const [tournaments, setTournaments] = useState<TournamentDoc[]>([]);
  const [friendships, setFriendships] = useState<FriendshipDoc[]>([]);
  const [rawIncomingInvites, setRawIncomingInvites] = useState<RoomInviteDoc[]>([]);
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());
  const cleanedExpiredInviteIdsRef = React.useRef<Set<string>>(new Set());
  const seenInviteIdsRef = React.useRef<Set<string>>(new Set());
  const seenFriendStatusRef = React.useRef<Map<string, string>>(new Map());
  const friendsInitializedRef = React.useRef<boolean>(false);
  const notifiedActiveRoomIdsRef = React.useRef<Set<string>>(new Set());
  const bgAutoPlayBusyRef = React.useRef<Set<string>>(new Set());
  const prevNetworkOnlineRef = React.useRef<boolean>(networkOnline);
  const activeTabRef = React.useRef<ActiveTab>(activeTab);
  activeTabRef.current = activeTab;
  const activeRoomRef = React.useRef<RoomDoc | null>(activeRoom);
  activeRoomRef.current = activeRoom;
  const networkQualityRef = React.useRef<NetworkQuality>(networkQuality);
  networkQualityRef.current = networkQuality;
  const lastServerRoomSyncMsRef = React.useRef<number>(Date.now());
  const pendingOptimisticTurnRef = React.useRef<{
    roomId: string;
    turnCount: number;
    turnPhase: 'roll' | 'move';
    diceValue: number;
    turnIndex: number;
    lastFxId: string | null;
    expiresAtMs: number;
  } | null>(null);
  const pendingControlReclaimRef = React.useRef<{
    roomId: string;
    enabled: boolean;
    stampedAtMs: number;
    expiresAtMs: number;
  } | null>(null);
  const gameplayEventFlushTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingWalletSyncRef = React.useRef<{ uid: string; wallet: UserWallet } | null>(null);
  const profileDisplayNameRef = React.useRef<string>(profile.displayName);
  profileDisplayNameRef.current = profile.displayName;

  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(() =>
    loadNotificationPrefs()
  );
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>('prompt');
  const notifPrefsRef = React.useRef<NotificationPreferences>(notificationPrefs);
  notifPrefsRef.current = notificationPrefs;

  const [adModal, setAdModal] = useState<ActiveAdModalState | null>(null);
  const [matchesSinceLastInterstitial, setMatchesSinceLastInterstitial] = useState(0);
  const lastInterstitialAtRef = React.useRef<number>(0);
  const rewardedLoadingRef = React.useRef<boolean>(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now();
    setToast({ id, text, tone });
    setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 3600);
  }, []);

  // Persist guest state locally (strictly isolated to guest_local when signed out)
  useEffect(() => {
    if (user || auth.currentUser) return;
    try {
      if (profile.uid === 'guest_local') {
        localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(profile));
      }
      if (wallet.uid === 'guest_local') {
        localStorage.setItem(GUEST_WALLET_KEY, JSON.stringify(wallet));
      }
    } catch {
      // ignore storage errors
    }
  }, [user, profile, wallet]);

  // Reset all in-memory account state cleanly back to the local Guest/Offline profile & wallet
  const resetToGuestSession = useCallback((clearOfflineMatch = false) => {
    setUser(null);
    setIsSuperUser(false);
    setAdminRole(null);
    setAdminPermissions([]);
    setUserDocsReadyUid(null);
    setProfile(loadGuestProfile());
    setWallet(loadGuestWallet());
    if (clearOfflineMatch) {
      setOfflineMatch(null);
      setPausedOfflineSnapshot(null);
      try {
        sessionStorage.removeItem(PAUSED_OFFLINE_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    }
    setActiveRoomId(null);
    setActiveRoom(null);
    setSubscribedActiveRooms([]);
    setPinnedRoomIds([]);
    pinnedRoomIdsRef.current = [];
    setPinnedRoomDocs({});
    blockingActiveRoomRef.current = null;
    forfeitingRoomIdsRef.current.clear();
    bgAutoPlayBusyRef.current.clear();
    setRoomMessages([]);
    setRawIncomingInvites([]);
    setFriendships([]);
    setRawLeaderboard([]);
    setFriendProfilesByUid({});
    setTournaments([]);
    setAdModal(null);
    friendsInitializedRef.current = false;
    seenFriendStatusRef.current.clear();
    seenInviteIdsRef.current.clear();
    notifiedActiveRoomIdsRef.current.clear();
    cleanedExpiredInviteIdsRef.current.clear();
    try {
      sessionStorage.removeItem('ludo_crown_pending_join_code');
    } catch {
      // ignore storage errors
    }
  }, []);

  // Live clock for friend online/offline staleness & incoming invite countdowns
  useEffect(() => {
    const tickMs = rawIncomingInvites.length > 0 ? 1000 : 15_000;
    const interval = setInterval(() => {
      setPresenceNowMs(Date.now());
    }, tickMs);
    return () => clearInterval(interval);
  }, [rawIncomingInvites.length]);

  // Filter incoming invites live by 2-minute TTL and clean up expired invites automatically
  const incomingInvites = useMemo(
    () => rawIncomingInvites.filter((inv) => getInviteRemainingMs(inv, presenceNowMs) > 0),
    [rawIncomingInvites, presenceNowMs]
  );

  useEffect(() => {
    if (!user || rawIncomingInvites.length === 0) return;
    for (const inv of rawIncomingInvites) {
      if (
        getInviteRemainingMs(inv, presenceNowMs) <= 0 &&
        !cleanedExpiredInviteIdsRef.current.has(inv.id)
      ) {
        cleanedExpiredInviteIdsRef.current.add(inv.id);
        deleteRoomInviteDoc(inv.id).catch(() => {});
      }
    }
  }, [user, rawIncomingInvites, presenceNowMs]);

  // Startup Firestore connectivity test + Auth state listener
  useEffect(() => {
    testConnection();
    recoverPendingNativeSignIn().catch(() => {});
    let cancelled = false;
    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (cancelled) return;
      setUser(firebaseUser);
      if (firebaseUser) {
        if (firebaseUser.emailVerified === false) {
          showToast(
            'Your Google account email is not verified yet. Please verify it to enable cloud saves & online tables.',
            'error'
          );
        }

        let synced = false;
        const retryDelays = [0, 450, 1200];
        for (let attempt = 0; attempt < retryDelays.length; attempt++) {
          if (cancelled || auth.currentUser?.uid !== firebaseUser.uid) return;
          if (retryDelays[attempt] > 0) {
            await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
            if (cancelled || auth.currentUser?.uid !== firebaseUser.uid) return;
          }
          try {
            // Attach fresh ID token (force-refresh on retry to resolve cold token propagation)
            await firebaseUser.getIdToken(attempt > 0).catch(() => {});
            const { profile: p, wallet: w } = await ensureUserDocs(
              firebaseUser.uid,
              firebaseUser.displayName || 'Club Player'
            );
            if (cancelled || auth.currentUser?.uid !== firebaseUser.uid) return;
            setProfile(p);
            setWallet(w);
            setUserDocsReadyUid(firebaseUser.uid);
            synced = true;
            break;
          } catch (err) {
            if (attempt === retryDelays.length - 1) {
              console.error('Sign-in profile sync error:', err);
            }
          }
        }

        if (!synced && !cancelled && auth.currentUser?.uid === firebaseUser.uid) {
          // Still unblock subscriptions so existing docs can sync once connectivity stabilizes
          setUserDocsReadyUid(firebaseUser.uid);
          showToast('Signed in — finishing cloud profile sync...', 'info');
        }

        // Non-blocking Super User & Delegated QA role sync (always fails closed cleanly, never affects login)
        syncSuperUserAdminDoc(
          firebaseUser.uid,
          firebaseUser.email,
          Boolean(firebaseUser.emailVerified)
        )
          .then((res) => {
            if (!cancelled && auth.currentUser?.uid === firebaseUser.uid) {
              setIsSuperUser(res.isSuperUser);
              setAdminRole(res.role);
              setAdminPermissions(res.permissions);
            }
          })
          .catch(() => {
            if (!cancelled && auth.currentUser?.uid === firebaseUser.uid) {
              setIsSuperUser(false);
              setAdminRole(null);
              setAdminPermissions([]);
            }
          });
      } else {
        resetToGuestSession(false);
      }
      if (!cancelled) {
        setAuthReady(true);
      }
    });
    return () => {
      cancelled = true;
      unsubAuth();
    };
  }, [showToast, resetToGuestSession]);

  // Real-time Profile, Wallet, Friends, Public Presence, Invites & Active Rooms subscriptions
  useEffect(() => {
    if (!user || userDocsReadyUid !== user.uid) return;
    let active = true;
    const expectedUid = user.uid;
    const isSessionStillValid = () => active && auth.currentUser?.uid === expectedUid;

    const unsubProfile = subscribeProfile(expectedUid, (p) => {
      if (!isSessionStillValid()) return;
      setProfile(p);
    });
    const unsubWallet = subscribeWallet(expectedUid, (w) => {
      if (!isSessionStillValid()) return;
      const today = getTodayDateString();
      if (w.dailyChallengesDate !== today) {
        updateWalletRewardsAndChallenges(expectedUid, {
          coins: w.coins,
          gems: w.gems,
          dailyStreak: w.dailyStreak,
          lastDailyClaimDate: w.lastDailyClaimDate,
          dailyChallengesDate: today,
          challengeProgress: { rollSixes: 0, captures: 0, matchesPlayed: 0, matchesWon: 0 },
          claimedChallenges: [],
        }).catch(() => {});
      }
      setWallet(w);
    });
    friendsInitializedRef.current = false;
    seenFriendStatusRef.current.clear();

    const unsubFriends = subscribeFriendships(expectedUid, (items) => {
      if (!isSessionStillValid()) return;
      if (!friendsInitializedRef.current) {
        friendsInitializedRef.current = true;
        items.forEach((f) => seenFriendStatusRef.current.set(f.id, f.status));
      } else {
        for (const f of items) {
          const prevStatus = seenFriendStatusRef.current.get(f.id);
          if (!prevStatus && f.status === 'pending' && f.recipientUid === expectedUid) {
            tabletopAudio.playSafeStar();
            showToast(`${f.requesterName} sent you a friend request!`, 'info');
            if (notifPrefsRef.current.enabled && notifPrefsRef.current.friendRequests) {
              showDeviceNotificationAlert(
                'New Friend Request · Ludo Crown',
                `${f.requesterName} wants to add you as a friend.`,
                `friend-req-${f.id}`
              );
            }
          } else if (
            prevStatus === 'pending' &&
            f.status === 'accepted' &&
            f.requesterUid === expectedUid
          ) {
            tabletopAudio.playSafeStar();
            showToast(`${f.recipientName} accepted your friend request!`, 'success');
            if (notifPrefsRef.current.enabled && notifPrefsRef.current.friendRequests) {
              showDeviceNotificationAlert(
                'Friend Request Accepted!',
                `${f.recipientName} joined your Ludo Crown squad.`,
                `friend-acc-${f.id}`
              );
            }
          }
          seenFriendStatusRef.current.set(f.id, f.status);
        }
      }
      setFriendships(items);
    });
    const unsubInvites = subscribeIncomingRoomInvites(expectedUid, (invites) => {
      if (!isSessionStillValid()) return;
      setRawIncomingInvites(invites);
      setPresenceNowMs(Date.now());
      for (const inv of invites) {
        if (!seenInviteIdsRef.current.has(inv.id)) {
          seenInviteIdsRef.current.add(inv.id);
          if (Date.now() - inv.createdAtMs < 20000) {
            tabletopAudio.playSafeStar();
            showToast(`${inv.fromName} invited you to table ${inv.roomCode}!`, 'info');
            if (notifPrefsRef.current.enabled && notifPrefsRef.current.roomInvites) {
              showDeviceNotificationAlert(
                'Table Invite · Ludo Crown',
                `${inv.fromName} invited you to table ${inv.roomCode}!`,
                `room-invite-${inv.id}`
              );
            }
          }
        }
      }
    });
    const unsubMyActiveRooms = subscribeUserActiveRooms(expectedUid, (rooms) => {
      if (!isSessionStillValid()) return;
      const visible = rooms.filter((r) => !forfeitingRoomIdsRef.current.has(r.id));
      setSubscribedActiveRooms(visible);
      // Pin the single primary active room so direct per-room tracking survives indefinitely
      if (visible[0] && !pinnedRoomIdsRef.current.includes(visible[0].id)) {
        pinActiveRoomId(expectedUid, visible[0].id);
      }
      // Notify player on Home/menus when a live running room is detected (e.g. after reload or reconnect)
      if (activeTabRef.current !== 'play') {
        const runningMatch = visible.find((r) => isRoomBlockingNewMatch(r, expectedUid) && r.status === 'playing');
        if (runningMatch && !notifiedActiveRoomIdsRef.current.has(runningMatch.id)) {
          notifiedActiveRoomIdsRef.current.add(runningMatch.id);
          showToast(
            `Live match running in table ${runningMatch.roomCode}! Tap Rejoin on Home.`,
            'info'
          );
        }
      }
    });

    return () => {
      active = false;
      unsubProfile();
      unsubWallet();
      unsubFriends();
      unsubInvites();
      unsubMyActiveRooms();
    };
  }, [user, userDocsReadyUid, pinActiveRoomId, showToast]);

  // Low-bandwidth optimization: pause non-essential lobby listeners (80-player leaderboard
  // and friend presence streams) while actively playing an online match so minimal mobile
  // connections dedicate 100% of bandwidth to live table sync. Cached state stays visible.
  const isInLiveOnlineMatch = activeTab === 'play' && activeRoom?.status === 'playing';

  useEffect(() => {
    if (!user || userDocsReadyUid !== user.uid || isInLiveOnlineMatch) return;
    let active = true;
    const expectedUid = user.uid;
    const unsubPublicProfiles = subscribePublicProfiles((rows) => {
      if (!active || auth.currentUser?.uid !== expectedUid) return;
      setRawLeaderboard(rows);
      setPresenceNowMs(Date.now());
    });
    return () => {
      active = false;
      unsubPublicProfiles();
    };
  }, [user, userDocsReadyUid, isInLiveOnlineMatch]);

  // Direct real-time profile subscriptions for accepted friends so online/in-match presence
  // stays accurate regardless of total player count (never clipped by the 80-player leaderboard cap).
  // Pauses cleanly during live online matches to conserve mobile bandwidth while preserving cache.
  const acceptedFriendUidsKey = useMemo(() => {
    if (!user) return '';
    return friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => (f.requesterUid === user.uid ? f.recipientUid : f.requesterUid))
      .filter((id) => id && id !== user.uid)
      .sort()
      .join(',');
  }, [user, friendships]);

  useEffect(() => {
    if (!user || userDocsReadyUid !== user.uid || !acceptedFriendUidsKey) {
      setFriendProfilesByUid({});
      return;
    }
    if (isInLiveOnlineMatch) {
      return;
    }
    const uids = acceptedFriendUidsKey.split(',').filter(Boolean);
    return subscribeFriendProfiles(uids, (map) => {
      setFriendProfilesByUid(map);
      setPresenceNowMs(Date.now());
    });
  }, [user, userDocsReadyUid, acceptedFriendUidsKey, isInLiveOnlineMatch]);

  useEffect(() => {
    if (activeTab === 'friends' || activeTab === 'lobby') {
      setPresenceNowMs(Date.now());
    }
  }, [activeTab]);

  // Global Real-Time Friend Presence Heartbeat (online / in_match / offline)
  // Uses a 60s heartbeat (quota-friendly) paired with a 3-minute freshness window and a 12s
  // background grace delay so brief WhatsApp shares or notification checks never flicker you offline.
  const desiredPresenceStatus =
    activeTab === 'play' && (activeRoom?.status === 'playing' || Boolean(offlineMatch))
      ? 'in_match'
      : 'online';

  useEffect(() => {
    if (!user || userDocsReadyUid !== user.uid || !networkOnline) return;
    const uid = user.uid;
    let offlineGraceTimer: ReturnType<typeof setTimeout> | null = null;

    const clearOfflineGrace = () => {
      if (offlineGraceTimer) {
        clearTimeout(offlineGraceTimer);
        offlineGraceTimer = null;
      }
    };

    const sendOnlineHeartbeat = () => {
      clearOfflineGrace();
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      // Preserve minimal network bandwidth for live turn writes when inside an active match on poor signal
      if (
        activeTabRef.current === 'play' &&
        activeRoomRef.current?.status === 'playing' &&
        networkQualityRef.current !== 'good'
      ) {
        return;
      }
      updateUserPresence(uid, desiredPresenceStatus);
      setPresenceNowMs(Date.now());
    };

    const sendOfflineMarkNow = () => {
      clearOfflineGrace();
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      updateUserPresence(uid, 'offline');
    };

    const scheduleOfflineMark = () => {
      clearOfflineGrace();
      offlineGraceTimer = setTimeout(() => {
        offlineGraceTimer = null;
        if (typeof document !== 'undefined' && !document.hidden) return;
        sendOfflineMarkNow();
      }, 12_000);
    };

    sendOnlineHeartbeat();
    const interval = setInterval(sendOnlineHeartbeat, 60_000);

    const handleVisibility = () => {
      if (document.hidden) {
        scheduleOfflineMark();
      } else {
        sendOnlineHeartbeat();
      }
    };
    const handleFocus = () => {
      sendOnlineHeartbeat();
    };
    const handleUnload = () => {
      sendOfflineMarkNow();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    let capacitorPresenceHandle: { remove: () => Promise<void> } | null = null;
    if (isCapacitorNativeApp()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          sendOnlineHeartbeat();
        } else {
          scheduleOfflineMark();
        }
      })
        .then((handle) => {
          capacitorPresenceHandle = handle;
        })
        .catch(() => {});
    }

    return () => {
      clearOfflineGrace();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
      capacitorPresenceHandle?.remove().catch(() => {});
    };
  }, [user, userDocsReadyUid, networkOnline, desiredPresenceStatus]);

  // Track browser/mobile network connectivity, signal quality, & automatic reconnection
  useEffect(() => {
    const handleOnline = () => setNetworkOnline(true);
    const handleOffline = () => setNetworkOnline(false);
    const unsubQuality = subscribeNetworkQuality((q) => {
      setNetworkQuality(q);
      if (q === 'offline') {
        setNetworkOnline(false);
      } else if (typeof navigator !== 'undefined' && navigator.onLine) {
        setNetworkOnline(true);
      }
    });

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      unsubQuality();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const wasOnline = prevNetworkOnlineRef.current;
    prevNetworkOnlineRef.current = networkOnline;
    if (wasOnline === networkOnline) return;

    if (!networkOnline) {
      if (activeRoomRef.current?.status === 'playing') {
        showToast('Network lost — Auto-Play will cover your turns until you reconnect.', 'error');
      }
      return;
    }

    // Recovered from network drop
    setReconnecting(true);
    reconnectFirestore()
      .then(() => testConnection())
      .catch(() => {});
    const clearTimer = setTimeout(() => setReconnecting(false), 1800);
    const currentRoom = activeRoomRef.current;
    if (user && currentRoom && currentRoom.status === 'playing' && activeTabRef.current === 'play') {
      // Refresh presence timestamp without overwriting autoPlay — if Auto-Play was enabled
      // manually or during the disconnect, it stays ON until the player explicitly taps Take Control.
      updateRoomSeatPresence(
        currentRoom.id,
        user.uid,
        { lastSeenMs: Date.now() },
        `${profileDisplayNameRef.current} reconnected!`
      ).catch(() => {});
      showToast(`Back online! Resumed live table ${currentRoom.roomCode}.`, 'success');
    } else if (user) {
      showToast('Back online! Cloud sync restored.', 'success');
    }
    return () => clearTimeout(clearTimer);
  }, [networkOnline, user, showToast]);

  // Load persisted pinned active room IDs for this signed-in player
  useEffect(() => {
    if (!user) return;
    try {
      const storedList = localStorage.getItem(`${LAST_ACTIVE_ROOM_KEY}_${user.uid}`);
      const legacySingle = localStorage.getItem(LAST_ACTIVE_ROOM_KEY);
      const parsed: string[] = [];
      if (storedList) {
        const arr = JSON.parse(storedList);
        if (Array.isArray(arr)) {
          for (const item of arr) {
            if (typeof item === 'string' && item.trim()) parsed.push(item.trim());
          }
        }
      }
      if (legacySingle && legacySingle.trim() && !parsed.includes(legacySingle.trim())) {
        parsed.push(legacySingle.trim());
      }
      if (parsed.length > 0) {
        persistPinnedRoomIds(user.uid, parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, [user, persistPinnedRoomIds]);

  // Direct per-room real-time listeners for pinned active rooms (deduplicated against activeRoomId)
  useEffect(() => {
    const backgroundPinnedIds = pinnedRoomIds.filter((id) => id && id !== activeRoomId);
    if (!user || backgroundPinnedIds.length === 0) return;
    let cancelled = false;
    const unsubs = backgroundPinnedIds.map((roomId) =>
      subscribeRoom(roomId, (room) => {
        if (forfeitingRoomIdsRef.current.has(roomId)) {
          unpinActiveRoomId(user.uid, roomId);
          return;
        }
        if (!room) {
          verifyRoomExistsOnServer(roomId)
            .then((exists) => {
              if (!cancelled && !exists) {
                unpinActiveRoomId(user.uid, roomId);
              }
            })
            .catch(() => {});
          return;
        }
        if (!isRoomActiveForUser(room, user.uid)) {
          unpinActiveRoomId(user.uid, roomId);
          return;
        }
        setPinnedRoomDocs((prev) => ({ ...prev, [roomId]: room }));
        if (
          activeTabRef.current !== 'play' &&
          room.status === 'playing' &&
          isRoomBlockingNewMatch(room, user.uid) &&
          !notifiedActiveRoomIdsRef.current.has(room.id)
        ) {
          notifiedActiveRoomIdsRef.current.add(room.id);
          showToast(
            `Live match running in table ${room.roomCode} (Auto-Play active)! Tap Rejoin anytime.`,
            'info'
          );
        }
      })
    );
    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [user, pinnedRoomIds, activeRoomId, unpinActiveRoomId, showToast]);

  // Self-Healing Single-Active-Match Reconciler:
  // If more than 1 active room is ever detected (e.g. legacy matches or multi-device play),
  // keep ONLY the primary room (activeRoomId or newest live match) and forfeit all older duplicates immediately.
  useEffect(() => {
    if (!user || rawActiveRooms.length <= 1) return;
    const primary = rawActiveRooms[0];
    const duplicates = rawActiveRooms
      .slice(1)
      .filter((r) => !forfeitingRoomIdsRef.current.has(r.id));
    if (duplicates.length === 0) return;

    const dupIds = new Set(duplicates.map((r) => r.id));
    for (const id of dupIds) {
      forfeitingRoomIdsRef.current.add(id);
      unpinActiveRoomId(user.uid, id);
    }
    setSubscribedActiveRooms((prev) => prev.filter((r) => !dupIds.has(r.id)));
    if (primary) {
      replacePinnedActiveRoomId(user.uid, primary.id);
    }
    const uid = user.uid;
    const displayName = profileDisplayNameRef.current || 'Player';
    Promise.allSettled(
      duplicates.map((dup) => forfeitActiveRoomDoc(dup, uid, displayName))
    ).catch(() => {});
  }, [user, rawActiveRooms, unpinActiveRoomId, replacePinnedActiveRoomId]);

  // Keep activeRoomId pinned whenever the player enters a live/waiting table; only unpin when finished
  useEffect(() => {
    if (!user || !activeRoomId) return;
    if (activeRoom && activeRoom.id === activeRoomId) {
      if (activeRoom.status === 'finished') {
        unpinActiveRoomId(user.uid, activeRoomId);
        setSubscribedActiveRooms((prev) => prev.filter((r) => r.id !== activeRoomId));
        if (blockingActiveRoomRef.current?.id === activeRoomId) {
          blockingActiveRoomRef.current = null;
        }
      } else if (isRoomActiveForUser(activeRoom, user.uid)) {
        pinActiveRoomId(user.uid, activeRoomId);
        setPinnedRoomDocs((prev) => ({ ...prev, [activeRoomId]: activeRoom }));
      }
    } else {
      pinActiveRoomId(user.uid, activeRoomId);
    }
  }, [user, activeRoomId, activeRoom, pinActiveRoomId, unpinActiveRoomId]);

  // Real-time Active Room subscription (with server-existence verification & stall/resume resync)
  useEffect(() => {
    if (!user || !activeRoomId) {
      setActiveRoom(null);
      setRoomMessages([]);
      return;
    }
    let cancelled = false;
    let receivedSnapshot = false;

    const applyIncomingRoomSnapshot = (incoming: RoomDoc, onlyIfChanged: boolean) => {
      let effectiveIncoming = incoming;
      const pendingControl = pendingControlReclaimRef.current;
      if (pendingControl && pendingControl.roomId === incoming.id) {
        if (Date.now() > pendingControl.expiresAtMs || incoming.status !== 'playing') {
          pendingControlReclaimRef.current = null;
        } else {
          const incomingMySeat = incoming.seats.find((s) => !s.isBot && s.uid === user.uid);
          if (
            !incomingMySeat ||
            incomingMySeat.forfeited ||
            Boolean(incomingMySeat.autoPlay) === pendingControl.enabled
          ) {
            pendingControlReclaimRef.current = null;
          } else if ((incomingMySeat.lastSeenMs || 0) < pendingControl.stampedAtMs) {
            // Preserve our in-flight Take Control / Auto-Play toggle while allowing all board/turn updates through
            effectiveIncoming = {
              ...incoming,
              seats: incoming.seats.map((seat) =>
                !seat.isBot && seat.uid === user.uid && !seat.forfeited
                  ? {
                      ...seat,
                      autoPlay: pendingControl.enabled,
                      away: pendingControl.enabled,
                      lastSeenMs: Math.max(seat.lastSeenMs || 0, pendingControl.stampedAtMs),
                      ...(pendingControl.enabled
                        ? {}
                        : { missedTurns: 0, timedOutCurrentTurn: false }),
                    }
                  : seat
              ),
            };
          }
        }
      }

      setActiveRoom((cur) => {
        const pending = pendingOptimisticTurnRef.current;
        if (pending && pending.roomId === effectiveIncoming.id) {
          if (Date.now() > pending.expiresAtMs) {
            pendingOptimisticTurnRef.current = null;
          } else {
            const incomingFxKey =
              effectiveIncoming.noMercyState?.lastFx?.id != null
                ? String(effectiveIncoming.noMercyState.lastFx.id)
                : null;
            const pendingFxNum = pending.lastFxId ? Number(pending.lastFxId) : NaN;
            const incomingFxNum = incomingFxKey ? Number(incomingFxKey) : NaN;
            const incomingPredatesOptimisticPower =
              Boolean(pending.lastFxId) &&
              effectiveIncoming.turnCount === pending.turnCount &&
              effectiveIncoming.turnPhase === pending.turnPhase &&
              incomingFxKey !== pending.lastFxId &&
              (!incomingFxKey ||
                (Number.isFinite(pendingFxNum) &&
                  (!Number.isFinite(incomingFxNum) || incomingFxNum < pendingFxNum)));

            const incomingIsOlderThanOptimistic =
              effectiveIncoming.status === 'playing' &&
              (effectiveIncoming.turnCount < pending.turnCount ||
                (effectiveIncoming.turnCount === pending.turnCount &&
                  pending.turnPhase === 'move' &&
                  effectiveIncoming.turnPhase === 'roll') ||
                incomingPredatesOptimisticPower);
            if (incomingIsOlderThanOptimistic && cur && cur.id === effectiveIncoming.id) {
              // Ignore stale intermediate heartbeat snapshots while our local turn or power cast is in flight
              // so the board never rubber-bands backwards or replays a duplicate power animation / dice roll.
              return cur;
            }
            // Server caught up to or passed our optimistic turn — release guard
            pendingOptimisticTurnRef.current = null;
          }
        }

        if (!cur || cur.id !== effectiveIncoming.id) return effectiveIncoming;
        if (!onlyIfChanged) return effectiveIncoming;

        const seatsChanged =
          effectiveIncoming.seats.length !== cur.seats.length ||
          effectiveIncoming.seats.some((s, i) => {
            const c = cur.seats[i];
            return (
              !c ||
              s.uid !== c.uid ||
              s.autoPlay !== c.autoPlay ||
              s.away !== c.away ||
              s.forfeited !== c.forfeited ||
              s.finishRank !== c.finishRank
            );
          });

        const incomingFxSig =
          effectiveIncoming.noMercyState?.lastFx?.id != null
            ? String(effectiveIncoming.noMercyState.lastFx.id)
            : '';
        const curFxSig =
          cur.noMercyState?.lastFx?.id != null ? String(cur.noMercyState.lastFx.id) : '';

        const hasMeaningfulChange =
          effectiveIncoming.status !== cur.status ||
          effectiveIncoming.turnCount !== cur.turnCount ||
          effectiveIncoming.turnPhase !== cur.turnPhase ||
          effectiveIncoming.diceValue !== cur.diceValue ||
          effectiveIncoming.turnIndex !== cur.turnIndex ||
          effectiveIncoming.lastActionText !== cur.lastActionText ||
          incomingFxSig !== curFxSig ||
          seatsChanged ||
          (effectiveIncoming.updatedAtMs || 0) > (cur.updatedAtMs || 0);

        return hasMeaningfulChange ? effectiveIncoming : cur;
      });
    };

    const pullFreshIfNeeded = () => {
      if (cancelled || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      fetchFreshRoomDoc(activeRoomId)
        .then((fresh) => {
          if (cancelled) return;
          if (fresh) {
            receivedSnapshot = true;
            lastServerRoomSyncMsRef.current = Date.now();
            applyIncomingRoomSnapshot(fresh, true);
            if (isRoomActiveForUser(fresh, user.uid)) {
              setPinnedRoomDocs((prev) => ({ ...prev, [activeRoomId]: fresh }));
            }
          }
        })
        .catch(() => {});
    };

    const unsub = subscribeRoom(activeRoomId, (room) => {
      if (cancelled) return;
      if (room) {
        receivedSnapshot = true;
        lastServerRoomSyncMsRef.current = Date.now();
        applyIncomingRoomSnapshot(room, false);
        if (isRoomActiveForUser(room, user.uid)) {
          setPinnedRoomDocs((prev) => ({ ...prev, [activeRoomId]: room }));
        }
        return;
      }
      verifyRoomExistsOnServer(activeRoomId)
        .then((exists) => {
          if (cancelled || exists) return;
          setActiveRoom(null);
          setActiveRoomId(null);
          unpinActiveRoomId(user.uid, activeRoomId);
        })
        .catch(() => {});
    });

    // If the real-time stream is slow on initial join/load, pull directly from server so the player never stalls
    const initialStallTimer = setTimeout(() => {
      if (!receivedSnapshot || !activeRoomRef.current || activeRoomRef.current.id !== activeRoomId) {
        reconnectFirestore().catch(() => {});
        pullFreshIfNeeded();
      }
    }, 3200);

    // Silent half-open stream watchdog for minimal/flaky cellular networks:
    // If a live stream goes silently quiet (no push & no error callback), gently verify fresh server state.
    const silentStreamWatchdog = setInterval(() => {
      if (cancelled || activeTabRef.current !== 'play') return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const cur = activeRoomRef.current;
      if (!cur || cur.id !== activeRoomId || cur.status === 'finished') return;

      const quietMs = Date.now() - lastServerRoomSyncMsRef.current;
      const isPoorNet = networkQualityRef.current !== 'good';
      const currentTurnSeat = cur.seats?.[cur.turnIndex];
      const waitingOnOtherOrLobby =
        cur.status === 'waiting' ||
        !currentTurnSeat ||
        currentTurnSeat.uid !== user.uid ||
        Boolean(currentTurnSeat.autoPlay);

      const thresholdMs = isPoorNet ? 9500 : waitingOnOtherOrLobby ? 16_500 : 28_000;
      if (quietMs >= thresholdMs) {
        lastServerRoomSyncMsRef.current = Date.now();
        if (isPoorNet) {
          reconnectFirestore().catch(() => {});
        }
        pullFreshIfNeeded();
      }
    }, 6000);

    // On mobile wake-up or network reconnect, pull fresh room state immediately so gameplay catches up
    const handleForegroundSync = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      reconnectFirestore().catch(() => {});
      pullFreshIfNeeded();
    };
    document.addEventListener('visibilitychange', handleForegroundSync);
    window.addEventListener('online', handleForegroundSync);

    let capacitorRoomSyncHandle: { remove: () => Promise<void> } | null = null;
    if (isCapacitorNativeApp()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          handleForegroundSync();
        }
      })
        .then((h) => {
          capacitorRoomSyncHandle = h;
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
      clearTimeout(initialStallTimer);
      clearInterval(silentStreamWatchdog);
      document.removeEventListener('visibilitychange', handleForegroundSync);
      window.removeEventListener('online', handleForegroundSync);
      capacitorRoomSyncHandle?.remove().catch(() => {});
      unsub();
    };
  }, [user, activeRoomId, unpinActiveRoomId]);

  // Waiting-room host heartbeat (every 20s) + instant refresh when returning from WhatsApp/other apps.
  // IMPORTANT: Never delete the waiting room on beforeunload/pagehide — switching apps to share an
  // invite on WhatsApp or Android WebView suspension must keep the table alive until explicitly exited.
  useEffect(() => {
    if (!user || !activeRoom || activeRoom.status !== 'waiting' || activeRoom.hostUid !== user.uid) {
      return;
    }
    const roomId = activeRoom.id;
    const pulseWaitingRoom = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      touchWaitingRoomHeartbeat(roomId);
    };

    pulseWaitingRoom();
    const interval = setInterval(pulseWaitingRoom, 20_000);

    const handleResume = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      reconnectFirestore().catch(() => {});
      pulseWaitingRoom();
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);

    let capacitorWaitingHandle: { remove: () => Promise<void> } | null = null;
    if (isCapacitorNativeApp()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          reconnectFirestore().catch(() => {});
          pulseWaitingRoom();
        }
      })
        .then((handle) => {
          capacitorWaitingHandle = handle;
        })
        .catch(() => {});
    }

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      capacitorWaitingHandle?.remove().catch(() => {});
    };
  }, [user, activeRoom?.id, activeRoom?.status, activeRoom?.hostUid]);

  // Playing-room seat presence heartbeat + mobile background auto-play handover.
  // Once Auto-Play is ON (via manual toggle, 2 missed turns, or >25s backgrounding),
  // it stays ON until the player explicitly taps Take Control / AUTO / Dice / Rejoin —
  // heartbeats and window focus NEVER turn Auto-Play off automatically.
  useEffect(() => {
    if (!user || !activeRoom || activeRoom.status !== 'playing' || activeTab !== 'play') {
      return;
    }
    const roomId = activeRoom.id;
    const uid = user.uid;

    const PLAYING_BG_AUTOPLAY_GRACE_MS = 25_000;
    let backgroundGraceTimer: ReturnType<typeof setTimeout> | null = null;
    let appBackgrounded = typeof document !== 'undefined' ? document.hidden : false;
    let disposed = false;

    const cancelBackgroundGrace = () => {
      if (backgroundGraceTimer) {
        clearTimeout(backgroundGraceTimer);
        backgroundGraceTimer = null;
      }
    };

    const isSeatCompletedOrDone = () => {
      const latestRoom = activeRoomRef.current;
      const mySeatNow = latestRoom?.seats.find((s) => !s.isBot && s.uid === uid);
      const elim = latestRoom?.noMercy?.enabled ? latestRoom.noMercyState?.eliminated : undefined;
      return Boolean(
        mySeatNow &&
          latestRoom &&
          (isSeatFinished(mySeatNow, latestRoom.tokens) ||
            Boolean(elim?.[mySeatNow.color]) ||
            shouldMatchBeCompleted(latestRoom.seats, latestRoom.tokens, elim))
      );
    };

    let lastHeartbeatSentAt = 0;

    const sendHeartbeat = (force = false) => {
      if (disposed) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (appBackgrounded) return;
      const latestRoom = activeRoomRef.current;
      const mySeatNow = latestRoom?.seats.find((s) => !s.isBot && s.uid === uid);

      // Keep heartbeat lightweight on poor networks (turns also refresh lastSeenMs)
      const minGapMs = networkQualityRef.current === 'good' ? 35_000 : 60_000;
      if (!force && Date.now() - lastHeartbeatSentAt < minGapMs) {
        return;
      }
      lastHeartbeatSentAt = Date.now();

      // Only refresh lastSeenMs (never flip autoPlay/away off automatically while Auto-Play is active)
      if (mySeatNow?.autoPlay) {
        updateRoomSeatPresence(roomId, uid, { lastSeenMs: Date.now() }).catch(() => {});
        return;
      }

      updateRoomSeatPresence(roomId, uid, { away: false, lastSeenMs: Date.now() }).catch(() => {});
    };

    sendHeartbeat(true);
    const interval = setInterval(() => sendHeartbeat(false), 35_000);

    const commitBackgrounded = () => {
      backgroundGraceTimer = null;
      if (disposed) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (!appBackgrounded && (typeof document === 'undefined' || !document.hidden)) return;
      if (isSeatCompletedOrDone()) return;
      const mySeatNow = activeRoomRef.current?.seats.find((s) => !s.isBot && s.uid === uid);
      if (mySeatNow?.autoPlay && mySeatNow?.away) return;
      updateRoomSeatPresence(
        roomId,
        uid,
        { away: true, autoPlay: true },
        `${profileDisplayNameRef.current} stepped away — Auto-Play active.`
      ).catch(() => {});
    };

    // Wait a full 25 seconds of continuous backgrounding before handing over to Auto-Play so notification shades,
    // WhatsApp replies, share sheets, permission dialogs, or brief OS overlays NEVER flip Auto-Play ON randomly.
    const scheduleBackgrounded = () => {
      appBackgrounded = true;
      if (disposed || isSeatCompletedOrDone()) return;
      if (backgroundGraceTimer) return;
      backgroundGraceTimer = setTimeout(commitBackgrounded, PLAYING_BG_AUTOPLAY_GRACE_MS);
    };

    const markForegrounded = () => {
      appBackgrounded = false;
      cancelBackgroundGrace();
      if (disposed) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      reconnectFirestore().catch(() => {});

      const latestRoom = activeRoomRef.current;
      const mySeatNow = latestRoom?.seats.find((s) => !s.isBot && s.uid === uid);
      // Keep Auto-Play ON if it is already active — player taps Take Control / AUTO / Dice when ready
      const updates = mySeatNow?.autoPlay
        ? { lastSeenMs: Date.now() }
        : { away: false, lastSeenMs: Date.now() };
      updateRoomSeatPresence(roomId, uid, updates).catch(() => {});
    };

    const handleUserActivity = () => {
      if (appBackgrounded || backgroundGraceTimer) {
        appBackgrounded = false;
        cancelBackgroundGrace();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        scheduleBackgrounded();
      } else {
        setNetworkOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
        markForegrounded();
      }
    };

    const handleWindowFocus = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      markForegrounded();
    };

    const handlePageHide = () => {
      scheduleBackgrounded();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pointerdown', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity, { passive: true });

    let capacitorHandle: { remove: () => Promise<void> } | null = null;
    if (isCapacitorNativeApp()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) {
          scheduleBackgrounded();
        } else {
          setNetworkOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
          markForegrounded();
        }
      })
        .then((handle) => {
          capacitorHandle = handle;
        })
        .catch(() => {});
    }

    return () => {
      disposed = true;
      cancelBackgroundGrace();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pointerdown', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      capacitorHandle?.remove().catch(() => {});
    };
  }, [user, activeRoom?.id, activeRoom?.status, activeTab]);

  const awayPlayingRooms = useMemo(() => {
    if (!user || !networkOnline || myActiveRooms.length === 0) return [];
    return myActiveRooms.filter((room) => {
      if (room.status !== 'playing') return false;
      if (forfeitingRoomIdsRef.current.has(room.id)) return false;
      const isViewingThisRoom = activeTab === 'play' && activeRoomId === room.id;
      if (isViewingThisRoom) return false;
      const mySeat = room.seats.find((s) => !s.isBot && s.uid === user.uid);
      return Boolean(mySeat && !mySeat.forfeited);
    });
  }, [user, networkOnline, myActiveRooms, activeTab, activeRoomId]);

  const awayPlayingRoomsRef = React.useRef<RoomDoc[]>([]);
  awayPlayingRoomsRef.current = awayPlayingRooms;

  const awayPlayingRoomsKey = useMemo(() => {
    if (!user || awayPlayingRooms.length === 0) return '';
    return awayPlayingRooms
      .map((room) => {
        const currentSeat = room.seats[room.turnIndex] || room.seats[0];
        if (!currentSeat) return `${room.id}:none`;
        const mySeat = room.seats.find((s) => !s.isBot && s.uid === user.uid);
        const mySeatAwayOrAuto = Boolean(mySeat?.autoPlay || mySeat?.away);
        const otherHumanActivelyInRoom = room.seats.some(
          (s) => !s.isBot && s.uid !== user.uid && !s.away && !s.autoPlay && !s.forfeited
        );
        return [
          room.id,
          room.turnCount,
          room.turnIndex,
          room.turnPhase,
          room.diceValue,
          currentSeat.uid,
          currentSeat.isBot ? 'B' : 'H',
          currentSeat.autoPlay ? '1' : '0',
          currentSeat.away ? '1' : '0',
          currentSeat.timedOutCurrentTurn ? '1' : '0',
          mySeatAwayOrAuto ? '1' : '0',
          otherHumanActivelyInRoom ? '1' : '0',
        ].join(':');
      })
      .join('|');
  }, [user, awayPlayingRooms]);

  // Background Online Auto-Play Keeper:
  // If the player stepped out of an active online match (autoPlay/away) and stayed online on Home/other tabs,
  // keep the match progressing seamlessly until they tap Rejoin (even if no other human is inside the room).
  // IMPORTANT: Never hijack an active manual seat (including our own on another open tab/device!) and never use
  // cross-device lastSeenMs wall-clock comparisons to steal a live human turn.
  useEffect(() => {
    if (!user || !networkOnline || !awayPlayingRoomsKey) return;

    const currentAwayRooms = awayPlayingRoomsRef.current;
    if (currentAwayRooms.length === 0) return;

    const timers: ReturnType<typeof setTimeout>[] = [];

    for (const roomSnapshot of currentAwayRooms) {
      const currentSeatSnap = roomSnapshot.seats[roomSnapshot.turnIndex] || roomSnapshot.seats[0];
      if (!currentSeatSnap) continue;

      const elimSnap = roomSnapshot.noMercy?.enabled ? roomSnapshot.noMercyState?.eliminated : undefined;
      const matchAlreadyDoneSnap = shouldMatchBeCompleted(
        roomSnapshot.seats,
        roomSnapshot.tokens,
        elimSnap
      );
      const currentAlreadyFinishedSnap =
        isSeatFinished(currentSeatSnap, roomSnapshot.tokens) ||
        Boolean(elimSnap?.[currentSeatSnap.color]);
      const mySeatSnap = roomSnapshot.seats.find((s) => !s.isBot && s.uid === user.uid);
      const mySeatAwayOrAuto = Boolean(mySeatSnap?.autoPlay || mySeatSnap?.away);

      // Only treat the active seat as immediately auto-eligible if it is genuinely a bot, finished,
      // timed-out mid-move, or explicitly marked autoPlay/away in Firestore — NEVER hijack a manual
      // seat just because another tab/device for the same user happens to be sitting on Home/Lobby!
      const isImmediateAutoEligible =
        matchAlreadyDoneSnap ||
        currentAlreadyFinishedSnap ||
        currentSeatSnap.isBot ||
        Boolean(currentSeatSnap.autoPlay) ||
        Boolean(currentSeatSnap.away) ||
        Boolean(currentSeatSnap.timedOutCurrentTurn);

      // If any human (including ourselves on another open tab/device!) is actively in the room
      // with autoPlay/away OFF, yield so that active MatchArena drives turns & animations first.
      const anyHumanActivelyInRoom =
        !mySeatAwayOrAuto ||
        roomSnapshot.seats.some(
          (s) => !s.isBot && s.uid !== user.uid && !s.away && !s.autoPlay && !s.forfeited
        );

      // If it is an active present human's turn, NEVER hijack it quickly from the background:
      // give them a 26s local stall window (safely above the 15s/19s active turn clock) so active table drivers act first!
      const delayMs = !isImmediateAutoEligible
        ? 26_000
        : anyHumanActivelyInRoom
          ? 8500
          : roomSnapshot.hostUid === user.uid
            ? 1500
            : 3200;

      const targetRoomId = roomSnapshot.id;
      const snapExpectedState: ExpectedTurnState = {
        turnCount: roomSnapshot.turnCount,
        turnIndex: roomSnapshot.turnIndex,
        turnPhase: roomSnapshot.turnPhase,
        diceValue: roomSnapshot.diceValue,
      };
      const timer = setTimeout(async () => {
        if (forfeitingRoomIdsRef.current.has(targetRoomId)) return;
        if (bgAutoPlayBusyRef.current.has(targetRoomId)) return;
        if (activeTabRef.current === 'play' && activeRoomRef.current?.id === targetRoomId) return;

        const room = awayPlayingRoomsRef.current.find((r) => r.id === targetRoomId);
        if (!room || room.status !== 'playing') return;
        if (
          room.turnCount !== snapExpectedState.turnCount ||
          room.turnIndex !== snapExpectedState.turnIndex ||
          room.turnPhase !== snapExpectedState.turnPhase ||
          room.diceValue !== snapExpectedState.diceValue
        ) {
          return;
        }
        const currentSeat = room.seats[room.turnIndex] || room.seats[0];
        if (!currentSeat) return;

        bgAutoPlayBusyRef.current.add(room.id);

        try {
          const activeColors = room.seats.map((s) => s.color);
          const preservedWinnerColor = room.winnerColor || '';
          const preservedWinnerUid = room.winnerUid || '';
          const isNoMercy = Boolean(room.noMercy?.enabled && room.noMercyState);
          const nmState = room.noMercyState;
          const eliminatedNow = isNoMercy ? nmState?.eliminated : undefined;
          const isTeamMode = isEffectiveTeamMatch(room.seats, room.teamMode);
          const controlColor = getEffectiveControlColor(
            room.tokens,
            room.seats,
            currentSeat.color,
            isTeamMode,
            eliminatedNow
          );
          const currentNotContending = !isSeatContending(
            currentSeat,
            room.tokens,
            eliminatedNow,
            room.seats,
            isTeamMode
          );

          const finalizeBackgroundRoom = async (
            seatsArg: RoomSeat[],
            tokensArg: TokenPositions,
            nmArg: NoMercyRoomState | undefined,
            actionText: string,
            preferredChampion?: RoomSeat
          ) => {
            const finalized = finalizeMatchStandings({
              seats: seatsArg,
              tokens: tokensArg,
              eliminatedColors: isNoMercy ? nmArg?.eliminated : undefined,
              scores: isNoMercy ? nmArg?.scores : undefined,
              existingWinnerColor: isTeamMode ? '' : preservedWinnerColor,
              existingWinnerUid: isTeamMode ? '' : preservedWinnerUid,
              preferredChampion,
              teamMode: isTeamMode,
            });
            await updateMultiplayerTurn(room.id, {
              seats: finalized.finalSeats,
              tokens: tokensArg,
              turnIndex: room.turnIndex,
              diceValue: 0,
              turnPhase: 'roll',
              consecutiveSixes: 0,
              status: 'finished',
              winnerColor: finalized.winnerColor,
              winnerUid: finalized.winnerUid,
              lastActionText: actionText,
              turnCount: room.turnCount + 1,
              ...(nmArg ? { noMercyState: nmArg } : {}),
              expectedState: snapExpectedState,
            });
          };

          // Fallback guard: if match already has <= 1 contending seat or 0 contending humans, finalize immediately
          if (shouldMatchBeCompleted(room.seats, room.tokens, eliminatedNow, isTeamMode)) {
            await finalizeBackgroundRoom(
              room.seats,
              room.tokens,
              nmState,
              'Match complete!'
            );
            return;
          }

          const pickNextIndex = (seatsArg: RoomSeat[], tokensArg: TokenPositions, stateArg?: NoMercyRoomState) =>
            isNoMercy
              ? findNextNoMercyTurnIndex(seatsArg, tokensArg, stateArg || nmState, room.turnIndex, isTeamMode)
              : findNextActiveTurnIndex(seatsArg, tokensArg, room.turnIndex, eliminatedNow, isTeamMode);

          if (currentNotContending || (isNoMercy && nmState?.eliminated?.[currentSeat.color])) {
            const nextIdx = pickNextIndex(room.seats, room.tokens);
            await updateMultiplayerTurn(room.id, {
              tokens: room.tokens,
              turnIndex: nextIdx,
              diceValue: 0,
              turnPhase: 'roll',
              consecutiveSixes: 0,
              status: 'playing',
              winnerColor: preservedWinnerColor,
              winnerUid: preservedWinnerUid,
              lastActionText: `${room.seats[nextIdx]?.name || 'Next player'}'s turn!`,
              turnCount: room.turnCount + 1,
              ...(nmState ? { noMercyState: nmState } : {}),
              expectedState: snapExpectedState,
            });
            return;
          }

          const isGraceMoveTimeout = room.turnPhase === 'move' && Boolean(currentSeat.timedOutCurrentTurn);
          const shouldEnablePersistentAuto =
            Boolean(currentSeat.autoPlay) ||
            Boolean(currentSeat.away) ||
            (!isGraceMoveTimeout && (currentSeat.missedTurns || 0) >= 1);
          const buildAutoSeatPatch = (enteringMovePhase: boolean): { seats: RoomSeat[]; changed: boolean } => {
            let changed = false;
            const mapped = room.seats.map((s) => {
              if (
                s.isBot ||
                s.uid !== currentSeat.uid ||
                (!isTeamMode && isSeatFinished(s, room.tokens))
              ) {
                return s;
              }
              if (isGraceMoveTimeout) {
                if (s.timedOutCurrentTurn) {
                  changed = true;
                  return { ...s, autoPlay: false, away: false, timedOutCurrentTurn: false };
                }
                return s;
              }
              if (!shouldEnablePersistentAuto) {
                // Honor 1-turn grace properly: mark timedOutCurrentTurn when entering 'move' phase so
                // the follow-up pawn move does NOT falsely count as a 2nd missed turn!
                changed = true;
                return {
                  ...s,
                  autoPlay: false,
                  away: false,
                  missedTurns: Math.max(1, (s.missedTurns || 0) + 1),
                  timedOutCurrentTurn: enteringMovePhase,
                };
              }
              if (!s.autoPlay || !s.away || s.timedOutCurrentTurn) {
                changed = true;
                return { ...s, autoPlay: true, away: true, timedOutCurrentTurn: false };
              }
              return s;
            });
            return { seats: changed ? mapped : room.seats, changed };
          };
          const actorLabel = currentSeat.isBot
            ? currentSeat.name
            : !shouldEnablePersistentAuto || isGraceMoveTimeout
              ? `${currentSeat.name} (Grace)`
              : `${currentSeat.name} (Auto)`;

          if (room.turnPhase === 'roll') {
            const rollSeatRes = buildAutoSeatPatch(false);
            let workingTokens = room.tokens;
            let workingNm = nmState ? cloneNoMercyState(nmState) : undefined;

            if (isNoMercy && room.noMercy && workingNm) {
              const storm = maybeTriggerSuddenDeathStorm(
                rollSeatRes.seats,
                workingTokens,
                workingNm,
                room.turnCount,
                Date.now(),
                isTeamMode
              );
              if (storm.triggered) {
                workingTokens = storm.nextTokens;
                workingNm = storm.nextNoMercy;
                if (
                  storm.survivorWinner ||
                  shouldMatchBeCompleted(rollSeatRes.seats, workingTokens, workingNm.eliminated, isTeamMode)
                ) {
                  await finalizeBackgroundRoom(
                    rollSeatRes.seats,
                    workingTokens,
                    workingNm,
                    storm.survivorWinner
                      ? `${storm.survivorWinner.name} survived the Storm!`
                      : `${storm.message || 'Sudden Death Storm ended the match!'}`,
                    storm.survivorWinner
                  );
                  return;
                }
              }

              maybeTriggerChaseLeaderPhase(rollSeatRes.seats, workingTokens, workingNm);

              if ((workingNm.frozenTurns[currentSeat.color] || 0) > 0) {
                workingNm.frozenTurns[currentSeat.color] = Math.max(
                  0,
                  workingNm.frozenTurns[currentSeat.color] - 1
                );
                decrementWallsOnTurnEnd(workingNm);
                const nextIdx = pickNextIndex(rollSeatRes.seats, workingTokens, workingNm);
                await updateMultiplayerTurn(room.id, {
                  ...(rollSeatRes.changed ? { seats: rollSeatRes.seats } : {}),
                  tokens: workingTokens,
                  turnIndex: nextIdx,
                  diceValue: 0,
                  turnPhase: 'roll',
                  consecutiveSixes: 0,
                  status: 'playing',
                  winnerColor: preservedWinnerColor,
                  winnerUid: preservedWinnerUid,
                  lastActionText: `${actorLabel} is FROZEN — thawed out!`,
                  turnCount: room.turnCount + 1,
                  noMercyState: workingNm,
                  expectedState: snapExpectedState,
                });
                return;
              }

              const botPower = chooseNoMercyBotAction(
                workingTokens,
                rollSeatRes.seats,
                workingNm,
                currentSeat.color,
                room.noMercy,
                isTeamMode,
                controlColor
              );
              if (botPower) {
                const powerRes = activateNoMercyPower({
                  tokens: workingTokens,
                  seats: rollSeatRes.seats,
                  config: room.noMercy,
                  noMercyState: workingNm,
                  actorColor: currentSeat.color,
                  actorName: actorLabel,
                  teamMode: isTeamMode,
                  ownColor: controlColor,
                  ...botPower,
                });
                if (powerRes.applied) {
                  if (
                    powerRes.survivorWinner ||
                    shouldMatchBeCompleted(
                      rollSeatRes.seats,
                      powerRes.nextTokens,
                      powerRes.nextNoMercy.eliminated,
                      isTeamMode
                    )
                  ) {
                    await finalizeBackgroundRoom(
                      rollSeatRes.seats,
                      powerRes.nextTokens,
                      powerRes.nextNoMercy,
                      powerRes.survivorWinner
                        ? `${powerRes.survivorWinner.name} is the LAST SURVIVOR!`
                        : `${powerRes.message} Match complete!`,
                      powerRes.survivorWinner
                    );
                    return;
                  }
                  await updateMultiplayerTurn(room.id, {
                    ...(rollSeatRes.changed ? { seats: rollSeatRes.seats } : {}),
                    tokens: powerRes.nextTokens,
                    turnIndex: room.turnIndex,
                    diceValue: 0,
                    turnPhase: 'roll',
                    consecutiveSixes: room.consecutiveSixes,
                    status: 'playing',
                    winnerColor: preservedWinnerColor,
                    winnerUid: preservedWinnerUid,
                    lastActionText: powerRes.message,
                    turnCount: room.turnCount,
                    noMercyState: powerRes.nextNoMercy,
                    expectedState: snapExpectedState,
                  });
                  return;
                }
              }
            }

            const hasLuckySixBg = Boolean(isNoMercy && workingNm?.luckySix?.[currentSeat.color]);
            if (workingNm) {
              expireStaleTrailGuardsForColor(workingNm, controlColor);
              if (hasLuckySixBg && workingNm.luckySix) {
                workingNm.luckySix[currentSeat.color] = false;
              }
            }
            const rolled = hasLuckySixBg
              ? 6
              : rollDiceWithPity(workingTokens, controlColor, currentSeat.dryRolls || 0);
            const nextSixes =
              rolled === 6
                ? hasLuckySixBg
                  ? Math.min(2, room.consecutiveSixes + 1)
                  : room.consecutiveSixes + 1
                : 0;
            const nitro = isNoMercy && workingNm ? workingNm.nitroBonus[currentSeat.color] || 0 : 0;
            const effectiveSteps = rolled + nitro;

            if (nextSixes >= 3 && !hasLuckySixBg) {
              const dryReset = updateSeatDryRolls(rollSeatRes.seats, currentSeat, 0);
              if (workingNm) {
                workingNm.nitroBonus[currentSeat.color] = 0;
                decrementTrailGuardsOnDryRoll(workingNm, controlColor);
                decrementWallsOnTurnEnd(workingNm);
              }
              const nextIdx = pickNextIndex(dryReset.seats, workingTokens, workingNm);
              await updateMultiplayerTurn(room.id, {
                ...(rollSeatRes.changed || dryReset.changed ? { seats: dryReset.seats } : {}),
                tokens: workingTokens,
                turnIndex: nextIdx,
                diceValue: 0,
                turnPhase: 'roll',
                consecutiveSixes: 0,
                status: 'playing',
                winnerColor: preservedWinnerColor,
                winnerUid: preservedWinnerUid,
                lastActionText: `${actorLabel} rolled three 6s — ${room.seats[nextIdx]?.name || 'Next player'}'s turn.`,
                turnCount: room.turnCount + 1,
                ...(workingNm ? { noMercyState: workingNm } : {}),
                expectedState: snapExpectedState,
              });
              return;
            }

            const legal = isNoMercy && workingNm
              ? getNoMercyMovableTokenIndices(
                  workingTokens,
                  controlColor,
                  effectiveSteps,
                  workingNm.walls,
                  rolled,
                  workingNm.trailGuards || [],
                  isTeamMode
                )
              : getMovableTokenIndices(workingTokens, controlColor, rolled);
            if (legal.length === 0) {
              const dryInc = updateSeatDryRolls(
                rollSeatRes.seats,
                currentSeat,
                (currentSeat.dryRolls || 0) + 1
              );
              if (workingNm) {
                workingNm.nitroBonus[currentSeat.color] = 0;
                decrementTrailGuardsOnDryRoll(workingNm, controlColor);
                decrementWallsOnTurnEnd(workingNm);
              }
              const nextIdx = pickNextIndex(dryInc.seats, workingTokens, workingNm);
              if (nextIdx === room.turnIndex || shouldMatchBeCompleted(dryInc.seats, workingTokens, workingNm?.eliminated, isTeamMode)) {
                await finalizeBackgroundRoom(
                  dryInc.seats,
                  workingTokens,
                  workingNm,
                  `${actorLabel} rolled ${rolled} (no move). Match complete!`
                );
                return;
              }
              await updateMultiplayerTurn(room.id, {
                ...(rollSeatRes.changed || dryInc.changed ? { seats: dryInc.seats } : {}),
                tokens: workingTokens,
                turnIndex: nextIdx,
                diceValue: 0,
                turnPhase: 'roll',
                consecutiveSixes: 0,
                status: 'playing',
                winnerColor: preservedWinnerColor,
                winnerUid: preservedWinnerUid,
                lastActionText: `${actorLabel} rolled ${rolled} (no move). ${room.seats[nextIdx]?.name || 'Next player'}'s turn!`,
                turnCount: room.turnCount + 1,
                ...(workingNm ? { noMercyState: workingNm } : {}),
                expectedState: snapExpectedState,
              });
              return;
            }

            const enterMoveSeatRes = buildAutoSeatPatch(true);
            const dryReset = updateSeatDryRolls(enterMoveSeatRes.seats, currentSeat, 0);
            await updateMultiplayerTurn(room.id, {
              ...(enterMoveSeatRes.changed || dryReset.changed ? { seats: dryReset.seats } : {}),
              tokens: workingTokens,
              turnIndex: room.turnIndex,
              diceValue: rolled,
              turnPhase: 'move',
              consecutiveSixes: nextSixes,
              status: 'playing',
              winnerColor: preservedWinnerColor,
              winnerUid: preservedWinnerUid,
              lastActionText: `${actorLabel} rolled ${rolled} — moving pawn...`,
              turnCount: room.turnCount,
              ...(workingNm ? { noMercyState: workingNm } : {}),
              expectedState: snapExpectedState,
            });
          } else {
            const moveSeatRes = buildAutoSeatPatch(false);
            const nitro = isNoMercy && nmState ? nmState.nitroBonus[currentSeat.color] || 0 : 0;
            const effectiveSteps = room.diceValue + nitro;
            const legalNow =
              isNoMercy && nmState
                ? getNoMercyMovableTokenIndices(
                    room.tokens,
                    controlColor,
                    effectiveSteps,
                    nmState.walls,
                    room.diceValue,
                    nmState.trailGuards || [],
                    isTeamMode
                  )
                : getMovableTokenIndices(room.tokens, controlColor, room.diceValue);
            let chosen =
              legalNow.length > 0
                ? chooseAiTokenMove(
                    room.tokens,
                    controlColor,
                    isNoMercy ? effectiveSteps : room.diceValue,
                    activeColors,
                    'tactical',
                    isTeamMode
                  )
                : -1;
            if (legalNow.length > 0 && !legalNow.includes(chosen)) {
              chosen = legalNow[0];
            }
            if (chosen < 0) {
              const nextNm = nmState ? cloneNoMercyState(nmState) : undefined;
              if (nextNm) {
                nextNm.nitroBonus[currentSeat.color] = 0;
                decrementTrailGuardsOnDryRoll(nextNm, controlColor);
                decrementWallsOnTurnEnd(nextNm);
              }
              const nextIdx = pickNextIndex(moveSeatRes.seats, room.tokens, nextNm);
              await updateMultiplayerTurn(room.id, {
                ...(moveSeatRes.changed ? { seats: moveSeatRes.seats } : {}),
                tokens: room.tokens,
                turnIndex: nextIdx,
                diceValue: 0,
                turnPhase: 'roll',
                consecutiveSixes: 0,
                status: 'playing',
                winnerColor: preservedWinnerColor,
                winnerUid: preservedWinnerUid,
                lastActionText: `${actorLabel} had no legal move — ${room.seats[nextIdx]?.name || 'Next player'}'s turn.`,
                turnCount: room.turnCount + 1,
                ...(nextNm ? { noMercyState: nextNm } : {}),
                expectedState: snapExpectedState,
              });
              return;
            }

            if (isNoMercy && room.noMercy && nmState) {
              const nmOutcome = resolveNoMercyTokenMove({
                tokens: room.tokens,
                seats: moveSeatRes.seats,
                config: room.noMercy,
                noMercyState: nmState,
                actorColor: currentSeat.color,
                actorName: actorLabel,
                tokenIndex: chosen,
                effectiveSteps,
                diceRolled: room.diceValue,
                teamMode: isTeamMode,
                movedColor: controlColor,
              });

              if (nmOutcome.survivorWinner) {
                await finalizeBackgroundRoom(
                  moveSeatRes.seats,
                  nmOutcome.nextTokens,
                  nmOutcome.nextNoMercy,
                  `${nmOutcome.survivorWinner.name} is the LAST SURVIVOR!`,
                  nmOutcome.survivorWinner
                );
                return;
              }

              const resolved = resolveSeatFinishState({
                seats: moveSeatRes.seats,
                nextTokens: nmOutcome.nextTokens,
                actorSeat: currentSeat,
                actorDisplayName: actorLabel,
                turnIndex: room.turnIndex,
                bonusTurn: nmOutcome.earnedBonusTurn,
                baseActionText: nmOutcome.message,
                existingWinnerColor: preservedWinnerColor,
                existingWinnerUid: preservedWinnerUid,
                actorUsedAutoPlay: !currentSeat.isBot && shouldEnablePersistentAuto,
                eliminatedColors: nmOutcome.nextNoMercy.eliminated,
                scores: nmOutcome.nextNoMercy.scores,
                teamMode: isTeamMode,
                movedColor: controlColor,
              });
              if (!nmOutcome.earnedBonusTurn && !resolved.matchCompleted) {
                decrementWallsOnTurnEnd(nmOutcome.nextNoMercy);
              }
              maybeTriggerChaseLeaderPhase(
                resolved.updatedSeats,
                nmOutcome.nextTokens,
                nmOutcome.nextNoMercy
              );
              const nextTurnIdx =
                nmOutcome.earnedBonusTurn && !resolved.actorJustFinished && !resolved.matchCompleted
                  ? room.turnIndex
                  : findNextNoMercyTurnIndex(resolved.updatedSeats, nmOutcome.nextTokens, nmOutcome.nextNoMercy, room.turnIndex, isTeamMode);

              await updateMultiplayerTurn(room.id, {
                ...(moveSeatRes.changed || resolved.seatsChanged ? { seats: resolved.updatedSeats } : {}),
                tokens: nmOutcome.nextTokens,
                turnIndex: nextTurnIdx,
                diceValue: 0,
                turnPhase: 'roll',
                consecutiveSixes:
                  nmOutcome.earnedBonusTurn && !resolved.actorJustFinished && !resolved.matchCompleted
                    ? room.consecutiveSixes
                    : 0,
                status: resolved.matchCompleted ? 'finished' : 'playing',
                winnerColor: resolved.winnerColor,
                winnerUid: resolved.winnerUid,
                lastActionText: resolved.actionText,
                turnCount: room.turnCount + 1,
                noMercyState: nmOutcome.nextNoMercy,
                expectedState: snapExpectedState,
              });
              return;
            }

            const outcome = applyTokenMove(
              room.tokens,
              controlColor,
              chosen,
              room.diceValue,
              actorLabel,
              activeColors,
              isTeamMode
            );

            const resolved = resolveSeatFinishState({
              seats: moveSeatRes.seats,
              nextTokens: outcome.nextTokens,
              actorSeat: currentSeat,
              actorDisplayName: actorLabel,
              turnIndex: room.turnIndex,
              bonusTurn: outcome.bonusTurn,
              baseActionText: outcome.actionText,
              existingWinnerColor: preservedWinnerColor,
              existingWinnerUid: preservedWinnerUid,
              actorUsedAutoPlay: !currentSeat.isBot && shouldEnablePersistentAuto,
              teamMode: isTeamMode,
              movedColor: controlColor,
            });

            const shouldPatchSeats = moveSeatRes.changed || resolved.seatsChanged;

            await updateMultiplayerTurn(room.id, {
              ...(shouldPatchSeats ? { seats: resolved.updatedSeats } : {}),
              tokens: outcome.nextTokens,
              turnIndex: resolved.nextTurnIndex,
              diceValue: 0,
              turnPhase: 'roll',
              consecutiveSixes:
                outcome.bonusTurn && !resolved.actorJustFinished && !resolved.matchCompleted
                  ? room.consecutiveSixes
                  : 0,
              status: resolved.matchCompleted ? 'finished' : 'playing',
              winnerColor: resolved.winnerColor,
              winnerUid: resolved.winnerUid,
              lastActionText: resolved.actionText,
              turnCount: room.turnCount + 1,
              expectedState: snapExpectedState,
            });
          }
        } catch {
          // Benign if another player moved first or network flickered
        } finally {
          bgAutoPlayBusyRef.current.delete(room.id);
        }
      }, delayMs);

      timers.push(timer);
    }

    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, [user, networkOnline, awayPlayingRoomsKey]);

  // Real-time Chat Messages subscription
  useEffect(() => {
    if (!user || !activeRoom) {
      setRoomMessages([]);
      return;
    }
    const unsub = subscribeRoomMessages(activeRoom, user.uid, (msgs) => {
      setRoomMessages(msgs);
    });
    return () => unsub();
  }, [user, activeRoom?.id, activeRoom?.visibility]);

  // Warm up native AdMob SDK, Firebase Analytics, pre-warm rewarded & interstitial ads, & inspect notification permission once on mount
  useEffect(() => {
    initAnalytics();
    initNativeAdMob();
    preloadNativeRewardedAd();
    preloadNativeRewardedInterstitialAd();
    preloadNativeInterstitialAd();
    getNotificationPermissionState()
      .then((perm) => setNotificationPermission(perm))
      .catch(() => {});

    let resumeListener: { remove: () => Promise<void> } | null = null;
    if (isCapacitorNativeApp()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          refreshNativeAdsOnResume();
        }
      })
        .then((handle) => {
          resumeListener = handle;
        })
        .catch(() => {});
    }
    return () => {
      if (resumeListener) {
        resumeListener.remove().catch(() => {});
      }
    };
  }, []);

  // Track active tab screen views in Google / Firebase Analytics
  useEffect(() => {
    trackScreenView(activeTab);
  }, [activeTab]);

  // Sync non-PII analytics user ID & tier properties
  useEffect(() => {
    if (!authReady) return;
    setAnalyticsUser(user?.uid || null, {
      league: profile.league,
      isGuest: !user,
    });
  }, [authReady, user, profile.league]);

  // Automatically create Android FCM channel & refresh token when permission is already granted
  useEffect(() => {
    syncPushIfAlreadyGranted({
      onToken: (token, platform) => {
        if (user) {
          savePushSubscriptionDoc(user.uid, {
            token,
            platform,
            enabled: true,
            roomInvites: notifPrefsRef.current.roomInvites,
            friendRequests: notifPrefsRef.current.friendRequests,
            dailyRewards: notifPrefsRef.current.dailyRewards,
          }).catch(() => {});
        }
      },
      onForegroundMessage: (title, body) => {
        tabletopAudio.playSafeStar();
        showToast(`${title}: ${body}`, 'info');
      },
      onNotificationTap: (targetTab) => {
        setActiveTab(targetTab);
      },
    }).catch(() => {});
  }, [user, showToast]);

  // Once-per-day alert when Daily Gift / Free Lucky Spin has reset (opt-in only)
  useEffect(() => {
    const today = getTodayDateString();
    if (
      notificationPrefs.enabled &&
      notificationPrefs.dailyRewards &&
      wallet.lastDailyClaimDate !== today &&
      shouldTriggerDailyResetAlert(today)
    ) {
      markDailyResetAlertShown(today);
      showDeviceNotificationAlert(
        'Daily Gift & Lucky Spin Ready!',
        'Claim your 7-Day Streak bonus and spin the Lucky Wheel in Ludo Crown.',
        `daily-reset-${today}`
      );
    }
  }, [notificationPrefs.enabled, notificationPrefs.dailyRewards, wallet.lastDailyClaimDate]);

  // Policy-compliant Adaptive Banner anchored at TOP_CENTER (margin 0) across EVERY screen:
  // - Immediately visible above the header bar on Home, Menu tabs, Waiting Room, and Active Gameplay.
  // - Never needs to destroy & reload when navigating between Home -> Waiting Room -> Match -> Home.
  // - Maximizes above-the-fold viewability & impressions while keeping 100% separation from bottom tabs,
  //   board tiles, and the bottom ROLL DICE controls (zero accidental clicks).
  useEffect(() => {
    syncNativeBannerVisibility(true, { position: 'top', marginPx: 0 });
  }, [activeTab, activeRoom?.status]);

  const toggleSoundMuted = useCallback(() => {
    setSoundMuted((prev) => {
      tabletopAudio.muted = !prev;
      return !prev;
    });
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    try {
      await signInWithGoogleAuto();
      trackAnalyticsEvent('login', { method: 'google' });
      showToast('Signed in with Google. Online play & cloud sync enabled.', 'success');
    } catch (err) {
      const formatted = formatGoogleSignInError(err);
      if (formatted.silent) return;
      console.error('Google Sign-In failed:', err);
      showToast(formatted.message, 'error');
    } finally {
      setSigningIn(false);
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    const prevUid = user?.uid || auth.currentUser?.uid || null;
    try {
      if (prevUid) {
        await Promise.race([
          updateUserPresence(prevUid, 'offline'),
          new Promise<void>((resolve) => setTimeout(resolve, 1200)),
        ]).catch(() => {});
      }
      await signOutGoogleAuto();
      resetToGuestSession(true);
      setActiveTab('lobby');
      showToast('Signed out. Switched to Guest / Offline profile.', 'info');
    } catch {
      showToast('Could not sign out right now.', 'error');
    }
  }, [user, resetToGuestSession, showToast]);

  const resetGuestLocalData = useCallback(() => {
    try {
      localStorage.removeItem(GUEST_PROFILE_KEY);
      localStorage.removeItem(GUEST_WALLET_KEY);
      localStorage.removeItem(LAST_ACTIVE_ROOM_KEY);
      localStorage.removeItem(BACKDROP_THEME_KEY);
    } catch {
      // ignore storage errors
    }
    if (!user) {
      setProfile(createDefaultProfile('guest_local', 'Guest Strategist'));
      setWallet(createDefaultWallet('guest_local'));
    }
    setBackdropThemeIdState(BACKDROP_THEMES[0].id);
    showToast('Local guest data cleared on this device.', 'success');
  }, [user, showToast]);

  const deleteAccountAndData = useCallback(async (): Promise<{
    ok: boolean;
    requiresRecentLogin?: boolean;
    message: string;
  }> => {
    if (!user) {
      resetGuestLocalData();
      return { ok: true, message: 'Local guest data cleared.' };
    }
    const uid = user.uid;
    // Guard against half-deleted accounts: Firebase Auth deleteUser() rejects stale sessions
    // (~5 min window) with auth/requires-recent-login, so verify session recency BEFORE wiping Firestore docs.
    const lastSignInRaw = user.metadata?.lastSignInTime;
    const lastSignInMs = lastSignInRaw ? Date.parse(lastSignInRaw) : NaN;
    if (!Number.isFinite(lastSignInMs) || Date.now() - lastSignInMs > 4 * 60 * 1000) {
      showToast(
        'For security, please sign out and sign right back in with Google before deleting your account.',
        'error'
      );
      return {
        ok: false,
        requiresRecentLogin: true,
        message:
          'For security, Google requires a fresh sign-in (within the last 4 minutes) before deleting an account. Please sign out, sign back in, and tap Delete Account again.',
      };
    }
    try {
      // Forfeit or leave any active rooms first so other players aren't blocked
      for (const room of myActiveRooms) {
        await forfeitActiveRoomDoc(room, uid, profile.displayName).catch(() => {});
      }
      await deleteUserAccountDocs(uid);
      await deleteCurrentAuthUser();
      resetAnalyticsData();
      try {
        localStorage.removeItem(GUEST_PROFILE_KEY);
        localStorage.removeItem(GUEST_WALLET_KEY);
        localStorage.removeItem(LAST_ACTIVE_ROOM_KEY);
        localStorage.removeItem(`${LAST_ACTIVE_ROOM_KEY}_${uid}`);
        localStorage.removeItem('ludo_crown_fcm_token_v1');
        localStorage.removeItem('ludo_crown_notif_prefs_v1');
      } catch {
        // ignore storage errors
      }
      setActiveRoomId(null);
      setActiveRoom(null);
      setSubscribedActiveRooms([]);
      setPinnedRoomIds([]);
      pinnedRoomIdsRef.current = [];
      setPinnedRoomDocs({});
      blockingActiveRoomRef.current = null;
      forfeitingRoomIdsRef.current.clear();
      setActiveTab('lobby');
      showToast('Your account and cloud data have been permanently deleted.', 'info');
      return {
        ok: true,
        message: 'Your Ludo Crown account and cloud data have been permanently deleted.',
      };
    } catch (err) {
      const code = String((err as { code?: string } | null)?.code || '').toLowerCase();
      if (code === 'auth/requires-recent-login') {
        showToast(
          'For security, please sign out and sign back in with Google before deleting your account.',
          'error'
        );
        return {
          ok: false,
          requiresRecentLogin: true,
          message:
            'For security, Google requires a fresh sign-in before deleting an account. Please sign out, sign back in, and try again.',
        };
      }
      console.error('Account deletion error:', err);
      showToast('Could not complete account deletion right now. Please check your connection and retry.', 'error');
      return {
        ok: false,
        message: 'Could not complete account deletion right now. Please check your internet connection and retry.',
      };
    }
  }, [user, myActiveRooms, profile.displayName, resetGuestLocalData, showToast]);

  const saveCustomization = useCallback(
    async (
      updates: Pick<PlayerProfile, 'displayName' | 'avatarId' | 'avatarFrame' | 'boardTheme' | 'diceTheme'> & {
        pinSkin?: string;
        moveFxId?: string;
        captureFxId?: string;
      }
    ) => {
      const cleanName = updates.displayName.trim().slice(0, 32);
      const next: PlayerProfile = {
        ...profile,
        ...updates,
        displayName: cleanName.length >= 2 ? cleanName : profile.displayName,
        pinSkin: updates.pinSkin ?? profile.pinSkin ?? 'pin_classic',
        moveFxId: updates.moveFxId ?? profile.moveFxId ?? 'move_classic',
        captureFxId: updates.captureFxId ?? profile.captureFxId ?? 'capture_classic',
      };
      setProfile(next);
      if (user) {
        await updateProfileCustomization(user.uid, {
          displayName: next.displayName,
          avatarId: next.avatarId,
          avatarFrame: next.avatarFrame,
          boardTheme: next.boardTheme,
          diceTheme: next.diceTheme,
          pinSkin: next.pinSkin,
          moveFxId: next.moveFxId,
          captureFxId: next.captureFxId,
        });
      }
      showToast('Player profile and loadout saved.', 'success');
    },
    [profile, user, showToast]
  );

  const hasAdminPermission = useCallback(
    (perm: AdminPermission): boolean =>
      Boolean(user) &&
      isSuperUser &&
      (adminRole === 'super_admin' || adminPermissions.includes(perm)),
    [user, isSuperUser, adminRole, adminPermissions]
  );

  const canQaUnlockCosmetics = hasAdminPermission('unlock_cosmetics');

  const purchaseCosmetic = useCallback(
    async (itemId: string, price: number, currency: 'coins' | 'gems'): Promise<boolean> => {
      if (wallet.unlockedCosmetics.includes(itemId)) return true;
      const canAfford =
        currency === 'coins' ? wallet.coins >= price : wallet.gems >= price;
      if (!canAfford && !canQaUnlockCosmetics) {
        showToast(
          currency === 'coins'
            ? 'Not enough coins. Complete daily challenges or watch a bonus video.'
            : 'Not enough gems. Earn gems from daily streaks and challenges.',
          'error'
        );
        return false;
      }
      const nextWallet: UserWallet = {
        ...wallet,
        coins: currency === 'coins' && canAfford ? wallet.coins - price : wallet.coins,
        gems: currency === 'gems' && canAfford ? wallet.gems - price : wallet.gems,
        unlockedCosmetics: [...wallet.unlockedCosmetics, itemId],
      };
      setWallet(nextWallet);
      tabletopAudio.playCoinReward();
      if (user) {
        await updateWalletEconomy(user.uid, {
          coins: nextWallet.coins,
          gems: nextWallet.gems,
          unlockedCosmetics: nextWallet.unlockedCosmetics,
          freeTournamentTickets: nextWallet.freeTournamentTickets,
        });
      }
      trackAnalyticsEvent('cosmetic_unlock', { item_id: itemId, currency, price });
      showToast(
        !canAfford && canQaUnlockCosmetics
          ? 'Cosmetic unlocked via QA override!'
          : 'Cosmetic unlocked and added to your atelier!',
        'success'
      );
      return true;
    },
    [wallet, user, canQaUnlockCosmetics, showToast]
  );

  const superUserGrantResources = useCallback(
    async (opts: {
      coinsDelta?: number;
      gemsDelta?: number;
      ticketsDelta?: number;
      setRerollTokens?: number;
    }) => {
      if (!user || !hasAdminPermission('grant_resources')) return;
      const nextWallet: UserWallet = {
        ...wallet,
        coins: Math.max(0, Math.min(10000000, wallet.coins + (opts.coinsDelta || 0))),
        gems: Math.max(0, Math.min(1000000, wallet.gems + (opts.gemsDelta || 0))),
        freeTournamentTickets: Math.max(
          0,
          Math.min(20, wallet.freeTournamentTickets + (opts.ticketsDelta || 0))
        ),
        rerollTokens:
          opts.setRerollTokens !== undefined
            ? Math.max(0, Math.min(MAX_REROLL_TOKENS, opts.setRerollTokens))
            : Math.max(0, Math.min(MAX_REROLL_TOKENS, wallet.rerollTokens ?? 0)),
      };
      setWallet(nextWallet);
      await updateWalletAdminSnapshot(user.uid, nextWallet);
      tabletopAudio.playCoinReward();
      showToast('QA resources credited to your account.', 'success');
    },
    [user, hasAdminPermission, wallet, showToast]
  );

  const superUserUnlockAllCosmetics = useCallback(async () => {
    if (!user || !hasAdminPermission('unlock_cosmetics')) return;
    const allIds = Array.from(
      new Set([
        ...wallet.unlockedCosmetics,
        ...BOARD_THEMES.map((b) => b.id),
        ...DICE_THEMES.map((d) => d.id),
        ...AVATAR_FRAMES.map((f) => f.id),
        ...PIN_SKINS.map((p) => p.id),
        ...SEASONAL_CHIBI_PIN_SKINS.map((s) => s.id),
        ...MOVE_FX_PACKS.map((m) => m.id),
        ...CAPTURE_FX_PACKS.map((c) => c.id),
        ...getAllDownloadableRemotePackIds(),
      ])
    ).slice(0, 100);
    const nextWallet: UserWallet = {
      ...wallet,
      unlockedCosmetics: allIds,
    };
    setWallet(nextWallet);
    await updateWalletAdminSnapshot(user.uid, nextWallet);
    tabletopAudio.playCoinReward();
    showToast(`Unlocked all ${allIds.length} cosmetics & seasonal pins!`, 'success');
  }, [user, hasAdminPermission, wallet, showToast]);

  const superUserResetDailyState = useCallback(
    async (opts: { streakDay: number }) => {
      if (!user || !hasAdminPermission('daily_reset')) return;
      const today = getTodayDateString();
      const nextWallet: UserWallet = {
        ...wallet,
        dailyStreak: Math.max(0, Math.min(365, Math.floor(opts.streakDay))),
        lastDailyClaimDate: '',
        dailyChallengesDate: today,
        challengeProgress: { rollSixes: 0, captures: 0, matchesPlayed: 0, matchesWon: 0 },
        claimedChallenges: [],
        adRewardedCountToday: 0,
        adDate: today,
      };
      setWallet(nextWallet);
      await updateWalletAdminSnapshot(user.uid, nextWallet);
      showToast(
        opts.streakDay === 6
          ? 'Primed Day-7 Grand Reward & reset daily challenges!'
          : 'Daily streak, challenges, and ad quota reset for QA.',
        'success'
      );
    },
    [user, hasAdminPermission, wallet, showToast]
  );

  const superUserSetLeaguePreset = useCallback(
    async (preset: {
      elo: number;
      level: number;
      xp: number;
      wins: number;
      gamesPlayed: number;
      trophies: number;
    }) => {
      if (!user || !hasAdminPermission('league_simulator')) return;
      const nextProfile: PlayerProfile = {
        ...profile,
        elo: preset.elo,
        league: computeLeagueFromElo(preset.elo),
        level: preset.level,
        xp: preset.xp,
        wins: preset.wins,
        gamesPlayed: preset.gamesPlayed,
        trophies: preset.trophies,
      };
      setProfile(nextProfile);
      await updateProfileAdminStatsPreset(user.uid, preset);
      showToast(`Simulated ${nextProfile.league.toUpperCase()} tier (${preset.elo} pts).`, 'success');
    },
    [user, hasAdminPermission, profile, showToast]
  );

  const superUserTogglePublicVisibility = useCallback(
    async (isPublic: boolean) => {
      if (!user || !isSuperUser) return;
      const nextProfile: PlayerProfile = { ...profile, isPublic };
      setProfile(nextProfile);
      await updateProfilePublicVisibility(user.uid, isPublic);
      showToast(
        isPublic
          ? 'Profile visible on public Leaderboard.'
          : 'Stealth QA enabled — hidden from public Leaderboard.',
        'info'
      );
    },
    [user, isSuperUser, profile, showToast]
  );

  const superUserListRoles = useCallback(async (): Promise<AdminRoleDoc[]> => {
    if (!user || !hasAdminPermission('manage_roles')) return [];
    return listAdminRoles();
  }, [user, hasAdminPermission]);

  const superUserGrantAccess = useCallback(
    async (params: {
      targetUid: string;
      role: AdminRoleType;
      permissions: AdminPermission[];
      displayLabel: string;
    }) => {
      if (!user || !hasAdminPermission('manage_roles')) {
        throw new Error('Only Super Admins can manage team access.');
      }
      await upsertAdminRole({ ...params, grantedByUid: user.uid });
      showToast(`Saved ${params.role === 'super_admin' ? 'Super Admin' : 'QA Tester'} access for ${params.displayLabel || params.targetUid}.`, 'success');
    },
    [user, hasAdminPermission, showToast]
  );

  const superUserRevokeAccess = useCallback(
    async (targetUid: string) => {
      if (!user || !hasAdminPermission('manage_roles')) {
        throw new Error('Only Super Admins can revoke access.');
      }
      await revokeAdminRole(targetUid);
      showToast('Team QA access revoked.', 'info');
    },
    [user, hasAdminPermission, showToast]
  );

  const claimDailyStreak = useCallback(async (): Promise<boolean> => {
    const today = getTodayDateString();
    if (wallet.lastDailyClaimDate === today) {
      showToast('Today’s daily reward is already claimed.', 'info');
      return false;
    }
    const nextStreak = (wallet.dailyStreak % 7) + 1;
    const reward = DAILY_STREAK_REWARDS[nextStreak - 1];

    let unlockedCosmetics = wallet.unlockedCosmetics;
    let bonusGems = 0;
    let extraNote = '';

    if (nextStreak === 7 && reward.cosmeticId) {
      if (!unlockedCosmetics.includes(reward.cosmeticId)) {
        unlockedCosmetics = [...unlockedCosmetics, reward.cosmeticId];
        extraNote = ` + Unlocked ${reward.cosmeticLabel || 'Golden Crown Dice'}!`;
      } else if (
        reward.fallbackCosmeticId &&
        !unlockedCosmetics.includes(reward.fallbackCosmeticId)
      ) {
        unlockedCosmetics = [...unlockedCosmetics, reward.fallbackCosmeticId];
        extraNote = ' + Unlocked Crystal Pearl Board!';
      } else {
        bonusGems = 25;
        extraNote = ' + 25 Bonus Gems!';
      }
    }

    const isCurrentCpSeason = wallet.crownPassSeasonId === crownPassSeason.seasonId;
    const nextCpXp = Math.min(
      100000,
      (isCurrentCpSeason ? wallet.crownPassXp ?? 0 : 0) + CROWN_PASS_DAILY_STREAK_XP
    );
    const nextCpClaimed = isCurrentCpSeason && Array.isArray(wallet.crownPassClaimed) ? wallet.crownPassClaimed : [];
    const nextCpRoyal = isCurrentCpSeason ? Boolean(wallet.crownPassRoyalUnlocked) : false;

    const nextWallet: UserWallet = {
      ...wallet,
      coins: wallet.coins + reward.coins,
      gems: wallet.gems + reward.gems + bonusGems,
      dailyStreak: nextStreak,
      lastDailyClaimDate: today,
      unlockedCosmetics,
      crownPassSeasonId: crownPassSeason.seasonId,
      crownPassXp: nextCpXp,
      crownPassClaimed: nextCpClaimed,
      crownPassRoyalUnlocked: nextCpRoyal,
    };
    setWallet(nextWallet);
    tabletopAudio.playCoinReward();
    if (user) {
      await updateWalletRewardsAndChallenges(user.uid, {
        coins: nextWallet.coins,
        gems: nextWallet.gems,
        dailyStreak: nextWallet.dailyStreak,
        lastDailyClaimDate: nextWallet.lastDailyClaimDate,
        dailyChallengesDate: nextWallet.dailyChallengesDate,
        challengeProgress: nextWallet.challengeProgress,
        claimedChallenges: nextWallet.claimedChallenges,
        crownPassSeasonId: nextWallet.crownPassSeasonId,
        crownPassXp: nextWallet.crownPassXp,
        crownPassClaimed: nextWallet.crownPassClaimed,
        crownPassRoyalUnlocked: nextWallet.crownPassRoyalUnlocked,
        ...(unlockedCosmetics !== wallet.unlockedCosmetics ? { unlockedCosmetics } : {}),
      });
    }
    trackAnalyticsEvent('daily_streak_claim', {
      streak_day: nextStreak,
      coins: reward.coins,
      gems: reward.gems + bonusGems,
    });
    showToast(
      extraNote
        ? `Day 7 Grand Reward! +${reward.coins} Coins, +${reward.gems} Gems, +${CROWN_PASS_DAILY_STREAK_XP} Crown XP${extraNote}`
        : `Day ${nextStreak} reward claimed: ${reward.label} (+${CROWN_PASS_DAILY_STREAK_XP} Crown XP)!`,
      'success'
    );
    return true;
  }, [wallet, user, crownPassSeason.seasonId, showToast]);

  const claimDailyChallenge = useCallback(
    async (challengeId: string): Promise<boolean> => {
      const def = DAILY_CHALLENGES.find((c) => c.id === challengeId);
      if (!def) return false;
      if (wallet.claimedChallenges.includes(challengeId)) return false;
      if (wallet.challengeProgress[def.metric] < def.target) {
        showToast('Keep playing to finish this challenge first.', 'info');
        return false;
      }
      const isCurrentCpSeason = wallet.crownPassSeasonId === crownPassSeason.seasonId;
      const nextCpXp = Math.min(
        100000,
        (isCurrentCpSeason ? wallet.crownPassXp ?? 0 : 0) + CROWN_PASS_DAILY_CHALLENGE_XP
      );
      const nextCpClaimed = isCurrentCpSeason && Array.isArray(wallet.crownPassClaimed) ? wallet.crownPassClaimed : [];
      const nextCpRoyal = isCurrentCpSeason ? Boolean(wallet.crownPassRoyalUnlocked) : false;

      const nextWallet: UserWallet = {
        ...wallet,
        coins: wallet.coins + def.rewardCoins,
        gems: wallet.gems + def.rewardGems,
        claimedChallenges: [...wallet.claimedChallenges, challengeId],
        crownPassSeasonId: crownPassSeason.seasonId,
        crownPassXp: nextCpXp,
        crownPassClaimed: nextCpClaimed,
        crownPassRoyalUnlocked: nextCpRoyal,
      };
      setWallet(nextWallet);
      tabletopAudio.playCoinReward();
      if (user) {
        await updateWalletRewardsAndChallenges(user.uid, {
          coins: nextWallet.coins,
          gems: nextWallet.gems,
          dailyStreak: nextWallet.dailyStreak,
          lastDailyClaimDate: nextWallet.lastDailyClaimDate,
          dailyChallengesDate: nextWallet.dailyChallengesDate,
          challengeProgress: nextWallet.challengeProgress,
          claimedChallenges: nextWallet.claimedChallenges,
          crownPassSeasonId: nextWallet.crownPassSeasonId,
          crownPassXp: nextWallet.crownPassXp,
          crownPassClaimed: nextWallet.crownPassClaimed,
          crownPassRoyalUnlocked: nextWallet.crownPassRoyalUnlocked,
        });
      }
      showToast(
        `Claimed ${def.rewardCoins} Coins, ${def.rewardGems} Gems & +${CROWN_PASS_DAILY_CHALLENGE_XP} Crown XP!`,
        'success'
      );
      return true;
    },
    [wallet, user, crownPassSeason.seasonId, showToast]
  );

  useEffect(() => {
    setNoMercyMissions(loadNoMercyDailyState(user?.uid || 'guest_local'));
  }, [user?.uid]);

  const recordNoMercyPowerCast = useCallback(() => {
    const scopeKey = user?.uid || 'guest_local';
    setNoMercyMissions((prev) => {
      const today = getTodayDateString();
      const base = prev.date === today ? prev : loadNoMercyDailyState(scopeKey);
      const next: NoMercyDailyState = {
        ...base,
        date: today,
        progress: {
          ...base.progress,
          powersUsed: base.progress.powersUsed + 1,
        },
      };
      saveNoMercyDailyState(scopeKey, next);
      return next;
    });
  }, [user?.uid]);

  const claimNoMercyMission = useCallback(
    async (missionId: string): Promise<boolean> => {
      const def = NO_MERCY_DAILY_MISSIONS.find((m) => m.id === missionId);
      if (!def) return false;
      const scopeKey = user?.uid || 'guest_local';
      const today = getTodayDateString();
      const current = noMercyMissions.date === today ? noMercyMissions : loadNoMercyDailyState(scopeKey);
      if (current.claimedIds.includes(missionId)) return false;
      const progressValue = current.progress[def.metric] || 0;
      if (progressValue < def.target) {
        showToast('Complete this No Mercy mission objective first.', 'info');
        return false;
      }
      const nextMissions: NoMercyDailyState = {
        ...current,
        claimedIds: [...current.claimedIds, missionId],
      };
      setNoMercyMissions(nextMissions);
      saveNoMercyDailyState(scopeKey, nextMissions);

      const nextWallet: UserWallet = {
        ...wallet,
        coins: wallet.coins + def.rewardCoins,
        gems: wallet.gems + def.rewardGems,
      };
      setWallet(nextWallet);
      tabletopAudio.playCoinReward();
      if (user) {
        await updateWalletEconomy(user.uid, {
          coins: nextWallet.coins,
          gems: nextWallet.gems,
          unlockedCosmetics: nextWallet.unlockedCosmetics,
          freeTournamentTickets: nextWallet.freeTournamentTickets,
        }).catch(() => {});
      }
      showToast(`Claimed ${def.rewardCoins} Coins & ${def.rewardGems} Gems!`, 'success');
      return true;
    },
    [noMercyMissions, wallet, user, showToast]
  );

  const dismissStoreRatingPrompt = useCallback(() => {
    setPendingStoreRatingPrompt(false);
  }, []);

  const grantWheelReward = useCallback(
    async (coinsDelta: number, gemsDelta: number, ticketsDelta: number) => {
      const nextWallet: UserWallet = {
        ...wallet,
        coins: wallet.coins + coinsDelta,
        gems: wallet.gems + gemsDelta,
        freeTournamentTickets: Math.min(20, wallet.freeTournamentTickets + ticketsDelta),
      };
      setWallet(nextWallet);
      if (user) {
        await updateWalletEconomy(user.uid, {
          coins: nextWallet.coins,
          gems: nextWallet.gems,
          unlockedCosmetics: nextWallet.unlockedCosmetics,
          freeTournamentTickets: nextWallet.freeTournamentTickets,
        }).catch(() => {});
      }
    },
    [wallet, user]
  );

  const flushPendingGameplayWalletSync = useCallback(() => {
    if (gameplayEventFlushTimerRef.current) {
      clearTimeout(gameplayEventFlushTimerRef.current);
      gameplayEventFlushTimerRef.current = null;
    }
    const pending = pendingWalletSyncRef.current;
    if (!pending) return;
    pendingWalletSyncRef.current = null;
    updateWalletRewardsAndChallenges(pending.uid, {
      coins: pending.wallet.coins,
      gems: pending.wallet.gems,
      dailyStreak: pending.wallet.dailyStreak,
      lastDailyClaimDate: pending.wallet.lastDailyClaimDate,
      dailyChallengesDate: pending.wallet.dailyChallengesDate,
      challengeProgress: pending.wallet.challengeProgress,
      claimedChallenges: pending.wallet.claimedChallenges,
    }).catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      flushPendingGameplayWalletSync();
    };
  }, [flushPendingGameplayWalletSync]);

  const recordGameplayEvent = useCallback(
    (delta: { rollSixes?: number; captures?: number }) => {
      const today = getTodayDateString();
      setWallet((prev) => {
        const baseProgress =
          prev.dailyChallengesDate === today
            ? prev.challengeProgress
            : { rollSixes: 0, captures: 0, matchesPlayed: 0, matchesWon: 0 };
        const nextProgress = {
          ...baseProgress,
          rollSixes: baseProgress.rollSixes + (delta.rollSixes || 0),
          captures: baseProgress.captures + (delta.captures || 0),
        };
        const updated: UserWallet = {
          ...prev,
          dailyChallengesDate: today,
          challengeProgress: nextProgress,
        };
        if (user) {
          // Debounce wallet challenge writes by 10s so rolling a 6 or capturing never competes
          // with live multiplayer turn transactions on minimal mobile networks.
          pendingWalletSyncRef.current = { uid: user.uid, wallet: updated };
          if (gameplayEventFlushTimerRef.current) {
            clearTimeout(gameplayEventFlushTimerRef.current);
          }
          gameplayEventFlushTimerRef.current = setTimeout(() => {
            flushPendingGameplayWalletSync();
          }, 10_000);
        }
        return updated;
      });
    },
    [user, flushPendingGameplayWalletSync]
  );

  const recordMatchCompletion = useCallback(
    async (summary: MatchSummary) => {
      if (summary.autoPlayForfeitedRewards) {
        setMatchesSinceLastInterstitial((c) => c + 1);
        trackAnalyticsEvent('match_complete', {
          won: summary.won,
          turns: summary.turnsPlayed,
          auto_play: true,
        });
        showToast('No rewards earned — match completed in Auto-Play mode.', 'info');
        return;
      }

      const today = getTodayDateString();
      const nextGames = profile.gamesPlayed + 1;
      const nextWins = profile.wins + (summary.won ? 1 : 0);
      const nextStreak = summary.won ? profile.winStreak + 1 : 0;
      const nextBestStreak = Math.max(profile.bestStreak, nextStreak);
      const nextXp = profile.xp + summary.xpEarned;
      const nextLevel = Math.max(1, Math.floor(nextXp / 250) + 1);
      const nextElo = Math.max(100, Math.min(5000, profile.elo + summary.eloDelta));
      const nextTrophies =
        profile.trophies + (summary.isTournament && summary.tournamentRound === 'final' && summary.won ? 1 : 0);

      const nextProfile: PlayerProfile = {
        ...profile,
        elo: nextElo,
        gamesPlayed: nextGames,
        wins: nextWins,
        captures: profile.captures + summary.capturesByPlayer,
        sixesRolled: profile.sixesRolled + summary.sixesByPlayer,
        winStreak: nextStreak,
        bestStreak: nextBestStreak,
        trophies: nextTrophies,
        level: nextLevel,
        xp: nextXp,
        league: computeLeagueFromElo(nextElo),
      };
      setProfile(nextProfile);

      const baseProgress =
        wallet.dailyChallengesDate === today
          ? wallet.challengeProgress
          : { rollSixes: 0, captures: 0, matchesPlayed: 0, matchesWon: 0 };

      const matchCrownXp = computeMatchCrownXp(summary);
      const isCurrentCpSeason = wallet.crownPassSeasonId === crownPassSeason.seasonId;
      const nextCpXp = Math.min(100000, (isCurrentCpSeason ? wallet.crownPassXp ?? 0 : 0) + matchCrownXp);
      const nextCpClaimed = isCurrentCpSeason && Array.isArray(wallet.crownPassClaimed) ? wallet.crownPassClaimed : [];
      const nextCpRoyal = isCurrentCpSeason ? Boolean(wallet.crownPassRoyalUnlocked) : false;

      const nextWallet: UserWallet = {
        ...wallet,
        coins: wallet.coins + summary.coinsEarned,
        dailyChallengesDate: today,
        challengeProgress: {
          ...baseProgress,
          matchesPlayed: baseProgress.matchesPlayed + 1,
          matchesWon: baseProgress.matchesWon + (summary.won ? 1 : 0),
        },
        crownPassSeasonId: crownPassSeason.seasonId,
        crownPassXp: nextCpXp,
        crownPassClaimed: nextCpClaimed,
        crownPassRoyalUnlocked: nextCpRoyal,
      };
      setWallet(nextWallet);
      setMatchesSinceLastInterstitial((c) => c + 1);

      if (summary.noMercy?.enabled) {
        const scopeKey = user?.uid || 'guest_local';
        setNoMercyMissions((prev) => {
          const base = prev.date === today ? prev : loadNoMercyDailyState(scopeKey);
          const nextMissions: NoMercyDailyState = {
            ...base,
            date: today,
            progress: {
              ...base.progress,
              noMercyPlayed: base.progress.noMercyPlayed + 1,
              noMercyWon: base.progress.noMercyWon + (summary.won ? 1 : 0),
            },
          };
          saveNoMercyDailyState(scopeKey, nextMissions);
          return nextMissions;
        });
      }

      if (summary.won && shouldPromptStoreRating(nextWins)) {
        markStoreRatingShown();
        setPendingStoreRatingPrompt(true);
      }

      trackAnalyticsEvent('match_complete', {
        won: summary.won,
        turns: summary.turnsPlayed,
        captures: summary.capturesByPlayer,
        sixes: summary.sixesByPlayer,
        coins_earned: summary.coinsEarned,
        crown_xp_earned: matchCrownXp,
        is_tournament: Boolean(summary.isTournament),
        auto_play: false,
      });

      if (user) {
        await updateProfileStats(user.uid, nextProfile);
        await updateWalletRewardsAndChallenges(user.uid, {
          coins: nextWallet.coins,
          gems: nextWallet.gems,
          dailyStreak: nextWallet.dailyStreak,
          lastDailyClaimDate: nextWallet.lastDailyClaimDate,
          dailyChallengesDate: nextWallet.dailyChallengesDate,
          challengeProgress: nextWallet.challengeProgress,
          claimedChallenges: nextWallet.claimedChallenges,
          crownPassSeasonId: nextWallet.crownPassSeasonId,
          crownPassXp: nextWallet.crownPassXp,
          crownPassClaimed: nextWallet.crownPassClaimed,
          crownPassRoyalUnlocked: nextWallet.crownPassRoyalUnlocked,
        });
        if (summary.isTournament && summary.tournamentId && summary.tournamentRound === 'final' && summary.won) {
          await completeTournamentDoc(summary.tournamentId, {
            uid: user.uid,
            name: profile.displayName,
          }).catch(() => {});
        }
      }
    },
    [profile, wallet, user, crownPassSeason.seasonId, showToast]
  );

  // =========================================================================
  // MULTIPLAYER & MATCHMAKING ACTIONS
  // =========================================================================

  // Enforce at most 1 active online match per player at any time
  const blockingActiveRoom = useMemo<RoomDoc | null>(() => {
    if (!user) return null;
    const candidates: RoomDoc[] = [];
    if (activeRoom) candidates.push(activeRoom);
    for (const r of myActiveRooms) {
      if (!candidates.some((c) => c.id === r.id)) {
        candidates.push(r);
      }
    }
    const now = Date.now();
    for (const room of candidates) {
      if (isRoomBlockingNewMatch(room, user.uid, now)) {
        return room;
      }
    }
    return null;
  }, [user, activeRoom, myActiveRooms]);
  blockingActiveRoomRef.current = blockingActiveRoom;

  const forfeitAllBlockingActiveRooms = useCallback(
    async (exceptRoomId?: string) => {
      if (!user) return;
      const candidateMap = new Map<string, RoomDoc>();
      const addCandidate = (r: RoomDoc | null | undefined) => {
        if (!r || (exceptRoomId && r.id === exceptRoomId)) return;
        candidateMap.set(r.id, r);
      };
      addCandidate(activeRoom);
      addCandidate(blockingActiveRoomRef.current);
      for (const r of rawActiveRooms) addCandidate(r);
      for (const r of Object.values(pinnedRoomDocs)) addCandidate(r);

      try {
        const liveRooms = await fetchAllBlockingActiveRooms(user.uid, pinnedRoomIdsRef.current);
        for (const r of liveRooms) addCandidate(r);
      } catch {
        // Proceed with locally known rooms if offline
      }

      const targets = Array.from(candidateMap.values()).filter((r) => r.status !== 'finished');
      if (targets.length === 0) return;

      const targetIds = new Set(targets.map((r) => r.id));
      for (const id of targetIds) {
        forfeitingRoomIdsRef.current.add(id);
        unpinActiveRoomId(user.uid, id);
      }
      setSubscribedActiveRooms((prev) => prev.filter((r) => !targetIds.has(r.id)));
      if (blockingActiveRoomRef.current && targetIds.has(blockingActiveRoomRef.current.id)) {
        blockingActiveRoomRef.current = null;
      }
      if ((activeRoomId && targetIds.has(activeRoomId)) || (activeRoom && targetIds.has(activeRoom.id))) {
        setActiveRoomId(null);
        setActiveRoom(null);
        setRoomMessages([]);
        if (activeTabRef.current === 'play') {
          setActiveTab('lobby');
        }
      }

      await Promise.allSettled(
        targets.map((r) => forfeitActiveRoomDoc(r, user.uid, profile.displayName))
      );
    },
    [user, activeRoom, activeRoomId, rawActiveRooms, pinnedRoomDocs, unpinActiveRoomId, profile.displayName]
  );

  const forfeitActiveRoom = useCallback(
    async (roomId?: string) => {
      const target =
        (roomId
          ? activeRoomRef.current?.id === roomId
            ? activeRoomRef.current
            : activeRoom?.id === roomId
              ? activeRoom
              : rawActiveRooms.find((r) => r.id === roomId) || pinnedRoomDocs[roomId]
          : activeRoomRef.current || activeRoom || blockingActiveRoomRef.current) || null;

      if (!target) {
        if (roomId && user) {
          forfeitingRoomIdsRef.current.add(roomId);
          unpinActiveRoomId(user.uid, roomId);
        }
        setActiveRoomId(null);
        setActiveRoom(null);
        setRoomMessages([]);
        if (activeTabRef.current === 'play') {
          setActiveTab('lobby');
        }
        return;
      }

      forfeitingRoomIdsRef.current.add(target.id);
      if (user) {
        unpinActiveRoomId(user.uid, target.id);
      }
      setSubscribedActiveRooms((prev) => prev.filter((r) => r.id !== target.id));
      setPinnedRoomDocs((prev) => {
        if (!prev[target.id]) return prev;
        const next = { ...prev };
        delete next[target.id];
        return next;
      });
      if (blockingActiveRoomRef.current?.id === target.id) {
        blockingActiveRoomRef.current = null;
      }
      if (
        activeRoomId === target.id ||
        activeRoom?.id === target.id ||
        activeRoomRef.current?.id === target.id
      ) {
        setActiveRoomId(null);
        setActiveRoom(null);
        setRoomMessages([]);
        if (activeTabRef.current === 'play') {
          setActiveTab('lobby');
        }
      }

      showToast(
        target.status === 'waiting'
          ? `Closed waiting table ${target.roomCode}.`
          : `Exited match ${target.roomCode} (no rewards earned).`,
        'info'
      );

      if (user) {
        void forfeitActiveRoomDoc(target, user.uid, profile.displayName || 'Player').catch(() => {
          // Local exit already completed cleanly even if network is slow/offline
        });
      }
    },
    [user, activeRoom, activeRoomId, rawActiveRooms, pinnedRoomDocs, unpinActiveRoomId, profile.displayName, showToast]
  );

  const dismissActiveMatchConflict = useCallback(() => {
    setActiveMatchConflict(null);
  }, []);

  const confirmExitAndStartNewMatch = useCallback(async () => {
    const conflict = activeMatchConflict;
    if (!conflict || matchEntryLockRef.current) return;
    matchEntryLockRef.current = true;
    setActiveMatchConflict(null);
    try {
      // Exit EVERY active match before entering the new one (never leaves leftover rooms behind)
      await forfeitAllBlockingActiveRooms();
      bypassActiveMatchGuardRef.current = true;
      try {
        await conflict.onConfirmNewMatch();
      } finally {
        bypassActiveMatchGuardRef.current = false;
      }
    } finally {
      matchEntryLockRef.current = false;
    }
  }, [activeMatchConflict, forfeitAllBlockingActiveRooms]);

  const guardSingleActiveMatch = useCallback(
    async (
      actionLabel: string,
      onConfirmNewMatch: () => Promise<void> | void,
      allowedRoomCode?: string
    ): Promise<boolean> => {
      if (bypassActiveMatchGuardRef.current) return false;
      const cleanAllowed = allowedRoomCode?.trim().toUpperCase();

      // 1. Instant synchronous check against pinned + active rooms
      let existingRoom = blockingActiveRoomRef.current;

      // 2. Live server safety check (catches active rooms even across devices or before snapshots settle)
      if (!existingRoom && user) {
        try {
          const liveBlocking = await fetchBlockingActiveRoom(user.uid, pinnedRoomIdsRef.current);
          if (liveBlocking && !forfeitingRoomIdsRef.current.has(liveBlocking.id)) {
            existingRoom = liveBlocking;
            replacePinnedActiveRoomId(user.uid, liveBlocking.id);
            setPinnedRoomDocs({ [liveBlocking.id]: liveBlocking });
            blockingActiveRoomRef.current = liveBlocking;
          }
        } catch {
          // Proceed with local state if offline
        }
      }

      if (!existingRoom) return false;
      if (cleanAllowed && existingRoom.roomCode === cleanAllowed) {
        return false;
      }

      setActiveMatchConflict({
        actionLabel,
        room: existingRoom,
        onConfirmNewMatch,
      });
      return true;
    },
    [user, replacePinnedActiveRoomId]
  );

  const refreshOpenRooms = useCallback(async () => {
    if (!user) return;
    await cleanupOwnStaleWaitingRooms(user.uid, activeRoomId);
    const rooms = await listOpenPublicRooms();
    setOpenRooms(rooms);
  }, [user, activeRoomId]);

  const startQuickMatchmaking = useCallback(
    async (opts: {
      mode: GameMode;
      maxPlayers: 2 | 3 | 4;
      entryStake: number;
      noMercy?: NoMercyConfig;
      teamMode?: boolean;
    }) => {
      if (!user) {
        showToast('Sign in with Google to join real-time multiplayer tables.', 'info');
        return;
      }
      if (matchEntryLockRef.current) return;
      const run = async () => {
        const effectiveProfile = profile.uid === user.uid ? profile : { ...profile, uid: user.uid };
        const armedBonus = opts.noMercy?.enabled ? pendingNoMercyBonusPowerRef.current : null;
        const code = await findOrCreateQuickMatch(effectiveProfile, {
          ...opts,
          ...(armedBonus ? { bonusPowerId: armedBonus } : {}),
        });
        if (armedBonus) {
          setPendingNoMercyBonusPower(null);
        }
        replacePinnedActiveRoomId(user.uid, code);
        setOfflineMatch(null);
        setActiveRoomId(code);
        setActiveTab('play');
        showToast(
          opts.teamMode ? `Connected to 2v2 Team table ${code}.` : `Connected to table ${code}.`,
          'success'
        );
      };
      matchEntryLockRef.current = true;
      try {
        const label = opts.teamMode
          ? 'Start 2v2 Team Up Online Match'
          : `Start ${opts.maxPlayers}P Online Match`;
        if (await guardSingleActiveMatch(label, run)) {
          return;
        }
        await run();
      } catch (err) {
        const msg = formatFirestoreActionError(err, 'Unable to open quick online match.');
        showToast(msg, 'error');
        throw new Error(msg);
      } finally {
        matchEntryLockRef.current = false;
      }
    },
    [
      user,
      profile,
      replacePinnedActiveRoomId,
      setPendingNoMercyBonusPower,
      showToast,
      guardSingleActiveMatch,
    ]
  );

  const createPrivateRoom = useCallback(
    async (opts: {
      mode: GameMode;
      maxPlayers: 2 | 3 | 4;
      entryStake: number;
      noMercy?: NoMercyConfig;
      teamMode?: boolean;
    }) => {
      if (!user) {
        showToast('Sign in with Google to host a private table for friends.', 'info');
        return;
      }
      if (matchEntryLockRef.current) return;
      const run = async () => {
        const effectiveProfile = profile.uid === user.uid ? profile : { ...profile, uid: user.uid };
        const armedBonus = opts.noMercy?.enabled ? pendingNoMercyBonusPowerRef.current : null;
        const code = await createMultiplayerRoom(effectiveProfile, {
          ...opts,
          visibility: 'private',
          ...(armedBonus ? { bonusPowerId: armedBonus } : {}),
        });
        if (armedBonus) {
          setPendingNoMercyBonusPower(null);
        }
        replacePinnedActiveRoomId(user.uid, code);
        setOfflineMatch(null);
        setActiveRoomId(code);
        setActiveTab('play');
        showToast(
          opts.teamMode
            ? `2v2 Team table ${code} created. Invite your partner!`
            : `Private table ${code} created. Share the code with friends!`,
          'success'
        );
      };
      matchEntryLockRef.current = true;
      try {
        if (await guardSingleActiveMatch(opts.teamMode ? 'Create 2v2 Team Room' : 'Create Private Room', run)) {
          return;
        }
        await run();
      } catch (err) {
        const msg = formatFirestoreActionError(err, 'Unable to create private table.');
        showToast(msg, 'error');
        throw new Error(msg);
      } finally {
        matchEntryLockRef.current = false;
      }
    },
    [
      user,
      profile,
      replacePinnedActiveRoomId,
      setPendingNoMercyBonusPower,
      showToast,
      guardSingleActiveMatch,
    ]
  );

  const joinRoom = useCallback(
    async (code: string) => {
      if (!user) {
        showToast('Sign in with Google to join a friend’s table.', 'info');
        return;
      }
      if (matchEntryLockRef.current) return;
      const run = async () => {
        try {
          const effectiveProfile = profile.uid === user.uid ? profile : { ...profile, uid: user.uid };
          const armedBonus = pendingNoMercyBonusPowerRef.current;
          const room = await joinRoomByCode(code, effectiveProfile, armedBonus);
          if (armedBonus && room.noMercy?.enabled) {
            setPendingNoMercyBonusPower(null);
          }
          setArenaMode(room.noMercy?.enabled ? 'no_mercy' : 'classic');
          replacePinnedActiveRoomId(user.uid, room.id);
          setOfflineMatch(null);
          setActiveRoomId(room.id);
          setActiveTab('play');
          showToast(
            room.noMercy?.enabled
              ? `Joined No Mercy table ${room.roomCode}!`
              : `Joined Classic table ${room.roomCode}!`,
            'success'
          );
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Unable to join table.', 'error');
        }
      };
      matchEntryLockRef.current = true;
      try {
        if (await guardSingleActiveMatch(`Join Table ${code.trim().toUpperCase()}`, run, code)) {
          return;
        }
        await run();
      } finally {
        matchEntryLockRef.current = false;
      }
    },
    [
      user,
      profile,
      setArenaMode,
      replacePinnedActiveRoomId,
      setPendingNoMercyBonusPower,
      showToast,
      guardSingleActiveMatch,
    ]
  );

  const clearPendingDeepLinkRoom = useCallback(() => {
    setPendingDeepLinkRoomCode(null);
    try {
      sessionStorage.removeItem('ludo_crown_pending_join_code');
    } catch {
      // ignore
    }
  }, []);

  const clearPendingReferralCode = useCallback(() => {
    setPendingReferralCode(null);
    try {
      sessionStorage.removeItem('ludo_crown_pending_ref_code');
    } catch {
      // ignore
    }
  }, []);

  // Capture incoming WhatsApp / native deep links (/join/ROOMCODE or ?ref=REFERRALCODE)
  useEffect(() => {
    return listenForIncomingDeepLinks(
      (code) => {
        setPendingDeepLinkRoomCode(code);
        try {
          sessionStorage.setItem('ludo_crown_pending_join_code', code);
        } catch {
          // ignore
        }
      },
      (refCode) => {
        setPendingReferralCode(refCode);
        try {
          sessionStorage.setItem('ludo_crown_pending_ref_code', refCode);
        } catch {
          // ignore
        }
      }
    );
  }, []);

  // Auto-join pending deep-link table once auth is ready (or prompt sign-in if guest)
  useEffect(() => {
    if (!authReady || !pendingDeepLinkRoomCode) return;
    if (!user) {
      showToast(`Sign in with Google to jump straight into table ${pendingDeepLinkRoomCode}!`, 'info');
      return;
    }
    if (profile.uid !== user.uid) return;
    const codeToJoin = pendingDeepLinkRoomCode;
    clearPendingDeepLinkRoom();
    joinRoom(codeToJoin).catch(() => {});
  }, [authReady, user, profile.uid, pendingDeepLinkRoomCode, clearPendingDeepLinkRoom, joinRoom, showToast]);

  const rejoinActiveRoom = useCallback(
    async (roomId: string) => {
      if (!user) {
        showToast('Sign in with Google to rejoin your live table.', 'info');
        return;
      }
      // Always verify authoritative server status BEFORE pinning or opening the room
      // so a returning player can NEVER resurrect or re-enter a match that already finished on Auto-Play.
      const freshRoom = await fetchFreshRoomDoc(roomId);
      if (!freshRoom || freshRoom.status === 'finished') {
        unpinActiveRoomId(user.uid, roomId);
        setSubscribedActiveRooms((prev) => prev.filter((r) => r.id !== roomId));
        if (blockingActiveRoomRef.current?.id === roomId) {
          blockingActiveRoomRef.current = null;
        }
        showToast(
          freshRoom
            ? `Table ${freshRoom.roomCode} has already finished.`
            : 'That table is no longer active.',
          'info'
        );
        return;
      }

      setArenaMode(freshRoom.noMercy?.enabled ? 'no_mercy' : 'classic');
      replacePinnedActiveRoomId(user.uid, roomId);
      forfeitAllBlockingActiveRooms(roomId).catch(() => {});
      setOfflineMatch(null);
      const mySeatInTarget = freshRoom.seats.find((s) => !s.isBot && s.uid === user.uid);
      const elimInTarget = freshRoom.noMercy?.enabled
        ? freshRoom.noMercyState?.eliminated
        : undefined;
      const alreadyFinished = Boolean(
        mySeatInTarget &&
          (isSeatFinished(mySeatInTarget, freshRoom.tokens) ||
            Boolean(elimInTarget?.[mySeatInTarget.color]))
      );
      const rejoinNowMs = Date.now();
      const shouldReclaimOnRejoin =
        freshRoom.status === 'playing' && !alreadyFinished && !mySeatInTarget?.forfeited;
      const initialRejoinRoom: RoomDoc = shouldReclaimOnRejoin
        ? {
            ...freshRoom,
            seats: freshRoom.seats.map((seat) =>
              !seat.isBot && seat.uid === user.uid && !seat.forfeited
                ? {
                    ...seat,
                    autoPlay: false,
                    away: false,
                    missedTurns: 0,
                    timedOutCurrentTurn: false,
                    lastSeenMs: Math.max(seat.lastSeenMs || 0, rejoinNowMs),
                  }
                : seat
            ),
          }
        : freshRoom;
      if (shouldReclaimOnRejoin) {
        pendingControlReclaimRef.current = {
          roomId,
          enabled: false,
          stampedAtMs: rejoinNowMs,
          expiresAtMs: rejoinNowMs + 7000,
        };
      }
      setActiveRoom(initialRejoinRoom);
      setActiveRoomId(roomId);
      setActiveTab('play');
      notifiedActiveRoomIdsRef.current.add(roomId);
      if (freshRoom.status === 'playing') {
        await updateRoomSeatPresence(
          roomId,
          user.uid,
          { autoPlay: false, away: false, lastSeenMs: rejoinNowMs, missedTurns: 0, timedOutCurrentTurn: false },
          alreadyFinished ? undefined : `${profile.displayName} rejoined the table!`
        ).catch(() => {});
      }
      showToast(
        freshRoom.status === 'waiting'
          ? `Returned to waiting table ${freshRoom.roomCode}!`
          : alreadyFinished
            ? `Rejoined table ${freshRoom.roomCode} — spectating the live finish!`
            : `Rejoined table ${freshRoom.roomCode} — you're back in control!`,
        'success'
      );
    },
    [
      user,
      setArenaMode,
      unpinActiveRoomId,
      replacePinnedActiveRoomId,
      forfeitAllBlockingActiveRooms,
      profile.displayName,
      showToast,
    ]
  );

  const setMySeatAutoPlay = useCallback(
    async (enabled: boolean) => {
      const currentRoom = activeRoomRef.current || activeRoom;
      if (!currentRoom || !user || currentRoom.status !== 'playing') return;
      const roomId = currentRoom.id;
      const nowMs = Date.now();
      const controlEntry = {
        roomId,
        enabled,
        stampedAtMs: nowMs,
        expiresAtMs: nowMs + 7000,
      };
      pendingControlReclaimRef.current = controlEntry;

      // Optimistically update local seat state immediately so the player feels instant Take Control response
      // and local Auto-Play timers stop right away while Firestore transaction commits.
      setActiveRoom((prev) => {
        if (!prev || prev.id !== roomId || prev.status !== 'playing') return prev;
        return {
          ...prev,
          seats: prev.seats.map((seat) =>
            !seat.isBot && seat.uid === user.uid && !seat.forfeited
              ? {
                  ...seat,
                  autoPlay: enabled,
                  away: enabled,
                  lastSeenMs: nowMs,
                  ...(enabled ? {} : { missedTurns: 0, timedOutCurrentTurn: false }),
                }
              : seat
          ),
        };
      });

      const updates = {
        autoPlay: enabled,
        away: enabled,
        lastSeenMs: nowMs,
        ...(enabled ? {} : { missedTurns: 0, timedOutCurrentTurn: false }),
      };
      const actionText = enabled
        ? `${profile.displayName} enabled Auto-Play.`
        : `${profile.displayName} took back manual control!`;

      let ok = await updateRoomSeatPresence(roomId, user.uid, updates, actionText);
      if (!ok) {
        await reconnectFirestore().catch(() => {});
        await new Promise((r) => setTimeout(r, 400));
        ok = await updateRoomSeatPresence(roomId, user.uid, { ...updates, lastSeenMs: Date.now() }, actionText);
      }

      if (ok) {
        if (pendingControlReclaimRef.current === controlEntry) {
          pendingControlReclaimRef.current = {
            ...controlEntry,
            expiresAtMs: Date.now() + 2500,
          };
        }
        showToast(
          enabled ? 'Auto-Play enabled for your turns.' : "You're back in manual control!",
          enabled ? 'info' : 'success'
        );
        return;
      }

      if (pendingControlReclaimRef.current === controlEntry) {
        pendingControlReclaimRef.current = null;
      }

      // Sync fresh server doc to verify whether another device/retry already applied our state
      const fresh = await fetchFreshRoomDoc(roomId).catch(() => null);
      if (fresh) {
        setActiveRoom((prev) => (prev?.id === roomId ? fresh : prev));
        const serverSeat = fresh.seats.find((s) => !s.isBot && s.uid === user.uid);
        if (serverSeat && Boolean(serverSeat.autoPlay) === enabled) {
          showToast(
            enabled ? 'Auto-Play enabled for your turns.' : "You're back in manual control!",
            enabled ? 'info' : 'success'
          );
          return;
        }
      }

      showToast(
        'Weak connection delayed control sync — tap Take Control again once signal improves.',
        'error'
      );
    },
    [activeRoom, user, profile.displayName, showToast]
  );

  const hostStartRoom = useCallback(
    async (fillBots: boolean) => {
      const currentRoom = activeRoomRef.current || activeRoom;
      if (!currentRoom || !user || currentRoom.status !== 'waiting') return;
      try {
        const started = await startMultiplayerRoom(currentRoom, fillBots);
        if (started && started.status === 'playing') {
          setActiveRoom(started);
          setPinnedRoomDocs((prev) => ({ ...prev, [started.id]: started }));
        }
      } catch (err) {
        const msg = formatFirestoreActionError(
          err,
          'Could not start this online match yet. Please tap Retry Start.'
        );
        showToast(msg, 'error');
        throw new Error(msg);
      }
    },
    [activeRoom, user, showToast]
  );

  const addWaitingRoomBot = useCallback(
    async (preferredColor?: PlayerColor) => {
      if (!activeRoom || !user || activeRoom.status !== 'waiting' || activeRoom.hostUid !== user.uid) {
        return;
      }
      try {
        await addBotToWaitingRoom(activeRoom, preferredColor);
      } catch (err) {
        showToast(formatFirestoreActionError(err, 'Could not add bot seat right now.'), 'error');
      }
    },
    [activeRoom, user, showToast]
  );

  const removeWaitingRoomBot = useCallback(
    async (botUid: string) => {
      if (!activeRoom || !user || activeRoom.status !== 'waiting' || activeRoom.hostUid !== user.uid) {
        return;
      }
      try {
        await removeBotFromWaitingRoom(activeRoom, botUid);
      } catch (err) {
        showToast(formatFirestoreActionError(err, 'Could not remove bot seat right now.'), 'error');
      }
    },
    [activeRoom, user, showToast]
  );

  const switchWaitingRoomTeam = useCallback(
    async (targetColor: PlayerColor): Promise<boolean> => {
      const currentRoom = activeRoomRef.current || activeRoom;
      if (!currentRoom || !user || currentRoom.status !== 'waiting') {
        return false;
      }
      const res = await switchWaitingRoomSeatColor(currentRoom, user.uid, targetColor);
      if (!res.ok) {
        if (res.message) showToast(res.message, 'info');
        return false;
      }
      const teamName = targetColor === 'red' || targetColor === 'yellow' ? 'Team Gold' : 'Team Blue';
      showToast(`Switched to ${teamName} (${targetColor.toUpperCase()}).`, 'success');
      return true;
    },
    [activeRoom, user, showToast]
  );

  const updateWaitingRoomNoMercyConfig = useCallback(
    async (nextNoMercy: NoMercyConfig) => {
      if (!activeRoom || !user || activeRoom.status !== 'waiting' || activeRoom.hostUid !== user.uid) {
        return;
      }
      try {
        await updateWaitingRoomNoMercy(activeRoom, nextNoMercy);
      } catch (err) {
        showToast(formatFirestoreActionError(err, 'Could not update No Mercy deck right now.'), 'error');
      }
    },
    [activeRoom, user, showToast]
  );

  const syncActiveRoomNow = useCallback(async (): Promise<boolean> => {
    const roomId = activeRoomRef.current?.id || activeRoomId;
    if (!roomId) return false;
    await reconnectFirestore().catch(() => {});
    const fresh = await fetchFreshRoomDoc(roomId).catch(() => null);
    if (!fresh) return false;
    lastServerRoomSyncMsRef.current = Date.now();
    setActiveRoom(fresh);
    if (user && isRoomActiveForUser(fresh, user.uid)) {
      setPinnedRoomDocs((prev) => ({ ...prev, [roomId]: fresh }));
    }
    return true;
  }, [activeRoomId, user]);

  const submitMultiplayerTurn = useCallback(
    async (payload: {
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
    }): Promise<boolean> => {
      const targetRoom = activeRoomRef.current || activeRoom;
      if (!targetRoom) return false;
      const roomId = targetRoom.id;

      // Apply optimistic local state immediately so rolls & moves feel instant even on minimal 2G/3G links
      const optimisticEntry = {
        roomId,
        turnCount: payload.turnCount,
        turnPhase: payload.turnPhase,
        diceValue: payload.diceValue,
        turnIndex: payload.turnIndex,
        lastFxId:
          payload.noMercyState?.lastFx?.id != null
            ? String(payload.noMercyState.lastFx.id)
            : null,
        expiresAtMs: Date.now() + 18_000,
      };
      pendingOptimisticTurnRef.current = optimisticEntry;
      setActiveRoom((prev) => {
        if (!prev || prev.id !== roomId || prev.status !== 'playing') return prev;
        if (payload.turnCount < prev.turnCount) return prev;
        return {
          ...prev,
          ...(Array.isArray(payload.seats) && payload.seats.length > 0 ? { seats: payload.seats } : {}),
          tokens: payload.tokens,
          turnIndex: payload.turnIndex,
          diceValue: payload.diceValue,
          turnPhase: payload.turnPhase,
          consecutiveSixes: payload.consecutiveSixes,
          status: payload.status,
          winnerColor: payload.winnerColor,
          winnerUid: payload.winnerUid,
          lastActionText: payload.lastActionText,
          turnCount: payload.turnCount,
          ...(payload.noMercyState ? { noMercyState: payload.noMercyState } : {}),
          updatedAtMs: Date.now(),
        };
      });

      try {
        const committed = await updateMultiplayerTurn(roomId, payload);
        if (!committed) {
          if (pendingOptimisticTurnRef.current === optimisticEntry) {
            pendingOptimisticTurnRef.current = null;
          }
          // Server already had a newer turn or finished match — snap cleanly to authoritative server state
          const fresh = await fetchFreshRoomDoc(roomId).catch(() => null);
          if (fresh) {
            lastServerRoomSyncMsRef.current = Date.now();
            setActiveRoom(fresh);
          }
          return false;
        }
        // Keep the optimistic guard briefly until onSnapshot delivers the confirmed turn so a stale
        // pre-commit heartbeat snapshot cannot rubber-band 'move' back to 'roll'!
        if (pendingOptimisticTurnRef.current === optimisticEntry) {
          pendingOptimisticTurnRef.current = {
            ...optimisticEntry,
            expiresAtMs: Date.now() + 4500,
          };
        }
        return true;
      } catch (err) {
        if (pendingOptimisticTurnRef.current === optimisticEntry) {
          pendingOptimisticTurnRef.current = null;
        }
        // Reconcile optimistic state back to server truth on exhausted retries
        const fresh = await fetchFreshRoomDoc(roomId).catch(() => null);
        if (fresh) {
          lastServerRoomSyncMsRef.current = Date.now();
          setActiveRoom(fresh);
        }
        throw err;
      }
    },
    [activeRoom]
  );

  const sendChat = useCallback(
    async (text: string, kind: 'chat' | 'emote') => {
      if (!activeRoom || !user) return;
      const mySeat = activeRoom.seats.find((s) => s.uid === user.uid);
      const color: PlayerColor = mySeat ? mySeat.color : 'red';
      await sendRoomMessage(
        activeRoom,
        { uid: user.uid, name: profile.displayName, color },
        text,
        kind
      );
    },
    [activeRoom, user, profile.displayName]
  );

  const exitActiveRoom = useCallback(async () => {
    const roomToExit = activeRoomRef.current || activeRoom;
    const currentUser = user;
    const displayName = profile.displayName || 'Player';

    const clearToLobby = () => {
      setActiveRoomId(null);
      setActiveRoom(null);
      setRoomMessages([]);
      setActiveTab('lobby');
    };

    // Always clear active table view and transition to Home IMMEDIATELY so stepping out
    // is instant, responsive, and never races MatchArena unmounting with slow network calls.
    try {
      if (roomToExit && currentUser) {
        if (roomToExit.status === 'waiting') {
          const myWaitingSeat = Array.isArray(roomToExit.seats)
            ? roomToExit.seats.find((s) => !s.isBot && s.uid === currentUser.uid)
            : undefined;
          if (myWaitingSeat?.bonusPowerId && !pendingNoMercyBonusPowerRef.current) {
            setPendingNoMercyBonusPower(myWaitingSeat.bonusPowerId);
          }
          forfeitingRoomIdsRef.current.add(roomToExit.id);
          unpinActiveRoomId(currentUser.uid, roomToExit.id);
          setSubscribedActiveRooms((prev) => prev.filter((r) => r.id !== roomToExit.id));
          if (blockingActiveRoomRef.current?.id === roomToExit.id) {
            blockingActiveRoomRef.current = null;
          }
          clearToLobby();

          void leaveWaitingRoom(roomToExit, currentUser.uid, displayName).catch(() => {});
          return;
        }

        if (roomToExit.status === 'playing') {
          notifiedActiveRoomIdsRef.current.add(roomToExit.id);
          const safeSeats = Array.isArray(roomToExit.seats) ? roomToExit.seats : [];
          const safeTokens = roomToExit.tokens;
          const mySeatInExit = safeSeats.find((s) => !s.isBot && s.uid === currentUser.uid);
          const eliminated = roomToExit.noMercy?.enabled
            ? roomToExit.noMercyState?.eliminated
            : undefined;
          const scores = roomToExit.noMercy?.enabled
            ? roomToExit.noMercyState?.scores
            : undefined;
          const alreadyFinished = Boolean(
            mySeatInExit && safeTokens && isSeatFinished(mySeatInExit, safeTokens)
          );
          const alreadyEliminated = Boolean(mySeatInExit && eliminated?.[mySeatInExit.color]);
          const matchAlreadyCompleted = Boolean(
            safeSeats.length > 0 &&
              safeTokens &&
              shouldMatchBeCompleted(safeSeats, safeTokens, eliminated)
          );

          if (matchAlreadyCompleted) {
            forfeitingRoomIdsRef.current.add(roomToExit.id);
            unpinActiveRoomId(currentUser.uid, roomToExit.id);
            setSubscribedActiveRooms((prev) => prev.filter((r) => r.id !== roomToExit.id));
            if (blockingActiveRoomRef.current?.id === roomToExit.id) {
              blockingActiveRoomRef.current = null;
            }
            clearToLobby();

            const finalized = finalizeMatchStandings({
              seats: safeSeats,
              tokens: safeTokens,
              eliminatedColors: eliminated,
              scores,
              existingWinnerColor: roomToExit.winnerColor || '',
              existingWinnerUid: roomToExit.winnerUid || '',
            });
            const safeTurnIndex = Math.min(
              Math.max(0, roomToExit.turnIndex || 0),
              Math.max(0, finalized.finalSeats.length - 1)
            );
            void updateMultiplayerTurn(roomToExit.id, {
              seats: finalized.finalSeats,
              tokens: safeTokens,
              turnIndex: safeTurnIndex,
              diceValue: 0,
              turnPhase: 'roll',
              consecutiveSixes: 0,
              status: 'finished',
              winnerColor: finalized.winnerColor,
              winnerUid: finalized.winnerUid,
              lastActionText: 'Match complete!',
              turnCount: Math.min(10000, (roomToExit.turnCount || 0) + 1),
            }).catch(() => {});
            return;
          }

          if (alreadyFinished || alreadyEliminated) {
            unpinActiveRoomId(currentUser.uid, roomToExit.id);
            if (blockingActiveRoomRef.current?.id === roomToExit.id) {
              blockingActiveRoomRef.current = null;
            }
            clearToLobby();
            return;
          }

          // Intentional Step Out with Auto-Play ON:
          // 1. Mark intentionally stepped out so Home doesn't immediately pop up the Resume dialog modal
          //    (the clean green Rejoin banner at the top of Home stays ready whenever they want back in).
          // 2. Seed optimistic Auto-Play state & transition to Home IMMEDIATELY (zero unmount lag/crash risk).
          // 3. Commit Auto-Play presence to Firestore in the background with built-in retries.
          const nowMs = Date.now();
          const optimisticAutoPlayRoom: RoomDoc = {
            ...roomToExit,
            updatedAtMs: nowMs,
            seats: safeSeats.map((s) =>
              !s.isBot && s.uid === currentUser.uid
                ? { ...s, away: true, autoPlay: true, lastSeenMs: nowMs }
                : s
            ),
          };
          setLastSteppedOutRoomId(roomToExit.id);
          replacePinnedActiveRoomId(currentUser.uid, roomToExit.id);
          setPinnedRoomDocs({ [roomToExit.id]: optimisticAutoPlayRoom });
          blockingActiveRoomRef.current = optimisticAutoPlayRoom;

          clearToLobby();

          showToast(
            `Auto-Play is running in table ${roomToExit.roomCode}. Tap Rejoin anytime (no rewards if completed on Auto-Play).`,
            'info'
          );

          void updateRoomSeatPresence(
            roomToExit.id,
            currentUser.uid,
            { away: true, autoPlay: true, lastSeenMs: nowMs },
            `${displayName} stepped out — Auto-Play active.`
          ).catch(() => {});

          if (notifPrefsRef.current.enabled) {
            try {
              showDeviceNotificationAlert(
                `Match Running on Auto-Play · Table ${roomToExit.roomCode}`,
                'Auto-Play is covering your turns in Ludo Crown. Return anytime to take back control.',
                `autoplay-running-${roomToExit.id}`
              );
            } catch {
              // Best-effort browser alert
            }
          }
          return;
        }

        if (roomToExit.status === 'finished') {
          unpinActiveRoomId(currentUser.uid, roomToExit.id);
          setSubscribedActiveRooms((prev) => prev.filter((r) => r.id !== roomToExit.id));
          if (blockingActiveRoomRef.current?.id === roomToExit.id) {
            blockingActiveRoomRef.current = null;
          }
        }
      }
    } catch {
      // Guarantee clean return to Home even if room snapshot was partial or mid-transition
    }

    clearToLobby();
  }, [activeRoom, user, replacePinnedActiveRoomId, unpinActiveRoomId, profile.displayName, showToast]);

  const cancelRoomConnection = useCallback(() => {
    const staleId = activeRoomId;
    if (user && staleId) {
      const knownPlaying =
        (activeRoom?.id === staleId && activeRoom.status === 'playing') ||
        pinnedRoomDocs[staleId]?.status === 'playing';
      if (!knownPlaying) {
        unpinActiveRoomId(user.uid, staleId);
      }
    }
    setActiveRoomId(null);
    setActiveRoom(null);
    setRoomMessages([]);
    setActiveTab('lobby');
  }, [activeRoomId, activeRoom, pinnedRoomDocs, user, unpinActiveRoomId]);

  const rematchOnlineRoom = useCallback(
    async (finishedRoom: RoomDoc) => {
      if (!user) {
        showToast('Sign in with Google to start an online rematch.', 'info');
        return;
      }
      if (matchEntryLockRef.current) return;
      const run = async () => {
        try {
          const effectiveProfile = profile.uid === user.uid ? profile : { ...profile, uid: user.uid };
          if (finishedRoom.visibility === 'public') {
            const code = await findOrCreateQuickMatch(effectiveProfile, {
              mode: finishedRoom.mode,
              maxPlayers: finishedRoom.maxPlayers,
              entryStake: finishedRoom.entryStake,
              noMercy: finishedRoom.noMercy,
              teamMode: Boolean(finishedRoom.teamMode),
            });
            replacePinnedActiveRoomId(user.uid, code);
            setOfflineMatch(null);
            setActiveRoomId(code);
            setActiveTab('play');
            showToast(`Rematch table ${code} ready!`, 'success');
            return;
          }

          const code = await createMultiplayerRoom(effectiveProfile, {
            visibility: 'private',
            mode: finishedRoom.mode,
            maxPlayers: finishedRoom.maxPlayers,
            entryStake: finishedRoom.entryStake,
            noMercy: finishedRoom.noMercy,
            teamMode: Boolean(finishedRoom.teamMode),
          });
          replacePinnedActiveRoomId(user.uid, code);
          const freshRoom: RoomDoc = {
            id: code,
            roomCode: code,
            hostUid: effectiveProfile.uid,
            visibility: 'private',
            mode: finishedRoom.mode,
            maxPlayers: finishedRoom.maxPlayers,
            entryStake: finishedRoom.entryStake,
            ...(finishedRoom.teamMode ? { teamMode: true } : {}),
            status: 'waiting',
            openPublic: false,
            playerUids: [effectiveProfile.uid],
            seats: [
              {
                uid: effectiveProfile.uid,
                name: effectiveProfile.displayName,
                avatarId: effectiveProfile.avatarId,
                avatarFrame: effectiveProfile.avatarFrame,
                color: 'red',
                pinSkin: effectiveProfile.pinSkin || 'pin_classic',
                moveFxId: effectiveProfile.moveFxId || 'move_classic',
                captureFxId: effectiveProfile.captureFxId || 'capture_classic',
                isBot: false,
                elo: effectiveProfile.elo,
              },
            ],
            tokens: {
              red: [-1, -1, -1, -1],
              green: [-1, -1, -1, -1],
              yellow: [-1, -1, -1, -1],
              blue: [-1, -1, -1, -1],
            },
            turnIndex: 0,
            diceValue: 0,
            turnPhase: 'roll',
            consecutiveSixes: 0,
            winnerColor: '',
            winnerUid: '',
            lastActionText: '',
            turnCount: 0,
            ...(finishedRoom.noMercy ? { noMercy: finishedRoom.noMercy } : {}),
          };

          setOfflineMatch(null);
          setActiveRoomId(code);
          setActiveTab('play');

          const otherHumans = finishedRoom.seats.filter(
            (s) => !s.isBot && s.uid !== effectiveProfile.uid
          );
          if (otherHumans.length > 0) {
            await Promise.allSettled(
              otherHumans.map((seat) => sendRoomInviteDoc(freshRoom, effectiveProfile, seat.uid))
            );
            showToast(
              `Rematch table ${code} open! Invited ${otherHumans.length} friend${otherHumans.length > 1 ? 's' : ''}.`,
              'success'
            );
          } else {
            showToast(`Fresh rematch table ${code} created!`, 'success');
          }
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Unable to create rematch table.', 'error');
        }
      };

      matchEntryLockRef.current = true;
      try {
        if (await guardSingleActiveMatch('Start Rematch', run)) {
          return;
        }
        await run();
      } finally {
        matchEntryLockRef.current = false;
      }
    },
    [user, profile, replacePinnedActiveRoomId, showToast, guardSingleActiveMatch]
  );

  const offlineSnapshotTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistOfflineSnapshotToStorage = useCallback((snapshot: PausedOfflineSnapshot | null) => {
    try {
      if (snapshot && snapshot.status === 'playing') {
        sessionStorage.setItem(PAUSED_OFFLINE_STORAGE_KEY, JSON.stringify(snapshot));
      } else {
        sessionStorage.removeItem(PAUSED_OFFLINE_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveOfflineGameSnapshot = useCallback(
    (snapshot: PausedOfflineSnapshot) => {
      pausedOfflineSnapshotRef.current = snapshot;
      if (offlineSnapshotTimerRef.current) {
        clearTimeout(offlineSnapshotTimerRef.current);
      }
      // Defer JSON serialization off the critical hop animation frame and avoid full-app context broadcast mid-turn
      offlineSnapshotTimerRef.current = setTimeout(() => {
        offlineSnapshotTimerRef.current = null;
        persistOfflineSnapshotToStorage(pausedOfflineSnapshotRef.current);
      }, 350);
    },
    [persistOfflineSnapshotToStorage]
  );

  const clearOfflineGameSnapshot = useCallback(() => {
    if (offlineSnapshotTimerRef.current) {
      clearTimeout(offlineSnapshotTimerRef.current);
      offlineSnapshotTimerRef.current = null;
    }
    pausedOfflineSnapshotRef.current = null;
    setPausedOfflineSnapshot(null);
    persistOfflineSnapshotToStorage(null);
  }, [persistOfflineSnapshotToStorage]);

  const pauseOfflineMatchToHome = useCallback(
    (snapshot: PausedOfflineSnapshot) => {
      if (offlineSnapshotTimerRef.current) {
        clearTimeout(offlineSnapshotTimerRef.current);
        offlineSnapshotTimerRef.current = null;
      }
      const stamped = { ...snapshot, savedAtMs: Date.now() };
      pausedOfflineSnapshotRef.current = stamped;
      setPausedOfflineSnapshot(stamped);
      persistOfflineSnapshotToStorage(stamped);
      setOfflineMatch(null);
      setActiveTab('lobby');
      showToast('Match paused — tap Resume on Home anytime.', 'info');
    },
    [persistOfflineSnapshotToStorage, setOfflineMatch, showToast]
  );

  const resumeOfflineMatch = useCallback(() => {
    const snap = pausedOfflineSnapshotRef.current;
    if (!snap || snap.status !== 'playing') return;
    setActiveRoomId(null);
    setActiveRoom(null);
    setOfflineMatch(snap.config);
    setActiveTab('play');
  }, [setOfflineMatch]);

  const launchOfflinePractice = useCallback(
    (config: OfflineMatchConfig) => {
      const run = () => {
        const armedBonus =
          config.noMercy?.enabled && !config.bonusPowerId
            ? pendingNoMercyBonusPowerRef.current
            : config.bonusPowerId;
        const resolvedConfig: OfflineMatchConfig = armedBonus
          ? { ...config, bonusPowerId: armedBonus }
          : config;
        if (config.noMercy?.enabled && pendingNoMercyBonusPowerRef.current) {
          setPendingNoMercyBonusPower(null);
        }
        clearOfflineGameSnapshot();
        setActiveRoomId(null);
        setActiveRoom(null);
        setOfflineMatch(resolvedConfig);
        setActiveTab('play');
      };
      const label = config.passAndPlay
        ? 'Start Pass & Play'
        : config.tournamentContext
          ? 'Start Cup Match'
          : 'Start VS Computer';

      if (bypassActiveMatchGuardRef.current) {
        run();
        return;
      }

      // Immediate synchronous guard if a blocking online match is already known
      if (blockingActiveRoomRef.current) {
        setActiveMatchConflict({
          actionLabel: label,
          room: blockingActiveRoomRef.current,
          onConfirmNewMatch: run,
        });
        return;
      }

      // Also verify live if signed in so an active match on Auto-Play can never be bypassed
      if (user) {
        guardSingleActiveMatch(label, run)
          .then((blocked) => {
            if (!blocked) run();
          })
          .catch(() => {
            run();
          });
        return;
      }

      run();
    },
    [user, guardSingleActiveMatch, clearOfflineGameSnapshot, setOfflineMatch]
  );

  const closeOfflineMatch = useCallback(() => {
    clearOfflineGameSnapshot();
    setOfflineMatch(null);
    setActiveTab('lobby');
  }, [clearOfflineGameSnapshot, setOfflineMatch]);

  // =========================================================================
  // LEADERBOARD & TOURNAMENTS
  // =========================================================================

  const refreshLeaderboard = useCallback(async () => {
    if (!user) return;
    const rows = await fetchPublicLeaderboard();
    setRawLeaderboard(rows);
    setPresenceNowMs(Date.now());
  }, [user]);

  const refreshTournaments = useCallback(async () => {
    if (!user) return;
    const rows = await fetchPublicTournaments();
    setTournaments(rows);
  }, [user]);

  const hostNewTournament = useCallback(
    async (title: string, tier: LeagueTier, maxEntrants: 4 | 8) => {
      if (!user) {
        showToast('Sign in with Google to organize competitive tournaments.', 'info');
        return;
      }
      const effectiveProfile = profile.uid === user.uid ? profile : { ...profile, uid: user.uid };
      const created = await createTournament(effectiveProfile, title, tier, maxEntrants);
      setTournaments((prev) => [created, ...prev]);
      showToast(`Tournament "${created.title}" is now open for registration.`, 'success');
    },
    [user, profile, showToast]
  );

  const registerForTournament = useCallback(
    async (tournament: TournamentDoc, useFreeTicket: boolean): Promise<boolean> => {
      if (!user) {
        showToast('Sign in with Google to register for competitive leagues.', 'info');
        return false;
      }
      if (tournament.entrantUids.includes(user.uid)) return true;

      if (useFreeTicket) {
        if (wallet.freeTournamentTickets < 1) {
          showToast('No free tournament tickets available. Watch a rewarded video to earn one!', 'info');
          return false;
        }
      } else if (wallet.coins < tournament.entryFee) {
        showToast('Not enough coins for entry fee. Use a free Ad Ticket instead!', 'error');
        return false;
      }

      const effectiveProfile = profile.uid === user.uid ? profile : { ...profile, uid: user.uid };
      const updated = await joinTournamentDoc(tournament, effectiveProfile);
      const nextWallet: UserWallet = {
        ...wallet,
        coins: useFreeTicket ? wallet.coins : wallet.coins - tournament.entryFee,
        freeTournamentTickets: useFreeTicket
          ? wallet.freeTournamentTickets - 1
          : wallet.freeTournamentTickets,
      };
      setWallet(nextWallet);
      await updateWalletEconomy(user.uid, {
        coins: nextWallet.coins,
        gems: nextWallet.gems,
        unlockedCosmetics: nextWallet.unlockedCosmetics,
        freeTournamentTickets: nextWallet.freeTournamentTickets,
      });
      setTournaments((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      showToast(`Registered for ${tournament.title}!`, 'success');
      return true;
    },
    [user, wallet, profile, showToast]
  );

  // =========================================================================
  // REAL-TIME FRIENDS & ROOM INVITATIONS
  // =========================================================================

  const sendFriendRequest = useCallback(
    async (target: Pick<PlayerProfile, 'uid' | 'displayName' | 'avatarId'>) => {
      if (!user) {
        showToast('Sign in with Google to add friends and send invites.', 'info');
        return;
      }
      try {
        const effectiveProfile = profile.uid === user.uid ? profile : { ...profile, uid: user.uid };
        const outcome = await sendFriendRequestDoc(effectiveProfile, target);
        if (outcome === 'accepted') {
          tabletopAudio.playSafeStar();
          showToast(`${target.displayName} joined your squad!`, 'success');
        } else {
          showToast(`Friend request sent to ${target.displayName}!`, 'success');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to send friend request.', 'error');
      }
    },
    [user, profile, showToast]
  );

  const acceptFriend = useCallback(
    async (friendshipId: string, friendName: string) => {
      if (!user) return;
      await acceptFriendRequestDoc(friendshipId);
      tabletopAudio.playSafeStar();
      showToast(`${friendName} joined your squad!`, 'success');
    },
    [user, showToast]
  );

  const removeFriend = useCallback(
    async (friendshipId: string) => {
      if (!user) return;
      await removeFriendshipDoc(friendshipId);
      showToast('Updated your friends list.', 'info');
    },
    [user, showToast]
  );

  const inviteFriendToPlay = useCallback(
    async (friendUid: string, friendName: string) => {
      if (!user) {
        showToast('Sign in with Google to invite friends to a table.', 'info');
        return;
      }
      if (matchEntryLockRef.current) return;
      const run = async () => {
        try {
          const effectiveProfile = profile.uid === user.uid ? profile : { ...profile, uid: user.uid };
          let targetRoom = activeRoom && activeRoom.status === 'waiting' ? activeRoom : null;
          if (!targetRoom) {
            const code = await createMultiplayerRoom(effectiveProfile, {
              visibility: 'private',
              mode: 'classic',
              maxPlayers: 4,
              entryStake: 100,
            });
            replacePinnedActiveRoomId(user.uid, code);
            setOfflineMatch(null);
            setActiveRoomId(code);
            setActiveTab('play');
            targetRoom = {
              id: code,
              roomCode: code,
              hostUid: effectiveProfile.uid,
              visibility: 'private',
              mode: 'classic',
              maxPlayers: 4,
              entryStake: 100,
              status: 'waiting',
              openPublic: false,
              playerUids: [effectiveProfile.uid],
              seats: [
                {
                  uid: effectiveProfile.uid,
                  name: effectiveProfile.displayName,
                  avatarId: effectiveProfile.avatarId,
                  avatarFrame: effectiveProfile.avatarFrame,
                  color: 'red',
                  isBot: false,
                  elo: effectiveProfile.elo,
                },
              ],
              tokens: { red: [-1, -1, -1, -1], green: [-1, -1, -1, -1], yellow: [-1, -1, -1, -1], blue: [-1, -1, -1, -1] },
              turnIndex: 0,
              diceValue: 0,
              turnPhase: 'roll',
              consecutiveSixes: 0,
              winnerColor: '',
              winnerUid: '',
              lastActionText: '',
              turnCount: 0,
            };
          }
          await sendRoomInviteDoc(targetRoom, effectiveProfile, friendUid);
          tabletopAudio.playTokenMove();
          const targetProfile = leaderboard.find((p) => p.uid === friendUid);
          const friendPresence = resolvePlayerPresence(targetProfile, Date.now());
          if (!friendPresence.isOnline) {
            showToast(
              `Invite sent to ${friendName} (currently offline) — auto-expires in 2 min.`,
              'info'
            );
          } else if (friendPresence.status === 'in_match') {
            showToast(
              `Invite sent to ${friendName} (in a match) — expires in 2 min.`,
              'info'
            );
          } else {
            showToast(`Table invite (${targetRoom.roomCode}) sent to ${friendName}!`, 'success');
          }
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Could not send table invite.', 'error');
        }
      };

      matchEntryLockRef.current = true;
      try {
        const hasOpenWaitingRoom = Boolean(activeRoom && activeRoom.status === 'waiting');
        if (!hasOpenWaitingRoom && (await guardSingleActiveMatch(`Invite ${friendName} to New Table`, run))) {
          return;
        }
        await run();
      } finally {
        matchEntryLockRef.current = false;
      }
    },
    [user, activeRoom, profile, leaderboard, replacePinnedActiveRoomId, showToast, guardSingleActiveMatch]
  );

  const acceptRoomInvite = useCallback(
    async (invite: RoomInviteDoc) => {
      if (!user) {
        showToast('Sign in with Google to accept table invites.', 'info');
        return;
      }
      if (matchEntryLockRef.current) return;
      if (getInviteRemainingMs(invite, Date.now()) <= 0) {
        await deleteRoomInviteDoc(invite.id).catch(() => {});
        showToast('This table invite has expired.', 'info');
        return;
      }
      const run = async () => {
        try {
          const effectiveProfile = profile.uid === user.uid ? profile : { ...profile, uid: user.uid };
          const room = await joinRoomByCode(invite.roomCode, effectiveProfile);
          setArenaMode(room.noMercy?.enabled ? 'no_mercy' : 'classic');
          replacePinnedActiveRoomId(user.uid, room.id);
          await respondToRoomInviteDoc(invite.id, 'accepted').catch(() => {});
          setOfflineMatch(null);
          setActiveRoomId(room.id);
          setActiveTab('play');
          tabletopAudio.playSafeStar();
          showToast(
            `Joined ${invite.fromName}'s ${room.noMercy?.enabled ? 'No Mercy ' : ''}table (${room.roomCode})!`,
            'success'
          );
        } catch (err) {
          // Room already started, closed, or full — clear stale invite cleanly
          await deleteRoomInviteDoc(invite.id).catch(() => {});
          showToast(
            err instanceof Error
              ? err.message
              : 'This table invite has expired or the match already started.',
            'error'
          );
        }
      };
      matchEntryLockRef.current = true;
      try {
        if (await guardSingleActiveMatch(`Join ${invite.fromName}'s Table`, run, invite.roomCode)) {
          return;
        }
        await run();
      } finally {
        matchEntryLockRef.current = false;
      }
    },
    [user, profile, setArenaMode, replacePinnedActiveRoomId, showToast, guardSingleActiveMatch]
  );

  const declineRoomInvite = useCallback(
    async (inviteId: string) => {
      if (!user) return;
      await deleteRoomInviteDoc(inviteId).catch(() => {});
    },
    [user]
  );

  // =========================================================================
  // PUSH NOTIFICATIONS (FCM + WEB OPT-IN)
  // =========================================================================

  const enablePushNotifications = useCallback(async (): Promise<boolean> => {
    const nextPrefs: NotificationPreferences = {
      ...notificationPrefs,
      enabled: true,
    };
    const res = await registerForPushNotifications({
      onToken: (token, platform) => {
        if (user) {
          savePushSubscriptionDoc(user.uid, {
            token,
            platform,
            enabled: true,
            roomInvites: notifPrefsRef.current.roomInvites,
            friendRequests: notifPrefsRef.current.friendRequests,
            dailyRewards: notifPrefsRef.current.dailyRewards,
          }).catch(() => {});
        }
      },
      onForegroundMessage: (title, body) => {
        tabletopAudio.playSafeStar();
        showToast(`${title}: ${body}`, 'info');
      },
      onNotificationTap: (targetTab) => {
        setActiveTab(targetTab);
      },
    });

    if (res.granted) {
      setNotificationPermission('granted');
      setNotificationPrefs(nextPrefs);
      saveNotificationPrefsLocal(nextPrefs);
      if (user) {
        savePushSubscriptionDoc(user.uid, {
          token: res.token || getStoredFcmToken() || 'web_browser_opt_in',
          platform: isCapacitorNativeApp() ? 'android' : 'web',
          ...nextPrefs,
        }).catch(() => {});
      }
      showToast('Push notifications enabled for invites, friends & daily gifts!', 'success');
      return true;
    }

    const refreshedPerm = await getNotificationPermissionState();
    setNotificationPermission(refreshedPerm);
    showToast(res.reason || 'Notifications were not enabled.', 'info');
    return false;
  }, [notificationPrefs, user, showToast]);

  const updateNotificationPref = useCallback(
    async (key: keyof Omit<NotificationPreferences, 'enabled'>, value: boolean) => {
      const next: NotificationPreferences = {
        ...notificationPrefs,
        [key]: value,
      };
      setNotificationPrefs(next);
      saveNotificationPrefsLocal(next);
      if (user && next.enabled) {
        await savePushSubscriptionDoc(user.uid, {
          token: getStoredFcmToken() || 'web_browser_opt_in',
          platform: isCapacitorNativeApp() ? 'android' : 'web',
          ...next,
        }).catch(() => {});
      }
    },
    [notificationPrefs, user]
  );

  // =========================================================================
  // ANDROID ADMOB & REWARDED VIDEO PLACEMENTS
  // =========================================================================

  const creditAdQuotaAndGrant = useCallback(
    async (
      coinsDelta: number,
      gemsDelta: number,
      ticketsDelta: number,
      rerollTokensDelta: number,
      onComplete: () => void,
      crownPassXpDelta = 0
    ) => {
      const today = getTodayDateString();
      const currentRerollTokens = Math.max(0, Math.min(MAX_REROLL_TOKENS, wallet.rerollTokens ?? 0));
      const nextRerollTokens = Math.max(
        0,
        Math.min(MAX_REROLL_TOKENS, currentRerollTokens + rerollTokensDelta)
      );
      const countToday = wallet.adDate === today ? wallet.adRewardedCountToday + 1 : 1;
      const isCurrentCpSeason = wallet.crownPassSeasonId === crownPassSeason.seasonId;
      const nextCpXp = Math.min(
        100000,
        (isCurrentCpSeason ? wallet.crownPassXp ?? 0 : 0) + crownPassXpDelta
      );
      const nextCpClaimed = isCurrentCpSeason && Array.isArray(wallet.crownPassClaimed) ? wallet.crownPassClaimed : [];
      const nextCpRoyal = isCurrentCpSeason ? Boolean(wallet.crownPassRoyalUnlocked) : false;

      const nextWallet: UserWallet = {
        ...wallet,
        coins: wallet.coins + coinsDelta,
        gems: wallet.gems + gemsDelta,
        freeTournamentTickets: Math.min(20, wallet.freeTournamentTickets + ticketsDelta),
        rerollTokens: nextRerollTokens,
        adRewardedCountToday: Math.min(50, countToday),
        adDate: today,
        ...(crownPassXpDelta > 0
          ? {
              crownPassSeasonId: crownPassSeason.seasonId,
              crownPassXp: nextCpXp,
              crownPassClaimed: nextCpClaimed,
              crownPassRoyalUnlocked: nextCpRoyal,
            }
          : {}),
      };
      setWallet(nextWallet);
      tabletopAudio.playCoinReward();
      if (user) {
        await updateWalletAdReward(user.uid, {
          coins: nextWallet.coins,
          gems: nextWallet.gems,
          adRewardedCountToday: nextWallet.adRewardedCountToday,
          adDate: nextWallet.adDate,
          freeTournamentTickets: nextWallet.freeTournamentTickets,
          rerollTokens: nextRerollTokens,
          ...(crownPassXpDelta > 0
            ? {
                crownPassSeasonId: nextWallet.crownPassSeasonId,
                crownPassXp: nextWallet.crownPassXp,
                crownPassClaimed: nextWallet.crownPassClaimed,
                crownPassRoyalUnlocked: nextWallet.crownPassRoyalUnlocked,
              }
            : {}),
        }).catch(() => {});
      }
      onComplete();
    },
    [wallet, user, crownPassSeason.seasonId]
  );

  const consumeRerollToken = useCallback((): boolean => {
    const currentTokens = Math.max(0, Math.min(MAX_REROLL_TOKENS, wallet.rerollTokens ?? 0));
    if (currentTokens < 1) return false;
    const nextTokens = currentTokens - 1;
    const nextWallet: UserWallet = {
      ...wallet,
      rerollTokens: nextTokens,
    };
    setWallet(nextWallet);
    if (user) {
      updateWalletEconomy(user.uid, {
        coins: nextWallet.coins,
        gems: nextWallet.gems,
        unlockedCosmetics: nextWallet.unlockedCosmetics,
        freeTournamentTickets: nextWallet.freeTournamentTickets,
        rerollTokens: nextTokens,
      }).catch(() => {});
    }
    return true;
  }, [wallet, user]);

  const triggerRewardedAd = useCallback(
    (placementId: RewardedPlacementId, onRewardEarned: () => void) => {
      const currentRerollTokens = Math.max(0, Math.min(MAX_REROLL_TOKENS, wallet.rerollTokens ?? 0));
      if (placementId === 'reroll_token' && currentRerollTokens >= MAX_REROLL_TOKENS) {
        showToast(`Re-Roll Tokens full (${MAX_REROLL_TOKENS}/${MAX_REROLL_TOKENS})!`, 'info');
        return;
      }

      const today = getTodayDateString();
      const countToday = wallet.adDate === today ? wallet.adRewardedCountToday : 0;
      if (countToday >= ADMOB_CONFIG.dailyRewardedCap) {
        showToast('Daily rewarded video limit reached. Check back tomorrow!', 'info');
        return;
      }

      const spec = REWARDED_PLACEMENTS[placementId];
      const bonusCoins =
        placementId === 'low_coin_rescue'
          ? 300
          : placementId === 'daily_bonus_coins'
            ? 250
            : placementId === 'match_consolation'
              ? 150
              : 0;
      const bonusGems = placementId === 'bonus_gems' ? 5 : 0;
      const bonusTickets = placementId === 'free_tournament_ticket' ? 1 : 0;
      const bonusRerollTokens = placementId === 'reroll_token' ? 1 : 0;
      const bonusCrownXp = placementId === 'crown_pass_xp_boost' ? CROWN_PASS_AD_BOOST_XP : 0;

      // If running inside Capacitor or Android WebView wrapper with native AdMob SDK
      if (hasNativeAndroidAdBridge()) {
        if (rewardedLoadingRef.current) return;
        rewardedLoadingRef.current = true;
        showToast('Loading rewarded video...', 'info');
        showNativeRewardedAd(placementId)
          .then((res) => {
            if (res?.earned) {
              trackAnalyticsEvent('ad_reward_earned', {
                placement_id: placementId,
                coins: bonusCoins,
                gems: bonusGems,
                tickets: bonusTickets,
                reroll_tokens: bonusRerollTokens,
                crown_xp: bonusCrownXp,
              });
              creditAdQuotaAndGrant(
                bonusCoins,
                bonusGems,
                bonusTickets,
                bonusRerollTokens,
                onRewardEarned,
                bonusCrownXp
              );
            } else if (res?.dismissedEarly) {
              showToast('Watch the full ad to claim your reward.', 'info');
            } else if (res?.error) {
              showToast('No video ad ready right now. Please try again shortly.', 'info');
            }
          })
          .finally(() => {
            rewardedLoadingRef.current = false;
          });
        return;
      }

      // Smooth cross-platform web preview placement modal
      setAdModal({
        kind: 'rewarded',
        placementId,
        title: spec.title,
        rewardLabel: spec.rewardLabel,
        unitId: ADMOB_CONFIG.rewardedUnitId,
        durationSeconds: spec.durationSeconds,
        onComplete: () => {
          setAdModal(null);
          trackAnalyticsEvent('ad_reward_earned', {
            placement_id: placementId,
            coins: bonusCoins,
            gems: bonusGems,
            tickets: bonusTickets,
            reroll_tokens: bonusRerollTokens,
            crown_xp: bonusCrownXp,
          });
          creditAdQuotaAndGrant(
            bonusCoins,
            bonusGems,
            bonusTickets,
            bonusRerollTokens,
            onRewardEarned,
            bonusCrownXp
          );
        },
        onDismiss: () => setAdModal(null),
      });
    },
    [wallet.adDate, wallet.adRewardedCountToday, wallet.rerollTokens, showToast, creditAdQuotaAndGrant]
  );

  // =========================================================================
  // 30-DAY CROWN PASS STATE & ACTIONS
  // =========================================================================

  const isCurrentCrownSeason = wallet.crownPassSeasonId === crownPassSeason.seasonId;
  const crownPassXp = isCurrentCrownSeason ? Math.max(0, wallet.crownPassXp ?? 0) : 0;
  const crownPassClaimed = useMemo(
    () => (isCurrentCrownSeason && Array.isArray(wallet.crownPassClaimed) ? wallet.crownPassClaimed : []),
    [isCurrentCrownSeason, wallet.crownPassClaimed]
  );
  const crownPassRoyalUnlocked = isCurrentCrownSeason && Boolean(wallet.crownPassRoyalUnlocked);
  const crownPassTier = useMemo(() => computeCrownPassTier(crownPassXp), [crownPassXp]);

  const crownPassClaimableCount = useMemo(() => {
    let count = 0;
    for (const def of CROWN_PASS_TIERS) {
      if (def.tier > crownPassTier) break;
      if (!crownPassClaimed.includes(getCrownPassClaimKey(def.tier, 'free'))) count++;
      if (crownPassRoyalUnlocked && !crownPassClaimed.includes(getCrownPassClaimKey(def.tier, 'royal'))) {
        count++;
      }
    }
    return count;
  }, [crownPassTier, crownPassClaimed, crownPassRoyalUnlocked]);

  const claimCrownPassTier = useCallback(
    async (tier: number, track: 'free' | 'royal'): Promise<boolean> => {
      const def = CROWN_PASS_TIERS.find((t) => t.tier === tier);
      if (!def) return false;
      if (tier > crownPassTier) {
        showToast(`Reach Tier ${tier} to unlock this reward!`, 'info');
        return false;
      }
      if (track === 'royal' && !crownPassRoyalUnlocked) {
        showToast(`Unlock the Royal Crown Track (${CROWN_PASS_ROYAL_UNLOCK_GEMS} Gems) first!`, 'info');
        return false;
      }
      const key = getCrownPassClaimKey(tier, track);
      if (crownPassClaimed.includes(key)) return false;

      const reward = track === 'royal' ? def.royal : def.free;
      const nextClaimed = [...crownPassClaimed, key].slice(0, 64);
      let nextCosmetics = wallet.unlockedCosmetics;
      if (reward.cosmeticId && !nextCosmetics.includes(reward.cosmeticId)) {
        nextCosmetics = [...nextCosmetics, reward.cosmeticId];
      }
      const nextTickets = Math.min(20, wallet.freeTournamentTickets + (reward.tickets ?? 0));
      const nextRerolls = Math.min(MAX_REROLL_TOKENS, (wallet.rerollTokens ?? 0) + (reward.rerollTokens ?? 0));

      const nextWallet: UserWallet = {
        ...wallet,
        coins: wallet.coins + (reward.coins ?? 0),
        gems: wallet.gems + (reward.gems ?? 0),
        unlockedCosmetics: nextCosmetics,
        freeTournamentTickets: nextTickets,
        rerollTokens: nextRerolls,
        crownPassSeasonId: crownPassSeason.seasonId,
        crownPassXp,
        crownPassClaimed: nextClaimed,
        crownPassRoyalUnlocked,
      };
      setWallet(nextWallet);
      tabletopAudio.playCoinReward();

      if (user) {
        await updateWalletCrownPassAndReferral(user.uid, {
          coins: nextWallet.coins,
          gems: nextWallet.gems,
          unlockedCosmetics: nextCosmetics,
          freeTournamentTickets: nextTickets,
          rerollTokens: nextRerolls,
          crownPassSeasonId: crownPassSeason.seasonId,
          crownPassXp,
          crownPassClaimed: nextClaimed,
          crownPassRoyalUnlocked,
        }).catch(() => {});
      }

      trackAnalyticsEvent('crown_pass_tier_claim', {
        season_id: crownPassSeason.seasonId,
        tier,
        track,
      });
      showToast(`Tier ${tier} ${track === 'royal' ? 'Royal' : 'Free'} Reward claimed: ${reward.label}!`, 'success');
      return true;
    },
    [wallet, user, crownPassSeason.seasonId, crownPassTier, crownPassXp, crownPassClaimed, crownPassRoyalUnlocked, showToast]
  );

  const claimAllCrownPassRewards = useCallback(async (): Promise<number> => {
    const claimedSet = new Set(crownPassClaimed);
    let claimedCount = 0;
    let totalCoins = 0;
    let totalGems = 0;
    let totalTickets = 0;
    let totalRerolls = 0;
    const newlyUnlockedCosmetics: string[] = [];

    for (const def of CROWN_PASS_TIERS) {
      if (def.tier > crownPassTier) break;
      const tracks: ('free' | 'royal')[] = crownPassRoyalUnlocked ? ['free', 'royal'] : ['free'];
      for (const track of tracks) {
        const key = getCrownPassClaimKey(def.tier, track);
        if (claimedSet.has(key)) continue;
        claimedSet.add(key);
        claimedCount++;
        const reward = track === 'royal' ? def.royal : def.free;
        totalCoins += reward.coins ?? 0;
        totalGems += reward.gems ?? 0;
        totalTickets += reward.tickets ?? 0;
        totalRerolls += reward.rerollTokens ?? 0;
        if (
          reward.cosmeticId &&
          !wallet.unlockedCosmetics.includes(reward.cosmeticId) &&
          !newlyUnlockedCosmetics.includes(reward.cosmeticId)
        ) {
          newlyUnlockedCosmetics.push(reward.cosmeticId);
        }
      }
    }

    if (claimedCount === 0) return 0;

    const nextClaimed = Array.from(claimedSet).slice(0, 64);
    const nextCosmetics =
      newlyUnlockedCosmetics.length > 0
        ? [...wallet.unlockedCosmetics, ...newlyUnlockedCosmetics].slice(0, 100)
        : wallet.unlockedCosmetics;
    const nextTickets = Math.min(20, wallet.freeTournamentTickets + totalTickets);
    const nextRerolls = Math.min(MAX_REROLL_TOKENS, (wallet.rerollTokens ?? 0) + totalRerolls);

    const nextWallet: UserWallet = {
      ...wallet,
      coins: wallet.coins + totalCoins,
      gems: wallet.gems + totalGems,
      unlockedCosmetics: nextCosmetics,
      freeTournamentTickets: nextTickets,
      rerollTokens: nextRerolls,
      crownPassSeasonId: crownPassSeason.seasonId,
      crownPassXp,
      crownPassClaimed: nextClaimed,
      crownPassRoyalUnlocked,
    };

    setWallet(nextWallet);
    tabletopAudio.playCoinReward();

    if (user) {
      await updateWalletCrownPassAndReferral(user.uid, {
        coins: nextWallet.coins,
        gems: nextWallet.gems,
        unlockedCosmetics: nextCosmetics,
        freeTournamentTickets: nextTickets,
        rerollTokens: nextRerolls,
        crownPassSeasonId: crownPassSeason.seasonId,
        crownPassXp,
        crownPassClaimed: nextClaimed,
        crownPassRoyalUnlocked,
      }).catch(() => {});
    }

    trackAnalyticsEvent('crown_pass_claim_all', {
      season_id: crownPassSeason.seasonId,
      count: claimedCount,
      coins: totalCoins,
      gems: totalGems,
    });

    const parts: string[] = [];
    if (totalCoins > 0) parts.push(`+${totalCoins.toLocaleString()} Coins`);
    if (totalGems > 0) parts.push(`+${totalGems} Gems`);
    if (totalTickets > 0) parts.push(`+${totalTickets} Cup Pass${totalTickets > 1 ? 'es' : ''}`);
    if (totalRerolls > 0) parts.push(`+${totalRerolls} Re-Roll`);
    if (newlyUnlockedCosmetics.includes('pin_crown_sovereign')) parts.push('Crown Sovereign Pin');
    if (newlyUnlockedCosmetics.includes('pin_royal_monarch')) parts.push('Royal Monarch Pin');
    showToast(
      `Claimed ${claimedCount} reward${claimedCount > 1 ? 's' : ''}: ${parts.join(', ')}!`,
      'success'
    );
    return claimedCount;
  }, [wallet, user, crownPassSeason.seasonId, crownPassTier, crownPassXp, crownPassClaimed, crownPassRoyalUnlocked, showToast]);

  const unlockRoyalCrownPass = useCallback(async (): Promise<boolean> => {
    if (crownPassRoyalUnlocked) return true;
    if (wallet.gems < CROWN_PASS_ROYAL_UNLOCK_GEMS) {
      showToast(`Need ${CROWN_PASS_ROYAL_UNLOCK_GEMS} Gems to unlock the Royal Crown Track.`, 'info');
      return false;
    }
    const nextGems = wallet.gems - CROWN_PASS_ROYAL_UNLOCK_GEMS;
    const nextWallet: UserWallet = {
      ...wallet,
      gems: nextGems,
      crownPassSeasonId: crownPassSeason.seasonId,
      crownPassXp,
      crownPassClaimed,
      crownPassRoyalUnlocked: true,
    };
    setWallet(nextWallet);
    tabletopAudio.playCoinReward();
    if (user) {
      await updateWalletCrownPassAndReferral(user.uid, {
        coins: nextWallet.coins,
        gems: nextGems,
        crownPassSeasonId: crownPassSeason.seasonId,
        crownPassXp,
        crownPassClaimed,
        crownPassRoyalUnlocked: true,
      }).catch(() => {});
    }
    trackAnalyticsEvent('crown_pass_royal_unlock', {
      season_id: crownPassSeason.seasonId,
      cost_gems: CROWN_PASS_ROYAL_UNLOCK_GEMS,
    });
    showToast('Royal Crown Track unlocked for all 30 Tiers this season!', 'success');
    return true;
  }, [wallet, user, crownPassSeason.seasonId, crownPassXp, crownPassClaimed, crownPassRoyalUnlocked, showToast]);

  const [crownPassAdBoostTick, setCrownPassAdBoostTick] = useState(0);

  const getCrownPassAdBoostStorageKey = useCallback(() => {
    const owner = user?.uid || 'guest';
    return `ludo_cp_ad_boosts_v1_${owner}_${getTodayDateString()}`;
  }, [user?.uid]);

  const crownPassAdBoostsRemainingToday = useMemo(() => {
    void crownPassAdBoostTick;
    try {
      const raw = localStorage.getItem(getCrownPassAdBoostStorageKey());
      const used = Math.max(0, Number.parseInt(raw || '0', 10) || 0);
      return Math.max(0, CROWN_PASS_AD_BOOST_DAILY_CAP - used);
    } catch {
      return CROWN_PASS_AD_BOOST_DAILY_CAP;
    }
  }, [getCrownPassAdBoostStorageKey, crownPassAdBoostTick]);

  const claimCrownPassAdBoost = useCallback(() => {
    const key = getCrownPassAdBoostStorageKey();
    let used = 0;
    try {
      used = Math.max(0, Number.parseInt(localStorage.getItem(key) || '0', 10) || 0);
    } catch {
      used = 0;
    }
    if (used >= CROWN_PASS_AD_BOOST_DAILY_CAP) {
      showToast(
        `Daily limit reached (${CROWN_PASS_AD_BOOST_DAILY_CAP}/${CROWN_PASS_AD_BOOST_DAILY_CAP} XP videos used today). Play matches to keep climbing!`,
        'info'
      );
      return;
    }
    triggerRewardedAd('crown_pass_xp_boost', () => {
      try {
        localStorage.setItem(key, String(used + 1));
      } catch {
        // ignore storage write failures
      }
      setCrownPassAdBoostTick((t) => t + 1);
      showToast(`+${CROWN_PASS_AD_BOOST_XP} Crown Pass XP credited!`, 'success');
    });
  }, [getCrownPassAdBoostStorageKey, triggerRewardedAd, showToast]);

  // =========================================================================
  // INVITE & EARN REFERRAL PROGRAM STATE & ACTIONS
  // =========================================================================

  const refreshReferralClaims = useCallback(async () => {
    if (!user || userDocsReadyUid !== user.uid) {
      setReferralClaims([]);
      return;
    }
    const rows = await fetchMyReferralClaims(user.uid);
    setReferralClaims(rows);
  }, [user, userDocsReadyUid]);

  // Ensure the signed-in player's unique shareable referral code exists (non-blocking, fail-closed)
  useEffect(() => {
    if (!user || userDocsReadyUid !== user.uid) {
      setMyReferralCode('');
      setReferralClaims([]);
      return;
    }
    let active = true;
    ensureUserReferralCode(user.uid, profile.displayName || 'Crown Player', profile.avatarId || 'maharaja')
      .then((code) => {
        if (active && code) setMyReferralCode(code);
      })
      .catch(() => {});
    fetchMyReferralClaims(user.uid)
      .then((rows) => {
        if (active) setReferralClaims(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, userDocsReadyUid, profile.displayName, profile.avatarId]);

  // Surface a helpful toast when an incoming ?ref=CODE link is detected
  useEffect(() => {
    if (!authReady || !pendingReferralCode) return;
    if (!user) {
      showToast(`Invite code ${pendingReferralCode} ready! Sign in to claim +2,000 Coins & 10 Gems.`, 'info');
      return;
    }
    if (wallet.referredByCode) {
      clearPendingReferralCode();
    }
  }, [authReady, user, pendingReferralCode, wallet.referredByCode, clearPendingReferralCode, showToast]);

  const referralClaimableCount = useMemo(() => {
    const unclaimedFriendBonuses = referralClaims.filter((c) => !c.inviterRewardClaimed).length;
    const claimedMilestones = Array.isArray(wallet.claimedReferralMilestones)
      ? wallet.claimedReferralMilestones
      : [];
    const unclaimedMilestones = REFERRAL_MILESTONES.filter(
      (m) => referralClaims.length >= m.requiredFriends && !claimedMilestones.includes(m.id)
    ).length;
    return unclaimedFriendBonuses + unclaimedMilestones;
  }, [referralClaims, wallet.claimedReferralMilestones]);

  const redeemFriendReferralCode = useCallback(
    async (codeRaw: string): Promise<{ ok: boolean; message: string }> => {
      if (!user) {
        return { ok: false, message: 'Sign in with Google first to redeem a friend invite code.' };
      }
      if (wallet.referredByCode) {
        return { ok: false, message: 'You have already redeemed a friend invite code on this account.' };
      }
      const res = await redeemReferralCodeDoc({
        inviteeUid: user.uid,
        inviteeName: profile.displayName || 'Crown Player',
        inviteeAvatarId: profile.avatarId || 'maharaja',
        codeRaw,
      });
      if (!res.ok || !res.code) {
        return { ok: false, message: res.error || 'Unable to redeem code.' };
      }

      const nextCpXp = Math.min(100000, crownPassXp + REFERRAL_INVITEE_REWARD.crownXp);
      const nextWallet: UserWallet = {
        ...wallet,
        coins: wallet.coins + REFERRAL_INVITEE_REWARD.coins,
        gems: wallet.gems + REFERRAL_INVITEE_REWARD.gems,
        referredByCode: res.code,
        crownPassSeasonId: crownPassSeason.seasonId,
        crownPassXp: nextCpXp,
        crownPassClaimed,
        crownPassRoyalUnlocked,
      };
      setWallet(nextWallet);
      clearPendingReferralCode();
      tabletopAudio.playCoinReward();

      await updateWalletCrownPassAndReferral(user.uid, {
        coins: nextWallet.coins,
        gems: nextWallet.gems,
        referredByCode: res.code,
        crownPassSeasonId: crownPassSeason.seasonId,
        crownPassXp: nextCpXp,
        crownPassClaimed,
        crownPassRoyalUnlocked,
      }).catch(() => {});

      trackAnalyticsEvent('referral_code_redeemed', {
        code: res.code,
      });
      const msg = `Welcome gift from ${res.inviterName}! +${REFERRAL_INVITEE_REWARD.coins.toLocaleString()} Coins, +${REFERRAL_INVITEE_REWARD.gems} Gems & +${REFERRAL_INVITEE_REWARD.crownXp} Crown XP!`;
      showToast(msg, 'success');
      return { ok: true, message: msg };
    },
    [
      user,
      wallet,
      profile.displayName,
      profile.avatarId,
      crownPassSeason.seasonId,
      crownPassXp,
      crownPassClaimed,
      crownPassRoyalUnlocked,
      clearPendingReferralCode,
      showToast,
    ]
  );

  const claimInviterReferralReward = useCallback(
    async (claimId: string): Promise<boolean> => {
      if (!user) return false;
      const target = referralClaims.find((c) => c.id === claimId && !c.inviterRewardClaimed);
      if (!target) return false;

      try {
        await markReferralClaimRewarded(claimId);
      } catch {
        showToast('Could not claim invite bonus right now. Please try again.', 'error');
        return false;
      }

      setReferralClaims((prev) =>
        prev.map((c) => (c.id === claimId ? { ...c, inviterRewardClaimed: true } : c))
      );

      const nextCpXp = Math.min(100000, crownPassXp + REFERRAL_INVITER_REWARD.crownXp);
      const nextWallet: UserWallet = {
        ...wallet,
        coins: wallet.coins + REFERRAL_INVITER_REWARD.coins,
        gems: wallet.gems + REFERRAL_INVITER_REWARD.gems,
        crownPassSeasonId: crownPassSeason.seasonId,
        crownPassXp: nextCpXp,
        crownPassClaimed,
        crownPassRoyalUnlocked,
      };
      setWallet(nextWallet);
      tabletopAudio.playCoinReward();

      await updateWalletCrownPassAndReferral(user.uid, {
        coins: nextWallet.coins,
        gems: nextWallet.gems,
        crownPassSeasonId: crownPassSeason.seasonId,
        crownPassXp: nextCpXp,
        crownPassClaimed,
        crownPassRoyalUnlocked,
      }).catch(() => {});

      trackAnalyticsEvent('referral_inviter_reward_claimed', {
        invitee_uid: target.inviteeUid,
      });
      showToast(
        `${target.inviteeName} joined! Claimed +${REFERRAL_INVITER_REWARD.coins.toLocaleString()} Coins, +${REFERRAL_INVITER_REWARD.gems} Gems & +${REFERRAL_INVITER_REWARD.crownXp} Crown XP!`,
        'success'
      );
      return true;
    },
    [
      user,
      referralClaims,
      wallet,
      crownPassSeason.seasonId,
      crownPassXp,
      crownPassClaimed,
      crownPassRoyalUnlocked,
      showToast,
    ]
  );

  const claimReferralMilestone = useCallback(
    async (milestoneId: string): Promise<boolean> => {
      if (!user) return false;
      const def = REFERRAL_MILESTONES.find((m) => m.id === milestoneId);
      if (!def) return false;
      const claimed = Array.isArray(wallet.claimedReferralMilestones) ? wallet.claimedReferralMilestones : [];
      if (claimed.includes(milestoneId)) return false;
      if (referralClaims.length < def.requiredFriends) {
        showToast(`Invite ${def.requiredFriends} friends to unlock ${def.title}!`, 'info');
        return false;
      }

      const nextClaimed = [...claimed, milestoneId].slice(0, 32);
      let nextCosmetics = wallet.unlockedCosmetics;
      if (def.cosmeticId && !nextCosmetics.includes(def.cosmeticId)) {
        nextCosmetics = [...nextCosmetics, def.cosmeticId];
      }
      const nextTickets = Math.min(20, wallet.freeTournamentTickets + (def.tickets ?? 0));

      const nextWallet: UserWallet = {
        ...wallet,
        coins: wallet.coins + def.coins,
        gems: wallet.gems + def.gems,
        unlockedCosmetics: nextCosmetics,
        freeTournamentTickets: nextTickets,
        claimedReferralMilestones: nextClaimed,
      };
      setWallet(nextWallet);
      tabletopAudio.playCoinReward();

      await updateWalletCrownPassAndReferral(user.uid, {
        coins: nextWallet.coins,
        gems: nextWallet.gems,
        unlockedCosmetics: nextCosmetics,
        freeTournamentTickets: nextTickets,
        claimedReferralMilestones: nextClaimed,
      }).catch(() => {});

      trackAnalyticsEvent('referral_milestone_claimed', {
        milestone_id: milestoneId,
      });
      showToast(`${def.title} unlocked: ${def.rewardLabel}!`, 'success');
      return true;
    },
    [user, wallet, referralClaims.length, showToast]
  );

  const claimNoMercyStarterPowerAd = useCallback(
    (options?: { enabledPowers?: NoMercyPowerId[]; room?: RoomDoc | null }) => {
      const targetRoom = options?.room || activeRoomRef.current;
      const mySeatInWaiting =
        targetRoom && targetRoom.status === 'waiting' && user
          ? targetRoom.seats.find((s) => !s.isBot && s.uid === user.uid)
          : undefined;
      if (mySeatInWaiting?.bonusPowerId || (!targetRoom && pendingNoMercyBonusPowerRef.current)) {
        const existingId = mySeatInWaiting?.bonusPowerId || pendingNoMercyBonusPowerRef.current!;
        showToast(`${getNoMercyPowerDef(existingId).name} is already armed for your next match!`, 'info');
        return;
      }

      triggerRewardedAd('no_mercy_starter_power', () => {
        const rawPool =
          options?.enabledPowers && options.enabledPowers.length > 0
            ? options.enabledPowers.filter((id) => ALL_NO_MERCY_POWER_IDS.includes(id))
            : targetRoom?.noMercy?.enabledPowers?.length
              ? targetRoom.noMercy.enabledPowers.filter((id) => ALL_NO_MERCY_POWER_IDS.includes(id))
              : ALL_NO_MERCY_POWER_IDS;
        const pool = rawPool.length > 0 ? rawPool : ALL_NO_MERCY_POWER_IDS;
        const picked = pool[Math.floor(Math.random() * pool.length)];
        const pickedDef = getNoMercyPowerDef(picked);

        const liveRoom = options?.room || activeRoomRef.current;
        if (liveRoom && liveRoom.status === 'waiting' && liveRoom.noMercy?.enabled && user) {
          setActiveRoom((prev) =>
            prev && prev.id === liveRoom.id
              ? {
                  ...prev,
                  seats: prev.seats.map((s) =>
                    !s.isBot && s.uid === user.uid ? { ...s, bonusPowerId: picked } : s
                  ),
                }
              : prev
          );
          setWaitingRoomSeatBonusPower(liveRoom, user.uid, picked).catch(() => {
            setPendingNoMercyBonusPower(picked);
          });
        } else {
          setPendingNoMercyBonusPower(picked);
        }

        tabletopAudio.playCoinReward();
        showToast(`Bonus Starter Armed: ${pickedDef.name}! Ready in Slot 3.`, 'success');
      });
    },
    [triggerRewardedAd, user, setPendingNoMercyBonusPower, showToast]
  );

  const doubleSummaryCoinsWithAd = useCallback(
    (summary: MatchSummary, onDoubled: () => void) => {
      triggerRewardedAd('double_match_reward', () => {
        const extraCoins = summary.coinsEarned;
        setWallet((prev) => {
          const next = { ...prev, coins: prev.coins + extraCoins };
          if (user) {
            updateWalletEconomy(user.uid, {
              coins: next.coins,
              gems: next.gems,
              unlockedCosmetics: next.unlockedCosmetics,
              freeTournamentTickets: next.freeTournamentTickets,
            }).catch(() => {});
          }
          return next;
        });
        showToast(`2x Reward applied! +${extraCoins} extra coins credited.`, 'success');
        onDoubled();
      });
    },
    [triggerRewardedAd, user, showToast]
  );

  const maybeShowInterstitialAfterMatch = useCallback(() => {
    const hasLiveInterstitial = !isTestAdUnitId(ADMOB_CONFIG.interstitialUnitId);
    const hasLiveRewardedInterstitial = !isTestAdUnitId(ADMOB_CONFIG.rewardedInterstitialUnitId);
    if (!hasLiveInterstitial && !hasLiveRewardedInterstitial) {
      return;
    }
    const now = Date.now();
    if (matchesSinceLastInterstitial < ADMOB_CONFIG.interstitialEveryNMatches) {
      return;
    }
    if (now - lastInterstitialAtRef.current < ADMOB_CONFIG.minInterstitialCooldownMs) {
      return;
    }
    lastInterstitialAtRef.current = now;
    setMatchesSinceLastInterstitial(0);
    if (!hasNativeAndroidAdBridge()) {
      return;
    }

    // Play a standard, policy-compliant Google AdMob Interstitial at the natural post-match break.
    // Google's native AdMob SDK automatically enforces the skippable / closable timer & close button.
    if (hasLiveInterstitial) {
      showNativeInterstitialAd().catch(() => {});
      return;
    }

    // Fallback if only Rewarded Interstitial is configured (keeps AdMob-required opt-out intro)
    if (hasLiveRewardedInterstitial) {
      setAdModal({
        kind: 'rewarded_interstitial_intro',
        placementId: 'post_match_rewarded_interstitial',
        title: 'Post-Match Bonus Break',
        rewardLabel: '+100 Bonus Coins',
        unitId: ADMOB_CONFIG.rewardedInterstitialUnitId,
        durationSeconds: 3,
        onComplete: () => {
          setAdModal(null);
          showNativeRewardedInterstitialAd()
            .then((res) => {
              if (res?.earned) {
                trackAnalyticsEvent('ad_reward_earned', {
                  placement_id: 'post_match_rewarded_interstitial',
                  coins: 100,
                });
                creditAdQuotaAndGrant(100, 0, 0, 0, () => {
                  showToast('+100 Bonus Coins credited!', 'success');
                });
              } else if (res?.dismissedEarly) {
                showToast('Watch the full bonus ad to claim +100 Coins.', 'info');
              }
            })
            .catch(() => {});
        },
        onDismiss: () => setAdModal(null),
      });
    }
  }, [matchesSinceLastInterstitial, creditAdQuotaAndGrant, showToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      authReady,
      signingIn,
      isSignedIn: Boolean(user),
      isSuperUser,
      adminRole,
      adminPermissions,
      hasAdminPermission,
      presenceNowMs,
      profile,
      wallet,
      activeTab,
      setActiveTab,
      arenaMode,
      setArenaMode,
      atelierSection,
      setAtelierSection,
      soundMuted,
      toggleSoundMuted,
      backdropThemeId,
      setBackdropThemeId,
      cycleBackdropTheme,
      signInWithGoogle,
      signOutUser,
      deleteAccountAndData,
      resetGuestLocalData,
      saveCustomization,
      purchaseCosmetic,
      claimDailyStreak,
      claimDailyChallenge,
      noMercyMissions,
      recordNoMercyPowerCast,
      claimNoMercyMission,
      pendingStoreRatingPrompt,
      dismissStoreRatingPrompt,
      grantWheelReward,
      recordGameplayEvent,
      recordMatchCompletion,
      networkOnline,
      networkQuality,
      reconnecting,
      syncActiveRoomNow,
      lastSteppedOutRoomId,
      activeRoomId,
      activeRoom,
      myActiveRooms,
      blockingActiveRoom,
      activeMatchConflict,
      dismissActiveMatchConflict,
      confirmExitAndStartNewMatch,
      roomMessages,
      openRooms,
      refreshOpenRooms,
      startQuickMatchmaking,
      createPrivateRoom,
      joinRoom,
      rejoinActiveRoom,
      setMySeatAutoPlay,
      hostStartRoom,
      addWaitingRoomBot,
      removeWaitingRoomBot,
      switchWaitingRoomTeam,
      updateWaitingRoomNoMercyConfig,
      submitMultiplayerTurn,
      sendChat,
      exitActiveRoom,
      cancelRoomConnection,
      forfeitActiveRoom,
      rematchOnlineRoom,
      pendingDeepLinkRoomCode,
      clearPendingDeepLinkRoom,
      offlineMatch,
      pausedOfflineSnapshot,
      launchOfflinePractice,
      closeOfflineMatch,
      saveOfflineGameSnapshot,
      pauseOfflineMatchToHome,
      clearOfflineGameSnapshot,
      resumeOfflineMatch,
      leaderboard,
      refreshLeaderboard,
      tournaments,
      refreshTournaments,
      hostNewTournament,
      registerForTournament,
      friendships,
      incomingInvites,
      sendFriendRequest,
      acceptFriend,
      removeFriend,
      inviteFriendToPlay,
      acceptRoomInvite,
      declineRoomInvite,
      notificationPrefs,
      notificationPermission,
      enablePushNotifications,
      updateNotificationPref,
      adModal,
      triggerRewardedAd,
      pendingNoMercyBonusPower,
      claimNoMercyStarterPowerAd,
      consumeRerollToken,
      maybeShowInterstitialAfterMatch,
      doubleSummaryCoinsWithAd,
      matchesSinceLastInterstitial,
      superUserGrantResources,
      superUserUnlockAllCosmetics,
      superUserResetDailyState,
      superUserSetLeaguePreset,
      superUserTogglePublicVisibility,
      superUserListRoles,
      superUserGrantAccess,
      superUserRevokeAccess,
      crownPassSeason,
      crownPassXp,
      crownPassTier,
      crownPassClaimed,
      crownPassRoyalUnlocked,
      crownPassClaimableCount,
      crownPassAdBoostsRemainingToday,
      claimCrownPassTier,
      claimAllCrownPassRewards,
      unlockRoyalCrownPass,
      claimCrownPassAdBoost,
      myReferralCode,
      referralClaims,
      referralClaimableCount,
      pendingReferralCode,
      clearPendingReferralCode,
      refreshReferralClaims,
      redeemFriendReferralCode,
      claimInviterReferralReward,
      claimReferralMilestone,
      toast,
      showToast,
    }),
    [
      user,
      authReady,
      signingIn,
      isSuperUser,
      adminRole,
      adminPermissions,
      hasAdminPermission,
      presenceNowMs,
      profile,
      wallet,
      activeTab,
      arenaMode,
      setArenaMode,
      atelierSection,
      soundMuted,
      toggleSoundMuted,
      backdropThemeId,
      setBackdropThemeId,
      cycleBackdropTheme,
      signInWithGoogle,
      signOutUser,
      deleteAccountAndData,
      resetGuestLocalData,
      saveCustomization,
      purchaseCosmetic,
      claimDailyStreak,
      claimDailyChallenge,
      noMercyMissions,
      recordNoMercyPowerCast,
      claimNoMercyMission,
      pendingStoreRatingPrompt,
      dismissStoreRatingPrompt,
      grantWheelReward,
      recordGameplayEvent,
      recordMatchCompletion,
      networkOnline,
      networkQuality,
      reconnecting,
      syncActiveRoomNow,
      lastSteppedOutRoomId,
      activeRoomId,
      activeRoom,
      myActiveRooms,
      blockingActiveRoom,
      activeMatchConflict,
      dismissActiveMatchConflict,
      confirmExitAndStartNewMatch,
      roomMessages,
      openRooms,
      refreshOpenRooms,
      startQuickMatchmaking,
      createPrivateRoom,
      joinRoom,
      rejoinActiveRoom,
      setMySeatAutoPlay,
      hostStartRoom,
      addWaitingRoomBot,
      removeWaitingRoomBot,
      switchWaitingRoomTeam,
      updateWaitingRoomNoMercyConfig,
      submitMultiplayerTurn,
      sendChat,
      exitActiveRoom,
      cancelRoomConnection,
      forfeitActiveRoom,
      rematchOnlineRoom,
      pendingDeepLinkRoomCode,
      clearPendingDeepLinkRoom,
      offlineMatch,
      pausedOfflineSnapshot,
      launchOfflinePractice,
      closeOfflineMatch,
      saveOfflineGameSnapshot,
      pauseOfflineMatchToHome,
      clearOfflineGameSnapshot,
      resumeOfflineMatch,
      leaderboard,
      refreshLeaderboard,
      tournaments,
      refreshTournaments,
      hostNewTournament,
      registerForTournament,
      friendships,
      incomingInvites,
      sendFriendRequest,
      acceptFriend,
      removeFriend,
      inviteFriendToPlay,
      acceptRoomInvite,
      declineRoomInvite,
      notificationPrefs,
      notificationPermission,
      enablePushNotifications,
      updateNotificationPref,
      adModal,
      triggerRewardedAd,
      pendingNoMercyBonusPower,
      claimNoMercyStarterPowerAd,
      consumeRerollToken,
      maybeShowInterstitialAfterMatch,
      doubleSummaryCoinsWithAd,
      matchesSinceLastInterstitial,
      superUserGrantResources,
      superUserUnlockAllCosmetics,
      superUserResetDailyState,
      superUserSetLeaguePreset,
      superUserTogglePublicVisibility,
      superUserListRoles,
      superUserGrantAccess,
      superUserRevokeAccess,
      crownPassSeason,
      crownPassXp,
      crownPassTier,
      crownPassClaimed,
      crownPassRoyalUnlocked,
      crownPassClaimableCount,
      crownPassAdBoostsRemainingToday,
      claimCrownPassTier,
      claimAllCrownPassRewards,
      unlockRoyalCrownPass,
      claimCrownPassAdBoost,
      myReferralCode,
      referralClaims,
      referralClaimableCount,
      pendingReferralCode,
      clearPendingReferralCode,
      refreshReferralClaims,
      redeemFriendReferralCode,
      claimInviterReferralReward,
      claimReferralMilestone,
      toast,
      showToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
