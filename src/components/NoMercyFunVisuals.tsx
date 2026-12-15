import React from 'react';
import { NoMercyVariant } from '../types';

/**
 * Looping, bright cartoon-arcade mini-animation for the Ludo No Mercy hero banner.
 * Plays a cheerful 8-second continuous power showreel on a sunny Ludo track:
 *   1. Golden Mystery Box pops open with stars & confetti
 *   2. Crowned Red Pawn fires Turbo Nitro flames along the tiles
 *   3. Comic Lightning Zap bounces off a glossy Bubble Shield
 *   4. Playful Frost Snowflake freezes a rival Blue Pawn into a wobbling ice cube
 *
 * 100% vector + GPU transform/opacity keyframes (instant load, zero video bloat, offline-ready,
 * and respects prefers-reduced-motion).
 */
export const NoMercyHeroMiniAnimation = React.memo(function NoMercyHeroMiniAnimation() {
  return (
    <div
      className="relative w-full h-full overflow-hidden select-none bg-gradient-to-b from-[#38BDF8] via-[#7DD3FC] to-[#FEF08A]"
      aria-hidden="true"
    >
      {/* Gentle rotating sunlit radial rays */}
      <div
        className="pointer-events-none absolute -top-[85%] left-1/2 -translate-x-1/2 w-[210%] aspect-square opacity-35 animate-sun-spin"
        style={{
          background:
            'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.85) 0deg 10deg, transparent 10deg 22deg)',
        }}
      />

      {/* Full-stage animated cartoon SVG mini-movie */}
      <svg
        viewBox="0 0 480 156"
        preserveAspectRatio="xMidYMid slice"
        className="relative w-full h-full block"
      >
        <defs>
          <linearGradient id="nmSkyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0EA5E9" />
            <stop offset="56%" stopColor="#60A5FA" />
            <stop offset="100%" stopColor="#BAE6FD" />
          </linearGradient>

          <linearGradient id="nmTrackDeck" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E0F2FE" />
          </linearGradient>

          <linearGradient id="nmGoldCrate" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF066" />
            <stop offset="55%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>

          <linearGradient id="nmRedPawn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF6B8B" />
            <stop offset="55%" stopColor="#F43F5E" />
            <stop offset="100%" stopColor="#BE123C" />
          </linearGradient>

          <linearGradient id="nmBluePawn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>

          <linearGradient id="nmGreenPawn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6EE7B7" />
            <stop offset="55%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#047857" />
          </linearGradient>

          <radialGradient id="nmShieldBubble" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
            <stop offset="45%" stopColor="#38BDF8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#0284C7" stopOpacity="0.72" />
          </radialGradient>

          <linearGradient id="nmIceCube" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.9" />
            <stop offset="55%" stopColor="#7DD3FC" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.86" />
          </linearGradient>

          <linearGradient id="nmFlameGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="55%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#EF4444" />
          </linearGradient>
        </defs>

        {/* Cheerful sunlit sky backdrop */}
        <rect x="0" y="0" width="480" height="156" fill="url(#nmSkyGrad)" />

        {/* Soft puffy cartoon clouds drifting gently */}
        <g className="nm-stage-cloud-a" opacity="0.78">
          <path
            d="M46 42 C46 33 58 29 66 35 C72 25 90 26 95 36 C103 34 112 40 110 48 L48 48 C45 48 44 44 46 42 Z"
            fill="#FFFFFF"
          />
          <path
            d="M324 32 C324 25 334 22 340 27 C346 19 360 20 364 28 C371 27 377 32 375 38 L326 38 C323 38 323 34 324 32 Z"
            fill="#FFFFFF"
          />
        </g>

        {/* Distant rolling arcade hills for depth */}
        <path
          d="M0 110 Q95 78 195 102 T385 95 T480 106 L480 156 L0 156 Z"
          fill="#34D399"
          opacity="0.38"
        />
        <path
          d="M0 118 Q130 92 260 112 T480 108 L480 156 L0 156 Z"
          fill="#FDE047"
          opacity="0.3"
        />

        {/* Perspective Ludo Tabletop Track Strip */}
        <g>
          {/* Tabletop shadow & base rim */}
          <path
            d="M-12 104 L492 104 L512 162 L-32 162 Z"
            fill="#111827"
            opacity="0.22"
          />
          <path
            d="M-8 98 L488 98 L508 158 L-28 158 Z"
            fill="url(#nmTrackDeck)"
            stroke="#111827"
            strokeWidth="3"
          />

          {/* Colorful glossy Ludo path tiles */}
          <polygon points="10,104 66,104 56,144 -6,144" fill="#FF5E7E" stroke="#111827" strokeWidth="2.4" />
          <polygon points="72,104 128,104 122,144 62,144" fill="#FFFFFF" stroke="#111827" strokeWidth="2.4" />
          <polygon points="134,104 190,104 188,144 128,144" fill="#FEF08A" stroke="#111827" strokeWidth="2.4" />
          {/* Center Star Safe Tile */}
          <polygon points="196,104 284,104 288,144 192,144" fill="#FDE047" stroke="#111827" strokeWidth="2.6" />
          <path
            d="M240 112 L244 120 L253 121 L246 127 L248 136 L240 131 L232 136 L234 127 L227 121 L236 120 Z"
            fill="#FFFFFF"
            stroke="#B45309"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <polygon points="290,104 346,104 352,144 294,144" fill="#A7F3D0" stroke="#111827" strokeWidth="2.4" />
          <polygon points="352,104 408,104 418,144 358,144" fill="#BAE6FD" stroke="#111827" strokeWidth="2.4" />
          <polygon points="414,104 470,104 484,144 424,144" fill="#C4B5FD" stroke="#111827" strokeWidth="2.4" />
        </g>

        {/* Bouncing Lucky Golden Die in upper right sky */}
        <g className="nm-stage-die" style={{ transformOrigin: '426px 64px' }}>
          <rect
            x="408"
            y="46"
            width="36"
            height="36"
            rx="10"
            fill="#FFFFFF"
            stroke="#111827"
            strokeWidth="3"
          />
          <rect x="411" y="49" width="30" height="8" rx="4" fill="#FEF08A" opacity="0.65" />
          <circle cx="418" cy="56" r="3.2" fill="#111827" />
          <circle cx="434" cy="56" r="3.2" fill="#111827" />
          <circle cx="426" cy="64" r="3.5" fill="#E11D48" />
          <circle cx="418" cy="72" r="3.2" fill="#111827" />
          <circle cx="434" cy="72" r="3.2" fill="#111827" />
        </g>

        {/* ============================================================
            BEAT 1: POPPING MYSTERY BOX + STAR CONFETTI FOUNTAIN (center)
           ============================================================ */}
        <g className="nm-stage-box" style={{ transformOrigin: '240px 110px' }}>
          {/* Ground contact shadow */}
          <ellipse cx="240" cy="116" rx="22" ry="6" fill="#0F172A" opacity="0.22" />
          {/* Box body */}
          <rect
            x="220"
            y="78"
            width="40"
            height="36"
            rx="8"
            fill="url(#nmGoldCrate)"
            stroke="#111827"
            strokeWidth="3"
          />
          {/* Ribbon stripe */}
          <rect x="235" y="78" width="10" height="36" fill="#FF3D71" opacity="0.85" />
          <rect x="220" y="78" width="40" height="36" rx="8" fill="none" stroke="#111827" strokeWidth="3" />
          {/* Bold white Question Mark */}
          <text
            x="240"
            y="104"
            textAnchor="middle"
            fill="#FFFFFF"
            stroke="#111827"
            strokeWidth="3"
            paintOrder="stroke"
            fontSize="24"
            fontWeight="900"
            fontFamily="sans-serif"
          >
            ?
          </text>
          {/* Popping Lid */}
          <g className="nm-stage-box-lid" style={{ transformOrigin: '220px 78px' }}>
            <rect
              x="216"
              y="70"
              width="48"
              height="12"
              rx="5"
              fill="#FFF066"
              stroke="#111827"
              strokeWidth="3"
            />
            <rect x="235" y="70" width="10" height="12" fill="#FF3D71" />
            <rect x="216" y="70" width="48" height="12" rx="5" fill="none" stroke="#111827" strokeWidth="3" />
          </g>
        </g>

        {/* Confetti & Power Sparkle Burst from Mystery Box */}
        <g className="nm-stage-confetti" style={{ transformOrigin: '240px 72px' }}>
          <path d="M214 50 L217 57 L224 58 L218 62 L220 69 L214 65 L208 69 L210 62 L204 58 L211 57 Z" fill="#FACC15" stroke="#111827" strokeWidth="1.6" />
          <path d="M266 44 L269 51 L276 52 L270 56 L272 63 L266 59 L260 63 L262 56 L256 52 L263 51 Z" fill="#34F59F" stroke="#111827" strokeWidth="1.6" />
          <circle cx="240" cy="40" r="5" fill="#FF5E7E" stroke="#111827" strokeWidth="1.8" />
          <rect x="224" y="34" width="7" height="7" rx="2" transform="rotate(24 227 37)" fill="#38BDF8" stroke="#111827" strokeWidth="1.6" />
          <rect x="252" y="32" width="7" height="7" rx="2" transform="rotate(-18 255 35)" fill="#F97316" stroke="#111827" strokeWidth="1.6" />
        </g>

        {/* ============================================================
            BEAT 2 & 3: HERO RED PAWN — TURBO NITRO DASH + BUBBLE SHIELD
           ============================================================ */}
        <g className="nm-stage-hero-pawn">
          {/* Turbo Nitro Flame & Speed Streaks behind pawn during dash */}
          <g className="nm-stage-nitro-flame">
            <path
              d="M92 98 C72 90 54 96 42 104 C58 106 60 112 48 117 C68 119 84 114 96 108 Z"
              fill="url(#nmFlameGrad)"
              stroke="#111827"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M90 102 C78 98 69 101 62 106 C74 109 82 108 90 106 Z"
              fill="#FEF08A"
            />
            <line x1="32" y1="86" x2="64" y2="86" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
            <line x1="22" y1="96" x2="50" y2="96" stroke="#FEF08A" strokeWidth="2.5" strokeLinecap="round" />
          </g>

          {/* Ground shadow */}
          <ellipse cx="114" cy="118" rx="19" ry="5.5" fill="#0F172A" opacity="0.25" />

          {/* Red Hero Pawn Body */}
          <path
            d="M98 114 C100 88, 128 88, 130 114 Z"
            fill="url(#nmRedPawn)"
            stroke="#111827"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <ellipse cx="114" cy="115" rx="20" ry="6" fill="#BE123C" stroke="#111827" strokeWidth="3" />
          {/* Pawn Head */}
          <circle cx="114" cy="76" r="15" fill="url(#nmRedPawn)" stroke="#111827" strokeWidth="3" />
          {/* Specular gloss */}
          <ellipse cx="108" cy="70" rx="4.5" ry="2.8" transform="rotate(-25 108 70)" fill="#FFFFFF" opacity="0.65" />
          {/* Happy arcade eyes & smile */}
          <circle cx="110" cy="76" r="2.3" fill="#111827" />
          <circle cx="120" cy="76" r="2.3" fill="#111827" />
          <circle cx="110.8" cy="75.1" r="0.8" fill="#FFFFFF" />
          <circle cx="120.8" cy="75.1" r="0.8" fill="#FFFFFF" />
          <path d="M111 81 Q115 85 119 81" fill="none" stroke="#111827" strokeWidth="2" strokeLinecap="round" />
          {/* Tiny Golden Crown on Hero Pawn */}
          <path
            d="M104 63 L106 53 L111 58 L114 51 L117 58 L122 53 L124 63 Z"
            fill="#FACC15"
            stroke="#111827"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Glossy Bubble Shield popping during Beat 3 */}
          <g className="nm-stage-shield" style={{ transformOrigin: '114px 86px' }}>
            <circle
              cx="114"
              cy="86"
              r="34"
              fill="url(#nmShieldBubble)"
              stroke="#FFFFFF"
              strokeWidth="2.8"
            />
            <circle
              cx="114"
              cy="86"
              r="35.5"
              fill="none"
              stroke="#0284C7"
              strokeWidth="1.8"
              strokeDasharray="6 4"
            />
            <path
              d="M94 70 A24 24 0 0 1 114 58"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3.5"
              strokeLinecap="round"
              opacity="0.9"
            />
          </g>
        </g>

        {/* Comic Lightning Zap bouncing off the Bubble Shield (Beat 3) */}
        <g className="nm-stage-zap" style={{ transformOrigin: '166px 48px' }}>
          <path
            d="M180 18 L158 46 L172 48 L152 76 L186 44 L172 42 Z"
            fill="#FFF066"
            stroke="#111827"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <circle cx="148" cy="72" r="5" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="2" />
        </g>

        {/* ============================================================
            BEAT 4: EMERALD PAWN TOSSES FROST -> BLUE RIVAL IN ICE CUBE
           ============================================================ */}
        {/* Cheerful Emerald Pawn (Right Side) */}
        <g className="nm-stage-green-pawn" style={{ transformOrigin: '312px 110px' }}>
          <ellipse cx="312" cy="117" rx="16" ry="4.5" fill="#0F172A" opacity="0.22" />
          <path
            d="M299 113 C301 92, 323 92, 325 113 Z"
            fill="url(#nmGreenPawn)"
            stroke="#111827"
            strokeWidth="2.8"
          />
          <ellipse cx="312" cy="114" rx="16" ry="5" fill="#047857" stroke="#111827" strokeWidth="2.8" />
          <circle cx="312" cy="82" r="12.5" fill="url(#nmGreenPawn)" stroke="#111827" strokeWidth="2.8" />
          <circle cx="308" cy="82" r="2" fill="#111827" />
          <circle cx="316" cy="82" r="2" fill="#111827" />
          <path d="M309 86 Q312 89 315 86" fill="none" stroke="#111827" strokeWidth="1.8" strokeLinecap="round" />
        </g>

        {/* Flying Spinning Snowflake Projectile (Beat 4) */}
        <g className="nm-stage-snowflake" style={{ transformOrigin: '342px 76px' }}>
          <g stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round">
            <line x1="342" y1="64" x2="342" y2="88" />
            <line x1="330" y1="76" x2="354" y2="76" />
            <line x1="333.5" y1="67.5" x2="350.5" y2="84.5" />
            <line x1="350.5" y1="67.5" x2="333.5" y2="84.5" />
          </g>
          <circle cx="342" cy="76" r="4" fill="#38BDF8" stroke="#111827" strokeWidth="1.8" />
        </g>

        {/* Blue Rival Pawn + Comical Shimmering Ice Cube (Beat 4) */}
        <g className="nm-stage-blue-pawn" style={{ transformOrigin: '376px 104px' }}>
          <ellipse cx="376" cy="118" rx="18" ry="5" fill="#0F172A" opacity="0.22" />
          <path
            d="M362 114 C364 90, 388 90, 390 114 Z"
            fill="url(#nmBluePawn)"
            stroke="#111827"
            strokeWidth="2.8"
          />
          <ellipse cx="376" cy="115" rx="18" ry="5.5" fill="#1E3A8A" stroke="#111827" strokeWidth="2.8" />
          <circle cx="376" cy="80" r="13.5" fill="url(#nmBluePawn)" stroke="#111827" strokeWidth="2.8" />
          {/* Surprised comic eyes */}
          <circle cx="372" cy="80" r="2.2" fill="#FFFFFF" stroke="#111827" strokeWidth="1.2" />
          <circle cx="380" cy="80" r="2.2" fill="#FFFFFF" stroke="#111827" strokeWidth="1.2" />
          <circle cx="376" cy="86" r="2.2" fill="#111827" />

          {/* Shimmering Cartoon Ice Cube encasing Blue Pawn */}
          <g className="nm-stage-ice" style={{ transformOrigin: '376px 96px' }}>
            <rect
              x="353"
              y="62"
              width="46"
              height="56"
              rx="10"
              fill="url(#nmIceCube)"
              stroke="#0284C7"
              strokeWidth="2.8"
            />
            <line x1="362" y1="70" x2="372" y2="82" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.88" />
            <line x1="360" y1="82" x2="366" y2="89" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" opacity="0.78" />
            <path d="M396 56 L398 61 L403 63 L398 65 L396 70 L394 65 L389 63 L394 61 Z" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.2" />
          </g>
        </g>

        {/* ============================================================
            PLAYFUL COMIC POWER CALLOUT BADGES (Upper Center, Never Clashing)
           ============================================================ */}
        {/* Beat 1 Callout: MYSTERY! */}
        <g className="nm-stage-callout-1" style={{ transformOrigin: '240px 28px' }}>
          <rect x="196" y="14" width="88" height="24" rx="12" fill="#FEF08A" stroke="#111827" strokeWidth="2.4" />
          <text x="240" y="30" textAnchor="middle" fill="#111827" fontSize="11.5" fontWeight="900" fontFamily="sans-serif" letterSpacing="0.5">
            MYSTERY!
          </text>
        </g>

        {/* Beat 2 Callout: TURBO! */}
        <g className="nm-stage-callout-2" style={{ transformOrigin: '240px 28px' }}>
          <rect x="200" y="14" width="80" height="24" rx="12" fill="#FB923C" stroke="#111827" strokeWidth="2.4" />
          <text x="240" y="30" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="900" fontFamily="sans-serif" letterSpacing="0.5">
            TURBO x2!
          </text>
        </g>

        {/* Beat 3 Callout: SHIELD! */}
        <g className="nm-stage-callout-3" style={{ transformOrigin: '240px 28px' }}>
          <rect x="198" y="14" width="84" height="24" rx="12" fill="#38BDF8" stroke="#111827" strokeWidth="2.4" />
          <text x="240" y="30" textAnchor="middle" fill="#111827" fontSize="11.5" fontWeight="900" fontFamily="sans-serif" letterSpacing="0.5">
            SHIELD UP!
          </text>
        </g>

        {/* Beat 4 Callout: FREEZE! */}
        <g className="nm-stage-callout-4" style={{ transformOrigin: '240px 28px' }}>
          <rect x="198" y="14" width="84" height="24" rx="12" fill="#E0F2FE" stroke="#111827" strokeWidth="2.4" />
          <text x="240" y="30" textAnchor="middle" fill="#0369A1" fontSize="11.5" fontWeight="900" fontFamily="sans-serif" letterSpacing="0.5">
            FREEZE!
          </text>
        </g>
      </svg>
    </div>
  );
});

/**
 * Playful, bright cartoon-arcade animated logos for each of the 4 Ludo No Mercy ruleset cards.
 * Uses pure GPU transform/opacity keyframes (respecting prefers-reduced-motion) so every mode
 * feels alive in both the Home Lobby and Waiting Room.
 */
export const NoMercyModeLogo = React.memo(function NoMercyModeLogo({
  variant,
  className = 'w-10 h-10',
}: {
  variant: NoMercyVariant;
  className?: string;
}) {
  const uid = React.useId().replace(/:/g, '');

  if (variant === 'classic_chaos') {
    const gradId = `nmLogoClassicBg_${uid}`;
    // Classic: Bouncing Golden Mystery Box with popping lid, twinkling star & zapping bolt
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="55%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#F97316" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="64" height="64" fill={`url(#${gradId})`} />
        {/* Sunburst highlight */}
        <circle cx="32" cy="30" r="24" fill="#FFFFFF" opacity="0.28" />
        {/* Animated bursting confetti stars & zap */}
        <g className="nm-logo-classic-star" style={{ transformOrigin: '16px 20px' }}>
          <path
            d="M16 14 L18 19 L23 20 L19 23 L20 28 L16 25 L12 28 L13 23 L9 20 L14 19 Z"
            fill="#FFFFFF"
            stroke="#111827"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>
        <g className="nm-logo-classic-bolt" style={{ transformOrigin: '49px 19px' }}>
          <path
            d="M49 11 L44 20 L49 20 L45 28 L55 18 L50 18 Z"
            fill="#FF3D71"
            stroke="#111827"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>
        <g className="nm-logo-classic-dot" style={{ transformOrigin: '34px 12px' }}>
          <circle cx="34" cy="12" r="3.4" fill="#38BDF8" stroke="#111827" strokeWidth="1.8" />
        </g>
        {/* Bouncing popping Mystery Box */}
        <g className="nm-logo-classic-box" style={{ transformOrigin: '32px 54px' }}>
          <g transform="rotate(-4 32 42)">
            <rect x="16" y="29" width="32" height="25" rx="6" fill="#FF9F1C" stroke="#111827" strokeWidth="2.8" />
            <rect x="28" y="29" width="8" height="25" fill="#FF3D71" />
            <rect x="16" y="29" width="32" height="25" rx="6" fill="none" stroke="#111827" strokeWidth="2.8" />
            {/* Animated popping lid */}
            <g className="nm-logo-classic-lid" style={{ transformOrigin: '18px 28px' }}>
              <rect x="14" y="22" width="36" height="9" rx="4" fill="#FFF066" stroke="#111827" strokeWidth="2.6" />
              <rect x="28" y="22" width="8" height="9" fill="#FF3D71" />
              <rect x="14" y="22" width="36" height="9" rx="4" fill="none" stroke="#111827" strokeWidth="2.6" />
            </g>
            {/* Cheerful Question Mark */}
            <text
              x="32"
              y="48"
              textAnchor="middle"
              fill="#FFFFFF"
              stroke="#111827"
              strokeWidth="3.2"
              paintOrder="stroke"
              fontSize="19"
              fontWeight="900"
              fontFamily="sans-serif"
            >
              ?
            </text>
          </g>
        </g>
        {/* Top glossy shine */}
        <path d="M6 6 Q32 12 58 6" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" opacity="0.45" />
      </svg>
    );
  }

  if (variant === 'custom_draft') {
    const gradId = `nmLogoDraftBg_${uid}`;
    // Draft: Three lively fanned Power Cards swaying & gleaming like an active deck
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="64" height="64" fill={`url(#${gradId})`} />
        <circle cx="32" cy="34" r="24" fill="#FFFFFF" opacity="0.22" />

        {/* Left Card: Coral Bolt (fanning gently) */}
        <g className="nm-logo-draft-left" style={{ transformOrigin: '26px 46px' }}>
          <g transform="rotate(-18 22 38)">
            <rect x="11" y="18" width="22" height="32" rx="5" fill="#F43F5E" stroke="#111827" strokeWidth="2.6" />
            <path d="M23 24 L17 34 L22 34 L19 43 L28 32 L23 32 Z" fill="#FEF08A" stroke="#111827" strokeWidth="1.6" strokeLinejoin="round" />
          </g>
        </g>

        {/* Right Card: Emerald Shield (fanning gently) */}
        <g className="nm-logo-draft-right" style={{ transformOrigin: '38px 46px' }}>
          <g transform="rotate(18 42 38)">
            <rect x="31" y="18" width="22" height="32" rx="5" fill="#22C55E" stroke="#111827" strokeWidth="2.6" />
            <path
              d="M42 25 L48 28 V34 C48 38.5 45 41.5 42 43 C39 41.5 36 38.5 36 34 V28 Z"
              fill="#FFFFFF"
              stroke="#111827"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </g>
        </g>

        {/* Center Front Card: Floating Golden Star Wildcard */}
        <g className="nm-logo-draft-center" style={{ transformOrigin: '32px 32px' }}>
          <rect x="20" y="14" width="24" height="35" rx="6" fill="#FEF08A" stroke="#111827" strokeWidth="2.8" />
          <rect x="23" y="17" width="18" height="29" rx="3.5" fill="#FFFBEB" />
          <path
            d="M32 22 L34.8 28 L41 28.8 L36.4 33 L37.6 39.4 L32 36.2 L26.4 39.4 L27.6 33 L23 28.8 L29.2 28 Z"
            fill="#F59E0B"
            stroke="#111827"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>

        {/* Twinkling Sparkle accent */}
        <g className="nm-logo-draft-sparkle" style={{ transformOrigin: '52px 15.5px' }}>
          <path d="M52 10 L53.5 14 L57.5 15.5 L53.5 17 L52 21 L50.5 17 L46.5 15.5 L50.5 14 Z" fill="#FEF08A" stroke="#111827" strokeWidth="1.3" />
        </g>
      </svg>
    );
  }

  if (variant === 'battle_royale') {
    const gradId = `nmLogoRoyaleBg_${uid}`;
    // Royale: Bouncing Crowned Champion Pawn, spinning comic starburst & beating Heart life icon
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDA4AF" />
            <stop offset="50%" stopColor="#F43F5E" />
            <stop offset="100%" stopColor="#BE123C" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="64" height="64" fill={`url(#${gradId})`} />

        {/* Spinning comic starburst ring */}
        <g className="nm-logo-royale-burst" style={{ transformOrigin: '32px 32px' }}>
          <path
            d="M32 6 L37 15 L47 11 L46 21 L57 23 L50 32 L57 41 L46 43 L47 53 L37 49 L32 58 L27 49 L17 53 L18 43 L7 41 L14 32 L7 23 L18 21 L17 11 L27 15 Z"
            fill="#FEF08A"
            opacity="0.34"
          />
        </g>

        {/* Ground shadow */}
        <ellipse cx="31" cy="53" rx="15" ry="4.5" fill="#881337" opacity="0.35" />

        {/* Cheerful Bouncing Champion Pawn */}
        <g className="nm-logo-royale-pawn" style={{ transformOrigin: '31px 52px' }}>
          <path
            d="M19 50 C21 34, 41 34, 43 50 Z"
            fill="#FFF066"
            stroke="#111827"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <ellipse cx="31" cy="51" rx="14" ry="4.5" fill="#F59E0B" stroke="#111827" strokeWidth="2.8" />
          <circle cx="31" cy="27" r="11" fill="#FFF066" stroke="#111827" strokeWidth="2.8" />
          {/* Happy determined eyes & smile */}
          <circle cx="27.5" cy="27" r="2" fill="#111827" />
          <circle cx="34.5" cy="27" r="2" fill="#111827" />
          <path d="M28 31.5 Q31 34.5 34 31.5" fill="none" stroke="#111827" strokeWidth="2" strokeLinecap="round" />

          {/* Tiny Crown tilting playfully */}
          <g className="nm-logo-royale-crown" style={{ transformOrigin: '31px 17px' }}>
            <path
              d="M22 18 L24 9 L28.5 14 L31 8 L33.5 14 L38 9 L40 18 Z"
              fill="#38BDF8"
              stroke="#111827"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </g>
        </g>

        {/* Beating Heart Life icon */}
        <g className="nm-logo-royale-heart" style={{ transformOrigin: '51px 21px' }}>
          <path
            d="M49 23 C49 20 53 18.5 55 21 C57 18.5 61 20 61 23 C61 27 55 31 55 31 C55 31 49 27 49 23 Z"
            transform="translate(-4 -4)"
            fill="#FFFFFF"
            stroke="#111827"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
        <g className="nm-logo-royale-star" style={{ transformOrigin: '12px 22.5px' }}>
          <path
            d="M12 17 L13.5 21 L17.5 22.5 L13.5 24 L12 28 L10.5 24 L6.5 22.5 L10.5 21 Z"
            fill="#FFFFFF"
            stroke="#111827"
            strokeWidth="1.4"
          />
        </g>
      </svg>
    );
  }

  // chase_leader: Speedy Flapping Winged Golden Crown zooming forward with pulsing speed streaks
  const gradId = `nmLogoChaseBg_${uid}`;
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4ADE80" />
          <stop offset="55%" stopColor="#16A34A" />
          <stop offset="100%" stopColor="#166534" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="64" height="64" fill={`url(#${gradId})`} />
      <circle cx="36" cy="32" r="22" fill="#FFFFFF" opacity="0.22" />

      {/* Streaking comic speed lines on left */}
      <g className="nm-logo-chase-lines">
        <line x1="6" y1="22" x2="18" y2="22" stroke="#FEF08A" strokeWidth="3" strokeLinecap="round" />
        <line x1="4" y1="33" x2="15" y2="33" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        <line x1="8" y1="44" x2="20" y2="44" stroke="#FEF08A" strokeWidth="2.8" strokeLinecap="round" />
      </g>

      {/* Zooming Crown + Flapping Turbo Wing */}
      <g className="nm-logo-chase-crown" style={{ transformOrigin: '36px 34px' }}>
        {/* Flapping white feathered turbo wing */}
        <g className="nm-logo-chase-wing" style={{ transformOrigin: '27px 32px' }}>
          <path
            d="M24 34 C14 30 10 22 14 16 C19 20 24 22 28 24 C20 24 14 28 16 33 C20 33 24 33 27 34 C19 36 16 40 20 44 C25 43 29 40 31 38 Z"
            fill="#FFFFFF"
            stroke="#111827"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </g>

        {/* Tilted Zooming Golden Crown */}
        <g transform="rotate(8 38 34)">
          <path
            d="M22 44 L20 23 L30 31 L38 17 L46 31 L56 23 L54 44 Z"
            fill="#FACC15"
            stroke="#111827"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <rect x="22" y="42" width="32" height="7" rx="3" fill="#F59E0B" stroke="#111827" strokeWidth="2.6" />
          {/* Jewels on Crown */}
          <circle cx="38" cy="34" r="3.4" fill="#FF3D71" stroke="#111827" strokeWidth="1.6" />
          <circle cx="29" cy="36" r="2.5" fill="#38BDF8" stroke="#111827" strokeWidth="1.5" />
          <circle cx="47" cy="36" r="2.5" fill="#38BDF8" stroke="#111827" strokeWidth="1.5" />
        </g>
      </g>

      {/* Flashing speed star */}
      <g className="nm-logo-chase-star" style={{ transformOrigin: '51px 15.5px' }}>
        <path d="M51 10 L52.5 14 L56.5 15.5 L52.5 17 L51 21 L49.5 17 L45.5 15.5 L49.5 14 Z" fill="#FEF08A" stroke="#111827" strokeWidth="1.4" />
      </g>
    </svg>
  );
});
