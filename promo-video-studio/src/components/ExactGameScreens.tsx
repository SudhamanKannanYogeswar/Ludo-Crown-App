import React from 'react';
import {
  Check,
  Coins,
  Crown,
  Flame,
  Gem,
  LogOut,
  Play,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Users,
  Volume2,
  Zap,
} from 'lucide-react';
import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { LUDO_CROWN_POWERS, PowerSuit, SUIT_THEME } from '../data/powers';
import { RealModeArtIcon, RealPowerLucideIcon } from './RealGameAssets';
import { FONT_BODY, FONT_DISPLAY } from './StudioTheme';

export type LobbyVariantKey = 'classic_chaos' | 'custom_draft' | 'battle_royale' | 'chase_leader';

/**
 * Exact recreation of Ludo Crown's Mobile Home Lobby + Active Match Rejoin Notification Modal.
 * Matches src/components/LobbyView.tsx & src/App.tsx visual hierarchy, colors, borders & shadows.
 */
export const ExactLobbyScreen: React.FC<{
  arenaTab?: 'classic' | 'no_mercy';
  selectedVariant?: LobbyVariantKey;
  showRejoinModal?: boolean;
  rejoinPressedBtn?: 'rejoin' | 'stay' | 'exit' | null;
  ctaPressed?: boolean;
  playerName?: string;
  coins?: number;
  gems?: number;
}> = ({
  arenaTab = 'no_mercy',
  selectedVariant = 'classic_chaos',
  showRejoinModal = false,
  rejoinPressedBtn = null,
  ctaPressed = false,
  playerName = 'SUDHAMAN',
  coins = 14850,
  gems = 240,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const modalPop = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 220 },
  });

  const variants: Array<{
    id: LobbyVariantKey;
    art: 'classic' | 'draft' | 'royale' | 'chase';
    title: string;
    badge: string;
    desc: string;
    selBg: string;
    idleBg: string;
    border: string;
  }> = [
    {
      id: 'classic_chaos',
      art: 'classic',
      title: 'Classic No Mercy',
      badge: 'ALL 17 POWERS',
      desc: 'Hit glowing [?] Mystery Crates to loot powers!',
      selBg: 'linear-gradient(180deg, #FEF08A 0%, #FDE047 100%)',
      idleBg: '#FFFDF0',
      border: '#FDE047',
    },
    {
      id: 'custom_draft',
      art: 'draft',
      title: 'Custom Powers',
      badge: 'POWER VAULT',
      desc: 'Build your deck of Attack, Defense & Control.',
      selBg: 'linear-gradient(180deg, #DBEAFE 0%, #93C5FD 100%)',
      idleBg: '#F0F9FF',
      border: '#93C5FD',
    },
    {
      id: 'battle_royale',
      art: 'royale',
      title: 'Battle Royale',
      badge: '4 LIVES',
      desc: 'Last standing wins! Lose all 4 hearts & you are out.',
      selBg: 'linear-gradient(180deg, #FFE4E6 0%, #FDA4AF 100%)',
      idleBg: '#FFF1F2',
      border: '#FDA4AF',
    },
    {
      id: 'chase_leader',
      art: 'chase',
      title: 'Chase the Leader',
      badge: '4m SPRINT',
      desc: 'Score fast then hunt #1 for the Golden Crown!',
      selBg: 'linear-gradient(180deg, #DCFCE7 0%, #86EFAC 100%)',
      idleBg: '#F0FDF4',
      border: '#86EFAC',
    },
  ];

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: 'linear-gradient(180deg, #D9F0FF 0%, #E6F4FF 45%, #FEF9C3 100%)',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        fontFamily: FONT_BODY,
        color: '#111827',
        overflow: 'hidden',
      }}
    >
      {/* Top App Header Bar (Avatar + Name + Coins + Gems + Sound) */}
      <div
        style={{
          padding: '54px 20px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          background: 'rgba(255,255,255,0.92)',
          borderBottom: '3px solid #111827',
          boxShadow: '0 4px 0 rgba(17,24,39,0.12)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 16,
              overflow: 'hidden',
              border: '3px solid #111827',
              boxShadow: '0 3px 0 #111827',
            }}
          >
            <Img
              src={staticFile('brand/avatar-red.jpg')}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>
          <div>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 20, lineHeight: 1.05 }}>
              {playerName}
            </div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 13,
                fontWeight: 800,
                color: '#1D4ED8',
              }}
            >
              <Crown size={14} color="#F59E0B" fill="#FACC15" />
              <span>Gold League · 1,420 ELO</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 12px',
              borderRadius: 14,
              background: '#FEF9C3',
              border: '2.5px solid #111827',
              boxShadow: '0 3px 0 #111827',
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 16,
            }}
          >
            <Coins size={18} color="#D97706" />
            <span>{coins.toLocaleString()}</span>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              padding: '7px 11px',
              borderRadius: 14,
              background: '#EFF6FF',
              border: '2.5px solid #111827',
              boxShadow: '0 3px 0 #111827',
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 16,
              color: '#1D4ED8',
            }}
          >
            <Gem size={17} color="#2563EB" />
            <span>{gems}</span>
          </div>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: '#FFFFFF',
              border: '2.5px solid #111827',
              boxShadow: '0 3px 0 #111827',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Volume2 size={20} color="#111827" />
          </div>
        </div>
      </div>

      {/* Main Lobby Content */}
      <div style={{ flex: 1, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Arena Mode Switcher: Classic Ludo vs No Mercy */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            padding: 6,
            borderRadius: 22,
            background: '#FFFFFF',
            border: '3px solid #111827',
            boxShadow: '0 5px 0 #111827',
          }}
        >
          <div
            style={{
              padding: '12px 10px',
              borderRadius: 16,
              textAlign: 'center',
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 19,
              background:
                arenaTab === 'classic'
                  ? 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)'
                  : 'transparent',
              color: arenaTab === 'classic' ? '#FFFFFF' : '#475569',
              border: arenaTab === 'classic' ? '2px solid #111827' : '2px solid transparent',
            }}
          >
            🎲 Classic Ludo
          </div>
          <div
            style={{
              padding: '12px 10px',
              borderRadius: 16,
              textAlign: 'center',
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 19,
              background:
                arenaTab === 'no_mercy'
                  ? 'linear-gradient(180deg, #FF4D6D 0%, #E11D48 55%, #9F1239 100%)'
                  : 'transparent',
              color: arenaTab === 'no_mercy' ? '#FFFFFF' : '#475569',
              border: arenaTab === 'no_mercy' ? '2px solid #111827' : '2px solid transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Flame size={19} fill="#FEF08A" color="#FEF08A" />
            <span>No Mercy</span>
          </div>
        </div>

        {/* Hero Banner Strip (Real Ludo Crown Banner) */}
        <div
          style={{
            borderRadius: 24,
            overflow: 'hidden',
            border: '3px solid #111827',
            boxShadow: '0 6px 0 #111827',
            height: 158,
            position: 'relative',
          }}
        >
          <Img
            src={staticFile('brand/hero-banner.jpg')}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(90deg, rgba(15,23,42,0.86) 0%, rgba(15,23,42,0.28) 65%, transparent 100%)',
              padding: '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignSelf: 'flex-start',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 999,
                background: '#FACC15',
                border: '2px solid #111827',
                fontFamily: FONT_DISPLAY,
                fontWeight: 900,
                fontSize: 13,
                color: '#111827',
              }}
            >
              <Zap size={13} fill="#111827" />
              <span>17 ARENA POWERS LIVE</span>
            </div>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 30, color: '#FFFFFF', lineHeight: 1.05 }}>
              NO MERCY ARENA
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#E2E8F0' }}>
              Loot [?] Mystery Crates · Strike · Shield · Warp
            </div>
          </div>
        </div>

        {/* 2x2 Mode Ruleset Grid (Exact LobbyView Cards) */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 11 }}>
          {variants.map((v) => {
            const active = selectedVariant === v.id;
            return (
              <div
                key={v.id}
                style={{
                  borderRadius: 20,
                  padding: '12px 12px',
                  background: active ? v.selBg : v.idleBg,
                  border: active ? '3px solid #111827' : `2.5px solid ${v.border}`,
                  boxShadow: active ? '0 5px 0 #111827' : '0 3px 0 rgba(15,23,42,0.12)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 7,
                  transform: active ? 'scale(1.02)' : 'scale(1)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <RealModeArtIcon mode={v.art} size={46} />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        display: 'inline-block',
                        padding: '2px 7px',
                        borderRadius: 7,
                        background: '#111827',
                        color: '#FEF08A',
                        fontFamily: FONT_DISPLAY,
                        fontWeight: 900,
                        fontSize: 10,
                      }}
                    >
                      {v.badge}
                    </div>
                    <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 17, lineHeight: 1.1, marginTop: 2 }}>
                      {v.title}
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#334155', lineHeight: 1.25 }}>
                  {v.desc}
                </div>
              </div>
            );
          })}
        </div>

        {/* Matchmaking Action Row (Play Online + Private Room + Power Vault) */}
        <div
          style={{
            borderRadius: 24,
            background: '#FFFFFF',
            border: '3px solid #111827',
            boxShadow: '0 6px 0 #111827',
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 16 }}>
              Match Format · 4P / 2v2
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {['2P', '4P', '2v2'].map((fmt) => {
                const isOn = fmt === '4P';
                return (
                  <span
                    key={fmt}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 10,
                      background: isOn ? '#1D4ED8' : '#F1F5F9',
                      color: isOn ? '#FFFFFF' : '#475569',
                      border: '2px solid #111827',
                      fontFamily: FONT_DISPLAY,
                      fontWeight: 900,
                      fontSize: 13,
                    }}
                  >
                    {fmt}
                  </span>
                );
              })}
            </div>
          </div>

          <div
            style={{
              padding: '15px 18px',
              borderRadius: 18,
              background: 'linear-gradient(180deg, #FF4D6D 0%, #E11D48 52%, #9F1239 100%)',
              border: '3px solid #111827',
              borderBottomWidth: ctaPressed ? 3 : 6,
              transform: ctaPressed ? 'translateY(3px) scale(0.98)' : 'none',
              color: '#FFFFFF',
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 22,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
            }}
          >
            <Swords size={22} />
            <span>PLAY ONLINE · 100 COINS</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div
              style={{
                padding: '11px 12px',
                borderRadius: 16,
                background: 'linear-gradient(180deg, #FFF066 0%, #F59E0B 100%)',
                border: '2.5px solid #111827',
                borderBottomWidth: 5,
                fontFamily: FONT_DISPLAY,
                fontWeight: 900,
                fontSize: 15,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <Users size={17} />
              <span>Play With Friends</span>
            </div>
            <div
              style={{
                padding: '11px 12px',
                borderRadius: 16,
                background: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
                border: '2.5px solid #111827',
                borderBottomWidth: 5,
                color: '#FFFFFF',
                fontFamily: FONT_DISPLAY,
                fontWeight: 900,
                fontSize: 15,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <Sparkles size={17} />
              <span>Power Vault (17)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Tab Bar (Home · Friends · Ranks · Crown Pass · Rewards) */}
      <div
        style={{
          padding: '10px 14px 20px',
          background: '#FFFFFF',
          borderTop: '3px solid #111827',
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          gap: 4,
          textAlign: 'center',
        }}
      >
        {[
          { label: 'Home', active: true },
          { label: 'Friends', active: false },
          { label: 'Ranks', active: false },
          { label: 'Pass', active: false },
          { label: 'Rewards', active: false },
        ].map((t) => (
          <div
            key={t.label}
            style={{
              padding: '7px 4px',
              borderRadius: 12,
              background: t.active ? '#EFF6FF' : 'transparent',
              border: t.active ? '2px solid #1D4ED8' : '2px solid transparent',
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 13,
              color: t.active ? '#1D4ED8' : '#64748B',
            }}
          >
            {t.label}
          </div>
        ))}
      </div>

      {/* EXACT ACTIVE-MATCH REJOIN NOTIFICATION MODAL (from src/App.tsx) */}
      {showRejoinModal && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.62)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 40,
          }}
        >
          <div
            style={{
              width: '100%',
              borderRadius: 28,
              background: '#FFFFFF',
              border: '3.5px solid #111827',
              boxShadow: '0 8px 0 #111827, 0 24px 50px rgba(2,6,23,0.45)',
              padding: 22,
              transform: `scale(${interpolate(modalPop, [0, 1], [0.88, 1])})`,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 16,
                  background: '#FEF9C3',
                  border: '2.5px solid #111827',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Flame size={26} color="#E11D48" />
              </div>
              <div>
                <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 21 }}>
                  Active Match in Progress!
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#475569' }}>
                  Room #NM84K2 · Classic No Mercy (4P)
                </div>
              </div>
            </div>

            <div
              style={{
                padding: '14px 16px',
                borderRadius: 18,
                background: 'linear-gradient(180deg, #1EA84C 0%, #15803D 54%, #166534 100%)',
                border: '3px solid #111827',
                borderBottomWidth: rejoinPressedBtn === 'rejoin' ? 3 : 6,
                transform: rejoinPressedBtn === 'rejoin' ? 'translateY(3px)' : 'none',
                color: '#FFFFFF',
                fontFamily: FONT_DISPLAY,
                fontWeight: 900,
                fontSize: 20,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <Play size={20} fill="#FFFFFF" />
              <span>Rejoin Active Match</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div
                style={{
                  padding: '12px 10px',
                  borderRadius: 16,
                  background: rejoinPressedBtn === 'stay' ? '#E0F2FE' : '#FFFFFF',
                  border: '2.5px solid #111827',
                  borderBottomWidth: rejoinPressedBtn === 'stay' ? 2.5 : 5,
                  transform: rejoinPressedBtn === 'stay' ? 'translateY(2.5px)' : 'none',
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 900,
                  fontSize: 15,
                  textAlign: 'center',
                }}
              >
                Stay on Home
              </div>
              <div
                style={{
                  padding: '12px 10px',
                  borderRadius: 16,
                  background: '#FEE2E2',
                  border: '2.5px solid #111827',
                  borderBottomWidth: rejoinPressedBtn === 'exit' ? 2.5 : 5,
                  transform: rejoinPressedBtn === 'exit' ? 'translateY(2.5px)' : 'none',
                  color: '#B91C1C',
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 900,
                  fontSize: 15,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <LogOut size={16} />
                <span>Exit Match</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Exact recreation of Ludo Crown's No Mercy Waiting Room / Match Setup Screen
 * (from src/components/NoMercyWaitingRoom.tsx)
 */
export const ExactWaitingRoomScreen: React.FC<{
  modeTitle?: string;
  modeSubtitle?: string;
  roomCode?: string;
  filledCount?: number;
  teamMode?: boolean;
  startPressed?: boolean;
  statusText?: string;
}> = ({
  modeTitle = 'Classic No Mercy',
  modeSubtitle = 'All 17 powers · Mystery crates',
  roomCode = 'NM84K2',
  filledCount = 4,
  teamMode = false,
  startPressed = false,
  statusText = 'All 4 players ready · Launching...',
}) => {
  const slots = [
    {
      color: 'red',
      name: 'YOU (Host)',
      avatar: 'brand/avatar-red.jpg',
      cardBg: 'linear-gradient(135deg, #FFF5F7 0%, #FFE4E6 100%)',
      border: '#FDA4AF',
      badge: '#E11D48',
      team: 'TEAM GOLD',
    },
    {
      color: 'green',
      name: 'Elena',
      avatar: 'brand/avatar-green.jpg',
      cardBg: 'linear-gradient(135deg, #F0FDF4 0%, #DCFCE7 100%)',
      border: '#86EFAC',
      badge: '#15803D',
      team: 'TEAM BLUE',
    },
    {
      color: 'yellow',
      name: teamMode ? 'Aarav (Ally)' : 'Aarav',
      avatar: 'brand/avatar-yellow.jpg',
      cardBg: 'linear-gradient(135deg, #FFFDF0 0%, #FEF08A 100%)',
      border: '#FCD34D',
      badge: '#F59E0B',
      team: 'TEAM GOLD',
    },
    {
      color: 'blue',
      name: 'Vikram',
      avatar: 'brand/avatar-blue.jpg',
      cardBg: 'linear-gradient(135deg, #F0F9FF 0%, #DBEAFE 100%)',
      border: '#93C5FD',
      badge: '#1D4ED8',
      team: 'TEAM BLUE',
    },
  ];

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: 'linear-gradient(180deg, #D9F0FF 0%, #E6F4FF 55%, #FEF9C3 100%)',
        padding: '58px 20px 26px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        fontFamily: FONT_BODY,
        color: '#111827',
      }}
    >
      {/* Room Header Card */}
      <div
        style={{
          borderRadius: 26,
          background: 'linear-gradient(90deg, #FFFBEB 0%, #FEF9C3 55%, #E0F2FE 100%)',
          border: '3px solid #111827',
          boxShadow: '0 6px 0 #111827',
          padding: '18px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 26, lineHeight: 1.05 }}>
            {modeTitle}
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#475569', marginTop: 3 }}>
            {modeSubtitle}
          </div>
        </div>
        <div
          style={{
            padding: '8px 14px',
            borderRadius: 14,
            background: '#111827',
            color: '#FACC15',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 18,
            letterSpacing: 1.4,
          }}
        >
          #{roomCode}
        </div>
      </div>

      {/* 4 Colored Player Slots Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        {slots.map((s, idx) => {
          const filled = idx < filledCount;
          return (
            <div
              key={s.color}
              style={{
                borderRadius: 22,
                padding: '16px 14px',
                background: filled ? s.cardBg : 'rgba(255,255,255,0.72)',
                border: filled ? '3px solid #111827' : `3px dashed ${s.border}`,
                boxShadow: filled ? '0 5px 0 #111827' : 'none',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
                textAlign: 'center',
              }}
            >
              {teamMode && (
                <span
                  style={{
                    padding: '3px 9px',
                    borderRadius: 999,
                    background: s.team === 'TEAM GOLD' ? '#FACC15' : '#2563EB',
                    color: s.team === 'TEAM GOLD' ? '#111827' : '#FFFFFF',
                    border: '2px solid #111827',
                    fontFamily: FONT_DISPLAY,
                    fontWeight: 900,
                    fontSize: 11,
                  }}
                >
                  {s.team}
                </span>
              )}
              <div
                style={{
                  width: 78,
                  height: 78,
                  borderRadius: 22,
                  overflow: 'hidden',
                  border: `3.5px solid ${filled ? '#111827' : '#CBD5E1'}`,
                  background: '#F8FAFC',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {filled ? (
                  <Img src={staticFile(s.avatar)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 28, color: '#94A3B8' }}>?</span>
                )}
              </div>
              <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 19 }}>
                {filled ? s.name : 'Matching...'}
              </div>
              <span
                style={{
                  padding: '4px 12px',
                  borderRadius: 999,
                  background: filled ? s.badge : '#E2E8F0',
                  color: filled && s.color !== 'yellow' ? '#FFFFFF' : '#111827',
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 900,
                  fontSize: 12,
                }}
              >
                {filled ? 'READY ✓' : 'SEARCHING'}
              </span>
            </div>
          );
        })}
      </div>

      {/* Match Settings + Launch CTA */}
      <div
        style={{
          borderRadius: 26,
          background: '#FFFFFF',
          border: '3px solid #111827',
          boxShadow: '0 6px 0 #111827',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 800, color: '#334155' }}>
          <span>🏆 Prize Pool: 400 Coins</span>
          <span>⚡ Crates: Every Turn</span>
        </div>
        <div
          style={{
            textAlign: 'center',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 15,
            color: '#1D4ED8',
          }}
        >
          {statusText}
        </div>
        <div
          style={{
            padding: '16px 20px',
            borderRadius: 18,
            background: 'linear-gradient(180deg, #FF4D6D 0%, #E11D48 52%, #9F1239 100%)',
            border: '3px solid #111827',
            borderBottomWidth: startPressed ? 3 : 6,
            transform: startPressed ? 'translateY(3px) scale(0.98)' : 'none',
            color: '#FFFFFF',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 22,
            textAlign: 'center',
          }}
        >
          ▶ START MATCH NOW
        </div>
      </div>
    </div>
  );
};

/**
 * Exact recreation of Ludo Crown's Power Vault / Custom Draft Selection Screen
 * Categories: Attack, Defense, Control, Special (matching NO_MERCY_CATEGORY_META)
 */
export const ExactPowerVaultScreen: React.FC<{
  activeCategory: PowerSuit;
  selectedPowerIds: string[];
  highlightedPowerId?: string;
  confirmPressed?: boolean;
}> = ({
  activeCategory,
  selectedPowerIds,
  highlightedPowerId,
  confirmPressed = false,
}) => {
  const categories: Array<{ id: PowerSuit; label: string; bg: string; color: string }> = [
    { id: 'attack', label: 'Attack', bg: '#E11D48', color: '#FFFFFF' },
    { id: 'defense', label: 'Defense', bg: '#2563EB', color: '#FFFFFF' },
    { id: 'control', label: 'Control', bg: '#4F46E5', color: '#FFFFFF' },
    { id: 'utility', label: 'Special', bg: '#F59E0B', color: '#111827' },
  ];

  const cards = LUDO_CROWN_POWERS.filter((p) => p.suit === activeCategory);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: 'linear-gradient(180deg, #E6F4FF 0%, #F8FAFC 100%)',
        padding: '56px 18px 22px',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        fontFamily: FONT_BODY,
        color: '#111827',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 27, lineHeight: 1.05 }}>
            Power Vault
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#475569' }}>
            Pick powers for your No Mercy deck
          </div>
        </div>
        <div
          style={{
            padding: '7px 14px',
            borderRadius: 14,
            background: '#FEF9C3',
            border: '2.5px solid #111827',
            boxShadow: '0 3px 0 #111827',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 16,
          }}
        >
          {selectedPowerIds.length} / 17 Selected
        </div>
      </div>

      {/* Category Tabs: Attack · Defense · Control · Special */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 7,
          padding: 5,
          borderRadius: 18,
          background: '#FFFFFF',
          border: '2.5px solid #111827',
          boxShadow: '0 4px 0 #111827',
        }}
      >
        {categories.map((cat) => {
          const isActive = cat.id === activeCategory;
          return (
            <div
              key={cat.id}
              style={{
                padding: '9px 4px',
                borderRadius: 12,
                textAlign: 'center',
                background: isActive ? cat.bg : '#F1F5F9',
                color: isActive ? cat.color : '#475569',
                border: isActive ? '2px solid #111827' : '2px solid transparent',
                fontFamily: FONT_DISPLAY,
                fontWeight: 900,
                fontSize: 15,
              }}
            >
              {cat.label}
            </div>
          );
        })}
      </div>

      {/* Power-Up Cards List */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 11, overflow: 'hidden' }}>
        {cards.map((p) => {
          const theme = SUIT_THEME[p.suit];
          const isSelected = selectedPowerIds.includes(p.id);
          const isHighlighted = highlightedPowerId === p.id;
          return (
            <div
              key={p.id}
              style={{
                borderRadius: 20,
                padding: '13px 14px',
                background: isSelected ? '#FFFDF5' : '#FFFFFF',
                border: isHighlighted
                  ? '3.5px solid #F59E0B'
                  : isSelected
                    ? '3px solid #111827'
                    : '2.5px solid #CBD5E1',
                boxShadow: isSelected ? '0 5px 0 #111827' : '0 3px 0 #CBD5E1',
                display: 'flex',
                alignItems: 'center',
                gap: 13,
                transform: isHighlighted ? 'scale(1.03)' : 'scale(1)',
              }}
            >
              <div
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: 16,
                  background: `linear-gradient(180deg, ${theme.top} 0%, ${theme.bottom} 100%)`,
                  border: '2.5px solid #111827',
                  boxShadow: '0 3px 0 #111827',
                  color: theme.textColor,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <RealPowerLucideIcon powerId={p.id} size={28} color={theme.textColor} />
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 18 }}>
                    {p.name}
                  </span>
                  <span
                    style={{
                      padding: '2px 7px',
                      borderRadius: 7,
                      background: theme.pillBg,
                      color: theme.textColor,
                      fontFamily: FONT_DISPLAY,
                      fontWeight: 900,
                      fontSize: 11,
                    }}
                  >
                    {p.badge}
                  </span>
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#475569', lineHeight: 1.25, marginTop: 3 }}>
                  {p.description}
                </div>
              </div>

              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 11,
                  background: isSelected ? '#16A34A' : '#F1F5F9',
                  border: '2.5px solid #111827',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {isSelected && <Check size={20} color="#FFFFFF" strokeWidth={3.5} />}
              </div>
            </div>
          );
        })}
      </div>

      {/* Confirm Deck Button */}
      <div
        style={{
          padding: '15px 20px',
          borderRadius: 18,
          background: 'linear-gradient(180deg, #3B82F6 0%, #2563EB 52%, #1D4ED8 100%)',
          border: '3px solid #111827',
          borderBottomWidth: confirmPressed ? 3 : 6,
          transform: confirmPressed ? 'translateY(3px) scale(0.98)' : 'none',
          color: '#FFFFFF',
          fontFamily: FONT_DISPLAY,
          fontWeight: 900,
          fontSize: 21,
          textAlign: 'center',
        }}
      >
        ✓ LOCK IN DECK &amp; START MATCH
      </div>
    </div>
  );
};
