import React from 'react';
import {
  Bot,
  Check,
  Coins,
  Crown,
  Flame,
  Gift,
  KeyRound,
  Palette,
  Play,
  PlusSquare,
  Skull,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  BOARD_THEMES,
  HERO_STUDIO_BOARD_IMAGE,
  MODE_DUEL1V1_IMAGE,
  MODE_PASSPLAY_IMAGE,
  MODE_VSBOT_IMAGE,
} from '../data/catalog';
import {
  NM_HERO_ARENA_IMAGE,
  NO_MERCY_VARIANT_LIST,
} from '../data/noMercyCatalog';
import {
  AiDifficulty,
  GameMode,
  NoMercyConfig,
  NoMercyVariant,
} from '../types';

const CHASE_MINUTES = [3, 4, 5] as const;

export interface LobbyVisualV2Props {
  isNoMercyTab: boolean;
  busyAction: string | null;
  mode: GameMode;
  playerCount: 2 | 3 | 4;
  setPlayerCount: (cnt: 2 | 3 | 4) => void;
  stake: 100 | 250 | 500;
  aiDifficulty: AiDifficulty;
  noMercyConfig: NoMercyConfig;
  setNoMercyConfig: React.Dispatch<React.SetStateAction<NoMercyConfig>>;
  onSelectVariant: (variant: NoMercyVariant) => void;
  onQuickOnlineMode: (cnt: 2 | 3 | 4, actionKey: string) => void;
  onCreatePrivate: () => void;
  onOpenJoinModal: () => void;
  onOpenOptionsModal: () => void;
  onOpenRandomMatchModal: () => void;
  onOpenPassPlay: () => void;
  onOpenNoMercyDeckModal: () => void;
  onOpenSocialTablesModal: () => void;
  onLaunchOfflineBots: (withNoMercy: boolean) => void;
  onOpenWheel: () => void;
  onClaimOrOpenRewards: () => void;
  onOpenCups: () => void;
  onOpenAtelier: () => void;
  onClaimFreeCoinsAd: () => void;
  dailyChestReady: boolean;
  freeTournamentTickets: number;
  onlineFriendsCount: number;
  openRoomsCount: number;
  equippedBoardThemeId: string;
  hasClaimableNoMercyMission?: boolean;
}

function getNoMercyV2BadgeStyle(variant: NoMercyVariant): {
  icon: React.ReactNode;
  iconBg: string;
  selectedCard: string;
} {
  switch (variant) {
    case 'classic_chaos':
      return {
        icon: <Zap className="h-3.5 w-3.5 text-[#111827] fill-[#111827]" />,
        iconBg: 'bg-gradient-to-b from-[#FFF066] to-[#FACC15]',
        selectedCard:
          'bg-gradient-to-br from-[#FEF08A] via-[#FDE047] to-[#F59E0B] text-[#111827] border-2 border-[#111827] shadow-[0_3px_0_#111827]',
      };
    case 'custom_draft':
      return {
        icon: <SlidersHorizontal className="h-3.5 w-3.5 text-white" />,
        iconBg: 'bg-gradient-to-b from-[#38BDF8] to-[#1D4ED8]',
        selectedCard:
          'bg-gradient-to-br from-[#38BDF8] via-[#2563EB] to-[#1D4ED8] text-white border-2 border-[#111827] shadow-[0_3px_0_#111827]',
      };
    case 'battle_royale':
      return {
        icon: <Skull className="h-3.5 w-3.5 text-white" />,
        iconBg: 'bg-gradient-to-b from-[#FF5E7E] to-[#E11D48]',
        selectedCard:
          'bg-gradient-to-br from-[#FF5E7E] via-[#E11D48] to-[#9F1239] text-white border-2 border-[#111827] shadow-[0_3px_0_#111827]',
      };
    case 'chase_leader':
      return {
        icon: <Crown className="h-3.5 w-3.5 text-white" />,
        iconBg: 'bg-gradient-to-b from-[#34F59F] to-[#059669]',
        selectedCard:
          'bg-gradient-to-br from-[#34D399] via-[#10B981] to-[#047857] text-white border-2 border-[#111827] shadow-[0_3px_0_#111827]',
      };
  }
}

export function LobbyVisualV2({
  isNoMercyTab,
  busyAction,
  mode,
  playerCount,
  setPlayerCount,
  stake,
  noMercyConfig,
  setNoMercyConfig,
  onSelectVariant,
  onQuickOnlineMode,
  onCreatePrivate,
  onOpenJoinModal,
  onOpenOptionsModal,
  onOpenRandomMatchModal,
  onOpenPassPlay,
  onOpenNoMercyDeckModal,
  onOpenSocialTablesModal,
  onLaunchOfflineBots,
  onOpenWheel,
  onClaimOrOpenRewards,
  onOpenCups,
  onOpenAtelier,
  onClaimFreeCoinsAd,
  dailyChestReady,
  freeTournamentTickets,
  onlineFriendsCount,
  openRoomsCount,
  equippedBoardThemeId,
  hasClaimableNoMercyMission = false,
}: LobbyVisualV2Props) {
  const boardMeta =
    BOARD_THEMES.find((b) => b.id === equippedBoardThemeId) || BOARD_THEMES[0];
  const socialSummary =
    openRoomsCount > 0 || onlineFriendsCount > 0
      ? `${openRoomsCount} Open · ${onlineFriendsCount} Online`
      : 'Friends & Tables';

  if (isNoMercyTab) {
    return (
      <div className="space-y-2.5 sm:space-y-3.5 animate-pop-in">
        {/* DRAMATIC OBSIDIAN-CRIMSON NO MERCY HERO ARENA CARD */}
        <section className="rounded-3xl border-2 border-[#111827] bg-gradient-to-b from-[#1E1B4B] via-[#31102F] to-[#17122B] shadow-[0_6px_0_#111827,0_16px_32px_rgba(225,29,72,0.3)] p-2.5 sm:p-4 space-y-2.5 sm:space-y-3 text-white">
          {/* Illustrated Volcanic Arena Header */}
          <div className="relative rounded-2xl overflow-hidden border-2 border-[#111827] bg-[#0F172A] h-[82px] sm:h-[126px] shadow-[inset_0_2px_0_rgba(255,255,255,0.2)]">
            <img
              src={NM_HERO_ARENA_IMAGE}
              alt="Ludo No Mercy Arena"
              draggable={false}
              className="w-full h-full object-cover object-center select-none animate-art-breathe"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17122B]/90 via-[#4C0519]/25 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-amber-200/35 to-transparent animate-shine-sweep"
            />

            <div className="absolute top-2 inset-x-2.5 z-10 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gradient-to-b from-[#FFF066] to-[#F59E0B] text-[#111827] border-2 border-[#111827] text-[10px] font-display font-black uppercase tracking-wider shadow-xs whitespace-nowrap">
                <Zap className="w-3 h-3 fill-current shrink-0" />
                12 Powers
              </span>

              <button
                type="button"
                onClick={onOpenOptionsModal}
                className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#0F172A]/85 hover:bg-[#1E293B] border border-white/30 text-[10px] font-display font-extrabold text-white cursor-pointer whitespace-nowrap touch-manipulation"
                title="Change Players, Stake & Bot Skill"
              >
                <SlidersHorizontal className="w-3 h-3 text-[#FACC15] shrink-0" />
                <span>
                  {playerCount}P · {stake}c
                </span>
              </button>
            </div>

            <div className="absolute bottom-2 inset-x-2.5 z-10 flex items-end justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Flame className="w-5 h-5 text-[#FACC15] fill-[#FACC15] shrink-0 drop-shadow" />
                <h1 className="font-display text-lg sm:text-2xl font-black tracking-tight text-white leading-none drop-shadow truncate">
                  No Mercy Arena
                </h1>
              </div>
              <button
                type="button"
                onClick={onOpenSocialTablesModal}
                className="lg:hidden inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/30 px-2 py-1 text-[10px] font-display font-extrabold text-[#FEF08A] whitespace-nowrap cursor-pointer touch-manipulation"
              >
                <Users className="w-3 h-3 shrink-0" />
                <span>{openRoomsCount > 0 ? `${openRoomsCount} Open` : 'Tables'}</span>
              </button>
            </div>
          </div>

          {/* Primary Play with Friends Actions (Create Room + Join Code kept front & center!) */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={onCreatePrivate}
              className="min-h-[46px] py-2 px-3 rounded-2xl game-btn-blue btn-gloss-sheen font-display font-black text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap touch-manipulation"
            >
              <PlusSquare className="w-4 h-4 shrink-0" />
              <span>{busyAction === 'private' ? 'Creating...' : 'Create Room'}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={onOpenJoinModal}
              className="min-h-[46px] py-2 px-3 rounded-2xl game-btn-gold btn-gloss-sheen font-display font-black text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap touch-manipulation"
            >
              <KeyRound className="w-4 h-4 shrink-0" />
              <span>Join Code</span>
            </button>
          </div>

          {/* Pick Arena Ruleset (High-Contrast 2x2 Arcade Cards) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xs sm:text-sm font-black text-[#FEF08A] tracking-wide uppercase">
                Arena Ruleset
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
                            ? 'bg-[#FACC15] text-[#111827] border-[#111827]'
                            : 'bg-white/10 text-white/80 border-white/20 hover:bg-white/20'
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
                  onClick={onOpenNoMercyDeckModal}
                  className="px-2.5 py-0.5 rounded-lg bg-[#FACC15] border-2 border-[#111827] text-[#111827] text-[10px] font-display font-black cursor-pointer hover:brightness-105"
                >
                  Deck ({noMercyConfig.enabledPowers.length}/12) · Edit
                </button>
              ) : (
                <span className="text-[11px] font-bold text-[#FDA4AF]">
                  {noMercyConfig.variant === 'battle_royale'
                    ? '4 Lives · Last Standing'
                    : 'Mystery Crates Active'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {NO_MERCY_VARIANT_LIST.map((meta) => {
                const selected = noMercyConfig.variant === meta.id;
                const badgeStyle = getNoMercyV2BadgeStyle(meta.id);
                const isLightSelected = selected && meta.id === 'classic_chaos';
                const shortTitle =
                  meta.id === 'classic_chaos'
                    ? 'Classic Chaos'
                    : meta.id === 'custom_draft'
                      ? 'Power Draft'
                      : meta.id === 'battle_royale'
                        ? 'Battle Royale'
                        : 'Chase Leader';
                const shortSub =
                  meta.id === 'classic_chaos'
                    ? 'All 12 Powers'
                    : meta.id === 'custom_draft'
                      ? 'Pick Your Deck'
                      : meta.id === 'battle_royale'
                        ? 'Last Standing'
                        : 'Hunt Crown';
                return (
                  <button
                    key={meta.id}
                    type="button"
                    onClick={() => onSelectVariant(meta.id)}
                    className={`group rounded-2xl p-2 text-left transition-all cursor-pointer flex items-center gap-2 min-h-[54px] touch-manipulation ${
                      selected
                        ? badgeStyle.selectedCard
                        : 'bg-white/10 hover:bg-white/16 border-2 border-white/15 text-white'
                    }`}
                  >
                    <div className="relative w-10 h-10 rounded-xl border-2 border-[#111827] overflow-hidden shrink-0 shadow-xs bg-[#0f172a]">
                      <img
                        src={meta.imageUrl}
                        alt={`${shortTitle} mode artwork`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span
                        className={`absolute bottom-0.5 right-0.5 w-4 h-4 rounded-md border border-[#111827] flex items-center justify-center shadow-xs ${badgeStyle.iconBg}`}
                      >
                        <span className="scale-75 flex items-center justify-center">
                          {badgeStyle.icon}
                        </span>
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`font-display text-xs font-black truncate ${
                            isLightSelected ? 'text-[#111827]' : 'text-white'
                          }`}
                        >
                          {shortTitle}
                        </span>
                        {selected && (
                          <Check
                            className={`w-3.5 h-3.5 shrink-0 stroke-[3] ${
                              isLightSelected ? 'text-[#111827]' : 'text-[#FEF08A]'
                            }`}
                          />
                        )}
                      </div>
                      <div
                        className={`text-[10px] font-bold truncate ${
                          isLightSelected
                            ? 'text-[#78350F]'
                            : selected
                              ? 'text-white/90'
                              : 'text-white/65'
                        }`}
                      >
                        {shortSub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Play Live Random Match Bar + Offline Strip */}
          <div className="rounded-2xl border-2 border-white/15 bg-black/25 p-2 space-y-2">
            <div className="flex items-center gap-2">
              <div
                className="flex items-center p-0.5 rounded-xl bg-black/40 border border-white/20 shrink-0"
                aria-label="Player count"
              >
                {([2, 3, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setPlayerCount(cnt)}
                    className={`min-h-[34px] px-2.5 rounded-lg font-mono text-[11px] font-black cursor-pointer transition touch-manipulation ${
                      playerCount === cnt
                        ? 'bg-[#FACC15] text-[#111827]'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {cnt}P
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => onQuickOnlineMode(playerCount, 'nm_live')}
                className="min-h-[42px] flex-1 py-2 px-3 rounded-xl game-btn-crimson btn-gloss-sheen font-display font-black text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap touch-manipulation"
              >
                <Zap className="w-4 h-4 text-[#FEF08A] fill-[#FEF08A] shrink-0" />
                <span>
                  {busyAction === 'nm_live'
                    ? 'Matching...'
                    : `Play Online (${playerCount}P)`}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onLaunchOfflineBots(true)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 font-display font-extrabold text-[11px] text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap touch-manipulation"
              >
                <Bot className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                <span>Offline vs Bots</span>
              </button>
              <button
                type="button"
                onClick={onOpenPassPlay}
                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 font-display font-extrabold text-[11px] text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap touch-manipulation"
              >
                <Users className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                <span>Pass &amp; Play</span>
              </button>
            </div>
          </div>
        </section>

        {/* Compact Reward & Action Dock */}
        <section className="grid grid-cols-4 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onClaimOrOpenRewards}
            className={`relative min-h-[58px] p-1.5 rounded-2xl arcade-tile-gold text-center cursor-pointer flex flex-col items-center justify-center touch-manipulation ${
              dailyChestReady || hasClaimableNoMercyMission ? 'animate-chest-wiggle' : ''
            }`}
          >
            {(dailyChestReady || hasClaimableNoMercyMission) && (
              <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#E11D48] border-2 border-white animate-pulse" />
            )}
            <Gift className="w-4 h-4 text-[#111827] shrink-0" />
            <span className="mt-0.5 font-display text-[10px] sm:text-[11px] font-black text-[#111827] truncate w-full">
              {hasClaimableNoMercyMission ? 'Mission!' : dailyChestReady ? 'Claim Gift' : 'Quests'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenWheel}
            className="min-h-[58px] p-1.5 rounded-2xl arcade-tile-crimson text-center cursor-pointer flex flex-col items-center justify-center touch-manipulation"
          >
            <Sparkles className="w-4 h-4 text-[#FEF08A] animate-wheel-spin-idle shrink-0" />
            <span className="mt-0.5 font-display text-[10px] sm:text-[11px] font-black text-white truncate w-full">
              Lucky Spin
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCups}
            className="min-h-[58px] p-1.5 rounded-2xl arcade-tile-cobalt text-center cursor-pointer flex flex-col items-center justify-center touch-manipulation"
          >
            <Trophy className="w-4 h-4 text-[#FEF08A] animate-badge-bob shrink-0" />
            <span className="mt-0.5 font-display text-[10px] sm:text-[11px] font-black text-white truncate w-full">
              Cups ({freeTournamentTickets})
            </span>
          </button>

          <button
            type="button"
            onClick={onClaimFreeCoinsAd}
            className="min-h-[58px] p-1.5 rounded-2xl arcade-tile-emerald text-center cursor-pointer flex flex-col items-center justify-center touch-manipulation"
          >
            <Coins className="w-4 h-4 text-[#FEF08A] shrink-0" />
            <span className="mt-0.5 font-display text-[10px] sm:text-[11px] font-black text-white truncate w-full">
              +250 Free
            </span>
          </button>
        </section>
      </div>
    );
  }

  /* =====================================================================
     CLASSIC LUDO V2 — VIBRANT ROYAL ARCADE LOBBY (MOBILE-FIRST FULL FIT!)
     ===================================================================== */
  return (
    <div className="space-y-2.5 sm:space-y-4">
      {/* 1. COMPACT HIGH-IMPACT HERO ARENA + PRIMARY CREATE ROOM / JOIN CODE */}
      <section className="rounded-3xl border-2 border-[#111827] bg-white shadow-[0_6px_0_#111827,0_16px_30px_rgba(12,74,110,0.22)] overflow-hidden">
        {/* Full-Bleed Illustrated Arena Banner — compact on mobile so tiles + rewards sit above the fold */}
        <div className="relative h-[116px] sm:h-[172px] bg-gradient-to-br from-[#0284C7] via-[#38BDF8] to-[#FACC15] overflow-hidden">
          <img
            src={HERO_STUDIO_BOARD_IMAGE}
            alt="Ludo Crown Royal Tabletop Arena"
            draggable={false}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center select-none animate-art-breathe"
          />

          {/* Subtle Sunlit Radial Shimmer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[45%] opacity-30 mix-blend-soft-light animate-sun-spin"
            style={{
              background:
                'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.9) 0deg 14deg, transparent 14deg 28deg)',
            }}
          />

          {/* Diagonal Gloss Sweep */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/50 to-transparent animate-shine-sweep"
          />

          {/* Bottom Scrim for crisp white headline contrast */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/35 to-transparent"
          />

          {/* Top Bar Inside Banner: Instant Play Live (Left) + Match Rules (Right) */}
          <div className="absolute top-2.5 inset-x-2.5 z-10 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => onQuickOnlineMode(playerCount, 'hero_online')}
              className="min-h-[34px] sm:min-h-[38px] inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-gradient-to-b from-[#FFF066] to-[#FACC15] hover:brightness-105 active:translate-y-0.5 border-2 border-[#111827] shadow-[0_3px_0_#111827] cursor-pointer transition-all disabled:opacity-60 whitespace-nowrap touch-manipulation"
              title={`Jump into a live ${playerCount}P Classic Online match`}
            >
              <Crown className="w-3.5 h-3.5 text-[#E11D48] fill-[#E11D48] animate-badge-bob shrink-0" />
              <span className="font-display text-[11px] sm:text-xs font-black tracking-tight text-[#111827]">
                {busyAction === 'hero_online' ? 'MATCHING...' : 'LUDO CROWN'}
              </span>
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#1D4ED8] text-white text-[9px] font-display font-extrabold leading-none whitespace-nowrap">
                <Play className="w-2.5 h-2.5 fill-current" />
                LIVE
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenOptionsModal}
              className="min-h-[34px] sm:min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 hover:bg-[#FEF08A] border-2 border-[#111827] shadow-[0_3px_0_#111827] text-[10px] sm:text-[11px] font-display font-extrabold text-[#111827] cursor-pointer transition-colors whitespace-nowrap touch-manipulation"
              title="Change Rules, Players & Stake"
            >
              <SlidersHorizontal className="w-3 h-3 text-[#2563EB] shrink-0" />
              <span>
                {playerCount}P · {mode === 'quick' ? 'Quick' : 'Classic'}
              </span>
            </button>
          </div>

          {/* Bottom Inside Banner: Punchy Headline + Bouncing 3D Corner Die */}
          <div className="absolute bottom-2 inset-x-3 z-10 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-2xl font-black text-white tracking-tight leading-none drop-shadow-[0_2px_2px_rgba(15,23,42,0.8)]">
                Play with Friends
              </h1>
              <p className="hidden sm:block text-xs font-semibold text-white/90 mt-1 drop-shadow">
                Create a private table or jump in with a 6-digit room code
              </p>
            </div>

            <div
              aria-hidden="true"
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-white via-[#FFFDF5] to-[#E0F2FE] border-2 border-[#111827] shadow-[0_3px_0_#111827] grid grid-cols-3 grid-rows-3 p-1 sm:p-1.5 gap-0.5 animate-die-hop shrink-0"
            >
              <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#2563EB] self-center justify-self-center" />
              <span />
              <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#10B981] self-center justify-self-center" />
              <span />
              <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#FF2E54] self-center justify-self-center shadow-xs" />
              <span />
              <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#F59E0B] self-center justify-self-center" />
              <span />
              <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#2563EB] self-center justify-self-center" />
            </div>
          </div>
        </div>

        {/* Primary Dual Buttons: Create Room & Join Code — Hero Priority! */}
        <div className="p-2.5 sm:p-4 bg-gradient-to-b from-white to-[#F0F9FF] space-y-2 border-t-2 border-[#111827]">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={onCreatePrivate}
              className="min-h-[48px] sm:min-h-[54px] py-2.5 px-3 rounded-2xl game-btn-blue btn-gloss-sheen font-display font-black text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap touch-manipulation"
            >
              <PlusSquare className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>{busyAction === 'private' ? 'Creating...' : 'Create Room'}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={onOpenJoinModal}
              className="min-h-[48px] sm:min-h-[54px] py-2.5 px-3 rounded-2xl game-btn-gold btn-gloss-sheen font-display font-black text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap touch-manipulation"
            >
              <KeyRound className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>Join Code</span>
            </button>
          </div>

          {/* Mobile-Visible Live Social + Equipped Board Shortcut Bar */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={onOpenSocialTablesModal}
              className="min-h-[34px] flex-1 px-2.5 py-1 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#93C5FD] text-[11px] font-display font-extrabold text-[#1E3A8A] inline-flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer transition-colors truncate touch-manipulation"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  openRoomsCount > 0 || onlineFriendsCount > 0
                    ? 'bg-[#10B981] animate-pulse'
                    : 'bg-[#3B82F6]'
                }`}
              />
              <Users className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
              <span className="truncate">{socialSummary}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAtelier}
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#F59E0B] text-[11px] font-display font-extrabold text-[#78350F] inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 touch-manipulation"
              title="Customize your Board, Dice & Hero Pins"
            >
              <span
                className="w-3 h-3 rounded-full border border-[#111827] shrink-0"
                style={{ backgroundColor: boardMeta.frameBg }}
              />
              <Palette className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
              <span>Skins</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. VIBRANT FULL-COLOR 3D ARCADE MODE TILES (NO TRUNCATION, 100% ABOVE THE FOLD) */}
      <section className="space-y-1.5 sm:space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-display text-sm sm:text-base font-black text-white tracking-tight drop-shadow-[0_1.5px_1px_rgba(15,23,42,0.55)]">
            Game Modes
          </h2>
          <span className="text-[11px] font-mono font-extrabold text-white/90 drop-shadow-[0_1px_1px_rgba(15,23,42,0.45)]">
            Stake {stake} Coins
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {/* Online Match — Rich Emerald Cartridge Tile */}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={onOpenRandomMatchModal}
            className="group relative overflow-hidden rounded-2xl sm:rounded-3xl p-2 sm:p-3 text-center arcade-tile-emerald cursor-pointer disabled:opacity-60 flex flex-col items-center justify-between min-h-[104px] sm:min-h-[126px] touch-manipulation"
          >
            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-[#FACC15] border border-[#111827] text-[8px] sm:text-[9px] font-display font-black text-[#111827] leading-none shadow-xs">
              WIN 2X
            </span>
            <div className="relative mt-1 w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 border-white shadow-[0_3px_0_rgba(17,24,39,0.55)] overflow-hidden bg-[#065F46] animate-badge-bob">
              <img
                src={MODE_DUEL1V1_IMAGE}
                alt="Online Match"
                draggable={false}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-[1.15] group-hover:scale-[1.24] transition-transform duration-200"
              />
            </div>
            <div className="mt-1.5 w-full">
              <div className="font-display text-xs sm:text-sm font-black text-white leading-tight drop-shadow-[0_1px_0_rgba(6,78,59,0.75)] truncate">
                {busyAction === 'random_online' ? 'Matching...' : 'Online'}
              </div>
              <div className="text-[10px] sm:text-[11px] font-extrabold text-[#ECFDF5] leading-tight mt-0.5 truncate">
                2P · 3P · 4P
              </div>
            </div>
          </button>

          {/* Pass & Play — Rich Sunburst Gold Cartridge Tile */}
          <button
            type="button"
            onClick={onOpenPassPlay}
            className="group relative overflow-hidden rounded-2xl sm:rounded-3xl p-2 sm:p-3 text-center arcade-tile-gold cursor-pointer flex flex-col items-center justify-between min-h-[104px] sm:min-h-[126px] touch-manipulation"
          >
            <div
              className="relative mt-1 w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 border-[#111827] shadow-[0_3px_0_rgba(17,24,39,0.45)] overflow-hidden bg-[#B45309] animate-badge-bob"
              style={{ animationDelay: '0.45s' }}
            >
              <img
                src={MODE_PASSPLAY_IMAGE}
                alt="Pass and Play"
                draggable={false}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-[1.16] group-hover:scale-[1.24] transition-transform duration-200"
              />
            </div>
            <div className="mt-1.5 w-full">
              <div className="font-display text-xs sm:text-sm font-black text-[#111827] leading-tight truncate">
                Pass &amp; Play
              </div>
              <div className="text-[10px] sm:text-[11px] font-extrabold text-[#78350F] leading-tight mt-0.5 truncate">
                Same Phone
              </div>
            </div>
          </button>

          {/* VS Bots — Rich Royal Cobalt Cartridge Tile */}
          <button
            type="button"
            onClick={() => onLaunchOfflineBots(false)}
            className="group relative overflow-hidden rounded-2xl sm:rounded-3xl p-2 sm:p-3 text-center arcade-tile-cobalt cursor-pointer flex flex-col items-center justify-between min-h-[104px] sm:min-h-[126px] touch-manipulation"
          >
            <div
              className="relative mt-1 w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 border-white shadow-[0_3px_0_rgba(17,24,39,0.55)] overflow-hidden bg-[#1E3A8A] animate-badge-bob"
              style={{ animationDelay: '0.9s' }}
            >
              <img
                src={MODE_VSBOT_IMAGE}
                alt="VS Bots"
                draggable={false}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-[1.16] group-hover:scale-[1.24] transition-transform duration-200"
              />
            </div>
            <div className="mt-1.5 w-full">
              <div className="font-display text-xs sm:text-sm font-black text-white leading-tight drop-shadow-[0_1px_0_rgba(30,58,138,0.75)] truncate">
                VS Bots
              </div>
              <div className="text-[10px] sm:text-[11px] font-extrabold text-[#DBEAFE] leading-tight mt-0.5 truncate">
                Offline Play
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* 3. JEWEL-TONED REWARD & ACTION DOCK (VISIBLE ON MOBILE SCREEN 1!) */}
      <section className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
        <button
          type="button"
          onClick={onClaimOrOpenRewards}
          className={`relative min-h-[60px] sm:min-h-[70px] p-1.5 sm:p-2 rounded-2xl arcade-tile-gold text-center cursor-pointer flex flex-col items-center justify-center touch-manipulation ${
            dailyChestReady ? 'animate-chest-wiggle' : ''
          }`}
        >
          {dailyChestReady && (
            <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#E11D48] border-2 border-white animate-pulse" />
          )}
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-white/85 border-[1.5px] border-[#111827] flex items-center justify-center text-[#B45309] shadow-xs">
            <Gift className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <span className="mt-1 font-display text-[10px] sm:text-[11px] font-black text-[#111827] leading-none truncate w-full">
            {dailyChestReady ? 'Claim Gift' : 'Daily Gift'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenWheel}
          className="min-h-[60px] sm:min-h-[70px] p-1.5 sm:p-2 rounded-2xl arcade-tile-crimson text-center cursor-pointer flex flex-col items-center justify-center touch-manipulation"
        >
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-white/20 border-[1.5px] border-white/40 flex items-center justify-center text-[#FEF08A] shadow-xs">
            <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-wheel-spin-idle" />
          </div>
          <span className="mt-1 font-display text-[10px] sm:text-[11px] font-black text-white leading-none truncate w-full">
            Lucky Spin
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenCups}
          className="min-h-[60px] sm:min-h-[70px] p-1.5 sm:p-2 rounded-2xl arcade-tile-cobalt text-center cursor-pointer flex flex-col items-center justify-center touch-manipulation"
        >
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-white/20 border-[1.5px] border-white/40 flex items-center justify-center text-[#FEF08A] shadow-xs">
            <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-badge-bob" />
          </div>
          <span className="mt-1 font-display text-[10px] sm:text-[11px] font-black text-white leading-none truncate w-full">
            Cups ({freeTournamentTickets})
          </span>
        </button>

        <button
          type="button"
          onClick={onClaimFreeCoinsAd}
          className="min-h-[60px] sm:min-h-[70px] p-1.5 sm:p-2 rounded-2xl arcade-tile-emerald text-center cursor-pointer flex flex-col items-center justify-center touch-manipulation"
        >
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-white/20 border-[1.5px] border-white/40 flex items-center justify-center text-[#FEF08A] shadow-xs">
            <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <span className="mt-1 font-display text-[10px] sm:text-[11px] font-black text-white leading-none truncate w-full">
            +250 Free
          </span>
        </button>
      </section>
    </div>
  );
}
