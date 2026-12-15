export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';

export type LeagueTier = 'bronze' | 'silver' | 'gold' | 'grandmaster';

export type GameMode = 'classic' | 'quick';

export type AiDifficulty = 'casual' | 'tactical' | 'grandmaster';

export type ActiveTab =
  | 'lobby'
  | 'friends'
  | 'play'
  | 'tournaments'
  | 'leaderboard'
  | 'rewards'
  | 'atelier';

export type AtelierSection = 'profile' | 'pins_fx' | 'board_dice' | 'account';

export type AdminRoleType = 'super_admin' | 'qa_tester';

export type AdminPermission =
  | 'qa_studio'
  | 'grant_resources'
  | 'unlock_cosmetics'
  | 'fx_cache_tools'
  | 'league_simulator'
  | 'daily_reset'
  | 'practice_dice_override'
  | 'manage_roles';

export interface AdminRoleDoc {
  uid: string;
  role: AdminRoleType;
  permissions: AdminPermission[];
  displayLabel: string;
  grantedByUid: string;
  isProtectedRoot: boolean;
  updatedAtMs?: number;
}

export type PresenceStatus = 'online' | 'in_match' | 'offline';

export interface PlayerProfile {
  uid: string;
  displayName: string;
  avatarId: string;
  avatarFrame: string;
  boardTheme: string;
  diceTheme: string;
  pinSkin?: string;
  moveFxId?: string;
  captureFxId?: string;
  elo: number;
  gamesPlayed: number;
  wins: number;
  captures: number;
  sixesRolled: number;
  winStreak: number;
  bestStreak: number;
  trophies: number;
  level: number;
  xp: number;
  league: LeagueTier;
  isPublic: boolean;
  presenceStatus?: PresenceStatus;
  lastActiveMs?: number;
  serverUpdatedAtMs?: number;
}

export interface ChallengeProgressMap {
  rollSixes: number;
  captures: number;
  matchesPlayed: number;
  matchesWon: number;
}

export interface UserWallet {
  uid: string;
  coins: number;
  gems: number;
  unlockedCosmetics: string[];
  dailyStreak: number;
  lastDailyClaimDate: string;
  dailyChallengesDate: string;
  challengeProgress: ChallengeProgressMap;
  claimedChallenges: string[];
  adRewardedCountToday: number;
  adDate: string;
  freeTournamentTickets: number;
  rerollTokens?: number;
  // 30-Day Crown Pass (optional for 100% backward compatibility)
  crownPassSeasonId?: string;
  crownPassXp?: number;
  crownPassClaimed?: string[];
  crownPassRoyalUnlocked?: boolean;
  // Referral program tracking
  referredByCode?: string;
  claimedReferralMilestones?: string[];
}

export interface RoomSeat {
  uid: string;
  name: string;
  avatarId: string;
  avatarFrame: string;
  color: PlayerColor;
  pinSkin?: string;
  moveFxId?: string;
  captureFxId?: string;
  isBot: boolean;
  elo: number;
  autoPlay?: boolean;
  away?: boolean;
  lastSeenMs?: number;
  finishRank?: number;
  completedWithAutoPlay?: boolean;
  forfeited?: boolean;
  dryRolls?: number;
  missedTurns?: number;
  timedOutCurrentTurn?: boolean;
  bonusPowerId?: NoMercyPowerId;
}

export type TokenPositions = Record<PlayerColor, number[]>;

export type NoMercyVariant =
  | 'classic_chaos'
  | 'custom_draft'
  | 'battle_royale'
  | 'chase_leader';

export type NoMercyPowerCategory = 'attack' | 'defense' | 'control' | 'utility';

export type NoMercyPowerId =
  | 'instant_kill'
  | 'cluster_grenade'
  | 'knockback_5'
  | 'lightning_strike'
  | 'landmine_trap'
  | 'iron_shield'
  | 'dodge_evade'
  | 'blocker_wall'
  | 'cleanse_purge'
  | 'dont_follow'
  | 'freeze_all'
  | 'reverse_turn'
  | 'pin_swap'
  | 'wormhole_portal'
  | 'nitro_boost'
  | 'lucky_six'
  | 'pick_power';

export type NoMercyTargetType =
  | 'enemy_pin'
  | 'own_pin'
  | 'swap_pair'
  | 'track_tile'
  | 'wormhole_pair'
  | 'deck_pick'
  | 'instant';

export interface NoMercyConfig {
  enabled: true;
  variant: NoMercyVariant;
  enabledPowers: NoMercyPowerId[];
  chaseDurationMs: number;
}

export interface NoMercyWall {
  id: string;
  trackIdx: number;
  ownerColor: PlayerColor;
  turnsRemaining: number;
}

export interface NoMercyLandmine {
  id: string;
  trackIdx: number;
  ownerColor: PlayerColor;
}

export interface NoMercyWormhole {
  id: string;
  entryIdx: number;
  exitIdx: number;
  ownerColor: PlayerColor;
  turnsRemaining: number;
}

export interface NoMercyTrailGuard {
  id: string;
  ownerColor: PlayerColor;
  tokenIdx: number;
  rollsRemaining: number;
  trailTiles: number[];
}

export interface NoMercyFxEvent {
  id: number;
  powerId:
    | NoMercyPowerId
    | 'mystery_pickup'
    | 'leader_crown'
    | 'storm_strike'
    | 'defense_block'
    | 'landmine_detonate'
    | 'wormhole_warp';
  actorColor: PlayerColor;
  targetColor?: PlayerColor;
  targetTokenIdx?: number;
  secondaryTokenIdx?: number;
  trackIndices: number[];
  outcomeTag?: string;
}

export interface NoMercyRoomState {
  variant: NoMercyVariant;
  turnDirection: 1 | -1;
  mysteryTiles: number[];
  walls: NoMercyWall[];
  heldPowers: Record<PlayerColor, NoMercyPowerId[]>;
  shields: Record<PlayerColor, number>;
  dodges: Record<PlayerColor, number>;
  frozenTurns: Record<PlayerColor, number>;
  scores: Record<PlayerColor, number>;
  lives: Record<PlayerColor, number>;
  eliminated: Record<PlayerColor, boolean>;
  nitroBonus: Record<PlayerColor, number>;
  luckySix?: Record<PlayerColor, boolean>;
  landmines?: NoMercyLandmine[];
  wormholes?: NoMercyWormhole[];
  trailGuards?: NoMercyTrailGuard[];
  startedAtMs: number;
  chaseDurationMs: number;
  leaderPhaseActive: boolean;
  leaderColor: PlayerColor | '';
  lastFx?: NoMercyFxEvent;
}

export type TeamId = 'A' | 'B';

export interface RoomDoc {
  id: string;
  roomCode: string;
  hostUid: string;
  visibility: 'public' | 'private';
  mode: GameMode;
  maxPlayers: 2 | 3 | 4;
  entryStake: number;
  status: 'waiting' | 'playing' | 'finished';
  openPublic: boolean;
  playerUids: string[];
  seats: RoomSeat[];
  tokens: TokenPositions;
  turnIndex: number;
  diceValue: number;
  turnPhase: 'roll' | 'move';
  consecutiveSixes: number;
  winnerColor: string;
  winnerUid: string;
  lastActionText: string;
  turnCount: number;
  updatedAtMs?: number;
  teamMode?: boolean;
  noMercy?: NoMercyConfig;
  noMercyState?: NoMercyRoomState;
}

export interface ChatMessageDoc {
  id: string;
  roomId: string;
  senderUid: string;
  senderName: string;
  senderColor: PlayerColor;
  text: string;
  kind: 'chat' | 'emote';
  visibility: 'public' | 'private';
  participantUids: string[];
  createdAtMs: number;
}

export interface TournamentEntrant {
  uid: string;
  name: string;
  avatarId: string;
  elo: number;
  seed: number;
}

export interface TournamentDoc {
  id: string;
  title: string;
  tier: LeagueTier;
  entryFee: number;
  prizePool: number;
  maxEntrants: 4 | 8;
  status: 'open' | 'active' | 'completed';
  creatorUid: string;
  entrantUids: string[];
  entrants: TournamentEntrant[];
  winnerUid: string;
  winnerName: string;
  isPublic: boolean;
}

export interface AvatarOption {
  id: string;
  name: string;
  title: string;
  imageUrl?: string;
  accentBg: string;
  initials: string;
}

export interface BoardThemeSpec {
  id: string;
  name: string;
  description: string;
  priceCoins: number;
  currency: 'coins' | 'gems';
  outerBezelGradient: string;
  frameBg: string;
  tileBg: string;
  tileBorder: string;
  safeBg: string;
  yardInnerBg: string;
  yardStroke: string;
  centerGradientStart: string;
  centerBg: string;
  starFill: string;
  starStroke: string;
  swatchHex: string;
  patternStyle: 'classic' | 'palace' | 'midnight' | 'crystal';
}

export interface BackdropThemeSpec {
  id: string;
  name: string;
  description: string;
  canvasGradient: string;
  dotColor: string;
  rayColor: string;
  bloomColors: [string, string, string, string];
  diePrimaryFill: string;
  diePrimaryStroke: string;
  diePrimaryPip: string;
  dieSecondaryFill: string;
  dieSecondaryStroke: string;
  starFill: string;
  starStroke: string;
  starAltFill: string;
  starAltStroke: string;
  swatchColors: [string, string, string];
  isDark?: boolean;
}

export interface DiceThemeSpec {
  id: string;
  name: string;
  description: string;
  priceCoins: number;
  currency: 'coins' | 'gems';
  faceBg: string;
  pipColor: string;
  borderColor: string;
}

export interface AvatarFrameSpec {
  id: string;
  name: string;
  description: string;
  priceCoins: number;
  currency: 'coins' | 'gems';
  ringClass: string;
  swatchHex: string;
}

export type FxPackKind = 'move' | 'capture';
export type AddonPackKind = FxPackKind | 'pin';
export type FxFallbackCategory = 'classic' | 'energy' | 'warp' | 'impact' | 'shield';

export type VectorShapeLayer =
  | {
      type: 'circle';
      cx: number;
      cy: number;
      r: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    }
  | {
      type: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      rx?: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    }
  | {
      type: 'polygon';
      points: string;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    }
  | {
      type: 'path';
      d: string;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    };

export interface PinSkinSpec {
  id: string;
  name: string;
  description: string;
  priceCoins: number;
  currency: 'coins' | 'gems';
  emblem:
    | 'classic'
    | 'aegis'
    | 'arc'
    | 'chrono'
    | 'striker'
    | 'chibi_titan'
    | 'chibi_aegis'
    | 'chibi_pulse'
    | 'chibi_mystic'
    | 'crown_sovereign'
    | 'royal_monarch'
    | 'ambassador'
    | 'remote_vector';
  accentPrimary: string;
  accentSecondary: string;
  seasonTag?: string;
  unlockSource?: 'shop' | 'crown_pass' | 'referral';
  unlockLabel?: string;
  isRemote?: boolean;
  estimatedBytes?: number;
  remoteLayers?: VectorShapeLayer[];
}

export interface RemotePinSpec {
  packId: string;
  kind: 'pin';
  version: number;
  name: string;
  description?: string;
  seasonTag?: string;
  accentPrimary: string;
  accentSecondary: string;
  layers: VectorShapeLayer[];
}

export interface FxPackCatalogItem {
  id: string;
  kind: FxPackKind;
  name: string;
  description: string;
  priceCoins: number;
  currency: 'coins' | 'gems';
  isRemote: boolean;
  estimatedBytes: number;
  fallbackCategory: FxFallbackCategory;
  swatchPrimary: string;
  swatchSecondary: string;
  iconKind: 'classic' | 'flame' | 'portal' | 'bolt' | 'grenade' | 'laser' | 'shield';
  seasonTag?: string;
}

export interface RemoteAddonManifestEntry {
  packId: string;
  kind: AddonPackKind;
  version: number;
  sizeBytes: number;
  file: string;
  name?: string;
  description?: string;
  priceCoins?: number;
  currency?: 'coins' | 'gems';
  seasonTag?: string;
  fallbackCategory?: FxFallbackCategory;
  swatchPrimary?: string;
  swatchSecondary?: string;
  iconKind?: FxPackCatalogItem['iconKind'];
  accentPrimary?: string;
  accentSecondary?: string;
}

export interface FxPackSpec {
  packId: string;
  kind: FxPackKind;
  version: number;
  name: string;
  durationMs: number;
  fallbackCategory: FxFallbackCategory;
  palette: {
    primary: string;
    secondary: string;
    glow: string;
    core: string;
  };
  moveFx?: {
    trailStyle: 'flame' | 'portal' | 'bolt';
    ringStyle: 'pulse' | 'runes' | 'spark';
    particleCount: number;
    strokeWidth: number;
    afterburnerScale?: number;
    smokePuffs?: boolean;
    smokeColor?: string;
  };
  captureFx?: {
    delivery: 'projectile' | 'beam' | 'shield_ricochet';
    arcHeight: number;
    showReticle: boolean;
    rayCount: number;
    shockwaveRadius: number;
    smokePlume?: boolean;
    boardShakePx?: number;
    shrapnelCount?: number;
  };
}

export interface DailyChallengeDef {
  id: string;
  title: string;
  description: string;
  metric: keyof ChallengeProgressMap;
  target: number;
  rewardCoins: number;
  rewardGems: number;
}

export interface FinalStandingEntry {
  uid: string;
  name: string;
  avatarId: string;
  avatarFrame: string;
  color: PlayerColor;
  isBot: boolean;
  rank: number;
  finishedTokens: number;
}

export interface MatchSummary {
  won: boolean;
  winnerName: string;
  winnerColor: PlayerColor;
  isOnline: boolean;
  isTournament: boolean;
  tournamentId?: string;
  tournamentRound?: 'semifinal' | 'final';
  capturesByPlayer: number;
  sixesByPlayer: number;
  coinsEarned: number;
  xpEarned: number;
  eloDelta: number;
  turnsPlayed: number;
  doubledWithAd: boolean;
  finishRank?: number;
  isFinalResults?: boolean;
  standings?: FinalStandingEntry[];
  autoPlayForfeitedRewards?: boolean;
  noMercy?: NoMercyConfig;
  teamMode?: boolean;
  winningTeam?: TeamId;
  streakBonusCoins?: number;
  winStreakAfter?: number;
}

export interface FriendshipDoc {
  id: string;
  pairUids: string[];
  requesterUid: string;
  recipientUid: string;
  requesterName: string;
  requesterAvatarId: string;
  recipientName: string;
  recipientAvatarId: string;
  status: 'pending' | 'accepted';
  updatedAtMs: number;
}

export interface RoomInviteDoc {
  id: string;
  roomId: string;
  roomCode: string;
  fromUid: string;
  fromName: string;
  fromAvatarId: string;
  toUid: string;
  mode: GameMode;
  maxPlayers: 2 | 3 | 4;
  seatsCount: number;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
  teamMode?: boolean;
  noMercy?: NoMercyConfig;
}

export interface ReferralCodeDoc {
  code: string;
  ownerUid: string;
  ownerName: string;
  ownerAvatarId: string;
}

export interface ReferralClaimDoc {
  id: string;
  inviteeUid: string;
  inviteeName: string;
  inviteeAvatarId: string;
  inviterUid: string;
  referralCode: string;
  inviterRewardClaimed: boolean;
  createdAtMs: number;
}


