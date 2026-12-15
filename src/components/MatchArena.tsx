import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { App as CapacitorApp } from '@capacitor/app';
import {
  ArrowLeft,
  Bot,
  Check,
  Clock,
  Coins,
  Copy,
  Crown,
  Dices,
  Eye,
  Flame,
  Ghost,
  Hand,
  Heart,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Loader2,
  LogOut,
  MessageSquare,
  Palette,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Share2,
  Shield,
  Skull,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Timer,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiLow,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { MAX_REROLL_TOKENS, PausedOfflineSnapshot, useApp } from '../contexts/AppContext';
import { getNetworkQuality, isCapacitorNativeApp, reconnectFirestore } from '../firebase';
import {
  BACKDROP_THEMES,
  BOARD_THEMES,
  BOT_ROSTER,
  getBackdropThemeById,
  PLAYER_COLOR_META,
  QUICK_CHAT_EMOTES,
} from '../data/catalog';
import {
  getNoMercyPowerDef,
  getNoMercyVariantMeta,
} from '../data/noMercyCatalog';
import {
  applyTokenMove,
  areTeammates,
  buildFinalStandings,
  chooseAiTokenMove,
  createInitialTokens,
  finalizeMatchStandings,
  findNextActiveTurnIndex,
  formatOrdinalRank,
  getEffectiveControlColor,
  getGlobalTrackIndex,
  getMovableTokenIndices,
  getTeamForColor,
  getTeamLabel,
  getWinningTeam,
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
  createInitialNoMercyState,
  decrementTrailGuardsOnDryRoll,
  decrementWallsOnTurnEnd,
  expireStaleTrailGuardsForColor,
  findNextNoMercyTurnIndex,
  getNoMercyMovableTokenIndices,
  isPinExposedOnOuterTrack,
  maybeTriggerChaseLeaderPhase,
  maybeTriggerSuddenDeathStorm,
  resolveNoMercyTokenMove,
} from '../game/noMercyEngine';
import { tabletopAudio } from '../game/sound';
import { prewarmTableFxPacks } from '../services/fxPackService';
import { computeWinStreakBonusCoins } from '../services/noMercyMissionsService';
import {
  buildPostMatchShareText,
  buildRoomInviteShareText,
  shareInviteOrResult,
  shareViaWhatsApp,
} from '../services/shareService';
import { shareVictoryHighlightCard } from '../services/victoryCardService';
import {
  MatchSummary,
  NoMercyConfig,
  NoMercyFxEvent,
  NoMercyPowerId,
  NoMercyRoomState,
  PlayerColor,
  RoomSeat,
  TokenPositions,
} from '../types';
import { AdaptiveBannerAd } from './AdMobOverlays';
import { DiceControl, TactileDieFace } from './DiceControl';
import { FriendActionButton } from './FriendActionButton';
import { LudoBoard, SeatCosmeticConfig } from './LudoBoard';
import { getNoMercyFxDurationMs } from './NoMercyBoardFx';
import {
  ActivePowerTargeting,
  NoMercyPowerDock,
} from './NoMercyPowerHud';
import { NoMercyQuickCoach } from './NoMercyQuickCoach';
import { NoMercyWaitingRoom } from './NoMercyWaitingRoom';
import { PlayerAvatar } from './PlayerAvatar';
import {
  ActiveBoardTaunt,
  BoardTauntOverlay,
  encodeTauntMessage,
  parseTauntMessage,
  pickBotCounterTaunt,
  TauntEmoteId,
  TauntPickerGrid,
  TauntStickerSvg,
} from './TauntEmotes';

const TAUNT_COOLDOWN_MS = 3500;
const TAUNT_MUTE_STORAGE_KEY = 'ludo_crown_taunts_muted_v1';

interface LocalGameState {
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
}

interface BoardBanner {
  id: number;
  title: string;
  subtitle?: string;
  tone: 'start' | 'six' | 'capture' | 'home' | 'turn';
}

interface RemotePlaybackState {
  active: boolean;
  actorColor: PlayerColor;
  actorName: string;
  rolling: boolean;
  diceValue: number;
  statusText: string;
}

type RemoteQueueItem =
  | {
      type: 'roll';
      actorColor: PlayerColor;
      actorName: string;
      rolled: number;
    }
  | {
      type: 'no-move';
      actorColor: PlayerColor;
      actorName: string;
      rolled: number;
      isTripleSix: boolean;
      statusText: string;
    }
  | {
      type: 'move';
      actorColor: PlayerColor;
      actorName: string;
      nextTokens: TokenPositions;
      capturedCount: number;
      reachedHome: boolean;
      statusText: string;
    };

const PUBLIC_MATCH_WAIT_SECONDS = 30;
const ONLINE_TURN_TIMEOUT_SECONDS = 15;
const SEAT_STALE_MS = 90_000;
const ALL_TOKEN_COLORS: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];

function withWriteTimeout<T>(promise: Promise<T>, ms?: number): Promise<T> {
  const effectiveMs = ms ?? (getNetworkQuality() === 'good' ? 10_500 : 18_500);
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Network timeout')), effectiveMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function cloneTokenPositions(t: TokenPositions): TokenPositions {
  return {
    red: [...t.red],
    green: [...t.green],
    yellow: [...t.yellow],
    blue: [...t.blue],
  };
}

function getTokensSig(t: TokenPositions): string {
  return ALL_TOKEN_COLORS.map((c) => t[c].join(',')).join('|');
}

function buildTurnSig(state: {
  tokens: TokenPositions;
  turnIndex: number;
  turnPhase: 'roll' | 'move';
  diceValue: number;
  turnCount: number;
  noMercyState?: NoMercyRoomState;
}): string {
  const fxId = state.noMercyState?.lastFx?.id || 0;
  return `${getTokensSig(state.tokens)}#${state.turnIndex}#${state.turnPhase}#${state.diceValue}#${state.turnCount}#${fxId}`;
}

function parseRolledValueFromText(text: string): { rolled: number; isTripleSix: boolean } {
  if (/three\s+6s/i.test(text)) {
    return { rolled: 6, isTripleSix: true };
  }
  const match = text.match(/rolled\s+([1-6])/i);
  if (match) {
    return { rolled: Number(match[1]), isTripleSix: false };
  }
  return { rolled: 1, isTripleSix: false };
}

const CONFETTI_PIECES = [
  { left: '8%', color: '#FFE033', delay: '0s' },
  { left: '18%', color: '#EC1C24', delay: '0.2s' },
  { left: '30%', color: '#00C853', delay: '0.45s' },
  { left: '44%', color: '#38BDF8', delay: '0.1s' },
  { left: '58%', color: '#FFE033', delay: '0.35s' },
  { left: '72%', color: '#FF6B9A', delay: '0.55s' },
  { left: '84%', color: '#00C853', delay: '0.15s' },
  { left: '92%', color: '#38BDF8', delay: '0.4s' },
];

export function MatchArena() {
  const {
    user,
    profile,
    networkOnline,
    networkQuality,
    reconnecting,
    syncActiveRoomNow,
    activeRoomId,
    activeRoom,
    roomMessages,
    offlineMatch,
    pausedOfflineSnapshot,
    soundMuted,
    toggleSoundMuted,
    backdropThemeId,
    setBackdropThemeId,
    cycleBackdropTheme,
    arenaMode,
    hostStartRoom,
    addWaitingRoomBot,
    removeWaitingRoomBot,
    switchWaitingRoomTeam,
    updateWaitingRoomNoMercyConfig,
    submitMultiplayerTurn,
    setMySeatAutoPlay,
    sendChat,
    exitActiveRoom,
    cancelRoomConnection,
    forfeitActiveRoom,
    rematchOnlineRoom,
    launchOfflinePractice,
    saveOfflineGameSnapshot,
    pauseOfflineMatchToHome,
    clearOfflineGameSnapshot,
    closeOfflineMatch,
    recordGameplayEvent,
    recordNoMercyPowerCast,
    recordMatchCompletion,
    grantWheelReward,
    triggerRewardedAd,
    pendingNoMercyBonusPower,
    claimNoMercyStarterPowerAd,
    consumeRerollToken,
    adModal,
    doubleSummaryCoinsWithAd,
    maybeShowInterstitialAfterMatch,
    setActiveTab,
    showToast,
    friendships,
    inviteFriendToPlay,
    saveCustomization,
    wallet,
    hasAdminPermission,
  } = useApp();

  const rerollTokensHeld = Math.max(0, Math.min(MAX_REROLL_TOKENS, wallet.rerollTokens ?? 0));
  const [victoryCardBusy, setVictoryCardBusy] = useState(false);
  const [nmCoachOpen, setNmCoachOpen] = useState(false);
  const nmCoachCheckedRef = useRef(false);
  const streakSnapshotRef = useRef<{ bonus: number; nextStreak: number } | null>(null);

  const isOnline = Boolean(activeRoom);
  const isPassAndPlay = !isOnline && Boolean(offlineMatch?.passAndPlay);
  const myUid = user?.uid || profile.uid;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const myUidRef = useRef(myUid);
  myUidRef.current = myUid;

  const [manualSyncBusy, setManualSyncBusy] = useState(false);
  const handleManualSync = useCallback(async () => {
    if (manualSyncBusy || !isOnline) return;
    setManualSyncBusy(true);
    try {
      const ok = await syncActiveRoomNow();
      showToast(
        ok ? 'Table synced with server.' : 'Still weak signal — retrying automatically…',
        ok ? 'success' : 'info'
      );
    } finally {
      setManualSyncBusy(false);
    }
  }, [manualSyncBusy, isOnline, syncActiveRoomNow, showToast]);

  const buildInitialOfflineState = useCallback((): LocalGameState => {
    const currentProfile = profileRef.current;
    const currentMyUid = myUidRef.current;
    const mode = offlineMatch?.mode || 'classic';

    if (offlineMatch?.passAndPlay) {
      const ppCount = offlineMatch.passAndPlay.playerCount;
      const ppColors: PlayerColor[] =
        ppCount === 2
          ? ['red', 'yellow']
          : ppCount === 3
            ? ['red', 'green', 'yellow']
            : ['red', 'green', 'yellow', 'blue'];

      const seats: RoomSeat[] = ppColors.map((color, idx) => {
        const isBotSeat = idx > 0 && Boolean(offlineMatch.passAndPlay?.seatIsBot?.[idx]);
        if (isBotSeat) {
          const bot = BOT_ROSTER[(idx - 1) % BOT_ROSTER.length];
          return {
            uid: `bot_pp_${bot.uid}_${idx}`,
            name: bot.name,
            avatarId: bot.avatarId,
            avatarFrame: bot.avatarFrame,
            color,
            isBot: true,
            elo: bot.elo,
          };
        }
        const customName =
          offlineMatch.passAndPlay!.playerNames[idx]?.trim() ||
          (idx === 0 ? currentProfile.displayName : `Player ${idx + 1}`);
        const avatarId =
          idx === 0
            ? currentProfile.avatarId
            : BOT_ROSTER[(idx - 1) % BOT_ROSTER.length]?.avatarId || currentProfile.avatarId;
        return {
          uid: idx === 0 ? currentMyUid : `local_p${idx + 1}`,
          name: customName,
          avatarId,
          avatarFrame: idx === 0 ? currentProfile.avatarFrame : 'frame_brass',
          color,
          pinSkin: idx === 0 ? currentProfile.pinSkin || 'pin_classic' : 'pin_classic',
          moveFxId: idx === 0 ? currentProfile.moveFxId || 'move_classic' : 'move_classic',
          captureFxId: idx === 0 ? currentProfile.captureFxId || 'capture_classic' : 'capture_classic',
          isBot: false,
          elo: currentProfile.elo,
          ...(idx === 0 && offlineMatch.bonusPowerId
            ? { bonusPowerId: offlineMatch.bonusPowerId }
            : {}),
        };
      });

      const nmCfg = offlineMatch.noMercy?.enabled ? offlineMatch.noMercy : undefined;
      const initialTokens = createInitialTokens(nmCfg ? 'classic' : mode, ppColors);
      const nmState = nmCfg ? createInitialNoMercyState(nmCfg, seats, initialTokens) : undefined;

      return {
        seats,
        tokens: initialTokens,
        turnIndex: 0,
        diceValue: 0,
        turnPhase: 'roll',
        consecutiveSixes: 0,
        status: 'playing',
        winnerColor: '',
        winnerName: '',
        lastActionText: nmCfg
          ? `NO MERCY! ${seats[0].name} rolls first.`
          : `${seats[0].name}'s turn! Tap ROLL DICE to begin.`,
        turnCount: 0,
        ...(nmCfg ? { noMercy: nmCfg, noMercyState: nmState } : {}),
      };
    }

    const isOfflineTeamMode = Boolean(offlineMatch?.teamMode);
    const count = isOfflineTeamMode ? 4 : offlineMatch?.playerCount || 4;
    const colors: PlayerColor[] =
      count === 2
        ? ['red', 'yellow']
        : count === 3
          ? ['red', 'green', 'yellow']
          : ['red', 'green', 'yellow', 'blue'];

    const seats: RoomSeat[] = [
      {
        uid: currentMyUid,
        name: currentProfile.displayName,
        avatarId: currentProfile.avatarId,
        avatarFrame: currentProfile.avatarFrame,
        color: colors[0],
        pinSkin: currentProfile.pinSkin || 'pin_classic',
        moveFxId: currentProfile.moveFxId || 'move_classic',
        captureFxId: currentProfile.captureFxId || 'capture_classic',
        isBot: false,
        elo: currentProfile.elo,
        ...(offlineMatch?.bonusPowerId ? { bonusPowerId: offlineMatch.bonusPowerId } : {}),
      },
    ];

    for (let i = 1; i < colors.length; i++) {
      const bot = BOT_ROSTER[(i - 1) % BOT_ROSTER.length];
      const isPartnerBot = isOfflineTeamMode && colors[i] === 'yellow';
      const overrideName =
        i === 1 && offlineMatch?.tournamentContext?.opponentName
          ? offlineMatch.tournamentContext.opponentName
          : isPartnerBot
            ? `${bot.name.replace(/\s*\(Bot\)\s*/gi, '')} (Ally)`
            : bot.name;
      seats.push({
        uid: `bot_${bot.uid}_${i}`,
        name: overrideName,
        avatarId: bot.avatarId,
        avatarFrame: bot.avatarFrame,
        color: colors[i],
        isBot: true,
        elo: bot.elo,
      });
    }

    const nmCfg = offlineMatch?.noMercy?.enabled ? offlineMatch.noMercy : undefined;
    const initialTokens = createInitialTokens(nmCfg ? 'classic' : mode, colors);
    const nmState = nmCfg ? createInitialNoMercyState(nmCfg, seats, initialTokens) : undefined;

    return {
      seats,
      tokens: initialTokens,
      turnIndex: 0,
      diceValue: 0,
      turnPhase: 'roll',
      consecutiveSixes: 0,
      status: 'playing',
      winnerColor: '',
      winnerName: '',
      lastActionText: isOfflineTeamMode
        ? nmCfg
          ? '2v2 NO MERCY! Team Gold (You + Yellow) vs Team Blue — Roll!'
          : '2v2 Team Up! Team Gold (You + Yellow) vs Team Blue — Tap ROLL DICE!'
        : nmCfg
          ? `NO MERCY! Tap ROLL DICE or cast a Power.`
          : `Your turn! Tap ROLL DICE to begin.`,
      turnCount: 0,
      ...(nmCfg ? { noMercy: nmCfg, noMercyState: nmState } : {}),
    };
  }, [offlineMatch]);

  const pausedOfflineSnapshotRef = useRef<PausedOfflineSnapshot | null>(pausedOfflineSnapshot);
  pausedOfflineSnapshotRef.current = pausedOfflineSnapshot;

  const [localGame, setLocalGame] = useState<LocalGameState>(() => {
    if (pausedOfflineSnapshot && pausedOfflineSnapshot.status === 'playing') {
      return {
        seats: pausedOfflineSnapshot.seats,
        tokens: cloneTokenPositions(pausedOfflineSnapshot.tokens),
        turnIndex: pausedOfflineSnapshot.turnIndex,
        diceValue: pausedOfflineSnapshot.diceValue,
        turnPhase: pausedOfflineSnapshot.turnPhase,
        consecutiveSixes: pausedOfflineSnapshot.consecutiveSixes,
        status: pausedOfflineSnapshot.status,
        winnerColor: pausedOfflineSnapshot.winnerColor,
        winnerName: pausedOfflineSnapshot.winnerName,
        lastActionText: pausedOfflineSnapshot.lastActionText,
        turnCount: pausedOfflineSnapshot.turnCount,
        ...(pausedOfflineSnapshot.noMercy ? { noMercy: pausedOfflineSnapshot.noMercy } : {}),
        ...(pausedOfflineSnapshot.noMercyState
          ? { noMercyState: cloneNoMercyState(pausedOfflineSnapshot.noMercyState) }
          : {}),
      };
    }
    return buildInitialOfflineState();
  });
  const [onlineDisplayTokens, setOnlineDisplayTokens] = useState<TokenPositions | null>(() =>
    activeRoom ? cloneTokenPositions(activeRoom.tokens) : null
  );
  const [remotePlayback, setRemotePlayback] = useState<RemotePlaybackState>({
    active: false,
    actorColor: 'red',
    actorName: '',
    rolling: false,
    diceValue: 0,
    statusText: '',
  });
  const [rollingAnim, setRollingAnim] = useState(false);
  const [boardAnimating, setBoardAnimating] = useState(false);
  const [holdPause, setHoldPause] = useState(false);
  const [holdDiceOverride, setHoldDiceOverride] = useState<number | null>(null);
  const [holdStatusOverride, setHoldStatusOverride] = useState<string | null>(null);
  const [boardBanner, setBoardBanner] = useState<BoardBanner | null>(null);

  const [chatInput, setChatInput] = useState('');
  const [chatSheetOpen, setChatSheetOpen] = useState(false);
  const [tauntTrayOpen, setTauntTrayOpen] = useState(false);
  const [tauntsMuted, setTauntsMuted] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(TAUNT_MUTE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [tauntCooldownUntil, setTauntCooldownUntil] = useState(0);
  const [tauntCooldownSec, setTauntCooldownSec] = useState(0);
  const [activeBoardTaunts, setActiveBoardTaunts] = useState<
    Partial<Record<PlayerColor, ActiveBoardTaunt>>
  >({});
  const tauntTimersRef = useRef<Partial<Record<PlayerColor, ReturnType<typeof setTimeout>>>>({});
  const lastLocalTauntRef = useRef<{ emoteId: TauntEmoteId; sentAtMs: number } | null>(null);
  const [unreadChat, setUnreadChat] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [invitingUid, setInvitingUid] = useState<string | null>(null);
  const [rerollUsedThisMatch, setRerollUsedThisMatch] = useState(false);
  const [dryRollRerollCtx, setDryRollRerollCtx] = useState<{ rolled: number } | null>(null);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);
  const [personalFinishSummary, setPersonalFinishSummary] = useState<MatchSummary | null>(null);
  const [isSpectating, setIsSpectating] = useState(false);
  const [seatReaction, setSeatReaction] = useState<{ color: PlayerColor; text: string } | null>(null);
  const [autoFillSeconds, setAutoFillSeconds] = useState(PUBLIC_MATCH_WAIT_SECONDS);
  const [autoFillPaused, setAutoFillPaused] = useState(false);
  const [startingMatch, setStartingMatch] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [guestWaitSeconds, setGuestWaitSeconds] = useState(0);
  const [turnIdleSeconds, setTurnIdleSeconds] = useState(0);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [offlineExitConfirmOpen, setOfflineExitConfirmOpen] = useState(false);
  const [exitBusy, setExitBusy] = useState(false);
  const [waitingExtrasOpen, setWaitingExtrasOpen] = useState(false);
  const [waitingBotLoadingSlot, setWaitingBotLoadingSlot] = useState<string | null>(null);
  const [switchingTeamColor, setSwitchingTeamColor] = useState<PlayerColor | null>(null);
  const [acquiredPowerFx, setAcquiredPowerFx] = useState<{
    powerId: NoMercyPowerId;
    key: number;
  } | null>(null);
  const acquiredPowerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [rematchLoading, setRematchLoading] = useState(false);
  const [controlSyncBusy, setControlSyncBusy] = useState(false);
  const [activeTargeting, setActiveTargeting] = useState<ActivePowerTargeting | null>(null);
  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const [nmGuideOpen, setNmGuideOpen] = useState(false);
  const [nmHeaderClockMs, setNmHeaderClockMs] = useState(() => Date.now());
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false
  );

  useEffect(() => {
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (exitConfirmOpen) {
        setExitConfirmOpen(false);
      } else if (offlineExitConfirmOpen) {
        setOfflineExitConfirmOpen(false);
      } else if (nmGuideOpen) {
        setNmGuideOpen(false);
      } else if (tableMenuOpen) {
        setTableMenuOpen(false);
      } else if (inviteModalOpen) {
        setInviteModalOpen(false);
      } else if (waitingExtrasOpen) {
        setWaitingExtrasOpen(false);
      } else if (tauntTrayOpen) {
        setTauntTrayOpen(false);
      } else if (chatSheetOpen) {
        setChatSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [
    exitConfirmOpen,
    offlineExitConfirmOpen,
    nmGuideOpen,
    tableMenuOpen,
    inviteModalOpen,
    waitingExtrasOpen,
    tauntTrayOpen,
    chatSheetOpen,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktopViewport(e.matches);
    setIsDesktopViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const activeBackdropTheme = getBackdropThemeById(backdropThemeId);

  const handleCycleBackdrop = () => {
    const idx = BACKDROP_THEMES.findIndex((t) => t.id === backdropThemeId);
    const next = BACKDROP_THEMES[(idx + 1) % BACKDROP_THEMES.length];
    cycleBackdropTheme();
    showToast(`Backdrop: ${next.name}`, 'info');
  };

  const playerCapturesRef = useRef(0);
  const playerSixesRef = useRef(0);
  const summaryRecordedRef = useRef(false);
  const finalSummaryShownRef = useRef(false);
  const doubledRewardRef = useRef(false);
  const prevSeatRanksRef = useRef<Record<string, number>>({});
  const autoFillFiredRef = useRef(false);
  const startInFlightRef = useRef(false);
  const activeRoomLatestRef = useRef(activeRoom);
  activeRoomLatestRef.current = activeRoom;
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const lastMsgCountRef = useRef(0);
  const prevIsMyTurnRef = useRef(false);
  const prevTurnIndexRef = useRef(-1);
  const bannerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matchSessionRef = useRef(0);
  const turnActionLockRef = useRef(false);
  const inFlightRollPromiseRef = useRef<Promise<boolean> | null>(null);
  const activeTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const dryRollPassTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDryRollCommitRef = useRef<(() => Promise<void>) | null>(null);
  const prevAdModalRef = useRef(adModal);
  const prevRoomMetaRef = useRef<{ id: string | null; status: string | null }>({
    id: null,
    status: null,
  });
  const prevObservedRoomRef = useRef<{
    roomId: string;
    turnIndex: number;
    turnPhase: 'roll' | 'move';
    diceValue: number;
    turnCount: number;
    tokensSig: string;
    tokens: TokenPositions;
    lastNmFxId: string | null;
  } | null>(null);
  const localSubmittedSigsRef = useRef<Set<string>>(new Set());
  const remoteQueueRef = useRef<RemoteQueueItem[]>([]);
  const remoteProcessingRef = useRef(false);
  const remoteQueueEpochRef = useRef(0);
  const lastRemoteRollRef = useRef(0);
  const observedNmFxIdsRef = useRef<Set<string>>(
    new Set(
      pausedOfflineSnapshot?.noMercyState?.lastFx?.id != null
        ? [String(pausedOfflineSnapshot.noMercyState.lastFx.id)]
        : []
    )
  );
  const pendingCrateRevealPowerIdRef = useRef<NoMercyPowerId | null>(null);
  const isMountedRef = useRef(true);
  const exitActionLockRef = useRef(false);
  const boardAnimatingRef = useRef(false);
  const boardAnimIdleResolversRef = useRef<Array<() => void>>([]);
  const latestOnlineTokensRef = useRef<TokenPositions | null>(null);
  latestOnlineTokensRef.current = activeRoom ? activeRoom.tokens : null;

  const handleBoardAnimatingChange = useCallback((animating: boolean) => {
    boardAnimatingRef.current = animating;
    if (isMountedRef.current) {
      setBoardAnimating(animating);
    }
    if (!animating && boardAnimIdleResolversRef.current.length > 0) {
      const resolvers = boardAnimIdleResolversRef.current.splice(0);
      resolvers.forEach((resolve) => resolve());
    }
  }, []);

  const waitForBoardIdle = useCallback((maxWaitMs: number): Promise<void> => {
    return new Promise((resolve) => {
      if (!boardAnimatingRef.current) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        const idx = boardAnimIdleResolversRef.current.indexOf(done);
        if (idx >= 0) boardAnimIdleResolversRef.current.splice(idx, 1);
        resolve();
      };
      boardAnimIdleResolversRef.current.push(done);
      const timeoutId = setTimeout(done, maxWaitMs);
      activeTimersRef.current.add(timeoutId);
    });
  }, []);

  const clearAllTimers = useCallback(() => {
    activeTimersRef.current.forEach((id) => clearTimeout(id));
    activeTimersRef.current.clear();
    dryRollPassTimerRef.current = null;
    pendingDryRollCommitRef.current = null;
    if (boardAnimIdleResolversRef.current.length > 0) {
      const resolvers = boardAnimIdleResolversRef.current.splice(0);
      resolvers.forEach((resolve) => resolve());
    }
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      activeTimersRef.current.delete(id);
      fn();
    }, ms);
    activeTimersRef.current.add(id);
    return id;
  }, []);

  const sleepSession = useCallback(
    (ms: number) =>
      new Promise<void>((resolve) => {
        scheduleTimer(resolve, ms);
      }),
    [scheduleTimer]
  );

  const flashBanner = useCallback(
    (title: string, tone: BoardBanner['tone'], subtitle?: string, durationMs = 1450) => {
      if (!isMountedRef.current) return;
      const id = Date.now() + Math.random();
      setBoardBanner({ id, title, subtitle, tone });
      if (bannerTimeoutRef.current) clearTimeout(bannerTimeoutRef.current);
      bannerTimeoutRef.current = setTimeout(() => {
        if (isMountedRef.current) {
          setBoardBanner((prev) => (prev?.id === id ? null : prev));
        }
      }, durationMs);
    },
    []
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      matchSessionRef.current += 1;
      turnActionLockRef.current = false;
      remoteQueueRef.current = [];
      remoteProcessingRef.current = false;
      clearAllTimers();
      if (bannerTimeoutRef.current) clearTimeout(bannerTimeoutRef.current);
      Object.values(tauntTimersRef.current).forEach((t) => {
        if (t) clearTimeout(t);
      });
      tauntTimersRef.current = {};
    };
  }, [clearAllTimers]);

  const toggleTauntsMuted = useCallback(() => {
    setTauntsMuted((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(TAUNT_MUTE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      if (next) {
        setActiveBoardTaunts({});
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (tauntCooldownUntil <= Date.now()) {
      setTauntCooldownSec(0);
      return;
    }
    const tick = () => {
      const leftMs = tauntCooldownUntil - Date.now();
      if (leftMs <= 0) {
        setTauntCooldownSec(0);
      } else {
        setTauntCooldownSec(Math.ceil(leftMs / 1000));
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [tauntCooldownUntil]);

  const triggerBoardTaunt = useCallback(
    (color: PlayerColor, emoteId: TauntEmoteId, senderName: string, isOwn = false) => {
      if (tauntsMuted && !isOwn) return;
      const now = Date.now();
      const key = `${color}-${emoteId}-${now}`;
      tabletopAudio.playTauntSound(emoteId);
      setActiveBoardTaunts((prev) => ({
        ...prev,
        [color]: {
          key,
          color,
          emoteId,
          senderName: senderName.replace(/\s*\(Bot\)\s*/gi, '') || color.toUpperCase(),
          createdAtMs: now,
        },
      }));
      const prevTimer = tauntTimersRef.current[color];
      if (prevTimer) clearTimeout(prevTimer);
      tauntTimersRef.current[color] = setTimeout(() => {
        setActiveBoardTaunts((prev) => {
          if (prev[color]?.key !== key) return prev;
          const next = { ...prev };
          delete next[color];
          return next;
        });
      }, 2700);
    },
    [tauntsMuted]
  );

  const triggerSeatBubble = useCallback((color: PlayerColor, text: string) => {
    setSeatReaction({ color, text });
    setTimeout(() => {
      setSeatReaction((prev) => (prev && prev.text === text ? null : prev));
    }, 2200);
  }, []);

  // Keep Seat 0 uid synced in offline matches if auth resolves mid-match without resetting progress
  useEffect(() => {
    if (isOnline || !offlineMatch) return;
    setLocalGame((prev) => {
      if (prev.seats.length === 0 || prev.seats[0].isBot || prev.seats[0].uid === myUid) {
        return prev;
      }
      const nextSeats = [...prev.seats];
      nextSeats[0] = { ...nextSeats[0], uid: myUid };
      return { ...prev, seats: nextSeats };
    });
  }, [isOnline, offlineMatch, myUid]);

  useEffect(() => {
    if (!isOnline && offlineMatch) {
      matchSessionRef.current += 1;
      turnActionLockRef.current = false;
      clearAllTimers();
      setMatchSummary(null);
      setPersonalFinishSummary(null);
      setIsSpectating(false);
      setActiveTargeting(null);
      setAcquiredPowerFx(null);
      setRerollUsedThisMatch(false);
      setDryRollRerollCtx(null);
      setRollingAnim(false);
      setBoardAnimating(false);
      setHoldPause(false);
      setHoldDiceOverride(null);
      setHoldStatusOverride(null);
      prevSeatRanksRef.current = {};
      prevIsMyTurnRef.current = false;

      const resumeSnap = pausedOfflineSnapshotRef.current;
      if (resumeSnap && resumeSnap.status === 'playing') {
        setLocalGame({
          seats: resumeSnap.seats,
          tokens: cloneTokenPositions(resumeSnap.tokens),
          turnIndex: resumeSnap.turnIndex,
          diceValue: resumeSnap.diceValue,
          turnPhase: resumeSnap.turnPhase,
          consecutiveSixes: resumeSnap.consecutiveSixes,
          status: resumeSnap.status,
          winnerColor: resumeSnap.winnerColor,
          winnerName: resumeSnap.winnerName,
          lastActionText: resumeSnap.lastActionText,
          turnCount: resumeSnap.turnCount,
          ...(resumeSnap.noMercy ? { noMercy: resumeSnap.noMercy } : {}),
          ...(resumeSnap.noMercyState
            ? { noMercyState: cloneNoMercyState(resumeSnap.noMercyState) }
            : {}),
        });
        playerCapturesRef.current = resumeSnap.capturesByPlayer || 0;
        playerSixesRef.current = resumeSnap.sixesByPlayer || 0;
        observedNmFxIdsRef.current = new Set(
          resumeSnap.noMercyState?.lastFx?.id != null
            ? [String(resumeSnap.noMercyState.lastFx.id)]
            : []
        );
        summaryRecordedRef.current = false;
        finalSummaryShownRef.current = false;
        doubledRewardRef.current = false;
        prevTurnIndexRef.current = resumeSnap.turnIndex;
        flashBanner(
          'MATCH RESUMED!',
          'start',
          `Turn ${resumeSnap.turnCount + 1} · Pick up right where you left off`,
          1350
        );
        return;
      }

      setLocalGame(buildInitialOfflineState());
      observedNmFxIdsRef.current = new Set();
      playerCapturesRef.current = 0;
      playerSixesRef.current = 0;
      summaryRecordedRef.current = false;
      finalSummaryShownRef.current = false;
      doubledRewardRef.current = false;
      prevTurnIndexRef.current = 0;
      const firstPlayerName = offlineMatch.passAndPlay?.playerNames[0]?.trim() || 'Player 1';
      const isNmOffline = Boolean(offlineMatch.noMercy?.enabled);
      flashBanner(
        isNmOffline
          ? 'LUDO NO MERCY!'
          : offlineMatch.passAndPlay
            ? 'PASS & PLAY!'
            : 'GAME START!',
        isNmOffline ? 'capture' : 'start',
        isNmOffline
          ? `${getNoMercyVariantMeta(offlineMatch.noMercy!.variant).name} — Powers Armed!`
          : offlineMatch.passAndPlay
            ? `${firstPlayerName} goes first — Roll the Dice!`
            : 'Your Turn — Roll the Dice!',
        1450
      );
    }
  }, [isOnline, offlineMatch, buildInitialOfflineState, flashBanner, clearAllTimers]);

  // Continuously save offline progress while actively playing so Back/Home/Refresh never loses turns
  useEffect(() => {
    if (isOnline || !offlineMatch) return;
    if (localGame.status === 'playing') {
      saveOfflineGameSnapshot({
        config: offlineMatch,
        seats: localGame.seats,
        tokens: cloneTokenPositions(localGame.tokens),
        turnIndex: localGame.turnIndex,
        diceValue: localGame.diceValue,
        turnPhase: localGame.turnPhase,
        consecutiveSixes: localGame.consecutiveSixes,
        status: localGame.status,
        winnerColor: localGame.winnerColor,
        winnerName: localGame.winnerName,
        lastActionText: localGame.lastActionText,
        turnCount: localGame.turnCount,
        ...(localGame.noMercy ? { noMercy: localGame.noMercy } : {}),
        ...(localGame.noMercyState
          ? { noMercyState: cloneNoMercyState(localGame.noMercyState) }
          : {}),
        capturesByPlayer: playerCapturesRef.current,
        sixesByPlayer: playerSixesRef.current,
        savedAtMs: Date.now(),
      });
    } else if (localGame.status === 'finished') {
      clearOfflineGameSnapshot();
    }
  }, [isOnline, offlineMatch, localGame, saveOfflineGameSnapshot, clearOfflineGameSnapshot]);

  useEffect(() => {
    const currentRoom = activeRoomLatestRef.current;
    if (!currentRoom?.id) {
      prevRoomMetaRef.current = { id: null, status: null };
      prevObservedRoomRef.current = null;
      remoteQueueRef.current = [];
      remoteProcessingRef.current = false;
      autoFillFiredRef.current = false;
      startInFlightRef.current = false;
      setStartingMatch(false);
      setStartError(null);
      setOnlineDisplayTokens(null);
      setRemotePlayback({
        active: false,
        actorColor: 'red',
        actorName: '',
        rolling: false,
        diceValue: 0,
        statusText: '',
      });
      return;
    }

    const prevMeta = prevRoomMetaRef.current;
    const roomChanged = prevMeta.id !== currentRoom.id;
    const enteredPlayingFromWaiting =
      prevMeta.id === currentRoom.id &&
      prevMeta.status === 'waiting' &&
      currentRoom.status === 'playing';
    const rolledBackToWaiting =
      prevMeta.id === currentRoom.id &&
      prevMeta.status === 'playing' &&
      currentRoom.status === 'waiting';

    prevRoomMetaRef.current = { id: currentRoom.id, status: currentRoom.status };

    if (rolledBackToWaiting) {
      // Server rejected or rolled back an optimistic waiting -> playing transition:
      // immediately halt auto-start retries so the UI never flickers in a loop.
      autoFillFiredRef.current = true;
      startInFlightRef.current = false;
      setStartingMatch(false);
      setAutoFillPaused(true);
      setStartError((prev) =>
        prev || 'Could not start the match on the server. Tap Retry Start or play Offline vs Bot.'
      );
      clearAllTimers();
      remoteQueueEpochRef.current += 1;
      remoteQueueRef.current = [];
      remoteProcessingRef.current = false;
      return;
    }

    // Only reset timers/animations when joining a new room or transitioning waiting -> playing.
    // Never interrupt an active winning hop when status changes playing -> finished!
    if (!roomChanged && !enteredPlayingFromWaiting) {
      return;
    }

    matchSessionRef.current += 1;
    turnActionLockRef.current = false;
    inFlightRollPromiseRef.current = null;
    clearAllTimers();
    remoteQueueEpochRef.current += 1;
    remoteQueueRef.current = [];
    remoteProcessingRef.current = false;
    localSubmittedSigsRef.current.clear();
    lastRemoteRollRef.current = 0;
    playerCapturesRef.current = 0;
    playerSixesRef.current = 0;
    summaryRecordedRef.current = false;
    finalSummaryShownRef.current = false;
    doubledRewardRef.current = false;
    const initialRanks: Record<string, number> = {};
    for (const s of currentRoom.seats) {
      if (typeof s.finishRank === 'number') {
        initialRanks[`${s.uid}:${s.color}`] = s.finishRank;
      }
    }
    prevSeatRanksRef.current = initialRanks;
    const myRejoinedSeat = currentRoom.seats.find((s) => !s.isBot && s.uid === myUid);
    const rejoinedAlreadyFinished = Boolean(
      myRejoinedSeat &&
        currentRoom.status === 'playing' &&
        isSeatFinished(myRejoinedSeat, currentRoom.tokens)
    );
    if (roomChanged) {
      autoFillFiredRef.current = false;
      startInFlightRef.current = false;
      setStartingMatch(false);
      setStartError(null);
      setAutoFillSeconds(PUBLIC_MATCH_WAIT_SECONDS);
      setAutoFillPaused(false);
    }
    setGuestWaitSeconds(0);
    setMatchSummary(null);
    setPersonalFinishSummary(null);
    setIsSpectating(rejoinedAlreadyFinished);
    setActiveTargeting(null);
    observedNmFxIdsRef.current = new Set(
      currentRoom.noMercyState?.lastFx?.id != null
        ? [String(currentRoom.noMercyState.lastFx.id)]
        : []
    );
    setRerollUsedThisMatch(false);
    setDryRollRerollCtx(null);
    setUnreadChat(0);
    setRollingAnim(false);
    boardAnimatingRef.current = false;
    setBoardAnimating(false);
    setHoldPause(false);
    setHoldDiceOverride(null);
    setHoldStatusOverride(null);
    setRemotePlayback({
      active: false,
      actorColor: 'red',
      actorName: '',
      rolling: false,
      diceValue: 0,
      statusText: '',
    });
    setOnlineDisplayTokens(cloneTokenPositions(currentRoom.tokens));
    prevObservedRoomRef.current = {
      roomId: currentRoom.id,
      turnIndex: currentRoom.turnIndex,
      turnPhase: currentRoom.turnPhase,
      diceValue: currentRoom.diceValue,
      turnCount: currentRoom.turnCount,
      tokensSig: getTokensSig(currentRoom.tokens),
      tokens: cloneTokenPositions(currentRoom.tokens),
      lastNmFxId:
        currentRoom.noMercyState?.lastFx?.id != null
          ? String(currentRoom.noMercyState.lastFx.id)
          : null,
    };
    lastMsgCountRef.current = 0;
    prevIsMyTurnRef.current = false;
    if (currentRoom.status === 'playing') {
      const isNmRoom = Boolean(currentRoom.noMercy?.enabled);
      flashBanner(
        rejoinedAlreadyFinished
          ? 'SPECTATING LIVE'
          : isNmRoom
            ? 'LUDO NO MERCY!'
            : 'GAME START!',
        isNmRoom && !rejoinedAlreadyFinished ? 'capture' : 'start',
        rejoinedAlreadyFinished
          ? `You finished #${myRejoinedSeat?.finishRank || 1} — watching remaining players`
          : isNmRoom
            ? `${getNoMercyVariantMeta(currentRoom.noMercy!.variant).name} · Live Table`
            : 'Live Multiplayer Table',
        1450
      );
    }
  }, [activeRoom?.id, activeRoom?.status, myUid, flashBanner, clearAllTimers]);

  const drainRemoteQueue = useCallback(async () => {
    if (remoteProcessingRef.current) return;
    remoteProcessingRef.current = true;
    const sessionId = matchSessionRef.current;
    const queueEpoch = remoteQueueEpochRef.current;
    const isStaleRun = () =>
      sessionId !== matchSessionRef.current || queueEpoch !== remoteQueueEpochRef.current;

    try {
      while (remoteQueueRef.current.length > 0) {
        if (isStaleRun()) return;

        // If the board is still finishing an earlier hop, wait smoothly before starting the next remote event
        if (boardAnimatingRef.current) {
          await waitForBoardIdle(2600);
          if (isStaleRun()) return;
        }

        const item = remoteQueueRef.current.shift()!;

        if (item.type === 'roll') {
          lastRemoteRollRef.current = item.rolled;
          setRemotePlayback({
            active: true,
            actorColor: item.actorColor,
            actorName: item.actorName,
            rolling: true,
            diceValue: 0,
            statusText: `${item.actorName} is rolling...`,
          });
          tabletopAudio.playDiceRoll();
          await sleepSession(540);
          if (isStaleRun()) return;

          setRemotePlayback({
            active: true,
            actorColor: item.actorColor,
            actorName: item.actorName,
            rolling: false,
            diceValue: item.rolled,
            statusText: `${item.actorName} rolled ${item.rolled}!`,
          });

          if (item.rolled === 6) {
            tabletopAudio.playSixFanfare();
            triggerSeatBubble(item.actorColor, 'Rolled a SIX!');
            flashBanner('LUCKY 6!', 'six', `${item.actorName} gets a bonus roll!`, 1100);
          } else {
            triggerSeatBubble(item.actorColor, `Rolled ${item.rolled}!`);
          }

          await sleepSession(item.rolled === 6 ? 420 : 280);
          if (isStaleRun()) return;
        } else if (item.type === 'no-move') {
          lastRemoteRollRef.current = item.rolled;
          setRemotePlayback({
            active: true,
            actorColor: item.actorColor,
            actorName: item.actorName,
            rolling: true,
            diceValue: 0,
            statusText: `${item.actorName} is rolling...`,
          });
          tabletopAudio.playDiceRoll();
          await sleepSession(540);
          if (isStaleRun()) return;

          setRemotePlayback({
            active: true,
            actorColor: item.actorColor,
            actorName: item.actorName,
            rolling: false,
            diceValue: item.rolled,
            statusText: item.isTripleSix
              ? `${item.actorName} rolled three 6s — turn passes!`
              : `${item.actorName} rolled ${item.rolled} — no legal moves.`,
          });
          triggerSeatBubble(
            item.actorColor,
            item.isTripleSix ? 'Three 6s!' : `Rolled ${item.rolled} · No move`
          );

          await sleepSession(780);
          if (isStaleRun()) return;
        } else if (item.type === 'move') {
          setRemotePlayback({
            active: true,
            actorColor: item.actorColor,
            actorName: item.actorName,
            rolling: false,
            diceValue: lastRemoteRollRef.current,
            statusText: `${item.actorName} moving pawn...`,
          });

          // Feed new token positions to LudoBoard so its hop & capture-trace engine runs visibly
          setOnlineDisplayTokens(cloneTokenPositions(item.nextTokens));
          // Allow React commit + LudoBoard's useEffect to raise boardAnimatingRef.current = true
          await sleepSession(90);
          if (isStaleRun()) return;

          if (boardAnimatingRef.current) {
            await waitForBoardIdle(item.capturedCount > 0 ? 4600 : 2600);
            if (isStaleRun()) return;
          }

          if (item.capturedCount > 0) {
            triggerSeatBubble(item.actorColor, 'CAPTURED! +1 Roll');
            flashBanner('CAPTURED!', 'capture', `${item.actorName} earns a bonus roll!`, 1300);
          } else if (item.reachedHome) {
            tabletopAudio.playSafeStar();
            triggerSeatBubble(item.actorColor, 'Home Finish!');
            flashBanner('HOME FINISH!', 'home', `${item.actorName} scored a pawn!`, 1250);
          }

          await sleepSession(180);
          if (isStaleRun()) return;
        }
      }
    } finally {
      if (!isStaleRun()) {
        remoteProcessingRef.current = false;
        if (remoteQueueRef.current.length > 0) {
          drainRemoteQueue();
        } else {
          if (latestOnlineTokensRef.current) {
            setOnlineDisplayTokens(cloneTokenPositions(latestOnlineTokensRef.current));
          }
          setRemotePlayback({
            active: false,
            actorColor: 'red',
            actorName: '',
            rolling: false,
            diceValue: 0,
            statusText: '',
          });
        }
      }
    }
  }, [waitForBoardIdle, sleepSession, triggerSeatBubble, flashBanner]);

  // Watch live Firestore room updates and replay OTHER real players' dice rolls & pawn hops smoothly!
  useEffect(() => {
    if (!isOnline || !activeRoom || (activeRoom.status !== 'playing' && activeRoom.status !== 'finished')) {
      return;
    }

    const nextSig = getTokensSig(activeRoom.tokens);
    const nextNmFxId =
      activeRoom.noMercyState?.lastFx?.id != null
        ? String(activeRoom.noMercyState.lastFx.id)
        : null;
    const prev = prevObservedRoomRef.current;

    if (!prev || prev.roomId !== activeRoom.id) {
      prevObservedRoomRef.current = {
        roomId: activeRoom.id,
        turnIndex: activeRoom.turnIndex,
        turnPhase: activeRoom.turnPhase,
        diceValue: activeRoom.diceValue,
        turnCount: activeRoom.turnCount,
        tokensSig: nextSig,
        tokens: cloneTokenPositions(activeRoom.tokens),
        lastNmFxId: nextNmFxId,
      };
      setOnlineDisplayTokens(cloneTokenPositions(activeRoom.tokens));
      return;
    }

    const somethingChanged =
      prev.tokensSig !== nextSig ||
      prev.turnIndex !== activeRoom.turnIndex ||
      prev.turnPhase !== activeRoom.turnPhase ||
      prev.diceValue !== activeRoom.diceValue ||
      prev.turnCount !== activeRoom.turnCount ||
      prev.lastNmFxId !== nextNmFxId;

    if (!somethingChanged) return;

    const fullTurnSig = buildTurnSig({
      tokens: activeRoom.tokens,
      turnIndex: activeRoom.turnIndex,
      turnPhase: activeRoom.turnPhase,
      diceValue: activeRoom.diceValue,
      turnCount: activeRoom.turnCount,
      noMercyState: activeRoom.noMercyState,
    });

    // Update observed snapshot right away
    prevObservedRoomRef.current = {
      roomId: activeRoom.id,
      turnIndex: activeRoom.turnIndex,
      turnPhase: activeRoom.turnPhase,
      diceValue: activeRoom.diceValue,
      turnCount: activeRoom.turnCount,
      tokensSig: nextSig,
      tokens: cloneTokenPositions(activeRoom.tokens),
      lastNmFxId: nextNmFxId,
    };

    // If THIS device submitted this exact turn state (my own move, power cast, or a bot I drove locally),
    // sync immediately without re-animating. Keep recent signatures (bounded) so both optimistic update
    // AND the confirming server snapshot never trigger a duplicate dice tumble or chop.
    if (localSubmittedSigsRef.current.has(fullTurnSig)) {
      if (localSubmittedSigsRef.current.size > 40) {
        const recent = Array.from(localSubmittedSigsRef.current).slice(-20);
        localSubmittedSigsRef.current = new Set(recent);
      }
      if (prev.tokensSig !== nextSig) {
        setOnlineDisplayTokens(cloneTokenPositions(activeRoom.tokens));
      }
      return;
    }

    // Remote No Mercy power activation (in roll phase) — snap tokens immediately without a fake dice tumble!
    if (
      activeRoom.noMercy?.enabled &&
      nextNmFxId !== prev.lastNmFxId &&
      nextNmFxId !== null &&
      prev.turnPhase === 'roll' &&
      activeRoom.turnPhase === 'roll'
    ) {
      if (prev.tokensSig !== nextSig) {
        setOnlineDisplayTokens(cloneTokenPositions(activeRoom.tokens));
      }
      return;
    }

    // If a network burst queued > 2 remote replay steps, snap cleanly to the latest board state
    // so live gameplay catches up immediately without stalling behind stale animations.
    if (remoteQueueRef.current.length >= 2) {
      remoteQueueEpochRef.current += 1;
      remoteQueueRef.current = [];
      remoteProcessingRef.current = false;
      setOnlineDisplayTokens(cloneTokenPositions(activeRoom.tokens));
      setRemotePlayback({
        active: false,
        actorColor: 'red',
        actorName: '',
        rolling: false,
        diceValue: 0,
        statusText: '',
      });
      return;
    }

    const actorSeat = activeRoom.seats[prev.turnIndex] || activeRoom.seats[0];
    const actorName = (actorSeat?.name || 'Player').replace(' (Bot)', '');
    const actorColor: PlayerColor = actorSeat?.color || 'red';

    // Case 1: Remote player rolled dice and entered 'move' phase
    if (prev.turnPhase === 'roll' && activeRoom.turnPhase === 'move' && activeRoom.diceValue >= 1) {
      remoteQueueRef.current.push({
        type: 'roll',
        actorColor,
        actorName,
        rolled: activeRoom.diceValue,
      });
      drainRemoteQueue();
      return;
    }

    // Case 2: Remote player rolled dice and had NO legal moves (or rolled three 6s / thawed from freeze)
    if (activeRoom.turnCount > prev.turnCount && prev.tokensSig === nextSig) {
      if (activeRoom.noMercy?.enabled && /thawed|FROZEN/i.test(activeRoom.lastActionText || '')) {
        triggerSeatBubble(actorColor, 'FROZEN!');
        return;
      }
      const parsed = parseRolledValueFromText(activeRoom.lastActionText || '');
      remoteQueueRef.current.push({
        type: 'no-move',
        actorColor,
        actorName,
        rolled: parsed.rolled,
        isTripleSix: parsed.isTripleSix,
        statusText: activeRoom.lastActionText,
      });
      drainRemoteQueue();
      return;
    }

    // Case 3: Remote player moved a pawn!
    if (prev.tokensSig !== nextSig) {
      let movedColor: PlayerColor = actorColor;
      let movedFrom = -1;
      let movedTo = -1;
      let capturedCount = 0;

      for (const c of ALL_TOKEN_COLORS) {
        for (let i = 0; i < 4; i++) {
          const oldS = prev.tokens?.[c]?.[i] ?? -1;
          const newS = activeRoom.tokens?.[c]?.[i] ?? -1;
          if (newS > oldS) {
            movedColor = c;
            movedFrom = oldS;
            movedTo = newS;
          } else if (oldS >= 0 && newS === -1) {
            capturedCount++;
          }
        }
      }

      const moverSeat = activeRoom.seats.find((s) => s.color === movedColor) || actorSeat;
      const moverName = (moverSeat?.name || actorName).replace(' (Bot)', '');

      // If network coalesced roll + move into a single snapshot, synthesize the dice tumble right before the hop!
      if (prev.turnPhase === 'roll' && movedTo >= 0) {
        const inferredRoll =
          movedFrom === -1 && movedTo === 0
            ? 6
            : Math.max(1, Math.min(6, movedTo - movedFrom));
        remoteQueueRef.current.push({
          type: 'roll',
          actorColor: movedColor,
          actorName: moverName,
          rolled: inferredRoll,
        });
      }

      remoteQueueRef.current.push({
        type: 'move',
        actorColor: movedColor,
        actorName: moverName,
        nextTokens: cloneTokenPositions(activeRoom.tokens),
        capturedCount,
        reachedHome: movedTo === 56,
        statusText: activeRoom.lastActionText,
      });
      drainRemoteQueue();
      return;
    }

    // Fallback reconciliation: keep display tokens synced with server state
    if (!remoteProcessingRef.current && latestOnlineTokensRef.current) {
      setOnlineDisplayTokens(cloneTokenPositions(latestOnlineTokensRef.current));
    }
  }, [isOnline, activeRoom, drainRemoteQueue, triggerSeatBubble]);

  // Watchdog: remotePlayback can NEVER lock out real-time gameplay or user input if an animation stalls
  useEffect(() => {
    if (!remotePlayback.active) return;
    const watchdog = setTimeout(() => {
      remoteQueueEpochRef.current += 1;
      remoteQueueRef.current = [];
      remoteProcessingRef.current = false;
      boardAnimatingRef.current = false;
      setBoardAnimating(false);
      if (latestOnlineTokensRef.current) {
        setOnlineDisplayTokens(cloneTokenPositions(latestOnlineTokensRef.current));
      }
      setRemotePlayback({
        active: false,
        actorColor: 'red',
        actorName: '',
        rolling: false,
        diceValue: 0,
        statusText: '',
      });
    }, 6500);
    return () => clearTimeout(watchdog);
  }, [remotePlayback.active, remotePlayback.statusText, remotePlayback.rolling]);

  // Track wait duration for non-host guests in a public waiting room so they are never stuck
  useEffect(() => {
    if (
      !activeRoom ||
      activeRoom.status !== 'waiting' ||
      activeRoom.visibility !== 'public' ||
      activeRoom.hostUid === myUid
    ) {
      setGuestWaitSeconds(0);
      return;
    }
    const id = setInterval(() => {
      setGuestWaitSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [activeRoom?.id, activeRoom?.status, activeRoom?.visibility, activeRoom?.hostUid, myUid]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
    if (roomMessages.length > lastMsgCountRef.current) {
      const latest = roomMessages[roomMessages.length - 1];
      if (latest && Date.now() - latest.createdAtMs < 5500) {
        const parsedTaunt = parseTauntMessage(latest.text);
        if (parsedTaunt) {
          const ownRecent =
            latest.senderUid === myUid &&
            lastLocalTauntRef.current &&
            lastLocalTauntRef.current.emoteId === parsedTaunt.id &&
            Date.now() - lastLocalTauntRef.current.sentAtMs < 4000;
          if (!ownRecent) {
            triggerBoardTaunt(
              latest.senderColor,
              parsedTaunt.id,
              latest.senderName,
              latest.senderUid === myUid
            );
          }
        } else {
          triggerSeatBubble(latest.senderColor, latest.text);
          if (!chatSheetOpen) {
            setUnreadChat((c) => Math.min(9, c + 1));
          }
        }
      }
      lastMsgCountRef.current = roomMessages.length;
    }
  }, [roomMessages, chatSheetOpen, triggerSeatBubble, triggerBoardTaunt, myUid]);

  const seats: RoomSeat[] = isOnline ? activeRoom!.seats : localGame.seats;
  const tokens: TokenPositions = isOnline ? activeRoom!.tokens : localGame.tokens;
  const boardTokens: TokenPositions = isOnline
    ? onlineDisplayTokens ?? activeRoom!.tokens
    : localGame.tokens;
  const turnIndex = isOnline ? activeRoom!.turnIndex : localGame.turnIndex;
  const rawDiceValue = isOnline ? activeRoom!.diceValue : localGame.diceValue;
  const diceValue = remotePlayback.active
    ? remotePlayback.diceValue
    : holdDiceOverride ?? rawDiceValue;
  const effectiveRollingAnim = rollingAnim || remotePlayback.rolling;
  const turnPhase = isOnline ? activeRoom!.turnPhase : localGame.turnPhase;
  const consecutiveSixes = isOnline ? activeRoom!.consecutiveSixes : localGame.consecutiveSixes;
  const gameStatus = isOnline ? activeRoom!.status : localGame.status;
  const rawActionText = isOnline ? activeRoom!.lastActionText : localGame.lastActionText;
  const lastActionText = remotePlayback.active
    ? remotePlayback.statusText
    : holdStatusOverride ?? rawActionText;
  const turnCount = isOnline ? activeRoom!.turnCount : localGame.turnCount;
  const noMercyConfig: NoMercyConfig | undefined = isOnline
    ? activeRoom?.noMercy
    : localGame.noMercy;
  const noMercyState: NoMercyRoomState | undefined = isOnline
    ? activeRoom?.noMercyState
    : localGame.noMercyState;
  const isNoMercy = Boolean(noMercyConfig?.enabled && noMercyState);

  useEffect(() => {
    if (
      !isNoMercy ||
      gameStatus !== 'playing' ||
      noMercyState?.variant !== 'chase_leader' ||
      noMercyState?.leaderPhaseActive
    ) {
      return;
    }
    setNmHeaderClockMs(Date.now());
    const id = setInterval(() => setNmHeaderClockMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isNoMercy, gameStatus, noMercyState?.variant, noMercyState?.leaderPhaseActive]);

  useEffect(() => {
    if (turnCount === 0) {
      streakSnapshotRef.current = null;
    }
  }, [turnCount, activeRoomId]);

  useEffect(() => {
    if (!isNoMercy || gameStatus !== 'playing' || matchSummary || nmCoachCheckedRef.current) return;
    nmCoachCheckedRef.current = true;
    try {
      const seenKey = `ludo_crown_nm_coach_v1_${myUid}`;
      if (localStorage.getItem(seenKey) !== '1') {
        setNmCoachOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [isNoMercy, gameStatus, matchSummary, myUid]);

  const handleDismissNmCoach = useCallback(
    (completed: boolean) => {
      setNmCoachOpen(false);
      try {
        localStorage.setItem(`ludo_crown_nm_coach_v1_${myUid}`, '1');
      } catch {
        // ignore storage errors
      }
      if (completed) {
        void grantWheelReward(100, 0, 0);
        showToast('Welcome to No Mercy! +100 Bonus Coins credited!', 'success');
      }
    },
    [myUid, grantWheelReward, showToast]
  );

  const activeColors = useMemo(() => seats.map((s) => s.color), [seats]);
  const isTeamMode = useMemo(
    () =>
      isEffectiveTeamMatch(
        seats,
        isOnline ? Boolean(activeRoom?.teamMode) : Boolean(offlineMatch?.teamMode)
      ),
    [seats, isOnline, activeRoom?.teamMode, offlineMatch?.teamMode]
  );
  const currentSeat = seats[turnIndex] || seats[0];
  const displayActiveColor: PlayerColor = remotePlayback.active
    ? remotePlayback.actorColor
    : currentSeat?.color || 'red';
  const mySeat = useMemo(
    () => seats.find((s) => !s.isBot && s.uid === myUid) || null,
    [seats, myUid]
  );
  const eliminatedColors = isNoMercy ? noMercyState?.eliminated : undefined;
  const effectiveMoveColor: PlayerColor = useMemo(
    () =>
      currentSeat
        ? getEffectiveControlColor(tokens, seats, currentSeat.color, isTeamMode, eliminatedColors)
        : 'red',
    [tokens, seats, currentSeat, isTeamMode, eliminatedColors]
  );
  const isPartnerAssist = Boolean(
    isTeamMode && currentSeat && effectiveMoveColor !== currentSeat.color
  );
  const boardTurnColor: PlayerColor = remotePlayback.active
    ? remotePlayback.actorColor
    : effectiveMoveColor;
  const myFinished = Boolean(
    mySeat &&
      !isPassAndPlay &&
      isSeatFinished(mySeat, tokens) &&
      !isSeatContending(mySeat, tokens, eliminatedColors, seats, isTeamMode)
  );
  const myEliminated = Boolean(
    isNoMercy && mySeat && !isPassAndPlay && noMercyState?.eliminated?.[mySeat.color]
  );
  const myFinishRank = mySeat?.finishRank;
  const remainingActiveSeatsCount = useMemo(
    () =>
      seats.filter(
        (s) =>
          !s.forfeited &&
          !isSeatFinished(s, tokens) &&
          !(isNoMercy && noMercyState?.eliminated?.[s.color])
      ).length,
    [seats, tokens, isNoMercy, noMercyState]
  );
  const matchShouldCompleteNow = useMemo(
    () =>
      gameStatus === 'playing' &&
      shouldMatchBeCompleted(seats, tokens, eliminatedColors, isTeamMode),
    [gameStatus, seats, tokens, eliminatedColors, isTeamMode]
  );
  const existingWinnerColor = isOnline ? activeRoom?.winnerColor || '' : localGame.winnerColor;
  const existingWinnerUid = isOnline ? activeRoom?.winnerUid || '' : '';
  const existingWinnerName = isOnline
    ? activeRoom?.seats.find((s) => s.color === activeRoom.winnerColor)?.name || ''
    : localGame.winnerName;

  const playerNamesMap = useMemo(() => {
    const map: Partial<Record<PlayerColor, string>> = {};
    for (const seat of seats) {
      map[seat.color] = isPassAndPlay
        ? seat.name
        : seat.uid === myUid && !seat.isBot
          ? 'YOU'
          : seat.name.replace(' (Bot)', '');
    }
    return map;
  }, [seats, myUid, isPassAndPlay]);

  const seatCosmeticsMap = useMemo(() => {
    const map: Partial<Record<PlayerColor, SeatCosmeticConfig>> = {};
    for (const seat of seats) {
      const isOwnSeat = !seat.isBot && seat.uid === myUid;
      map[seat.color] = {
        pinSkin: isOwnSeat
          ? profile.pinSkin || seat.pinSkin || 'pin_classic'
          : seat.pinSkin || 'pin_classic',
        moveFxId: isOwnSeat
          ? profile.moveFxId || seat.moveFxId || 'move_classic'
          : seat.moveFxId || 'move_classic',
        captureFxId: isOwnSeat
          ? profile.captureFxId || seat.captureFxId || 'capture_classic'
          : seat.captureFxId || 'capture_classic',
      };
    }
    return map;
  }, [seats, myUid, profile.pinSkin, profile.moveFxId, profile.captureFxId]);

  useEffect(() => {
    const ids: (string | undefined)[] = [];
    for (const cfg of Object.values(seatCosmeticsMap)) {
      if (!cfg) continue;
      ids.push(cfg.pinSkin, cfg.moveFxId, cfg.captureFxId);
    }
    void prewarmTableFxPacks(ids, 1500);
  }, [seatCosmeticsMap]);

  const isMyTurn =
    gameStatus === 'playing' &&
    !holdPause &&
    !remotePlayback.active &&
    !(isOnline && !networkOnline) &&
    Boolean(currentSeat) &&
    isSeatContending(currentSeat, tokens, eliminatedColors, seats, isTeamMode) &&
    !(isNoMercy && noMercyState?.eliminated?.[currentSeat.color]) &&
    !currentSeat.isBot &&
    !(isOnline && currentSeat.autoPlay) &&
    (isPassAndPlay || currentSeat.uid === myUid);

  const tokensSig = useMemo(() => getTokensSig(tokens), [tokens]);
  const noMercyLastFxId =
    noMercyState?.lastFx?.id != null ? String(noMercyState.lastFx.id) : '';
  const currentSeatUid = currentSeat?.uid || '';
  const currentSeatIsBot = Boolean(currentSeat?.isBot);
  const currentSeatAutoPlay = Boolean(currentSeat?.autoPlay);
  const currentSeatAway = Boolean(currentSeat?.away);
  const currentSeatTimedOutTurn = Boolean(currentSeat?.timedOutCurrentTurn);
  const currentSeatFinished = Boolean(
    currentSeat &&
      (!isSeatContending(currentSeat, tokens, eliminatedColors, seats, isTeamMode) ||
        Boolean(isNoMercy && noMercyState?.eliminated?.[currentSeat.color]))
  );
  // Include power-cast FX id and seat autoPlay/away state so casting a No Mercy power or tapping
  // "Take Control" always grants a fresh 15s turn clock, while routine lastSeenMs heartbeats do not.
  const turnIdentityKey = `${activeRoom?.id || 'offline'}|${gameStatus}|${turnCount}|${turnIndex}|${turnPhase}|${rawDiceValue}|${tokensSig}|${noMercyLastFxId}|${currentSeatAutoPlay ? '1' : '0'}|${currentSeatAway ? '1' : '0'}`;
  const isTurnAnimBusy =
    rollingAnim || boardAnimating || holdPause || remotePlayback.active;

  // Wall-clock anchor per turn state so routine seat presence heartbeats never reset the countdown or turn timeout
  const turnClockRef = useRef<{
    key: string;
    startedAtMs: number;
    pausedAtMs: number | null;
    pausedTotalMs: number;
  }>({
    key: '',
    startedAtMs: 0,
    pausedAtMs: null,
    pausedTotalMs: 0,
  });

  const syncTurnClockElapsedMs = useCallback((key: string, busy: boolean): number => {
    const now = Date.now();
    const clock = turnClockRef.current;
    if (clock.key !== key) {
      clock.key = key;
      clock.startedAtMs = now;
      clock.pausedTotalMs = 0;
      clock.pausedAtMs = busy ? now : null;
      return 0;
    }
    if (busy) {
      if (clock.pausedAtMs === null) {
        clock.pausedAtMs = now;
      }
      return Math.max(0, clock.pausedAtMs - clock.startedAtMs - clock.pausedTotalMs);
    }
    if (clock.pausedAtMs !== null) {
      clock.pausedTotalMs += now - clock.pausedAtMs;
      clock.pausedAtMs = null;
    }
    return Math.max(0, now - clock.startedAtMs - clock.pausedTotalMs);
  }, []);

  // Track online human turn inactivity seconds using wall-clock time so heartbeats never restart it
  useEffect(() => {
    if (
      !isOnline ||
      gameStatus !== 'playing' ||
      !currentSeatUid ||
      currentSeatFinished ||
      currentSeatIsBot ||
      currentSeatAutoPlay ||
      currentSeatTimedOutTurn
    ) {
      if (gameStatus !== 'playing') {
        turnClockRef.current.key = '';
      }
      setTurnIdleSeconds(0);
      return;
    }

    const initialElapsed = syncTurnClockElapsedMs(turnIdentityKey, isTurnAnimBusy);
    setTurnIdleSeconds(Math.floor(initialElapsed / 1000));

    if (isTurnAnimBusy) {
      return;
    }

    const id = setInterval(() => {
      const elapsed = syncTurnClockElapsedMs(turnIdentityKey, false);
      setTurnIdleSeconds(Math.floor(elapsed / 1000));
    }, 250);
    return () => clearInterval(id);
  }, [
    isOnline,
    gameStatus,
    turnIdentityKey,
    isTurnAnimBusy,
    currentSeatUid,
    currentSeatFinished,
    currentSeatIsBot,
    currentSeatAutoPlay,
    currentSeatTimedOutTurn,
    syncTurnClockElapsedMs,
  ]);

  // Auto-Fill Quick Match After ~30 Seconds (Public tables only; private friend rooms never auto-fill)
  const activeRoomIdForWait = activeRoom?.id || null;
  const isPublicWaitingHost =
    isOnline &&
    Boolean(activeRoom) &&
    activeRoom!.status === 'waiting' &&
    activeRoom!.visibility === 'public' &&
    activeRoom!.hostUid === myUid;

  const waitingSeatsCount = activeRoom?.seats.length ?? 0;
  const waitingMaxPlayers = activeRoom?.maxPlayers ?? 4;

  const triggerHostStart = useCallback(
    async (fillBots: boolean) => {
      const currentRoom = activeRoomLatestRef.current;
      if (!currentRoom || currentRoom.status !== 'waiting' || startInFlightRef.current) return;
      startInFlightRef.current = true;
      autoFillFiredRef.current = true;
      setStartingMatch(true);
      setStartError(null);
      let startTimeout: ReturnType<typeof setTimeout> | null = null;
      try {
        await Promise.race([
          hostStartRoom(fillBots),
          new Promise<never>((_, reject) => {
            startTimeout = setTimeout(
              () =>
                reject(
                  new Error(
                    'Starting the match took too long due to weak network. Tap Retry Start.'
                  )
                ),
              13_500
            );
          }),
        ]);
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Could not start the match on the server. Tap Retry Start or play Offline vs Bot.';
        setStartError(msg);
        setAutoFillPaused(true);
        autoFillFiredRef.current = true;
      } finally {
        if (startTimeout) clearTimeout(startTimeout);
        startInFlightRef.current = false;
        setStartingMatch(false);
      }
    },
    [hostStartRoom]
  );

  const handleToggleAutoPlay = useCallback(
    async (enabled: boolean) => {
      if (controlSyncBusy) return;
      setControlSyncBusy(true);
      try {
        await setMySeatAutoPlay(enabled);
      } finally {
        setControlSyncBusy(false);
      }
    },
    [controlSyncBusy, setMySeatAutoPlay]
  );

  useEffect(() => {
    if (!isPublicWaitingHost || !activeRoomIdForWait || startError) return;

    // If real players already filled every seat, start right away!
    if (waitingSeatsCount >= waitingMaxPlayers) {
      if (autoFillFiredRef.current || startInFlightRef.current) return;
      const startTimer = setTimeout(() => {
        if (!autoFillFiredRef.current && !startInFlightRef.current) {
          void triggerHostStart(false);
        }
      }, 900);
      return () => clearTimeout(startTimer);
    }

    if (autoFillPaused) return;

    if (autoFillSeconds <= 0) {
      if (!autoFillFiredRef.current && !startInFlightRef.current) {
        void triggerHostStart(true);
      }
      return;
    }

    const tick = setTimeout(() => {
      setAutoFillSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearTimeout(tick);
  }, [
    isPublicWaitingHost,
    activeRoomIdForWait,
    waitingSeatsCount,
    waitingMaxPlayers,
    autoFillPaused,
    autoFillSeconds,
    startError,
    triggerHostStart,
  ]);

  // Play crisp turn-ready chime & flash turn banner (waits until remote animations finish!)
  useEffect(() => {
    if (isMyTurn && turnPhase === 'roll' && !boardAnimating && !effectiveRollingAnim && !remotePlayback.active) {
      if (isPassAndPlay) {
        if (prevTurnIndexRef.current !== turnIndex && turnCount > 0 && currentSeat) {
          tabletopAudio.playTurnReady();
          flashBanner(
            `${currentSeat.name.toUpperCase()}'S TURN`,
            'turn',
            `Pass phone to ${currentSeat.name} (${PLAYER_COLOR_META[currentSeat.color].label})`,
            1250
          );
        }
        prevTurnIndexRef.current = turnIndex;
      } else if (!prevIsMyTurnRef.current && turnCount > 0) {
        tabletopAudio.playTurnReady();
        flashBanner('YOUR TURN!', 'turn', 'Tap ROLL DICE to play', 1100);
      }
      prevIsMyTurnRef.current = true;
    } else if (!isMyTurn) {
      prevIsMyTurnRef.current = false;
    }
  }, [
    isMyTurn,
    isPassAndPlay,
    turnIndex,
    currentSeat,
    turnPhase,
    boardAnimating,
    effectiveRollingAnim,
    remotePlayback.active,
    turnCount,
    flashBanner,
  ]);

  const movableTokenIndices = useMemo(() => {
    if (
      gameStatus !== 'playing' ||
      turnPhase !== 'move' ||
      rawDiceValue < 1 ||
      !currentSeat ||
      holdPause ||
      remotePlayback.active
    ) {
      return [];
    }
    if (isNoMercy && noMercyState) {
      const nitro = noMercyState.nitroBonus?.[currentSeat.color] || 0;
      return getNoMercyMovableTokenIndices(
        tokens,
        effectiveMoveColor,
        rawDiceValue + nitro,
        noMercyState.walls || [],
        rawDiceValue,
        noMercyState.trailGuards || [],
        isTeamMode
      );
    }
    return getMovableTokenIndices(tokens, effectiveMoveColor, rawDiceValue);
  }, [
    gameStatus,
    turnPhase,
    rawDiceValue,
    currentSeat,
    effectiveMoveColor,
    tokens,
    holdPause,
    remotePlayback.active,
    isNoMercy,
    noMercyState,
    isTeamMode,
  ]);

  // Auto-play when human player has only 1 legal move (still allows immediate manual tap!)
  const shouldAutoPlayOnlyMove = useMemo(() => {
    if (!isMyTurn || gameStatus !== 'playing' || turnPhase !== 'move' || rollingAnim || boardAnimating || holdPause) {
      return false;
    }
    if (movableTokenIndices.length === 1) return true;
    if (movableTokenIndices.length > 1 && currentSeat) {
      const colorTokens = tokens[effectiveMoveColor];
      const firstStep = colorTokens[movableTokenIndices[0]];
      return movableTokenIndices.every((idx) => colorTokens[idx] === firstStep);
    }
    return false;
  }, [
    isMyTurn,
    gameStatus,
    turnPhase,
    rollingAnim,
    boardAnimating,
    holdPause,
    movableTokenIndices,
    currentSeat,
    effectiveMoveColor,
    tokens,
  ]);

  const buildPlayerMatchSummary = useCallback(
    (opts: {
      seatsList: RoomSeat[];
      tokensSnapshot: TokenPositions;
      turns: number;
      isFinalResults: boolean;
      focusSeat?: RoomSeat | null;
      winnerColorOverride?: string;
    }): MatchSummary => {
      const standings = buildFinalStandings(
        opts.seatsList,
        opts.tokensSnapshot,
        eliminatedColors,
        isNoMercy ? noMercyState?.scores : undefined
      );
      const champion = standings[0];
      const focus =
        opts.focusSeat ||
        opts.seatsList.find((s) => !s.isBot && s.uid === myUid) ||
        opts.seatsList[0];
      const focusStanding =
        standings.find((st) => st.uid === focus?.uid && st.color === focus?.color) || standings[0];
      const myRank = focusStanding?.rank ?? 1;
      const winningTeam = isTeamMode
        ? getWinningTeam(opts.seatsList, opts.tokensSnapshot, eliminatedColors) ||
          (opts.winnerColorOverride
            ? getTeamForColor(opts.winnerColorOverride as PlayerColor)
            : champion
              ? getTeamForColor(champion.color)
              : null)
        : null;
      const won = isPassAndPlay
        ? Boolean(champion && !champion.isBot)
        : isTeamMode && focus && winningTeam
          ? getTeamForColor(focus.color) === winningTeam
          : myRank === 1;
      const isTournament = !isOnline && Boolean(offlineMatch?.tournamentContext);

      let coinsEarned = 60;
      let xpEarned = 55;
      let eloDelta = 0;

      if (isOnline && activeRoom) {
        if (won || myRank === 1) {
          coinsEarned = Math.max(200, activeRoom.entryStake * 2 + 120);
          xpEarned = 140;
          eloDelta = 28;
        } else if (myRank === 2) {
          coinsEarned = Math.max(120, Math.round(activeRoom.entryStake * 1.1) + 60);
          xpEarned = 95;
          eloDelta = 10;
        } else if (myRank === 3) {
          coinsEarned = 80;
          xpEarned = 70;
          eloDelta = -6;
        } else {
          coinsEarned = 55;
          xpEarned = 55;
          eloDelta = -14;
        }
      } else if (isPassAndPlay) {
        coinsEarned = 100;
        xpEarned = 75;
        eloDelta = 0;
      } else if (won || myRank === 1) {
        coinsEarned = isTournament
          ? offlineMatch!.tournamentContext!.round === 'final'
            ? offlineMatch!.tournamentContext!.prizePool
            : 300
          : 160;
        xpEarned = 110;
        eloDelta = isTournament ? 35 : 12;
      } else if (myRank === 2) {
        coinsEarned = 95;
        xpEarned = 75;
        eloDelta = isTournament ? -4 : 4;
      } else if (myRank === 3) {
        coinsEarned = 65;
        xpEarned = 55;
        eloDelta = isTournament ? -8 : -2;
      } else {
        coinsEarned = 45;
        xpEarned = 40;
        eloDelta = isTournament ? -10 : -4;
      }

      const usedAutoPlayAtFinish =
        !isPassAndPlay &&
        Boolean(focus && (focus.completedWithAutoPlay || focus.autoPlay || focus.forfeited));

      let streakBonusCoins = 0;
      let winStreakAfter: number | undefined;
      if (usedAutoPlayAtFinish) {
        coinsEarned = 0;
        xpEarned = 0;
        eloDelta = 0;
      } else if (won && !isPassAndPlay) {
        if (!streakSnapshotRef.current) {
          const nextStreak = (profileRef.current.winStreak || 0) + 1;
          streakSnapshotRef.current = {
            bonus: computeWinStreakBonusCoins(nextStreak),
            nextStreak,
          };
        }
        streakBonusCoins = streakSnapshotRef.current.bonus;
        winStreakAfter = streakSnapshotRef.current.nextStreak;
        coinsEarned += streakBonusCoins;
      }

      const winnerColor =
        ((opts.winnerColorOverride || champion?.color || 'red') as PlayerColor) || 'red';
      const winnerName =
        isTeamMode && winningTeam
          ? getTeamLabel(winningTeam)
          : (isPassAndPlay && !opts.isFinalResults && opts.focusSeat
              ? opts.focusSeat.name
              : champion?.name || opts.seatsList.find((s) => s.color === winnerColor)?.name) ||
            winnerColor.toUpperCase();

      return {
        won,
        winnerName,
        winnerColor,
        isOnline,
        isTournament,
        tournamentId: offlineMatch?.tournamentContext?.tournamentId,
        tournamentRound: offlineMatch?.tournamentContext?.round,
        capturesByPlayer: playerCapturesRef.current,
        sixesByPlayer: playerSixesRef.current,
        coinsEarned,
        xpEarned,
        eloDelta,
        turnsPlayed: opts.turns,
        doubledWithAd: doubledRewardRef.current,
        finishRank: won && isTeamMode ? 1 : myRank,
        isFinalResults: opts.isFinalResults,
        standings,
        autoPlayForfeitedRewards: usedAutoPlayAtFinish,
        ...(isTeamMode ? { teamMode: true, ...(winningTeam ? { winningTeam } : {}) } : {}),
        ...(isNoMercy && noMercyConfig ? { noMercy: noMercyConfig } : {}),
        ...(streakBonusCoins > 0 ? { streakBonusCoins } : {}),
        ...(typeof winStreakAfter === 'number' ? { winStreakAfter } : {}),
      };
    },
    [
      isOnline,
      isPassAndPlay,
      isTeamMode,
      activeRoom,
      myUid,
      offlineMatch,
      eliminatedColors,
      isNoMercy,
      noMercyConfig,
      noMercyState,
    ]
  );

  // Observe podium finishes while the match continues so winners can celebrate & choose Spectate Match!
  useEffect(() => {
    if (gameStatus !== 'playing') return;

    for (const seat of seats) {
      if (typeof seat.finishRank !== 'number') continue;
      const key = `${seat.uid}:${seat.color}`;
      if (prevSeatRanksRef.current[key] === seat.finishRank) continue;
      prevSeatRanksRef.current[key] = seat.finishRank;

      const cleanName = seat.name.replace(' (Bot)', '');
      const ordinal = formatOrdinalRank(seat.finishRank);
      if (seat.finishRank === 1) {
        tabletopAudio.playVictory();
      } else {
        tabletopAudio.playSafeStar();
      }

      if (isTeamMode) {
        triggerSeatBubble(seat.color, '4/4! Partner Assist!');
        flashBanner(
          'PARTNER ASSIST!',
          'home',
          `${cleanName} finished 4/4 & now assists their partner!`,
          2100
        );
        continue;
      }

      triggerSeatBubble(seat.color, `Finished ${ordinal}!`);
      flashBanner(
        `${ordinal.toUpperCase()} PLACE!`,
        'home',
        `${cleanName} finished ${ordinal} — match continues!`,
        1800
      );

      const isMySeatFinished = !isPassAndPlay && !seat.isBot && seat.uid === myUid;
      const isPassAndPlayHumanFinished = isPassAndPlay && !seat.isBot;

      if (isMySeatFinished || isPassAndPlayHumanFinished) {
        const earlySummary = buildPlayerMatchSummary({
          seatsList: seats,
          tokensSnapshot: tokens,
          turns: turnCount,
          isFinalResults: false,
          focusSeat: seat,
          winnerColorOverride: existingWinnerColor || seat.color,
        });
        if (isMySeatFinished && !summaryRecordedRef.current) {
          summaryRecordedRef.current = true;
          recordMatchCompletion(earlySummary);
        }
        setPersonalFinishSummary(earlySummary);
        setMatchSummary(earlySummary);
      }
    }
  }, [
    gameStatus,
    seats,
    tokens,
    turnCount,
    myUid,
    isPassAndPlay,
    isTeamMode,
    existingWinnerColor,
    buildPlayerMatchSummary,
    recordMatchCompletion,
    flashBanner,
    triggerSeatBubble,
  ]);

  // Final Match Results screen once ALL real players complete the match (or only 1 active player remains)
  useEffect(() => {
    if (gameStatus !== 'finished' || finalSummaryShownRef.current) {
      return;
    }
    finalSummaryShownRef.current = true;
    setIsSpectating(false);

    const finalSummary = buildPlayerMatchSummary({
      seatsList: seats,
      tokensSnapshot: tokens,
      turns: turnCount,
      isFinalResults: true,
      winnerColorOverride: existingWinnerColor,
    });

    setMatchSummary(finalSummary);
    if (finalSummary.won) {
      tabletopAudio.playVictory();
    } else {
      tabletopAudio.playSafeStar();
    }

    if (!summaryRecordedRef.current) {
      summaryRecordedRef.current = true;
      recordMatchCompletion(finalSummary);
    }
  }, [
    gameStatus,
    seats,
    tokens,
    turnCount,
    existingWinnerColor,
    buildPlayerMatchSummary,
    recordMatchCompletion,
  ]);

  const playNoMercySfx = useCallback((fx: NoMercyFxEvent) => {
    switch (fx.powerId) {
      case 'instant_kill':
      case 'knockback_5':
        tabletopAudio.playPowerLaser();
        break;
      case 'cluster_grenade':
        tabletopAudio.playPowerBlast();
        break;
      case 'lightning_strike':
      case 'storm_strike':
        tabletopAudio.playPowerLightning();
        break;
      case 'freeze_all':
        tabletopAudio.playPowerFreeze();
        break;
      case 'dodge_evade':
        tabletopAudio.playPowerDodge();
        break;
      case 'iron_shield':
      case 'blocker_wall':
      case 'cleanse_purge':
        tabletopAudio.playPowerShield();
        break;
      case 'reverse_turn':
      case 'pin_swap':
        tabletopAudio.playPowerReverse();
        break;
      case 'mystery_pickup':
      case 'nitro_boost':
      case 'leader_crown':
        tabletopAudio.playMysteryPickup();
        break;
      case 'lucky_six':
        tabletopAudio.playPowerLuckySix();
        break;
      case 'dont_follow':
        tabletopAudio.playPowerTrailIgnite();
        break;
      case 'landmine_trap':
        tabletopAudio.playPowerLandmineArm();
        break;
      case 'landmine_detonate':
        tabletopAudio.playPowerLandmineDetonate();
        break;
      case 'wormhole_portal':
        tabletopAudio.playPowerWormhole();
        break;
      case 'wormhole_warp':
        tabletopAudio.playPowerWormholeWarp();
        break;
      case 'pick_power':
        tabletopAudio.playPowerDeckPick();
        break;
      case 'defense_block':
        if (fx.outcomeTag === 'DODGED!') tabletopAudio.playPowerDodge();
        else tabletopAudio.playPowerShield();
        break;
      default:
        break;
    }
  }, []);

  const triggerAcquiredPowerFlourish = useCallback((powerId: NoMercyPowerId) => {
    if (acquiredPowerTimerRef.current) {
      clearTimeout(acquiredPowerTimerRef.current);
      acquiredPowerTimerRef.current = null;
    }
    const key = Date.now() + Math.floor(Math.random() * 1000);
    setAcquiredPowerFx({ powerId, key });
    acquiredPowerTimerRef.current = setTimeout(() => {
      setAcquiredPowerFx((prev) => (prev && prev.key === key ? null : prev));
      acquiredPowerTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (acquiredPowerTimerRef.current) {
        clearTimeout(acquiredPowerTimerRef.current);
        acquiredPowerTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const fx = noMercyState?.lastFx;
    if (!fx || fx.id == null) return;
    const fxKey = String(fx.id);
    if (observedNmFxIdsRef.current.has(fxKey)) return;
    observedNmFxIdsRef.current.add(fxKey);
    if (observedNmFxIdsRef.current.size > 60) {
      const recent = Array.from(observedNmFxIdsRef.current).slice(-30);
      observedNmFxIdsRef.current = new Set(recent);
    }
    playNoMercySfx(fx);

    if (fx.powerId === 'mystery_pickup' || fx.powerId === 'pick_power') {
      const actorSeat = seats.find((s) => s.color === fx.actorColor);
      const isLocalHumanCollector = isPassAndPlay
        ? Boolean(actorSeat && !actorSeat.isBot)
        : Boolean(mySeat && fx.actorColor === mySeat.color && !mySeat.autoPlay);
      if (isLocalHumanCollector) {
        const held = noMercyState?.heldPowers?.[fx.actorColor] || [];
        const gainedPowerId =
          fx.powerId === 'pick_power'
            ? held.length > 0
              ? held[held.length - 1]
              : null
            : pendingCrateRevealPowerIdRef.current ||
              (held.length > 0 ? held[held.length - 1] : null);
        pendingCrateRevealPowerIdRef.current = null;
        if (gainedPowerId) {
          // Sync the dock equip flourish with the Canvas medallion arriving at the player's house
          const triggerDelay =
            fx.powerId === 'pick_power' ? 360 : boardAnimatingRef.current ? 700 : 480;
          setTimeout(() => {
            if (isMountedRef.current) {
              triggerAcquiredPowerFlourish(gainedPowerId);
            }
          }, triggerDelay);
        }
      } else {
        pendingCrateRevealPowerIdRef.current = null;
      }
    }
  }, [
    noMercyState?.lastFx,
    noMercyState?.heldPowers,
    seats,
    mySeat,
    isPassAndPlay,
    playNoMercySfx,
    triggerAcquiredPowerFlourish,
  ]);

  const executeNoMercyPower = useCallback(
    async (params: {
      actorSeat: RoomSeat;
      powerId: NoMercyPowerId;
      source?: 'human' | 'bot';
      targetColor?: PlayerColor;
      targetTokenIdx?: number;
      ownTokenIdx?: number;
      targetTrackIdx?: number;
      secondaryTrackIdx?: number;
      chosenPowerId?: NoMercyPowerId;
    }): Promise<boolean> => {
      const {
        actorSeat,
        powerId,
        source = 'human',
        targetColor,
        targetTokenIdx,
        ownTokenIdx,
        targetTrackIdx,
        secondaryTrackIdx,
        chosenPowerId,
      } = params;
      if (
        !isNoMercy ||
        !noMercyConfig ||
        !noMercyState ||
        gameStatus !== 'playing' ||
        turnPhase !== 'roll' ||
        turnActionLockRef.current ||
        rollingAnim ||
        boardAnimating ||
        holdPause ||
        remotePlayback.active ||
        noMercyState.eliminated?.[actorSeat.color]
      ) {
        return false;
      }

      if (source === 'human') {
        if (actorSeat.isBot) return false;
        if (!isPassAndPlay && actorSeat.uid !== myUid) return false;
      } else if (!actorSeat.isBot) {
        return false;
      }

      if ((noMercyState.frozenTurns?.[actorSeat.color] || 0) > 0 && powerId !== 'cleanse_purge') {
        if (source === 'human') {
          showToast('Frozen! Use Cryo Cleanse or tap Roll to thaw out.', 'info');
        }
        return false;
      }

      setActiveTargeting(null);
      turnActionLockRef.current = true;
      try {
        const powerOwnColor = getEffectiveControlColor(
          tokens,
          seats,
          actorSeat.color,
          isTeamMode,
          noMercyState.eliminated
        );
        const res = activateNoMercyPower({
          tokens,
          seats,
          config: noMercyConfig,
          noMercyState,
          actorColor: actorSeat.color,
          ownColor: powerOwnColor,
          actorName: actorSeat.name.replace(' (Bot)', ''),
          powerId,
          targetColor,
          targetTokenIdx,
          ownTokenIdx,
          targetTrackIdx,
          secondaryTrackIdx,
          chosenPowerId,
          teamMode: isTeamMode,
        });

        if (!res.applied) {
          if (source === 'human') showToast(res.message, 'info');
          return false;
        }

        if (source === 'human') {
          recordNoMercyPowerCast();
        }

        const nextNm = res.nextNoMercy;
        maybeTriggerChaseLeaderPhase(seats, res.nextTokens, nextNm);

        let nextSeats = seats;
        if (
          isOnline &&
          source === 'human' &&
          !actorSeat.isBot &&
          isSeatContending(actorSeat, tokens, noMercyState.eliminated, seats, isTeamMode)
        ) {
          const nowMs = Date.now();
          nextSeats = seats.map((s) =>
            !s.isBot && s.uid === actorSeat.uid
              ? {
                  ...s,
                  autoPlay: false,
                  away: false,
                  missedTurns: 0,
                  timedOutCurrentTurn: false,
                  lastSeenMs: nowMs,
                }
              : s
          );
        }
        let nextStatus: 'playing' | 'finished' = 'playing';
        let nextWinnerColor = existingWinnerColor;
        let nextWinnerUid = existingWinnerUid;
        let nextWinnerName = existingWinnerName;
        let finalMessage = res.message;

        const powerCompletedMatch =
          Boolean(res.survivorWinner) ||
          shouldMatchBeCompleted(nextSeats, res.nextTokens, nextNm.eliminated, isTeamMode);

        if (powerCompletedMatch) {
          const finalized = finalizeMatchStandings({
            seats: nextSeats,
            tokens: res.nextTokens,
            eliminatedColors: nextNm.eliminated,
            scores: nextNm.scores,
            existingWinnerColor,
            existingWinnerUid,
            existingWinnerName,
            preferredChampion: res.survivorWinner,
            teamMode: isTeamMode,
          });
          nextSeats = finalized.finalSeats;
          nextStatus = 'finished';
          nextWinnerColor = finalized.winnerColor;
          nextWinnerUid = finalized.winnerUid;
          nextWinnerName = finalized.winnerName;
          if (res.survivorWinner) {
            finalMessage = `${res.message} ${res.survivorWinner.name} is the LAST SURVIVOR!`;
            flashBanner('LAST SURVIVOR!', 'home', `${res.survivorWinner.name} wins Battle Royale!`, 2200);
          } else {
            finalMessage = `${res.message} Match complete!`;
            flashBanner('MATCH COMPLETE!', 'home', `${nextWinnerName || 'Champion'} claims victory!`, 2000);
          }
        } else if (res.fxEvent?.outcomeTag) {
          triggerSeatBubble(actorSeat.color, res.fxEvent.outcomeTag);
          if (res.fxEvent.powerId === 'defense_block') {
            flashBanner(
              res.fxEvent.outcomeTag,
              'start',
              res.message,
              1500
            );
          } else if (res.fxEvent.powerId === 'pin_swap') {
            flashBanner('QUANTUM SWAP!', 'capture', res.message, 1300);
          }
        }

        const safeFinalMessage = finalMessage.slice(0, 118);

        if (isOnline) {
          const payload = {
            ...(nextSeats !== seats ? { seats: nextSeats } : {}),
            tokens: res.nextTokens,
            turnIndex,
            diceValue: 0,
            turnPhase: 'roll' as const,
            consecutiveSixes,
            status: nextStatus,
            winnerColor: nextWinnerColor,
            winnerUid: nextWinnerUid,
            lastActionText: safeFinalMessage,
            turnCount: nextStatus === 'finished' ? turnCount + 1 : turnCount,
            noMercyState: nextNm,
            expectedState: {
              turnCount,
              turnIndex,
              turnPhase: 'roll' as const,
              diceValue: 0,
            },
          };
          localSubmittedSigsRef.current.add(buildTurnSig(payload));
          setOnlineDisplayTokens(cloneTokenPositions(res.nextTokens));
          const committed = await withWriteTimeout(submitMultiplayerTurn(payload));
          if (!committed && activeRoomLatestRef.current?.tokens) {
            setOnlineDisplayTokens(cloneTokenPositions(activeRoomLatestRef.current.tokens));
          }
          return committed;
        } else {
          setLocalGame((prev) => ({
            ...prev,
            seats: nextSeats,
            tokens: res.nextTokens,
            status: nextStatus,
            winnerColor: (nextWinnerColor as PlayerColor | '') || prev.winnerColor,
            winnerName: nextWinnerName || prev.winnerName,
            lastActionText: finalMessage,
            noMercyState: nextNm,
          }));
        }
        return true;
      } catch {
        // Revert optimistic board state and nudge Firestore reconnect cleanly
        if (isOnline && activeRoom?.tokens) {
          setOnlineDisplayTokens(cloneTokenPositions(activeRoom.tokens));
          reconnectFirestore().catch(() => {});
        }
        if (source === 'human') {
          showToast('Connection hiccup — syncing live board…', 'info');
        }
        return false;
      } finally {
        turnActionLockRef.current = false;
      }
    },
    [
      isNoMercy,
      isTeamMode,
      noMercyConfig,
      noMercyState,
      gameStatus,
      turnPhase,
      rollingAnim,
      boardAnimating,
      holdPause,
      remotePlayback.active,
      isPassAndPlay,
      myUid,
      tokens,
      seats,
      existingWinnerColor,
      existingWinnerUid,
      existingWinnerName,
      flashBanner,
      triggerSeatBubble,
      isOnline,
      turnIndex,
      consecutiveSixes,
      turnCount,
      submitMultiplayerTurn,
      recordNoMercyPowerCast,
      showToast,
    ]
  );

  const handleSelectPower = useCallback(
    (powerId: NoMercyPowerId) => {
      if (!isNoMercy || !noMercyState || !currentSeat || !isMyTurn || turnPhase !== 'roll') return;
      if (effectiveRollingAnim || boardAnimating || holdPause || remotePlayback.active) return;

      if ((noMercyState.frozenTurns?.[currentSeat.color] || 0) > 0 && powerId !== 'cleanse_purge') {
        showToast('You are frozen! Use Cryo Cleanse or tap Roll to thaw.', 'info');
        return;
      }

      if (activeTargeting?.powerId === powerId) {
        setActiveTargeting(null);
        return;
      }

      const def = getNoMercyPowerDef(powerId);
      const hasEnemyOuter = seats.some(
        (s) =>
          !areTeammates(currentSeat.color, s.color, isTeamMode) &&
          !noMercyState.eliminated?.[s.color] &&
          (tokens[s.color] || []).some((step) => step >= 0 && step <= 50)
      );
      const hasExposedEnemyOuter = seats.some(
        (s) =>
          !areTeammates(currentSeat.color, s.color, isTeamMode) &&
          !noMercyState.eliminated?.[s.color] &&
          (tokens[s.color] || []).some((step) => isPinExposedOnOuterTrack(s.color, step))
      );
      const hasOwnOuter = (tokens[effectiveMoveColor] || []).some((step) => step >= 0 && step <= 50);
      const hasOwnAnyTrack = (tokens[effectiveMoveColor] || []).some((step) => step >= 0 && step < 56);

      if (powerId === 'lucky_six' && noMercyState.luckySix?.[currentSeat.color]) {
        showToast('Lucky 6 is already charged — tap Roll Dice!', 'info');
        return;
      }

      if (powerId === 'nitro_boost') {
        if ((noMercyState.nitroBonus?.[currentSeat.color] || 0) > 0) {
          showToast('Nitro +4 is already primed for your next roll!', 'info');
          return;
        }
        if (!hasOwnAnyTrack && !noMercyState.luckySix?.[currentSeat.color]) {
          showToast('Deploy a pin onto the track first so Nitro +4 is not wasted!', 'info');
          return;
        }
      }

      if (powerId === 'lightning_strike' || powerId === 'cluster_grenade') {
        if (!hasExposedEnemyOuter) {
          showToast(
            hasEnemyOuter
              ? 'All opponent pins are protected on Safe Zones!'
              : 'No exposed opponent pins on the outer track yet!',
            'info'
          );
          return;
        }
      }

      if (def.targetType === 'instant') {
        executeNoMercyPower({ actorSeat: currentSeat, powerId, source: 'human' });
        return;
      }

      if (def.targetType === 'enemy_pin') {
        if (!hasExposedEnemyOuter) {
          showToast(
            hasEnemyOuter
              ? 'All opponent pins are protected on Safe Zones!'
              : 'No exposed opponent pins on the outer track yet!',
            'info'
          );
          return;
        }
        setActiveTargeting({ powerId, stage: 'pick_enemy_pin' });
        return;
      }

      if (def.targetType === 'swap_pair') {
        if (!hasOwnOuter) {
          showToast('Deploy at least one pin onto the outer track first!', 'info');
          return;
        }
        if (!hasExposedEnemyOuter) {
          showToast(
            hasEnemyOuter
              ? 'Opponent pins on Safe Zones cannot be swapped!'
              : 'No exposed opponent pins on the outer track to swap with!',
            'info'
          );
          return;
        }
        const ownGlobals = (tokens[effectiveMoveColor] || [])
          .map((s) => getGlobalTrackIndex(effectiveMoveColor, s))
          .filter((g): g is number => g !== null);
        const hasDistinctSwapPair = seats.some(
          (s) =>
            !areTeammates(currentSeat.color, s.color, isTeamMode) &&
            !noMercyState.eliminated?.[s.color] &&
            (tokens[s.color] || []).some((step) => {
              if (!isPinExposedOnOuterTrack(s.color, step)) return false;
              const eg = getGlobalTrackIndex(s.color, step);
              return eg !== null && ownGlobals.some((og) => og !== eg);
            })
        );
        if (!hasDistinctSwapPair) {
          showToast('Move onto a different square — your pin is already on the same square!', 'info');
          return;
        }
        setActiveTargeting({ powerId, stage: 'pick_own_pin' });
        return;
      }

      if (def.targetType === 'own_pin') {
        if (!hasOwnOuter) {
          showToast('Deploy at least one pin onto the outer track first!', 'info');
          return;
        }
        setActiveTargeting({ powerId, stage: 'pick_own_pin' });
        return;
      }

      if (def.targetType === 'wormhole_pair') {
        setActiveTargeting({ powerId, stage: 'pick_wormhole_start' });
        return;
      }

      if (def.targetType === 'deck_pick') {
        setActiveTargeting({ powerId, stage: 'pick_deck_power' });
        return;
      }

      if (def.targetType === 'track_tile') {
        setActiveTargeting({ powerId, stage: 'pick_track_tile' });
      }
    },
    [
      isNoMercy,
      noMercyState,
      currentSeat,
      effectiveMoveColor,
      isTeamMode,
      isMyTurn,
      turnPhase,
      effectiveRollingAnim,
      boardAnimating,
      holdPause,
      remotePlayback.active,
      activeTargeting,
      seats,
      tokens,
      executeNoMercyPower,
      showToast,
    ]
  );

  const handleNoMercyPinSelect = useCallback(
    (color: PlayerColor, tokenIdx: number) => {
      if (!activeTargeting || !currentSeat) return;
      if (activeTargeting.stage === 'pick_own_pin') {
        if (color !== effectiveMoveColor) return;
        if (activeTargeting.powerId === 'dont_follow') {
          executeNoMercyPower({
            actorSeat: currentSeat,
            powerId: activeTargeting.powerId,
            source: 'human',
            ownTokenIdx: tokenIdx,
          });
          return;
        }
        if (activeTargeting.powerId === 'pin_swap') {
          const ownG = getGlobalTrackIndex(
            effectiveMoveColor,
            tokens[effectiveMoveColor]?.[tokenIdx] ?? -1
          );
          const hasEnemyOnOtherTile = seats.some(
            (s) =>
              !areTeammates(currentSeat.color, s.color, isTeamMode) &&
              !noMercyState?.eliminated?.[s.color] &&
              (tokens[s.color] || []).some((step) => {
                if (!isPinExposedOnOuterTrack(s.color, step)) return false;
                const eg = getGlobalTrackIndex(s.color, step);
                return eg !== null && eg !== ownG;
              })
          );
          if (!hasEnemyOnOtherTile) {
            showToast('Pick a pin on a different square from the target rival!', 'info');
            return;
          }
        }
        setActiveTargeting({
          powerId: activeTargeting.powerId,
          stage: 'pick_enemy_pin',
          ownTokenIdx: tokenIdx,
        });
        return;
      }
      if (activeTargeting.stage === 'pick_enemy_pin') {
        if (areTeammates(currentSeat.color, color, isTeamMode)) return;
        executeNoMercyPower({
          actorSeat: currentSeat,
          powerId: activeTargeting.powerId,
          source: 'human',
          targetColor: color,
          targetTokenIdx: tokenIdx,
          ownTokenIdx: activeTargeting.ownTokenIdx,
        });
      }
    },
    [
      activeTargeting,
      currentSeat,
      effectiveMoveColor,
      isTeamMode,
      executeNoMercyPower,
      tokens,
      seats,
      noMercyState?.eliminated,
      showToast,
    ]
  );

  const handleNoMercyTrackSelect = useCallback(
    (trackIdx: number) => {
      if (!activeTargeting || !currentSeat) return;
      if (activeTargeting.stage === 'pick_wormhole_start') {
        tabletopAudio.playSafeStar();
        setActiveTargeting({
          powerId: activeTargeting.powerId,
          stage: 'pick_wormhole_end',
          wormholeStartIdx: trackIdx,
        });
        return;
      }
      if (activeTargeting.stage === 'pick_wormhole_end') {
        if (activeTargeting.wormholeStartIdx === trackIdx) {
          showToast('Pick a different track square for Portal B!', 'info');
          return;
        }
        executeNoMercyPower({
          actorSeat: currentSeat,
          powerId: activeTargeting.powerId,
          source: 'human',
          targetTrackIdx: activeTargeting.wormholeStartIdx,
          secondaryTrackIdx: trackIdx,
        });
        return;
      }
      if (activeTargeting.stage !== 'pick_track_tile') return;
      executeNoMercyPower({
        actorSeat: currentSeat,
        powerId: activeTargeting.powerId,
        source: 'human',
        targetTrackIdx: trackIdx,
      });
    },
    [activeTargeting, currentSeat, executeNoMercyPower, showToast]
  );

  const handlePickDeckPower = useCallback(
    (chosenPowerId: NoMercyPowerId) => {
      if (!activeTargeting || activeTargeting.stage !== 'pick_deck_power' || !currentSeat) return;
      executeNoMercyPower({
        actorSeat: currentSeat,
        powerId: activeTargeting.powerId,
        source: 'human',
        chosenPowerId,
      });
    },
    [activeTargeting, currentSeat, executeNoMercyPower]
  );

  const executeDiceRoll = useCallback(
    async (
      actorSeat: RoomSeat | undefined,
      source: 'human' | 'bot' | 'autoplay' = 'human',
      overrideRoll?: number
    ) => {
      if (
        !actorSeat ||
        !isSeatContending(actorSeat, tokens, eliminatedColors, seats, isTeamMode) ||
        turnActionLockRef.current ||
        rollingAnim ||
        boardAnimating ||
        holdPause ||
        remotePlayback.active ||
        gameStatus !== 'playing' ||
        turnPhase !== 'roll'
      ) {
        return;
      }

      if (isOnline && !networkOnline) {
        if (source === 'human') {
          showToast('Network disconnected — waiting to reconnect...', 'error');
        }
        return;
      }

      // Strict human vs bot vs auto-play ownership guard
      if (source === 'human') {
        if (actorSeat.isBot) return;
        if (!isPassAndPlay && actorSeat.uid !== myUid) return;
      } else if (source === 'bot') {
        if (!actorSeat.isBot) return;
      } else {
        if (!isOnline || actorSeat.isBot) return;
      }

      setActiveTargeting(null);
      const sessionId = matchSessionRef.current;

      // Frozen turn check in No Mercy — consume 1 freeze turn and thaw cleanly without rolling
      if (isNoMercy && noMercyState && (noMercyState.frozenTurns?.[actorSeat.color] || 0) > 0) {
        turnActionLockRef.current = true;
        tabletopAudio.playPowerFreeze();
        triggerSeatBubble(actorSeat.color, 'FROZEN! Skipped');
        flashBanner('FROZEN!', 'turn', `${actorSeat.name.replace(' (Bot)', '')} thawed out — turn skipped!`, 1250);
        const holdMsg = `${actorSeat.name.replace(' (Bot)', '')} is FROZEN — thawing out...`;
        setHoldPause(true);
        setHoldStatusOverride(holdMsg);

        scheduleTimer(async () => {
          if (sessionId !== matchSessionRef.current) {
            turnActionLockRef.current = false;
            return;
          }
          const nextNm = cloneNoMercyState(noMercyState);
          nextNm.frozenTurns[actorSeat.color] = Math.max(0, (nextNm.frozenTurns[actorSeat.color] || 1) - 1);
          expireStaleTrailGuardsForColor(nextNm, actorSeat.color);
          decrementWallsOnTurnEnd(nextNm);
          maybeTriggerChaseLeaderPhase(seats, tokens, nextNm);
          const nextIdx = findNextNoMercyTurnIndex(seats, tokens, nextNm, turnIndex, isTeamMode);
          const nextName =
            !isPassAndPlay && seats[nextIdx]?.uid === myUid && !seats[nextIdx]?.isBot
              ? 'Your turn'
              : `${seats[nextIdx]?.name || 'Next player'}'s turn`;
          const text = `${actorSeat.name.replace(' (Bot)', '')} thawed out — ${nextName}!`;

          try {
            if (isOnline) {
              const payload = {
                tokens,
                turnIndex: nextIdx,
                diceValue: 0,
                turnPhase: 'roll' as const,
                consecutiveSixes: 0,
                status: 'playing' as const,
                winnerColor: existingWinnerColor,
                winnerUid: existingWinnerUid,
                lastActionText: text,
                turnCount: turnCount + 1,
                noMercyState: nextNm,
                expectedState: {
                  turnCount,
                  turnIndex,
                  turnPhase: 'roll' as const,
                  diceValue: 0,
                },
              };
              localSubmittedSigsRef.current.add(buildTurnSig(payload));
              await withWriteTimeout(submitMultiplayerTurn(payload));
            } else {
              setLocalGame((prev) => ({
                ...prev,
                turnIndex: nextIdx,
                diceValue: 0,
                turnPhase: 'roll',
                consecutiveSixes: 0,
                lastActionText: text,
                turnCount: prev.turnCount + 1,
                noMercyState: nextNm,
              }));
            }
          } catch {
            // Snapshot listener reconciles cleanly
          } finally {
            if (sessionId === matchSessionRef.current) {
              setHoldPause(false);
              setHoldStatusOverride(null);
            }
            turnActionLockRef.current = false;
          }
        }, 720);
        return;
      }

      turnActionLockRef.current = true;
      setRollingAnim(true);
      tabletopAudio.playDiceRoll();

      const rollControlColor = getEffectiveControlColor(
        tokens,
        seats,
        actorSeat.color,
        isTeamMode,
        eliminatedColors
      );
      const hasLuckySix = Boolean(isNoMercy && noMercyState?.luckySix?.[actorSeat.color]);
      const rolled =
        overrideRoll ??
        (hasLuckySix ? 6 : rollDiceWithPity(tokens, rollControlColor, actorSeat.dryRolls || 0));
      let rollNmForMove: NoMercyRoomState | undefined;
      if (isNoMercy && noMercyState) {
        const hasStaleOwnTrail = (noMercyState.trailGuards || []).some(
          (t) => t.ownerColor === actorSeat.color && t.rollsRemaining <= 0
        );
        if (hasLuckySix || hasStaleOwnTrail) {
          rollNmForMove = cloneNoMercyState(noMercyState);
          if (hasLuckySix && rollNmForMove.luckySix) {
            rollNmForMove.luckySix[actorSeat.color] = false;
          }
          if (hasStaleOwnTrail) {
            expireStaleTrailGuardsForColor(rollNmForMove, actorSeat.color);
          }
        }
      }
      const isHumanAction =
        source === 'human' && !actorSeat.isBot && (isPassAndPlay || actorSeat.uid === myUid);

      const prevMissedTurns = actorSeat.missedTurns || 0;
      // Always honor 1-turn grace for active seats (never skip grace solely due to cross-device clock skew!)
      const isFirstMissGrace =
        isOnline &&
        source === 'autoplay' &&
        !actorSeat.autoPlay &&
        !actorSeat.away &&
        isSeatContending(actorSeat, tokens, eliminatedColors, seats, isTeamMode) &&
        prevMissedTurns < 1;

      const actorDisplayName =
        source === 'autoplay'
          ? isFirstMissGrace
            ? `${actorSeat.name} (Grace)`
            : `${actorSeat.name} (Auto)`
          : actorSeat.name;

      // Defer missedTurns / timedOutCurrentTurn until we know if legal.length > 0!
      // IMPORTANT: Always refresh lastSeenMs & clear autoPlay/away/missedTurns on active human rolls!
      const rollingSeatPatch = (enteringMovePhase: boolean): { seats: RoomSeat[]; changed: boolean } => {
        if (!isOnline || actorSeat.isBot || !isSeatContending(actorSeat, tokens, eliminatedColors, seats, isTeamMode)) {
          return { seats, changed: false };
        }
        let changed = false;
        const nowMs = Date.now();
        const mapped = seats.map((s) => {
          if (s.isBot || s.uid !== actorSeat.uid) return s;
          if (source === 'human') {
            changed = true;
            return {
              ...s,
              autoPlay: false,
              away: false,
              missedTurns: 0,
              timedOutCurrentTurn: false,
              lastSeenMs: nowMs,
            };
          }
          // source === 'autoplay'
          // If this auto-play roll started while Auto-Play/Away was ON, and the human tapped
          // "Take Control" mid-tumble (during the 460ms roll animation), honor their manual reclaim
          // instead of flipping autoPlay back to true!
          const latestSeatSnap = activeRoomLatestRef.current?.seats.find(
            (ls) => !ls.isBot && ls.uid === actorSeat.uid
          );
          const reclaimedMidRoll = Boolean(
            (actorSeat.autoPlay || actorSeat.away) &&
              latestSeatSnap &&
              !latestSeatSnap.autoPlay &&
              !latestSeatSnap.away
          );
          if (reclaimedMidRoll && latestSeatSnap) {
            changed = true;
            return {
              ...s,
              autoPlay: false,
              away: false,
              missedTurns: 0,
              timedOutCurrentTurn: false,
              lastSeenMs: Math.max(s.lastSeenMs || 0, latestSeatSnap.lastSeenMs || nowMs),
            };
          }
          if (isFirstMissGrace) {
            changed = true;
            return {
              ...s,
              autoPlay: false,
              away: false,
              missedTurns: 1,
              timedOutCurrentTurn: enteringMovePhase,
            };
          }
          const nextMissed = Math.max(2, (s.missedTurns || 0) + (s.autoPlay ? 0 : 1));
          if (!s.autoPlay || !s.away || s.timedOutCurrentTurn || (s.missedTurns || 0) !== nextMissed) {
            changed = true;
            return {
              ...s,
              autoPlay: true,
              away: true,
              missedTurns: nextMissed,
              timedOutCurrentTurn: false,
            };
          }
          return s;
        });
        return { seats: changed ? mapped : seats, changed };
      };

      // Comfortable 620ms dice tumble so players clearly feel and watch every roll
      scheduleTimer(async () => {
        if (sessionId !== matchSessionRef.current) {
          turnActionLockRef.current = false;
          return;
        }
        setRollingAnim(false);
        const isHumanMe = isHumanAction;
        if (rolled === 6 && source === 'human' && !actorSeat.isBot && actorSeat.uid === myUid) {
          playerSixesRef.current += 1;
          recordGameplayEvent({ rollSixes: 1 });
        }

        if (isOnline && source === 'autoplay' && actorSeat.uid === myUid) {
          if (isFirstMissGrace) {
            showToast('Time expired — turn auto-played (1/2 grace before Auto-Play).', 'info');
          } else if (!actorSeat.autoPlay && !actorSeat.away) {
            showToast('2 missed turns — Auto-Play enabled. Tap Auto beside your name to resume.', 'info');
          }
        }

        // Lucky 6 power is exempt from the Triple-6 forfeit penalty so using it after two 6s feels rewarding!
        const nextSixes =
          rolled === 6
            ? hasLuckySix
              ? Math.min(2, consecutiveSixes + 1)
              : consecutiveSixes + 1
            : 0;

        // Triple 6 rule — pause 980ms so the player sees the 6 before turn passes!
        if (nextSixes >= 3 && !hasLuckySix) {
          const seatPresenceRes = rollingSeatPatch(false);
          const dryReset = updateSeatDryRolls(seatPresenceRes.seats, actorSeat, 0);
          let nextNmTriple: NoMercyRoomState | undefined;
          if (isNoMercy && noMercyState) {
            nextNmTriple = cloneNoMercyState(rollNmForMove ?? noMercyState);
            nextNmTriple.nitroBonus[actorSeat.color] = 0;
            decrementTrailGuardsOnDryRoll(nextNmTriple, actorSeat.color);
            decrementWallsOnTurnEnd(nextNmTriple);
            maybeTriggerChaseLeaderPhase(dryReset.seats, tokens, nextNmTriple);
          }
          const nextIdx =
            isNoMercy && nextNmTriple
              ? findNextNoMercyTurnIndex(dryReset.seats, tokens, nextNmTriple, turnIndex, isTeamMode)
              : findNextActiveTurnIndex(dryReset.seats, tokens, turnIndex, eliminatedColors, isTeamMode);
          const holdMsg = `${actorDisplayName} rolled three 6s — turn passes!`;
          setHoldPause(true);
          setHoldDiceOverride(6);
          setHoldStatusOverride(holdMsg);

          scheduleTimer(async () => {
            if (sessionId !== matchSessionRef.current) {
              turnActionLockRef.current = false;
              return;
            }
            const text = `${actorDisplayName} rolled three 6s — ${seats[nextIdx]?.name || 'Next player'}'s turn.`;
            try {
              if (isOnline) {
                const payload = {
                  ...(seatPresenceRes.changed || dryReset.changed ? { seats: dryReset.seats } : {}),
                  tokens,
                  turnIndex: nextIdx,
                  diceValue: 0,
                  turnPhase: 'roll' as const,
                  consecutiveSixes: 0,
                  status: 'playing' as const,
                  winnerColor: existingWinnerColor,
                  winnerUid: existingWinnerUid,
                  lastActionText: text,
                  turnCount: turnCount + 1,
                  ...(nextNmTriple ? { noMercyState: nextNmTriple } : {}),
                  expectedState: {
                    turnCount,
                    turnIndex,
                    turnPhase: 'roll' as const,
                    diceValue: 0,
                  },
                };
                localSubmittedSigsRef.current.add(
                  buildTurnSig({ ...payload, noMercyState: payload.noMercyState ?? noMercyState })
                );
                await withWriteTimeout(submitMultiplayerTurn(payload));
              } else {
                setLocalGame((prev) => ({
                  ...prev,
                  seats: dryReset.seats,
                  turnIndex: nextIdx,
                  diceValue: 0,
                  turnPhase: 'roll',
                  consecutiveSixes: 0,
                  lastActionText: text,
                  turnCount: prev.turnCount + 1,
                  ...(nextNmTriple ? { noMercyState: nextNmTriple } : {}),
                }));
              }
            } catch {
              // Network hiccup — snapshot listener will reconcile state cleanly
            } finally {
              if (sessionId === matchSessionRef.current) {
                setHoldPause(false);
                setHoldDiceOverride(null);
                setHoldStatusOverride(null);
              }
              turnActionLockRef.current = false;
            }
          }, 980);
          return;
        }

        const activeNmForRoll = rollNmForMove ?? noMercyState;
        const nitroSteps = isNoMercy && activeNmForRoll ? activeNmForRoll.nitroBonus?.[actorSeat.color] || 0 : 0;
        const effectiveSteps = rolled + nitroSteps;
        const legal =
          isNoMercy && activeNmForRoll
            ? getNoMercyMovableTokenIndices(
                tokens,
                rollControlColor,
                effectiveSteps,
                activeNmForRoll.walls || [],
                rolled,
                activeNmForRoll.trailGuards || [],
                isTeamMode
              )
            : getMovableTokenIndices(tokens, rollControlColor, rolled);

        // No legal move (including rolling a 6 when last pin needs < 6) — turn MUST pass with consecutiveSixes = 0.
        // If human has an eligible Re-Roll (rolled < 6 only), hold 3.5s so they can tap Re-Roll;
        // for Auto-Play / Bot / rolled-6 dry passes online, commit immediately in parallel with the brief visual hold
        // so no other client or retry can ever re-roll for the same seat!
        if (legal.length === 0) {
          const seatPresenceRes = rollingSeatPatch(false);
          const dryInc = updateSeatDryRolls(
            seatPresenceRes.seats,
            actorSeat,
            (actorSeat.dryRolls || 0) + 1
          );
          let nextNmDry: NoMercyRoomState | undefined;
          if (isNoMercy && activeNmForRoll) {
            nextNmDry = cloneNoMercyState(activeNmForRoll);
            nextNmDry.nitroBonus[actorSeat.color] = 0;
            decrementTrailGuardsOnDryRoll(nextNmDry, actorSeat.color);
            decrementWallsOnTurnEnd(nextNmDry);
            maybeTriggerChaseLeaderPhase(dryInc.seats, tokens, nextNmDry);
          }
          const dryElim = isNoMercy ? nextNmDry?.eliminated : undefined;
          const nextIdx =
            isNoMercy && nextNmDry
              ? findNextNoMercyTurnIndex(dryInc.seats, tokens, nextNmDry, turnIndex, isTeamMode)
              : findNextActiveTurnIndex(dryInc.seats, tokens, turnIndex, dryElim, isTeamMode);

          // Safety guard: never pass a dry roll back to the same seat (finalize if no other contenders exist)
          const dryShouldEndMatch =
            nextIdx === turnIndex || shouldMatchBeCompleted(dryInc.seats, tokens, dryElim, isTeamMode);
          const dryFinalized = dryShouldEndMatch
            ? finalizeMatchStandings({
                seats: dryInc.seats,
                tokens,
                eliminatedColors: dryElim,
                scores: isNoMercy ? nextNmDry?.scores : undefined,
                existingWinnerColor,
                existingWinnerUid,
                existingWinnerName,
                teamMode: isTeamMode,
              })
            : null;

          const canDryRerollHere =
            !dryShouldEndMatch &&
            isHumanMe &&
            !(isOnline && actorSeat.autoPlay) &&
            !rerollUsedThisMatch &&
            rolled < 6 &&
            (isOnline ? rerollTokensHeld > 0 : !isPassAndPlay && !offlineMatch?.tournamentContext);

          if (rolled === 6) {
            triggerSeatBubble(actorSeat.color, 'Rolled 6 · No move');
          }

          const holdMsg = canDryRerollHere
            ? `Rolled ${rolled} (no move) — Tap Re-Roll or pass!`
            : nitroSteps > 0
              ? `${actorDisplayName} rolled ${rolled} (+${nitroSteps} Nitro) — blocked/no move.`
              : `${actorDisplayName} rolled ${rolled} — no legal moves.`;
          setHoldPause(true);
          setHoldDiceOverride(rolled);
          setHoldStatusOverride(holdMsg);
          if (canDryRerollHere) {
            setDryRollRerollCtx({ rolled });
          }

          const commitDryRollPass = async (minHoldMs = 0) => {
            if (sessionId !== matchSessionRef.current) {
              turnActionLockRef.current = false;
              return;
            }
            const startedAt = Date.now();
            dryRollPassTimerRef.current = null;
            pendingDryRollCommitRef.current = null;
            setDryRollRerollCtx(null);
            const nextName =
              !isPassAndPlay && seats[nextIdx]?.uid === myUid && !seats[nextIdx]?.isBot
                ? 'Your turn'
                : `${seats[nextIdx]?.name || 'Next player'}'s turn`;
            const text = dryFinalized
              ? `${actorDisplayName} rolled ${rolled} (no move). Match complete!`
              : `${actorDisplayName} rolled ${rolled} (no move). ${nextName}!`;
            try {
              if (isOnline) {
                const payload = {
                  ...(dryFinalized
                    ? { seats: dryFinalized.finalSeats }
                    : seatPresenceRes.changed || dryInc.changed
                      ? { seats: dryInc.seats }
                      : {}),
                  tokens,
                  turnIndex: dryFinalized ? turnIndex : nextIdx,
                  diceValue: 0,
                  turnPhase: 'roll' as const,
                  consecutiveSixes: 0,
                  status: (dryFinalized ? 'finished' : 'playing') as 'playing' | 'finished',
                  winnerColor: dryFinalized ? dryFinalized.winnerColor : existingWinnerColor,
                  winnerUid: dryFinalized ? dryFinalized.winnerUid : existingWinnerUid,
                  lastActionText: text,
                  turnCount: turnCount + 1,
                  ...(nextNmDry ? { noMercyState: nextNmDry } : {}),
                  expectedState: {
                    turnCount,
                    turnIndex,
                    turnPhase: 'roll' as const,
                    diceValue: 0,
                  },
                };
                localSubmittedSigsRef.current.add(
                  buildTurnSig({ ...payload, noMercyState: payload.noMercyState ?? noMercyState })
                );
                await withWriteTimeout(submitMultiplayerTurn(payload));
              } else {
                setLocalGame((prev) => ({
                  ...prev,
                  seats: dryFinalized ? dryFinalized.finalSeats : dryInc.seats,
                  turnIndex: dryFinalized ? turnIndex : nextIdx,
                  diceValue: 0,
                  turnPhase: 'roll',
                  consecutiveSixes: 0,
                  status: dryFinalized ? 'finished' : prev.status,
                  winnerColor: dryFinalized
                    ? ((dryFinalized.winnerColor as PlayerColor | '') || prev.winnerColor)
                    : prev.winnerColor,
                  winnerName: dryFinalized
                    ? (dryFinalized.winnerName || prev.winnerName)
                    : prev.winnerName,
                  lastActionText: text,
                  turnCount: prev.turnCount + 1,
                  ...(nextNmDry ? { noMercyState: nextNmDry } : {}),
                }));
              }
            } catch {
              // Network hiccup — reconcile cleanly with authoritative server room state
              if (isOnline) {
                void syncActiveRoomNow().catch(() => {});
              }
            } finally {
              const elapsed = Date.now() - startedAt;
              if (minHoldMs > elapsed && sessionId === matchSessionRef.current) {
                await new Promise((r) => setTimeout(r, minHoldMs - elapsed));
              }
              if (sessionId === matchSessionRef.current) {
                setHoldPause(false);
                setHoldDiceOverride(null);
                setHoldStatusOverride(null);
              }
              turnActionLockRef.current = false;
            }
          };

          if (canDryRerollHere) {
            pendingDryRollCommitRef.current = () => commitDryRollPass(0);
            const passTimerId = scheduleTimer(() => {
              void commitDryRollPass(0);
            }, 2800);
            dryRollPassTimerRef.current = passTimerId;
          } else if (isOnline) {
            // Commit immediately to Firestore so no competing Auto-Play driver can roll a second time,
            // while holding the rolled-dice banner visibly for 620ms.
            void commitDryRollPass(620);
          } else {
            scheduleTimer(() => {
              void commitDryRollPass(0);
            }, 680);
          }
          return;
        }

        if (rolled === 6) {
          if (hasLuckySix) {
            tabletopAudio.playPowerLuckySix();
            triggerSeatBubble(actorSeat.color, 'LUCKY 6!');
            flashBanner('LUCKY 6!', 'six', `${actorDisplayName} triggered Guaranteed 6!`, 1250);
          } else {
            tabletopAudio.playSixFanfare();
            triggerSeatBubble(actorSeat.color, 'Rolled a SIX!');
            flashBanner('LUCKY 6!', 'six', `${actorDisplayName} gets a bonus roll!`, 1200);
          }
        }

        const seatPresenceRes = rollingSeatPatch(true);
        const dryReset = updateSeatDryRolls(seatPresenceRes.seats, actorSeat, 0);
        const colorTokens = tokens[rollControlColor];
        const allSameSpot = legal.every((i) => colorTokens[i] === colorTokens[legal[0]]);
        const rollTag = nitroSteps > 0 ? `${rolled}+${nitroSteps} Nitro` : `${rolled}`;
        const text =
          legal.length === 1 || allSameSpot
            ? `${actorDisplayName} rolled ${rollTag} — moving pawn...`
            : isHumanMe
              ? isPassAndPlay
                ? `${actorSeat.name} rolled ${rollTag}! Tap any bouncing pawn.`
                : `You rolled ${rollTag}! Tap any bouncing pawn to move.`
              : `${actorDisplayName} rolled ${rollTag} — choosing a pawn...`;

        try {
          if (isOnline) {
            const payload = {
              ...(seatPresenceRes.changed || dryReset.changed ? { seats: dryReset.seats } : {}),
              tokens,
              turnIndex,
              diceValue: rolled,
              turnPhase: 'move' as const,
              consecutiveSixes: nextSixes,
              status: 'playing' as const,
              winnerColor: existingWinnerColor,
              winnerUid: existingWinnerUid,
              lastActionText: text,
              turnCount,
              ...(rollNmForMove ? { noMercyState: rollNmForMove } : {}),
              expectedState: {
                turnCount,
                turnIndex,
                turnPhase: 'roll' as const,
                diceValue: 0,
              },
            };
            // Include current/updated noMercyState so buildTurnSig matches activeRoom.noMercyState.lastFx.id
            // and never echoes our own roll back through remotePlayback!
            localSubmittedSigsRef.current.add(
              buildTurnSig({ ...payload, noMercyState: rollNmForMove ?? noMercyState })
            );
            const rollCommitPromise = withWriteTimeout(submitMultiplayerTurn(payload));
            inFlightRollPromiseRef.current = rollCommitPromise;
            const committed = await rollCommitPromise;
            if (!committed && sessionId === matchSessionRef.current) {
              // Server had already moved past this roll — clear any optimistic LUCKY 6 banner cleanly
              setBoardBanner(null);
            }
          } else {
            setLocalGame((prev) => ({
              ...prev,
              seats: dryReset.seats,
              diceValue: rolled,
              turnPhase: 'move',
              consecutiveSixes: nextSixes,
              lastActionText: text,
              ...(rollNmForMove ? { noMercyState: rollNmForMove } : {}),
            }));
          }
        } catch {
          // Network hiccup — clear stale optimistic banner, nudge reconnect & notify human cleanly
          if (sessionId === matchSessionRef.current) {
            setBoardBanner(null);
          }
          if (isOnline) {
            reconnectFirestore().catch(() => {});
          }
          if (isHumanMe) {
            showToast('Connection hiccup — syncing roll with table…', 'info');
          }
        } finally {
          inFlightRollPromiseRef.current = null;
          turnActionLockRef.current = false;
        }
      }, 460);
    },
    [
      rollingAnim,
      boardAnimating,
      holdPause,
      remotePlayback.active,
      gameStatus,
      turnPhase,
      networkOnline,
      myUid,
      isPassAndPlay,
      consecutiveSixes,
      turnIndex,
      seats,
      isOnline,
      tokens,
      turnCount,
      existingWinnerColor,
      existingWinnerUid,
      isNoMercy,
      isTeamMode,
      eliminatedColors,
      noMercyState,
      recordGameplayEvent,
      submitMultiplayerTurn,
      triggerSeatBubble,
      flashBanner,
      scheduleTimer,
      showToast,
      rerollUsedThisMatch,
      rerollTokensHeld,
      offlineMatch?.tournamentContext,
    ]
  );

  const executeTokenMove = useCallback(
    async (
      actorSeat: RoomSeat | undefined,
      tokenIdx: number,
      source: 'human' | 'bot' | 'autoplay' = 'human'
    ) => {
      if (
        !actorSeat ||
        !isSeatContending(actorSeat, tokens, eliminatedColors, seats, isTeamMode) ||
        boardAnimating ||
        holdPause ||
        remotePlayback.active ||
        gameStatus !== 'playing' ||
        turnPhase !== 'move' ||
        rawDiceValue < 1
      ) {
        return;
      }

      if (turnActionLockRef.current) {
        // If a human tapped a bouncing pin right after an optimistic roll while the roll write is still finishing,
        // wait smoothly for the roll commit instead of silently dropping their tap!
        if (source === 'human' && inFlightRollPromiseRef.current) {
          const pendingRoll = inFlightRollPromiseRef.current;
          try {
            const rollOk = await Promise.race([
              pendingRoll,
              new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 4500)),
            ]);
            if (!rollOk) return;
          } catch {
            return;
          }
          if (turnActionLockRef.current) return;
        } else {
          return;
        }
      }

      if (isOnline && !networkOnline) {
        if (source === 'human') {
          showToast('Network disconnected — waiting to reconnect...', 'error');
        }
        return;
      }

      // Strict human vs bot vs auto-play ownership guard
      if (source === 'human') {
        if (actorSeat.isBot) return;
        if (!isPassAndPlay && actorSeat.uid !== myUid) return;
      } else if (source === 'bot') {
        if (!actorSeat.isBot) return;
      } else {
        if (!isOnline || actorSeat.isBot) return;
      }

      const moveControlColor = getEffectiveControlColor(
        tokens,
        seats,
        actorSeat.color,
        isTeamMode,
        eliminatedColors
      );
      const nitroSteps = isNoMercy && noMercyState ? noMercyState.nitroBonus?.[actorSeat.color] || 0 : 0;
      const effectiveSteps = rawDiceValue + nitroSteps;
      const legal =
        isNoMercy && noMercyState
          ? getNoMercyMovableTokenIndices(
              tokens,
              moveControlColor,
              effectiveSteps,
              noMercyState.walls || [],
              rawDiceValue,
              noMercyState.trailGuards || [],
              isTeamMode
            )
          : getMovableTokenIndices(tokens, moveControlColor, rawDiceValue);
      if (!legal.includes(tokenIdx)) return;

      const isGraceMoveTimeout = isOnline && source === 'autoplay' && Boolean(actorSeat.timedOutCurrentTurn);
      // Always honor 1-turn grace for active seats (never skip grace solely due to cross-device clock skew!)
      const isSecondConsecutiveMissMove =
        isOnline &&
        source === 'autoplay' &&
        !isGraceMoveTimeout &&
        !actorSeat.autoPlay &&
        !actorSeat.away &&
        isSeatContending(actorSeat, tokens, eliminatedColors, seats, isTeamMode) &&
        (actorSeat.missedTurns || 0) < 1;

      const actorDisplayName =
        source === 'autoplay'
          ? isGraceMoveTimeout || isSecondConsecutiveMissMove
            ? `${actorSeat.name} (Grace)`
            : `${actorSeat.name} (Auto)`
          : actorSeat.name;

      let seatAutoPlayForFinish = Boolean(actorSeat.autoPlay);
      let baseSeats = seats;
      let autoSeatsPatched = false;

      if (isOnline && !actorSeat.isBot && isSeatContending(actorSeat, tokens, eliminatedColors, seats, isTeamMode)) {
        const nowMs = Date.now();
        baseSeats = seats.map((s) => {
          if (s.isBot || s.uid !== actorSeat.uid) return s;
          if (source === 'human') {
            autoSeatsPatched = true;
            return {
              ...s,
              autoPlay: false,
              away: false,
              missedTurns: 0,
              timedOutCurrentTurn: false,
              lastSeenMs: nowMs,
            };
          }
          // source === 'autoplay'
          if (isGraceMoveTimeout || isSecondConsecutiveMissMove) {
            const nextMissed = Math.max(1, s.missedTurns || 1);
            if (s.timedOutCurrentTurn || (s.missedTurns || 0) !== nextMissed) {
              autoSeatsPatched = true;
              return { ...s, autoPlay: false, away: false, missedTurns: nextMissed, timedOutCurrentTurn: false };
            }
            return s;
          }
          const nextMissed = Math.max(2, (s.missedTurns || 0) + (s.autoPlay ? 0 : 1));
          seatAutoPlayForFinish = true;
          if (!s.autoPlay || !s.away || s.timedOutCurrentTurn || (s.missedTurns || 0) !== nextMissed) {
            autoSeatsPatched = true;
            return {
              ...s,
              autoPlay: true,
              away: true,
              missedTurns: nextMissed,
              timedOutCurrentTurn: false,
            };
          }
          return s;
        });
        if (!autoSeatsPatched) baseSeats = seats;
      }

      if (isOnline && source === 'autoplay' && actorSeat.uid === myUid && !isGraceMoveTimeout) {
        if (isSecondConsecutiveMissMove) {
          showToast('Move timed out — pawn auto-played (1/2 grace before Auto-Play).', 'info');
        } else if (!actorSeat.autoPlay && !actorSeat.away) {
          showToast('2 missed turns — Auto-Play enabled. Tap Auto beside your name to resume.', 'info');
        }
      }

      turnActionLockRef.current = true;
      try {
        if (isNoMercy && noMercyConfig && noMercyState) {
          const nmOutcome = resolveNoMercyTokenMove({
            tokens,
            seats: baseSeats,
            config: noMercyConfig,
            noMercyState,
            actorColor: actorSeat.color,
            movedColor: moveControlColor,
            actorName: actorDisplayName,
            tokenIndex: tokenIdx,
            effectiveSteps,
            diceRolled: rawDiceValue,
            teamMode: isTeamMode,
          });

          let nextTokens = nmOutcome.nextTokens;
          let nextNoMercy = nmOutcome.nextNoMercy;
          let survivorWinner = nmOutcome.survivorWinner;

          const resolved = resolveSeatFinishState({
            seats: baseSeats,
            nextTokens,
            actorSeat,
            actorDisplayName,
            turnIndex,
            bonusTurn: nmOutcome.earnedBonusTurn,
            baseActionText: nmOutcome.message,
            existingWinnerColor,
            existingWinnerUid,
            existingWinnerName,
            actorUsedAutoPlay: source === 'autoplay' && seatAutoPlayForFinish,
            eliminatedColors: nextNoMercy.eliminated,
            scores: nextNoMercy.scores,
            teamMode: isTeamMode,
            movedColor: moveControlColor,
          });

          let finalSeats = resolved.updatedSeats;
          let finalStatus: 'playing' | 'finished' = resolved.matchCompleted ? 'finished' : 'playing';
          let finalWinnerColor = resolved.winnerColor;
          let finalWinnerUid = resolved.winnerUid;
          let finalWinnerName = resolved.winnerName;
          let finalActionText = resolved.actionText;
          let finalNextTurnIdx = resolved.nextTurnIndex;
          let seatsMutated = autoSeatsPatched || resolved.seatsChanged;

          if (!nmOutcome.earnedBonusTurn && !resolved.matchCompleted && !survivorWinner) {
            decrementWallsOnTurnEnd(nextNoMercy);
            finalNextTurnIdx = findNextNoMercyTurnIndex(
              finalSeats,
              nextTokens,
              nextNoMercy,
              turnIndex,
              isTeamMode
            );
          }

          maybeTriggerChaseLeaderPhase(finalSeats, nextTokens, nextNoMercy);

          if (!nmOutcome.earnedBonusTurn && !resolved.matchCompleted && !survivorWinner) {
            const stormRes = maybeTriggerSuddenDeathStorm(
              finalSeats,
              nextTokens,
              nextNoMercy,
              turnCount + 1,
              Date.now(),
              isTeamMode
            );
            if (stormRes.triggered) {
              nextTokens = stormRes.nextTokens;
              nextNoMercy = stormRes.nextNoMercy;
              if (stormRes.message) {
                finalActionText = `${finalActionText} ${stormRes.message}`;
              }
              if (stormRes.survivorWinner) {
                survivorWinner = stormRes.survivorWinner;
              }
            }
          }

          const postStormCompleted =
            finalStatus !== 'finished' &&
            (Boolean(survivorWinner) ||
              shouldMatchBeCompleted(finalSeats, nextTokens, nextNoMercy.eliminated, isTeamMode));

          if (survivorWinner || postStormCompleted) {
            const finalized = finalizeMatchStandings({
              seats: finalSeats,
              tokens: nextTokens,
              eliminatedColors: nextNoMercy.eliminated,
              scores: nextNoMercy.scores,
              existingWinnerColor: finalWinnerColor,
              existingWinnerUid: finalWinnerUid,
              existingWinnerName: finalWinnerName,
              preferredChampion: survivorWinner,
              teamMode: isTeamMode,
            });
            finalSeats = finalized.finalSeats;
            finalStatus = 'finished';
            finalWinnerColor = finalized.winnerColor;
            finalWinnerUid = finalized.winnerUid;
            finalWinnerName = finalized.winnerName;
            seatsMutated = true;
            if (survivorWinner) {
              finalActionText = `${nmOutcome.message} ${survivorWinner.name} is the LAST SURVIVOR!`;
              flashBanner('LAST SURVIVOR!', 'home', `${survivorWinner.name} wins Battle Royale!`, 2200);
            } else {
              finalActionText = `${finalActionText} Match complete!`.trim();
              flashBanner('MATCH COMPLETE!', 'home', `${finalWinnerName || 'Champion'} claims victory!`, 2000);
            }
          } else if (nmOutcome.knockedOutColors.length > 0) {
            flashBanner(
              'ELIMINATED!',
              'capture',
              `${nmOutcome.knockedOutColors.map((c) => c.toUpperCase()).join(', ')} knocked out!`,
              1650
            );
          } else if (nmOutcome.captured) {
            triggerSeatBubble(actorSeat.color, 'CAPTURED! +1 Roll');
            flashBanner('CAPTURED!', 'capture', `${actorDisplayName} earns a bonus roll!`, 1400);
            if (actorSeat.isBot && Math.random() < 0.45) {
              triggerBoardTaunt(
                actorSeat.color,
                pickBotCounterTaunt('bot_captured'),
                actorSeat.name,
                false
              );
            }
            if (source === 'human' && !actorSeat.isBot && actorSeat.uid === myUid) {
              playerCapturesRef.current += 1;
              recordGameplayEvent({ captures: 1 });
            }
          } else if (nmOutcome.reachedHome && !resolved.actorJustFinished) {
            tabletopAudio.playSafeStar();
            triggerSeatBubble(actorSeat.color, 'Home Finish! +40pt');
            flashBanner('HOME FINISH!', 'home', `${actorDisplayName} scored +40 pts!`, 1350);
          }

          const keepBonusSixes =
            nmOutcome.earnedBonusTurn && !resolved.actorJustFinished && finalStatus !== 'finished';

          if (
            nmOutcome.pickedMysteryPower &&
            source === 'human' &&
            !actorSeat.isBot &&
            (isPassAndPlay || actorSeat.uid === myUid)
          ) {
            pendingCrateRevealPowerIdRef.current = nmOutcome.pickedMysteryPower;
          }

          if (isOnline) {
            const payload = {
              ...(seatsMutated ? { seats: finalSeats } : {}),
              tokens: nextTokens,
              turnIndex: finalNextTurnIdx,
              diceValue: 0,
              turnPhase: 'roll' as const,
              consecutiveSixes: keepBonusSixes ? consecutiveSixes : 0,
              status: finalStatus,
              winnerColor: finalWinnerColor,
              winnerUid: finalWinnerUid,
              lastActionText: finalActionText,
              turnCount: turnCount + 1,
              noMercyState: nextNoMercy,
              expectedState: {
                turnCount,
                turnIndex,
                turnPhase: 'move' as const,
                diceValue: rawDiceValue,
              },
            };
            localSubmittedSigsRef.current.add(buildTurnSig(payload));
            setOnlineDisplayTokens(cloneTokenPositions(nextTokens));
            const committed = await withWriteTimeout(submitMultiplayerTurn(payload));
            if (!committed && activeRoomLatestRef.current?.tokens) {
              setOnlineDisplayTokens(cloneTokenPositions(activeRoomLatestRef.current.tokens));
            }
          } else {
            setLocalGame((prev) => ({
              ...prev,
              seats: finalSeats,
              tokens: nextTokens,
              turnIndex: finalNextTurnIdx,
              diceValue: 0,
              turnPhase: 'roll',
              consecutiveSixes: keepBonusSixes ? prev.consecutiveSixes : 0,
              status: finalStatus,
              winnerColor: (finalWinnerColor as PlayerColor | '') || prev.winnerColor,
              winnerName: finalWinnerName || prev.winnerName,
              lastActionText: finalActionText,
              turnCount: prev.turnCount + 1,
              noMercyState: nextNoMercy,
            }));
          }
          return;
        }

        const outcome = applyTokenMove(
          tokens,
          moveControlColor,
          tokenIdx,
          rawDiceValue,
          actorDisplayName,
          activeColors,
          isTeamMode
        );

        const resolved = resolveSeatFinishState({
          seats: baseSeats,
          nextTokens: outcome.nextTokens,
          actorSeat,
          actorDisplayName,
          turnIndex,
          bonusTurn: outcome.bonusTurn,
          baseActionText: outcome.actionText,
          existingWinnerColor,
          existingWinnerUid,
          existingWinnerName,
          actorUsedAutoPlay: source === 'autoplay' && seatAutoPlayForFinish,
          teamMode: isTeamMode,
          movedColor: moveControlColor,
        });

        if (outcome.capturedColors.length > 0) {
          triggerSeatBubble(actorSeat.color, 'CAPTURED! +1 Roll');
          flashBanner('CAPTURED!', 'capture', `${actorDisplayName} earns a bonus roll!`, 1400);
          if (actorSeat.isBot && Math.random() < 0.45) {
            triggerBoardTaunt(
              actorSeat.color,
              pickBotCounterTaunt('bot_captured'),
              actorSeat.name,
              false
            );
          } else if (!actorSeat.isBot) {
            const capturedBot = seats.find(
              (s) => s.isBot && outcome.capturedColors.includes(s.color)
            );
            if (capturedBot && Math.random() < 0.5) {
              setTimeout(() => {
                triggerBoardTaunt(
                  capturedBot.color,
                  pickBotCounterTaunt('bot_got_captured'),
                  capturedBot.name,
                  false
                );
              }, 700);
            }
          }
          if (source === 'human' && !actorSeat.isBot && actorSeat.uid === myUid) {
            playerCapturesRef.current += outcome.capturedColors.length;
            recordGameplayEvent({ captures: outcome.capturedColors.length });
          }
        } else if (outcome.reachedHome && !resolved.actorJustFinished) {
          tabletopAudio.playSafeStar();
          triggerSeatBubble(actorSeat.color, 'Home Finish!');
          flashBanner('HOME FINISH!', 'home', `${actorDisplayName} scored a pawn!`, 1350);
        } else if (outcome.landedSafe) {
          tabletopAudio.playSafeStar();
        }

        const nextStatus: 'playing' | 'finished' = resolved.matchCompleted ? 'finished' : 'playing';
        const keepBonusSixes =
          outcome.bonusTurn && !resolved.actorJustFinished && !resolved.matchCompleted;

        if (isOnline) {
          const payload = {
            ...(autoSeatsPatched || resolved.seatsChanged ? { seats: resolved.updatedSeats } : {}),
            tokens: outcome.nextTokens,
            turnIndex: resolved.nextTurnIndex,
            diceValue: 0,
            turnPhase: 'roll' as const,
            consecutiveSixes: keepBonusSixes ? consecutiveSixes : 0,
            status: nextStatus,
            winnerColor: resolved.winnerColor,
            winnerUid: resolved.winnerUid,
            lastActionText: resolved.actionText,
            turnCount: turnCount + 1,
            expectedState: {
              turnCount,
              turnIndex,
              turnPhase: 'move' as const,
              diceValue: rawDiceValue,
            },
          };
          localSubmittedSigsRef.current.add(buildTurnSig({ ...payload, noMercyState }));
          // Update local board display immediately so our own pawn jumps with zero network lag
          setOnlineDisplayTokens(cloneTokenPositions(outcome.nextTokens));
          const committed = await withWriteTimeout(submitMultiplayerTurn(payload));
          if (!committed && activeRoomLatestRef.current?.tokens) {
            setOnlineDisplayTokens(cloneTokenPositions(activeRoomLatestRef.current.tokens));
          }
        } else {
          setLocalGame((prev) => ({
            ...prev,
            seats: resolved.updatedSeats,
            tokens: outcome.nextTokens,
            turnIndex: resolved.nextTurnIndex,
            diceValue: 0,
            turnPhase: 'roll',
            consecutiveSixes: keepBonusSixes ? prev.consecutiveSixes : 0,
            status: nextStatus,
            winnerColor: (resolved.winnerColor as PlayerColor | '') || prev.winnerColor,
            winnerName: resolved.winnerName || prev.winnerName,
            lastActionText: resolved.actionText,
            turnCount: prev.turnCount + 1,
          }));
        }
      } catch {
        // Network hiccup — revert optimistic board display & nudge Firestore reconnect cleanly
        if (isOnline && activeRoom?.tokens) {
          setOnlineDisplayTokens(cloneTokenPositions(activeRoom.tokens));
          reconnectFirestore().catch(() => {});
        }
        if (source === 'human') {
          showToast('Connection hiccup — syncing move with table…', 'info');
        }
      } finally {
        turnActionLockRef.current = false;
      }
    },
    [
      boardAnimating,
      holdPause,
      remotePlayback.active,
      gameStatus,
      turnPhase,
      rawDiceValue,
      networkOnline,
      tokens,
      activeColors,
      myUid,
      isPassAndPlay,
      turnIndex,
      seats,
      isOnline,
      consecutiveSixes,
      turnCount,
      existingWinnerColor,
      existingWinnerUid,
      existingWinnerName,
      isNoMercy,
      isTeamMode,
      eliminatedColors,
      noMercyConfig,
      noMercyState,
      recordGameplayEvent,
      submitMultiplayerTurn,
      triggerSeatBubble,
      triggerBoardTaunt,
      flashBanner,
      showToast,
    ]
  );

  const driverLatestRef = useRef({
    seats,
    tokens,
    currentSeat,
    activeRoom,
    activeColors,
    turnIndex,
    turnPhase,
    turnCount,
    rawDiceValue,
    existingWinnerColor,
    existingWinnerUid,
    isNoMercy,
    isTeamMode,
    noMercyConfig,
    noMercyState,
    executeDiceRoll,
    executeTokenMove,
    executeNoMercyPower,
    submitMultiplayerTurn,
  });
  driverLatestRef.current = {
    seats,
    tokens,
    currentSeat,
    activeRoom,
    activeColors,
    turnIndex,
    turnPhase,
    turnCount,
    rawDiceValue,
    existingWinnerColor,
    existingWinnerUid,
    isNoMercy,
    isTeamMode,
    noMercyConfig,
    noMercyState,
    executeDiceRoll,
    executeTokenMove,
    executeNoMercyPower,
    submitMultiplayerTurn,
  };

  // Track which turn a bot already cast a No Mercy power on (max 1 power per turn, then roll dice)
  const botPowerCastTurnRef = useRef<string>('');
  const botTurnBaseKey = `${activeRoom?.id || 'offline'}|${turnCount}|${turnIndex}`;

  // Bulletproof Bot & Disconnected/Away Auto-Play Driver (Offline + Online with host-disconnect & timeout handover)
  // Uses primitive deps + wall-clock elapsed time so presence heartbeats never cancel or reset the turn timeout.
  useEffect(() => {
    if (gameStatus !== 'playing' || !currentSeatUid || isTurnAnimBusy) {
      return;
    }

    if (isOnline && !networkOnline) {
      return;
    }

    const isBotTurn = currentSeatIsBot;
    const isOnlineHumanTurn = isOnline && !currentSeatIsBot;

    if (!currentSeatFinished && !isBotTurn && !isOnlineHumanTurn) {
      return;
    }

    const source: 'bot' | 'autoplay' = isBotTurn ? 'bot' : 'autoplay';
    let targetDelayMs = currentSeatFinished ? 220 : turnPhase === 'roll' ? 540 : 460;

    if (isOnline) {
      const roomNow = driverLatestRef.current.activeRoom;
      if (!roomNow || !roomNow.playerUids.includes(myUid)) {
        return;
      }

      const now = Date.now();
      const isSeatPresent = (s: RoomSeat) =>
        !s.isBot &&
        !s.away &&
        !s.autoPlay &&
        (s.lastSeenMs === undefined || now - s.lastSeenMs < SEAT_STALE_MS + 4000);

      // Build deterministic priority list of online human drivers (preferring active present humans, host first)
      const humanCandidates = roomNow.seats
        .filter((s) => !s.isBot)
        .sort((a, b) => {
          const aPresent = isSeatPresent(a) ? 0 : 1;
          const bPresent = isSeatPresent(b) ? 0 : 1;
          if (aPresent !== bPresent) return aPresent - bPresent;
          if (a.uid === roomNow.hostUid) return -1;
          if (b.uid === roomNow.hostUid) return 1;
          return a.uid.localeCompare(b.uid);
        });

      const myDriverRank = Math.max(
        0,
        humanCandidates.findIndex((s) => s.uid === myUid)
      );

      if (currentSeatFinished) {
        targetDelayMs = myDriverRank === 0 ? 240 : 1500 + myDriverRank * 750;
      } else if (isBotTurn) {
        targetDelayMs =
          myDriverRank === 0
            ? turnPhase === 'roll'
              ? 560
              : 480
            : 2200 + myDriverRank * 900;
      } else if (currentSeatAutoPlay) {
        targetDelayMs =
          myDriverRank === 0
            ? turnPhase === 'roll'
              ? 660
              : 540
            : 2500 + myDriverRank * 900;
      } else if (turnPhase === 'move' && currentSeatTimedOutTurn) {
        // 1st missed turn rolled a legal move — finish the pawn move promptly without another full turn wait
        targetDelayMs = myDriverRank === 0 ? 720 : 2200 + myDriverRank * 800;
      } else if (currentSeatAway) {
        // Player explicitly stepped away / backgrounded app -> brief 4s grace then Auto-Play steps in
        targetDelayMs = 4000 + myDriverRank * 1800;
      } else {
        // Active human turn — industry-standard 15s clock (+4s cushion on slow cellular)
        const timeoutSec =
          getNetworkQuality() === 'good'
            ? ONLINE_TURN_TIMEOUT_SECONDS
            : ONLINE_TURN_TIMEOUT_SECONDS + 4;
        targetDelayMs = timeoutSec * 1000 + myDriverRank * 1800;
      }
    }

    const elapsedMs = syncTurnClockElapsedMs(turnIdentityKey, false);
    const botJustCastPowerThisTurn =
      isBotTurn && turnPhase === 'roll' && botPowerCastTurnRef.current === botTurnBaseKey;
    const activeBotFxDurationMs = botJustCastPowerThisTurn
      ? Math.min(
          1850,
          Math.max(
            1050,
            (driverLatestRef.current.noMercyState?.lastFx
              ? getNoMercyFxDurationMs(driverLatestRef.current.noMercyState.lastFx)
              : 1350) + 120
          )
        )
      : targetDelayMs;
    const remainingMs = Math.max(80, activeBotFxDurationMs - elapsedMs);
    const difficulty = offlineMatch?.difficulty || 'tactical';

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const runDriver = () => {
      if (cancelled) return;
      if (turnActionLockRef.current) {
        timerId = setTimeout(runDriver, 500);
        return;
      }

      const latest = driverLatestRef.current;
      const seatNow = latest.currentSeat;
      if (!seatNow || seatNow.uid !== currentSeatUid) return;

      const latestElim = latest.isNoMercy ? latest.noMercyState?.eliminated : undefined;
      const latestScores = latest.isNoMercy ? latest.noMercyState?.scores : undefined;

      const commitDeadlockFinalization = (reasonText: string, nmOverride?: NoMercyRoomState) => {
        const finalized = finalizeMatchStandings({
          seats: latest.seats,
          tokens: latest.tokens,
          eliminatedColors: nmOverride ? nmOverride.eliminated : latestElim,
          scores: nmOverride ? nmOverride.scores : latestScores,
          existingWinnerColor: latest.existingWinnerColor,
          existingWinnerUid: latest.existingWinnerUid,
          teamMode: latest.isTeamMode,
        });
        if (isOnline) {
          const payload = {
            seats: finalized.finalSeats,
            tokens: latest.tokens,
            turnIndex: latest.turnIndex,
            diceValue: 0,
            turnPhase: 'roll' as const,
            consecutiveSixes: 0,
            status: 'finished' as const,
            winnerColor: finalized.winnerColor,
            winnerUid: finalized.winnerUid,
            lastActionText: reasonText,
            turnCount: latest.turnCount + 1,
            ...(nmOverride
              ? { noMercyState: nmOverride }
              : latest.noMercyState
                ? { noMercyState: latest.noMercyState }
                : {}),
          };
          localSubmittedSigsRef.current.add(buildTurnSig(payload));
          withWriteTimeout(latest.submitMultiplayerTurn(payload)).catch(() => {});
        } else {
          setLocalGame((prev) => ({
            ...prev,
            seats: finalized.finalSeats,
            status: 'finished',
            winnerColor: (finalized.winnerColor as PlayerColor | '') || prev.winnerColor,
            winnerName: finalized.winnerName || prev.winnerName,
            lastActionText: reasonText,
            turnCount: prev.turnCount + 1,
            ...(nmOverride ? { noMercyState: nmOverride } : {}),
          }));
        }
      };

      // Safety fallback: if match completion criteria are already met (e.g. all remaining contenders finished/KO'd), close cleanly!
      if (shouldMatchBeCompleted(latest.seats, latest.tokens, latestElim, latest.isTeamMode)) {
        commitDeadlockFinalization('Match complete!');
        return;
      }

      if (currentSeatFinished) {
        let nextNmSkip: NoMercyRoomState | undefined;
        let nextIdx: number;
        if (latest.isNoMercy && latest.noMercyState) {
          nextNmSkip = cloneNoMercyState(latest.noMercyState);
          decrementWallsOnTurnEnd(nextNmSkip);
          maybeTriggerChaseLeaderPhase(latest.seats, latest.tokens, nextNmSkip);
          nextIdx = findNextNoMercyTurnIndex(
            latest.seats,
            latest.tokens,
            nextNmSkip,
            latest.turnIndex,
            latest.isTeamMode
          );
        } else {
          nextIdx = findNextActiveTurnIndex(
            latest.seats,
            latest.tokens,
            latest.turnIndex,
            latestElim,
            latest.isTeamMode
          );
        }
        const nextCandidate = latest.seats[nextIdx];
        const nextCandidateInvalid =
          !nextCandidate ||
          !isSeatContending(
            nextCandidate,
            latest.tokens,
            latestElim,
            latest.seats,
            latest.isTeamMode
          );
        if (nextCandidateInvalid) {
          commitDeadlockFinalization('Match complete!', nextNmSkip);
          return;
        }
        const text = `${nextCandidate.name || 'Next player'}'s turn!`;
        if (isOnline) {
          const payload = {
            tokens: latest.tokens,
            turnIndex: nextIdx,
            diceValue: 0,
            turnPhase: 'roll' as const,
            consecutiveSixes: 0,
            status: 'playing' as const,
            winnerColor: latest.existingWinnerColor,
            winnerUid: latest.existingWinnerUid,
            lastActionText: text,
            turnCount: latest.turnCount + 1,
            ...(nextNmSkip ? { noMercyState: nextNmSkip } : {}),
            expectedState: {
              turnCount: latest.turnCount,
              turnIndex: latest.turnIndex,
              turnPhase: latest.turnPhase,
              diceValue: latest.rawDiceValue,
            },
          };
          localSubmittedSigsRef.current.add(
            buildTurnSig({ ...payload, noMercyState: payload.noMercyState ?? latest.noMercyState })
          );
          withWriteTimeout(latest.submitMultiplayerTurn(payload)).catch(() => {});
        } else {
          setLocalGame((prev) => ({
            ...prev,
            turnIndex: nextIdx,
            diceValue: 0,
            turnPhase: 'roll',
            consecutiveSixes: 0,
            lastActionText: text,
            turnCount: prev.turnCount + 1,
            ...(nextNmSkip ? { noMercyState: nextNmSkip } : {}),
          }));
        }
        return;
      }

      const driverControlColor = getEffectiveControlColor(
        latest.tokens,
        latest.seats,
        seatNow.color,
        latest.isTeamMode,
        latestElim
      );

      if (latest.turnPhase === 'roll') {
        if (
          latest.isNoMercy &&
          latest.noMercyState &&
          source === 'bot' &&
          botPowerCastTurnRef.current !== botTurnBaseKey
        ) {
          const botPower = chooseNoMercyBotAction(
            latest.tokens,
            latest.seats,
            latest.noMercyState,
            seatNow.color,
            latest.noMercyConfig,
            latest.isTeamMode,
            driverControlColor
          );
          if (botPower) {
            botPowerCastTurnRef.current = botTurnBaseKey;
            void latest
              .executeNoMercyPower({
                actorSeat: seatNow,
                source: 'bot',
                ...botPower,
              })
              .then((applied) => {
                if (cancelled) return;
                // Give players a clear visual beat to watch the full House -> Flight -> Impact animation before bot rolls
                timerId = setTimeout(runDriver, applied ? 1550 : 140);
              });
            return;
          }
        }
        latest.executeDiceRoll(seatNow, source);
      } else if (latest.turnPhase === 'move') {
        const nitro =
          latest.isNoMercy && latest.noMercyState
            ? latest.noMercyState.nitroBonus?.[seatNow.color] || 0
            : 0;
        const effectiveSteps = latest.rawDiceValue + nitro;
        let chosen = chooseAiTokenMove(
          latest.tokens,
          driverControlColor,
          effectiveSteps,
          latest.activeColors,
          difficulty,
          latest.isTeamMode
        );
        if (latest.isNoMercy && latest.noMercyState) {
          const legalNm = getNoMercyMovableTokenIndices(
            latest.tokens,
            driverControlColor,
            effectiveSteps,
            latest.noMercyState.walls || [],
            latest.rawDiceValue,
            latest.noMercyState.trailGuards || [],
            latest.isTeamMode
          );
          chosen = legalNm.includes(chosen) ? chosen : (legalNm[0] ?? -1);
        }
        if (chosen >= 0) {
          latest.executeTokenMove(seatNow, chosen, source);
        } else {
          // Safety recovery if bot/auto-play ever enters move phase with no legal moves
          let nextNmPass: NoMercyRoomState | undefined;
          let nextIdx: number;
          if (latest.isNoMercy && latest.noMercyState) {
            nextNmPass = cloneNoMercyState(latest.noMercyState);
            nextNmPass.nitroBonus[seatNow.color] = 0;
            decrementTrailGuardsOnDryRoll(nextNmPass, seatNow.color);
            decrementWallsOnTurnEnd(nextNmPass);
            maybeTriggerChaseLeaderPhase(latest.seats, latest.tokens, nextNmPass);
            nextIdx = findNextNoMercyTurnIndex(
              latest.seats,
              latest.tokens,
              nextNmPass,
              latest.turnIndex,
              latest.isTeamMode
            );
          } else {
            nextIdx = findNextActiveTurnIndex(
              latest.seats,
              latest.tokens,
              latest.turnIndex,
              latestElim,
              latest.isTeamMode
            );
          }
          const nextCandidate = latest.seats[nextIdx];
          if (
            !nextCandidate ||
            !isSeatContending(
              nextCandidate,
              latest.tokens,
              latestElim,
              latest.seats,
              latest.isTeamMode
            )
          ) {
            commitDeadlockFinalization('Match complete!', nextNmPass);
            return;
          }
          const actorLabel =
            source === 'autoplay' ? `${seatNow.name} (Auto)` : seatNow.name;
          const text = `${actorLabel} had no legal move — ${nextCandidate.name}'s turn.`;
          if (isOnline) {
            const payload = {
              tokens: latest.tokens,
              turnIndex: nextIdx,
              diceValue: 0,
              turnPhase: 'roll' as const,
              consecutiveSixes: 0,
              status: 'playing' as const,
              winnerColor: latest.existingWinnerColor,
              winnerUid: latest.existingWinnerUid,
              lastActionText: text,
              turnCount: latest.turnCount + 1,
              ...(nextNmPass ? { noMercyState: nextNmPass } : {}),
              expectedState: {
                turnCount: latest.turnCount,
                turnIndex: latest.turnIndex,
                turnPhase: 'move' as const,
                diceValue: latest.rawDiceValue,
              },
            };
            localSubmittedSigsRef.current.add(
              buildTurnSig({ ...payload, noMercyState: payload.noMercyState ?? latest.noMercyState })
            );
            withWriteTimeout(latest.submitMultiplayerTurn(payload)).catch(() => {});
          } else {
            setLocalGame((prev) => ({
              ...prev,
              turnIndex: nextIdx,
              diceValue: 0,
              turnPhase: 'roll',
              consecutiveSixes: 0,
              lastActionText: text,
              turnCount: prev.turnCount + 1,
              ...(nextNmPass ? { noMercyState: nextNmPass } : {}),
            }));
          }
        }
      }
    };

    timerId = setTimeout(runDriver, remainingMs);

    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [
    gameStatus,
    isOnline,
    networkOnline,
    myUid,
    turnIdentityKey,
    botTurnBaseKey,
    noMercyLastFxId,
    turnPhase,
    isTurnAnimBusy,
    currentSeatUid,
    currentSeatIsBot,
    currentSeatAutoPlay,
    currentSeatAway,
    currentSeatTimedOutTurn,
    currentSeatFinished,
    offlineMatch?.difficulty,
    syncTurnClockElapsedMs,
  ]);

  // Dedicated Match-Completion & Deadlock Fallback Watchdog:
  // Guarantees a match whose completion criteria are already met (e.g., all surviving players finished
  // or all human players were KO'd/finished) NEVER hangs in 'playing' — syncs Firestore when online
  // and gracefully falls back to showing final Match Summary locally even if offline or write times out.
  useEffect(() => {
    if (!matchShouldCompleteNow || isTurnAnimBusy || finalSummaryShownRef.current) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled || finalSummaryShownRef.current) return;
      const latest = driverLatestRef.current;
      const latestElim = latest.isNoMercy ? latest.noMercyState?.eliminated : undefined;
      const latestScores = latest.isNoMercy ? latest.noMercyState?.scores : undefined;
      if (!shouldMatchBeCompleted(latest.seats, latest.tokens, latestElim, latest.isTeamMode)) return;

      const finalized = finalizeMatchStandings({
        seats: latest.seats,
        tokens: latest.tokens,
        eliminatedColors: latestElim,
        scores: latestScores,
        existingWinnerColor: latest.existingWinnerColor,
        existingWinnerUid: latest.existingWinnerUid,
        teamMode: latest.isTeamMode,
      });

      const showClientFallbackSummary = () => {
        if (cancelled || finalSummaryShownRef.current) return;
        finalSummaryShownRef.current = true;
        setIsSpectating(false);
        const summary = buildPlayerMatchSummary({
          seatsList: finalized.finalSeats,
          tokensSnapshot: latest.tokens,
          turns: latest.turnCount,
          isFinalResults: true,
          winnerColorOverride: finalized.winnerColor,
        });
        setMatchSummary(summary);
        if (!summaryRecordedRef.current) {
          summaryRecordedRef.current = true;
          recordMatchCompletion(summary);
        }
      };

      if (!isOnline) {
        setLocalGame((prev) =>
          prev.status === 'finished'
            ? prev
            : {
                ...prev,
                seats: finalized.finalSeats,
                status: 'finished',
                winnerColor: (finalized.winnerColor as PlayerColor | '') || prev.winnerColor,
                winnerName: finalized.winnerName || prev.winnerName,
                lastActionText: 'Match complete!',
                turnCount: prev.turnCount + 1,
              }
        );
        return;
      }

      const roomNow = latest.activeRoom;
      if (roomNow && networkOnline && roomNow.playerUids.includes(myUid)) {
        const payload = {
          seats: finalized.finalSeats,
          tokens: latest.tokens,
          turnIndex: Math.min(Math.max(0, latest.turnIndex), Math.max(0, finalized.finalSeats.length - 1)),
          diceValue: 0,
          turnPhase: 'roll' as const,
          consecutiveSixes: 0,
          status: 'finished' as const,
          winnerColor: finalized.winnerColor,
          winnerUid: finalized.winnerUid,
          lastActionText: 'Match complete!',
          turnCount: Math.min(10000, latest.turnCount + 1),
          ...(latest.noMercyState ? { noMercyState: latest.noMercyState } : {}),
        };
        localSubmittedSigsRef.current.add(buildTurnSig(payload));
        try {
          await withWriteTimeout(latest.submitMultiplayerTurn(payload), 4500);
          // If Firestore snapshot hasn't transitioned the room to 'finished' shortly after, still present results gracefully
          setTimeout(() => {
            if (!cancelled && !finalSummaryShownRef.current && activeRoomLatestRef.current?.status !== 'finished') {
              showClientFallbackSummary();
            }
          }, 1800);
        } catch {
          showClientFallbackSummary();
        }
      } else {
        showClientFallbackSummary();
      }
    }, 700);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    matchShouldCompleteNow,
    isTurnAnimBusy,
    isOnline,
    networkOnline,
    myUid,
    buildPlayerMatchSummary,
    recordMatchCompletion,
  ]);

  // If an offline tactical_reroll ad modal closes without granting a re-roll while a dry roll was paused, commit the pass cleanly
  useEffect(() => {
    const prev = prevAdModalRef.current;
    prevAdModalRef.current = adModal;
    if (
      prev?.placementId === 'tactical_reroll' &&
      !adModal &&
      !rerollUsedThisMatch &&
      pendingDryRollCommitRef.current
    ) {
      const commitFn = pendingDryRollCommitRef.current;
      pendingDryRollCommitRef.current = null;
      commitFn().catch(() => {});
    }
  }, [adModal, rerollUsedThisMatch]);

  const movableTokensKey = movableTokenIndices.join(',');
  const mySeatAutoPlayFlag = Boolean(mySeat?.autoPlay);
  const hasAdModal = Boolean(adModal);

  // Auto-move when player has only 1 legal move (extended to 2400ms when Re-Roll is eligible so players can tap Re-Roll; paused during offline Re-Roll ad!)
  useEffect(() => {
    if (!shouldAutoPlayOnlyMove || !movableTokensKey || hasAdModal) return;
    const canRerollHere =
      !rerollUsedThisMatch &&
      rawDiceValue < 6 &&
      !(isOnline && mySeatAutoPlayFlag) &&
      (isOnline ? rerollTokensHeld > 0 : !isPassAndPlay && !offlineMatch?.tournamentContext);
    const delayMs = canRerollHere ? 2400 : 680;
    const onlyTokenIdx = Number(movableTokensKey.split(',')[0]);
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const runAutoMove = () => {
      if (cancelled) return;
      if (turnActionLockRef.current) {
        // Wait smoothly if the preceding roll commit is still finishing on a minimal network
        timer = setTimeout(runAutoMove, 320);
        return;
      }
      const latest = driverLatestRef.current;
      if (latest.currentSeat) {
        latest.executeTokenMove(latest.currentSeat, onlyTokenIdx, 'human');
      }
    };
    timer = setTimeout(runAutoMove, delayMs);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [
    shouldAutoPlayOnlyMove,
    movableTokensKey,
    turnIdentityKey,
    hasAdModal,
    rerollUsedThisMatch,
    rawDiceValue,
    isOnline,
    mySeatAutoPlayFlag,
    rerollTokensHeld,
    isPassAndPlay,
    offlineMatch?.tournamentContext,
    currentSeatUid,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && isMyTurn && turnPhase === 'roll' && !rollingAnim && !boardAnimating) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        executeDiceRoll(currentSeat, 'human');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMyTurn, turnPhase, rollingAnim, boardAnimating, currentSeat, executeDiceRoll]);

  const humanMoveRef = useRef<{ seat: RoomSeat; move: typeof executeTokenMove }>({
    seat: currentSeat,
    move: executeTokenMove,
  });
  humanMoveRef.current = { seat: currentSeat, move: executeTokenMove };

  const handleHumanSelectToken = useCallback((idx: number) => {
    humanMoveRef.current.move(humanMoveRef.current.seat, idx, 'human');
  }, []);

  const handleCopyCode = () => {
    if (!activeRoom) return;
    navigator.clipboard?.writeText(activeRoom.roomCode).catch(() => {});
    setCopiedCode(true);
    showToast(`Copied room code ${activeRoom.roomCode}.`, 'success');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleWhatsAppShareRoom = async () => {
    if (!activeRoom) return;
    const text = buildRoomInviteShareText({
      roomCode: activeRoom.roomCode,
      hostName: profile.displayName,
      maxPlayers: activeRoom.maxPlayers,
      mode: activeRoom.mode,
      teamMode: activeRoom.teamMode,
    });
    const result = await shareViaWhatsApp({
      title: `Join my Ludo Crown Table (${activeRoom.roomCode})`,
      text,
      dialogTitle: 'Share table invite on WhatsApp',
    });
    if (result === 'copied') {
      showToast('Invite message copied! Paste in WhatsApp or chat.', 'success');
    }
  };

  const handleNativeShareRoom = async () => {
    if (!activeRoom) return;
    const text = buildRoomInviteShareText({
      roomCode: activeRoom.roomCode,
      hostName: profile.displayName,
      maxPlayers: activeRoom.maxPlayers,
      mode: activeRoom.mode,
      teamMode: activeRoom.teamMode,
    });
    const result = await shareInviteOrResult({
      title: `Join my Ludo Crown Table (${activeRoom.roomCode})`,
      text,
      dialogTitle: 'Invite friends to Ludo Crown',
    });
    if (result === 'copied') {
      showToast('Invite message + Play Store link copied! Paste in WhatsApp or chat.', 'success');
    }
  };

  const handleWhatsAppShareSummary = async () => {
    if (!matchSummary) return;
    const text = buildPostMatchShareText({
      summary: matchSummary,
      playerName: profile.displayName,
      isPassAndPlay,
      roomCode: activeRoom?.roomCode,
    });
    const result = await shareViaWhatsApp({
      title: 'Ludo Crown Match Result',
      text,
      dialogTitle: 'Share result on WhatsApp',
    });
    if (result === 'copied') {
      showToast('Match result copied! Paste in WhatsApp or chat.', 'success');
    }
  };

  const handleNativeShareSummary = async () => {
    if (!matchSummary) return;
    const text = buildPostMatchShareText({
      summary: matchSummary,
      playerName: profile.displayName,
      isPassAndPlay,
      roomCode: activeRoom?.roomCode,
    });
    const result = await shareInviteOrResult({
      title: 'Ludo Crown Match Result',
      text,
      dialogTitle: 'Share Ludo Crown Result',
    });
    if (result === 'copied') {
      showToast('Match result + Play Store link copied!', 'success');
    }
  };

  const handleShareVictoryCard = async () => {
    if (!matchSummary || victoryCardBusy) return;
    setVictoryCardBusy(true);
    try {
      const outcome = await shareVictoryHighlightCard({
        summary: matchSummary,
        playerName: profile.displayName,
        winStreak: matchSummary.winStreakAfter ?? profile.winStreak,
        isPassAndPlay,
        roomCode: activeRoom?.roomCode,
      });
      if (outcome === 'shared_image') {
        showToast('Victory card shared!', 'success');
      } else if (outcome === 'downloaded_and_copied') {
        showToast('Victory card saved & caption copied!', 'success');
      } else if (outcome === 'shared_text') {
        showToast('Match highlight shared!', 'success');
      }
    } finally {
      setVictoryCardBusy(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');
    await sendChat(text, 'chat');
  };

  const handleSendTaunt = useCallback(
    (emoteId: TauntEmoteId) => {
      const now = Date.now();
      if (now < tauntCooldownUntil) {
        return;
      }
      setTauntCooldownUntil(now + TAUNT_COOLDOWN_MS);
      setTauntTrayOpen(false);
      setChatSheetOpen(false);

      const senderSeat = isPassAndPlay
        ? currentSeat || seats[0]
        : mySeat || currentSeat || seats[0];
      if (!senderSeat) return;

      const senderLabel =
        !isPassAndPlay && senderSeat.uid === myUid ? 'You' : senderSeat.name;
      lastLocalTauntRef.current = { emoteId, sentAtMs: now };
      triggerBoardTaunt(senderSeat.color, emoteId, senderLabel, true);

      if (isOnline) {
        // Reuses existing rooms/{roomId}/messages channel (1 tiny ~14-byte payload, 3.5s cooldown)
        void sendChat(encodeTauntMessage(emoteId), 'emote');
      }

      // Fun client-side bot counter-reaction (0 Firestore writes!)
      const activeBots = seats.filter(
        (s) =>
          s.isBot &&
          s.color !== senderSeat.color &&
          !(isNoMercy && noMercyState?.eliminated?.[s.color])
      );
      if (activeBots.length > 0 && Math.random() < 0.65) {
        const responder = activeBots[Math.floor(Math.random() * activeBots.length)];
        const replyId = pickBotCounterTaunt('user_taunt', emoteId);
        setTimeout(() => {
          triggerBoardTaunt(responder.color, replyId, responder.name, false);
        }, 1050 + Math.floor(Math.random() * 450));
      }
    },
    [
      tauntCooldownUntil,
      isPassAndPlay,
      currentSeat,
      seats,
      mySeat,
      myUid,
      triggerBoardTaunt,
      isOnline,
      sendChat,
      isNoMercy,
      noMercyState,
    ]
  );

  const renderChatMessageBody = (msg: { text: string; kind: 'chat' | 'emote' }) => {
    const parsedTaunt = parseTauntMessage(msg.text);
    if (parsedTaunt) {
      return (
        <span className="inline-flex items-center gap-1 align-middle">
          <TauntStickerSvg id={parsedTaunt.id} size={24} animated={false} className="inline-block shrink-0" />
          <span
            className="text-[11px] font-display font-extrabold"
            style={{ color: parsedTaunt.accentText }}
          >
            {parsedTaunt.caption}
          </span>
        </span>
      );
    }
    return (
      <span className={msg.kind === 'emote' ? 'text-[#1D4ED8] font-bold' : 'text-[#111827]'}>
        {msg.text}
      </span>
    );
  };

  const handleLeaveMatch = async (forceImmediate = false) => {
    const wasFinishedMatch =
      Boolean(matchSummary) || myFinished || myEliminated || isSpectating || matchShouldCompleteNow;
    if (!forceImmediate && gameStatus === 'playing' && !wasFinishedMatch) {
      if (isOnline) {
        setExitConfirmOpen(true);
      } else {
        setOfflineExitConfirmOpen(true);
      }
      return;
    }
    if (exitActionLockRef.current) return;
    exitActionLockRef.current = true;
    setExitBusy(true);
    setExitConfirmOpen(false);
    setOfflineExitConfirmOpen(false);
    setAcquiredPowerFx(null);
    setActiveTargeting(null);
    clearAllTimers();
    try {
      if (isOnline) {
        await exitActiveRoom();
      } else {
        closeOfflineMatch();
      }
      if (wasFinishedMatch) {
        maybeShowInterstitialAfterMatch();
      }
    } catch {
      setActiveTab('lobby');
    } finally {
      exitActionLockRef.current = false;
      if (isMountedRef.current) {
        setExitBusy(false);
      }
    }
  };

  const handlePermanentForfeitExit = async () => {
    if (exitActionLockRef.current) return;
    exitActionLockRef.current = true;
    setExitBusy(true);
    setExitConfirmOpen(false);
    setAcquiredPowerFx(null);
    setActiveTargeting(null);
    clearAllTimers();
    const roomIdToForfeit = activeRoomLatestRef.current?.id || activeRoom?.id || activeRoomId || undefined;
    try {
      await forfeitActiveRoom(roomIdToForfeit);
    } catch {
      setActiveTab('lobby');
    } finally {
      exitActionLockRef.current = false;
      if (isMountedRef.current) {
        setExitBusy(false);
      }
    }
  };

  const handlePauseOfflineToHome = () => {
    if (exitActionLockRef.current || !offlineMatch) return;
    exitActionLockRef.current = true;
    setExitBusy(true);
    setOfflineExitConfirmOpen(false);
    setAcquiredPowerFx(null);
    setActiveTargeting(null);
    clearAllTimers();
    try {
      pauseOfflineMatchToHome({
        config: offlineMatch,
        seats: localGame.seats,
        tokens: cloneTokenPositions(localGame.tokens),
        turnIndex: localGame.turnIndex,
        diceValue: localGame.diceValue,
        turnPhase: localGame.turnPhase,
        consecutiveSixes: localGame.consecutiveSixes,
        status: localGame.status,
        winnerColor: localGame.winnerColor,
        winnerName: localGame.winnerName,
        lastActionText: localGame.lastActionText,
        turnCount: localGame.turnCount,
        ...(localGame.noMercy ? { noMercy: localGame.noMercy } : {}),
        ...(localGame.noMercyState
          ? { noMercyState: cloneNoMercyState(localGame.noMercyState) }
          : {}),
        capturesByPlayer: playerCapturesRef.current,
        sixesByPlayer: playerSixesRef.current,
        savedAtMs: Date.now(),
      });
    } catch {
      closeOfflineMatch();
    } finally {
      exitActionLockRef.current = false;
      if (isMountedRef.current) {
        setExitBusy(false);
      }
    }
  };

  // Unified Android hardware back button & Escape handler covering Victory / Summary screen,
  // all overlays, waiting rooms, and both online and offline matches.
  const arenaBackStateRef = useRef({
    exitConfirmOpen,
    offlineExitConfirmOpen,
    nmGuideOpen,
    tableMenuOpen,
    inviteModalOpen,
    waitingExtrasOpen,
    tauntTrayOpen,
    chatSheetOpen,
    activeTargeting,
    matchSummary,
    gameStatus,
    isPassAndPlay,
    myFinished,
    myEliminated,
    isSpectating,
    matchShouldCompleteNow,
    isOnline,
    handleLeaveMatch,
  });
  arenaBackStateRef.current = {
    exitConfirmOpen,
    offlineExitConfirmOpen,
    nmGuideOpen,
    tableMenuOpen,
    inviteModalOpen,
    waitingExtrasOpen,
    tauntTrayOpen,
    chatSheetOpen,
    activeTargeting,
    matchSummary,
    gameStatus,
    isPassAndPlay,
    myFinished,
    myEliminated,
    isSpectating,
    matchShouldCompleteNow,
    isOnline,
    handleLeaveMatch,
  };

  useEffect(() => {
    const dismissSummaryOrExit = () => {
      const s = arenaBackStateRef.current;
      if (s.exitConfirmOpen) {
        setExitConfirmOpen(false);
        return;
      }
      if (s.offlineExitConfirmOpen) {
        setOfflineExitConfirmOpen(false);
        return;
      }
      if (s.nmGuideOpen) {
        setNmGuideOpen(false);
        return;
      }
      if (s.tableMenuOpen) {
        setTableMenuOpen(false);
        return;
      }
      if (s.inviteModalOpen) {
        setInviteModalOpen(false);
        return;
      }
      if (s.waitingExtrasOpen) {
        setWaitingExtrasOpen(false);
        return;
      }
      if (s.tauntTrayOpen) {
        setTauntTrayOpen(false);
        return;
      }
      if (s.chatSheetOpen) {
        setChatSheetOpen(false);
        return;
      }
      if (s.activeTargeting) {
        setActiveTargeting(null);
        return;
      }
      if (s.matchSummary || s.gameStatus === 'finished') {
        const isFinal = Boolean(s.matchSummary?.isFinalResults || s.gameStatus === 'finished');
        if (isFinal) {
          s.handleLeaveMatch(true);
        } else {
          if (!s.isPassAndPlay) setIsSpectating(true);
          setMatchSummary(null);
        }
        return;
      }
      if (
        s.gameStatus === 'waiting' ||
        s.myFinished ||
        s.myEliminated ||
        s.isSpectating ||
        s.matchShouldCompleteNow
      ) {
        s.handleLeaveMatch(true);
        return;
      }
      if (s.isOnline) {
        setExitConfirmOpen(true);
      } else {
        setOfflineExitConfirmOpen(true);
      }
    };

    const onEscapeSummary = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const s = arenaBackStateRef.current;
      if (s.activeTargeting) {
        setActiveTargeting(null);
      } else if (s.matchSummary || s.gameStatus === 'finished') {
        dismissSummaryOrExit();
      }
    };
    window.addEventListener('keydown', onEscapeSummary);

    let handle: { remove: () => Promise<void> } | null = null;
    if (isCapacitorNativeApp()) {
      CapacitorApp.addListener('backButton', dismissSummaryOrExit)
        .then((h) => {
          handle = h;
        })
        .catch(() => {});
    }
    return () => {
      window.removeEventListener('keydown', onEscapeSummary);
      handle?.remove().catch(() => {});
    };
  }, []);

  const handlePracticeRestart = () => {
    const wasFinishedMatch = Boolean(matchSummary);
    pausedOfflineSnapshotRef.current = null;
    clearOfflineGameSnapshot();
    matchSessionRef.current += 1;
    turnActionLockRef.current = false;
    clearAllTimers();
    setLocalGame(buildInitialOfflineState());
    setMatchSummary(null);
    setPersonalFinishSummary(null);
    setIsSpectating(false);
    setAcquiredPowerFx(null);
    setRerollUsedThisMatch(false);
    setRollingAnim(false);
    setBoardAnimating(false);
    setHoldPause(false);
    setHoldDiceOverride(null);
    setHoldStatusOverride(null);
    setActiveTargeting(null);
    observedNmFxIdsRef.current = new Set();
    playerCapturesRef.current = 0;
    playerSixesRef.current = 0;
    summaryRecordedRef.current = false;
    finalSummaryShownRef.current = false;
    doubledRewardRef.current = false;
    prevSeatRanksRef.current = {};
    prevIsMyTurnRef.current = false;
    prevTurnIndexRef.current = 0;
    const firstPlayerName = offlineMatch?.passAndPlay?.playerNames[0]?.trim() || 'Player 1';
    flashBanner(
      offlineMatch?.noMercy?.enabled
        ? 'LUDO NO MERCY!'
        : isPassAndPlay
          ? 'PASS & PLAY!'
          : 'GAME START!',
      offlineMatch?.noMercy?.enabled ? 'capture' : 'start',
      isPassAndPlay ? `${firstPlayerName} goes first — Roll the Dice!` : 'Your Turn — Roll the Dice!',
      1450
    );
    if (wasFinishedMatch) {
      maybeShowInterstitialAfterMatch();
    }
  };

  const handleOnlineRematch = async () => {
    if (!activeRoom || rematchLoading) return;
    const wasFinishedMatch = Boolean(matchSummary);
    setRematchLoading(true);
    try {
      setMatchSummary(null);
      setPersonalFinishSummary(null);
      setIsSpectating(false);
      summaryRecordedRef.current = false;
      finalSummaryShownRef.current = false;
      doubledRewardRef.current = false;
      prevSeatRanksRef.current = {};
      await rematchOnlineRoom(activeRoom);
      if (wasFinishedMatch) {
        maybeShowInterstitialAfterMatch();
      }
    } finally {
      setRematchLoading(false);
    }
  };

  const handleReRoll = async () => {
    if (rerollUsedThisMatch || rollingAnim || boardAnimating || remotePlayback.active) return;
    if (isOnline && mySeat?.autoPlay) return;

    const wasDryRoll = Boolean(dryRollRerollCtx);
    const activeTurnForReroll = wasDryRoll
      ? Boolean(holdPause && currentSeat && !currentSeat.isBot && (isPassAndPlay || currentSeat.uid === myUid))
      : Boolean(isMyTurn && turnPhase === 'move' && rawDiceValue >= 1 && rawDiceValue < 6);
    if (!activeTurnForReroll) return;

    // Cancel any scheduled dry-roll pass timer first so it doesn't advance turns underneath us
    if (dryRollPassTimerRef.current) {
      clearTimeout(dryRollPassTimerRef.current);
      activeTimersRef.current.delete(dryRollPassTimerRef.current);
      dryRollPassTimerRef.current = null;
    }

    if (isOnline) {
      if (rerollTokensHeld < 1) {
        showToast('No Re-Roll Tokens left! Earn more in Rewards or Waiting Room.', 'info');
        return;
      }
      if (!consumeRerollToken()) return;

      pendingDryRollCommitRef.current = null;
      setDryRollRerollCtx(null);
      setHoldPause(false);
      setHoldDiceOverride(null);
      setHoldStatusOverride(null);
      setRerollUsedThisMatch(true);
      tabletopAudio.playSafeStar();
      if (currentSeat) {
        triggerSeatBubble(currentSeat.color, 'RE-ROLL!');
      }

      if (wasDryRoll) {
        // Firestore room is still in turnPhase: 'roll', diceValue: 0 — unlock immediately so player can roll right away!
        turnActionLockRef.current = false;
        showToast('Re-Roll Token used! Tap ROLL DICE to roll again.', 'success');
        return;
      }

      if (!activeRoom || turnActionLockRef.current) return;
      turnActionLockRef.current = true;
      try {
        const nowMs = Date.now();
        const cleanSeats = seats.map((s) =>
          !s.isBot && s.uid === myUid
            ? { ...s, autoPlay: false, away: false, missedTurns: 0, timedOutCurrentTurn: false, lastSeenMs: nowMs }
            : s
        );
        const payload = {
          seats: cleanSeats,
          tokens,
          turnIndex,
          diceValue: 0,
          turnPhase: 'roll' as const,
          consecutiveSixes: Math.max(0, rawDiceValue === 6 ? consecutiveSixes - 1 : consecutiveSixes),
          status: 'playing' as const,
          winnerColor: existingWinnerColor,
          winnerUid: existingWinnerUid,
          lastActionText: `${profile.displayName} used a Re-Roll Token!`,
          turnCount,
          expectedState: {
            turnCount,
            turnIndex,
            turnPhase: 'move' as const,
            diceValue: rawDiceValue,
          },
        };
        localSubmittedSigsRef.current.add(buildTurnSig({ ...payload, noMercyState }));
        await withWriteTimeout(submitMultiplayerTurn(payload));
        showToast('Re-Roll Token used! Tap ROLL DICE to roll again.', 'success');
      } catch {
        // Snapshot reconciles state cleanly
      } finally {
        turnActionLockRef.current = false;
      }
      return;
    }

    // Offline VS Computer Live Rewarded Ad Re-Roll (1 per match)
    if (isPassAndPlay || offlineMatch?.tournamentContext) return;
    triggerRewardedAd('tactical_reroll', () => {
      pendingDryRollCommitRef.current = null;
      setDryRollRerollCtx(null);
      setHoldPause(false);
      setHoldDiceOverride(null);
      setHoldStatusOverride(null);
      turnActionLockRef.current = false;
      setRerollUsedThisMatch(true);
      if (currentSeat) {
        triggerSeatBubble(currentSeat.color, 'RE-ROLL!');
      }
      setLocalGame((prev) => ({
        ...prev,
        diceValue: 0,
        turnPhase: 'roll',
        lastActionText: `${profile.displayName} activated Second Chance Re-Roll!`,
      }));
      showToast('Re-Roll granted! Roll the dice again.', 'success');
    });
  };

  const cleanLiveStatusText = (raw: string | null | undefined): string => {
    if (!raw) return '';
    return raw
      .replace(/\s*\(Bot\)\s*/gi, ' ')
      .replace(/\s+—\s+moving pawn\.{0,3}/i, ' · Moving...')
      .replace(/\s+—\s+choosing a pawn\.{0,3}/i, ' · Choosing...')
      .replace(/\s{2,}/g, ' ')
      .trim();
  };

  const renderSeatPill = (seat: RoomSeat) => {
    const seatRank = seat.finishRank;
    const isEliminatedNm = Boolean(isNoMercy && noMercyState?.eliminated?.[seat.color]);
    const seatTeam = isTeamMode ? getTeamForColor(seat.color) : null;
    const seatContendingNow = isSeatContending(seat, tokens, eliminatedColors, seats, isTeamMode);
    const seatAssistActive = Boolean(
      isTeamMode && !isEliminatedNm && isSeatFinished(seat, tokens) && seatContendingNow
    );
    const seatDone = (typeof seatRank === 'number' && !seatAssistActive) || isEliminatedNm;
    const active = !seatDone && seat.color === displayActiveColor && gameStatus === 'playing';
    const isRemoteSeatRolling =
      !seatDone &&
      remotePlayback.active &&
      remotePlayback.rolling &&
      remotePlayback.actorColor === seat.color;
    const isMe = !isPassAndPlay && !seat.isBot && seat.uid === myUid;
    const meta = PLAYER_COLOR_META[seat.color];
    const bubble = seatReaction?.color === seat.color ? seatReaction.text : null;

    const nmLives = isNoMercy && noMercyState ? noMercyState.lives?.[seat.color] || 0 : 0;
    const nmScore = isNoMercy && noMercyState ? noMercyState.scores?.[seat.color] || 0 : 0;
    const nmShields = isNoMercy && noMercyState ? noMercyState.shields?.[seat.color] || 0 : 0;
    const nmDodges = isNoMercy && noMercyState ? noMercyState.dodges?.[seat.color] || 0 : 0;
    const nmFrozen = isNoMercy && noMercyState ? noMercyState.frozenTurns?.[seat.color] || 0 : 0;
    const isCrownedLeader = Boolean(
      isNoMercy &&
        noMercyState?.variant === 'chase_leader' &&
        noMercyState?.leaderPhaseActive &&
        noMercyState?.leaderColor === seat.color
    );

    const isAutoSeat = !seatDone && isOnline && !seat.isBot && Boolean(seat.autoPlay || seat.away);
    const showGraceWarning =
      !seatDone && !isAutoSeat && isOnline && !seat.isBot && (seat.missedTurns || 0) === 1;
    const isLiveTimedTurn = Boolean(
      active && isOnline && !seat.isBot && !isAutoSeat && !isRemoteSeatRolling
    );
    const countdownLeft = isLiveTimedTurn
      ? Math.max(1, ONLINE_TURN_TIMEOUT_SECONDS - Math.max(0, turnIdleSeconds))
      : null;
    const timerRemainPct = isLiveTimedTurn
      ? Math.max(
          0,
          Math.min(
            100,
            ((ONLINE_TURN_TIMEOUT_SECONDS - Math.max(0, turnIdleSeconds)) /
              ONLINE_TURN_TIMEOUT_SECONDS) *
              100
          )
        )
      : 100;
    const isTimerUrgent = Boolean(isLiveTimedTurn && timerRemainPct <= 28);
    const timerBarColor = !isLiveTimedTurn
      ? meta.fill
      : timerRemainPct > 50
        ? '#10B981'
        : timerRemainPct > 28
          ? '#F59E0B'
          : '#E11D48';
    const timerBarGradient = !isLiveTimedTurn
      ? `linear-gradient(90deg, ${meta.dark}, ${meta.ring}, ${meta.fill}, ${meta.dark})`
      : timerRemainPct > 50
        ? 'linear-gradient(90deg, #059669, #34D399, #10B981, #059669)'
        : timerRemainPct > 28
          ? 'linear-gradient(90deg, #D97706, #FDE047, #F59E0B, #D97706)'
          : 'linear-gradient(90deg, #BE123C, #FB7185, #F43F5E, #BE123C)';
    const isMyActiveTurnCard = Boolean(active && isMe && !isAutoSeat);
    const homeCount = (tokens[seat.color] || []).filter((s) => s === 56).length;

    const rankBadgeStyle =
      seatRank === 1
        ? 'bg-gradient-to-b from-[#FEF08A] to-[#FACC15] border-[#CA8A04] text-[#854D0E]'
        : seatRank === 2
          ? 'bg-gradient-to-b from-[#F1F5F9] to-[#CBD5E1] border-[#64748B] text-[#1E293B]'
          : seatRank === 3
            ? 'bg-gradient-to-b from-[#FED7AA] to-[#FB923C] border-[#C2410C] text-[#7C2D12]'
            : 'bg-[#E2E8F0] border-[#94A3B8] text-[#334155]';

    const inactiveCardStyle =
      seatTeam === 'A'
        ? 'bg-gradient-to-b from-[#FFFDF5] to-[#FEF9E7] border-[#F59E0B]/65 shadow-[0_2px_0_rgba(217,119,6,0.22)]'
        : seatTeam === 'B'
          ? 'bg-gradient-to-b from-[#FFFFFF] to-[#EFF6FF] border-[#3B82F6]/55 shadow-[0_2px_0_rgba(37,99,235,0.2)]'
          : 'bg-gradient-to-b from-white to-[#F8FBFF] border-[#CBD5E1] shadow-[0_2px_0_rgba(148,163,184,0.35)]';

    const showLiveSeatDie = Boolean(
      active && (effectiveRollingAnim || (diceValue >= 1 && diceValue <= 6))
    );
    const seatDieLandedSix = Boolean(showLiveSeatDie && !effectiveRollingAnim && diceValue === 6);

    const hasSubRowStats = Boolean(
      (isMe && !isPassAndPlay && (profile.winStreak || 0) >= 2) ||
        (isNoMercy && noMercyState?.variant === 'battle_royale' && !isEliminatedNm) ||
        (isNoMercy && noMercyState?.variant === 'chase_leader') ||
        isCrownedLeader ||
        nmShields > 0 ||
        nmDodges > 0 ||
        nmFrozen > 0 ||
        showGraceWarning ||
        homeCount > 0 ||
        seatTeam
    );

    return (
      <div
        key={seat.uid}
        className={`relative rounded-2xl border-2 px-2 py-1 flex flex-col justify-center min-w-0 h-[52px] transition-all duration-200 ${
          isEliminatedNm
            ? 'bg-[#FFF1F2] border-[#FDA4AF] opacity-65'
            : seatDone
              ? seatRank === 1
                ? 'bg-gradient-to-r from-[#FFFDF0] to-[#FEF9C3] border-[#EAB308] shadow-[0_2.5px_0_#CA8A04]'
                : 'bg-[#F8FAFC] border-[#94A3B8]'
              : isMyActiveTurnCard
                ? 'bg-gradient-to-b from-[#FFFDF0] via-[#FEF08A] to-[#FDE047] border-[#111827] shadow-[0_3px_0_#111827]'
                : active
                  ? 'bg-gradient-to-b from-white via-[#F8FAFC] to-[#EFF6FF] border-[#111827] shadow-[0_3px_0_#111827]'
                  : isCrownedLeader
                    ? 'bg-gradient-to-b from-[#FFFBEB] to-[#FEF3C7] border-[#D97706] shadow-[0_2px_0_rgba(217,119,6,0.35)]'
                    : inactiveCardStyle
        }`}
      >
        {/* Clipped Glossy Specular Sheen Sweep on Active Turn Card */}
        {active && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[14px] overflow-hidden"
          >
            <span
              className="absolute inset-y-0 -left-1/3 w-1/2 animate-turn-card-sheen"
              style={{
                background: isMyActiveTurnCard
                  ? 'linear-gradient(90deg, transparent, rgba(255,255,255,0.72), transparent)'
                  : `linear-gradient(90deg, transparent, ${meta.ring}38, transparent)`,
              }}
            />
          </div>
        )}

        {bubble && (
          <div className="absolute -top-6 left-2 z-20 px-2.5 py-0.5 rounded-lg bg-[#111827] border border-white/25 text-white text-[10px] font-extrabold shadow-lg whitespace-nowrap animate-pop-in">
            {bubble}
          </div>
        )}

        {/* Main Row: Rock-Solid Contained Avatar + 2-Line Info Stack + Live Roll Die */}
        <div className="relative flex items-center gap-1.5 min-w-0">
          <div className="relative shrink-0">
            <PlayerAvatar
              avatarId={seat.avatarId}
              frameId={seat.avatarFrame}
              size="xs"
              alt={seat.name}
            />
            <span
              className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-[1.5px] border-white shadow-xs"
              style={{ backgroundColor: meta.fill }}
              aria-label={meta.label}
            />
          </div>

          {/* Clean Locked-Height 2-Row Content Stack — Zero Overlap, Zero Height Shift */}
          <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
            {/* Row 1: Player Name + Essential Status (hidden when Live Roll Die occupies right slot) */}
            <div className="min-w-0 flex items-center justify-between gap-1">
              <span className="text-[11.5px] sm:text-xs font-display font-extrabold truncate leading-tight text-[#111827]">
                {isMe ? 'You' : seat.name.replace(/\s*\(Bot\)\s*/gi, '')}
              </span>

              {!showLiveSeatDie && (
                <div className="flex items-center gap-1 shrink-0">
                  {isEliminatedNm ? (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border bg-[#FFE4E6] border-[#E11D48] text-[#BE123C] text-[9px] font-display font-black leading-none">
                      <Skull className="w-2.5 h-2.5" />
                      KO
                    </span>
                  ) : typeof seatRank === 'number' && !seatAssistActive ? (
                    <span
                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[9px] font-display font-black leading-none ${rankBadgeStyle}`}
                    >
                      {seatRank === 1 && <Crown className="w-2.5 h-2.5" />}
                      #{seatRank}
                    </span>
                  ) : isTimerUrgent && countdownLeft !== null ? (
                    <span className="px-1.5 py-0.5 rounded-md bg-[#E11D48] border border-[#111827] text-white text-[9px] font-mono font-black leading-none animate-pulse">
                      {countdownLeft}s
                    </span>
                  ) : isMyActiveTurnCard ? (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#111827] text-[#FEF08A] text-[8.5px] font-display font-black leading-none">
                      <Sparkles className="w-2.5 h-2.5 fill-[#FACC15] text-[#FACC15]" />
                      <span>YOU</span>
                    </span>
                  ) : seatAssistActive ? (
                    <span
                      className="px-1.5 py-0.5 rounded-md border bg-[#ECFDF5] border-[#10B981] text-[#047857] text-[8px] font-display font-black leading-none"
                      title="All 4 pawns home — assisting teammate"
                    >
                      ALLY
                    </span>
                  ) : isAutoSeat ? (
                    <span
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#FEF3C7] border border-[#D97706] text-[#92400E] text-[8px] font-display font-black leading-none"
                      title="Auto-Play active"
                    >
                      <Bot className="w-2.5 h-2.5" />
                      AUTO
                    </span>
                  ) : null}
                </div>
              )}
            </div>

            {/* Row 2: Clean Unboxed Typographic Metadata (Team · Score · Buffs) */}
            <div className="min-w-0 flex items-center gap-1.5 leading-none overflow-hidden">
              {seatTeam && (
                <span
                  className={`text-[9px] font-display font-black tracking-wide shrink-0 ${
                    seatTeam === 'A' ? 'text-[#B45309]' : 'text-[#1D4ED8]'
                  }`}
                >
                  {seatTeam === 'A' ? 'Gold' : 'Blue'}
                </span>
              )}
              {isNoMercy && noMercyState?.variant === 'battle_royale' && !isEliminatedNm && (
                <span className="inline-flex items-center gap-0.5 text-[10px] text-[#E11D48] font-mono font-black tabular-nums shrink-0">
                  <Heart className="w-2.5 h-2.5 fill-current" />
                  {nmLives}
                </span>
              )}
              {isNoMercy && noMercyState?.variant === 'chase_leader' && (
                <span className="text-[10px] font-mono font-black tabular-nums text-[#92400E] shrink-0">
                  {nmScore}p
                </span>
              )}
              {isCrownedLeader && (
                <span
                  className="inline-flex items-center text-[#D97706] shrink-0"
                  title="Current Leader"
                >
                  <Crown className="w-2.5 h-2.5 fill-[#FACC15]" />
                </span>
              )}
              {nmShields > 0 && (
                <span
                  className="inline-flex items-center gap-0.5 text-[9.5px] font-mono font-black text-[#1D4ED8] shrink-0"
                  title={`${nmShields} Iron Shield`}
                >
                  <Shield className="w-2.5 h-2.5 fill-[#BAE6FD]" />
                  {nmShields}
                </span>
              )}
              {nmDodges > 0 && (
                <span
                  className="inline-flex items-center gap-0.5 text-[9.5px] font-mono font-black text-[#0F766E] shrink-0"
                  title={`${nmDodges} Shadow Dodge`}
                >
                  <Ghost className="w-2.5 h-2.5" />
                  {nmDodges}
                </span>
              )}
              {nmFrozen > 0 && (
                <span
                  className="inline-flex items-center text-[#0284C7] shrink-0"
                  title="Frozen"
                >
                  <Snowflake className="w-2.5 h-2.5" />
                </span>
              )}
              {isMe && !isPassAndPlay && (profile.winStreak || 0) >= 2 && (
                <span
                  className="inline-flex items-center gap-0.5 text-[9.5px] font-mono font-black tabular-nums text-[#EA580C] shrink-0"
                  title={`${profile.winStreak}-win streak`}
                >
                  <Flame className="w-2.5 h-2.5 fill-current" />
                  {profile.winStreak}
                </span>
              )}
              {showGraceWarning && (
                <span
                  className="px-1 py-0.5 rounded bg-[#FFEDD5] border border-[#EA580C] text-[#C2410C] text-[8px] font-display font-black leading-none shrink-0"
                  title="1 missed turn — 1 more enables Auto-Play"
                >
                  1/2
                </span>
              )}
              {!isNoMercy && homeCount > 0 && (
                <span className="text-[9.5px] font-mono font-bold tabular-nums text-[#059669] shrink-0">
                  {homeCount}/4
                </span>
              )}
              {!hasSubRowStats && (
                <span className="text-[9.5px] font-semibold text-[#64748B] truncate">
                  {meta.label}
                </span>
              )}
            </div>
          </div>

          {/* Live 3D Seat Dice Window — Always visible when ANY player rolls or lands a face */}
          {showLiveSeatDie && (
            <div
              key={`${seat.color}-die-${effectiveRollingAnim ? 'rolling' : `${diceValue}-${turnCount}`}`}
              className={`relative shrink-0 flex items-center justify-center ${
                !effectiveRollingAnim ? 'animate-seat-die-pop' : ''
              }`}
              aria-label={
                effectiveRollingAnim
                  ? `${seat.name} rolling dice`
                  : `${seat.name} rolled ${diceValue}`
              }
            >
              {seatDieLandedSix && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-1 rounded-xl border-2 border-[#F59E0B] animate-seat-six-ring"
                />
              )}
              <TactileDieFace
                value={diceValue}
                rolling={effectiveRollingAnim}
                diceThemeId={profile.diceTheme}
                goldSixHighlight={seatDieLandedSix}
                size="xs"
              />
            </div>
          )}
        </div>

        {/* Recessed Glowing Liquid-Energy Timer Bar with Spark Head (Neatly inset inside card) */}
        {active && (
          <div
            aria-hidden="true"
            className="pointer-events-none relative mt-1 h-[4px] w-full rounded-full bg-[#0F172A]/12 shadow-inner"
          >
            <div
              className={`relative h-full rounded-full animate-timer-flow transition-[width] duration-700 ease-linear ${
                isTimerUrgent ? 'animate-timer-urgent' : ''
              }`}
              style={{
                width: `${Math.max(isLiveTimedTurn ? 4 : 100, timerRemainPct)}%`,
                backgroundImage: timerBarGradient,
                boxShadow: `0 0 6px ${timerBarColor}99`,
              }}
            >
              {/* Bright Glowing Spark Tip at the Leading Edge */}
              {isLiveTimedTurn && timerRemainPct > 3 && (
                <span
                  className="absolute -right-[3px] top-1/2 w-[6px] h-[6px] rounded-full bg-white animate-timer-spark"
                  style={{
                    boxShadow: `0 0 5px 1.5px ${timerBarColor}, 0 0 10px ${timerBarColor}`,
                  }}
                />
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderBoardFlashBanner = () => {
    if (!boardBanner) return null;
    const toneStyles: Record<BoardBanner['tone'], string> = {
      start: 'from-[#0D2E8A] via-[#1B57D8] to-[#0D2E8A] border-[#FFE047] text-[#FFE44D]',
      six: 'from-[#B45309] via-[#F59E0B] to-[#B45309] border-[#FFF3B0] text-[#FFFFFF]',
      capture: 'from-[#991B1B] via-[#DC2626] to-[#991B1B] border-[#FFE047] text-[#FFE44D]',
      home: 'from-[#047857] via-[#10B981] to-[#047857] border-[#D1FAE5] text-[#FFFFFF]',
      turn: 'from-[#0D2E8A] via-[#1E5EE6] to-[#0D2E8A] border-[#FFE047] text-[#FFE44D]',
    };

    return (
      <div
        key={boardBanner.id}
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 flex items-center justify-center px-3"
      >
        <div
          className={`animate-banner-splash w-full max-w-[92%] py-2.5 px-4 rounded-2xl bg-gradient-to-r border-y-[3px] shadow-[0_14px_34px_rgba(4,12,48,0.72)] text-center ${toneStyles[boardBanner.tone]}`}
        >
          <div className="font-display text-xl sm:text-2xl font-black tracking-wider drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]">
            {boardBanner.title}
          </div>
          {boardBanner.subtitle && (
            <div className="text-[11px] sm:text-xs font-bold text-white/95 mt-0.5">
              {boardBanner.subtitle}
            </div>
          )}
        </div>
      </div>
    );
  };

  if (!activeRoom && !offlineMatch) {
    if (activeRoomId) {
      return (
        <div className="h-full flex flex-col items-center justify-center px-6 text-center gap-3">
          <div className="w-11 h-11 rounded-2xl border-2 flex items-center justify-center animate-bounce bg-[#DBEAFE] border-[#111827] text-[#1D4ED8]">
            <Dices className="w-5 h-5" />
          </div>
          <h1 className="font-display text-xl font-extrabold text-[#111827]">
            Connecting to table {activeRoomId}...
          </h1>
          <p className="text-xs font-semibold text-[#475569]">
            {networkQuality === 'offline'
              ? 'No internet connection detected — waiting to reconnect'
              : networkQuality === 'poor'
                ? 'Weak network detected — syncing table state...'
                : 'Syncing live seats and board state'}
          </p>
          {networkQuality !== 'good' && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border-2 text-[11px] font-display font-extrabold ${
                networkQuality === 'offline'
                  ? 'bg-[#FEE2E2] border-[#DC2626] text-[#B91C1C]'
                  : 'bg-[#FEF3C7] border-[#D97706] text-[#B45309]'
              }`}
            >
              {networkQuality === 'offline' ? (
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <WifiLow className="w-3.5 h-3.5 shrink-0 animate-pulse" />
              )}
              <span>{networkQuality === 'offline' ? 'Offline' : 'Poor Network'}</span>
            </span>
          )}
          <button
            type="button"
            onClick={cancelRoomConnection}
            className="mt-2 min-h-[44px] px-5 py-2.5 rounded-2xl font-display font-extrabold text-xs cursor-pointer game-btn-white"
          >
            Cancel &amp; Back Home
          </button>
        </div>
      );
    }
    return (
      <div className="h-full flex flex-col items-center justify-center px-6 text-center">
        <h1 className="font-display text-2xl font-extrabold text-[#111827]">
          No Active Table
        </h1>
        <button
          type="button"
          onClick={() => setActiveTab('lobby')}
          className="mt-5 min-h-[44px] px-6 py-3 rounded-2xl font-display font-extrabold text-sm cursor-pointer game-btn-blue"
        >
          Back to Home
        </button>
      </div>
    );
  }

  if (isOnline && activeRoom && activeRoom.status === 'waiting') {
    const isHost = activeRoom.hostUid === myUid;
    const seatOrderColors: PlayerColor[] =
      activeRoom.maxPlayers === 2
        ? ['red', 'yellow']
        : activeRoom.maxPlayers === 3
          ? ['red', 'green', 'yellow']
          : ['red', 'green', 'blue', 'yellow'];
    const seatTintMap: Record<
      PlayerColor,
      { bg: string; pillBg: string; pillText: string; readyText: string; badgeBg: string; badgeText: string }
    > = {
      red: {
        bg: 'bg-gradient-to-b from-[#FFF1F5] to-[#FECDD3]',
        pillBg: 'bg-gradient-to-b from-[#F43F5E] to-[#BE123C]',
        pillText: 'text-white',
        readyText: 'text-[#BE123C]',
        badgeBg: 'bg-gradient-to-b from-[#F43F5E] to-[#BE123C]',
        badgeText: 'text-white',
      },
      green: {
        bg: 'bg-gradient-to-b from-[#F0FDF4] to-[#BBF7D0]',
        pillBg: 'bg-gradient-to-b from-[#1EA84C] to-[#166534]',
        pillText: 'text-white',
        readyText: 'text-[#15803D]',
        badgeBg: 'bg-gradient-to-b from-[#1EA84C] to-[#166534]',
        badgeText: 'text-white',
      },
      blue: {
        bg: 'bg-gradient-to-b from-[#EFF6FF] to-[#BFDBFE]',
        pillBg: 'bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8]',
        pillText: 'text-white',
        readyText: 'text-[#1D4ED8]',
        badgeBg: 'bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8]',
        badgeText: 'text-white',
      },
      yellow: {
        bg: 'bg-gradient-to-b from-[#FFFCE0] to-[#FDE68A]',
        pillBg: 'bg-gradient-to-b from-[#FFF066] to-[#F59E0B]',
        pillText: 'text-[#111827]',
        readyText: 'text-[#B45309]',
        badgeBg: 'bg-gradient-to-b from-[#FFF066] to-[#F59E0B]',
        badgeText: 'text-[#111827]',
      },
    };

    const acceptedFriends = friendships.filter((f) => f.status === 'accepted');
    const seatedUids = new Set(activeRoom.seats.map((s) => s.uid));
    const availableBoardThemes = BOARD_THEMES.filter(
      (b) => b.priceCoins === 0 || wallet.unlockedCosmetics.includes(b.id)
    );
    const getInitialsLocal = (name: string) => {
      const clean = name.replace(/\s*\(Bot\)\s*/gi, ' ').trim();
      const parts = clean.split(/\s+/).filter(Boolean);
      if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
      return clean.slice(0, 2).toUpperCase() || 'PL';
    };
    const isNoMercyRoom = Boolean(activeRoom.noMercy?.enabled);
    const activeVariantId = activeRoom.noMercy?.variant || 'classic_chaos';

    const nmHeaderLabel =
      activeVariantId === 'custom_draft'
        ? 'POWER DRAFT'
        : activeVariantId === 'battle_royale'
          ? 'ROYALE · 4 LIVES'
          : activeVariantId === 'chase_leader'
            ? 'CHASE LEADER'
            : 'CLASSIC NO MERCY';

    const handleAddSlotBot = async (preferredColor: PlayerColor) => {
      if (!isHost || waitingBotLoadingSlot) return;
      setWaitingBotLoadingSlot(preferredColor);
      try {
        await addWaitingRoomBot(preferredColor);
      } finally {
        setWaitingBotLoadingSlot(null);
      }
    };

    const handleSwitchWaitingTeamSeat = async (targetColor: PlayerColor) => {
      if (switchingTeamColor || startingMatch) return;
      setSwitchingTeamColor(targetColor);
      try {
        await switchWaitingRoomTeam(targetColor);
      } finally {
        setSwitchingTeamColor(null);
      }
    };

    const isWaitingTeamRoom = Boolean(activeRoom.teamMode);

    const nmHeaderPillStyle =
      activeVariantId === 'custom_draft'
        ? 'bg-[#DBEAFE] border-[#111827] text-[#1D4ED8]'
        : activeVariantId === 'battle_royale'
          ? 'bg-[#FFE4E6] border-[#111827] text-[#BE123C]'
          : activeVariantId === 'chase_leader'
            ? 'bg-[#DCFCE7] border-[#111827] text-[#047857]'
            : 'bg-[#FEF08A] border-[#111827] text-[#111827]';

    const waitingCtaClass = isNoMercyRoom
      ? activeVariantId === 'custom_draft'
        ? 'game-btn-blue'
        : activeVariantId === 'battle_royale'
          ? 'game-btn-red'
          : activeVariantId === 'chase_leader'
            ? 'game-btn-green'
            : 'game-btn-crimson'
      : 'game-btn-blue';

    const waitingModeStartLabel = isWaitingTeamRoom
      ? isNoMercyRoom
        ? 'Start 2v2 Arena'
        : 'Start 2v2 Match'
      : isNoMercyRoom
        ? activeVariantId === 'custom_draft'
          ? 'Start Draft Match'
          : activeVariantId === 'battle_royale'
            ? 'Start Royale Match'
            : activeVariantId === 'chase_leader'
              ? 'Start Chase Match'
              : 'Start Classic Match'
        : activeRoom.mode === 'quick'
          ? 'Start Quick Match'
          : 'Start Classic Match';

    const waitingSeatCount = activeRoom.seats.length;
    const waitingOpenSeatsCount = Math.max(0, activeRoom.maxPlayers - waitingSeatCount);
    const isWaitingAutoSearching =
      activeRoom.visibility === 'public' &&
      !autoFillPaused &&
      waitingOpenSeatsCount > 0 &&
      !startingMatch;

    const handleLaunchWaitingOfflineFallback = async () => {
      const targetMode = activeRoom.mode;
      const targetPlayers = activeRoom.teamMode ? 4 : activeRoom.maxPlayers;
      const targetNoMercy = activeRoom.noMercy;
      const targetTeamMode = Boolean(activeRoom.teamMode);
      await exitActiveRoom();
      launchOfflinePractice({
        mode: targetMode,
        playerCount: targetPlayers,
        difficulty: 'tactical',
        ...(targetTeamMode ? { teamMode: true } : {}),
        ...(targetNoMercy?.enabled ? { noMercy: targetNoMercy } : {}),
      });
    };

    return (
      <div className="h-full w-full flex flex-col overflow-hidden">
        {/* Top Adaptive Banner Safe Zone — visible without crowding controls */}
        <AdaptiveBannerAd position="top" />

        {/* Waiting Room Header */}
        <header className="shrink-0 h-11 px-2.5 sm:px-6 flex items-center justify-between gap-2 bg-white/95 border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => handleLeaveMatch(true)}
            className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-display font-extrabold cursor-pointer bg-white border border-[#CBD5E1] hover:border-[#111827] text-[#111827] hover:bg-[#F1F5F9] shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Leave</span>
          </button>

          {isNoMercyRoom ? (
            <div
              className={`min-w-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border-2 text-[10px] font-display font-black uppercase tracking-wide shadow-[0_2px_0_#111827] ${nmHeaderPillStyle}`}
            >
              {activeVariantId === 'custom_draft' ? (
                <SlidersHorizontal className="w-3 h-3 shrink-0" />
              ) : (
                <Zap className="w-3 h-3 shrink-0" />
              )}
              <span className="truncate">{nmHeaderLabel}</span>
            </div>
          ) : (
            <div className="min-w-0 text-xs font-display font-bold text-[#334155] truncate text-center">
              {activeRoom.visibility === 'public' ? 'Public Table' : 'Private Table'} ·{' '}
              <span className="font-mono font-extrabold text-[#1D4ED8]">{activeRoom.entryStake}c</span>
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            {isNoMercyRoom && (
              <button
                type="button"
                onClick={() => setWaitingExtrasOpen(true)}
                className="lg:hidden relative min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border-2 border-[#CBD5E1] hover:border-[#111827] text-[11px] font-display font-extrabold text-[#111827] cursor-pointer"
                aria-label="Open Room Chat and Board Setup"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>Chat</span>
                {unreadChat > 0 && (
                  <span className="w-4 h-4 rounded-full bg-[#E11D48] text-white text-[9px] font-black flex items-center justify-center">
                    {unreadChat}
                  </span>
                )}
              </button>
            )}
            {networkQuality !== 'good' && (
              <button
                type="button"
                onClick={handleManualSync}
                disabled={manualSyncBusy}
                title={
                  networkQuality === 'offline'
                    ? 'Offline — tap to reconnect and sync table'
                    : 'Poor network — tap to sync table now'
                }
                aria-label={
                  networkQuality === 'offline'
                    ? 'Offline — tap to reconnect'
                    : 'Poor network — tap to sync table'
                }
                className={`min-h-[34px] px-2 py-1 rounded-xl border-2 inline-flex items-center gap-1 text-[10px] font-display font-extrabold shrink-0 cursor-pointer active:scale-95 transition-transform disabled:opacity-70 ${
                  networkQuality === 'offline'
                    ? 'bg-[#FEE2E2] border-[#DC2626] text-[#B91C1C]'
                    : 'bg-[#FEF3C7] border-[#D97706] text-[#B45309]'
                }`}
              >
                {manualSyncBusy ? (
                  <RotateCcw className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : networkQuality === 'offline' ? (
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <WifiLow className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                )}
                <span className="hidden sm:inline">
                  {manualSyncBusy
                    ? 'Syncing'
                    : networkQuality === 'offline'
                      ? 'Offline'
                      : 'Weak Net'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleSoundMuted}
              className="min-h-[38px] min-w-[38px] p-1.5 rounded-xl cursor-pointer flex items-center justify-center bg-white border-2 border-[#CBD5E1] hover:border-[#111827] text-[#111827]"
              aria-label={soundMuted ? 'Unmute' : 'Mute'}
            >
              {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        {/* Main Scrollable Waiting Room Content */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar max-w-[980px] w-full mx-auto px-3 sm:px-6 py-2.5 pb-4">
          <div
            className={`grid grid-cols-1 lg:grid-cols-5 gap-3 sm:gap-4 ${
              isNoMercyRoom ? 'lg:items-stretch' : 'items-start'
            }`}
          >
            {/* Left / Primary Column */}
            <div className="lg:col-span-3 space-y-3 min-h-0">
              {isNoMercyRoom ? (
                <NoMercyWaitingRoom
                  activeRoom={activeRoom}
                  myUid={myUid}
                  profile={profile}
                  isHost={isHost}
                  startingMatch={startingMatch}
                  copiedCode={copiedCode}
                  autoFillSeconds={autoFillSeconds}
                  autoFillPaused={autoFillPaused}
                  publicMatchWaitSeconds={PUBLIC_MATCH_WAIT_SECONDS}
                  waitingBotLoadingSlot={waitingBotLoadingSlot}
                  switchingTeamColor={switchingTeamColor}
                  pendingBonusPowerId={pendingNoMercyBonusPower}
                  onClaimStarterPowerAd={() =>
                    claimNoMercyStarterPowerAd({
                      enabledPowers: activeRoom.noMercy?.enabledPowers,
                      room: activeRoom,
                    })
                  }
                  onCopyCode={handleCopyCode}
                  onWhatsAppShare={handleWhatsAppShareRoom}
                  onNativeShare={handleNativeShareRoom}
                  onOpenInviteModal={() => setInviteModalOpen(true)}
                  onAddSlotBot={(slotColor) => void handleAddSlotBot(slotColor)}
                  onRemoveBot={(uid) => void removeWaitingRoomBot(uid)}
                  onSwitchTeamSeat={(targetColor) => void handleSwitchWaitingTeamSeat(targetColor)}
                  onUpdateNoMercyConfig={(next) => void updateWaitingRoomNoMercyConfig(next)}
                  onToggleAutoFillPause={() => {
                    setStartError(null);
                    setAutoFillPaused((p) => {
                      const next = !p;
                      if (!next) {
                        autoFillFiredRef.current = false;
                        if (autoFillSeconds === 0) {
                          setAutoFillSeconds(PUBLIC_MATCH_WAIT_SECONDS);
                        }
                      }
                      return next;
                    });
                  }}
                  onShowToast={showToast}
                />
              ) : (
                <>
                  {/* CLASSIC LUDO WAITING ROOM — Compact High-Visibility Layout */}
                  <div className="rounded-2xl border-2 border-[#111827] shadow-[0_3px_0_#111827] bg-gradient-to-r from-[#EFF8FF] via-white to-[#FEF9C3] p-2.5 space-y-2">
                    {/* Row 1: Compact Code Copy + Mode + Share Buttons */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          onClick={handleCopyCode}
                          title="Copy room code"
                          className="min-h-[36px] px-2.5 py-1 rounded-xl bg-white hover:bg-[#FEF08A] border-2 border-[#111827] font-mono text-sm sm:text-base font-black tracking-[0.08em] text-[#111827] inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span>{activeRoom.roomCode}</span>
                          {copiedCode ? (
                            <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                          )}
                        </button>
                        {isWaitingTeamRoom ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] border border-[#D97706] text-[#92400E] text-[10px] font-display font-black uppercase tracking-wide shrink-0">
                            <Users className="w-3 h-3" />
                            <span>2v2</span>
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-[#475569] capitalize truncate">
                            {activeRoom.maxPlayers}P · {activeRoom.mode}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={handleWhatsAppShareRoom}
                          aria-label="Share on WhatsApp"
                          className="min-h-[34px] px-2.5 py-1 rounded-xl game-btn-green font-display font-extrabold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden sm:inline">WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleNativeShareRoom}
                          aria-label="Share room code"
                          className="min-h-[34px] px-2.5 py-1 rounded-xl game-btn-blue font-display font-extrabold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Share2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden sm:inline">Share</span>
                        </button>
                      </div>
                    </div>

                    {/* Row 2: Embedded Live Matchmaking Strip */}
                    {activeRoom.visibility === 'public' && (
                      <div className="rounded-xl border border-[#111827]/15 bg-white/95 px-2.5 py-1.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {startingMatch || isWaitingAutoSearching ? (
                              <Loader2 className="w-3.5 h-3.5 text-[#1D4ED8] animate-spin shrink-0" />
                            ) : autoFillPaused ? (
                              <Pause className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                            ) : (
                              <Bot className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                            )}
                            <span className="font-display text-[11px] font-extrabold truncate text-[#111827]">
                              {startingMatch
                                ? 'Starting match...'
                                : activeRoom.seats.length >= activeRoom.maxPlayers
                                  ? 'Table full! Starting match...'
                                  : isHost
                                    ? autoFillPaused
                                      ? 'Auto-fill paused · Waiting for players'
                                      : `Finding players · Bots join in ${autoFillSeconds}s`
                                    : 'Public Match · Starting once full or after 30s'}
                            </span>
                          </div>

                          {isHost && activeRoom.seats.length < activeRoom.maxPlayers && (
                            <button
                              type="button"
                              onClick={() => {
                                setStartError(null);
                                setAutoFillPaused((p) => {
                                  const next = !p;
                                  if (!next) {
                                    autoFillFiredRef.current = false;
                                    if (autoFillSeconds === 0) {
                                      setAutoFillSeconds(PUBLIC_MATCH_WAIT_SECONDS);
                                    }
                                  }
                                  return next;
                                });
                              }}
                              className="min-h-[28px] px-2 py-0.5 rounded-lg border border-[#111827] bg-[#EFF6FF] hover:bg-[#FEF9C3] text-[#111827] text-[10px] font-display font-extrabold cursor-pointer shrink-0 inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <Clock className="w-2.5 h-2.5 text-[#1D4ED8]" />
                              <span>{autoFillPaused ? 'Resume' : 'Pause'}</span>
                            </button>
                          )}
                        </div>

                        {isHost && !autoFillPaused && activeRoom.seats.length < activeRoom.maxPlayers && (
                          <div className="h-1.5 rounded-full overflow-hidden bg-[#E2E8F0]">
                            <div
                              className="h-full transition-all duration-700 bg-gradient-to-r from-[#2563EB] to-[#10B981]"
                              style={{
                                width: `${Math.min(
                                  100,
                                  ((PUBLIC_MATCH_WAIT_SECONDS - autoFillSeconds) / PUBLIC_MATCH_WAIT_SECONDS) *
                                    100
                                )}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Prime Above-the-Fold Opt-In Rewarded Ad Boost (Clearly separated from bottom Start CTA for AdMob/Store compliance) */}
                  <div className="rounded-2xl border-2 px-2.5 py-2 space-y-2 sm:space-y-0 sm:flex sm:items-center sm:justify-between gap-2 bg-gradient-to-r from-[#FFFBEB] via-[#FEF3C7] to-[#ECFDF5] border-[#111827] shadow-[0_2px_0_#111827]">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-b from-[#FFF066] to-[#F59E0B] border-2 border-[#111827] flex items-center justify-center text-[#111827] shrink-0">
                        <Coins className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-xs font-black truncate text-[#111827] leading-tight">
                          Gear up · Re-Rolls: {rerollTokensHeld}/{MAX_REROLL_TOKENS}
                        </div>
                        <div className="text-[10px] font-semibold truncate text-[#475569] leading-snug">
                          Optional short ad for +1 Re-Roll or +250 Coins
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={rerollTokensHeld >= MAX_REROLL_TOKENS}
                        onClick={() =>
                          triggerRewardedAd('reroll_token', () => {
                            showToast('+1 Online Re-Roll Token ready for your match!', 'success');
                          })
                        }
                        className={`min-h-[36px] px-2.5 py-1 rounded-xl font-display font-extrabold text-[11px] whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                          rerollTokensHeld >= MAX_REROLL_TOKENS
                            ? 'bg-[#F1F5F9] text-[#64748B] border-2 border-[#CBD5E1] cursor-default'
                            : 'game-btn-blue cursor-pointer'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3 shrink-0" />
                        <span>{rerollTokensHeld >= MAX_REROLL_TOKENS ? '3/3 Full' : '+1 Re-Roll (Ad)'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerRewardedAd('daily_bonus_coins', () => {
                            showToast('+250 Waiting Room Bonus Coins credited!', 'success');
                          })
                        }
                        className="min-h-[36px] px-2.5 py-1 rounded-xl font-display font-extrabold text-[11px] game-btn-gold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1"
                      >
                        <span>+250 Coins (Ad)</span>
                      </button>
                    </div>
                  </div>

                  {/* Table Seats — 2v2 Diagonal Team Squads or Uniform 2x2 FFA Seats */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <h2 className="font-display text-xs sm:text-sm font-extrabold text-[#111827]">
                        {isWaitingTeamRoom ? '2v2 Team Squads' : 'Table seats'}
                      </h2>
                      <span className="font-mono text-[11px] font-bold text-[#475569] tabular-nums">
                        {activeRoom.seats.length} / {activeRoom.maxPlayers} joined
                      </span>
                    </div>

                    {isWaitingTeamRoom ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {(
                            [
                              {
                                id: 'A' as const,
                                title: 'Team Gold',
                                subtitle: 'Red + Yellow',
                                colors: ['red', 'yellow'] as PlayerColor[],
                                cardCls: 'bg-[#FFFBEB] border-[#D97706]',
                                badgeCls: 'bg-[#FEF3C7] border-[#D97706] text-[#92400E]',
                              },
                              {
                                id: 'B' as const,
                                title: 'Team Blue',
                                subtitle: 'Green + Blue',
                                colors: ['green', 'blue'] as PlayerColor[],
                                cardCls: 'bg-[#EFF6FF] border-[#2563EB]',
                                badgeCls: 'bg-[#DBEAFE] border-[#2563EB] text-[#1E40AF]',
                              },
                            ] as const
                          ).map((squad) => (
                            <div
                              key={squad.id}
                              className={`rounded-2xl border-2 p-2 space-y-2 ${squad.cardCls}`}
                            >
                              <div className="flex items-center justify-between gap-2 px-1">
                                <span
                                  className={`px-2 py-0.5 rounded-lg border text-[10px] font-display font-black uppercase tracking-wide ${squad.badgeCls}`}
                                >
                                  {squad.title}
                                </span>
                                <span className="text-[10px] font-bold text-[#475569]">
                                  {squad.subtitle}
                                </span>
                              </div>
                              <div className="space-y-1.5">
                                {squad.colors.map((slotColor) => {
                                  const seat = activeRoom.seats.find((s) => s.color === slotColor);
                                  const tint = seatTintMap[slotColor];
                                  const colorLabel = PLAYER_COLOR_META[slotColor].label;
                                  const myCurrentSeat = activeRoom.seats.find((s) => s.uid === myUid);
                                  const canSwitchHere = Boolean(
                                    !seat && myCurrentSeat && myCurrentSeat.color !== slotColor
                                  );

                                  if (!seat) {
                                    return (
                                      <div
                                        key={`team-open-${slotColor}`}
                                        className="min-h-[76px] rounded-xl border-2 border-dashed border-[#60A5FA] bg-white/95 p-2 flex flex-col justify-between gap-1.5"
                                      >
                                        <div className="flex items-center justify-between gap-1.5">
                                          <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-display font-extrabold ${tint.pillBg} ${tint.pillText} border border-[#111827]/20`}
                                          >
                                            {colorLabel}
                                          </span>
                                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2563EB] truncate">
                                            {isWaitingAutoSearching && (
                                              <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" />
                                            )}
                                            <span>{isWaitingAutoSearching ? 'Searching...' : 'Open Seat'}</span>
                                          </span>
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                          {canSwitchHere && (
                                            <button
                                              type="button"
                                              disabled={Boolean(switchingTeamColor)}
                                              onClick={() => void handleSwitchWaitingTeamSeat(slotColor)}
                                              className="min-h-[36px] flex-1 px-2 py-1 rounded-xl game-btn-gold text-[11px] font-display font-extrabold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                            >
                                              {switchingTeamColor === slotColor ? 'Moving...' : 'Join Seat'}
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => setInviteModalOpen(true)}
                                            className="min-h-[36px] px-2.5 py-1 rounded-xl game-btn-white text-[11px] font-display font-extrabold cursor-pointer whitespace-nowrap"
                                          >
                                            Invite
                                          </button>
                                          {isHost && (
                                            <button
                                              type="button"
                                              disabled={waitingBotLoadingSlot === slotColor}
                                              onClick={() => handleAddSlotBot(slotColor)}
                                              className={`min-h-[36px] px-2.5 py-1 rounded-xl text-[11px] font-display font-extrabold cursor-pointer disabled:opacity-50 whitespace-nowrap ${tint.pillBg} ${tint.pillText}`}
                                            >
                                              {waitingBotLoadingSlot === slotColor ? '...' : '+ Bot'}
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  }

                                  const isSeatHost = seat.uid === activeRoom.hostUid;
                                  const isSeatMe = seat.uid === myUid;
                                  return (
                                    <div
                                      key={seat.uid}
                                      className={`min-h-[76px] rounded-xl border-2 p-2 flex flex-col justify-between gap-1.5 ${tint.bg} border-[#111827] shadow-[0_2px_0_#111827]`}
                                    >
                                      <div className="flex items-center justify-between gap-1.5">
                                        <span
                                          className={`px-2 py-0.5 rounded-full text-[10px] font-display font-extrabold ${tint.pillBg} ${tint.pillText}`}
                                        >
                                          {colorLabel}
                                        </span>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <span className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${tint.readyText}`}>
                                            <Check className="w-3 h-3" />
                                            Ready
                                          </span>
                                          {isHost && seat.isBot && (
                                            <button
                                              type="button"
                                              onClick={() => void removeWaitingRoomBot(seat.uid)}
                                              aria-label={`Remove ${seat.name}`}
                                              className="w-6 h-6 rounded-full bg-white/80 hover:bg-rose-600 text-[#111827] hover:text-white border border-[#111827]/20 flex items-center justify-center cursor-pointer"
                                            >
                                              <X className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                                        <div className="flex items-center gap-2 min-w-0">
                                          <div
                                            className={`w-7 h-7 rounded-full border-2 border-[#111827] ${tint.badgeBg} ${tint.badgeText} font-display font-black text-[10px] flex items-center justify-center shrink-0`}
                                          >
                                            {getInitialsLocal(seat.name)}
                                          </div>
                                          <div className="min-w-0">
                                            <div className="font-display text-xs font-extrabold truncate leading-tight text-[#111827]">
                                              {seat.name}
                                            </div>
                                            <div className="text-[10px] font-semibold truncate text-[#475569] leading-tight">
                                              {isSeatHost
                                                ? isSeatMe
                                                  ? 'You · Host'
                                                  : 'Host'
                                                : isSeatMe
                                                  ? 'You'
                                                  : seat.isBot
                                                    ? 'Bot'
                                                    : 'Teammate'}
                                            </div>
                                          </div>
                                        </div>
                                        {!isSeatMe && !seat.isBot && (
                                          <FriendActionButton
                                            target={{
                                              uid: seat.uid,
                                              displayName: seat.name,
                                              avatarId: seat.avatarId,
                                            }}
                                            compact
                                          />
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] px-2.5 py-1.5 text-[11px] font-semibold text-[#334155]">
                          Diagonal allies never capture each other. Finish your 4 pawns to roll for your partner — first team with all 8 pawns home wins!
                        </div>
                      </>
                    ) : (
                      <div className="grid grid-cols-2 auto-rows-fr gap-2">
                        {seatOrderColors.map((slotColor, idx) => {
                          const seat =
                            activeRoom.seats.find((s) => s.color === slotColor) ||
                            activeRoom.seats[idx];
                          const tint = seatTintMap[seat ? seat.color : slotColor];
                          const colorLabel = PLAYER_COLOR_META[seat ? seat.color : slotColor].label;

                          if (!seat) {
                            return (
                              <div
                                key={`open-${slotColor}-${idx}`}
                                className="h-full min-h-[78px] rounded-2xl border-2 border-dashed border-[#60A5FA] bg-white/95 p-2 flex flex-col justify-between gap-1.5 shadow-xs"
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-display font-extrabold ${tint.pillBg} ${tint.pillText} border border-[#111827]/20`}
                                  >
                                    {colorLabel}
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2563EB] truncate">
                                    {isWaitingAutoSearching && (
                                      <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" />
                                    )}
                                    <span>{isWaitingAutoSearching ? 'Searching...' : 'Open'}</span>
                                  </span>
                                </div>

                                <div className={`grid gap-1.5 ${isHost ? 'grid-cols-2' : 'grid-cols-1'}`}>
                                  <button
                                    type="button"
                                    onClick={() => setInviteModalOpen(true)}
                                    className="min-h-[34px] px-2 py-1 rounded-xl game-btn-white text-[11px] font-display font-extrabold cursor-pointer whitespace-nowrap"
                                  >
                                    Invite
                                  </button>
                                  {isHost && (
                                    <button
                                      type="button"
                                      disabled={waitingBotLoadingSlot === slotColor}
                                      onClick={() => handleAddSlotBot(slotColor)}
                                      className={`min-h-[34px] px-2 py-1 rounded-xl text-[11px] font-display font-extrabold cursor-pointer disabled:opacity-50 whitespace-nowrap ${tint.pillBg} ${tint.pillText}`}
                                    >
                                      {waitingBotLoadingSlot === slotColor ? '...' : '+ Bot'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          }

                          const isSeatHost = seat.uid === activeRoom.hostUid;
                          const isSeatMe = seat.uid === myUid;
                          return (
                            <div
                              key={seat.uid}
                              className={`h-full min-h-[78px] rounded-2xl border-2 p-2 flex flex-col justify-between gap-1.5 ${tint.bg} border-[#111827] shadow-[0_2px_0_#111827]`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-display font-extrabold ${tint.pillBg} ${tint.pillText}`}
                                >
                                  {colorLabel}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${tint.readyText}`}>
                                    <Check className="w-3 h-3" />
                                    Ready
                                  </span>
                                  {isHost && seat.isBot && (
                                    <button
                                      type="button"
                                      onClick={() => void removeWaitingRoomBot(seat.uid)}
                                      aria-label={`Remove ${seat.name}`}
                                      className="w-5 h-5 rounded-full bg-white/80 hover:bg-rose-600 text-[#111827] hover:text-white border border-[#111827]/20 flex items-center justify-center cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-1.5 min-w-0">
                                <div className="flex items-center gap-2 min-w-0">
                                  <div
                                    className={`w-7 h-7 rounded-full border-2 border-[#111827] ${tint.badgeBg} ${tint.badgeText} font-display font-black text-[10px] flex items-center justify-center shrink-0`}
                                  >
                                    {getInitialsLocal(seat.name)}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-display text-xs font-extrabold truncate leading-tight text-[#111827]">
                                      {seat.name}
                                    </div>
                                    <div className="text-[10px] font-semibold truncate text-[#475569] leading-tight">
                                      {isSeatHost
                                        ? 'Host'
                                        : isSeatMe
                                          ? 'You'
                                          : seat.isBot
                                            ? 'Bot'
                                            : 'Player'}
                                    </div>
                                  </div>
                                </div>
                                {!isSeatMe && !seat.isBot && (
                                  <FriendActionButton
                                    target={{
                                      uid: seat.uid,
                                      displayName: seat.name,
                                      avatarId: seat.avatarId,
                                    }}
                                    compact
                                  />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 pt-0.5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-sm font-extrabold text-[#111827]">
                          Board edition
                        </h2>
                        <span className="text-[11px] font-semibold text-[#64748B]">
                          Frame, track &amp; stars
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {availableBoardThemes.slice(0, 4).map((theme) => {
                          const selected = profile.boardTheme === theme.id;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() =>
                                saveCustomization({
                                  displayName: profile.displayName,
                                  avatarId: profile.avatarId,
                                  avatarFrame: profile.avatarFrame,
                                  boardTheme: theme.id,
                                  diceTheme: profile.diceTheme,
                                })
                              }
                              className={`px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-white border-2 border-[#111827] shadow-[0_2px_0_#111827]'
                                  : 'bg-white/85 border border-[#CBD5E1] hover:border-[#111827]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-6 h-6 rounded-lg p-[2px] border border-[#111827]/40 shrink-0 flex items-center justify-center"
                                  style={{ background: theme.outerBezelGradient }}
                                >
                                  <span
                                    className="w-full h-full rounded-[3px] border"
                                    style={{
                                      backgroundColor: theme.tileBg,
                                      borderColor: theme.frameBg,
                                    }}
                                  />
                                </span>
                                <span className="font-display text-xs font-extrabold truncate text-[#111827]">
                                  {theme.name}
                                </span>
                              </div>
                              <span
                                className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                  selected ? 'border-[#1D4ED8]' : 'border-[#94A3B8]'
                                }`}
                              >
                                {selected && <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8]" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-sm font-extrabold text-[#111827]">
                          Table backdrop
                        </h2>
                        <span className="text-[11px] font-semibold text-[#64748B]">
                          {activeBackdropTheme.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                        {BACKDROP_THEMES.map((bg) => {
                          const activeBg = backdropThemeId === bg.id;
                          return (
                            <button
                              key={bg.id}
                              type="button"
                              onClick={() => setBackdropThemeId(bg.id)}
                              className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 shrink-0 cursor-pointer transition-all ${
                                activeBg
                                  ? 'bg-white border-2 border-[#111827] shadow-[0_2px_0_#111827]'
                                  : 'bg-white/85 border border-[#CBD5E1] hover:border-[#111827]'
                              }`}
                            >
                              <span
                                className="w-4 h-4 rounded-full border border-[#111827]/30 shrink-0"
                                style={{
                                  background: `linear-gradient(135deg, ${bg.swatchColors[0]} 0%, ${bg.swatchColors[1]} 52%, ${bg.swatchColors[2]} 100%)`,
                                }}
                              />
                              <span className="font-display text-[11px] font-extrabold whitespace-nowrap text-[#111827]">
                                {bg.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Right Column: Room Chat (+ Compact Board/Boost on Desktop No Mercy) */}
            <div
              className={`lg:col-span-2 flex flex-col gap-3 ${
                isNoMercyRoom ? 'hidden lg:flex' : ''
              }`}
            >
              {isNoMercyRoom && (
                <div className="studio-card rounded-2xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-extrabold text-[#111827]">
                      Arena Boost &amp; Board
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={rerollTokensHeld >= MAX_REROLL_TOKENS}
                        onClick={() =>
                          triggerRewardedAd('reroll_token', () => {
                            showToast('+1 Online Re-Roll Token ready!', 'success');
                          })
                        }
                        className="px-2 py-1 rounded-lg game-btn-blue disabled:opacity-45 text-[10px] font-display font-extrabold cursor-pointer"
                      >
                        {rerollTokensHeld >= MAX_REROLL_TOKENS ? '3/3 Rolls' : '+1 Roll Ad'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerRewardedAd('daily_bonus_coins', () => {
                            showToast('+250 Coins credited!', 'success');
                          })
                        }
                        className="px-2 py-1 rounded-lg game-btn-gold text-[10px] font-display font-extrabold cursor-pointer"
                      >
                        +250c Ad
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {availableBoardThemes.slice(0, 4).map((theme) => {
                      const selected = profile.boardTheme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() =>
                            saveCustomization({
                              displayName: profile.displayName,
                              avatarId: profile.avatarId,
                              avatarFrame: profile.avatarFrame,
                              boardTheme: theme.id,
                              diceTheme: profile.diceTheme,
                            })
                          }
                          className={`px-2 py-1.5 rounded-xl flex items-center gap-1.5 text-left cursor-pointer ${
                            selected
                              ? 'bg-[#FEF9C3] border-2 border-[#111827] text-[#111827] shadow-[0_2px_0_#111827]'
                              : 'bg-[#F8FAFC] border border-[#CBD5E1] text-[#334155] hover:border-[#111827]'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-sm shrink-0 border border-[#111827]/25"
                            style={{ background: theme.outerBezelGradient }}
                          />
                          <span className="font-display text-[11px] font-extrabold truncate">
                            {theme.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div
                className={`studio-card rounded-3xl p-4 flex flex-col ${
                  isNoMercyRoom ? 'flex-1 min-h-[260px]' : 'h-[310px] lg:h-[430px]'
                }`}
              >
                <div className="flex items-center gap-2 pb-2.5 border-b border-[#E2E8F0]">
                  <MessageSquare className="w-4 h-4 text-[#1D4ED8]" />
                  <h2 className="font-display text-sm font-extrabold text-[#111827]">
                    Room Chat
                  </h2>
                </div>
                <div ref={chatScrollRef} className="flex-1 overflow-y-auto no-scrollbar py-2.5 space-y-2">
                  {roomMessages.length === 0 ? (
                    <p className="text-xs py-6 text-center text-[#64748B]">
                      Chat while friends join room {activeRoom.roomCode}!
                    </p>
                  ) : (
                    roomMessages.map((msg) => (
                      <div key={msg.id} className="text-xs leading-relaxed">
                        <span
                          className="font-extrabold"
                          style={{ color: PLAYER_COLOR_META[msg.senderColor].dark }}
                        >
                          {msg.senderName}
                        </span>
                        <span className="text-[#94A3B8] mx-1">:</span>
                        {renderChatMessageBody(msg)}
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendChat} className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    maxLength={160}
                    placeholder="Say hi..."
                    className="flex-1 rounded-xl px-3 py-2 text-xs focus:outline-none bg-[#F8FAFC] border-2 border-[#CBD5E1] focus:border-[#111827] text-[#111827] placeholder:text-[#94A3B8]"
                  />
                  <button
                    type="submit"
                    className="p-2.5 rounded-xl cursor-pointer game-btn-blue"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>

        {/* Fixed Bottom Match-Start CTA Dock (Pinned across all layouts & game modes for thumb access) */}
        <div className="shrink-0 z-20 bg-white/95 backdrop-blur-md border-t-2 border-[#111827]/15 shadow-[0_-6px_18px_rgba(15,23,42,0.08)] px-3 sm:px-6 py-2.5">
          <div className="max-w-[980px] mx-auto space-y-2">
            {isHost ? (
              <>
                {startError && (
                  <div
                    role="alert"
                    className="rounded-xl border-2 border-[#E11D48] bg-[#FFF1F2] px-2.5 py-2 text-[11px] text-[#9F1239] flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-bold leading-snug flex-1 min-w-[150px]">{startError}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={startingMatch}
                        onClick={() => void triggerHostStart(isWaitingTeamRoom || waitingSeatCount < 2)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg game-btn-red font-display font-extrabold text-[10px] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        disabled={startingMatch}
                        onClick={() => void handleLaunchWaitingOfflineFallback()}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg game-btn-white font-display font-extrabold text-[10px] cursor-pointer inline-flex items-center gap-1 disabled:opacity-60 whitespace-nowrap"
                      >
                        <Bot className="w-3 h-3 text-[#1D4ED8]" />
                        <span>Offline Bots</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={startingMatch}
                    onClick={() => void triggerHostStart(isWaitingTeamRoom || waitingSeatCount < 2)}
                    className={`min-h-[48px] flex-1 py-2.5 px-4 rounded-2xl ${waitingCtaClass} btn-gloss-sheen font-display font-black text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap`}
                  >
                    <Play className="w-4 h-4 fill-current shrink-0" />
                    <span className="truncate">
                      {startingMatch
                        ? isNoMercyRoom
                          ? 'Starting Arena...'
                          : 'Starting Match...'
                        : isWaitingTeamRoom
                          ? waitingSeatCount < 4
                            ? `Fill Bots & ${waitingModeStartLabel}`
                            : waitingModeStartLabel
                          : waitingSeatCount < 2
                            ? `Fill Bots & ${waitingModeStartLabel}`
                            : waitingModeStartLabel}
                    </span>
                  </button>

                  {!isWaitingTeamRoom && waitingSeatCount >= 2 && waitingOpenSeatsCount > 0 && (
                    <button
                      type="button"
                      disabled={startingMatch}
                      onClick={() => void triggerHostStart(true)}
                      className="min-h-[48px] px-3.5 py-2.5 rounded-2xl game-btn-white font-display font-extrabold text-xs cursor-pointer whitespace-nowrap disabled:opacity-60 shrink-0"
                    >
                      + Fill Bots
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="min-h-[48px] rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Loader2 className="w-4 h-4 text-[#1D4ED8] animate-spin shrink-0" />
                  <span className="text-xs font-display font-extrabold text-[#111827] truncate">
                    Seated &amp; ready · Waiting for {activeRoom.seats[0]?.name || 'host'} to start
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {((isNoMercyRoom && guestWaitSeconds >= 5) ||
                    (!isNoMercyRoom &&
                      activeRoom.visibility === 'public' &&
                      guestWaitSeconds >= PUBLIC_MATCH_WAIT_SECONDS + 2)) && (
                    <button
                      type="button"
                      onClick={() => void handleLaunchWaitingOfflineFallback()}
                      className="min-h-[36px] px-2.5 py-1 rounded-xl game-btn-gold font-display font-extrabold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Bot className="w-3.5 h-3.5 shrink-0" />
                      <span>Solo Bots</span>
                    </button>
                  )}
                  {isNoMercyRoom && (
                    <button
                      type="button"
                      onClick={() => setWaitingExtrasOpen(true)}
                      className="lg:hidden min-h-[36px] px-2.5 py-1 rounded-xl bg-[#EFF6FF] border border-[#93C5FD] text-[11px] font-display font-extrabold text-[#1D4ED8] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span>Chat</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Room Chat & Board Customization Drawer */}
        {isNoMercyRoom &&
          waitingExtrasOpen &&
          createPortal(
            <div
              className="fixed inset-0 z-[72] bg-[#0F172A]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Room Chat and Board Setup"
              onClick={(e) => {
                if (e.target === e.currentTarget) setWaitingExtrasOpen(false);
              }}
            >
              <div className="bg-white border-t-2 sm:border-2 border-[#111827] shadow-[0_6px_0_#111827] w-full max-w-md max-h-[84dvh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-3xl p-4 text-[#111827] space-y-3.5 animate-pop-in">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#1D4ED8]" />
                    <h3 className="font-display text-base font-extrabold text-[#111827]">
                      Room Chat &amp; Setup
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWaitingExtrasOpen(false)}
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] flex items-center justify-center cursor-pointer"
                    aria-label="Close room chat and setup"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="rounded-2xl bg-[#F8FAFC] border-2 border-[#E2E8F0] p-3 space-y-2">
                  <div className="h-[150px] overflow-y-auto no-scrollbar space-y-1.5">
                    {roomMessages.length === 0 ? (
                      <p className="text-xs text-[#64748B] text-center py-8">
                        Chat while friends join room {activeRoom.roomCode}!
                      </p>
                    ) : (
                      roomMessages.map((msg) => (
                        <div key={msg.id} className="text-xs leading-relaxed">
                          <span
                            className="font-extrabold"
                            style={{ color: PLAYER_COLOR_META[msg.senderColor].dark }}
                          >
                            {msg.senderName}
                          </span>
                          <span className="text-[#94A3B8] mx-1">:</span>
                          {renderChatMessageBody(msg)}
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={handleSendChat} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      maxLength={160}
                      placeholder="Say hi..."
                      className="flex-1 bg-white border-2 border-[#CBD5E1] focus:border-[#111827] rounded-xl px-3 py-2 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="p-2.5 rounded-xl game-btn-blue cursor-pointer"
                      aria-label="Send message"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>

                <div className="rounded-2xl bg-[#FEF9C3] border-2 border-[#111827] p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display text-xs font-extrabold text-[#111827]">
                      Waiting Room Boost ({rerollTokensHeld}/{MAX_REROLL_TOKENS} Rolls)
                    </div>
                    <div className="text-[10px] font-semibold text-[#475569]">
                      Opt-in rewarded ad for Re-Roll or Coins
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={rerollTokensHeld >= MAX_REROLL_TOKENS}
                      onClick={() =>
                        triggerRewardedAd('reroll_token', () => {
                          showToast('+1 Re-Roll Token ready!', 'success');
                        })
                      }
                      className="px-2.5 py-1.5 rounded-xl game-btn-blue text-[11px] font-display font-extrabold cursor-pointer disabled:opacity-45"
                    >
                      +1 Roll
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerRewardedAd('daily_bonus_coins', () => {
                          showToast('+250 Coins credited!', 'success');
                        })
                      }
                      className="px-2.5 py-1.5 rounded-xl game-btn-gold text-[11px] font-display font-extrabold cursor-pointer"
                    >
                      +250c
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-display font-extrabold text-[#111827]">
                    Board Edition
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {availableBoardThemes.slice(0, 4).map((theme) => {
                      const selected = profile.boardTheme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() =>
                            saveCustomization({
                              displayName: profile.displayName,
                              avatarId: profile.avatarId,
                              avatarFrame: profile.avatarFrame,
                              boardTheme: theme.id,
                              diceTheme: profile.diceTheme,
                            })
                          }
                          className={`px-2.5 py-2 rounded-xl flex items-center gap-2 text-left cursor-pointer ${
                            selected
                              ? 'bg-[#FEF9C3] border-2 border-[#111827] text-[#111827] shadow-[0_2px_0_#111827]'
                              : 'bg-[#F8FAFC] border border-[#CBD5E1] text-[#334155]'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-md shrink-0 border border-[#111827]/25"
                            style={{ background: theme.outerBezelGradient }}
                          />
                          <span className="font-display text-xs font-extrabold truncate">
                            {theme.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )}

        {/* Inline Friend Invite Selector Modal triggered by tapping an Open Seat */}
        {inviteModalOpen &&
          createPortal(
            <div
              className="fixed inset-0 z-[70] bg-[#0F172A]/60 backdrop-blur-xs flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Invite friends to room"
              onClick={(e) => {
                if (e.target === e.currentTarget) setInviteModalOpen(false);
              }}
            >
              <div className="w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-3xl p-5 sm:p-6 animate-pop-in space-y-4 bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] text-[#111827]">
                <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-5 h-5 text-[#1D4ED8]" />
                    <h3 className="font-display text-lg font-extrabold text-[#111827]">
                      Invite a friend
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInviteModalOpen(false)}
                    className="min-h-[36px] min-w-[36px] p-1.5 rounded-xl flex items-center justify-center cursor-pointer bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155]"
                    aria-label="Close invite modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {acceptedFriends.length === 0 ? (
                  <div className="text-center py-3 space-y-2.5">
                    <p className="text-xs text-[#475569]">
                      No friends in your squad yet. Copy room code{' '}
                      <strong className="font-mono text-[#111827]">
                        {activeRoom.roomCode}
                      </strong>{' '}
                      and share it directly!
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        handleCopyCode();
                        setInviteModalOpen(false);
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-xl font-display font-extrabold text-xs game-btn-gold cursor-pointer"
                    >
                      Copy Room Code
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[260px] overflow-y-auto no-scrollbar">
                    {acceptedFriends.map((f) => {
                      const isReq = f.requesterUid === profile.uid;
                      const friendUid = isReq ? f.recipientUid : f.requesterUid;
                      const friendName = isReq ? f.recipientName : f.requesterName;
                      const alreadySeated = seatedUids.has(friendUid);
                      return (
                        <div
                          key={f.id}
                          className="p-2.5 rounded-2xl flex items-center justify-between gap-3 bg-[#F8FAFC] border border-[#CBD5E1]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-[#1D4ED8] text-white border-2 border-[#111827] font-display font-black text-xs flex items-center justify-center shrink-0">
                              {getInitialsLocal(friendName)}
                            </div>
                            <span className="font-display text-sm font-extrabold truncate text-[#111827]">
                              {friendName}
                            </span>
                          </div>
                          {alreadySeated ? (
                            <span className="text-xs font-bold text-[#10B981] shrink-0">Joined</span>
                          ) : (
                            <button
                              type="button"
                              disabled={invitingUid === friendUid}
                              onClick={async () => {
                                setInvitingUid(friendUid);
                                try {
                                  await inviteFriendToPlay(friendUid, friendName);
                                } finally {
                                  setInvitingUid(null);
                                }
                              }}
                              className="min-h-[36px] px-3.5 py-1.5 rounded-xl font-display font-extrabold text-xs cursor-pointer disabled:opacity-60 shrink-0 game-btn-blue"
                            >
                              {invitingUid === friendUid ? 'Sent!' : 'Send Invite'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="min-h-[42px] w-full py-2.5 rounded-2xl font-display font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer game-btn-white"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy room code {activeRoom.roomCode}
                </button>
              </div>
            </div>,
            document.body
          )}
      </div>
    );
  }

  const isDryRollRerollWindow = Boolean(
    dryRollRerollCtx &&
      holdPause &&
      !rollingAnim &&
      !boardAnimating &&
      !remotePlayback.active &&
      !(isOnline && !networkOnline) &&
      currentSeat &&
      !currentSeat.isBot &&
      !(isOnline && currentSeat.autoPlay) &&
      (isPassAndPlay || currentSeat.uid === myUid)
  );
  const isMoveRerollWindow =
    isMyTurn && turnPhase === 'move' && rawDiceValue >= 1 && rawDiceValue < 6;
  const canUseReroll =
    !rerollUsedThisMatch &&
    !rollingAnim &&
    !boardAnimating &&
    !remotePlayback.active &&
    !(isOnline && mySeat?.autoPlay) &&
    (isOnline ? rerollTokensHeld > 0 : !isPassAndPlay && !offlineMatch?.tournamentContext) &&
    (isMoveRerollWindow || isDryRollRerollWindow);

  // Align seat nameplates directly to the Ludo board's physical corners:
  // Top-Left = Red, Top-Right = Green, Bottom-Left = Blue, Bottom-Right = Yellow
  const topRowSeats: RoomSeat[] =
    seats.length > 2
      ? (() => {
          const ordered = [
            seats.find((s) => s.color === 'red'),
            seats.find((s) => s.color === 'green'),
          ].filter(Boolean) as RoomSeat[];
          return ordered.length > 0 ? ordered : seats.slice(0, 2);
        })()
      : seats.slice(0, 2);

  const bottomRowSeats: RoomSeat[] =
    seats.length > 2
      ? (() => {
          const ordered = [
            seats.find((s) => s.color === 'blue'),
            seats.find((s) => s.color === 'yellow'),
          ].filter(Boolean) as RoomSeat[];
          return ordered.length > 0 ? ordered : seats.slice(2, 4).reverse();
        })()
      : [];

  const dockActorColor: PlayerColor | null = isPassAndPlay
    ? currentSeat?.color || null
    : mySeat?.color || null;
  const canCastPowerNow = Boolean(
    isNoMercy &&
      noMercyState &&
      dockActorColor &&
      !noMercyState.eliminated?.[dockActorColor] &&
      gameStatus === 'playing' &&
      isMyTurn &&
      turnPhase === 'roll' &&
      !effectiveRollingAnim &&
      !boardAnimating &&
      !holdPause &&
      !remotePlayback.active &&
      (isPassAndPlay ? !currentSeat?.isBot : currentSeat?.color === dockActorColor)
  );

  const turnBannerLabel = remotePlayback.active
    ? remotePlayback.statusText
    : boardAnimating
      ? 'Moving pawn...'
      : holdPause
        ? holdStatusOverride || 'Passing turn...'
        : activeTargeting
          ? activeTargeting.stage === 'pick_own_pin'
            ? 'SWAP: TAP YOUR PIN ON OUTER TRACK'
            : activeTargeting.stage === 'pick_enemy_pin'
              ? 'TARGET: TAP AN ENEMY PIN ON TRACK'
              : 'TARGET: TAP A HIGHLIGHTED TRACK SQUARE'
          : isPassAndPlay && currentSeat && !currentSeat.isBot
            ? turnPhase === 'roll'
              ? `${currentSeat.name.toUpperCase()} (${PLAYER_COLOR_META[currentSeat.color].label}) — ROLL DICE!`
              : `${currentSeat.name.toUpperCase()} — TAP A BOUNCING PAWN!`
            : isMyTurn && isPartnerAssist && turnPhase === 'roll'
              ? `PARTNER ASSIST — ROLL FOR ${PLAYER_COLOR_META[effectiveMoveColor].label.toUpperCase()}!`
              : isMyTurn && isPartnerAssist && turnPhase === 'move'
                ? `PARTNER ASSIST — MOVE ${PLAYER_COLOR_META[effectiveMoveColor].label.toUpperCase()}'S PAWN!`
                : isMyTurn && turnPhase === 'roll'
                  ? 'YOUR TURN — TAP ROLL DICE!'
                  : isMyTurn && turnPhase === 'move'
                    ? 'YOUR TURN — TAP A BOUNCING PAWN!'
                    : `${currentSeat?.name.replace(/\s*\(Bot\)\s*/gi, '') || 'Opponent'}'s Turn...`;

  // Live 2v2 Scoreboard & No Mercy Top-Bar Telemetry (frees full width for Power Dock below!)
  const headerTeamScore = isTeamMode
    ? (() => {
        if (isNoMercy && noMercyState?.variant === 'chase_leader') {
          const gold = (noMercyState.scores?.red || 0) + (noMercyState.scores?.yellow || 0);
          const blue = (noMercyState.scores?.green || 0) + (noMercyState.scores?.blue || 0);
          return { goldText: `${gold}p`, blueText: `${blue}p` };
        }
        if (isNoMercy && noMercyState?.variant === 'battle_royale') {
          const gold = (noMercyState.lives?.red || 0) + (noMercyState.lives?.yellow || 0);
          const blue = (noMercyState.lives?.green || 0) + (noMercyState.lives?.blue || 0);
          return { goldText: `♥${gold}`, blueText: `♥${blue}` };
        }
        const gold =
          (tokens.red || []).filter((s) => s === 56).length +
          (tokens.yellow || []).filter((s) => s === 56).length;
        const blue =
          (tokens.green || []).filter((s) => s === 56).length +
          (tokens.blue || []).filter((s) => s === 56).length;
        return { goldText: `${gold}/8`, blueText: `${blue}/8` };
      })()
    : null;

  const nmIsReversed = Boolean(isNoMercy && noMercyState?.turnDirection === -1);
  const nmAliveCount = isNoMercy
    ? seats.filter((s) => !s.forfeited && !noMercyState?.eliminated?.[s.color]).length
    : seats.length;
  // Pre-hunt countdown timer (once HUNT phase begins, HUNT/DEFEND moves inside the Leader's yard on the board!)
  const nmChasePreHuntTimer = (() => {
    if (
      !isNoMercy ||
      !noMercyState ||
      noMercyState.variant !== 'chase_leader' ||
      noMercyState.leaderPhaseActive
    ) {
      return null;
    }
    const remMs = Math.max(
      0,
      (noMercyState.startedAtMs || 0) + (noMercyState.chaseDurationMs || 0) - nmHeaderClockMs
    );
    const m = Math.floor(remMs / 60000);
    const s = Math.floor((remMs % 60000) / 1000);
    return `${m}:${s.toString().padStart(2, '0')}`;
  })();
  const canOpenNmGuide = Boolean(
    isNoMercy && noMercyState && dockActorColor && !noMercyState.eliminated?.[dockActorColor]
  );
  const isMyAutoPlayActive = Boolean(
    isOnline && networkOnline && gameStatus === 'playing' && !myFinished && !myEliminated && mySeat?.autoPlay
  );
  const partnerAssistBoardInfo =
    isPartnerAssist && gameStatus === 'playing' && currentSeat
      ? {
          assistedColor: effectiveMoveColor,
          helperName:
            currentSeat.uid === myUid && !currentSeat.isBot ? 'You' : currentSeat.name,
        }
      : null;

  return (
    <div className="h-full w-full flex flex-col overflow-hidden">
      {/* Dedicated Top Adaptive Banner Safe Zone (isolated above Match Header Bar for zero accidental clicks) */}
      <AdaptiveBannerAd position="top" />

      {/* Streamlined 3-Zone Top Gameplay Bar — Consistent Royal Tactile Arcade Header */}
      <header className="relative shrink-0 h-11 px-2.5 sm:px-6 flex items-center justify-between gap-2 z-30 bg-white/98 border-b-2 border-[#BAE6FD] shadow-[0_2px_10px_rgba(37,99,235,0.08)]">
        <button
          type="button"
          onClick={() => handleLeaveMatch(false)}
          className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-display font-extrabold cursor-pointer bg-white border-2 border-[#111827] shadow-[0_2px_0_#111827] active:translate-y-0.5 text-[#111827] shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Exit</span>
        </button>

        {/* Center Zone: Clean Unboxed 2v2 Scoreboard (or Mode Label) + Compact Secondary Indicator */}
        <div className="min-w-0 flex-1 flex items-center justify-center gap-2 overflow-hidden">
          {headerTeamScore ? (
            <div
              className="inline-flex items-center gap-2 text-xs font-display font-black whitespace-nowrap shrink-0"
              title="Team Gold (Red + Yellow) vs Team Blue (Green + Blue)"
            >
              <span className="inline-flex items-center gap-1 text-[#B45309]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B] border border-[#111827]/40 shrink-0" />
                <span className="font-mono tabular-nums">{headerTeamScore.goldText}</span>
              </span>
              <span className="text-[#94A3B8] text-[10px] font-bold">vs</span>
              <span className="inline-flex items-center gap-1 text-[#1D4ED8]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] border border-[#111827]/40 shrink-0" />
                <span className="font-mono tabular-nums">{headerTeamScore.blueText}</span>
              </span>
            </div>
          ) : (
            <h1 className="text-xs font-display font-extrabold truncate text-[#111827]">
              {isNoMercy
                ? noMercyState?.variant === 'chase_leader'
                  ? 'Chase Leader'
                  : noMercyState?.variant === 'battle_royale'
                    ? 'Battle Royale'
                    : noMercyState?.variant === 'custom_draft'
                      ? 'Power Draft'
                      : 'No Mercy'
                : isOnline
                  ? `Live · ${activeRoom!.roomCode}`
                  : isPassAndPlay
                    ? `Pass & Play · ${seats.length}P`
                    : offlineMatch?.tournamentContext
                      ? `${offlineMatch.tournamentContext.tournamentTitle}`
                      : `VS Computer · ${(offlineMatch?.difficulty || 'tactical').toUpperCase()}`}
            </h1>
          )}

          {/* Only show Reversed indicator when turn direction is actually flipped CCW */}
          {nmIsReversed && (
            <span
              className="inline-flex items-center gap-0.5 text-[10.5px] font-display font-black text-[#4F46E5] whitespace-nowrap leading-none shrink-0"
              title="Reversed Turn Order (Counter-Clockwise)"
            >
              <span className="text-[#CBD5E1] mr-0.5" aria-hidden="true">·</span>
              <RefreshCw className="h-3 w-3 -scale-x-100" />
              <span className="hidden sm:inline">CCW</span>
            </span>
          )}

          {isNoMercy && noMercyState?.variant === 'battle_royale' && seats.length > 0 && (
            <span
              className="inline-flex items-center gap-0.5 text-[10.5px] font-mono font-black text-[#BE123C] tabular-nums leading-none shrink-0"
              title="Survivors remaining"
            >
              <span className="text-[#CBD5E1] mr-0.5" aria-hidden="true">·</span>
              <Skull className="h-3 w-3" />
              {nmAliveCount}/{seats.length}
            </span>
          )}

          {nmChasePreHuntTimer && (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-mono font-black text-[#B45309] tabular-nums leading-none shrink-0"
              title="Time until Hunt the Leader begins"
            >
              <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
              <Timer className="h-3 w-3 text-[#D97706]" />
              {nmChasePreHuntTimer}
            </span>
          )}
        </div>

        {/* Right Zone: Network Alert (only when needed) + Clean Table Settings Menu (⚙) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isOnline && networkQuality !== 'good' && (
            <button
              type="button"
              onClick={handleManualSync}
              disabled={manualSyncBusy}
              title={
                networkQuality === 'offline'
                  ? 'Offline — tap to reconnect and sync table'
                  : 'Poor network — tap to sync live board'
              }
              aria-label={
                networkQuality === 'offline'
                  ? 'Offline — tap to reconnect'
                  : 'Poor network — tap to sync live board'
              }
              className={`min-h-[32px] px-1.5 py-1 rounded-xl border inline-flex items-center gap-1 text-[10px] font-display font-extrabold shrink-0 cursor-pointer active:scale-95 transition-transform disabled:opacity-70 ${
                networkQuality === 'offline'
                  ? 'bg-[#FEE2E2] border-[#DC2626] text-[#B91C1C]'
                  : 'bg-[#FEF3C7] border-[#D97706] text-[#B45309]'
              }`}
            >
              {manualSyncBusy ? (
                <RotateCcw className="w-3.5 h-3.5 shrink-0 animate-spin" />
              ) : networkQuality === 'offline' ? (
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <WifiLow className="w-3.5 h-3.5 shrink-0 animate-pulse" />
              )}
              <span className="hidden sm:inline">
                {manualSyncBusy
                  ? 'Syncing'
                  : networkQuality === 'offline'
                    ? 'Offline'
                    : 'Weak Net'}
              </span>
            </button>
          )}
          <span className="text-[11px] font-mono tabular-nums hidden md:inline text-[#64748B]">
            Turn {turnCount + 1}
          </span>
          <button
            type="button"
            onClick={toggleSoundMuted}
            className="hidden sm:flex min-h-[34px] min-w-[34px] p-1.5 rounded-xl cursor-pointer items-center justify-center bg-white border-2 border-[#111827] shadow-[0_2px_0_#111827] active:translate-y-0.5 text-[#111827]"
            aria-label={soundMuted ? 'Unmute' : 'Mute'}
          >
            {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setTauntTrayOpen(false);
              setTableMenuOpen((prev) => !prev);
            }}
            aria-expanded={tableMenuOpen}
            aria-label="Open table settings menu"
            title="Table Settings (Theme, Sound, Auto-Play, Guide)"
            className={`relative min-h-[34px] min-w-[34px] p-1.5 rounded-xl cursor-pointer flex items-center justify-center transition-colors border-2 border-[#111827] shadow-[0_2px_0_#111827] active:translate-y-0.5 ${
              tableMenuOpen
                ? 'bg-[#FEF08A] text-[#111827]'
                : 'bg-white hover:bg-[#F8FAFC] text-[#111827]'
            }`}
          >
            <Settings className="w-4 h-4" />
            {isMyAutoPlayActive && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#F59E0B] border border-[#111827]"
              />
            )}
          </button>
        </div>

        {/* Clean Table Controls Popover Menu (Theme · Sound · Auto-Play · Room Code · Guide) */}
        {tableMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              aria-hidden="true"
              onClick={() => setTableMenuOpen(false)}
            />
            <div
              role="menu"
              aria-label="Table settings"
              className="absolute top-[46px] right-2.5 sm:right-6 z-50 w-64 rounded-2xl bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827,0_16px_32px_rgba(15,23,42,0.22)] p-2.5 space-y-1.5 animate-pop-in text-[#111827]"
            >
              {isOnline && activeRoom && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-[#64748B] uppercase tracking-wide">
                      Room Code
                    </div>
                    <div className="font-mono text-xs font-black tracking-wider text-[#111827]">
                      {activeRoom.roomCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#111827] text-[11px] font-display font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3 h-3 text-[#059669]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 text-[#475569]" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={toggleSoundMuted}
                className="w-full min-h-[42px] px-2.5 py-2 rounded-xl hover:bg-[#F8FAFC] flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-xs font-display font-extrabold">
                  {soundMuted ? (
                    <VolumeX className="w-4 h-4 text-[#64748B]" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#1D4ED8]" />
                  )}
                  <span>Sound Effects</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-display font-black ${
                    soundMuted ? 'bg-[#F1F5F9] text-[#64748B]' : 'bg-[#DCFCE7] text-[#047857]'
                  }`}
                >
                  {soundMuted ? 'OFF' : 'ON'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCycleBackdrop}
                className="w-full min-h-[42px] px-2.5 py-2 rounded-xl hover:bg-[#F8FAFC] flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-xs font-display font-extrabold min-w-0">
                  <Palette className="w-4 h-4 text-[#7C3AED] shrink-0" />
                  <span className="truncate">Table Theme</span>
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-[#111827]/30"
                    style={{
                      background: `linear-gradient(135deg, ${activeBackdropTheme.swatchColors[0]}, ${activeBackdropTheme.swatchColors[1]}, ${activeBackdropTheme.swatchColors[2]})`,
                    }}
                  />
                  <span className="text-[11px] font-bold text-[#475569] max-w-[82px] truncate">
                    {activeBackdropTheme.name}
                  </span>
                </span>
              </button>

              {isOnline && gameStatus === 'playing' && !myFinished && !myEliminated && mySeat && (
                <button
                  type="button"
                  disabled={controlSyncBusy}
                  onClick={() => {
                    void handleToggleAutoPlay(!mySeat.autoPlay);
                    setTableMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-xl hover:bg-[#F8FAFC] flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-60"
                >
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-2 text-xs font-display font-extrabold">
                      <Bot className="w-4 h-4 text-[#D97706] shrink-0" />
                      <span>Auto-Play Bot</span>
                    </div>
                    <div className="text-[10px] font-semibold text-[#64748B] pl-6 leading-tight">
                      Rewards paused while ON
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-display font-black shrink-0 ${
                      mySeat.autoPlay
                        ? 'bg-[#FEF3C7] border border-[#D97706] text-[#92400E]'
                        : 'bg-[#F1F5F9] text-[#64748B]'
                    }`}
                  >
                    {controlSyncBusy ? '...' : mySeat.autoPlay ? 'ON' : 'OFF'}
                  </span>
                </button>
              )}

              {canOpenNmGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setTableMenuOpen(false);
                    setNmGuideOpen(true);
                  }}
                  className="w-full min-h-[42px] px-2.5 py-2 rounded-xl hover:bg-[#FFFBEB] flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-display font-extrabold">
                    <HelpCircle className="w-4 h-4 text-[#D97706]" />
                    <span>Powers &amp; Counters</span>
                  </span>
                  <span className="text-[10px] font-bold text-[#B45309]">Guide</span>
                </button>
              )}
            </div>
          </>
        )}
      </header>

      <div className="relative flex-1 min-h-0 w-full overflow-hidden lg:overflow-y-auto no-scrollbar">
        {/* Floating Transient Status Overlays — NEVER push or resize the Ludo board */}
        {isOnline && !networkOnline && (
          <div
            role="status"
            className="absolute top-1.5 left-2 right-2 z-30 max-w-md mx-auto rounded-2xl border-2 px-3 py-1.5 flex items-center justify-between gap-2 text-xs bg-[#FEE2E2] border-[#111827] text-[#991B1B] shadow-[0_3px_0_#111827]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <WifiOff className="w-4 h-4 shrink-0 animate-pulse text-[#DC2626]" />
              <span className="font-display font-extrabold truncate">
                Connection lost · Reconnecting…
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleLeaveMatch(true)}
              className="px-2.5 py-1 rounded-lg bg-white border border-[#111827] text-[11px] font-display font-extrabold text-[#111827] shrink-0 cursor-pointer"
            >
              Home
            </button>
          </div>
        )}

        {isOnline && networkOnline && reconnecting && (
          <div
            role="status"
            className="absolute top-1.5 left-2 right-2 z-30 max-w-md mx-auto rounded-2xl border-2 px-3 py-1.5 flex items-center justify-center gap-2 text-xs bg-[#DCFCE7] border-[#111827] text-[#065F46] shadow-[0_3px_0_#111827]"
          >
            <Wifi className="w-3.5 h-3.5 text-[#059669] shrink-0" />
            <span className="font-display font-extrabold">
              Back online! Syncing live board…
            </span>
          </div>
        )}

        {gameStatus === 'playing' && myEliminated && !matchSummary && (
          <div
            role="status"
            className="absolute top-1.5 left-2 right-2 z-30 max-w-md mx-auto rounded-2xl border-2 px-3 py-1.5 flex items-center justify-between gap-2 text-xs bg-gradient-to-r from-[#FEE2E2] via-[#FECACA] to-[#FEF2F2] border-[#111827] text-[#7F1D1D] shadow-[0_3px_0_#111827]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Skull className="w-4 h-4 shrink-0 text-[#DC2626]" />
              <span className="font-display font-extrabold truncate">
                {matchShouldCompleteNow
                  ? 'Match complete · Finalizing…'
                  : `Knocked Out · ${remainingActiveSeatsCount} left`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleLeaveMatch(true)}
              className="px-2.5 py-1 rounded-lg bg-white border border-[#111827] text-[11px] font-display font-extrabold text-[#111827] shrink-0 cursor-pointer"
            >
              Exit Home
            </button>
          </div>
        )}

        {gameStatus === 'playing' && !myEliminated && (isSpectating || (myFinished && !matchSummary)) && (
          <div
            role="status"
            className="absolute top-1.5 left-2 right-2 z-30 max-w-md mx-auto rounded-2xl border-2 px-3 py-1.5 flex items-center justify-between gap-2 text-xs bg-gradient-to-r from-[#ECFDF5] via-[#DCFCE7] to-[#FEF9C3] border-[#111827] text-[#111827] shadow-[0_3px_0_#111827]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Eye className="w-4 h-4 shrink-0 text-[#047857]" />
              <span className="font-display font-extrabold truncate">
                Spectating · Finished #{myFinishRank || 1}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {personalFinishSummary && (
                <button
                  type="button"
                  onClick={() => setMatchSummary(personalFinishSummary)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-[#111827] text-[11px] font-display font-extrabold text-[#1D4ED8] cursor-pointer"
                >
                  My Result
                </button>
              )}
              <button
                type="button"
                onClick={() => handleLeaveMatch(true)}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#111827] text-[11px] font-display font-extrabold text-[#111827] cursor-pointer"
              >
                Home
              </button>
            </div>
          </div>
        )}

        {/* MOBILE & TABLET SINGLE-SCREEN BOARD STAGE (< lg) — Locked vertical structure: ZERO board jumping or resizing */}
        <div className="relative lg:hidden h-full w-full max-w-[460px] mx-auto flex flex-col items-stretch px-2 py-1 pb-1.5 gap-1 overflow-hidden">
          {/* Classic Ludo keeps a fixed-height Turn Status Ribbon */}
          {!isNoMercy && (
            <div
              className={`shrink-0 h-[30px] flex items-center justify-center w-full px-3 rounded-xl border-2 text-center font-display text-xs font-extrabold tracking-wide transition-colors ${
                isMyTurn
                  ? 'bg-[#FACC15] border-[#111827] text-[#111827] shadow-[0_2px_0_#111827]'
                  : 'bg-white border-[#CBD5E1] text-[#334155]'
              }`}
            >
              <span className="truncate">{turnBannerLabel}</span>
            </div>
          )}

          {/* Top Corner Seat Nameplates (Red Left / Green Right) — Locked 46px height */}
          <div className="shrink-0 w-full grid grid-cols-2 gap-1.5">
            {topRowSeats.map((seat) => renderSeatPill(seat))}
          </div>

          {/* Auto-Scaling Square Board Slot — Constant height across every single turn */}
          <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden board-stage-slot">
            <div className="relative aspect-square board-stage-fit">
              {/* Ambient Turn-Tinted Luminous Aura behind the Ludo Board (Zero layout impact) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-1.5 rounded-[22px] blur-md animate-board-aura transition-colors duration-500"
                style={{
                  background: isMyTurn
                    ? 'radial-gradient(circle, rgba(250,204,21,0.72) 0%, rgba(245,158,11,0.34) 55%, transparent 80%)'
                    : `radial-gradient(circle, ${PLAYER_COLOR_META[boardTurnColor].fill}55 0%, ${PLAYER_COLOR_META[boardTurnColor].fill}22 55%, transparent 80%)`,
                }}
              />
              {!isDesktopViewport && (
                <LudoBoard
                  tokens={boardTokens}
                  activeColors={activeColors}
                  currentTurnColor={boardTurnColor}
                  myColor={isPassAndPlay ? currentSeat?.color || null : mySeat?.color || null}
                  playerNames={playerNamesMap}
                  movableTokenIndices={movableTokenIndices}
                  canInteract={
                    isMyTurn && turnPhase === 'move' && !boardAnimating && !holdPause && !remotePlayback.active
                  }
                  boardThemeId={profile.boardTheme}
                  diceValue={diceValue}
                  isRollingDice={effectiveRollingAnim}
                  seatCosmetics={seatCosmeticsMap}
                  onSelectToken={handleHumanSelectToken}
                  onAnimatingChange={handleBoardAnimatingChange}
                  noMercyState={isNoMercy ? noMercyState : undefined}
                  activeTargeting={isNoMercy ? activeTargeting : null}
                  onNoMercyPinSelect={handleNoMercyPinSelect}
                  onNoMercyTrackSelect={handleNoMercyTrackSelect}
                  teamMode={isTeamMode}
                  partnerAssistInfo={partnerAssistBoardInfo}
                />
              )}
              {renderBoardFlashBanner()}
              <BoardTauntOverlay taunts={activeBoardTaunts} />
            </div>
          </div>

          {/* Bottom Corner Seat Nameplates (Blue Left / Yellow Right) */}
          {bottomRowSeats.length > 0 && (
            <div className="shrink-0 w-full grid grid-cols-2 gap-1.5">
              {bottomRowSeats.map((seat) => renderSeatPill(seat))}
            </div>
          )}

          {/* Spacious Single-Row Power Strip right next to bottom player nameplates */}
          {isNoMercy && noMercyState && dockActorColor && !noMercyState.eliminated?.[dockActorColor] && (
            <div className="shrink-0 w-full">
              <NoMercyPowerDock
                noMercyState={noMercyState}
                actorColor={dockActorColor}
                seats={seats}
                canCastNow={canCastPowerNow}
                targeting={activeTargeting}
                tokens={boardTokens}
                enabledPowers={noMercyConfig?.enabledPowers}
                newlyAcquiredPower={acquiredPowerFx}
                teamMode={isTeamMode}
                hideMatchTelemetry
                hideGuideTrigger
                externalGuideOpen={!isDesktopViewport && nmGuideOpen}
                onExternalGuideClose={() => setNmGuideOpen(false)}
                onSelectPower={handleSelectPower}
                onSelectPinTarget={handleNoMercyPinSelect}
                onPickDeckPower={handlePickDeckPower}
                onCancelTarget={() => setActiveTargeting(null)}
              />
            </div>
          )}

          {/* Ergonomic Bottom Thumb Dock — Always 100% visible on one screen */}
          <div className="relative shrink-0 w-full flex items-center gap-1.5">
            {/* Clash Royale-style Floating Quick Taunt Sticker Popover */}
            {tauntTrayOpen && (
              <div
                role="dialog"
                aria-label="Quick Table Taunts"
                className="absolute bottom-[60px] left-0 right-0 z-40 rounded-3xl bg-white/98 border-2 border-[#111827] p-3 shadow-[0_6px_0_#111827,0_16px_32px_rgba(15,23,42,0.28)] animate-pop-in"
              >
                <TauntPickerGrid
                  cooldownLeftSec={tauntCooldownSec}
                  muted={tauntsMuted}
                  onToggleMute={toggleTauntsMuted}
                  onSelect={handleSendTaunt}
                  onClose={() => setTauntTrayOpen(false)}
                  compact
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setTableMenuOpen(false);
                setTauntTrayOpen((prev) => !prev);
                setChatSheetOpen(false);
              }}
              className={`relative w-12 h-[52px] shrink-0 rounded-2xl flex items-center justify-center border-2 border-[#111827] shadow-[0_3px_0_#111827] active:translate-y-0.5 transition-all cursor-pointer ${
                tauntTrayOpen
                  ? 'bg-[#FDE047]'
                  : 'bg-gradient-to-b from-[#FFFDF0] to-[#FEF3C7] hover:brightness-105'
              }`}
              aria-label="Open animated taunt stickers"
              title={tauntCooldownSec > 0 ? `Taunts ready in ${tauntCooldownSec}s` : 'Send animated taunt'}
            >
              <TauntStickerSvg id="haha" size={32} animated={false} />
              {tauntCooldownSec > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#111827] text-[#FACC15] text-[10px] font-mono tabular-nums font-extrabold flex items-center justify-center border border-white">
                  {tauntCooldownSec}
                </span>
              )}
              {tauntsMuted && tauntCooldownSec === 0 && (
                <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#EF4444] text-white flex items-center justify-center border border-white">
                  <VolumeX className="w-2.5 h-2.5" />
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setTableMenuOpen(false);
                setTauntTrayOpen(false);
                setChatSheetOpen(true);
                setUnreadChat(0);
              }}
              className="relative w-11 h-[52px] shrink-0 rounded-2xl border-2 border-[#111827] shadow-[0_3px_0_#111827] flex items-center justify-center active:translate-y-0.5 transition-all cursor-pointer bg-gradient-to-b from-white to-[#EFF6FF] text-[#1D4ED8]"
              aria-label="Open emotes and live chat"
            >
              <MessageSquare className="w-4 h-4" />
              {unreadChat > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#E11D48] text-white text-[10px] font-bold flex items-center justify-center border border-[#111827]">
                  {unreadChat}
                </span>
              )}
            </button>

            <div className="flex-1 min-w-0">
              <DiceControl
                value={diceValue}
                rolling={effectiveRollingAnim}
                canRoll={
                  isMyTurn &&
                  turnPhase === 'roll' &&
                  !boardAnimating &&
                  !holdPause &&
                  !remotePlayback.active
                }
                autoPlayActive={isMyAutoPlayActive}
                autoPlayBusy={controlSyncBusy}
                onTakeControl={() => void handleToggleAutoPlay(false)}
                diceThemeId={profile.diceTheme}
                activeColor={displayActiveColor}
                noMercyMode={isNoMercy}
                luckySixPrimed={Boolean(
                  isNoMercy &&
                    noMercyState?.luckySix?.[displayActiveColor] &&
                    turnPhase === 'roll' &&
                    !remotePlayback.active
                )}
                onRoll={() => {
                  executeDiceRoll(currentSeat, 'human');
                }}
                statusSubtext={
                  remotePlayback.active
                    ? cleanLiveStatusText(remotePlayback.statusText)
                    : boardAnimating
                      ? 'Moving pawn...'
                      : holdPause
                        ? cleanLiveStatusText(holdStatusOverride) || 'Next player...'
                        : shouldAutoPlayOnlyMove
                          ? 'Moving only legal pawn...'
                          : isMyTurn && turnPhase === 'roll'
                            ? isPassAndPlay && currentSeat
                              ? `${currentSeat.name}'s Turn · Tap to Roll!`
                              : isPartnerAssist
                                ? `Roll for ${PLAYER_COLOR_META[effectiveMoveColor].label} ally!`
                                : 'Your Turn · Tap to Roll!'
                            : isMyTurn && turnPhase === 'move'
                              ? isPartnerAssist
                                ? `Tap ${PLAYER_COLOR_META[effectiveMoveColor].label}'s bouncing pawn`
                                : 'Tap a bouncing pawn'
                              : isPartnerAssist && currentSeat
                                ? `${currentSeat.name.replace(/\s*\(Bot\)\s*/gi, '')} assisting ${PLAYER_COLOR_META[effectiveMoveColor].label}`
                                : cleanLiveStatusText(lastActionText)
                }
                fullWidth
              />
            </div>

            {canUseReroll && !isMyAutoPlayActive && (
              <button
                type="button"
                onClick={handleReRoll}
                className="h-[52px] px-2.5 shrink-0 rounded-2xl game-btn-gold text-[10px] font-extrabold flex flex-col items-center justify-center cursor-pointer animate-pulse"
                title={
                  isOnline
                    ? `Use 1 Re-Roll Token (${rerollTokensHeld} left, 1 per match)`
                    : 'Watch Ad for 1x Re-Roll (1 per match)'
                }
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isOnline ? `Re-Roll (${rerollTokensHeld})` : 'Re-Roll (Ad)'}</span>
              </button>
            )}
          </div>

          {hasAdminPermission('practice_dice_override') &&
            !isOnline &&
            isMyTurn &&
            turnPhase === 'roll' &&
            !boardAnimating &&
            !holdPause &&
            !remotePlayback.active && (
              <div className="absolute bottom-[62px] left-2 right-2 z-30 max-w-md mx-auto flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-xl bg-[#ECFDF5]/95 border-2 border-[#10B981] shadow-md">
                <span className="text-[10px] font-display font-extrabold text-[#065F46] whitespace-nowrap">
                  QA Roll:
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => executeDiceRoll(currentSeat, 'human', n)}
                      className="w-6 h-6 rounded-lg bg-white hover:bg-[#FEF08A] border border-[#111827] text-xs font-mono font-extrabold text-[#111827] cursor-pointer"
                      aria-label={`QA roll ${n}`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}
        </div>

        {/* DESKTOP FULL-SCREEN BOARD STAGE (lg:) */}
        <div className="hidden lg:grid min-h-full max-w-[1220px] w-full mx-auto px-6 py-3 grid-cols-12 gap-6 items-center">
          <div className="col-span-7 flex flex-col items-center justify-center gap-2 min-h-0">
            <div className="w-[min(100%,max(320px,calc(100dvh-204px)))] max-w-[540px] grid grid-cols-2 gap-2.5 shrink-0">
              {topRowSeats.map((seat) => renderSeatPill(seat))}
            </div>

            <div className="relative w-[min(100%,max(320px,calc(100dvh-204px)))] max-w-[540px] aspect-square shrink-0">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 rounded-[26px] blur-lg animate-board-aura transition-colors duration-500"
                style={{
                  background: isMyTurn
                    ? 'radial-gradient(circle, rgba(250,204,21,0.68) 0%, rgba(245,158,11,0.28) 55%, transparent 80%)'
                    : `radial-gradient(circle, ${PLAYER_COLOR_META[boardTurnColor].fill}50 0%, ${PLAYER_COLOR_META[boardTurnColor].fill}1E 55%, transparent 80%)`,
                }}
              />
              {isDesktopViewport && (
                <LudoBoard
                  tokens={boardTokens}
                  activeColors={activeColors}
                  currentTurnColor={boardTurnColor}
                  myColor={isPassAndPlay ? currentSeat?.color || null : mySeat?.color || null}
                  playerNames={playerNamesMap}
                  movableTokenIndices={movableTokenIndices}
                  canInteract={
                    isMyTurn && turnPhase === 'move' && !boardAnimating && !holdPause && !remotePlayback.active
                  }
                  boardThemeId={profile.boardTheme}
                  diceValue={diceValue}
                  isRollingDice={effectiveRollingAnim}
                  seatCosmetics={seatCosmeticsMap}
                  onSelectToken={handleHumanSelectToken}
                  onAnimatingChange={handleBoardAnimatingChange}
                  noMercyState={isNoMercy ? noMercyState : undefined}
                  activeTargeting={isNoMercy ? activeTargeting : null}
                  onNoMercyPinSelect={handleNoMercyPinSelect}
                  onNoMercyTrackSelect={handleNoMercyTrackSelect}
                  teamMode={isTeamMode}
                  partnerAssistInfo={partnerAssistBoardInfo}
                />
              )}
              {renderBoardFlashBanner()}
              <BoardTauntOverlay taunts={activeBoardTaunts} />
            </div>

            {bottomRowSeats.length > 0 && (
              <div className="w-[min(100%,max(320px,calc(100dvh-204px)))] max-w-[540px] grid grid-cols-2 gap-2.5 shrink-0">
                {bottomRowSeats.map((seat) => renderSeatPill(seat))}
              </div>
            )}
          </div>

          <div className="col-span-5 flex flex-col gap-3.5 min-h-[420px] max-h-[640px]">
            {/* Turn Control Card */}
            <div
              className={`shrink-0 rounded-3xl border-2 p-4 transition-all ${
                isMyTurn
                  ? 'bg-[#FEF9C3] border-[#111827] shadow-[0_4px_0_#111827]'
                  : 'studio-card'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full border border-[#111827] shrink-0"
                    style={{
                      backgroundColor: PLAYER_COLOR_META[displayActiveColor].fill,
                    }}
                  />
                  <span className="font-display text-sm font-extrabold text-[#111827] truncate">
                    {remotePlayback.active
                      ? `${remotePlayback.actorName}'s Turn`
                      : isPassAndPlay && currentSeat && !currentSeat.isBot
                        ? `${currentSeat.name}'s Turn`
                        : isMyTurn && isPartnerAssist
                          ? `PARTNER ASSIST (${PLAYER_COLOR_META[effectiveMoveColor].label})!`
                          : isMyTurn
                            ? 'YOUR TURN!'
                            : `${currentSeat?.name.replace(/\s*\(Bot\)\s*/gi, '')}'s Turn`}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-[11px] font-display font-extrabold shrink-0 ${
                    isMyTurn
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  {remotePlayback.rolling
                    ? 'Rolling...'
                    : boardAnimating
                      ? 'Moving...'
                      : holdPause || remotePlayback.active
                        ? 'Next Turn...'
                        : turnPhase === 'roll'
                          ? 'Roll Dice'
                          : 'Move Pawn'}
                </span>
              </div>

              <p className="mt-2 text-xs font-medium min-h-[28px] leading-relaxed text-[#334155]">
                {cleanLiveStatusText(lastActionText)}
              </p>

              <div className="mt-3 flex items-center gap-2.5">
                <div className="flex-1 min-w-0">
                  <DiceControl
                    value={diceValue}
                    rolling={effectiveRollingAnim}
                    canRoll={
                      isMyTurn &&
                      turnPhase === 'roll' &&
                      !boardAnimating &&
                      !holdPause &&
                      !remotePlayback.active
                    }
                    autoPlayActive={isMyAutoPlayActive}
                    autoPlayBusy={controlSyncBusy}
                    onTakeControl={() => void handleToggleAutoPlay(false)}
                    diceThemeId={profile.diceTheme}
                    activeColor={displayActiveColor}
                    noMercyMode={isNoMercy}
                    luckySixPrimed={Boolean(
                      isNoMercy &&
                        noMercyState?.luckySix?.[displayActiveColor] &&
                        turnPhase === 'roll' &&
                        !remotePlayback.active
                    )}
                    onRoll={() => {
                      executeDiceRoll(currentSeat, 'human');
                    }}
                    statusSubtext={
                      remotePlayback.active
                        ? cleanLiveStatusText(remotePlayback.statusText)
                        : boardAnimating
                          ? 'Hopping square by square...'
                          : holdPause
                            ? cleanLiveStatusText(holdStatusOverride) || 'Passing turn...'
                            : shouldAutoPlayOnlyMove
                              ? 'Moving only legal pawn...'
                              : isMyTurn && turnPhase === 'roll'
                                ? 'Tap button or press Space'
                                : isMyTurn && turnPhase === 'move'
                                  ? 'Click any bouncing pawn'
                                  : isPartnerAssist && currentSeat
                                    ? `${currentSeat.name.replace(/\s*\(Bot\)\s*/gi, '')} assisting ${PLAYER_COLOR_META[effectiveMoveColor].label}`
                                    : undefined
                    }
                    fullWidth
                  />
                </div>

                {canUseReroll && !isMyAutoPlayActive && (
                  <button
                    type="button"
                    onClick={handleReRoll}
                    className="inline-flex items-center gap-1.5 px-3 py-3 rounded-2xl game-btn-gold text-xs font-extrabold cursor-pointer whitespace-nowrap animate-pulse"
                    title={
                      isOnline
                        ? `Use 1 Re-Roll Token (${rerollTokensHeld} left, 1 per match)`
                        : 'Watch Ad for 1x Re-Roll (1 per match)'
                    }
                  >
                    <RotateCcw className="w-4 h-4" />
                    {isOnline ? `Re-Roll (${rerollTokensHeld})` : 'Re-Roll (Ad)'}
                  </button>
                )}
              </div>

              {hasAdminPermission('practice_dice_override') &&
                !isOnline &&
                isMyTurn &&
                turnPhase === 'roll' &&
                !boardAnimating &&
                !holdPause &&
                !remotePlayback.active && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#ECFDF5] border border-[#10B981]">
                    <span className="text-[11px] font-display font-extrabold text-[#065F46] whitespace-nowrap">
                      QA Roll (Practice):
                    </span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => executeDiceRoll(currentSeat, 'human', n)}
                          className="w-7 h-7 rounded-lg bg-white hover:bg-[#FEF08A] border border-[#111827] text-xs font-mono font-extrabold text-[#111827] cursor-pointer"
                          aria-label={`QA roll ${n}`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
            </div>

            {isNoMercy && noMercyState && dockActorColor && !noMercyState.eliminated?.[dockActorColor] && (
              <div className="shrink-0">
                <NoMercyPowerDock
                  noMercyState={noMercyState}
                  actorColor={dockActorColor}
                  seats={seats}
                  canCastNow={canCastPowerNow}
                  targeting={activeTargeting}
                  tokens={boardTokens}
                  enabledPowers={noMercyConfig?.enabledPowers}
                  newlyAcquiredPower={acquiredPowerFx}
                  teamMode={isTeamMode}
                  hideMatchTelemetry
                  hideGuideTrigger
                  externalGuideOpen={isDesktopViewport && nmGuideOpen}
                  onExternalGuideClose={() => setNmGuideOpen(false)}
                  onSelectPower={handleSelectPower}
                  onSelectPinTarget={handleNoMercyPinSelect}
                  onPickDeckPower={handlePickDeckPower}
                  onCancelTarget={() => setActiveTargeting(null)}
                />
              </div>
            )}

            {/* Table Chat & Animated Taunts */}
            <div className="flex-1 min-h-0 rounded-3xl p-4 flex flex-col gap-3 studio-card">
              <div className="shrink-0 pb-2.5 border-b border-[#E2E8F0]">
                <TauntPickerGrid
                  cooldownLeftSec={tauntCooldownSec}
                  muted={tauntsMuted}
                  onToggleMute={toggleTauntsMuted}
                  onSelect={handleSendTaunt}
                  compact
                />
              </div>

              {isOnline ? (
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="flex items-center justify-between pb-1.5 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      <span className="font-display text-xs font-extrabold text-[#111827]">
                        Live Table Chat
                      </span>
                    </div>
                    <span className="text-[11px] text-[#64748B]">Live Sync</span>
                  </div>

                  <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto no-scrollbar py-1.5 space-y-1.5">
                    {roomMessages.length === 0 ? (
                      <p className="text-xs py-4 text-center text-[#64748B]">
                        Tap a sticker above or type a message to players!
                      </p>
                    ) : (
                      roomMessages.map((msg) => (
                        <div key={msg.id} className="text-xs leading-relaxed">
                          <span
                            className="font-extrabold"
                            style={{ color: PLAYER_COLOR_META[msg.senderColor].dark }}
                          >
                            {msg.senderName}
                          </span>
                          <span className="text-[#94A3B8] mx-1">:</span>
                          {renderChatMessageBody(msg)}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2">
                    {QUICK_CHAT_EMOTES.map((emote) => (
                      <button
                        key={emote}
                        type="button"
                        onClick={() => sendChat(emote, 'emote')}
                        className="px-2.5 py-1 rounded-xl border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:border-[#111827]"
                      >
                        {emote}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleSendChat} className="shrink-0 flex items-center gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      maxLength={160}
                      placeholder="Send message..."
                      className="flex-1 rounded-xl px-3 py-2 text-xs focus:outline-none bg-[#F8FAFC] border-2 border-[#CBD5E1] focus:border-[#111827] text-[#111827] placeholder:text-[#94A3B8]"
                    />
                    <button
                      type="submit"
                      className="p-2.5 rounded-xl cursor-pointer game-btn-blue"
                      aria-label="Send message"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              ) : (
                <div className="flex-1 flex flex-col justify-between min-h-0 gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_CHAT_EMOTES.map((emote) => (
                      <button
                        key={emote}
                        type="button"
                        onClick={() => {
                          tabletopAudio.playTokenMove();
                          triggerSeatBubble(mySeat?.color || currentSeat?.color || 'red', emote);
                        }}
                        className="px-2.5 py-1.5 rounded-xl border text-[11px] font-bold active:scale-95 transition-transform cursor-pointer bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#111827] text-[#334155]"
                      >
                        {emote}
                      </button>
                    ))}
                  </div>
                  <div className="p-2.5 rounded-xl border text-[11px] bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]">
                    Tip: {isNoMercy ? 'Smash Mystery Crates and time Shields before casting an Attack power!' : 'Tap any sticker above to taunt opponents — bots react back too!'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Slide-Up Live Chat & Quick Emotes Sheet */}
      {chatSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs flex items-end justify-center lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Table Chat and Emotes"
          onClick={(e) => {
            if (e.target === e.currentTarget) setChatSheetOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-t-3xl border-t-2 p-4 pb-6 shadow-2xl animate-pop-in flex flex-col max-h-[68dvh] bg-white border-[#111827] text-[#111827]">
            <div className="w-10 h-1 rounded-full mx-auto mb-2.5 bg-[#CBD5E1]" />
            <div className="flex items-center justify-between pb-2.5 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#1D4ED8]" />
                <span className="font-display text-sm font-extrabold text-[#111827]">
                  {isOnline ? 'Live Table Chat & Emotes' : 'Quick Table Emotes'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setChatSheetOpen(false)}
                className="min-h-[34px] min-w-[34px] p-1.5 rounded-xl flex items-center justify-center cursor-pointer bg-[#F1F5F9] text-[#334155]"
                aria-label="Close chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isOnline ? (
              <>
                <div className="flex-1 min-h-[120px] max-h-[220px] overflow-y-auto no-scrollbar py-2.5 space-y-2">
                  {roomMessages.length === 0 ? (
                    <p className="text-xs py-4 text-center text-[#64748B]">
                      No messages yet — send a quick emote below!
                    </p>
                  ) : (
                    roomMessages.map((msg) => (
                      <div key={msg.id} className="text-xs leading-relaxed">
                        <span
                          className="font-extrabold"
                          style={{ color: PLAYER_COLOR_META[msg.senderColor].dark }}
                        >
                          {msg.senderName}
                        </span>
                        <span className="text-[#94A3B8] mx-1">:</span>
                        {renderChatMessageBody(msg)}
                      </div>
                    ))
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2.5">
                  {QUICK_CHAT_EMOTES.map((emote) => (
                    <button
                      key={emote}
                      type="button"
                      onClick={() => {
                        sendChat(emote, 'emote');
                        setChatSheetOpen(false);
                      }}
                      className="px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]"
                    >
                      {emote}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSendChat} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    maxLength={160}
                    placeholder="Type message..."
                    className="flex-1 rounded-xl px-3 py-2.5 text-xs focus:outline-none bg-[#F8FAFC] border-2 border-[#CBD5E1] focus:border-[#111827] text-[#111827] placeholder:text-[#94A3B8]"
                  />
                  <button
                    type="submit"
                    className="p-2.5 rounded-xl cursor-pointer game-btn-blue"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            ) : (
              <div className="pt-3 grid grid-cols-2 gap-2">
                {QUICK_CHAT_EMOTES.map((emote) => (
                  <button
                    key={emote}
                    type="button"
                    onClick={() => {
                      tabletopAudio.playTokenMove();
                      triggerSeatBubble(mySeat?.color || currentSeat?.color || 'red', emote);
                      setChatSheetOpen(false);
                    }}
                    className="px-3 py-3 rounded-xl border text-xs font-bold active:scale-95 transition-transform text-left cursor-pointer bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]"
                  >
                    {emote}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Early Victory / Finish Modal (with Spectate Option) & Final Match Results Screen */}
      {matchSummary && !boardAnimating && !remotePlayback.active && (() => {
        const isFinalScreen = Boolean(matchSummary.isFinalResults || gameStatus === 'finished');
        const myRankNum = matchSummary.finishRank || 1;
        const myOrdinal = formatOrdinalRank(myRankNum);
        const standingsList = matchSummary.standings || buildFinalStandings(seats, tokens);
        const handleDismissSummary = () => {
          if (isFinalScreen) {
            handleLeaveMatch(true);
          } else {
            if (!isPassAndPlay) setIsSpectating(true);
            setMatchSummary(null);
          }
        };

        return (
          <div
            className="fixed inset-0 z-50 bg-[#0F172A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={isFinalScreen ? 'Final Match Results' : 'Match Victory'}
          >
            <div className="relative flex flex-col w-full max-w-md max-h-[88dvh] overflow-hidden rounded-3xl animate-pop-in bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] text-[#111827]">
              {/* Pinned Top Header with Always-Accessible Close (X) Button */}
              <div className="relative shrink-0 px-4 sm:px-5 pt-4 pb-3 border-b border-[#E2E8F0] bg-white">
                {(matchSummary.won || myRankNum === 1) && (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden">
                    {CONFETTI_PIECES.map((c, idx) => (
                      <span
                        key={idx}
                        className="absolute top-0 w-2.5 h-2.5 rounded-sm animate-confetti"
                        style={{
                          left: c.left,
                          backgroundColor: c.color,
                          animationDelay: c.delay,
                        }}
                      />
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleDismissSummary}
                  aria-label={isFinalScreen ? 'Close and return to Home Menu' : 'Close summary'}
                  className="absolute top-3 right-3 z-20 min-h-[44px] min-w-[44px] rounded-2xl border-2 border-[#111827] bg-[#F8FAFC] hover:bg-[#E2E8F0] active:scale-95 text-[#111827] flex items-center justify-center shadow-[0_2px_0_#111827] cursor-pointer transition-all"
                >
                  <X className="w-5 h-5 stroke-[2.5]" />
                </button>

                <div className="relative text-center px-8">
                  <div className="flex flex-wrap items-center justify-center gap-1.5 mb-2">
                    {matchSummary.teamMode && (
                      <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#D97706] text-[#92400E] text-[10px] font-display font-black uppercase tracking-wider">
                        <Users className="w-3 h-3" />
                        2v2 Team Up
                      </div>
                    )}
                    {isNoMercy && noMercyConfig && (
                      <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFE4E6] border border-[#111827] text-[#BE123C] text-[10px] font-display font-black uppercase tracking-wider">
                        <Flame className="w-3 h-3" />
                        No Mercy · {getNoMercyVariantMeta(noMercyConfig.variant).name}
                      </div>
                    )}
                    {isFinalScreen && seats.length > 2 && (
                      <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-display font-black uppercase tracking-wider bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]">
                        <Trophy className="w-3 h-3" />
                        Final Results
                      </div>
                    )}
                    {!isFinalScreen && (
                      <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#DCFCE7] border border-[#059669] text-[10px] font-display font-black uppercase tracking-wider text-[#065F46]">
                        <Eye className="w-3 h-3" />
                        Match Still Live
                      </div>
                    )}
                  </div>
                  <div className="w-14 h-14 rounded-2xl bg-[#FEF9C3] border-2 border-[#111827] text-[#EAB308] mx-auto flex items-center justify-center shadow-xs">
                    {matchSummary.won || myRankNum === 1 ? (
                      <Crown className="w-7 h-7" />
                    ) : myRankNum <= 3 ? (
                      <Trophy className="w-7 h-7 text-[#D97706]" />
                    ) : (
                      <Sparkles className="w-7 h-7 text-[#1D4ED8]" />
                    )}
                  </div>
                  <h2 className="mt-2 font-display text-xl sm:text-2xl font-black tracking-tight text-[#111827] leading-tight">
                    {matchSummary.teamMode && matchSummary.winningTeam
                      ? matchSummary.won
                        ? `${getTeamLabel(matchSummary.winningTeam).toUpperCase()} VICTORY!`
                        : `${getTeamLabel(matchSummary.winningTeam).toUpperCase()} WINS`
                      : !isFinalScreen
                        ? isPassAndPlay
                          ? `${matchSummary.winnerName.toUpperCase()} FINISHED ${myOrdinal.toUpperCase()}!`
                          : myRankNum === 1
                            ? 'CROWN VICTORY!'
                            : `FINISHED ${myOrdinal.toUpperCase()}!`
                        : isPassAndPlay
                          ? `${matchSummary.winnerName.toUpperCase()} WINS!`
                          : matchSummary.won
                            ? 'CROWN VICTORY!'
                            : seats.length > 2
                              ? `${myOrdinal.toUpperCase()} PLACE FINISH`
                              : `${matchSummary.winnerName} WINS`}
                  </h2>
                  <p className="mt-0.5 text-xs font-semibold text-[#64748B]">
                    {!isFinalScreen
                      ? `${remainingActiveSeatsCount} player${remainingActiveSeatsCount === 1 ? '' : 's'} still racing · Watch live or head Home`
                      : `Completed in ${matchSummary.turnsPlayed} turns`}
                  </p>
                </div>
              </div>

              {/* Scrollable Middle Details Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-3 space-y-3">
                {/* Ranked Standings Podium List */}
                {standingsList.length > 0 && (isFinalScreen || standingsList.length > 2) && (
                  <div className="rounded-2xl border-2 p-2.5 space-y-1.5 bg-[#F8FAFC] border-[#E2E8F0]">
                    <div className="px-1 flex items-center justify-between">
                      <span className="text-[10px] font-display font-black uppercase tracking-wider text-[#475569]">
                        {isFinalScreen ? 'Final Standings' : 'Current Standings'}
                      </span>
                      <span className="text-[10px] font-bold text-[#64748B]">
                        Pawns Home
                      </span>
                    </div>
                    {standingsList.map((entry) => {
                      const isSelf = !isPassAndPlay && !entry.isBot && entry.uid === myUid;
                      const seatFinishedNow = entry.finishedTokens === 4;
                      const medalCls =
                        entry.rank === 1
                          ? 'bg-gradient-to-b from-[#FEF08A] to-[#FACC15] border-[#CA8A04] text-[#854D0E]'
                          : entry.rank === 2
                            ? 'bg-gradient-to-b from-[#F1F5F9] to-[#CBD5E1] border-[#64748B] text-[#1E293B]'
                            : entry.rank === 3
                              ? 'bg-gradient-to-b from-[#FED7AA] to-[#FB923C] border-[#C2410C] text-[#7C2D12]'
                              : 'bg-[#E2E8F0] border-[#94A3B8] text-[#475569]';
                      return (
                        <div
                          key={`${entry.uid}-${entry.color}`}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border ${
                            isSelf
                              ? 'bg-[#EFF6FF] border-[#2563EB]'
                              : entry.rank === 1
                                ? 'bg-[#FFFDF0] border-[#FACC15]'
                                : 'bg-white border-[#E2E8F0]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-7 h-6 rounded-lg border text-[11px] font-display font-black inline-flex items-center justify-center shrink-0 ${medalCls}`}
                            >
                              {entry.rank === 1 ? <Crown className="w-3.5 h-3.5" /> : `#${entry.rank}`}
                            </span>
                            <PlayerAvatar
                              avatarId={entry.avatarId}
                              frameId={entry.avatarFrame}
                              size="xs"
                              alt={entry.name}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <span
                                  className="w-2 h-2 rounded-full border border-[#111827]/40 shrink-0"
                                  style={{ backgroundColor: PLAYER_COLOR_META[entry.color].fill }}
                                />
                                <span className="font-display text-xs font-extrabold truncate text-[#111827]">
                                  {entry.name.replace(/\s*\(Bot\)\s*/gi, '')}
                                </span>
                                {matchSummary.teamMode && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[8px] font-display font-black uppercase leading-none shrink-0 border ${
                                      getTeamForColor(entry.color) === 'A'
                                        ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
                                        : 'bg-[#DBEAFE] border-[#3B82F6] text-[#1E40AF]'
                                    }`}
                                  >
                                    {getTeamForColor(entry.color) === 'A' ? 'GOLD' : 'BLUE'}
                                  </span>
                                )}
                                {isSelf && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#1D4ED8] text-white text-[8px] font-display font-black leading-none shrink-0">
                                    YOU
                                  </span>
                                )}
                                {entry.isBot && (
                                  <span className="px-1 py-0.5 rounded text-[8px] font-bold leading-none shrink-0 bg-[#F1F5F9] text-[#64748B]">
                                    BOT
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-mono font-extrabold shrink-0 ${
                              seatFinishedNow ? 'text-[#059669]' : 'text-[#64748B]'
                            }`}
                          >
                            {seatFinishedNow ? '4/4 ✓' : isFinalScreen ? `${entry.finishedTokens}/4` : `${entry.finishedTokens}/4 · Live`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {matchSummary.autoPlayForfeitedRewards && (
                  <div className="rounded-2xl bg-[#FEF3C7] border-2 border-[#D97706] px-3 py-2.5 text-xs font-bold text-[#92400E] flex items-center gap-2">
                    <Bot className="w-4 h-4 shrink-0 text-[#B45309]" />
                    <span>
                      Completed in Auto-Play mode — no Coins, XP, or ELO rewards are awarded.
                    </span>
                  </div>
                )}

                {Boolean(matchSummary.streakBonusCoins && matchSummary.streakBonusCoins > 0) && (
                  <div className="rounded-2xl bg-[#FFF7ED] border-2 border-[#FB923C] px-3 py-2 text-xs font-extrabold text-[#C2410C] flex items-center justify-center gap-1.5">
                    <Flame className="w-4 h-4 shrink-0 fill-current text-[#EA580C]" />
                    <span>
                      {matchSummary.winStreakAfter}-Win Hot Streak · +{matchSummary.streakBonusCoins} Bonus Coins included!
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="p-2.5 rounded-2xl border bg-[#FEF9C3] border-[#FACC15]">
                    <div className="text-[11px] font-bold text-[#854D0E]">Coins</div>
                    <div className="mt-0.5 font-mono tabular-nums text-base font-extrabold text-[#111827]">
                      +{matchSummary.doubledWithAd ? matchSummary.coinsEarned * 2 : matchSummary.coinsEarned}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-2xl border bg-[#DBEAFE] border-[#93C5FD]">
                    <div className="text-[11px] font-bold text-[#1E40AF]">
                      {isPassAndPlay ? 'Place' : 'ELO'}
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-base font-extrabold text-[#111827]">
                      {isPassAndPlay
                        ? myOrdinal
                        : matchSummary.eloDelta >= 0
                          ? `+${matchSummary.eloDelta}`
                          : matchSummary.eloDelta}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-2xl border bg-[#DCFCE7] border-[#86EFAC]">
                    <div className="text-[11px] font-bold text-[#047857]">Captures</div>
                    <div className="mt-0.5 font-mono tabular-nums text-base font-extrabold text-[#111827]">
                      {matchSummary.capturesByPlayer}
                    </div>
                  </div>
                </div>

                {!matchSummary.doubledWithAd &&
                  !matchSummary.autoPlayForfeitedRewards &&
                  matchSummary.coinsEarned > 0 &&
                  !(isPassAndPlay && !isFinalScreen) && (
                    <button
                      type="button"
                      onClick={() =>
                        doubleSummaryCoinsWithAd(matchSummary, () => {
                          doubledRewardRef.current = true;
                          setMatchSummary((prev) => (prev ? { ...prev, doubledWithAd: true } : null));
                          setPersonalFinishSummary((prev) =>
                            prev ? { ...prev, doubledWithAd: true } : null
                          );
                        })
                      }
                      className="min-h-[44px] w-full py-2.5 px-4 rounded-2xl font-display font-extrabold text-sm game-btn-gold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4" />
                      Watch Ad for 2x Coins (+{matchSummary.coinsEarned})
                    </button>
                  )}

                {!matchSummary.doubledWithAd &&
                  !matchSummary.autoPlayForfeitedRewards &&
                  matchSummary.coinsEarned <= 0 &&
                  isFinalScreen &&
                  !isPassAndPlay && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerRewardedAd('match_consolation', () => {
                          doubledRewardRef.current = true;
                          setMatchSummary((prev) => (prev ? { ...prev, doubledWithAd: true } : null));
                          setPersonalFinishSummary((prev) =>
                            prev ? { ...prev, doubledWithAd: true } : null
                          );
                          showToast('+150 Comeback Coins credited!', 'success');
                        })
                      }
                      className="min-h-[44px] w-full py-2.5 px-4 rounded-2xl font-display font-extrabold text-sm game-btn-gold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4" />
                      Watch Ad for +150 Comeback Coins
                    </button>
                  )}

                {/* Add Real Online Opponents as Friends Right After Match */}
                {isOnline &&
                  isFinalScreen &&
                  seats.some((s) => !s.isBot && s.uid !== myUid) && (
                    <div className="rounded-2xl border p-3 space-y-2 bg-[#F8FAFC] border-[#CBD5E1]">
                      <div className="text-[11px] font-display font-extrabold uppercase tracking-wide text-[#475569]">
                        Add Table Opponents
                      </div>
                      <div className="space-y-1.5">
                        {seats
                          .filter((s) => !s.isBot && s.uid !== myUid)
                          .map((opp) => (
                            <div
                              key={opp.uid}
                              className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 bg-white border-[#E2E8F0]"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <PlayerAvatar
                                  avatarId={opp.avatarId}
                                  frameId={opp.avatarFrame}
                                  size="xs"
                                  alt={opp.name}
                                />
                                <span className="font-display text-xs font-extrabold truncate text-[#111827]">
                                  {opp.name}
                                </span>
                              </div>
                              <FriendActionButton
                                target={{
                                  uid: opp.uid,
                                  displayName: opp.name,
                                  avatarId: opp.avatarId,
                                }}
                                compact
                              />
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                {/* One-Tap Shareable Victory Card + WhatsApp / Native Share Row */}
                {isFinalScreen && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={victoryCardBusy}
                      onClick={handleShareVictoryCard}
                      className="min-h-[44px] w-full py-2.5 px-4 rounded-2xl game-btn-blue font-display font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer touch-manipulation disabled:opacity-60"
                    >
                      <ImageIcon className="w-4 h-4" />
                      <span>
                        {victoryCardBusy ? 'Creating Victory Card...' : 'Share Victory Card Image'}
                      </span>
                    </button>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleWhatsAppShareSummary}
                        className="min-h-[42px] py-2 px-3 rounded-2xl game-btn-green font-display font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleNativeShareSummary}
                        className="min-h-[42px] py-2 px-3 rounded-2xl font-display font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer game-btn-white touch-manipulation"
                      >
                        <Share2 className="w-3.5 h-3.5 text-[#1D4ED8]" />
                        <span>Share Result</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Pinned Sticky Bottom Navigation Bar — Always Visible Without Scrolling */}
              <div className="shrink-0 border-t-2 border-[#E2E8F0] bg-white px-4 sm:px-5 py-3">
                {!isFinalScreen ? (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPassAndPlay) setIsSpectating(true);
                        setMatchSummary(null);
                      }}
                      className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl font-display font-extrabold text-sm btn-gloss-sheen cursor-pointer game-btn-blue"
                    >
                      <Eye className="w-4 h-4" />
                      <span>{isPassAndPlay ? 'Continue Match' : 'Spectate Rest of Match'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLeaveMatch(true)}
                      className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl text-sm font-display font-extrabold cursor-pointer game-btn-white"
                    >
                      <Home className="w-4 h-4" />
                      <span>Home Menu</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    {!isOnline && !matchSummary.isTournament && (
                      <button
                        type="button"
                        onClick={handlePracticeRestart}
                        className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl font-display font-extrabold text-sm btn-gloss-sheen cursor-pointer game-btn-blue"
                      >
                        <RotateCcw className="w-4 h-4 shrink-0" />
                        <span>Play Again</span>
                      </button>
                    )}
                    {isOnline && activeRoom && (
                      <button
                        type="button"
                        disabled={rematchLoading}
                        onClick={handleOnlineRematch}
                        className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl font-display font-extrabold text-sm btn-gloss-sheen cursor-pointer disabled:opacity-60 game-btn-blue"
                      >
                        <RotateCcw className="w-4 h-4 shrink-0" />
                        <span>
                          {rematchLoading
                            ? 'Creating...'
                            : activeRoom.visibility === 'private'
                              ? 'Rematch'
                              : 'Play Again'}
                        </span>
                      </button>
                    )}
                    {!isOnline && matchSummary.isTournament && (
                      <button
                        type="button"
                        onClick={() => {
                          closeOfflineMatch();
                          setActiveTab('tournaments');
                          maybeShowInterstitialAfterMatch();
                        }}
                        className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl font-display font-extrabold text-sm cursor-pointer game-btn-blue"
                      >
                        <Crown className="w-4 h-4 shrink-0" />
                        <span>Back to Cup</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleLeaveMatch(true)}
                      className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl text-sm font-display font-extrabold cursor-pointer game-btn-white"
                    >
                      <Home className="w-4 h-4 shrink-0" />
                      <span>Home Menu</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Graceful Online Match Exit Bottom Sheet (non-portaled for zero unmount races on mobile WebView) */}
      {exitConfirmOpen && isOnline && activeRoom && (
        <div
          className="fixed inset-0 z-[75] bg-[#0F172A]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Leave live table"
          onClick={(e) => {
            if (e.target === e.currentTarget && !exitBusy) setExitConfirmOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 animate-pop-in bg-white border-t-2 sm:border-2 border-[#111827] shadow-[0_-4px_24px_rgba(15,23,42,0.28)] sm:shadow-[0_6px_0_#111827] text-[#111827]">
            <div className="mx-auto w-10 h-1.5 rounded-full bg-[#CBD5E1] sm:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-2xl border-2 border-[#111827] flex items-center justify-center shrink-0 ${
                    isNoMercy ? 'bg-[#FFE4E6] text-[#BE123C]' : 'bg-[#FEF9C3] text-[#B45309]'
                  }`}
                >
                  {isNoMercy ? <Zap className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="font-display text-lg font-extrabold leading-tight text-[#111827]">
                      Leave Live Match?
                    </h2>
                    {isNoMercy && (
                      <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[9px] font-display font-black uppercase tracking-wide">
                        No Mercy
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono font-bold text-[#1D4ED8] truncate">
                    Table {activeRoom.roomCode} · Turn {turnCount + 1}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={exitBusy}
                onClick={() => setExitConfirmOpen(false)}
                className="min-h-[38px] min-w-[38px] p-1.5 rounded-xl flex items-center justify-center cursor-pointer bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] touch-manipulation disabled:opacity-50"
                aria-label="Stay in match"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl border p-3 text-xs leading-relaxed bg-[#ECFDF5] border-[#86EFAC] text-[#065F46]">
              <strong>Step Out with Auto-Play</strong> keeps your seat active so you can{' '}
              <strong>Rejoin</strong> from Home anytime. Matches finished in Auto-Play or permanent
              exits earn <strong>no rewards</strong>.
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={exitBusy}
                onClick={() => setExitConfirmOpen(false)}
                className="min-h-[48px] w-full py-2.5 px-4 rounded-2xl font-display font-extrabold text-sm cursor-pointer game-btn-blue touch-manipulation disabled:opacity-60"
              >
                Stay in Match
              </button>
              <button
                type="button"
                disabled={exitBusy}
                onClick={() => void handleLeaveMatch(true)}
                className="min-h-[48px] w-full py-2.5 px-4 rounded-2xl game-btn-gold font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer touch-manipulation disabled:opacity-60"
              >
                <Bot className="w-4 h-4 shrink-0" />
                <span>{exitBusy ? 'Returning Home...' : 'Step Out (Auto-Play On)'}</span>
              </button>
              <button
                type="button"
                disabled={exitBusy}
                onClick={() => void handlePermanentForfeitExit()}
                className="min-h-[48px] w-full py-2.5 px-4 rounded-2xl bg-[#FEE2E2] hover:bg-[#FECACA] text-[#B91C1C] border-2 border-[#111827] shadow-[0_3px_0_#111827] font-display font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors touch-manipulation disabled:opacity-60"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>{exitBusy ? 'Exiting Match...' : 'Exit Match Permanently (No Rewards)'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Offline Pause / Save / End Bottom Sheet (non-portaled for zero unmount races on mobile WebView) */}
      {offlineExitConfirmOpen && !isOnline && offlineMatch && (
        <div
          className="fixed inset-0 z-[75] bg-[#0F172A]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pause offline match"
          onClick={(e) => {
            if (e.target === e.currentTarget && !exitBusy) setOfflineExitConfirmOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 animate-pop-in bg-white border-t-2 sm:border-2 border-[#111827] shadow-[0_-4px_24px_rgba(15,23,42,0.28)] sm:shadow-[0_6px_0_#111827] text-[#111827]">
            <div className="mx-auto w-10 h-1.5 rounded-full bg-[#CBD5E1] sm:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-2xl border-2 border-[#111827] flex items-center justify-center shrink-0 ${
                    isNoMercy ? 'bg-[#FFE4E6] text-[#BE123C]' : 'bg-[#DBEAFE] text-[#1D4ED8]'
                  }`}
                >
                  <Pause className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="font-display text-lg font-extrabold leading-tight text-[#111827]">
                      Pause Match?
                    </h2>
                    {isNoMercy && (
                      <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[9px] font-display font-black uppercase tracking-wide">
                        No Mercy
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono font-bold text-[#475569] truncate">
                    Turn {turnCount + 1} · {isNoMercy ? 'No Mercy Arena' : isPassAndPlay ? 'Pass & Play' : 'VS Computer'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={exitBusy}
                onClick={() => setOfflineExitConfirmOpen(false)}
                className="min-h-[38px] min-w-[38px] p-1.5 rounded-xl flex items-center justify-center cursor-pointer bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] touch-manipulation disabled:opacity-50"
                aria-label="Stay in match"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl border p-3 text-xs leading-relaxed bg-[#EFF6FF] border-[#93C5FD] text-[#1E3A8A]">
              Pause &amp; save your current board progress to Home so you can resume right from this turn later.
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={exitBusy}
                onClick={() => setOfflineExitConfirmOpen(false)}
                className="min-h-[48px] w-full py-2.5 px-4 rounded-2xl font-display font-extrabold text-sm cursor-pointer game-btn-blue touch-manipulation disabled:opacity-60"
              >
                Stay in Match
              </button>
              <button
                type="button"
                disabled={exitBusy}
                onClick={handlePauseOfflineToHome}
                className="min-h-[48px] w-full py-2.5 px-4 rounded-2xl game-btn-gold font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer touch-manipulation disabled:opacity-60"
              >
                <Pause className="w-4 h-4 shrink-0" />
                <span>{exitBusy ? 'Saving...' : 'Pause & Save to Home'}</span>
              </button>
              <button
                type="button"
                disabled={exitBusy}
                onClick={() => void handleLeaveMatch(true)}
                className="min-h-[48px] w-full py-2.5 px-4 rounded-2xl bg-[#FEE2E2] hover:bg-[#FECACA] text-[#B91C1C] border-2 border-[#111827] shadow-[0_3px_0_#111827] font-display font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors touch-manipulation disabled:opacity-60"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>{exitBusy ? 'Ending Match...' : 'End Match Permanently'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <NoMercyQuickCoach open={nmCoachOpen} onDismiss={handleDismissNmCoach} />
    </div>
  );
}
