import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Flame,
  Heart,
  Loader2,
  Pause,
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
  copiedCode: boolean;
  autoFillSeconds: number;
  autoFillPaused: boolean;
  publicMatchWaitSeconds: number;
  waitingBotLoadingSlot: string | null;
  pendingBonusPowerId: NoMercyPowerId | null;
  onClaimStarterPowerAd: () => void;
  onCopyCode: () => void;
  onWhatsAppShare: () => void;
  onNativeShare: () => void;
  onOpenInviteModal: () => void;
  onAddSlotBot: (color: PlayerColor) => void;
  onRemoveBot: (uid: string) => void;
  onUpdateNoMercyConfig: (next: NoMercyConfig) => void;
  onToggleAutoFillPause: () => void;
  onShowToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
  switchingTeamColor?: PlayerColor | null;
  onSwitchTeamSeat?: (targetColor: PlayerColor) => void;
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
    card: 'bg-gradient-to-br from-[#F0FDF4] to-[#DCFCE7] border-[#86EFAC]',
    badge: 'bg-[#15803D]',
    badgeText: 'text-white',
    accent: 'text-[#15803D]',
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
    shortSummary: `All ${ALL_NO_MERCY_POWER_IDS.length} powers · Mystery crates`,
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
    label: 'Balanced (12)',
    powers: [
      'instant_kill',
      'cluster_grenade',
      'landmine_trap',
      'iron_shield',
      'dodge_evade',
      'dont_follow',
      'freeze_all',
      'wormhole_portal',
      'pin_swap',
      'nitro_boost',
      'lucky_six',
      'pick_power',
    ],
  },
  {
    id: 'attack',
    label: 'Heavy Chaos (8)',
    powers: [
      'instant_kill',
      'cluster_grenade',
      'knockback_5',
      'lightning_strike',
      'landmine_trap',
      'wormhole_portal',
      'nitro_boost',
      'pin_swap',
    ],
  },
  {
    id: 'fortress',
    label: 'Fortress (8)',
    powers: [
      'iron_shield',
      'dodge_evade',
      'blocker_wall',
      'cleanse_purge',
      'dont_follow',
      'freeze_all',
      'reverse_turn',
      'lucky_six',
    ],
  },
  {
    id: 'all',
    label: `All ${ALL_NO_MERCY_POWER_IDS.length}`,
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
  copiedCode,
  autoFillSeconds,
  autoFillPaused,
  publicMatchWaitSeconds,
  waitingBotLoadingSlot,
  pendingBonusPowerId,
  onClaimStarterPowerAd,
  onCopyCode,
  onWhatsAppShare,
  onNativeShare,
  onOpenInviteModal,
  onAddSlotBot,
  onRemoveBot,
  onUpdateNoMercyConfig,
  onToggleAutoFillPause,
  onShowToast,
  switchingTeamColor = null,
  onSwitchTeamSeat,
}) => {
  const isTeamMode = Boolean(activeRoom.teamMode);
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
  const [classicFilter, setClassicFilter] = useState<'all' | 'attack' | 'defense' | 'control' | 'utility'>('all');
  const [rulesDrawerOpen, setRulesDrawerOpen] = useState<boolean>(true);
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
    return NO_MERCY_POWER_CATALOG.filter((p) => p.category === classicFilter);
  }, [classicFilter]);

  const handleSwitchVariant = (nextVariant: NoMercyVariant) => {
    if (!isHost || !activeRoom.noMercy || activeRoom.visibility !== 'private') return;
    if (nextVariant === activeVariant) return;
    setInspectedPowerId(null);
    setClassicEditMode(false);
    setRulesDrawerOpen(true);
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

  const royaleStarterSet = new Set<NoMercyPowerId>([
    'iron_shield',
    'dodge_evade',
    'cluster_grenade',
    'instant_kill',
  ]);

  return (
    <div className="flex flex-col gap-2 min-h-0">
      {/* 1. COMPACT TOP COMMAND DECK: MODE HEADER + LIVE MATCHMAKING STATUS */}
      <section
        className={`rounded-2xl border-2 border-[#111827] shadow-[0_2px_0_#111827] p-2.5 space-y-1.5 ${theme.bannerBg}`}
      >
        {/* Row A: Animated Mode Icon + Mode Title + Compact Code & Copy */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl border-2 border-[#111827] bg-white overflow-hidden shrink-0 shadow-[0_2px_0_#111827]">
              <NoMercyModeLogo variant={activeVariant} className="w-full h-full block" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="font-display text-sm font-black text-[#111827] leading-tight truncate">
                  {theme.title}
                </h1>
                {isTeamMode && (
                  <span className="px-1.5 py-0.5 rounded-md bg-[#FEF08A] border border-[#111827] text-[9px] font-display font-black text-[#111827] shrink-0">
                    2v2 TEAM
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 text-[10px] font-bold text-[#475569] tabular-nums">
                <span className={theme.accentText}>
                  {activeRoom.visibility === 'public' ? 'Public' : 'Private'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-black text-[#111827]">
                  {activeRoom.entryStake}c · {isTeamMode ? '2v2' : `${activeRoom.maxPlayers}P`}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {seatCount}/{activeRoom.maxPlayers} ready
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCopyCode}
            title="Copy table code"
            className="min-h-[34px] px-2 py-1 rounded-xl bg-white hover:bg-[#FEF08A] border-2 border-[#111827] font-mono font-black text-xs tracking-[0.08em] text-[#111827] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{activeRoom.roomCode}</span>
            {copiedCode ? (
              <Check className="w-3 h-3 text-[#059669] shrink-0" />
            ) : (
              <Copy className="w-3 h-3 text-[#475569] shrink-0" />
            )}
          </button>
        </div>

        {/* Row B: Slim Live Matchmaking / Share Strip */}
        <div className="rounded-xl border border-[#111827]/15 bg-white/95 px-2 py-1.5 space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {startingMatch || isActivelySearching ? (
                <Loader2 className="w-3 h-3 text-[#1D4ED8] animate-spin shrink-0" />
              ) : autoFillPaused && activeRoom.visibility === 'public' ? (
                <Pause className="w-3 h-3 text-[#B45309] shrink-0" />
              ) : (
                <Users className="w-3 h-3 text-[#059669] shrink-0" />
              )}
              <span className="font-display text-[11px] font-extrabold text-[#111827] truncate">
                {startingMatch
                  ? 'Launching arena...'
                  : seatCount >= activeRoom.maxPlayers
                    ? 'All fighters seated · Starting...'
                    : activeRoom.visibility === 'public'
                      ? isHost
                        ? autoFillPaused
                          ? `Auto-fill paused (${seatCount}/${activeRoom.maxPlayers})`
                          : `Finding players · Bots in ${autoFillSeconds}s`
                        : `Finding players (${seatCount}/${activeRoom.maxPlayers})`
                      : `Waiting · ${openSeatsCount} open seat${openSeatsCount === 1 ? '' : 's'}`}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {activeRoom.visibility === 'public' && isHost && openSeatsCount > 0 && (
                <button
                  type="button"
                  onClick={onToggleAutoFillPause}
                  className="min-h-[26px] px-2 py-0.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#111827] text-[10px] font-display font-extrabold text-[#111827] cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Clock className="w-2.5 h-2.5 text-[#1D4ED8]" />
                  <span>{autoFillPaused ? 'Resume' : 'Pause'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onWhatsAppShare}
                aria-label="Share on WhatsApp"
                className="min-h-[26px] px-2 py-0.5 rounded-lg game-btn-green font-display font-extrabold text-[10px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-2.5 h-2.5 shrink-0" />
                <span className="hidden sm:inline">WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={onNativeShare}
                aria-label="Share invite link"
                className="min-h-[26px] px-2 py-0.5 rounded-lg game-btn-blue font-display font-extrabold text-[10px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Share2 className="w-2.5 h-2.5 shrink-0" />
                <span className="hidden sm:inline">Share</span>
              </button>
            </div>
          </div>

          {activeRoom.visibility === 'public' && isHost && !autoFillPaused && openSeatsCount > 0 && (
            <div className="h-1 rounded-full overflow-hidden bg-[#E2E8F0]">
              <div
                className="h-full transition-all duration-700 bg-gradient-to-r from-[#2563EB] to-[#0EA5E9]"
                style={{ width: `${matchmakingPct}%` }}
              />
            </div>
          )}
        </div>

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
                    className={`min-h-[28px] px-1.5 py-0.5 rounded-lg font-display text-[10px] font-extrabold transition-all cursor-pointer whitespace-nowrap truncate ${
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

      {/* 2. SLIM REWARDED AD STARTER POWER-UP BOOST (SLOT 3 ON TURN 1) */}
      <section
        className={`rounded-2xl border-2 px-2.5 py-1.5 flex items-center justify-between gap-2 ${
          myArmedPowerDef
            ? 'bg-gradient-to-r from-[#ECFDF5] to-[#D1FAE5] border-[#059669]'
            : 'bg-gradient-to-r from-[#FFFBEB] to-[#FEF3C7] border-[#111827] shadow-[0_2px_0_#111827]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {myArmedPowerDef ? (
            <div
              className={`w-8 h-8 rounded-xl border-2 border-[#111827] bg-gradient-to-br ${myArmedPowerDef.bgGradient} text-white flex items-center justify-center shrink-0`}
            >
              <NoMercyPowerIcon powerId={myArmedPowerDef.id} className="w-4 h-4" />
            </div>
          ) : (
            <div className="w-8 h-8 rounded-xl border-2 border-[#111827] bg-gradient-to-br from-[#FACC15] to-[#F97316] text-[#111827] flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4 fill-current" />
            </div>
          )}

          <div className="min-w-0">
            <div className="font-display text-xs font-black text-[#111827] leading-tight truncate">
              {myArmedPowerDef
                ? `Bonus Armed: ${myArmedPowerDef.name}`
                : 'Start with +1 Bonus Power-Up'}
            </div>
            <div className="text-[10px] font-semibold text-[#475569] leading-tight truncate">
              {myArmedPowerDef
                ? 'Loaded in Slot 3 on Turn 1'
                : 'Optional short ad · Extra power on Turn 1'}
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
            className="min-h-[34px] px-2.5 py-1 rounded-xl game-btn-gold font-display font-black text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <PlaySquare className="w-3.5 h-3.5 shrink-0" />
            <span>Watch Ad</span>
          </button>
        )}
      </section>

      {/* 3. SLIM EQUAL-HEIGHT FIGHTER ROSTER (2x2 SOLO OR TEAM GOLD VS TEAM BLUE) */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="font-display text-xs font-extrabold text-[#111827]">
            {isTeamMode ? '2v2 Squads · Tap an open seat to switch' : 'Arena Fighters'}
          </h2>
          <span className="font-mono text-[10px] font-extrabold text-[#475569] tabular-nums">
            {seatCount} / {activeRoom.maxPlayers} seated
          </span>
        </div>

        {isTeamMode ? (
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {
                  id: 'A',
                  title: 'Team Gold',
                  sub: 'Red + Yellow',
                  colors: ['red', 'yellow'] as PlayerColor[],
                  headerBg: 'bg-gradient-to-r from-[#FEF08A] to-[#FDE68A] border-[#CA8A04] text-[#854D0E]',
                  wrapBg: 'bg-[#FFFDF5] border-[#EAB308]',
                },
                {
                  id: 'B',
                  title: 'Team Blue',
                  sub: 'Green + Blue',
                  colors: ['green', 'blue'] as PlayerColor[],
                  headerBg: 'bg-gradient-to-r from-[#DBEAFE] to-[#BFDBFE] border-[#2563EB] text-[#1E40AF]',
                  wrapBg: 'bg-[#F8FBFF] border-[#3B82F6]',
                },
              ]
            ).map((team) => (
              <div
                key={team.id}
                className={`rounded-2xl border-2 p-1.5 space-y-1.5 ${team.wrapBg}`}
              >
                <div
                  className={`rounded-xl border px-2 py-1 flex items-center justify-between gap-1 ${team.headerBg}`}
                >
                  <span className="font-display text-[11px] font-black leading-none">
                    {team.title}
                  </span>
                  <span className="text-[9px] font-bold opacity-85 truncate">{team.sub}</span>
                </div>

                {team.colors.map((slotColor) => {
                  const seat = activeRoom.seats.find((s) => s.color === slotColor);
                  const tint = SEAT_TINT_MAP[slotColor];
                  const colorLabel = PLAYER_COLOR_META[slotColor].label;

                  if (!seat) {
                    const canSwitchHere = Boolean(mySeat && onSwitchTeamSeat && mySeat.color !== slotColor);
                    const isSwitching = switchingTeamColor === slotColor;
                    return (
                      <div
                        key={`team-open-${slotColor}`}
                        className="min-h-[70px] rounded-xl border-2 border-dashed border-[#94A3B8] bg-white p-1.5 flex flex-col justify-between gap-1"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className={`text-[10px] font-display font-black ${tint.accent}`}>
                            {colorLabel}
                          </span>
                          <span className="text-[9px] font-bold text-[#64748B]">Open</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {canSwitchHere && (
                            <button
                              type="button"
                              disabled={switchingTeamColor !== null}
                              onClick={() => onSwitchTeamSeat?.(slotColor)}
                              className="flex-1 min-h-[30px] px-1.5 py-0.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] border-2 border-[#111827] text-[10px] font-display font-black text-[#1D4ED8] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              {isSwitching ? '...' : 'Join Seat'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={onOpenInviteModal}
                            className="flex-1 min-h-[30px] px-1.5 py-0.5 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#CBD5E1] hover:border-[#111827] text-[10px] font-display font-extrabold text-[#111827] cursor-pointer whitespace-nowrap"
                          >
                            Invite
                          </button>
                          {isHost && (
                            <button
                              type="button"
                              disabled={waitingBotLoadingSlot === slotColor}
                              onClick={() => onAddSlotBot(slotColor)}
                              className={`min-h-[30px] px-1.5 py-0.5 rounded-lg border-2 border-[#111827] text-[10px] font-display font-black cursor-pointer disabled:opacity-50 whitespace-nowrap ${tint.badge} ${tint.badgeText}`}
                            >
                              {waitingBotLoadingSlot === slotColor ? '...' : '+Bot'}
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
                      className={`min-h-[70px] rounded-xl border-2 p-1.5 flex flex-col justify-between gap-1 ${tint.card}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className={`text-[10px] font-display font-black truncate ${tint.accent}`}>
                            {colorLabel}
                          </span>
                          <span className="text-[9px] font-bold text-[#475569] truncate">
                            · {isSeatHost ? 'Host' : seat.isBot ? 'Bot' : 'Ready'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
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
                      </div>

                      <div className="flex items-center gap-1.5 min-w-0">
                        <PlayerAvatar
                          avatarId={seat.avatarId}
                          frameId={seat.avatarFrame}
                          size="xs"
                          alt={cleanName}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-xs font-black text-[#111827] truncate leading-tight">
                            {cleanName}
                          </div>
                          {seatBonusDef ? (
                            <div className="flex items-center gap-1 text-[9px] font-display font-extrabold text-[#047857] leading-tight truncate">
                              <NoMercyPowerIcon powerId={seatBonusDef.id} className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">+{seatBonusDef.shortName}</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 text-[9px] font-semibold text-[#475569] tabular-nums leading-tight">
                              <span className={`font-bold ${eloTier.colorClass}`}>{eloTier.label}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{seat.elo || 1000}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 auto-rows-fr gap-1.5">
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
                    className="h-full min-h-[68px] rounded-xl border-2 border-dashed border-[#94A3B8] bg-white/95 p-1.5 sm:p-2 flex flex-col justify-between gap-1 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[10px] font-display font-black ${tint.accent}`}>
                        {colorLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold text-[#64748B] truncate">
                        {isActivelySearching && (
                          <Loader2 className="w-2.5 h-2.5 animate-spin text-[#2563EB] shrink-0" />
                        )}
                        <span>{isActivelySearching ? 'Searching...' : 'Open'}</span>
                      </span>
                    </div>

                    <div className={`grid gap-1 ${isHost ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      <button
                        type="button"
                        onClick={onOpenInviteModal}
                        className="min-h-[30px] px-1.5 py-0.5 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border-2 border-[#CBD5E1] hover:border-[#111827] text-[10px] font-display font-extrabold text-[#111827] cursor-pointer whitespace-nowrap"
                      >
                        Invite
                      </button>
                      {isHost && (
                        <button
                          type="button"
                          disabled={waitingBotLoadingSlot === slotColor}
                          onClick={() => onAddSlotBot(slotColor)}
                          className={`min-h-[30px] px-1.5 py-0.5 rounded-lg border-2 border-[#111827] text-[10px] font-display font-black cursor-pointer disabled:opacity-50 whitespace-nowrap ${tint.badge} ${tint.badgeText}`}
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
                  className={`h-full min-h-[68px] rounded-xl border-2 p-1.5 sm:p-2 flex flex-col justify-between gap-1 shadow-[0_2px_0_rgba(17,24,39,0.1)] ${tint.card}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className={`text-[10px] font-display font-black truncate ${tint.accent}`}>
                        {colorLabel}
                      </span>
                      <span className="text-[9px] text-[#94A3B8]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[9px] font-bold text-[#475569] truncate">
                        {isSeatHost ? 'Host' : seat.isBot ? 'Bot' : 'Ready'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {activeVariant === 'battle_royale' && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[9px] font-mono font-black text-[#BE123C]"
                          title="4 starting lives"
                        >
                          <Heart className="w-2.5 h-2.5 fill-[#E11D48]" />4
                        </span>
                      )}
                      {isSeatMe && profile.winStreak >= 2 && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold text-[#EA580C]">
                          <Flame className="w-2.5 h-2.5" />
                          {profile.winStreak}
                        </span>
                      )}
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
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0">
                    <PlayerAvatar
                      avatarId={seat.avatarId}
                      frameId={seat.avatarFrame}
                      size="xs"
                      alt={cleanName}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-xs font-black text-[#111827] truncate leading-tight">
                        {cleanName}
                      </div>
                      {seatBonusDef ? (
                        <div className="flex items-center gap-1 text-[9px] font-display font-extrabold text-[#047857] leading-tight truncate">
                          <NoMercyPowerIcon powerId={seatBonusDef.id} className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">+{seatBonusDef.shortName}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-[9px] font-semibold text-[#475569] tabular-nums leading-tight">
                          <span className={`font-bold ${eloTier.colorClass}`}>{eloTier.label}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{seat.elo || 1000}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {isTeamMode && (
          <div className="rounded-xl bg-[#FFFBEB] border border-[#F59E0B] px-2.5 py-1.5 text-[10px] font-bold text-[#92400E] leading-snug">
            No friendly fire · Powers protect your ally · Finish all 4 pins to assist your partner! Open seats auto-fill with bots when the match begins.
          </div>
        )}
      </section>

      {/* 4. ALWAYS-VISIBLE ACTIVE POWERS PANEL (OPEN BY DEFAULT ACROSS ALL 4 NO MERCY MODES) */}
      {activeVariant === 'classic_chaos' && (
        <section className="studio-card rounded-2xl p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-display text-xs font-black text-[#111827] leading-tight truncate">
                Active Arena Powers ({enabledPowers.length}/{ALL_NO_MERCY_POWER_IDS.length})
              </div>
              <div className="text-[10px] font-semibold text-[#64748B] truncate">
                {classicEditMode && isHost
                  ? 'Tap powers to enable or disable'
                  : 'Tap any power to inspect · Smash ? crates'}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {isHost && (
                <button
                  type="button"
                  onClick={() => {
                    setRulesDrawerOpen(true);
                    setClassicEditMode((prev) => !prev);
                  }}
                  className={`min-h-[28px] px-2.5 py-0.5 rounded-lg border text-[10px] font-display font-extrabold cursor-pointer whitespace-nowrap ${
                    classicEditMode
                      ? 'bg-[#111827] text-white border-[#111827]'
                      : 'bg-[#FEF9C3] text-[#111827] border-[#111827]'
                  }`}
                >
                  {classicEditMode ? 'Done' : 'Edit'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setRulesDrawerOpen((prev) => !prev)}
                aria-expanded={rulesDrawerOpen}
                aria-label={rulesDrawerOpen ? 'Collapse powers' : 'Expand powers'}
                className="min-h-[28px] min-w-[28px] px-1.5 py-0.5 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] inline-flex items-center justify-center cursor-pointer"
              >
                {rulesDrawerOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {rulesDrawerOpen && (
            <div className="space-y-1.5 pt-1 border-t border-[#E2E8F0]">
              <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0]">
                {(
                  [
                    { id: 'all', label: `All (${ALL_NO_MERCY_POWER_IDS.length})` },
                    { id: 'attack', label: 'Attack' },
                    { id: 'defense', label: 'Defense' },
                    { id: 'control', label: 'Control' },
                    { id: 'utility', label: 'Special' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setClassicFilter(tab.id)}
                    className={`flex-1 min-h-[24px] px-1.5 py-0.5 rounded-lg text-[10px] font-display font-extrabold cursor-pointer transition whitespace-nowrap ${
                      classicFilter === tab.id
                        ? 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#64748B] hover:text-[#111827]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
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
                          ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] opacity-60'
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
                      <span className="font-display text-[10px] font-extrabold truncate leading-tight flex-1">
                        {pdef.shortName}
                      </span>
                      {classicEditMode && isHost && isActive && (
                        <Check className="w-3 h-3 text-[#059669] stroke-[3] shrink-0" />
                      )}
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
            <div className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal className="w-4 h-4 text-[#1D4ED8] shrink-0" />
              <div className="min-w-0">
                <div className="font-display text-xs font-black text-[#111827] leading-tight truncate">
                  Select Match Powers ({enabledPowers.length}/{ALL_NO_MERCY_POWER_IDS.length} active)
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] truncate">
                  {isHost ? 'Tap any power below to toggle live' : 'Host-selected power deck'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRulesDrawerOpen((prev) => !prev)}
              aria-expanded={rulesDrawerOpen}
              aria-label={rulesDrawerOpen ? 'Collapse power deck' : 'Expand power deck'}
              className="min-h-[28px] min-w-[28px] px-1.5 py-0.5 rounded-lg bg-[#EFF6FF] border border-[#93C5FD] text-[#1D4ED8] inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              {rulesDrawerOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {rulesDrawerOpen && (
            <div className="space-y-1.5 pt-1 border-t border-[#E2E8F0]">
              {isHost && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {DRAFT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyDraftPreset(preset.powers)}
                      className="min-h-[26px] px-2 py-0.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#93C5FD] text-[10px] font-display font-extrabold text-[#1E3A8A] cursor-pointer whitespace-nowrap shrink-0"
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
                      className={`min-h-[34px] px-1.5 py-1 rounded-xl border-2 text-left flex items-center gap-1.5 cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-[#EFF6FF] border-[#111827] text-[#111827]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] opacity-60 hover:opacity-100'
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
        <section className="studio-card rounded-2xl p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Skull className="w-4 h-4 text-[#E11D48] shrink-0" />
              <div className="min-w-0">
                <div className="font-display text-xs font-black text-[#111827] leading-tight truncate">
                  Royale Arsenal · 4 Lives &amp; Turn-1 Shield
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] truncate">
                  Highlighted powers load Turn 1 · Sky Storms Turn 16+
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-display font-extrabold text-[#0369A1] shrink-0 whitespace-nowrap">
              <Shield className="w-3 h-3" />
              +1 Shield
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 pt-1 border-t border-[#E2E8F0]">
            {NO_MERCY_POWER_CATALOG.map((pdef) => {
              const isStarter = royaleStarterSet.has(pdef.id);
              const isInspected = inspectedPowerId === pdef.id;
              return (
                <button
                  key={pdef.id}
                  type="button"
                  onClick={() => setInspectedPowerId((prev) => (prev === pdef.id ? null : pdef.id))}
                  className={`min-h-[34px] px-1.5 py-1 rounded-xl border-2 text-left flex items-center gap-1.5 cursor-pointer transition-all ${
                    isInspected
                      ? 'bg-[#FFE4E6] border-[#111827] text-[#111827]'
                      : isStarter
                        ? 'bg-[#FFF1F2] border-[#FB7185] text-[#111827]'
                        : 'bg-white border-[#CBD5E1] hover:border-[#111827] text-[#111827]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md border border-[#111827]/80 bg-gradient-to-br ${pdef.bgGradient} text-white flex items-center justify-center shrink-0`}
                  >
                    <NoMercyPowerIcon powerId={pdef.id} className="w-3 h-3" />
                  </span>
                  <span className="font-display text-[10px] font-extrabold truncate leading-tight flex-1">
                    {pdef.shortName}
                  </span>
                  {isStarter && (
                    <span className="text-[8px] font-mono font-black text-[#BE123C] shrink-0">
                      T1
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {inspectedDef && (
            <div className="rounded-xl bg-[#FFF1F2] border border-[#FDA4AF] px-2.5 py-1.5 flex items-start justify-between gap-2 animate-pop-in">
              <div className="min-w-0">
                <div className="font-display text-xs font-black text-[#111827]">
                  {inspectedDef.name}
                  {royaleStarterSet.has(inspectedDef.id) && (
                    <span className="text-[10px] font-bold text-[#BE123C]"> · Turn-1 Starter</span>
                  )}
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
        </section>
      )}

      {activeVariant === 'chase_leader' && (
        <section className="studio-card rounded-2xl p-2.5 space-y-2">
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

          <div className="space-y-2 pt-1 border-t border-[#E2E8F0]">
            <div className="space-y-1">
              <div className="text-[10px] font-display font-black text-[#0369A1]">
                Crown Leader Defense Powers
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {LEADER_DEFENSE_POOL.map((pid) => {
                  const pdef = getNoMercyPowerDef(pid);
                  const isInspected = inspectedPowerId === pid;
                  return (
                    <button
                      key={`leader-${pid}`}
                      type="button"
                      onClick={() => setInspectedPowerId((prev) => (prev === pid ? null : pid))}
                      className={`min-h-[32px] px-1.5 py-1 rounded-xl border-2 text-left flex items-center gap-1.5 cursor-pointer transition-all ${
                        isInspected
                          ? 'bg-[#E0F2FE] border-[#111827] text-[#111827]'
                          : 'bg-[#F0F9FF] border-[#BAE6FD] hover:border-[#111827] text-[#111827]'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md border border-[#111827]/80 bg-gradient-to-br ${pdef.bgGradient} text-white flex items-center justify-center shrink-0`}
                      >
                        <NoMercyPowerIcon powerId={pid} className="w-3 h-3" />
                      </span>
                      <span className="font-display text-[10px] font-extrabold truncate leading-tight">
                        {pdef.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] font-display font-black text-[#BE123C]">
                Hunter Attack Powers
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {HUNTER_ATTACK_POOL.map((pid) => {
                  const pdef = getNoMercyPowerDef(pid);
                  const isInspected = inspectedPowerId === pid;
                  return (
                    <button
                      key={`hunter-${pid}`}
                      type="button"
                      onClick={() => setInspectedPowerId((prev) => (prev === pid ? null : pid))}
                      className={`min-h-[32px] px-1.5 py-1 rounded-xl border-2 text-left flex items-center gap-1.5 cursor-pointer transition-all ${
                        isInspected
                          ? 'bg-[#FFE4E6] border-[#111827] text-[#111827]'
                          : 'bg-[#FFF1F2] border-[#FECDD3] hover:border-[#111827] text-[#111827]'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md border border-[#111827]/80 bg-gradient-to-br ${pdef.bgGradient} text-white flex items-center justify-center shrink-0`}
                      >
                        <NoMercyPowerIcon powerId={pid} className="w-3 h-3" />
                      </span>
                      <span className="font-display text-[10px] font-extrabold truncate leading-tight">
                        {pdef.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {inspectedDef && (
              <div className="rounded-xl bg-[#ECFDF5] border border-[#6EE7B7] px-2.5 py-1.5 flex items-start justify-between gap-2 animate-pop-in">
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
        </section>
      )}
    </div>
  );
};
