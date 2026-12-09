import React, { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Flame,
  Heart,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  PlaySquare,
  Send,
  Share2,
  Shield,
  Skull,
  SlidersHorizontal,
  Timer,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { PLAYER_COLOR_META } from '../data/catalog';
import {
  ALL_NO_MERCY_POWER_IDS,
  DEFAULT_CUSTOM_DRAFT_POWERS,
  getNoMercyPowerDef,
  HUNTER_ATTACK_POOL,
  LEADER_DEFENSE_POOL,
  NO_MERCY_CATEGORY_META,
  NO_MERCY_POWER_CATALOG,
} from '../data/noMercyCatalog';
import {
  NoMercyConfig,
  NoMercyPowerId,
  NoMercyVariant,
  PlayerColor,
  PlayerProfile,
  RoomDoc,
} from '../types';
import { FriendActionButton } from './FriendActionButton';
import { NoMercyModeLogo } from './NoMercyFunVisuals';
import { NoMercyPowerIcon } from './NoMercyPowerHud';
import { PlayerAvatar } from './PlayerAvatar';

interface NoMercyWaitingRoomProps {
  activeRoom: RoomDoc;
  myUid: string;
  profile: PlayerProfile;
  isHost: boolean;
  startingMatch: boolean;
  startError: string | null;
  copiedCode: boolean;
  autoFillSeconds: number;
  autoFillPaused: boolean;
  publicMatchWaitSeconds: number;
  guestWaitSeconds: number;
  waitingBotLoadingSlot: string | null;
  pendingBonusPowerId: NoMercyPowerId | null;
  onClaimStarterPowerAd: () => void;
  onCopyCode: () => void;
  onWhatsAppShare: () => void;
  onNativeShare: () => void;
  onOpenInviteModal: () => void;
  onOpenWaitingExtras: () => void;
  onAddSlotBot: (color: PlayerColor) => void;
  onRemoveBot: (uid: string) => void;
  onUpdateNoMercyConfig: (next: NoMercyConfig) => void;
  onTriggerHostStart: (fillWithBots: boolean) => void;
  onToggleAutoFillPause: () => void;
  onPlayInstantOfflineBot: () => void;
  onShowToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const SEAT_TINT_MAP: Record<
  PlayerColor,
  { card: string; badge: string; badgeText: string; accent: string }
> = {
  red: {
    card: 'bg-gradient-to-br from-[#FFF5F7] to-[#FFE4E6] border-[#FDA4AF]',
    badge: 'bg-[#E11D48]',
    badgeText: 'text-white',
    accent: 'text-[#BE123C]',
  },
  green: {
    card: 'bg-gradient-to-br from-[#F0FDF7] to-[#D1FAE5] border-[#6EE7B7]',
    badge: 'bg-[#059669]',
    badgeText: 'text-white',
    accent: 'text-[#047857]',
  },
  blue: {
    card: 'bg-gradient-to-br from-[#F0F9FF] to-[#DBEAFE] border-[#93C5FD]',
    badge: 'bg-[#1D4ED8]',
    badgeText: 'text-white',
    accent: 'text-[#1D4ED8]',
  },
  yellow: {
    card: 'bg-gradient-to-br from-[#FFFDF0] to-[#FEF08A] border-[#FCD34D]',
    badge: 'bg-[#F59E0B]',
    badgeText: 'text-[#111827]',
    accent: 'text-[#B45309]',
  },
};

interface VariantTheme {
  id: NoMercyVariant;
  shortLabel: string;
  title: string;
  shortSummary: string;
  startLabel: string;
  bannerBg: string;
  accentText: string;
  ctaClass: string;
}

const VARIANT_THEMES: Record<NoMercyVariant, VariantTheme> = {
  classic_chaos: {
    id: 'classic_chaos',
    shortLabel: 'Classic',
    title: 'Classic No Mercy',
    shortSummary: 'All 12 powers · Mystery crates',
    startLabel: 'Start Classic Match',
    bannerBg: 'bg-gradient-to-r from-[#FFFBEB] via-[#FEF9C3] to-[#E0F2FE]',
    accentText: 'text-[#B45309]',
    ctaClass: 'game-btn-crimson',
  },
  custom_draft: {
    id: 'custom_draft',
    shortLabel: 'Draft',
    title: 'Power Draft Arena',
    shortSummary: 'Curated power deck',
    startLabel: 'Start Draft Match',
    bannerBg: 'bg-gradient-to-r from-[#EFF6FF] via-[#DBEAFE] to-[#EEF2FF]',
    accentText: 'text-[#1D4ED8]',
    ctaClass: 'game-btn-blue',
  },
  battle_royale: {
    id: 'battle_royale',
    shortLabel: 'Royale',
    title: 'Battle Royale',
    shortSummary: '4 Lives · Last standing wins',
    startLabel: 'Start Royale Match',
    bannerBg: 'bg-gradient-to-r from-[#FFF1F2] via-[#FFE4E6] to-[#FFEDD5]',
    accentText: 'text-[#BE123C]',
    ctaClass: 'game-btn-red',
  },
  chase_leader: {
    id: 'chase_leader',
    shortLabel: 'Chase',
    title: 'Chase the Leader',
    shortSummary: 'Score sprint · Hunt #1',
    startLabel: 'Start Chase Match',
    bannerBg: 'bg-gradient-to-r from-[#ECFDF5] via-[#D1FAE5] to-[#FEF9C3]',
    accentText: 'text-[#047857]',
    ctaClass: 'game-btn-green',
  },
};

const DRAFT_PRESETS: Array<{ id: string; label: string; powers: NoMercyPowerId[] }> = [
  {
    id: 'balanced',
    label: 'Balanced (10)',
    powers: [...DEFAULT_CUSTOM_DRAFT_POWERS],
  },
  {
    id: 'attack',
    label: 'Heavy Chaos (6)',
    powers: [
      'instant_kill',
      'cluster_grenade',
      'knockback_5',
      'lightning_strike',
      'nitro_boost',
      'pin_swap',
    ],
  },
  {
    id: 'fortress',
    label: 'Fortress (6)',
    powers: [
      'iron_shield',
      'dodge_evade',
      'blocker_wall',
      'cleanse_purge',
      'freeze_all',
      'reverse_turn',
    ],
  },
  {
    id: 'all',
    label: 'All 12',
    powers: [...ALL_NO_MERCY_POWER_IDS],
  },
];

const CHASE_MINUTES_OPTIONS = [3, 4, 5] as const;

function getEloTierLabel(elo: number): { label: string; colorClass: string } {
  if (elo >= 1650) return { label: 'Master', colorClass: 'text-[#7C3AED]' };
  if (elo >= 1400) return { label: 'Gold', colorClass: 'text-[#B45309]' };
  if (elo >= 1180) return { label: 'Silver', colorClass: 'text-[#475569]' };
  return { label: 'Bronze', colorClass: 'text-[#9A3412]' };
}

export const NoMercyWaitingRoom: React.FC<NoMercyWaitingRoomProps> = ({
  activeRoom,
  myUid,
  profile,
  isHost,
  startingMatch,
  startError,
  copiedCode,
  autoFillSeconds,
  autoFillPaused,
  publicMatchWaitSeconds,
  guestWaitSeconds,
  waitingBotLoadingSlot,
  pendingBonusPowerId,
  onClaimStarterPowerAd,
  onCopyCode,
  onWhatsAppShare,
  onNativeShare,
  onOpenInviteModal,
  onOpenWaitingExtras,
  onAddSlotBot,
  onRemoveBot,
  onUpdateNoMercyConfig,
  onTriggerHostStart,
  onToggleAutoFillPause,
  onPlayInstantOfflineBot,
  onShowToast,
}) => {
  const activeVariant: NoMercyVariant = activeRoom.noMercy?.variant || 'classic_chaos';
  const theme = VARIANT_THEMES[activeVariant] || VARIANT_THEMES.classic_chaos;
  const enabledPowers: NoMercyPowerId[] =
    activeRoom.noMercy?.enabledPowers && activeRoom.noMercy.enabledPowers.length > 0
      ? activeRoom.noMercy.enabledPowers
      : [...ALL_NO_MERCY_POWER_IDS];
  const chaseMinutes = Math.max(
    3,
    Math.min(5, Math.round((activeRoom.noMercy?.chaseDurationMs || 240_000) / 60_000))
  );

  const [inspectedPowerId, setInspectedPowerId] = useState<NoMercyPowerId | null>(null);
  const [classicFilter, setClassicFilter] = useState<'all' | 'attack' | 'defense' | 'control'>('all');
  const [rulesDrawerOpen, setRulesDrawerOpen] = useState<boolean>(
    activeVariant === 'custom_draft' && isHost && activeRoom.visibility === 'private'
  );
  const [classicEditMode, setClassicEditMode] = useState(false);

  const seatOrderColors: PlayerColor[] =
    activeRoom.maxPlayers === 2
      ? ['red', 'yellow']
      : activeRoom.maxPlayers === 3
        ? ['red', 'green', 'yellow']
        : ['red', 'green', 'blue', 'yellow'];

  const mySeat = activeRoom.seats.find((s) => !s.isBot && s.uid === myUid);
  const myArmedPowerId: NoMercyPowerId | null = mySeat?.bonusPowerId || pendingBonusPowerId || null;
  const myArmedPowerDef = myArmedPowerId ? getNoMercyPowerDef(myArmedPowerId) : null;

  const inspectedDef = inspectedPowerId ? getNoMercyPowerDef(inspectedPowerId) : null;

  const filteredClassicPowers = useMemo(() => {
    if (classicFilter === 'all') return NO_MERCY_POWER_CATALOG;
    if (classicFilter === 'control') {
      return NO_MERCY_POWER_CATALOG.filter(
        (p) => p.category === 'control' || p.category === 'utility'
      );
    }
    return NO_MERCY_POWER_CATALOG.filter((p) => p.category === classicFilter);
  }, [classicFilter]);

  const xpProgressPct = Math.max(8, Math.min(100, Math.round(((profile.xp || 0) % 250) / 2.5)));

  const handleSwitchVariant = (nextVariant: NoMercyVariant) => {
    if (!isHost || !activeRoom.noMercy || activeRoom.visibility !== 'private') return;
    if (nextVariant === activeVariant) return;
    setInspectedPowerId(null);
    setClassicEditMode(false);
    setRulesDrawerOpen(nextVariant === 'custom_draft');
    onUpdateNoMercyConfig({
      ...activeRoom.noMercy,
      variant: nextVariant,
      enabledPowers:
        nextVariant === 'custom_draft'
          ? enabledPowers.length >= 3
            ? enabledPowers
            : [...DEFAULT_CUSTOM_DRAFT_POWERS]
          : [...ALL_NO_MERCY_POWER_IDS],
    });
  };

  const handleTogglePower = (powerId: NoMercyPowerId) => {
    if (!isHost || !activeRoom.noMercy) {
      setInspectedPowerId((prev) => (prev === powerId ? null : powerId));
      return;
    }
    const isActive = enabledPowers.includes(powerId);
    if (isActive && enabledPowers.length <= 3) {
      onShowToast('Keep at least 3 powers active in the deck.', 'error');
      return;
    }
    const nextPowers = isActive
      ? enabledPowers.filter((id) => id !== powerId)
      : [...enabledPowers, powerId];
    onUpdateNoMercyConfig({
      ...activeRoom.noMercy,
      enabledPowers: nextPowers,
    });
    setInspectedPowerId(powerId);
  };

  const handleApplyDraftPreset = (powers: NoMercyPowerId[]) => {
    if (!isHost || !activeRoom.noMercy) return;
    onUpdateNoMercyConfig({
      ...activeRoom.noMercy,
      enabledPowers: [...powers],
    });
  };

  const handleSelectChaseMinutes = (mins: number) => {
    if (!isHost || !activeRoom.noMercy) {
      onShowToast('Only the host can adjust the Chase timer.', 'info');
      return;
    }
    onUpdateNoMercyConfig({
      ...activeRoom.noMercy,
      chaseDurationMs: mins * 60_000,
    });
  };

  const seatCount = activeRoom.seats.length;
  const openSeatsCount = Math.max(0, activeRoom.maxPlayers - seatCount);
  const matchmakingPct = Math.min(
    100,
    Math.max(
      4,
      ((publicMatchWaitSeconds - autoFillSeconds) / Math.max(1, publicMatchWaitSeconds)) * 100
    )
  );
  const isActivelySearching =
    activeRoom.visibility === 'public' && !autoFillPaused && openSeatsCount > 0 && !startingMatch;

  return (
    <div className="flex flex-col gap-2 min-h-0">
      {/* 1. TOP COMMAND DECK: MODE HEADER + LIVE MATCHMAKING STATUS + PRIMARY START CTA (ABOVE THE FOLD) */}
      <section
        className={`rounded-2xl border-2 border-[#111827] shadow-[0_3px_0_#111827] p-2.5 sm:p-3 space-y-2 ${theme.bannerBg}`}
      >
        {/* Row A: Animated Mode Icon + Mode Title + Compact Code & Share */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-xl border-2 border-[#111827] bg-white overflow-hidden shrink-0 shadow-[0_2px_0_#111827]">
              <NoMercyModeLogo variant={activeVariant} className="w-full h-full block" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-black text-[#111827] leading-tight truncate">
                {theme.title}
              </h1>
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#475569] tabular-nums mt-0.5">
                <span className={theme.accentText}>
                  {activeRoom.visibility === 'public' ? 'Public' : 'Private'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-black text-[#111827]">
                  {activeRoom.entryStake}c · {activeRoom.maxPlayers}P
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {seatCount}/{activeRoom.maxPlayers} ready
                </span>
              </div>
            </div>
          </div>

          {/* Compact Table Code + One-Tap Copy */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onCopyCode}
              title="Copy table code"
              className="min-h-[34px] px-2 py-1 rounded-xl bg-white hover:bg-[#FEF08A] border-2 border-[#111827] font-mono font-black text-xs tracking-[0.08em] text-[#111827] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{activeRoom.roomCode}</span>
              {copiedCode ? (
                <Check className="w-3 h-3 text-[#059669] shrink-0" />
              ) : (
                <Copy className="w-3 h-3 text-[#475569] shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Row B: Live Matchmaking / Waiting Status Strip (Immediately visible at top!) */}
        {!startError && (
          <div className="rounded-xl border-2 border-[#111827]/15 bg-white/90 px-2.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                {startingMatch || isActivelySearching ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#1D4ED8] animate-spin shrink-0" />
                ) : autoFillPaused && activeRoom.visibility === 'public' ? (
                  <Pause className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                ) : (
                  <Users className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                )}
                <span className="font-display text-[11px] font-extrabold text-[#111827] truncate">
                  {startingMatch
                    ? 'Launching arena...'
                    : seatCount >= activeRoom.maxPlayers
                      ? 'All fighters seated · Starting match...'
                      : activeRoom.visibility === 'public'
                        ? isHost
                          ? autoFillPaused
                            ? `Auto-fill paused · Waiting (${seatCount}/${activeRoom.maxPlayers})`
                            : `Finding players · Bots auto-fill in ${autoFillSeconds}s`
                          : `Finding players (${seatCount}/${activeRoom.maxPlayers}) · Auto-starts soon`
                        : `Waiting for friends · ${openSeatsCount} open seat${openSeatsCount === 1 ? '' : 's'}`}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {activeRoom.visibility === 'public' && isHost && openSeatsCount > 0 && (
                  <button
                    type="button"
                    onClick={onToggleAutoFillPause}
                    className="min-h-[28px] px-2 py-0.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#111827] text-[10px] font-display font-extrabold text-[#111827] cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Clock className="w-2.5 h-2.5 text-[#1D4ED8]" />
                    <span>{autoFillPaused ? 'Resume' : 'Pause'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onWhatsAppShare}
                  aria-label="Share on WhatsApp"
                  className="min-h-[28px] px-2 py-0.5 rounded-lg game-btn-green font-display font-extrabold text-[10px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-2.5 h-2.5 shrink-0" />
                  <span className="hidden xs:inline">WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={onNativeShare}
                  aria-label="Share invite link"
                  className="min-h-[28px] px-2 py-0.5 rounded-lg game-btn-blue font-display font-extrabold text-[10px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-2.5 h-2.5 shrink-0" />
                  <span className="hidden xs:inline">Share</span>
                </button>
              </div>
            </div>

            {activeRoom.visibility === 'public' && isHost && !autoFillPaused && openSeatsCount > 0 && (
              <div className="h-1.5 rounded-full overflow-hidden bg-[#E2E8F0]">
                <div
                  className="h-full transition-all duration-700 bg-gradient-to-r from-[#2563EB] to-[#0EA5E9]"
                  style={{ width: `${matchmakingPct}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Row C: Primary Start CTA Right at the Top */}
        {isHost ? (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={startingMatch}
                onClick={() => onTriggerHostStart(seatCount < 2)}
                className={`min-h-[46px] flex-1 py-2 px-4 rounded-xl ${theme.ctaClass} btn-gloss-sheen font-display font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap`}
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>
                  {startingMatch
                    ? 'Starting Arena...'
                    : seatCount < 2
                      ? `Fill Bots & ${theme.startLabel}`
                      : theme.startLabel}
                </span>
              </button>

              {seatCount >= 2 && openSeatsCount > 0 && (
                <button
                  type="button"
                  disabled={startingMatch}
                  onClick={() => onTriggerHostStart(true)}
                  className="min-h-[46px] px-3 py-2 rounded-xl game-btn-white font-display font-extrabold text-xs cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  + Fill Bots
                </button>
              )}
            </div>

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
                    onClick={() => onTriggerHostStart(seatCount < 2)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg game-btn-red font-display font-extrabold text-[10px] cursor-pointer disabled:opacity-60"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    disabled={startingMatch}
                    onClick={onPlayInstantOfflineBot}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg game-btn-white font-display font-extrabold text-[10px] cursor-pointer inline-flex items-center gap-1 disabled:opacity-60"
                  >
                    <Bot className="w-3 h-3 text-[#1D4ED8]" />
                    <span>Offline Bots</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-white/90 border border-[#111827]/15 px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-display font-extrabold text-[#111827] truncate">
              Seated &amp; ready · Waiting for host to start
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {guestWaitSeconds >= 5 && (
                <button
                  type="button"
                  onClick={onPlayInstantOfflineBot}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg game-btn-white font-display font-extrabold text-[10px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Bot className="w-3 h-3 text-[#1D4ED8]" />
                  <span>Solo Bots</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenWaitingExtras}
                className="lg:hidden min-h-[32px] px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#93C5FD] text-[10px] font-display font-extrabold text-[#1D4ED8] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-3 h-3" />
                <span>Chat</span>
              </button>
            </div>
          </div>
        )}

        {/* Private Host Ruleset Switcher (compact single row) */}
        {isHost && activeRoom.visibility === 'private' && (
          <div
            className="grid grid-cols-4 gap-1 p-0.5 rounded-xl bg-white/80 border border-[#111827]/15"
            role="group"
            aria-label="Switch No Mercy ruleset"
          >
            {(['classic_chaos', 'custom_draft', 'battle_royale', 'chase_leader'] as NoMercyVariant[]).map(
              (vId) => {
                const vTheme = VARIANT_THEMES[vId];
                const isSelected = vId === activeVariant;
                return (
                  <button
                    key={vId}
                    type="button"
                    onClick={() => handleSwitchVariant(vId)}
                    className={`min-h-[30px] px-1.5 py-1 rounded-lg font-display text-[10px] font-extrabold transition-all cursor-pointer whitespace-nowrap truncate ${
                      isSelected
                        ? 'bg-[#111827] text-white'
                        : 'text-[#334155] hover:bg-white hover:text-[#111827]'
                    }`}
                  >
                    {vTheme.shortLabel}
                  </button>
                );
              }
            )}
          </div>
        )}
      </section>

      {/* 2. OPTIONAL REWARDED AD STARTER POWER-UP BOOST (SLOT 3 ON TURN 1) */}
      <section
        className={`rounded-2xl border-2 px-3 py-2 flex items-center justify-between gap-2.5 ${
          myArmedPowerDef
            ? 'bg-gradient-to-r from-[#ECFDF5] to-[#D1FAE5] border-[#059669]'
            : 'bg-gradient-to-r from-[#FFFBEB] to-[#FEF3C7] border-[#111827] shadow-[0_2px_0_#111827]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {myArmedPowerDef ? (
            <div
              className={`w-9 h-9 rounded-xl border-2 border-[#111827] bg-gradient-to-br ${myArmedPowerDef.bgGradient} text-white flex items-center justify-center shrink-0 shadow-[0_2px_0_#111827]`}
            >
              <NoMercyPowerIcon powerId={myArmedPowerDef.id} className="w-4.5 h-4.5" />
            </div>
          ) : (
            <div className="w-9 h-9 rounded-xl border-2 border-[#111827] bg-gradient-to-br from-[#FACC15] to-[#F97316] text-[#111827] flex items-center justify-center shrink-0 shadow-[0_2px_0_#111827]">
              <Zap className="w-4.5 h-4.5 fill-current" />
            </div>
          )}

          <div className="min-w-0">
            <div className="font-display text-xs font-black text-[#111827] leading-tight truncate">
              {myArmedPowerDef
                ? `Starter Boost: ${myArmedPowerDef.name}`
                : 'Start with +1 Bonus Power-Up'}
            </div>
            <div className="text-[10px] font-semibold text-[#475569] leading-snug truncate">
              {myArmedPowerDef
                ? 'Armed for Slot 3 on Turn 1'
                : 'Watch a short ad to load an extra power on Turn 1'}
            </div>
          </div>
        </div>

        {myArmedPowerDef ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-display font-black text-[#047857] shrink-0 whitespace-nowrap">
            <Check className="w-3.5 h-3.5 stroke-[3]" />
            <span>Armed</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={onClaimStarterPowerAd}
            className="min-h-[36px] px-3 py-1.5 rounded-xl game-btn-gold font-display font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <PlaySquare className="w-3.5 h-3.5 shrink-0" />
            <span>Watch Ad</span>
          </button>
        )}
      </section>

      {/* 3. COMPACT FIGHTER ROSTER (2x2 GRID) */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="font-display text-xs font-extrabold text-[#111827]">Arena Fighters</h2>
          <span className="font-mono text-[10px] font-extrabold text-[#475569] tabular-nums">
            {seatCount} / {activeRoom.maxPlayers} seated
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {seatOrderColors.map((slotColor, idx) => {
            const seat =
              activeRoom.seats.find((s) => s.color === slotColor) || activeRoom.seats[idx];
            const targetColor = seat ? seat.color : slotColor;
            const tint = SEAT_TINT_MAP[targetColor];
            const colorLabel = PLAYER_COLOR_META[targetColor].label;

            if (!seat) {
              return (
                <div
                  key={`open-${slotColor}-${idx}`}
                  className="rounded-2xl border-2 border-dashed border-[#94A3B8] bg-white/90 p-2 flex flex-col justify-between gap-1.5 min-h-[76px]"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-[10px] font-display font-black ${tint.accent}`}>
                      {colorLabel}
                    </span>
                    <span className="text-[9px] font-semibold text-[#64748B] truncate">
                      {isActivelySearching ? 'Searching...' : 'Open seat'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onOpenInviteModal}
                      className="min-h-[32px] flex-1 px-2 py-1 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border-2 border-[#CBD5E1] hover:border-[#111827] text-[10px] font-display font-extrabold text-[#111827] cursor-pointer whitespace-nowrap"
                    >
                      Invite
                    </button>
                    {isHost && (
                      <button
                        type="button"
                        disabled={waitingBotLoadingSlot === slotColor}
                        onClick={() => onAddSlotBot(slotColor)}
                        className={`min-h-[32px] flex-1 px-2 py-1 rounded-lg border-2 border-[#111827] text-[10px] font-display font-black cursor-pointer disabled:opacity-50 whitespace-nowrap ${tint.badge} ${tint.badgeText}`}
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
            const cleanName = isSeatMe ? 'You' : seat.name.replace(/\s*\(Bot\)\s*/gi, '');
            const eloTier = getEloTierLabel(seat.elo || 1000);
            const seatBonusId = seat.bonusPowerId || (isSeatMe ? pendingBonusPowerId : null);
            const seatBonusDef = seatBonusId ? getNoMercyPowerDef(seatBonusId) : null;

            return (
              <div
                key={seat.uid}
                className={`rounded-2xl border-2 p-2 flex flex-col justify-between gap-1 min-h-[76px] shadow-[0_2px_0_rgba(17,24,39,0.1)] ${tint.card}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className={`text-[10px] font-display font-black truncate ${tint.accent}`}>
                      {colorLabel}
                    </span>
                    <span className="text-[10px] text-[#94A3B8]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[10px] font-bold text-[#475569] truncate">
                      {isSeatHost ? 'Host' : seat.isBot ? 'Bot' : 'Ready'}
                    </span>
                  </div>

                  {isHost && seat.isBot ? (
                    <button
                      type="button"
                      onClick={() => onRemoveBot(seat.uid)}
                      aria-label={`Remove ${cleanName}`}
                      className="w-5 h-5 rounded-md bg-white/90 hover:bg-[#FFE4E6] border border-[#111827]/20 text-[#334155] hover:text-[#BE123C] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  ) : !isSeatMe && !seat.isBot ? (
                    <FriendActionButton
                      target={{
                        uid: seat.uid,
                        displayName: seat.name,
                        avatarId: seat.avatarId,
                      }}
                      compact
                    />
                  ) : null}
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  <PlayerAvatar
                    avatarId={seat.avatarId}
                    frameId={seat.avatarFrame}
                    size="sm"
                    alt={cleanName}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-xs font-black text-[#111827] truncate leading-tight">
                      {cleanName}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-[#475569] tabular-nums">
                      <span className={`font-bold ${eloTier.colorClass}`}>{eloTier.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{seat.elo || 1000}</span>
                    </div>
                  </div>
                </div>

                {/* Compact Seat Footer: Bonus Power Boost / Royale Hearts / Progressive Profile */}
                {seatBonusDef ? (
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#111827]/10 text-[9px] font-display font-extrabold text-[#047857]">
                    <span className="inline-flex items-center gap-1 truncate">
                      <NoMercyPowerIcon powerId={seatBonusDef.id} className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">+{seatBonusDef.shortName} ready</span>
                    </span>
                    {activeVariant === 'battle_royale' && (
                      <span className="inline-flex items-center gap-0.5 shrink-0 text-[#BE123C]">
                        <Heart className="w-2.5 h-2.5 fill-[#E11D48]" />4
                      </span>
                    )}
                  </div>
                ) : activeVariant === 'battle_royale' ? (
                  <div className="flex items-center justify-between pt-1 border-t border-[#111827]/10">
                    <div className="flex items-center gap-0.5" aria-label="4 starting lives">
                      {[0, 1, 2, 3].map((h) => (
                        <Heart key={h} className="w-2.5 h-2.5 fill-[#E11D48] text-[#9F1239]" />
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-0.5 text-[9px] font-display font-extrabold text-[#0369A1]">
                      <Shield className="w-2.5 h-2.5" />
                      +1 Shield
                    </span>
                  </div>
                ) : isSeatMe ? (
                  <div className="pt-1 border-t border-[#111827]/10 space-y-0.5">
                    <div className="flex items-center justify-between text-[9px] font-bold text-[#475569] tabular-nums">
                      <span>
                        Lv.{profile.level || 1} · {profile.wins || 0}W
                      </span>
                      {profile.winStreak >= 2 ? (
                        <span className="inline-flex items-center gap-0.5 font-extrabold text-[#EA580C]">
                          <Flame className="w-2.5 h-2.5" />
                          {profile.winStreak}
                        </span>
                      ) : (
                        <span>{xpProgressPct}% XP</span>
                      )}
                    </div>
                    <div className="h-1 rounded-full bg-white/80 overflow-hidden border border-[#111827]/15">
                      <div
                        className="h-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] rounded-full"
                        style={{ width: `${xpProgressPct}%` }}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. COMPACT / COLLAPSIBLE RULESET & POWER POOL DRAWER (STAYS OUT OF THE WAY UNTIL NEEDED) */}
      {activeVariant === 'classic_chaos' && (
        <section className="studio-card rounded-2xl p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setRulesDrawerOpen((prev) => !prev)}
              aria-expanded={rulesDrawerOpen}
              className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
            >
              <div className="flex -space-x-1.5 shrink-0">
                {enabledPowers.slice(0, 4).map((pid) => {
                  const def = getNoMercyPowerDef(pid);
                  return (
                    <span
                      key={pid}
                      className={`w-6 h-6 rounded-lg border border-[#111827] bg-gradient-to-br ${def.bgGradient} text-white flex items-center justify-center`}
                    >
                      <NoMercyPowerIcon powerId={pid} className="w-3 h-3" />
                    </span>
                  );
                })}
              </div>
              <div className="min-w-0">
                <div className="font-display text-xs font-black text-[#111827] leading-tight truncate">
                  Mystery Crate Pool ({enabledPowers.length}/12)
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] truncate">
                  Turn 1: 1 Offense + 1 Defense · Smash ? crates
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setRulesDrawerOpen((prev) => !prev)}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[10px] font-display font-extrabold text-[#111827] inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>{rulesDrawerOpen ? 'Hide' : isHost ? 'Customize' : 'Powers'}</span>
              {rulesDrawerOpen ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>

          {rulesDrawerOpen && (
            <div className="space-y-2 pt-1.5 border-t border-[#E2E8F0]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex-1 flex items-center gap-1 p-0.5 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0]">
                  {(
                    [
                      { id: 'all', label: 'All (12)' },
                      { id: 'attack', label: 'Attack' },
                      { id: 'defense', label: 'Defense' },
                      { id: 'control', label: 'Control' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setClassicFilter(tab.id)}
                      className={`flex-1 min-h-[26px] px-1.5 py-0.5 rounded-lg text-[10px] font-display font-extrabold cursor-pointer transition whitespace-nowrap ${
                        classicFilter === tab.id
                          ? 'bg-white text-[#111827] shadow-xs'
                          : 'text-[#64748B] hover:text-[#111827]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => setClassicEditMode((prev) => !prev)}
                    className={`min-h-[28px] px-2.5 py-0.5 rounded-lg border text-[10px] font-display font-extrabold cursor-pointer whitespace-nowrap ${
                      classicEditMode
                        ? 'bg-[#111827] text-white border-[#111827]'
                        : 'bg-white text-[#111827] border-[#CBD5E1] hover:border-[#111827]'
                    }`}
                  >
                    {classicEditMode ? 'Done' : 'Toggle'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {filteredClassicPowers.map((pdef) => {
                  const isActive = enabledPowers.includes(pdef.id);
                  const isInspected = inspectedPowerId === pdef.id;
                  return (
                    <button
                      key={pdef.id}
                      type="button"
                      onClick={() => {
                        if (classicEditMode && isHost) {
                          handleTogglePower(pdef.id);
                        } else {
                          setInspectedPowerId((prev) => (prev === pdef.id ? null : pdef.id));
                        }
                      }}
                      aria-pressed={isActive}
                      className={`min-h-[34px] px-1.5 py-1 rounded-xl border-2 text-left flex items-center gap-1.5 cursor-pointer transition-all ${
                        !isActive
                          ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] opacity-65'
                          : isInspected
                            ? 'bg-[#FEF9C3] border-[#111827] text-[#111827]'
                            : 'bg-white border-[#CBD5E1] hover:border-[#111827] text-[#111827]'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md border border-[#111827]/80 flex items-center justify-center shrink-0 ${
                          isActive
                            ? `bg-gradient-to-br ${pdef.bgGradient} text-white`
                            : 'bg-[#E2E8F0] text-[#64748B]'
                        }`}
                      >
                        <NoMercyPowerIcon powerId={pdef.id} className="w-3 h-3" />
                      </span>
                      <span className="font-display text-[10px] font-extrabold truncate leading-tight">
                        {pdef.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>

              {inspectedDef && (
                <div className="rounded-xl bg-[#FFFBEB] border border-[#FCD34D] px-2.5 py-1.5 flex items-start justify-between gap-2 animate-pop-in">
                  <div className="min-w-0">
                    <div className="font-display text-xs font-black text-[#111827]">
                      {inspectedDef.name}{' '}
                      <span className="text-[10px] font-bold text-[#B45309]">
                        · {NO_MERCY_CATEGORY_META[inspectedDef.category].label}
                      </span>
                    </div>
                    <p className="text-[10px] font-medium text-[#334155] leading-snug mt-0.5">
                      {inspectedDef.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedPowerId(null)}
                    aria-label="Close power details"
                    className="p-0.5 text-[#64748B] hover:text-[#111827] cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {activeVariant === 'custom_draft' && (
        <section className="studio-card rounded-2xl p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setRulesDrawerOpen((prev) => !prev)}
              aria-expanded={rulesDrawerOpen}
              className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#1D4ED8] shrink-0" />
              <div className="min-w-0">
                <div className="font-display text-xs font-black text-[#111827] leading-tight truncate">
                  Custom Arena Deck ({enabledPowers.length}/12 active)
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] truncate">
                  {isHost ? 'Tap to curate match powers live' : 'Host curated power pool'}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setRulesDrawerOpen((prev) => !prev)}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#93C5FD] text-[10px] font-display font-extrabold text-[#1D4ED8] inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>{rulesDrawerOpen ? 'Hide' : isHost ? 'Edit Deck' : 'View'}</span>
              {rulesDrawerOpen ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>

          {rulesDrawerOpen && (
            <div className="space-y-2 pt-1.5 border-t border-[#E2E8F0]">
              {isHost && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {DRAFT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyDraftPreset(preset.powers)}
                      className="min-h-[28px] px-2.5 py-0.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#93C5FD] text-[10px] font-display font-extrabold text-[#1E3A8A] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {NO_MERCY_POWER_CATALOG.map((pdef) => {
                  const isSelected = enabledPowers.includes(pdef.id);
                  return (
                    <button
                      key={pdef.id}
                      type="button"
                      onClick={() => handleTogglePower(pdef.id)}
                      aria-pressed={isSelected}
                      className={`min-h-[36px] px-1.5 py-1 rounded-xl border-2 text-left flex items-center gap-1.5 cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-[#EFF6FF] border-[#111827] text-[#111827]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] opacity-65 hover:opacity-100'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? `bg-gradient-to-br ${pdef.bgGradient} border-[#111827] text-white`
                            : 'bg-[#E2E8F0] border-[#CBD5E1] text-[#64748B]'
                        }`}
                      >
                        <NoMercyPowerIcon powerId={pdef.id} className="w-3 h-3" />
                      </span>
                      <span className="font-display text-[10px] font-extrabold truncate flex-1 leading-tight">
                        {pdef.shortName}
                      </span>
                      {isSelected && <Check className="w-3 h-3 text-[#1D4ED8] stroke-[3] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {inspectedDef && (
                <div className="rounded-xl bg-[#EFF6FF] border border-[#93C5FD] px-2.5 py-1.5 flex items-start justify-between gap-2 animate-pop-in">
                  <div className="min-w-0">
                    <div className="font-display text-xs font-black text-[#111827]">
                      {inspectedDef.name}
                    </div>
                    <p className="text-[10px] font-medium text-[#334155] leading-snug mt-0.5">
                      {inspectedDef.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedPowerId(null)}
                    aria-label="Close power details"
                    className="p-0.5 text-[#64748B] hover:text-[#111827] cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {activeVariant === 'battle_royale' && (
        <section className="studio-card rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Skull className="w-4 h-4 text-[#E11D48] shrink-0" />
            <div className="text-[11px] font-bold text-[#334155] leading-snug">
              <strong className="text-[#111827]">4 Lives</strong> · Start with Shield, Dodge &amp;
              Strike · Sky Storms after Turn 16
            </div>
          </div>
        </section>
      )}

      {activeVariant === 'chase_leader' && (
        <section className="studio-card rounded-2xl p-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Crown className="w-4 h-4 text-[#D97706] shrink-0" />
              <span className="font-display text-xs font-black text-[#111827] truncate">
                {chaseMinutes}m Sprint → Crown #1 Hunt
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Sprint duration">
              <Timer className="w-3 h-3 text-[#047857]" />
              {CHASE_MINUTES_OPTIONS.map((mins) => {
                const active = chaseMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    disabled={!isHost}
                    onClick={() => handleSelectChaseMinutes(mins)}
                    className={`min-h-[26px] px-2 py-0.5 rounded-lg font-mono text-[10px] font-black border transition ${
                      active
                        ? 'bg-[#059669] text-white border-[#111827]'
                        : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:border-[#111827]'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {mins}m
                  </button>
                );
              })}
            </div>
          </div>
          <div className="text-[10px] font-semibold text-[#475569] leading-snug">
            <strong className="text-[#0369A1]">Leader:</strong>{' '}
            {LEADER_DEFENSE_POOL.map((id) => getNoMercyPowerDef(id).shortName).join(' · ')}
            {' · '}
            <strong className="text-[#BE123C]">Hunters:</strong>{' '}
            {HUNTER_ATTACK_POOL.map((id) => getNoMercyPowerDef(id).shortName).join(' · ')}
          </div>
        </section>
      )}
    </div>
  );
};
