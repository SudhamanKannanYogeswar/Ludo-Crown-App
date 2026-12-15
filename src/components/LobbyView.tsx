import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  Bot,
  Check,
  Coins,
  Crown,
  Flame,
  Gift,
  KeyRound,
  LifeBuoy,
  LogOut,
  Pause,
  Play,
  PlaySquare,
  PlusSquare,
  RefreshCw,
  Send,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Timer,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { FEATURE_FLAGS } from '../config/featureFlags';
import { useApp } from '../contexts/AppContext';
import {
  getSeasonalCountdownLabel,
  getTodayDateString,
  HERO_STUDIO_BOARD_IMAGE,
  MODE_DUEL1V1_IMAGE,
  MODE_PASSPLAY_IMAGE,
  MODE_VSBOT_IMAGE,
  SEASONAL_CHIBI_PIN_SKINS,
  SEASONAL_EVENT_INFO,
} from '../data/catalog';
import {
  ALL_NO_MERCY_POWER_IDS,
  createDefaultNoMercyConfig,
  DEFAULT_CUSTOM_DRAFT_POWERS,
  getNoMercyPowerDef,
  getNoMercyVariantMeta,
  getPowersByCategory,
  NO_MERCY_CATEGORY_META,
  NO_MERCY_VARIANT_LIST,
} from '../data/noMercyCatalog';
import {
  formatInviteCountdown,
  getInviteRemainingMs,
  peekRoomByCode,
  resolvePlayerPresence,
} from '../services/firestoreService';
import {
  AiDifficulty,
  GameMode,
  NoMercyConfig,
  NoMercyPowerCategory,
  NoMercyPowerId,
  NoMercyVariant,
  RoomDoc,
} from '../types';
import { NO_MERCY_DAILY_MISSIONS } from '../services/noMercyMissionsService';
import { NoMercyHeroMiniAnimation, NoMercyModeLogo } from './NoMercyFunVisuals';
import { NoMercyPowerIcon } from './NoMercyPowerHud';
import { PinSkinEmblem } from './PinSkinEmblem';

const CATEGORIES: NoMercyPowerCategory[] = ['attack', 'defense', 'control', 'utility'];
const CHASE_MINUTES = [3, 4, 5] as const;

function getInitials(name: string): string {
  const cleaned = name.replace(/\s*\(Bot\)\s*/gi, ' ').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return cleaned.slice(0, 2).toUpperCase() || 'PL';
}

const FRIEND_BADGE_STYLES = [
  'bg-gradient-to-b from-[#F43F5E] to-[#BE123C] text-white',
  'bg-gradient-to-b from-[#1EA84C] to-[#166534] text-white',
  'bg-gradient-to-b from-[#FFF066] to-[#F59E0B] text-[#111827]',
  'bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8] text-white',
];

function getVariantBadgeStyle(variant: NoMercyVariant): {
  selectedCard: string;
  idleCard: string;
} {
  switch (variant) {
    case 'classic_chaos':
      return {
        selectedCard:
          'bg-gradient-to-b from-[#FEF08A] to-[#FDE047] border-2 border-[#111827] shadow-[0_3px_0_#111827]',
        idleCard:
          'bg-[#FFFDF0] border-2 border-[#FDE047] hover:border-[#111827]',
      };
    case 'custom_draft':
      return {
        selectedCard:
          'bg-gradient-to-b from-[#DBEAFE] to-[#93C5FD] border-2 border-[#111827] shadow-[0_3px_0_#111827]',
        idleCard:
          'bg-[#F0F9FF] border-2 border-[#93C5FD] hover:border-[#111827]',
      };
    case 'battle_royale':
      return {
        selectedCard:
          'bg-gradient-to-b from-[#FFE4E6] to-[#FDA4AF] border-2 border-[#111827] shadow-[0_3px_0_#111827]',
        idleCard:
          'bg-[#FFF1F2] border-2 border-[#FDA4AF] hover:border-[#111827]',
      };
    case 'chase_leader':
      return {
        selectedCard:
          'bg-gradient-to-b from-[#DCFCE7] to-[#86EFAC] border-2 border-[#111827] shadow-[0_3px_0_#111827]',
        idleCard:
          'bg-[#F0FDF4] border-2 border-[#86EFAC] hover:border-[#111827]',
      };
  }
}

interface LobbyViewProps {
  onOpenWheel: () => void;
  onOpenAdPolicy: () => void;
}

export function LobbyView({ onOpenWheel, onOpenAdPolicy }: LobbyViewProps) {
  const {
    isSignedIn,
    profile,
    wallet,
    arenaMode,
    setArenaMode,
    openRooms,
    myActiveRooms,
    pausedOfflineSnapshot,
    refreshOpenRooms,
    startQuickMatchmaking,
    createPrivateRoom,
    joinRoom,
    rejoinActiveRoom,
    forfeitActiveRoom,
    launchOfflinePractice,
    resumeOfflineMatch,
    clearOfflineGameSnapshot,
    claimDailyStreak,
    noMercyMissions,
    triggerRewardedAd,
    pendingNoMercyBonusPower,
    claimNoMercyStarterPowerAd,
    signingIn,
    signInWithGoogle,
    crownPassTier,
    crownPassClaimableCount,
    setActiveTab,
    setAtelierSection,
    showToast,
    leaderboard,
    presenceNowMs,
    friendships,
    incomingInvites,
    inviteFriendToPlay,
    acceptRoomInvite,
    declineRoomInvite,
    pendingDeepLinkRoomCode,
    clearPendingDeepLinkRoom,
  } = useApp();

  const [mode, setMode] = useState<GameMode>('classic');
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(4);
  const [stake, setStake] = useState<100 | 250 | 500>(100);
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('tactical');
  const [noMercyConfig, setNoMercyConfig] = useState<NoMercyConfig>(() =>
    createDefaultNoMercyConfig('classic_chaos')
  );
  const noMercyRulesetSectionRef = useRef<HTMLDivElement | null>(null);
  const noMercyPlayActionsRef = useRef<HTMLDivElement | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmExitRoomId, setConfirmExitRoomId] = useState<string | null>(null);

  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [optionsModalOpen, setOptionsModalOpen] = useState(false);
  const [randomMatchModalOpen, setRandomMatchModalOpen] = useState(false);
  const [randomMatchPlayers, setRandomMatchPlayers] = useState<2 | 3 | 4>(2);
  const [randomMatchTeamMode, setRandomMatchTeamMode] = useState(false);
  const [privateTeamMode, setPrivateTeamMode] = useState(false);
  const [nmTeamMode, setNmTeamMode] = useState(false);
  const [vsBotModalOpen, setVsBotModalOpen] = useState(false);
  const [vsBotFormat, setVsBotFormat] = useState<'1v1' | '4p' | '2v2'>('1v1');
  const [passPlayModalOpen, setPassPlayModalOpen] = useState(false);
  const [noMercyDeckModalOpen, setNoMercyDeckModalOpen] = useState(false);
  const [socialTablesModalOpen, setSocialTablesModalOpen] = useState(false);
  const [passPlayCount, setPassPlayCount] = useState<2 | 3 | 4>(4);
  const [passPlayMode, setPassPlayMode] = useState<GameMode>('classic');
  const [passPlayNames, setPassPlayNames] = useState<string[]>([
    '',
    'Player 2',
    'Player 3',
    'Player 4',
  ]);
  const [passPlaySeatBot, setPassPlaySeatBot] = useState<boolean[]>([false, false, false, false]);
  const [joinCode, setJoinCode] = useState('');
  const [joinPreview, setJoinPreview] = useState<{
    code: string;
    loading: boolean;
    room: RoomDoc | null;
  }>({ code: '', loading: false, room: null });

  const isNoMercyTab = arenaMode === 'no_mercy';
  const activeNoMercyConfig = isNoMercyTab ? noMercyConfig : undefined;
  const activeVariantMeta = getNoMercyVariantMeta(noMercyConfig.variant);

  const handleSelectArenaTab = (tab: 'classic' | 'no_mercy') => {
    setArenaMode(tab);
  };

  useEffect(() => {
    const cleaned = joinCode.trim().toUpperCase();
    if (!joinModalOpen || !isSignedIn || cleaned.length !== 6) {
      setJoinPreview({ code: cleaned, loading: false, room: null });
      return;
    }
    let cancelled = false;
    setJoinPreview({ code: cleaned, loading: true, room: null });
    peekRoomByCode(cleaned)
      .then((room) => {
        if (!cancelled) {
          setJoinPreview({ code: cleaned, loading: false, room });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setJoinPreview({ code: cleaned, loading: false, room: null });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [joinCode, joinModalOpen, isSignedIn]);

  useEffect(() => {
    const hasOpenModal =
      joinModalOpen ||
      optionsModalOpen ||
      randomMatchModalOpen ||
      vsBotModalOpen ||
      passPlayModalOpen ||
      noMercyDeckModalOpen ||
      socialTablesModalOpen ||
      Boolean(confirmExitRoomId);
    if (!hasOpenModal) return;

    const closeAllModals = () => {
      setJoinModalOpen(false);
      setOptionsModalOpen(false);
      setRandomMatchModalOpen(false);
      setVsBotModalOpen(false);
      setPassPlayModalOpen(false);
      setNoMercyDeckModalOpen(false);
      setSocialTablesModalOpen(false);
      setConfirmExitRoomId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAllModals();
    };
    const onHardwareBack = (e: Event) => {
      e.preventDefault();
      closeAllModals();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ludo:hardware-back', onHardwareBack);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ludo:hardware-back', onHardwareBack);
    };
  }, [
    joinModalOpen,
    optionsModalOpen,
    randomMatchModalOpen,
    vsBotModalOpen,
    passPlayModalOpen,
    noMercyDeckModalOpen,
    socialTablesModalOpen,
    confirmExitRoomId,
  ]);

  useEffect(() => {
    if (isSignedIn) {
      refreshOpenRooms().catch(() => {});
    }
  }, [isSignedIn, refreshOpenRooms]);

  const today = getTodayDateString();
  const dailyChestReady = wallet.lastDailyClaimDate !== today;
  const hasClaimableNoMercyMission = useMemo(
    () =>
      NO_MERCY_DAILY_MISSIONS.some(
        (m) =>
          !noMercyMissions.claimedIds.includes(m.id) &&
          (noMercyMissions.progress[m.metric] || 0) >= m.target
      ),
    [noMercyMissions]
  );

  const profileLookup = useMemo(() => {
    const map = new Map<string, (typeof leaderboard)[number]>();
    leaderboard.forEach((p) => map.set(p.uid, p));
    return map;
  }, [leaderboard]);

  const acceptedFriendsWithPresence = useMemo(() => {
    return friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => {
        const isRequester = f.requesterUid === profile.uid;
        const friendUid = isRequester ? f.recipientUid : f.requesterUid;
        const friendName = isRequester ? f.recipientName : f.requesterName;
        const friendProfile = profileLookup.get(friendUid);
        const presence = resolvePlayerPresence(friendProfile, presenceNowMs);
        return {
          friendship: f,
          friendUid,
          friendName,
          friendProfile,
          presence,
        };
      })
      .sort((a, b) => {
        const rank = (s: 'online' | 'in_match' | 'offline') =>
          s === 'online' ? 0 : s === 'in_match' ? 1 : 2;
        const diff = rank(a.presence.status) - rank(b.presence.status);
        if (diff !== 0) return diff;
        return (b.friendProfile?.lastActiveMs || 0) - (a.friendProfile?.lastActiveMs || 0);
      });
  }, [friendships, profile.uid, profileLookup, presenceNowMs]);

  const onlineFriendsCount = useMemo(
    () => acceptedFriendsWithPresence.filter((entry) => entry.presence.isOnline).length,
    [acceptedFriendsWithPresence]
  );

  const activePowerDeckDefs = useMemo(() => {
    const ids =
      noMercyConfig.variant === 'custom_draft'
        ? noMercyConfig.enabledPowers
        : ALL_NO_MERCY_POWER_IDS;
    return ids.map((id) => getNoMercyPowerDef(id));
  }, [noMercyConfig.variant, noMercyConfig.enabledPowers]);

  const scrollToNoMercyModePlayArea = () => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';

    requestAnimationFrame(() => {
      const rulesetEl = noMercyRulesetSectionRef.current;
      if (!rulesetEl) return;
      const scrollContainer = rulesetEl.closest('main');
      if (scrollContainer) {
        const containerRect = scrollContainer.getBoundingClientRect();
        const rulesetRect = rulesetEl.getBoundingClientRect();
        const playActionsRect = noMercyPlayActionsRef.current?.getBoundingClientRect();
        const actionsClippedBelow = Boolean(
          playActionsRect && playActionsRect.bottom > containerRect.bottom - 8
        );
        const rulesetOffsetFromTop = rulesetRect.top - containerRect.top;

        // Scroll smoothly so "Pick Arena Ruleset" sits neatly near the top and all Play options
        // (Find Random Match, Create Room, Join Code, vs Bot, Pass & Play) sit comfortably in view.
        if (actionsClippedBelow || rulesetOffsetFromTop > 36 || rulesetOffsetFromTop < 0) {
          const desiredTop = Math.max(0, scrollContainer.scrollTop + rulesetOffsetFromTop - 10);
          scrollContainer.scrollTo({ top: desiredTop, behavior });
        }
      } else {
        rulesetEl.scrollIntoView({ behavior, block: 'start' });
      }
    });
  };

  const handleSelectVariant = (variant: NoMercyVariant) => {
    setNoMercyConfig((prev) => ({
      ...prev,
      enabled: true,
      variant,
      enabledPowers:
        variant === 'custom_draft'
          ? prev.enabledPowers.length >= 3
            ? prev.enabledPowers
            : [...DEFAULT_CUSTOM_DRAFT_POWERS]
          : [...ALL_NO_MERCY_POWER_IDS],
    }));
    scrollToNoMercyModePlayArea();
  };

  const handleTogglePower = (powerId: NoMercyPowerId) => {
    setNoMercyConfig((prev) => {
      const exists = prev.enabledPowers.includes(powerId);
      if (exists && prev.enabledPowers.length <= 3) {
        return prev;
      }
      const nextPowers = exists
        ? prev.enabledPowers.filter((id) => id !== powerId)
        : [...prev.enabledPowers, powerId];
      return {
        ...prev,
        enabled: true,
        enabledPowers: nextPowers,
      };
    });
  };

  const handleCreatePrivate = async (overrideTeamMode?: boolean) => {
    if (!isSignedIn) {
      await signInWithGoogle();
      return;
    }
    const useTeamMode =
      typeof overrideTeamMode === 'boolean'
        ? overrideTeamMode
        : isNoMercyTab
          ? nmTeamMode
          : privateTeamMode;
    setBusyAction('private');
    try {
      await createPrivateRoom({
        mode,
        maxPlayers: useTeamMode ? 4 : playerCount,
        entryStake: stake,
        ...(useTeamMode ? { teamMode: true } : {}),
        ...(activeNoMercyConfig ? { noMercy: activeNoMercyConfig } : {}),
      });
    } catch {
      // Friendly error toast already surfaced by AppContext
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickOnlineMode = async (
    targetPlayers: 2 | 3 | 4,
    actionKey = 'random_online',
    teamMode = false
  ) => {
    if (!isSignedIn) {
      await signInWithGoogle();
      return;
    }
    setBusyAction(actionKey);
    try {
      setRandomMatchModalOpen(false);
      await startQuickMatchmaking({
        mode,
        maxPlayers: teamMode ? 4 : targetPlayers,
        entryStake: stake,
        ...(teamMode ? { teamMode: true } : {}),
        ...(activeNoMercyConfig ? { noMercy: activeNoMercyConfig } : {}),
      });
    } catch {
      // Friendly error toast already surfaced by AppContext
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length !== 6) return;
    if (!isSignedIn) {
      await signInWithGoogle();
      return;
    }
    setBusyAction('join');
    try {
      await joinRoom(cleaned);
      setJoinCode('');
      setJoinModalOpen(false);
    } finally {
      setBusyAction(null);
    }
  };

  const handleInviteFriend = async (friendUid: string, friendName: string) => {
    setBusyAction(`invite_${friendUid}`);
    try {
      await inviteFriendToPlay(friendUid, friendName);
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenPassPlay = () => {
    setPassPlayNames((prev) => [
      prev[0]?.trim() || profile.displayName || 'Player 1',
      prev[1] || 'Player 2',
      prev[2] || 'Player 3',
      prev[3] || 'Player 4',
    ]);
    setPassPlayModalOpen(true);
  };

  const handleLaunchPassPlay = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedNames = Array.from({ length: passPlayCount }, (_, idx) => {
      const raw = (passPlayNames[idx] || '').trim().slice(0, 18);
      return raw || (idx === 0 ? profile.displayName || 'Player 1' : `Player ${idx + 1}`);
    });
    const seatIsBot = Array.from({ length: passPlayCount }, (_, idx) =>
      idx === 0 ? false : Boolean(passPlaySeatBot[idx])
    );
    setPassPlayModalOpen(false);
    launchOfflinePractice({
      mode: passPlayMode,
      playerCount: passPlayCount,
      difficulty: aiDifficulty,
      ...(activeNoMercyConfig ? { noMercy: activeNoMercyConfig } : {}),
      passAndPlay: {
        playerCount: passPlayCount,
        playerNames: cleanedNames,
        seatIsBot,
      },
    });
  };

  const hasPausedOffline = Boolean(
    pausedOfflineSnapshot && pausedOfflineSnapshot.status === 'playing'
  );

  return (
    <div className="min-h-full transition-colors duration-300">
      <div
        className={`max-w-[1060px] mx-auto px-3 sm:px-6 ${
          isNoMercyTab
            ? 'min-h-full py-1.5 sm:py-3 pb-3 flex flex-col gap-1.5 sm:gap-2.5'
            : 'py-3 sm:py-4 pb-6 space-y-3.5 sm:space-y-4'
        }`}
      >
        {/* TOP MODE SWITCHER (Classic Ludo <-> No Mercy) — Bright Classic Ludo Light Theme */}
        <div
          role="tablist"
          aria-label="Select Ludo game arena"
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault();
              handleSelectArenaTab(isNoMercyTab ? 'classic' : 'no_mercy');
            }
          }}
          className="shrink-0 grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white/95 border-2 border-[#111827] shadow-[0_4px_0_#111827]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isNoMercyTab}
            onClick={() => handleSelectArenaTab('classic')}
            className={`min-h-[42px] sm:min-h-[44px] px-3 py-1.5 rounded-xl font-display text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-all ${
              !isNoMercyTab
                ? 'game-btn-blue text-white'
                : 'text-[#334155] hover:text-[#111827] hover:bg-[#F1F5F9]'
            }`}
          >
            <Crown className={`w-4 h-4 shrink-0 ${!isNoMercyTab ? 'text-[#FFF066]' : 'text-[#2563EB]'}`} />
            <span>Classic Ludo</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={isNoMercyTab}
            onClick={() => handleSelectArenaTab('no_mercy')}
            className={`min-h-[42px] sm:min-h-[44px] px-3 py-1.5 rounded-xl font-display text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-all ${
              isNoMercyTab
                ? 'game-btn-crimson text-white'
                : 'bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3] hover:bg-[#FFE4E6]'
            }`}
          >
            <Flame
              className={`w-4 h-4 shrink-0 ${
                isNoMercyTab ? 'text-[#FEF08A] fill-[#FEF08A]' : 'text-[#E11D48]'
              }`}
            />
            <span>No Mercy</span>
          </button>
        </div>

        {/* Compact Single-Row Paused Offline Match Banner */}
        {hasPausedOffline && pausedOfflineSnapshot && (
          <div
            role="status"
            className="shrink-0 rounded-2xl border-2 px-2.5 sm:px-3 py-1.5 flex items-center justify-between gap-2 animate-pop-in bg-gradient-to-r from-[#EFF6FF] via-[#DBEAFE] to-[#FEF9C3] border-[#111827] shadow-[0_3px_0_#111827] text-[#111827]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-7 h-7 rounded-xl border-2 border-[#111827] flex items-center justify-center shrink-0 text-white ${
                  pausedOfflineSnapshot.noMercy?.enabled
                    ? 'bg-gradient-to-b from-[#F43F5E] to-[#BE123C]'
                    : 'bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8]'
                }`}
              >
                {pausedOfflineSnapshot.noMercy?.enabled ? (
                  <Zap className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Pause className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-xs font-extrabold truncate">
                    {pausedOfflineSnapshot.noMercy?.enabled ? 'Paused No Mercy' : 'Paused Match'}
                  </span>
                  {pausedOfflineSnapshot.config.teamMode && (
                    <span className="px-1.5 py-0.5 rounded-md text-[9px] font-display font-black leading-none bg-[#FEF08A] border border-[#111827] text-[#111827] shrink-0">
                      2v2 TEAM
                    </span>
                  )}
                  <span className="px-1.5 py-0.5 rounded-md text-[9px] font-mono font-black leading-none bg-white border border-[#111827] text-[#1D4ED8] shrink-0">
                    T{pausedOfflineSnapshot.turnCount + 1}
                  </span>
                </div>
                <div className="text-[10px] font-semibold truncate text-[#475569] leading-tight">
                  {pausedOfflineSnapshot.config.passAndPlay
                    ? `${pausedOfflineSnapshot.config.passAndPlay.playerCount}P Pass & Play`
                    : pausedOfflineSnapshot.config.teamMode
                      ? '2v2 Team Up vs Bots'
                      : `${pausedOfflineSnapshot.config.playerCount === 2 ? '1v1' : `${pausedOfflineSnapshot.config.playerCount}P`} vs Bot`}{' '}
                  ·{' '}
                  {pausedOfflineSnapshot.noMercy?.enabled
                    ? getNoMercyVariantMeta(pausedOfflineSnapshot.noMercy.variant).name
                    : pausedOfflineSnapshot.config.mode === 'quick'
                      ? 'Quick'
                      : 'Classic'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={clearOfflineGameSnapshot}
                className="min-h-[34px] px-2.5 py-1 rounded-xl font-display font-extrabold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors bg-white hover:bg-[#FEE2E2] text-[#B91C1C] border-2 border-[#111827] shadow-[0_2px_0_#111827]"
                title="Discard paused offline match"
              >
                <Trash2 className="w-3 h-3 shrink-0" />
                <span className="hidden xs:inline">Discard</span>
              </button>
              <button
                type="button"
                onClick={resumeOfflineMatch}
                className="min-h-[34px] px-3 py-1 rounded-xl font-display font-extrabold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap game-btn-blue"
              >
                <Play className="w-3 h-3 fill-current shrink-0" />
                <span>Resume</span>
              </button>
            </div>
          </div>
        )}

        {/* Compact Single-Row Active Online Room Banner — strictly 1 active match at any instant */}
        {isSignedIn && myActiveRooms.length > 0 && (
          <div className="shrink-0 animate-pop-in">
            {myActiveRooms.slice(0, 1).map((room) => {
              const isPlayingRoom = room.status === 'playing';
              const mySeatInRoom = room.seats.find((s) => !s.isBot && s.uid === profile.uid);
              const myFinishRank = mySeatInRoom?.finishRank;
              const currentTurnSeat = room.seats[room.turnIndex];
              const isMyTurnNow =
                isPlayingRoom &&
                !myFinishRank &&
                currentTurnSeat &&
                !currentTurnSeat.isBot &&
                currentTurnSeat.uid === profile.uid &&
                !mySeatInRoom?.autoPlay;
              const autoPlayOn =
                isPlayingRoom &&
                !myFinishRank &&
                Boolean(mySeatInRoom?.autoPlay || mySeatInRoom?.away);

              return (
                <div
                  key={room.id}
                  role="status"
                  className="rounded-2xl border-2 px-2.5 sm:px-3 py-1.5 flex items-center justify-between gap-2 bg-gradient-to-r from-[#F0FDF4] via-[#DCFCE7] to-[#FEF9C3] border-[#111827] shadow-[0_3px_0_#111827] text-[#111827]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="relative w-7 h-7 rounded-xl bg-gradient-to-b from-[#1EA84C] to-[#166534] text-white border-2 border-[#111827] flex items-center justify-center shrink-0">
                      {myFinishRank ? (
                        <Crown className="w-3.5 h-3.5 text-[#FEF08A]" />
                      ) : autoPlayOn ? (
                        <Bot className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3 h-3 fill-current" />
                      )}
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#16A34A] border border-white" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded-md bg-white border border-[#111827] font-mono text-[10px] font-black text-[#1D4ED8] leading-none">
                          {room.roomCode}
                        </span>
                        {room.noMercy?.enabled && (
                          <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[9px] font-display font-black leading-none">
                            NO MERCY
                          </span>
                        )}
                        {room.teamMode && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#FEF08A] border border-[#111827] text-[#111827] text-[9px] font-display font-black leading-none">
                            2v2 TEAM
                          </span>
                        )}
                        {isMyTurnNow && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#1D4ED8] text-white text-[9px] font-display font-extrabold leading-none animate-pulse">
                            Your Turn
                          </span>
                        )}
                        {autoPlayOn && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#FEF3C7] border border-[#D97706] text-[9px] font-display font-extrabold text-[#B45309] leading-none">
                            Auto
                          </span>
                        )}
                        {myFinishRank && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#FEF08A] border border-[#CA8A04] text-[9px] font-display font-extrabold text-[#854D0E] leading-none">
                            #{myFinishRank}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-semibold truncate mt-0.5 text-[#475569] leading-tight">
                        {isPlayingRoom
                          ? `${room.teamMode ? '2v2 Team' : `${room.maxPlayers}P`} · Turn ${room.turnCount + 1}${autoPlayOn ? ' · Bot active' : ''}`
                          : `Waiting · ${room.seats.length}/${room.maxPlayers} seats`}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!myFinishRank && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={async () => {
                          if (confirmExitRoomId !== room.id) {
                            setConfirmExitRoomId(room.id);
                            return;
                          }
                          setConfirmExitRoomId(null);
                          setBusyAction(`exit_${room.id}`);
                          try {
                            await forfeitActiveRoom(room.id);
                          } finally {
                            setBusyAction(null);
                          }
                        }}
                        className={`min-h-[34px] px-2.5 py-1 rounded-xl font-display font-extrabold text-[11px] border-2 border-[#111827] shadow-[0_2px_0_#111827] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60 transition-colors ${
                          confirmExitRoomId === room.id
                            ? 'bg-[#E11D48] text-white'
                            : 'bg-white hover:bg-[#FEE2E2] text-[#B91C1C]'
                        }`}
                        title="Exit match permanently (no rewards)"
                      >
                        <LogOut className="w-3 h-3" />
                        <span>
                          {busyAction === `exit_${room.id}`
                            ? '...'
                            : confirmExitRoomId === room.id
                              ? 'Sure?'
                              : 'Exit'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={async () => {
                        setConfirmExitRoomId(null);
                        setBusyAction(`rejoin_${room.id}`);
                        try {
                          await rejoinActiveRoom(room.id);
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-xl font-display font-extrabold text-[11px] game-btn-blue cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      {busyAction === `rejoin_${room.id}`
                        ? '...'
                        : myFinishRank
                          ? 'Watch'
                          : 'Rejoin'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pending WhatsApp / Deep-Link Invite Banner for Guests */}
        {!isSignedIn && pendingDeepLinkRoomCode && (
          <div className="rounded-3xl bg-gradient-to-r from-[#DBEAFE] via-[#E0F2FE] to-[#FEF9C3] border-2 border-[#111827] shadow-[0_5px_0_#111827] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 animate-pop-in text-[#111827]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#1D4ED8] text-white border-2 border-[#111827] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-extrabold text-[#111827]">
                  Table {pendingDeepLinkRoomCode} is waiting for you!
                </div>
                <div className="text-xs text-[#334155] font-semibold">
                  Sign in with Google to jump straight into your friend&apos;s room.
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-1.5 shrink-0">
              <button
                type="button"
                disabled={signingIn}
                onClick={() => signInWithGoogle()}
                className="min-h-[44px] px-4 py-2 rounded-xl font-display font-extrabold text-xs game-btn-blue btn-gloss-sheen cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {signingIn ? 'Signing in...' : 'Sign In & Join'}
              </button>
              <button
                type="button"
                onClick={() => clearPendingDeepLinkRoom()}
                className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-white border-2 border-[#111827] text-[#475569] hover:text-[#E11D48] cursor-pointer flex items-center justify-center"
                aria-label="Dismiss deep link invite"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Live Incoming Room Invite Banner right at the top of Home */}
        {incomingInvites.length > 0 && (
          <div className="rounded-3xl bg-gradient-to-r from-[#FFF066] via-[#FDE047] to-[#FEF08A] border-2 border-[#111827] shadow-[0_5px_0_#111827] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 animate-pop-in animate-pulse-glow-gold text-[#111827]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-gradient-to-b from-[#FF5E7E] to-[#E11D48] text-white border-2 border-[#111827] font-display font-black text-xs flex items-center justify-center shrink-0 shadow-xs">
                {getInitials(incomingInvites[0].fromName)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-display text-sm font-extrabold text-[#111827]">
                    {incomingInvites[0].fromName} invited you to a table!
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/90 border border-[#111827] font-mono text-[10px] font-extrabold text-[#B45309] leading-none">
                    Expires in{' '}
                    {formatInviteCountdown(getInviteRemainingMs(incomingInvites[0], presenceNowMs))}
                  </span>
                </div>
                <div className="font-mono text-xs text-[#334155] font-bold truncate">
                  Room {incomingInvites[0].roomCode} ·{' '}
                  {incomingInvites[0].teamMode ? '2v2 Team Up · ' : ''}
                  {incomingInvites[0].seatsCount}/{incomingInvites[0].maxPlayers} seats
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => acceptRoomInvite(incomingInvites[0])}
                className="min-h-[44px] px-4 py-2 rounded-xl font-display font-extrabold text-xs game-btn-blue btn-gloss-sheen cursor-pointer whitespace-nowrap"
              >
                Join
              </button>
              <button
                type="button"
                onClick={() => declineRoomInvite(incomingInvites[0].id)}
                className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-white border-2 border-[#111827] text-[#475569] hover:text-[#E11D48] cursor-pointer flex items-center justify-center"
                aria-label="Dismiss invite"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Responsive Layout: Single crisp column on mobile, clean 12-col split on desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
          {/* LEFT / PRIMARY COLUMN (7 cols on desktop) */}
          <div className="lg:col-span-7 space-y-3.5 sm:space-y-5">
            {isNoMercyTab ? (
              /* ==============================================================
                 NO MERCY ARENA HUB — BRIGHT CLASSIC LUDO LIGHT THEME
                 Clean, simplified single-screen layout with animated power showcase
                 ============================================================== */
              <section className="relative studio-card rounded-3xl p-3 sm:p-4 space-y-2.5 sm:space-y-3 text-[#111827] animate-pop-in">
                {/* Animated Power-Action Hero Showcase */}
                <div className="relative rounded-2xl overflow-hidden border-2 border-[#111827] bg-gradient-to-br from-[#38BDF8] via-[#60A5FA] to-[#FACC15] h-[112px] sm:h-[148px] shadow-[inset_0_2px_0_rgba(255,255,255,0.5)]">
                  <NoMercyHeroMiniAnimation />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0F172A]/72 via-[#0F172A]/24 to-transparent"
                  />

                  <div className="absolute top-2 inset-x-2.5 z-10 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FACC15] text-[#111827] border-2 border-[#111827] text-[10px] font-display font-black uppercase tracking-wider shadow-xs whitespace-nowrap">
                      <Zap className="w-3 h-3 fill-current shrink-0" />
                      {ALL_NO_MERCY_POWER_IDS.length} Powers
                    </span>

                    <button
                      type="button"
                      onClick={() => setOptionsModalOpen(true)}
                      className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/95 hover:bg-[#FEF08A] border-2 border-[#111827] text-[10px] font-display font-extrabold text-[#111827] cursor-pointer whitespace-nowrap shadow-xs"
                      title="Change Players, Stake & Bot Skill"
                    >
                      <SlidersHorizontal className="w-3 h-3 text-[#2563EB] shrink-0" />
                      <span>
                        {playerCount}P · {stake}c
                      </span>
                    </button>
                  </div>

                  <div className="absolute bottom-2 left-2.5 z-10">
                    <h1 className="font-display text-lg sm:text-2xl font-black tracking-tight text-white leading-none drop-shadow-[0_2px_2px_rgba(15,23,42,0.75)]">
                      Ludo No Mercy
                    </h1>
                  </div>
                </div>

                {/* Pick Arena Ruleset (Clean Light-Tinted 2x2 Grid) */}
                <div ref={noMercyRulesetSectionRef} className="space-y-1.5 scroll-mt-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-xs sm:text-sm font-extrabold text-[#111827]">
                      Pick Arena Ruleset
                    </h2>

                    {noMercyConfig.variant === 'chase_leader' ? (
                      <div className="flex items-center gap-1" role="group" aria-label="Chase duration">
                        {CHASE_MINUTES.map((mins) => {
                          const ms = mins * 60_000;
                          const active = noMercyConfig.chaseDurationMs === ms;
                          return (
                            <button
                              key={mins}
                              type="button"
                              onClick={() =>
                                setNoMercyConfig((prev) => ({ ...prev, chaseDurationMs: ms }))
                              }
                              className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-black cursor-pointer transition border ${
                                active
                                  ? 'game-toggle-blue border-[#111827]'
                                  : 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1] hover:border-[#111827]'
                              }`}
                            >
                              {mins}m
                            </button>
                          );
                        })}
                      </div>
                    ) : noMercyConfig.variant === 'custom_draft' ? (
                      <button
                        type="button"
                        onClick={() => setNoMercyDeckModalOpen(true)}
                        className="px-2.5 py-0.5 rounded-lg bg-[#FEF08A] border-2 border-[#111827] text-[#111827] text-[10px] font-display font-black cursor-pointer hover:brightness-95"
                      >
                        Deck ({noMercyConfig.enabledPowers.length}/{ALL_NO_MERCY_POWER_IDS.length}) · Edit
                      </button>
                    ) : (
                      <span className="text-[11px] font-bold text-[#E11D48]">
                        {noMercyConfig.variant === 'battle_royale'
                          ? '4 Lives · Last Standing'
                          : `All ${ALL_NO_MERCY_POWER_IDS.length} powers active`}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {NO_MERCY_VARIANT_LIST.map((meta) => {
                      const selected = noMercyConfig.variant === meta.id;
                      const badgeStyle = getVariantBadgeStyle(meta.id);
                      const shortTitle =
                        meta.id === 'classic_chaos'
                          ? 'Classic'
                          : meta.id === 'custom_draft'
                            ? 'Draft'
                            : meta.id === 'battle_royale'
                              ? 'Royale'
                              : 'Chase';
                      const shortSub =
                        meta.id === 'classic_chaos'
                          ? 'Mystery Boxes'
                          : meta.id === 'custom_draft'
                            ? 'Custom Deck'
                            : meta.id === 'battle_royale'
                              ? 'Last Standing'
                              : 'Hunt Leader';
                      return (
                        <button
                          key={meta.id}
                          type="button"
                          onClick={() => handleSelectVariant(meta.id)}
                          className={`group rounded-2xl p-2 text-left transition-all cursor-pointer flex items-center gap-2.5 min-h-[54px] touch-manipulation ${
                            selected ? badgeStyle.selectedCard : badgeStyle.idleCard
                          }`}
                        >
                          <div className="relative w-11 h-11 rounded-xl border-2 border-[#111827] overflow-hidden shrink-0 shadow-[0_2px_0_#111827] bg-white group-hover:scale-105 transition-transform duration-200">
                            <NoMercyModeLogo variant={meta.id} className="w-full h-full block" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-display text-xs font-black text-[#111827] truncate">
                                {shortTitle}
                              </span>
                              {selected && (
                                <Check className="w-3.5 h-3.5 text-[#111827] shrink-0 stroke-[3]" />
                              )}
                            </div>
                            <div className="text-[10px] font-semibold text-[#475569] truncate">
                              {shortSub}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Live Ruleset Spotlight — Adapts cleanly to Classic / Draft / Royale / Chase */}
                  {(() => {
                    const spotlightMap = {
                      classic_chaos: {
                        bg: 'bg-[#FFFBEB] border-[#FCD34D]',
                        title: `All ${ALL_NO_MERCY_POWER_IDS.length} Powers · Mystery Crates`,
                        detail:
                          'Start Turn 1 with 1 Attack + 1 Defense. Smash glowing ? crates on the track to reload.',
                        ctaClass: 'game-btn-crimson',
                        playCardBg: 'bg-[#FFFBEB]',
                      },
                      custom_draft: {
                        bg: 'bg-[#EFF6FF] border-[#93C5FD]',
                        title: `Custom Deck (${noMercyConfig.enabledPowers.length}/${ALL_NO_MERCY_POWER_IDS.length} Active)`,
                        detail:
                          'Only your chosen powers drop in this match. Edit your deck now or fine-tune in the waiting room.',
                        ctaClass: 'game-btn-blue',
                        playCardBg: 'bg-[#EFF6FF]',
                      },
                      battle_royale: {
                        bg: 'bg-[#FFF1F2] border-[#FDA4AF]',
                        title: '4 Lives · Last Survivor Standing',
                        detail:
                          'Start with 1 Shield, Shadow Dodge & a Strike power. Survive knockouts and sudden-death Sky Storms.',
                        ctaClass: 'game-btn-red',
                        playCardBg: 'bg-[#FFF1F2]',
                      },
                      chase_leader: {
                        bg: 'bg-[#F0FDF4] border-[#86EFAC]',
                        title: `${Math.round(noMercyConfig.chaseDurationMs / 60_000)}m Score Sprint → Crown Hunt`,
                        detail:
                          'Rack up points early, then #1 gets crowned with Defense drops while Hunters get Attack drops.',
                        ctaClass: 'game-btn-green',
                        playCardBg: 'bg-[#F0FDF4]',
                      },
                    } as const;
                    const spot = spotlightMap[noMercyConfig.variant];
                    return (
                      <>
                        <div
                          key={`spot-${noMercyConfig.variant}`}
                          className={`rounded-xl border px-2.5 py-2 flex items-start justify-between gap-2 animate-pop-in ${spot.bg}`}
                        >
                          <div className="min-w-0">
                            <div className="font-display text-[11px] font-black text-[#111827] leading-tight">
                              {spot.title}
                            </div>
                            <p className="text-[10px] font-semibold text-[#475569] leading-snug mt-0.5">
                              {spot.detail}
                            </p>
                          </div>
                          {noMercyConfig.variant === 'custom_draft' && (
                            <button
                              type="button"
                              onClick={() => setNoMercyDeckModalOpen(true)}
                              className="shrink-0 min-h-[28px] px-2.5 py-1 rounded-lg bg-white border border-[#111827] font-display text-[10px] font-black text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer whitespace-nowrap"
                            >
                              Edit Deck
                            </button>
                          )}
                        </div>

                        {/* Play Live Card (Adapts tint & CTA to the chosen No Mercy ruleset) */}
                        <div className={`rounded-2xl border-2 border-[#111827] p-2.5 space-y-2 transition-colors duration-200 ${spot.playCardBg}`}>
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-display text-xs sm:text-sm font-black text-[#111827] leading-tight">
                                Play {getNoMercyVariantMeta(noMercyConfig.variant).name}
                              </div>
                              <div className="text-[11px] font-semibold text-[#475569] truncate">
                                Match with live online players
                              </div>
                            </div>
                            <div
                              className="flex items-center p-0.5 rounded-xl bg-white border-2 border-[#111827] shrink-0"
                              aria-label="Player count and team mode"
                            >
                              {([2, 3, 4] as const).map((cnt) => (
                                <button
                                  key={cnt}
                                  type="button"
                                  onClick={() => {
                                    setNmTeamMode(false);
                                    setPlayerCount(cnt);
                                  }}
                                  className={`min-h-[30px] px-2 rounded-lg font-mono text-[11px] font-black cursor-pointer transition ${
                                    !nmTeamMode && playerCount === cnt
                                      ? 'bg-[#FACC15] text-[#111827]'
                                      : 'text-[#475569] hover:text-[#111827]'
                                  }`}
                                >
                                  {cnt}P
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => {
                                  setNmTeamMode(true);
                                  setPlayerCount(4);
                                }}
                                className={`min-h-[30px] px-2 rounded-lg font-display text-[11px] font-black cursor-pointer transition whitespace-nowrap ${
                                  nmTeamMode
                                    ? 'game-toggle-blue border border-[#111827]'
                                    : 'text-[#475569] hover:text-[#111827]'
                                }`}
                              >
                                2v2
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              handleQuickOnlineMode(nmTeamMode ? 4 : playerCount, 'nm_live', nmTeamMode)
                            }
                            className={`min-h-[46px] sm:min-h-[48px] w-full py-2.5 px-4 rounded-2xl ${spot.ctaClass} btn-gloss-sheen font-display font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap touch-manipulation`}
                          >
                            <Zap className="w-4 h-4 text-[#FEF08A] fill-[#FEF08A] shrink-0" />
                            <span>
                              {busyAction === 'nm_live'
                                ? 'Matching Arena...'
                                : nmTeamMode
                                  ? 'Find 2v2 Team Match'
                                  : `Find Random Match (${playerCount}P)`}
                            </span>
                          </button>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Play with Friends + Offline Actions */}
                <div ref={noMercyPlayActionsRef} className="space-y-2">
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleCreatePrivate(nmTeamMode)}
                      className="min-h-[46px] sm:min-h-[48px] py-2.5 px-3 rounded-2xl game-btn-blue btn-gloss-sheen font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap touch-manipulation"
                    >
                      <PlusSquare className="w-4 h-4 shrink-0" />
                      <span>
                        {busyAction === 'private'
                          ? 'Creating...'
                          : nmTeamMode
                            ? 'Create 2v2 Room'
                            : 'Create Room'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setJoinModalOpen(true)}
                      className="min-h-[46px] sm:min-h-[48px] py-2.5 px-3 rounded-2xl game-btn-gold btn-gloss-sheen font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap touch-manipulation"
                    >
                      <KeyRound className="w-4 h-4 shrink-0" />
                      <span>Join Code</span>
                    </button>
                  </div>

                  {/* Compact Offline Modes Strip so Play Live & Play with Friends fit cleanly above the fold */}
                  <div className="flex items-center justify-between gap-1.5 rounded-xl bg-[#F8FAFC] border-[1.5px] border-[#CBD5E1] px-2.5 py-1.5">
                    <span className="text-[10px] font-display font-extrabold uppercase tracking-wider text-[#64748B] shrink-0">
                      Offline
                    </span>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setVsBotModalOpen(true)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-[#F0FDF4] border-[1.5px] border-[#111827] shadow-[0_1.5px_0_#111827] font-display font-extrabold text-[11px] text-[#111827] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Bot className="w-3 h-3 text-[#15803D] shrink-0" />
                        <span>vs Bot (1v1 · 2v2)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleOpenPassPlay}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-[#EFF6FF] border-[1.5px] border-[#111827] shadow-[0_1.5px_0_#111827] font-display font-extrabold text-[11px] text-[#111827] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Users className="w-3 h-3 text-[#1D4ED8] shrink-0" />
                        <span>Pass &amp; Play</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              /* ==============================================================
                 CLASSIC LUDO HUB (ORIGINAL BRIGHT BLUE / WHITE ARCADE LAYOUT)
                 ============================================================== */
              <>
                {/* TOP HERO CARD: Vivid Animated AAA Game Showcase + Play with friends */}
                <section className="relative studio-card rounded-3xl p-3 sm:p-4 space-y-2.5 sm:space-y-3">
                  {/* Illustrated Board Showcase (~Top 1/3rd on Mobile) with Animated Graphic Overlays */}
                  <div className="relative rounded-2xl overflow-hidden border-2 border-[#111827] bg-gradient-to-br from-[#38BDF8] via-[#60A5FA] to-[#FACC15] h-[16dvh] min-h-[116px] max-h-[206px] shadow-[inset_0_2px_0_rgba(255,255,255,0.6)]">
                    <img
                      src={HERO_STUDIO_BOARD_IMAGE}
                      alt="Ludo Crown Festive Arcade Tabletop Board"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center select-none animate-art-breathe"
                    />

                    {/* Rotating Sunlit Radial Burst Overlay */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-[45%] opacity-35 mix-blend-soft-light animate-sun-spin"
                      style={{
                        background:
                          'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.9) 0deg 14deg, transparent 14deg 28deg)',
                      }}
                    />

                    {/* Glossy Diagonal Shine Sweep */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/55 to-transparent animate-shine-sweep"
                    />

                    {/* Subtle Bottom Rim Gradient for Crisp Overlay Pop */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0F172A]/25 to-transparent"
                    />

                    {/* Twinkling Golden Graphic Star Overlays */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 36 36"
                      className="pointer-events-none absolute top-3 right-4 w-6 h-6 drop-shadow-[0_2px_3px_rgba(17,24,39,0.35)] animate-sparkle"
                    >
                      <path
                        d="M18 2 L22 14 L34 18 L22 22 L18 34 L14 22 L2 18 L14 14 Z"
                        fill="#FFF066"
                        stroke="#111827"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 36 36"
                      className="pointer-events-none absolute top-4 left-[48%] w-5 h-5 drop-shadow-[0_2px_3px_rgba(17,24,39,0.35)] animate-sparkle"
                      style={{ animationDelay: '0.9s' }}
                    >
                      <path
                        d="M18 2 L22 14 L34 18 L22 22 L18 34 L14 22 L2 18 L14 14 Z"
                        fill="#FFFFFF"
                        stroke="#1D4ED8"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 36 36"
                      className="pointer-events-none absolute bottom-12 right-16 w-5 h-5 drop-shadow-[0_2px_3px_rgba(17,24,39,0.35)] animate-sparkle"
                      style={{ animationDelay: '1.5s' }}
                    >
                      <path
                        d="M18 2 L22 14 L34 18 L22 22 L18 34 L14 22 L2 18 L14 14 Z"
                        fill="#FFE033"
                        stroke="#B45309"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    </svg>

                    {/* Instant Play Online Matchmaking CTA Top-Left */}
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleQuickOnlineMode(playerCount, 'hero_online')}
                      className="min-h-[40px] absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-full bg-gradient-to-b from-[#FFF066] to-[#FACC15] hover:brightness-105 active:translate-y-0.5 border-2 border-[#111827] shadow-[0_3px_0_#111827] cursor-pointer transition-all disabled:opacity-60 whitespace-nowrap"
                      title={`Jump into a live ${playerCount}P Classic Online match`}
                    >
                      <Crown className="w-3.5 h-3.5 text-[#E11D48] fill-[#E11D48] shrink-0" />
                      <span className="font-display text-xs font-black tracking-tight text-[#111827]">
                        {busyAction === 'hero_online' ? 'MATCHING...' : 'LUDO CROWN'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8] text-white text-[9px] font-display font-extrabold leading-none whitespace-nowrap border border-[#111827]/20">
                        <Play className="w-2.5 h-2.5 fill-current" />
                        PLAY LIVE
                      </span>
                    </button>

                    {/* Match Options Trigger Bottom-Left */}
                    <button
                      type="button"
                      onClick={() => setOptionsModalOpen(true)}
                      className="min-h-[38px] absolute bottom-2.5 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 hover:bg-[#FEF08A] border-2 border-[#111827] shadow-[0_3px_0_#111827] text-[11px] font-display font-extrabold text-[#111827] cursor-pointer transition-colors whitespace-nowrap"
                      title="Change Rules, Players & Stake"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>
                        {playerCount}P · {mode === 'quick' ? 'Quick' : 'Classic'}
                      </span>
                    </button>

                    {/* Crisp 3D Studio Corner Die Bottom-Right */}
                    <div
                      aria-hidden="true"
                      className="absolute bottom-2.5 right-2.5 w-11 h-11 rounded-xl bg-gradient-to-b from-white via-[#FFFDF5] to-[#EFF6FF] border-2 border-[#111827] shadow-[0_3px_0_#111827] grid grid-cols-3 grid-rows-3 p-1.5 gap-0.5"
                    >
                      <span className="w-2 h-2 rounded-full bg-[#2563EB] self-center justify-self-center" />
                      <span />
                      <span className="w-2 h-2 rounded-full bg-[#16A34A] self-center justify-self-center" />
                      <span />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48] self-center justify-self-center" />
                      <span />
                      <span className="w-2 h-2 rounded-full bg-[#F59E0B] self-center justify-self-center" />
                      <span />
                      <span className="w-2 h-2 rounded-full bg-[#2563EB] self-center justify-self-center" />
                    </div>
                  </div>

                  {/* Clean Play with friends Title + 1-Tap Solo / 2v2 Team Switch */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#111827] tracking-tight leading-none">
                      Play with friends
                    </h1>
                    <div
                      className="inline-flex items-center p-0.5 rounded-xl bg-[#F1F5F9] border-2 border-[#111827] shrink-0"
                      role="group"
                      aria-label="Private room format"
                    >
                      <button
                        type="button"
                        onClick={() => setPrivateTeamMode(false)}
                        className={`min-h-[30px] px-2.5 py-0.5 rounded-lg font-display text-[11px] font-extrabold cursor-pointer transition whitespace-nowrap ${
                          !privateTeamMode
                            ? 'bg-white text-[#111827] border border-[#111827]/20 shadow-xs'
                            : 'text-[#475569] hover:text-[#111827]'
                        }`}
                      >
                        Solo
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrivateTeamMode(true)}
                        className={`min-h-[30px] px-2.5 py-0.5 rounded-lg font-display text-[11px] font-extrabold cursor-pointer transition whitespace-nowrap inline-flex items-center gap-1 ${
                          privateTeamMode
                            ? 'game-toggle-blue border border-[#111827]'
                            : 'text-[#475569] hover:text-[#111827]'
                        }`}
                      >
                        <Users className="w-3 h-3" />
                        <span>2v2 Team</span>
                      </button>
                    </div>
                  </div>

                  {/* Primary Dual Buttons: Create room (Glossy Sky-Blue) + Join code (Sunburst Gold) */}
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleCreatePrivate(privateTeamMode)}
                      className="min-h-[46px] sm:min-h-[48px] py-2.5 px-3 rounded-2xl game-btn-blue btn-gloss-sheen font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap touch-manipulation"
                    >
                      <PlusSquare className="w-4 h-4 shrink-0" />
                      <span>
                        {busyAction === 'private'
                          ? 'Creating...'
                          : privateTeamMode
                            ? 'Create 2v2 room'
                            : 'Create room'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setJoinModalOpen(true)}
                      className="min-h-[46px] sm:min-h-[48px] py-2.5 px-3 rounded-2xl game-btn-gold btn-gloss-sheen font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap touch-manipulation"
                    >
                      <KeyRound className="w-4 h-4 shrink-0" />
                      <span>Join code</span>
                    </button>
                  </div>
                </section>

                {/* MORE WAYS TO PLAY: Clean 1+2 Tactile Game Cards (Featured Online Banner + Side-by-Side Offline Row) */}
                <section className="space-y-2.5">
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-[#111827] leading-tight">
                    More ways to play
                  </h2>

                  {/* Featured Full-Width Card: Classic Online */}
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => setRandomMatchModalOpen(true)}
                    className={`group relative overflow-hidden w-full rounded-2xl sm:rounded-3xl px-3 py-2.5 sm:px-4 sm:py-3 text-left border-2 border-[#111827] hover:-translate-y-0.5 active:translate-y-0.5 transition-transform cursor-pointer disabled:opacity-60 flex items-center justify-between gap-3 touch-manipulation ${
                      FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS
                        ? 'bg-white shadow-[0_4px_0_#111827,0_8px_18px_rgba(15,23,42,0.07)]'
                        : 'bg-gradient-to-r from-[#F0FDF4] via-[#DCFCE7] to-[#BBF7D0] shadow-[0_4px_0_#111827,0_8px_16px_rgba(21,128,61,0.14)]'
                    }`}
                  >
                    {FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-y-4 left-0 w-[56%] bg-gradient-to-r from-transparent via-[#16A34A]/18 to-transparent animate-card-color-sheen"
                        style={{ animationDelay: '0.4s' }}
                      />
                    )}
                    <div className="relative z-10 flex items-center gap-3 min-w-0">
                      <div className="relative w-12 h-12 sm:w-13 sm:h-13 rounded-2xl border-2 border-[#111827] shadow-[0_3px_0_#111827] overflow-hidden bg-[#15803D] shrink-0">
                        <img
                          src={MODE_DUEL1V1_IMAGE}
                          alt="Classic Online"
                          draggable={false}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover scale-[1.12] group-hover:scale-[1.2] transition-transform duration-200"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/45 to-transparent"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm sm:text-base font-black text-[#111827] leading-tight truncate">
                          {busyAction === 'random_online' ? 'Matching...' : 'Classic Online'}
                        </div>
                        <div className="text-[11px] sm:text-xs font-bold text-[#15803D] mt-0.5 truncate">
                          Match with live players
                        </div>
                      </div>
                    </div>

                    <span className="relative z-10 shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl game-btn-green btn-gloss-sheen font-display text-xs font-extrabold whitespace-nowrap">
                      <Play className="w-3 h-3 fill-current" />
                      <span>Play</span>
                    </span>
                  </button>

                  {/* Secondary 2-Column Horizontal Cards: Pass & Play + VS Computer */}
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={handleOpenPassPlay}
                      className={`group relative overflow-hidden rounded-2xl sm:rounded-3xl p-2.5 sm:p-3 text-left border-2 border-[#111827] hover:-translate-y-0.5 active:translate-y-0.5 transition-transform cursor-pointer flex items-center gap-2.5 min-h-[68px] sm:min-h-[74px] touch-manipulation ${
                        FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS
                          ? 'bg-white shadow-[0_4px_0_#111827,0_8px_18px_rgba(15,23,42,0.07)]'
                          : 'bg-gradient-to-br from-[#FFFDF2] via-[#FEF9C3] to-[#FDE047] shadow-[0_4px_0_#111827,0_8px_16px_rgba(234,179,8,0.16)]'
                      }`}
                    >
                      {FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -inset-y-4 left-0 w-[64%] bg-gradient-to-r from-transparent via-[#F59E0B]/24 to-transparent animate-card-color-sheen"
                          style={{ animationDelay: '2.8s' }}
                        />
                      )}
                      <div className="relative z-10 w-10 h-10 sm:w-12 sm:h-12 rounded-2xl border-2 border-[#111827] shadow-[0_3px_0_#111827] overflow-hidden bg-gradient-to-b from-[#F59E0B] to-[#D97706] shrink-0">
                        <img
                          src={MODE_PASSPLAY_IMAGE}
                          alt="Pass and Play"
                          draggable={false}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover scale-[1.14] group-hover:scale-[1.22] transition-transform duration-200"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/45 to-transparent"
                        />
                      </div>
                      <div className="relative z-10 min-w-0 flex-1">
                        <div className="font-display text-xs sm:text-sm font-black text-[#111827] leading-tight truncate">
                          Pass &amp; Play
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-bold text-[#B45309] mt-0.5 truncate">
                          Same phone
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVsBotModalOpen(true)}
                      className={`group relative overflow-hidden rounded-2xl sm:rounded-3xl p-2.5 sm:p-3 text-left border-2 border-[#111827] hover:-translate-y-0.5 active:translate-y-0.5 transition-transform cursor-pointer flex items-center gap-2.5 min-h-[68px] sm:min-h-[74px] touch-manipulation ${
                        FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS
                          ? 'bg-white shadow-[0_4px_0_#111827,0_8px_18px_rgba(15,23,42,0.07)]'
                          : 'bg-gradient-to-br from-[#F0F9FF] via-[#DBEAFE] to-[#BFDBFE] shadow-[0_4px_0_#111827,0_8px_16px_rgba(37,99,235,0.14)]'
                      }`}
                    >
                      {FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -inset-y-4 left-0 w-[64%] bg-gradient-to-r from-transparent via-[#2563EB]/20 to-transparent animate-card-color-sheen"
                          style={{ animationDelay: '5.2s' }}
                        />
                      )}
                      <div className="relative z-10 w-10 h-10 sm:w-12 sm:h-12 rounded-2xl border-2 border-[#111827] shadow-[0_3px_0_#111827] overflow-hidden bg-[#2563EB] shrink-0">
                        <img
                          src={MODE_VSBOT_IMAGE}
                          alt="VS Computer"
                          draggable={false}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover scale-[1.15] group-hover:scale-[1.22] transition-transform duration-200"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/45 to-transparent"
                        />
                      </div>
                      <div className="relative z-10 min-w-0 flex-1">
                        <div className="font-display text-xs sm:text-sm font-black text-[#111827] leading-tight truncate">
                          VS Computer
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-bold text-[#1D4ED8] mt-0.5 truncate">
                          1v1 · 4P · 2v2
                        </div>
                      </div>
                    </button>
                  </div>
                </section>
              </>
            )}

            {/* Compact Vivid Bonus & Cups Strip (consistent bright Classic Ludo light theme) */}
            <section className="grid grid-cols-4 gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => (dailyChestReady ? claimDailyStreak() : setActiveTab('rewards'))}
                className={`relative overflow-hidden ${isNoMercyTab ? 'min-h-[54px] p-1.5' : 'min-h-[72px] p-2.5'} rounded-2xl border-2 text-center cursor-pointer transition-transform hover:-translate-y-0.5 active:translate-y-0.5 flex flex-col items-center justify-center border-[#111827] shadow-[0_3px_0_#111827] text-[#111827] ${
                  FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS
                    ? dailyChestReady
                      ? 'bg-white animate-chest-wiggle'
                      : 'bg-white'
                    : dailyChestReady
                      ? 'bg-gradient-to-b from-[#FFF599] to-[#FDE047] animate-chest-wiggle'
                      : 'bg-gradient-to-b from-[#FFFDF0] to-[#FEF9C3]'
                }`}
              >
                {FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-y-3 left-0 w-[68%] bg-gradient-to-r from-transparent via-[#F59E0B]/22 to-transparent animate-card-color-sheen"
                    style={{ animationDelay: '1.1s' }}
                  />
                )}
                <div className={`relative z-10 ${isNoMercyTab ? 'w-7 h-7 rounded-lg' : 'w-8 h-8 rounded-xl'} bg-gradient-to-b from-[#FFF066] to-[#F59E0B] border-2 border-[#111827] flex items-center justify-center text-[#111827] shadow-xs`}>
                  <Gift className={`${isNoMercyTab ? 'w-3.5 h-3.5' : 'w-4 h-4'} stroke-[2.25]`} />
                </div>
                <span className="relative z-10 mt-1 font-display text-[10px] sm:text-[11px] font-extrabold truncate">
                  {dailyChestReady ? 'Claim Gift' : 'Daily Gift'}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenWheel}
                className={`relative overflow-hidden ${isNoMercyTab ? 'min-h-[54px] p-1.5' : 'min-h-[72px] p-2.5'} rounded-2xl border-2 text-center cursor-pointer transition-transform hover:-translate-y-0.5 active:translate-y-0.5 flex flex-col items-center justify-center border-[#111827] shadow-[0_3px_0_#111827] text-[#111827] ${
                  FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS
                    ? 'bg-white'
                    : 'bg-gradient-to-b from-[#FFF1F5] to-[#FFE4EC]'
                }`}
              >
                {FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-y-3 left-0 w-[68%] bg-gradient-to-r from-transparent via-[#E11D48]/18 to-transparent animate-card-color-sheen"
                    style={{ animationDelay: '2.9s' }}
                  />
                )}
                <div className={`relative z-10 ${isNoMercyTab ? 'w-7 h-7 rounded-lg' : 'w-8 h-8 rounded-xl'} bg-gradient-to-b from-[#F43F5E] to-[#BE123C] border-2 border-[#111827] flex items-center justify-center text-white shadow-xs`}>
                  <Sparkles className={`${isNoMercyTab ? 'w-3.5 h-3.5' : 'w-4 h-4'} stroke-[2.25]`} />
                </div>
                <span className="relative z-10 mt-1 font-display text-[10px] sm:text-[11px] font-extrabold truncate">
                  Lucky Spin
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('tournaments')}
                className={`relative overflow-hidden ${isNoMercyTab ? 'min-h-[54px] p-1.5' : 'min-h-[72px] p-2.5'} rounded-2xl border-2 text-center cursor-pointer transition-transform hover:-translate-y-0.5 active:translate-y-0.5 flex flex-col items-center justify-center border-[#111827] shadow-[0_3px_0_#111827] text-[#111827] ${
                  FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS
                    ? 'bg-white'
                    : 'bg-gradient-to-b from-[#EFF8FF] to-[#DBEAFE]'
                }`}
              >
                {FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-y-3 left-0 w-[68%] bg-gradient-to-r from-transparent via-[#2563EB]/18 to-transparent animate-card-color-sheen"
                    style={{ animationDelay: '4.7s' }}
                  />
                )}
                <div className={`relative z-10 ${isNoMercyTab ? 'w-7 h-7 rounded-lg' : 'w-8 h-8 rounded-xl'} bg-gradient-to-b from-[#FFF066] to-[#F59E0B] border-2 border-[#111827] flex items-center justify-center text-[#111827] shadow-xs`}>
                  <Crown className={`${isNoMercyTab ? 'w-3.5 h-3.5' : 'w-4 h-4'} stroke-[2.25]`} />
                  {crownPassClaimableCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#E11D48] text-white text-[9px] font-mono font-black flex items-center justify-center border border-[#111827]">
                      {crownPassClaimableCount}
                    </span>
                  )}
                </div>
                <span className="relative z-10 mt-1 font-display text-[10px] sm:text-[11px] font-extrabold truncate">
                  {crownPassClaimableCount > 0 ? 'Pass Ready!' : `Pass T.${crownPassTier}`}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  triggerRewardedAd('daily_bonus_coins', () => {
                    showToast('+250 Coins credited!', 'success');
                  })
                }
                className={`relative overflow-hidden ${isNoMercyTab ? 'min-h-[54px] p-1.5' : 'min-h-[72px] p-2.5'} rounded-2xl border-2 text-center cursor-pointer transition-transform hover:-translate-y-0.5 active:translate-y-0.5 flex flex-col items-center justify-center border-[#111827] shadow-[0_3px_0_#111827] text-[#111827] ${
                  FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS
                    ? 'bg-white'
                    : 'bg-gradient-to-b from-[#F0FDF4] to-[#DCFCE7]'
                }`}
              >
                {FEATURE_FLAGS.MINIMAL_WHITE_MODE_CARDS && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-y-3 left-0 w-[68%] bg-gradient-to-r from-transparent via-[#16A34A]/18 to-transparent animate-card-color-sheen"
                    style={{ animationDelay: '6.3s' }}
                  />
                )}
                <div className={`relative z-10 ${isNoMercyTab ? 'w-7 h-7 rounded-lg' : 'w-8 h-8 rounded-xl'} bg-gradient-to-b from-[#1EA84C] to-[#166534] border-2 border-[#111827] flex items-center justify-center text-white shadow-xs`}>
                  <Coins className={`${isNoMercyTab ? 'w-3.5 h-3.5' : 'w-4 h-4'} stroke-[2.25]`} />
                </div>
                <span className="relative z-10 mt-1 font-display text-[10px] sm:text-[11px] font-extrabold truncate">
                  +250 Free
                </span>
              </button>
            </section>

            {/* Phase 2: Seasonal Event Banner & Chibi Pin Showcase (Classic on all sizes, Desktop on No Mercy) */}
            {FEATURE_FLAGS.HERO_FX_PHASE_1 && FEATURE_FLAGS.SEASONAL_SHOWCASE_PHASE_2 && (
              <section
                className={`${isNoMercyTab ? 'hidden lg:flex' : 'flex'} rounded-2xl p-4 border-2 flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 studio-card border-[#111827] bg-gradient-to-br from-[#FFFDF2] via-[#FEF9C3]/65 to-[#DBEAFE]/70 text-[#111827]`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B45309]">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>Season 1 Event</span>
                    <span className="opacity-50">·</span>
                    <span className="normal-case font-extrabold text-[#1D4ED8]">
                      {getSeasonalCountdownLabel()}
                    </span>
                  </div>
                  <div className="font-display text-base font-extrabold leading-snug">
                    {SEASONAL_EVENT_INFO.title}
                  </div>
                  <p className="text-xs leading-snug text-[#475569]">
                    Collect 4 limited-edition Chibi Hero Pins &amp; preview Move and Capture FX live before equipping.
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-[#111827]/10 shrink-0">
                  <div className="flex items-center -space-x-1.5 shrink-0" aria-hidden="true">
                    {SEASONAL_CHIBI_PIN_SKINS.map((skin) => (
                      <div
                        key={skin.id}
                        className="w-9 h-9 rounded-full bg-white border-2 border-[#111827] flex items-center justify-center shadow-xs"
                        title={skin.name}
                      >
                        <svg width="28" height="28" viewBox="-14 -14 28 28">
                          <circle
                            cx={0}
                            cy={0}
                            r={10.5}
                            fill={skin.accentPrimary}
                            stroke="#111827"
                            strokeWidth={1.2}
                          />
                          <PinSkinEmblem pinSkinId={skin.id} cx={0} cy={0} />
                        </svg>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAtelierSection('pins_fx');
                      setActiveTab('atelier');
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl game-btn-gold font-display font-extrabold text-xs cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Explore Season Pins
                  </button>
                </div>
              </section>
            )}

            {/* Low-Coin Opt-In Rescue Refill (Appears only when balance < 200) */}
            {wallet.coins < 200 && (
              <section className="rounded-2xl bg-gradient-to-r from-[#FFF599] to-[#FDE047] border-2 border-[#111827] shadow-[0_4px_0_#111827] px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[#111827]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#1D4ED8] text-white border-2 border-[#111827] flex items-center justify-center shrink-0">
                    <LifeBuoy className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-xs sm:text-sm font-extrabold text-[#111827]">
                      Low on Coins? Free +300 Refill
                    </div>
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Optional short video · Keep playing online tables
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    triggerRewardedAd('low_coin_rescue', () => {
                      showToast('+300 Rescue Coins credited!', 'success');
                    })
                  }
                  className="min-h-[40px] w-full sm:w-auto px-3.5 py-1.5 rounded-xl font-display font-extrabold text-xs game-btn-blue cursor-pointer shrink-0 whitespace-nowrap"
                >
                  +300 Coins
                </button>
              </section>
            )}

            {/* Optional No Mercy Pre-Match Ad Boost (Placed cleanly at the bottom of the page) */}
            {isNoMercyTab && (() => {
              const armedDef = pendingNoMercyBonusPower
                ? getNoMercyPowerDef(pendingNoMercyBonusPower)
                : null;
              return (
                <section
                  className={`rounded-2xl border-2 px-3 py-2.5 flex items-center justify-between gap-2.5 ${
                    armedDef
                      ? 'bg-gradient-to-r from-[#ECFDF5] to-[#D1FAE5] border-[#059669]'
                      : 'bg-gradient-to-r from-[#FFFBEB] to-[#FEF3C7] border-[#111827] shadow-[0_3px_0_#111827]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {armedDef ? (
                      <span
                        className={`w-9 h-9 rounded-xl border-2 border-[#111827] bg-gradient-to-br ${armedDef.bgGradient} text-white flex items-center justify-center shrink-0 shadow-[0_2px_0_#111827]`}
                      >
                        <NoMercyPowerIcon powerId={armedDef.id} className="w-4 h-4" />
                      </span>
                    ) : (
                      <span className="w-9 h-9 rounded-xl border-2 border-[#111827] bg-gradient-to-br from-[#FACC15] to-[#F97316] text-[#111827] flex items-center justify-center shrink-0 shadow-[0_2px_0_#111827]">
                        <Zap className="w-4 h-4 fill-current" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="font-display text-xs font-black text-[#111827] leading-tight truncate">
                        {armedDef
                          ? `Starter Boost Ready: ${armedDef.name}`
                          : 'Start with +1 Bonus Power-Up'}
                      </div>
                      <div className="text-[10px] font-semibold text-[#475569] truncate">
                        {armedDef
                          ? 'Armed in Slot 3 for your next No Mercy match'
                          : 'Watch a short ad to load an extra power on Turn 1'}
                      </div>
                    </div>
                  </div>

                  {armedDef ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-display font-black text-[#047857] shrink-0 whitespace-nowrap">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Armed</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        claimNoMercyStarterPowerAd({
                          enabledPowers: noMercyConfig.enabledPowers,
                        })
                      }
                      className="min-h-[36px] px-3 py-1.5 rounded-xl game-btn-gold font-display font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <PlaySquare className="w-3.5 h-3.5 shrink-0" />
                      <span>Watch Ad</span>
                    </button>
                  )}
                </section>
              );
            })()}
          </div>

          {/* RIGHT / SECONDARY COLUMN (5 cols on desktop, always shown on Classic and Desktop No Mercy) */}
          <div className={`lg:col-span-5 space-y-4 ${isNoMercyTab ? 'hidden lg:block' : 'block'}`}>
            {/* FRIENDS SECTION WITH REAL-TIME ONLINE/OFFLINE PRESENCE */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg font-extrabold text-[#111827]">
                    Friends
                  </h2>
                  <span
                    className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-2 rounded-full text-[11px] font-mono font-extrabold border border-[#111827] ${
                      onlineFriendsCount > 0
                        ? 'bg-[#10B981] text-white'
                        : 'bg-[#E2E8F0] text-[#475569]'
                    }`}
                    title={`${onlineFriendsCount} online out of ${acceptedFriendsWithPresence.length} friends`}
                  >
                    {onlineFriendsCount} online
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('friends')}
                  className="min-h-[36px] px-2 text-xs font-display font-extrabold hover:underline cursor-pointer text-[#1D4ED8]"
                >
                  See all
                </button>
              </div>

              {!isSignedIn ? (
                <div className="rounded-3xl p-4 text-center space-y-2.5 studio-card-soft">
                  <p className="text-xs text-[#475569]">
                    Sign in with Google to add friends and send instant room invites.
                  </p>
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={signInWithGoogle}
                    className="min-h-[44px] px-4 py-2 rounded-xl font-display font-extrabold text-xs game-btn-blue cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {signingIn ? 'Signing in...' : 'Sign In with Google'}
                  </button>
                </div>
              ) : acceptedFriendsWithPresence.length === 0 ? (
                <div className="rounded-3xl p-4 flex items-center justify-between gap-3 studio-card-soft">
                  <div className="min-w-0">
                    <div className="font-display text-sm font-extrabold">
                      Invite your squad
                    </div>
                    <div className="text-xs text-[#64748B]">
                      Find players by name or #tag in Friends.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('friends')}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl font-display font-extrabold text-xs game-btn-white text-[#111827] cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    Add friends
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {acceptedFriendsWithPresence.slice(0, 4).map((entry, idx) => {
                    const { friendship, friendUid, friendName, presence } = entry;
                    const badgeStyle = FRIEND_BADGE_STYLES[idx % FRIEND_BADGE_STYLES.length];
                    const sending = busyAction === `invite_${friendUid}`;
                    const dotClass =
                      presence.status === 'online'
                        ? 'bg-[#10E587] animate-pulse'
                        : presence.status === 'in_match'
                          ? 'bg-[#F59E0B]'
                          : 'bg-[#94A3B8]';
                    return (
                      <div
                        key={friendship.id}
                        className="rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 transition-colors studio-card-soft hover:border-[#111827]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <div
                              className={`w-10 h-10 rounded-full border-2 border-[#111827] ${badgeStyle} font-display font-black text-xs flex items-center justify-center ${
                                presence.isOnline ? '' : 'opacity-65 grayscale-[35%]'
                              }`}
                            >
                              {getInitials(friendName)}
                            </div>
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ${dotClass} border-2 border-white`}
                              title={presence.label}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-sm font-extrabold truncate">
                              {friendName}
                            </div>
                            <div
                              className={`text-xs truncate font-semibold ${
                                presence.status === 'online'
                                  ? 'text-[#059669]'
                                  : presence.status === 'in_match'
                                    ? 'text-[#D97706]'
                                    : 'text-[#94A3B8]'
                              }`}
                            >
                              {presence.label}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleInviteFriend(friendUid, friendName)}
                          title={
                            presence.isOnline
                              ? `Invite ${friendName} to play`
                              : `${friendName} is offline — invite auto-expires in 2 min`
                          }
                          className={`min-h-[40px] px-3.5 py-1.5 rounded-xl font-display font-extrabold text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 shrink-0 whitespace-nowrap ${
                            presence.isOnline
                              ? 'game-btn-white text-[#111827]'
                              : 'bg-[#F8FAFC] hover:bg-white text-[#64748B] border-2 border-[#CBD5E1]'
                          }`}
                        >
                          <Send
                            className={`w-3 h-3 ${
                              presence.isOnline ? 'text-[#1D4ED8]' : 'text-[#94A3B8]'
                            }`}
                          />
                          {sending ? 'Sending...' : 'Invite'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* OPEN PUBLIC TABLES SECTION */}
            <section className="rounded-3xl p-4 space-y-3 studio-card-soft">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#1D4ED8]" />
                  <h2 className="font-display text-sm font-extrabold">
                    Open public tables
                  </h2>
                </div>
                {isSignedIn && (
                  <button
                    type="button"
                    onClick={() => refreshOpenRooms()}
                    className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg flex items-center justify-center cursor-pointer bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155]"
                    aria-label="Refresh open tables"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {!isSignedIn ? (
                <p className="text-xs text-[#64748B]">
                  Sign in to browse and join live open public rooms.
                </p>
              ) : openRooms.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  {isNoMercyTab ? (
                    <>
                      No public tables waiting right now. Tap <strong>Find Random Match</strong> to jump into an Arena, or{' '}
                      <strong>Create Room</strong> to host your own!
                    </>
                  ) : (
                    <>
                      No public tables waiting right now. Tap <strong>Classic Online</strong> to match with
                      live 2P, 3P, or 4P players, or <strong>Create room</strong> to host your own!
                    </>
                  )}
                </p>
              ) : (
                <div className="space-y-2 max-h-[168px] overflow-y-auto no-scrollbar">
                  {openRooms.slice(0, 4).map((room) => (
                    <div
                      key={room.id}
                      className="px-3 py-2.5 rounded-2xl border bg-[#F8FAFC] border-[#CBD5E1] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-xs font-extrabold text-[#1D4ED8]">
                            {room.roomCode}
                          </span>
                          {room.noMercy?.enabled && (
                            <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                              NO MERCY
                            </span>
                          )}
                          {room.teamMode && (
                            <span className="rounded bg-[#FEF08A] border border-[#111827] px-1.5 py-0.5 text-[9px] font-black uppercase text-[#111827]">
                              2v2 TEAM
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] truncate text-[#475569]">
                          {room.seats[0]?.name} · {room.seats.length}/{room.maxPlayers} seats ·{' '}
                          {room.mode}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => joinRoom(room.roomCode)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl font-display font-extrabold text-xs game-btn-gold cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setOptionsModalOpen(true)}
                  className="min-h-[36px] text-xs font-bold inline-flex items-center gap-1 cursor-pointer text-[#475569] hover:text-[#111827]"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Stake: {stake} · Bot: {aiDifficulty}
                </button>
                <button
                  type="button"
                  onClick={onOpenAdPolicy}
                  className="min-h-[36px] text-xs font-bold hover:underline inline-flex items-center gap-1 cursor-pointer text-[#1D4ED8]"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Privacy
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* CUSTOM POWER DECK MODAL (Bright Classic Ludo Light Theme) */}
      {noMercyDeckModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[72] bg-[#0F172A]/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Customize No Mercy power deck"
            onClick={(e) => {
              if (e.target === e.currentTarget) setNoMercyDeckModalOpen(false);
            }}
          >
            <div className="bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] w-full max-w-md max-h-[85dvh] overflow-y-auto no-scrollbar rounded-3xl p-5 space-y-4 animate-pop-in text-[#111827]">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <div>
                  <h2 className="font-display text-lg font-black text-[#111827]">
                    Draft Power Deck ({noMercyConfig.enabledPowers.length}/{ALL_NO_MERCY_POWER_IDS.length})
                  </h2>
                  <p className="text-[11px] font-medium text-[#475569]">
                    Pick at least 3 powers to stock Mystery Crates
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNoMercyDeckModalOpen(false)}
                  className="min-h-[38px] min-w-[38px] p-1.5 rounded-xl bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] hover:text-[#111827] cursor-pointer flex items-center justify-center"
                  aria-label="Close deck editor"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setNoMercyConfig((prev) => ({
                      ...prev,
                      enabledPowers: [...ALL_NO_MERCY_POWER_IDS],
                    }))
                  }
                  className="flex-1 min-h-[38px] rounded-xl border-2 border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#111827] hover:border-[#111827] cursor-pointer"
                >
                  Select All {ALL_NO_MERCY_POWER_IDS.length}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setNoMercyConfig((prev) => ({
                      ...prev,
                      enabledPowers: ['instant_kill', 'iron_shield', 'freeze_all'],
                    }))
                  }
                  className="flex-1 min-h-[38px] rounded-xl border-2 border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#111827] hover:border-[#111827] cursor-pointer"
                >
                  Minimal 3
                </button>
              </div>

              <div className="space-y-3">
                {CATEGORIES.map((cat) => {
                  const catMeta = NO_MERCY_CATEGORY_META[cat];
                  const items = getPowersByCategory(cat);
                  return (
                    <div key={cat}>
                      <div className="mb-1.5 flex items-center gap-1.5">
                        {cat === 'attack' && <Swords className="h-3.5 w-3.5 text-[#E11D48]" />}
                        {cat === 'defense' && <Shield className="h-3.5 w-3.5 text-[#0284C7]" />}
                        {cat === 'control' && <ArrowLeftRight className="h-3.5 w-3.5 text-[#7C3AED]" />}
                        {cat === 'utility' && <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />}
                        <span className="text-[10px] font-black uppercase tracking-wider text-[#334155]">
                          {catMeta.label} Powers
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {items.map((pwr) => {
                          const on = noMercyConfig.enabledPowers.includes(pwr.id);
                          return (
                            <button
                              key={pwr.id}
                              type="button"
                              onClick={() => handleTogglePower(pwr.id)}
                              className={`flex min-h-[44px] items-center justify-between gap-1.5 rounded-xl border-2 px-2.5 py-1.5 text-left transition cursor-pointer ${
                                on
                                  ? 'border-[#111827] bg-[#FEF9C3] text-[#111827] shadow-[0_2px_0_#111827]'
                                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`w-6 h-6 rounded-lg bg-gradient-to-br ${pwr.bgGradient} flex items-center justify-center text-white shrink-0`}
                                >
                                  <NoMercyPowerIcon powerId={pwr.id} className="w-3.5 h-3.5" />
                                </span>
                                <span className="truncate text-[11px] font-extrabold">{pwr.name}</span>
                              </div>
                              <span
                                className={`h-4 w-4 shrink-0 rounded-full border text-center text-[10px] font-black leading-4 ${
                                  on
                                    ? 'border-[#059669] bg-[#10B981] text-white'
                                    : 'border-[#CBD5E1] bg-white text-transparent'
                                }`}
                              >
                                ✓
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setNoMercyDeckModalOpen(false)}
                className="min-h-[46px] w-full py-2.5 rounded-2xl game-btn-blue font-display font-extrabold text-sm cursor-pointer"
              >
                Save Power Deck ({activePowerDeckDefs.length})
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* MOBILE FRIENDS & OPEN PUBLIC TABLES SHEET */}
      {socialTablesModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[72] bg-[#0F172A]/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Friends and Open Public Tables"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSocialTablesModalOpen(false);
            }}
          >
            <div className="bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] w-full max-w-md max-h-[82dvh] overflow-y-auto no-scrollbar rounded-3xl p-5 space-y-4 animate-pop-in text-[#111827]">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <h2 className="font-display text-lg font-black text-[#111827]">
                  Friends &amp; Live Tables
                </h2>
                <button
                  type="button"
                  onClick={() => setSocialTablesModalOpen(false)}
                  className="min-h-[38px] min-w-[38px] p-1.5 rounded-xl bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] hover:text-[#111827] cursor-pointer flex items-center justify-center"
                  aria-label="Close friends and tables"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                    Friends ({onlineFriendsCount} online)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSocialTablesModalOpen(false);
                      setActiveTab('friends');
                    }}
                    className="text-xs font-bold text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    See all
                  </button>
                </div>
                {!isSignedIn ? (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={signInWithGoogle}
                    className="w-full min-h-[44px] py-2 rounded-xl game-btn-blue font-display font-extrabold text-xs cursor-pointer"
                  >
                    {signingIn ? 'Signing in...' : 'Sign In to Add & Invite Friends'}
                  </button>
                ) : acceptedFriendsWithPresence.length === 0 ? (
                  <p className="text-xs text-[#64748B]">
                    No friends added yet. Tap See all to invite players.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {acceptedFriendsWithPresence.slice(0, 4).map((entry) => (
                      <div
                        key={entry.friendship.id}
                        className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-display text-xs font-extrabold text-[#111827] truncate">
                            {entry.friendName}
                          </div>
                          <div className="text-[10px] text-[#64748B]">{entry.presence.label}</div>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleInviteFriend(entry.friendUid, entry.friendName)}
                          className="min-h-[36px] px-3 py-1 rounded-lg game-btn-gold font-display font-extrabold text-xs cursor-pointer shrink-0"
                        >
                          Invite
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-extrabold uppercase tracking-wider text-[#334155]">
                    Open Public Tables
                  </span>
                  {isSignedIn && (
                    <button
                      type="button"
                      onClick={() => refreshOpenRooms()}
                      className="text-xs font-bold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      Refresh
                    </button>
                  )}
                </div>
                {openRooms.length === 0 ? (
                  <p className="text-xs text-[#64748B]">
                    No open public tables waiting right now. Tap Find Random Match!
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {openRooms.slice(0, 4).map((room) => (
                      <div
                        key={room.id}
                        className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-xs font-black text-[#1D4ED8]">
                              {room.roomCode}
                            </span>
                            {room.teamMode && (
                              <span className="rounded bg-[#FEF08A] border border-[#111827] px-1.5 py-0.5 text-[9px] font-black uppercase text-[#111827]">
                                2v2 TEAM
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#64748B] truncate">
                            {room.seats[0]?.name} · {room.seats.length}/{room.maxPlayers} seats
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSocialTablesModalOpen(false);
                            joinRoom(room.roomCode);
                          }}
                          className="min-h-[36px] px-3 py-1 rounded-lg game-btn-blue font-display font-extrabold text-xs cursor-pointer shrink-0"
                        >
                          Join
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* JOIN BY ROOM CODE MODAL */}
      {joinModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] bg-[#0F172A]/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Join room by code"
            onClick={(e) => {
              if (e.target === e.currentTarget) setJoinModalOpen(false);
            }}
          >
            <div
              className={`w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-3xl p-5 sm:p-6 animate-pop-in ${
                isNoMercyTab
                  ? 'nm-arena-surface text-white'
                  : 'bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] text-[#111827]'
              }`}
            >
              <div
                className={`flex items-center justify-between pb-3 border-b ${
                  isNoMercyTab ? 'border-white/15' : 'border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <KeyRound className={`w-5 h-5 ${isNoMercyTab ? 'text-[#facc15]' : 'text-[#1D4ED8]'}`} />
                  <h2 className="font-display text-lg font-extrabold">Join by room code</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setJoinModalOpen(false)}
                  className={`min-h-[38px] min-w-[38px] p-1.5 rounded-xl border cursor-pointer flex items-center justify-center ${
                    isNoMercyTab
                      ? 'bg-white/10 border-white/20 text-slate-200 hover:text-white'
                      : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155] hover:border-[#111827]'
                  }`}
                  aria-label="Close join modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleJoinByCode} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="room-code-input"
                    className={`block text-xs font-bold mb-1 ${
                      isNoMercyTab ? 'text-slate-200' : 'text-[#475569]'
                    }`}
                  >
                    Enter 6-character table code
                  </label>
                  <p
                    className={`text-[11px] font-semibold mb-2 ${
                      isNoMercyTab ? 'text-slate-400' : 'text-[#64748B]'
                    }`}
                  >
                    Works automatically for both Classic Ludo and No Mercy tables.
                  </p>
                  <input
                    id="room-code-input"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) =>
                      setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                    }
                    placeholder="E.G. K7M4P2"
                    className="w-full px-4 py-3 rounded-2xl border-2 font-mono text-lg font-extrabold tracking-[0.2em] text-center uppercase focus:outline-none bg-[#F8FAFC] border-[#111827] text-[#111827] placeholder:text-[#94A3B8]"
                  />

                  {joinCode.length === 6 && isSignedIn && (
                    <div className="mt-2.5">
                      {joinPreview.loading ? (
                        <div
                          className={`rounded-xl px-3 py-2 text-xs font-bold border text-center ${
                            isNoMercyTab
                              ? 'bg-white/10 border-white/15 text-slate-200'
                              : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                          }`}
                        >
                          Checking table {joinCode}...
                        </div>
                      ) : joinPreview.room ? (
                        (() => {
                          const preview = joinPreview.room;
                          const previewNoMercy = Boolean(preview.noMercy?.enabled);
                          const isFinished = preview.status === 'finished';
                          const isFull =
                            preview.status === 'waiting' &&
                            preview.seats.length >= preview.maxPlayers &&
                            !preview.playerUids.includes(profile.uid);
                          return (
                            <div
                              className={`rounded-xl px-3 py-2 text-xs font-bold border-2 flex items-center justify-between gap-2 ${
                                isFinished
                                  ? 'bg-[#FEE2E2] border-[#EF4444] text-[#991B1B]'
                                  : previewNoMercy
                                    ? 'bg-[#FFE4E6] border-[#E11D48] text-[#9F1239]'
                                    : 'bg-[#EFF6FF] border-[#2563EB] text-[#1E40AF]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                                {previewNoMercy ? (
                                  <Flame className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <Crown className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span className="truncate">
                                  {isFinished
                                    ? 'This match has already finished'
                                    : previewNoMercy
                                      ? `No Mercy · ${getNoMercyVariantMeta(preview.noMercy!.variant).name}${preview.teamMode ? ' · 2v2 Team' : ''}`
                                      : `Classic Ludo · ${preview.mode === 'quick' ? 'Quick' : 'Standard'}${preview.teamMode ? ' · 2v2 Team' : ''}`}
                                </span>
                              </span>
                              {!isFinished && (
                                <span className="font-mono text-[11px] font-extrabold shrink-0">
                                  {isFull
                                    ? 'Full'
                                    : `${preview.seats.length}/${preview.maxPlayers} seats`}
                                </span>
                              )}
                            </div>
                          );
                        })()
                      ) : (
                        <div className="rounded-xl px-3 py-2 text-xs font-bold border bg-[#FEF3C7] border-[#F59E0B] text-[#92400E] text-center">
                          No table found for code {joinCode}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={
                    joinCode.length !== 6 ||
                    busyAction !== null ||
                    joinPreview.room?.status === 'finished'
                  }
                  className={`min-h-[48px] w-full py-3 rounded-2xl font-display font-extrabold text-sm cursor-pointer disabled:opacity-50 ${
                    joinPreview.room?.noMercy?.enabled
                      ? 'game-btn-crimson'
                      : joinPreview.room && !joinPreview.room.noMercy?.enabled
                        ? 'game-btn-blue'
                        : isNoMercyTab
                          ? 'game-btn-crimson'
                          : 'game-btn-blue'
                  }`}
                >
                  {busyAction === 'join'
                    ? 'Joining table...'
                    : joinPreview.room?.status === 'finished'
                      ? 'Match Finished'
                      : joinPreview.room?.noMercy?.enabled
                        ? 'Join No Mercy Table'
                        : joinPreview.room
                          ? 'Join Classic Table'
                          : 'Join room'}
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MATCH OPTIONS MODAL (Players, Rules, Stake, Bot Skill) */}
      {optionsModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] bg-[#0F172A]/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Match options"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOptionsModalOpen(false);
            }}
          >
            <div
              className={`w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-3xl p-5 sm:p-6 animate-pop-in space-y-4 ${
                isNoMercyTab
                  ? 'nm-arena-surface text-white'
                  : 'bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] text-[#111827]'
              }`}
            >
              <div
                className={`flex items-center justify-between pb-3 border-b ${
                  isNoMercyTab ? 'border-white/15' : 'border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <SlidersHorizontal
                    className={`w-5 h-5 ${isNoMercyTab ? 'text-[#facc15]' : 'text-[#1D4ED8]'}`}
                  />
                  <h2 className="font-display text-lg font-extrabold">Table settings</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOptionsModalOpen(false)}
                  className={`min-h-[38px] min-w-[38px] p-1.5 rounded-xl border cursor-pointer flex items-center justify-center ${
                    isNoMercyTab
                      ? 'bg-white/10 border-white/20 text-slate-200 hover:text-white'
                      : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155] hover:border-[#111827]'
                  }`}
                  aria-label="Close settings"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isNoMercyTab && (
                <div className="rounded-2xl bg-gradient-to-r from-[#240b1c] to-[#160915] border-2 border-[#f43f5e] px-3 py-2.5 text-xs text-white flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-display font-black text-amber-300">
                    <Zap className="w-3.5 h-3.5 fill-current" />
                    No Mercy Armed
                  </span>
                  <span className="font-semibold text-rose-100">{activeVariantMeta.name}</span>
                </div>
              )}

              <div>
                <div className={`text-xs font-bold mb-2 ${isNoMercyTab ? 'text-slate-300' : 'text-[#475569]'}`}>
                  Default players (Online, Private &amp; Bot)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([2, 3, 4] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setPlayerCount(cnt)}
                      className={`min-h-[44px] py-2.5 rounded-xl font-display text-sm font-extrabold cursor-pointer ${
                        playerCount === cnt
                          ? 'game-btn-blue'
                          : isNoMercyTab
                            ? 'bg-white/10 border border-white/20 text-slate-200'
                            : 'bg-[#F8FAFC] border-2 border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      {cnt} Players
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={`text-xs font-bold mb-2 ${isNoMercyTab ? 'text-slate-300' : 'text-[#475569]'}`}>
                  Game style
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['classic', 'quick'] as GameMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`min-h-[48px] py-2 px-2 rounded-xl font-display text-sm font-extrabold cursor-pointer leading-tight ${
                        mode === m
                          ? 'game-btn-gold'
                          : isNoMercyTab
                            ? 'bg-white/10 border border-white/20 text-slate-200'
                            : 'bg-[#F8FAFC] border-2 border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      <div>{m === 'classic' ? 'Classic Ludo' : 'Quick Match'}</div>
                      <div className="text-[10px] font-semibold opacity-75 mt-0.5">
                        {m === 'classic' ? '4 pawns · Full race' : '2 pawns · 1 out fast'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={`text-xs font-bold mb-2 ${isNoMercyTab ? 'text-slate-300' : 'text-[#475569]'}`}>
                  Online match stake
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([100, 250, 500] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStake(s)}
                      className={`min-h-[44px] py-2 rounded-xl font-mono text-xs font-extrabold cursor-pointer ${
                        stake === s
                          ? 'game-btn-gold'
                          : isNoMercyTab
                            ? 'bg-white/10 border border-white/20 text-slate-200'
                            : 'bg-[#F8FAFC] border-2 border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      {s} Coins
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={`text-xs font-bold mb-2 ${isNoMercyTab ? 'text-slate-300' : 'text-[#475569]'}`}>
                  Computer bot difficulty
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['casual', 'tactical', 'grandmaster'] as AiDifficulty[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setAiDifficulty(lvl)}
                      className={`min-h-[44px] py-2 rounded-xl font-display text-xs font-extrabold capitalize cursor-pointer ${
                        aiDifficulty === lvl
                          ? 'game-btn-blue'
                          : isNoMercyTab
                            ? 'bg-white/10 border border-white/20 text-slate-200'
                            : 'bg-[#F8FAFC] border-2 border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      {lvl === 'grandmaster' ? 'Master' : lvl}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOptionsModalOpen(false)}
                className={`min-h-[46px] w-full py-2.5 rounded-2xl font-display font-extrabold text-sm cursor-pointer ${
                  isNoMercyTab ? 'game-btn-crimson' : 'game-btn-blue'
                }`}
              >
                Done
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* PASS & PLAY OFFLINE SETUP MODAL */}
      {passPlayModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] bg-[#0F172A]/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Pass and Play setup"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPassPlayModalOpen(false);
            }}
          >
            <div
              className={`w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-3xl p-5 sm:p-6 animate-pop-in space-y-4 ${
                isNoMercyTab
                  ? 'nm-arena-surface text-white'
                  : 'bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] text-[#111827]'
              }`}
            >
              <div
                className={`flex items-center justify-between pb-3 border-b ${
                  isNoMercyTab ? 'border-white/15' : 'border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="relative w-10 h-10 rounded-xl bg-gradient-to-b from-[#FACC15] to-[#F59E0B] border-2 border-[#111827] overflow-hidden shrink-0 flex items-center justify-center">
                    <img
                      src={MODE_PASSPLAY_IMAGE}
                      alt="Pass and Play"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover scale-[1.12]"
                    />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold leading-tight">
                      {isNoMercyTab ? 'No Mercy · Pass & Play' : 'Pass & Play'}
                    </h2>
                    <p
                      className={`text-[11px] font-semibold ${
                        isNoMercyTab ? 'text-slate-300' : 'text-[#64748B]'
                      }`}
                    >
                      Same phone · 100% offline · Zero internet needed
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPassPlayModalOpen(false)}
                  className={`min-h-[38px] min-w-[38px] p-1.5 rounded-xl border cursor-pointer flex items-center justify-center ${
                    isNoMercyTab
                      ? 'bg-white/10 border-white/20 text-slate-200 hover:text-white'
                      : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155] hover:border-[#111827]'
                  }`}
                  aria-label="Close Pass and Play setup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isNoMercyTab && (
                <div className="rounded-2xl bg-gradient-to-r from-[#240b1c] to-[#160915] border-2 border-[#f43f5e] px-3 py-2 text-xs text-white flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-display font-black text-amber-300">
                    <Zap className="w-3.5 h-3.5 fill-current" />
                    No Mercy Rules
                  </span>
                  <span className="font-semibold text-rose-100">{activeVariantMeta.name}</span>
                </div>
              )}

              <form onSubmit={handleLaunchPassPlay} className="space-y-4">
                <div>
                  <div className={`text-xs font-bold mb-2 ${isNoMercyTab ? 'text-slate-300' : 'text-[#475569]'}`}>
                    How many players?
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {([2, 3, 4] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setPassPlayCount(cnt)}
                        className={`min-h-[44px] py-2.5 rounded-xl font-display text-sm font-extrabold cursor-pointer ${
                          passPlayCount === cnt
                            ? 'game-btn-blue'
                            : isNoMercyTab
                              ? 'bg-white/10 border border-white/20 text-slate-200'
                              : 'bg-[#F8FAFC] border-2 border-[#CBD5E1] text-[#334155]'
                        }`}
                      >
                        {cnt} Players
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className={`text-xs font-bold mb-2 ${isNoMercyTab ? 'text-slate-300' : 'text-[#475569]'}`}>
                    Rule set
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['classic', 'quick'] as GameMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPassPlayMode(m)}
                        className={`min-h-[48px] py-2 px-2 rounded-xl font-display text-xs font-extrabold cursor-pointer leading-tight ${
                          passPlayMode === m
                            ? 'game-btn-gold'
                            : isNoMercyTab
                              ? 'bg-white/10 border border-white/20 text-slate-200'
                              : 'bg-[#F8FAFC] border-2 border-[#CBD5E1] text-[#334155]'
                        }`}
                      >
                        <div>{m === 'classic' ? 'Classic Ludo' : 'Quick Match'}</div>
                        <div className="text-[10px] font-semibold opacity-75 mt-0.5">
                          {m === 'classic' ? '4 pawns · Full race' : '2 pawns · Fast'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold ${isNoMercyTab ? 'text-slate-300' : 'text-[#475569]'}`}>
                      Players &amp; seat control
                    </span>
                    <span className={`text-[10px] font-semibold ${isNoMercyTab ? 'text-slate-400' : 'text-[#64748B]'}`}>
                      Tap Human / Bot to mix
                    </span>
                  </div>
                  {Array.from({ length: passPlayCount }).map((_, idx) => {
                    const colorSpec =
                      passPlayCount === 2
                        ? [
                            { label: 'Red', hex: '#EC1C24' },
                            { label: 'Yellow', hex: '#FACC15' },
                          ][idx]
                        : [
                            { label: 'Red', hex: '#EC1C24' },
                            { label: 'Green', hex: '#10B981' },
                            { label: 'Yellow', hex: '#FACC15' },
                            { label: 'Blue', hex: '#2563EB' },
                          ][idx];
                    const isSeatBot = idx > 0 && Boolean(passPlaySeatBot[idx]);

                    return (
                      <div key={`pp-${idx}`} className="flex items-center gap-2">
                        <span
                          className="w-7 h-7 rounded-full border-2 border-[#111827] shrink-0"
                          style={{ backgroundColor: colorSpec.hex }}
                          title={colorSpec.label}
                        />
                        <input
                          type="text"
                          maxLength={18}
                          disabled={isSeatBot}
                          value={isSeatBot ? `Bot ${idx}` : passPlayNames[idx] || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPassPlayNames((prev) => {
                              const next = [...prev];
                              next[idx] = val;
                              return next;
                            });
                          }}
                          placeholder={`Player ${idx + 1} (${colorSpec.label})`}
                          className="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 text-xs font-bold focus:outline-none disabled:opacity-65 bg-[#F8FAFC] border-[#CBD5E1] focus:border-[#111827] text-[#111827] placeholder:text-[#94A3B8]"
                        />
                        {idx === 0 ? (
                          <span className="px-2.5 py-2 rounded-xl bg-[#EFF6FF] border border-[#93C5FD] text-[10px] font-display font-extrabold text-[#1D4ED8] shrink-0">
                            Human
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setPassPlaySeatBot((prev) => {
                                const next = [...prev];
                                next[idx] = !next[idx];
                                return next;
                              })
                            }
                            className={`min-h-[38px] px-2.5 py-2 rounded-xl border-2 text-[10px] font-display font-extrabold cursor-pointer shrink-0 transition-colors ${
                              isSeatBot
                                ? 'bg-[#FEF9C3] border-[#111827] text-[#111827]'
                                : isNoMercyTab
                                  ? 'bg-white/10 border-white/25 text-white'
                                  : 'bg-white border-[#CBD5E1] hover:border-[#111827] text-[#334155]'
                            }`}
                          >
                            {isSeatBot ? 'Bot AI' : 'Human'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="submit"
                  className={`min-h-[48px] w-full py-3 rounded-2xl font-display font-extrabold text-sm btn-gloss-sheen cursor-pointer ${
                    isNoMercyTab ? 'game-btn-crimson' : 'game-btn-gold'
                  }`}
                >
                  Start {passPlayCount}P {isNoMercyTab ? 'No Mercy ' : ''}Pass &amp; Play
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* CLASSIC ONLINE MATCH MODAL (2P or 4P Selector) */}
      {randomMatchModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] bg-[#0F172A]/60 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Classic Online Match"
            onClick={(e) => {
              if (e.target === e.currentTarget) setRandomMatchModalOpen(false);
            }}
          >
            <div className="w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-3xl bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] p-5 sm:p-6 animate-pop-in space-y-4 text-[#111827]">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2.5">
                  <div className="relative w-10 h-10 rounded-xl bg-gradient-to-b from-[#1EA84C] to-[#166534] border-2 border-[#111827] overflow-hidden shrink-0 flex items-center justify-center">
                    <img
                      src={MODE_DUEL1V1_IMAGE}
                      alt="Classic Online"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover scale-[1.12]"
                    />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-[#111827] leading-tight">
                      Classic Online
                    </h2>
                    <p className="text-[11px] font-semibold text-[#64748B]">
                      Play live with real players · Instant table matching
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRandomMatchModalOpen(false)}
                  className="min-h-[38px] min-w-[38px] p-1.5 rounded-xl bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] hover:border-[#111827] cursor-pointer flex items-center justify-center"
                  aria-label="Close Classic Online setup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="text-xs font-bold text-[#475569] mb-2">Choose your table</div>
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      {
                        key: '2p',
                        count: 2 as const,
                        teamMode: false,
                        title: '2 Players',
                        sub: '1v1 Duel',
                        dots: ['#E11D48', '#FACC15'],
                      },
                      {
                        key: '3p',
                        count: 3 as const,
                        teamMode: false,
                        title: '3 Players',
                        sub: '3-way brawl',
                        dots: ['#E11D48', '#16A34A', '#FACC15'],
                      },
                      {
                        key: '4p',
                        count: 4 as const,
                        teamMode: false,
                        title: '4 Players',
                        sub: '4-corner solo',
                        dots: ['#E11D48', '#16A34A', '#FACC15', '#2563EB'],
                      },
                      {
                        key: '2v2',
                        count: 4 as const,
                        teamMode: true,
                        title: '2v2 Team Up',
                        sub: 'Partner Assist',
                        dots: ['#E11D48', '#FACC15', '#16A34A', '#2563EB'],
                      },
                    ]).map((opt) => {
                      const active =
                        opt.teamMode
                          ? randomMatchTeamMode
                          : !randomMatchTeamMode && randomMatchPlayers === opt.count;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setRandomMatchPlayers(opt.count);
                            setRandomMatchTeamMode(opt.teamMode);
                          }}
                          className={`min-h-[82px] rounded-2xl p-3 text-left border-2 transition-all cursor-pointer touch-manipulation ${
                            active
                              ? opt.teamMode
                                ? 'bg-gradient-to-b from-[#FEF9C3] to-[#DBEAFE] border-[#111827] shadow-[0_4px_0_#111827]'
                                : 'bg-gradient-to-b from-[#F0FDF4] to-[#BBF7D0] border-[#111827] shadow-[0_4px_0_#111827]'
                              : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#111827]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-2">
                            {opt.teamMode ? (
                              <div className="flex items-center gap-1">
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#FEF08A] border border-[#111827]">
                                  <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48] border border-[#111827]" />
                                  <span className="w-2.5 h-2.5 rounded-full bg-[#FACC15] border border-[#111827]" />
                                </span>
                                <span className="text-[9px] font-black text-[#475569]">VS</span>
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#DBEAFE] border border-[#111827]">
                                  <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] border border-[#111827]" />
                                  <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] border border-[#111827]" />
                                </span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                {opt.dots.map((hex, idx) => (
                                  <span
                                    key={idx}
                                    className="w-3.5 h-3.5 rounded-full border-2 border-[#111827]"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </div>
                            )}
                            {opt.teamMode && (
                              <span className="px-1.5 py-0.5 rounded-md bg-[#1D4ED8] text-white text-[8px] font-display font-black uppercase">
                                NEW
                              </span>
                            )}
                          </div>
                          <div className="font-display text-sm font-extrabold text-[#111827]">
                            {opt.title}
                          </div>
                          <div className="text-[11px] font-semibold text-[#475569] mt-0.5">
                            {opt.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-bold text-[#475569] mb-2">Game style</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['classic', 'quick'] as GameMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={`min-h-[48px] py-2 px-2 rounded-xl font-display text-xs font-extrabold cursor-pointer leading-tight ${
                          mode === m
                            ? 'game-btn-gold'
                            : 'bg-[#F8FAFC] border-2 border-[#CBD5E1] text-[#334155]'
                        }`}
                      >
                        <div>{m === 'classic' ? 'Classic Ludo' : 'Quick Match'}</div>
                        <div className="text-[10px] font-semibold opacity-75 mt-0.5">
                          {m === 'classic' ? '4 pawns · Full race' : '2 pawns · Fast'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-bold text-[#475569] mb-2">Entry stake</div>
                  <div className="grid grid-cols-3 gap-2">
                    {([100, 250, 500] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStake(s)}
                        className={`min-h-[44px] py-2 rounded-xl font-mono text-xs font-extrabold cursor-pointer ${
                          stake === s
                            ? 'game-btn-blue'
                            : 'bg-[#F8FAFC] border-2 border-[#CBD5E1] text-[#334155]'
                        }`}
                      >
                        {s} Coins
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    handleQuickOnlineMode(
                      randomMatchTeamMode ? 4 : randomMatchPlayers,
                      'random_online',
                      randomMatchTeamMode
                    )
                  }
                  className="min-h-[48px] w-full py-3 rounded-2xl font-display font-extrabold text-sm game-btn-green btn-gloss-sheen cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'random_online'
                    ? 'Finding live table...'
                    : randomMatchTeamMode
                      ? 'Play 2v2 Team Live Match'
                      : `Play ${randomMatchPlayers}P Live Match`}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* VS COMPUTER QUICK SETUP MODAL (1v1 Duel · 4P Classic · 2v2 Team Up) */}
      {vsBotModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[72] bg-[#0F172A]/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="VS Computer match setup"
            onClick={(e) => {
              if (e.target === e.currentTarget) setVsBotModalOpen(false);
            }}
          >
            <div className="w-full max-w-md max-h-[86dvh] overflow-y-auto no-scrollbar rounded-3xl bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] p-5 sm:p-6 animate-pop-in space-y-4 text-[#111827]">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8] border-2 border-[#111827] overflow-hidden shrink-0 flex items-center justify-center">
                    <img
                      src={MODE_VSBOT_IMAGE}
                      alt="VS Computer"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover scale-[1.15]"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-extrabold text-[#111827] leading-tight truncate">
                      {isNoMercyTab ? `No Mercy vs Bot` : 'VS Computer'}
                    </h2>
                    <p className="text-[11px] font-semibold text-[#64748B] truncate">
                      {isNoMercyTab
                        ? `${activeVariantMeta.name} · Play offline anytime`
                        : 'Instant offline practice · No wait'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setVsBotModalOpen(false)}
                  className="min-h-[40px] min-w-[40px] p-1.5 rounded-xl bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] hover:border-[#111827] cursor-pointer flex items-center justify-center shrink-0"
                  aria-label="Close VS Computer setup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="text-xs font-bold text-[#475569] mb-2">Choose match format</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: '1v1' as const,
                          title: '1v1 Duel',
                          sub: 'You vs 1 Bot',
                          dots: ['#E11D48', '#FACC15'],
                        },
                        {
                          id: '4p' as const,
                          title: '4P Solo',
                          sub: 'You vs 3 Bots',
                          dots: ['#E11D48', '#16A34A', '#FACC15', '#2563EB'],
                        },
                        {
                          id: '2v2' as const,
                          title: '2v2 Team',
                          sub: 'You + Bot Ally',
                          dots: ['#E11D48', '#FACC15'],
                          isTeam: true,
                        },
                      ]
                    ).map((opt) => {
                      const active = vsBotFormat === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setVsBotFormat(opt.id)}
                          className={`min-h-[92px] rounded-2xl p-2.5 text-left border-2 transition-all cursor-pointer touch-manipulation flex flex-col justify-between ${
                            active
                              ? opt.isTeam
                                ? 'bg-gradient-to-b from-[#FEF9C3] to-[#DBEAFE] border-[#111827] shadow-[0_4px_0_#111827]'
                                : 'bg-gradient-to-b from-[#EFF6FF] to-[#BFDBFE] border-[#111827] shadow-[0_4px_0_#111827]'
                              : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#111827]'
                          }`}
                        >
                          <div className="flex items-center gap-1">
                            {opt.isTeam ? (
                              <>
                                <span className="w-3 h-3 rounded-full bg-[#E11D48] border border-[#111827]" />
                                <span className="w-3 h-3 rounded-full bg-[#FACC15] border border-[#111827]" />
                                <span className="text-[8px] font-black text-[#475569] mx-0.5">v</span>
                                <span className="w-3 h-3 rounded-full bg-[#16A34A] border border-[#111827]" />
                                <span className="w-3 h-3 rounded-full bg-[#2563EB] border border-[#111827]" />
                              </>
                            ) : (
                              opt.dots.map((hex, i) => (
                                <span
                                  key={i}
                                  className="w-3 h-3 rounded-full border border-[#111827]"
                                  style={{ backgroundColor: hex }}
                                />
                              ))
                            )}
                          </div>
                          <div>
                            <div className="font-display text-xs sm:text-sm font-black text-[#111827] leading-tight">
                              {opt.title}
                            </div>
                            <div className="text-[10px] font-semibold text-[#475569] mt-0.5 leading-tight">
                              {opt.sub}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {vsBotFormat === '2v2' && (
                    <div className="mt-2 rounded-xl bg-[#FFFBEB] border border-[#F59E0B] px-3 py-2 text-[11px] font-bold text-[#92400E]">
                      Team Gold (You + Yellow Bot) vs Team Blue (Green + Blue Bots). No friendly fire, and finish all 4 pins to assist your partner!
                    </div>
                  )}
                </div>

                {!isNoMercyTab && (
                  <div>
                    <div className="text-xs font-bold text-[#475569] mb-2">Game style</div>
                    <div className="grid grid-cols-2 gap-2">
                      {(['classic', 'quick'] as GameMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMode(m)}
                          className={`min-h-[46px] py-2 px-2 rounded-xl font-display text-xs font-extrabold cursor-pointer leading-tight ${
                            mode === m
                              ? 'game-btn-gold'
                              : 'bg-[#F8FAFC] border-2 border-[#CBD5E1] text-[#334155]'
                          }`}
                        >
                          <div>{m === 'classic' ? 'Classic Ludo' : 'Quick Match'}</div>
                          <div className="text-[10px] font-semibold opacity-75 mt-0.5">
                            {m === 'classic' ? '4 pawns · Full race' : '2 pawns · Fast'}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="text-xs font-bold text-[#475569] mb-2">Bot skill</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['casual', 'tactical', 'master'] as AiDifficulty[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setAiDifficulty(diff)}
                        className={`min-h-[44px] py-2 rounded-xl font-display text-xs font-extrabold capitalize cursor-pointer ${
                          aiDifficulty === diff
                            ? 'game-btn-blue'
                            : 'bg-[#F8FAFC] border-2 border-[#CBD5E1] text-[#334155]'
                        }`}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setVsBotModalOpen(false);
                    launchOfflinePractice({
                      mode: isNoMercyTab ? 'classic' : mode,
                      playerCount: vsBotFormat === '1v1' ? 2 : 4,
                      difficulty: aiDifficulty,
                      ...(vsBotFormat === '2v2' ? { teamMode: true } : {}),
                      ...(activeNoMercyConfig ? { noMercy: activeNoMercyConfig } : {}),
                    });
                  }}
                  className="min-h-[48px] w-full py-3 rounded-2xl font-display font-extrabold text-sm game-btn-blue btn-gloss-sheen cursor-pointer"
                >
                  {vsBotFormat === '1v1'
                    ? 'Start 1v1 Duel'
                    : vsBotFormat === '2v2'
                      ? 'Start 2v2 Team Match'
                      : 'Start 4P Match'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
