import React from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import { PLAYER_COLOR_META } from '../data/catalog';
import { PlayerColor } from '../types';

export type TauntEmoteId =
  | 'nice'
  | 'love'
  | 'hehe'
  | 'haha'
  | 'whoa'
  | 'sigh'
  | 'sweat'
  | 'hug';

export interface TauntEmoteDef {
  id: TauntEmoteId;
  label: string;
  caption: string;
  accentBg: string;
  accentText: string;
}

export const TAUNT_EMOTE_CATALOG: TauntEmoteDef[] = [
  {
    id: 'nice',
    label: 'GG!',
    caption: 'Nice move!',
    accentBg: '#FEF3C7',
    accentText: '#B45309',
  },
  {
    id: 'love',
    label: 'Love!',
    caption: 'So sweet!',
    accentBg: '#FFE4E6',
    accentText: '#BE123C',
  },
  {
    id: 'hehe',
    label: 'Hehe',
    caption: 'Hehehe!',
    accentBg: '#ECFCCB',
    accentText: '#3F6212',
  },
  {
    id: 'haha',
    label: 'HAHA!',
    caption: 'HA HA HA!',
    accentBg: '#FEF08A',
    accentText: '#A16207',
  },
  {
    id: 'whoa',
    label: 'Whoa!',
    caption: 'No way!!',
    accentBg: '#FFEDD5',
    accentText: '#C2410C',
  },
  {
    id: 'sigh',
    label: 'Sigh',
    caption: 'Oof... sigh',
    accentBg: '#EDE9FE',
    accentText: '#6D28D9',
  },
  {
    id: 'sweat',
    label: 'Phew!',
    caption: 'Close one!',
    accentBg: '#E0F2FE',
    accentText: '#0369A1',
  },
  {
    id: 'hug',
    label: 'Mercy!',
    caption: 'Be nice!',
    accentBg: '#FCE7F3',
    accentText: '#BE185D',
  },
];

const TAUNT_BY_ID = new Map<TauntEmoteId, TauntEmoteDef>(
  TAUNT_EMOTE_CATALOG.map((item) => [item.id, item])
);

const TAUNT_PREFIX = '::taunt:';
const TAUNT_SUFFIX = '::';

export function encodeTauntMessage(id: TauntEmoteId): string {
  return `${TAUNT_PREFIX}${id}${TAUNT_SUFFIX}`;
}

export function parseTauntMessage(text: string): TauntEmoteDef | null {
  if (!text || !text.startsWith(TAUNT_PREFIX) || !text.endsWith(TAUNT_SUFFIX)) {
    return null;
  }
  const raw = text.slice(TAUNT_PREFIX.length, -TAUNT_SUFFIX.length) as TauntEmoteId;
  return TAUNT_BY_ID.get(raw) || null;
}

export function getTauntDef(id: TauntEmoteId): TauntEmoteDef {
  return TAUNT_BY_ID.get(id) || TAUNT_EMOTE_CATALOG[0];
}

export function pickBotCounterTaunt(
  trigger: 'user_taunt' | 'bot_captured' | 'bot_got_captured',
  userTauntId?: TauntEmoteId
): TauntEmoteId {
  if (trigger === 'bot_captured') {
    const pool: TauntEmoteId[] = ['haha', 'hehe', 'nice'];
    return pool[Math.floor(Math.random() * pool.length)];
  }
  if (trigger === 'bot_got_captured') {
    const pool: TauntEmoteId[] = ['whoa', 'sigh', 'sweat'];
    return pool[Math.floor(Math.random() * pool.length)];
  }
  switch (userTauntId) {
    case 'haha':
    case 'hehe':
      return Math.random() < 0.5 ? 'sigh' : 'sweat';
    case 'love':
    case 'hug':
      return Math.random() < 0.55 ? 'hug' : 'love';
    case 'nice':
      return Math.random() < 0.6 ? 'nice' : 'hehe';
    case 'whoa':
      return 'hehe';
    case 'sigh':
    case 'sweat':
      return Math.random() < 0.5 ? 'hug' : 'haha';
    default:
      return 'hehe';
  }
}

interface TauntStickerSvgProps {
  id: TauntEmoteId;
  size?: number;
  animated?: boolean;
  className?: string;
}

/**
 * Handcrafted die-cut sticker SVG emoticons tailored to Ludo Crown's bright comic-ink aesthetic,
 * with per-part GPU-composited animations (bouncing tears, pulsing hearts, twinkling sparkles, etc.).
 */
export const TauntStickerSvg: React.FC<TauntStickerSvgProps> = React.memo(
  ({ id, size = 56, animated = true, className = '' }) => {
    const uid = React.useId().replace(/:/g, '');
    const anim = animated;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`select-none overflow-visible ${className}`}
        aria-hidden="true"
      >
        <defs>
          <filter id={`sticker-${uid}`} x="-18%" y="-18%" width="136%" height="136%">
            <feMorphology in="SourceAlpha" result="DILATED" operator="dilate" radius="3.4" />
            <feFlood floodColor="#FFFFFF" result="WHITE" />
            <feComposite in="WHITE" in2="DILATED" operator="in" result="OUTLINE" />
            <feDropShadow
              dx="0"
              dy="2.5"
              stdDeviation="1.8"
              floodColor="#0F172A"
              floodOpacity="0.26"
            />
            <feMerge>
              <feMergeNode in="OUTLINE" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <radialGradient id={`gold-${uid}`} cx="36%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#FFF59D" />
            <stop offset="52%" stopColor="#FFD43B" />
            <stop offset="100%" stopColor="#F59E0B" />
          </radialGradient>

          <radialGradient id={`rose-${uid}`} cx="35%" cy="26%" r="72%">
            <stop offset="0%" stopColor="#FFC2D1" />
            <stop offset="52%" stopColor="#FF758F" />
            <stop offset="100%" stopColor="#E11D48" />
          </radialGradient>

          <radialGradient id={`lime-${uid}`} cx="35%" cy="26%" r="72%">
            <stop offset="0%" stopColor="#D9F99D" />
            <stop offset="52%" stopColor="#84CC16" />
            <stop offset="100%" stopColor="#4D7C0F" />
          </radialGradient>

          <radialGradient id={`orange-${uid}`} cx="36%" cy="26%" r="72%">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="52%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#EA580C" />
          </radialGradient>

          <radialGradient id={`lavender-${uid}`} cx="36%" cy="26%" r="72%">
            <stop offset="0%" stopColor="#EDE9FE" />
            <stop offset="52%" stopColor="#B8A9F5" />
            <stop offset="100%" stopColor="#7C5CD6" />
          </radialGradient>

          <radialGradient id={`butter-${uid}`} cx="36%" cy="26%" r="72%">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="55%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#EAB308" />
          </radialGradient>

          <linearGradient id={`tear-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#BAE6FD" />
            <stop offset="55%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>

          <linearGradient id={`pinkBuddy-${uid}`} x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#FFD6E4" />
            <stop offset="55%" stopColor="#FF9EBB" />
            <stop offset="100%" stopColor="#F472B6" />
          </linearGradient>

          <linearGradient id={`blueBuddy-${uid}`} x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="55%" stopColor="#93C5FD" />
            <stop offset="100%" stopColor="#60A5FA" />
          </linearGradient>
        </defs>

        <g filter={`url(#sticker-${uid})`}>
          {id === 'nice' && (
            <g className={anim ? 'animate-taunt-bob' : ''}>
              {/* Cute mini royal crown perched on left */}
              <g transform="translate(22 10) rotate(-18)">
                <path
                  d="M2 13L0 3L6 7L11 0L16 7L22 3L20 13Z"
                  fill="#FACC15"
                  stroke="#111827"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <circle cx="11" cy="8.5" r="1.8" fill="#E11D48" />
              </g>
              {/* Main Face */}
              <circle cx="46" cy="54" r="31" fill={`url(#gold-${uid})`} stroke="#111827" strokeWidth="3.2" />
              <ellipse cx="35" cy="36" rx="10" ry="5.5" transform="rotate(-24 35 36)" fill="#FFFFFF" opacity="0.55" />
              {/* Happy squint eyes */}
              <path d="M31 48C33 43 38 43 40 48" stroke="#111827" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M51 48C53 43 58 43 60 48" stroke="#111827" strokeWidth="3.2" strokeLinecap="round" />
              {/* Rosy cheeks */}
              <ellipse cx="27" cy="56" rx="5.5" ry="3.2" fill="#FB7185" opacity="0.55" />
              <ellipse cx="64" cy="56" rx="5.5" ry="3.2" fill="#FB7185" opacity="0.55" />
              {/* Big cheerful smile */}
              <path
                d="M35 55H56C55.5 66 49.5 71 45.5 71C40.5 71 35.5 66 35 55Z"
                fill="#7F1D1D"
                stroke="#111827"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path d="M40 66C43 63.5 48 63.5 51 66C49 69.5 42 69.5 40 66Z" fill="#FB7185" />
              {/* Pumping Thumbs-Up */}
              <g className={anim ? 'animate-taunt-thumb' : ''} style={{ transformOrigin: '78px 68px' }}>
                <path
                  d="M72 56C72 47 76 41 81 41C85 41 86 45 84.5 51L83 55H88C91.5 55 93 58 91.5 61C93 63 92.5 66.5 90 68C91 71 89.5 74.5 86 75.5C85.5 79 82.5 81 78.5 81H71C67.5 81 66 78.5 66 75V61C66 57.5 68.5 56 72 56Z"
                  fill={`url(#gold-${uid})`}
                  stroke="#111827"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
                <path d="M77 62H87M77 68H86M77 74H84" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
              </g>
              {/* Twinkling Golden Sparkles */}
              <g className={anim ? 'animate-taunt-twinkle' : ''}>
                <path d="M84 19L86 24L91 26L86 28L84 33L82 28L77 26L82 24Z" fill="#FACC15" stroke="#111827" strokeWidth="1.6" strokeLinejoin="round" />
                <path d="M16 74L17.5 78L21.5 79.5L17.5 81L16 85L14.5 81L10.5 79.5L14.5 78Z" fill="#FDE047" stroke="#111827" strokeWidth="1.5" strokeLinejoin="round" />
              </g>
            </g>
          )}

          {id === 'love' && (
            <g className={anim ? 'animate-taunt-bob' : ''}>
              {/* Floating Mini Hearts */}
              <g className={anim ? 'animate-taunt-float-up' : ''}>
                <path d="M22 25C19 20 12 22 14 28C16 32 22 35 22 35C22 35 28 32 30 28C32 22 25 20 22 25Z" fill="#F43F5E" stroke="#111827" strokeWidth="2.2" strokeLinejoin="round" />
                <path d="M78 22C75 17 68 19 70 25C72 29 78 32 78 32C78 32 84 29 86 25C88 19 81 17 78 22Z" fill="#FB7185" stroke="#111827" strokeWidth="2.2" strokeLinejoin="round" />
                <path d="M50 13C47.5 9 42 10.5 43.5 15.5C45 19 50 21.5 50 21.5C50 21.5 55 19 56.5 15.5C58 10.5 52.5 9 50 13Z" fill="#E11D48" stroke="#111827" strokeWidth="2" strokeLinejoin="round" />
              </g>
              {/* Rosy Orb */}
              <circle cx="50" cy="56" r="30" fill={`url(#rose-${uid})`} stroke="#111827" strokeWidth="3.2" />
              <ellipse cx="38" cy="39" rx="9" ry="5" transform="rotate(-24 38 39)" fill="#FFFFFF" opacity="0.45" />
              {/* Pulsing Heart Eyes */}
              <g className={anim ? 'animate-taunt-heartbeat' : ''} style={{ transformOrigin: '50px 52px' }}>
                <path
                  d="M36 47C33 41.5 25 43.5 27 51C29 56 36 60 36 60C36 60 43 56 45 51C47 43.5 39 41.5 36 47Z"
                  fill="#DC2626"
                  stroke="#111827"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />
                <path
                  d="M64 47C61 41.5 53 43.5 55 51C57 56 64 60 64 60C64 60 71 56 73 51C75 43.5 67 41.5 64 47Z"
                  fill="#DC2626"
                  stroke="#111827"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />
              </g>
              {/* Happy open mouth */}
              <path
                d="M42 63H58C57.5 72 53.5 75.5 50 75.5C46.5 75.5 42.5 72 42 63Z"
                fill="#7F1D1D"
                stroke="#111827"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <path d="M45.5 71.5C48 69.5 52 69.5 54.5 71.5C53 74 47 74 45.5 71.5Z" fill="#FDA4AF" />
              {/* Cute cupped paws */}
              <path d="M21 73C19 66 23 61 28 63C32 65 34 72 32 78C30 83 23 82 21 73Z" fill="#FF758F" stroke="#111827" strokeWidth="2.8" />
              <path d="M79 73C81 66 77 61 72 63C68 65 66 72 68 78C70 83 77 82 79 73Z" fill="#FF758F" stroke="#111827" strokeWidth="2.8" />
            </g>
          )}

          {id === 'hehe' && (
            <g className={anim ? 'animate-taunt-giggle' : ''} style={{ transformOrigin: '50px 52px' }}>
              {/* Comic joy ticks */}
              <g stroke="#F97316" strokeWidth="3" strokeLinecap="round">
                <path d="M18 22L24 28M12 31L20 33" />
                <path d="M82 22L76 28M88 31L80 33" />
                <path d="M16 74L23 69M84 74L77 69" />
              </g>
              {/* Lime Face */}
              <circle cx="50" cy="52" r="30" fill={`url(#lime-${uid})`} stroke="#111827" strokeWidth="3.2" />
              <ellipse cx="38" cy="34" rx="10" ry="5.5" transform="rotate(-24 38 34)" fill="#FFFFFF" opacity="0.48" />
              {/* Cute arched eyes */}
              <path d="M32 46C34 40 40 40 42 46" stroke="#111827" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M58 46C60 40 66 40 68 46" stroke="#111827" strokeWidth="3.2" strokeLinecap="round" />
              {/* Little joy tears */}
              <path d="M26 52C21 54 19 59 23 61C27 62 28 57 26 52Z" fill={`url(#tear-${uid})`} stroke="#111827" strokeWidth="2" />
              <path d="M74 52C79 54 81 59 77 61C73 62 72 57 74 52Z" fill={`url(#tear-${uid})`} stroke="#111827" strokeWidth="2" />
              {/* Wide beaming laugh */}
              <path
                d="M34 55C40 53 60 53 66 55C65 69 57.5 74 50 74C42.5 74 35 69 34 55Z"
                fill="#7F1D1D"
                stroke="#111827"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path d="M41 68C45 65 55 65 59 68C56 72 44 72 41 68Z" fill="#FB7185" />
            </g>
          )}

          {id === 'haha' && (
            <g className={anim ? 'animate-taunt-rofl' : ''} style={{ transformOrigin: '50px 56px' }}>
              {/* Comic HA HA pop text */}
              <text
                x="10"
                y="24"
                fill="#111827"
                fontSize="11"
                fontWeight="900"
                fontFamily="Outfit, sans-serif"
                transform="rotate(-14 14 22)"
              >
                HA!
              </text>
              <text
                x="71"
                y="22"
                fill="#111827"
                fontSize="11"
                fontWeight="900"
                fontFamily="Outfit, sans-serif"
                transform="rotate(14 78 20)"
              >
                HA!
              </text>
              {/* Golden ROFL Face */}
              <circle cx="50" cy="54" r="30" fill={`url(#gold-${uid})`} stroke="#111827" strokeWidth="3.2" />
              <ellipse cx="38" cy="36" rx="10" ry="5" transform="rotate(-24 38 36)" fill="#FFFFFF" opacity="0.52" />
              {/* > < Squint Eyes */}
              <path d="M30 43L42 48L30 53" stroke="#111827" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M70 43L58 48L70 53" stroke="#111827" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
              {/* Big Splashing Laugh Tears */}
              <path
                d="M27 52C17 56 12 65 18 69C24 72 29 64 27 52Z"
                fill={`url(#tear-${uid})`}
                stroke="#111827"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path
                d="M73 52C83 56 88 65 82 69C76 72 71 64 73 52Z"
                fill={`url(#tear-${uid})`}
                stroke="#111827"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              {/* Huge Laughing Mouth with Teeth */}
              <path
                d="M32 56C40 54 60 54 68 56C67 72 58.5 77 50 77C41.5 77 33 72 32 56Z"
                fill="#7F1D1D"
                stroke="#111827"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path d="M35 56.5H65V61.5H35Z" fill="#FFFFFF" stroke="#111827" strokeWidth="1.8" />
              <path d="M40 70.5C44.5 67 55.5 67 60 70.5C57 75 43 75 40 70.5Z" fill="#FB7185" />
            </g>
          )}

          {id === 'whoa' && (
            <g className={anim ? 'animate-taunt-shock' : ''} style={{ transformOrigin: '50px 55px' }}>
              {/* Comic Exclamation Marks */}
              <g fill="#DC2626" stroke="#111827" strokeWidth="1.8" strokeLinejoin="round">
                <path d="M75 11L82 13L77 25L73 24Z" />
                <circle cx="74" cy="30" r="2.5" />
                <path d="M87 19L92 22L85 32L82 30Z" />
                <circle cx="81" cy="36" r="2.2" />
              </g>
              <g stroke="#111827" strokeWidth="2.8" strokeLinecap="round">
                <path d="M17 17L24 25M11 27L20 30" />
              </g>
              {/* Tangerine Orb */}
              <circle cx="50" cy="54" r="30" fill={`url(#orange-${uid})`} stroke="#111827" strokeWidth="3.2" />
              <ellipse cx="38" cy="36" rx="9" ry="4.8" transform="rotate(-24 38 36)" fill="#FFFFFF" opacity="0.45" />
              {/* Wide Shocked Eyes */}
              <circle cx="38" cy="49" r="9" fill="#FFFFFF" stroke="#111827" strokeWidth="2.8" />
              <circle cx="62" cy="49" r="9" fill="#FFFFFF" stroke="#111827" strokeWidth="2.8" />
              <circle cx="39" cy="49.5" r="3.4" fill="#111827" />
              <circle cx="61" cy="49.5" r="3.4" fill="#111827" />
              <circle cx="37.5" cy="47.5" r="1.4" fill="#FFFFFF" />
              <circle cx="59.5" cy="47.5" r="1.4" fill="#FFFFFF" />
              {/* Raised Brows */}
              <path d="M31 36C34 32 41 32 44 35" stroke="#111827" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M56 35C59 32 66 32 69 36" stroke="#111827" strokeWidth="2.8" strokeLinecap="round" />
              {/* Tall O Mouth */}
              <ellipse cx="50" cy="69" rx="7.5" ry="10.5" fill="#7F1D1D" stroke="#111827" strokeWidth="2.8" />
              <ellipse cx="50" cy="75" rx="4.5" ry="3" fill="#FB7185" />
              {/* Cheek-clutching Hands */}
              <path d="M21 71C19 63 23 59 28 61C31 62.5 33 70 30 78C28 83 22 81 21 71Z" fill="#FDBA74" stroke="#111827" strokeWidth="2.8" />
              <path d="M79 71C81 63 77 59 72 61C69 62.5 67 70 70 78C72 83 78 81 79 71Z" fill="#FDBA74" stroke="#111827" strokeWidth="2.8" />
            </g>
          )}

          {id === 'sigh' && (
            <g className={anim ? 'animate-taunt-sigh' : ''} style={{ transformOrigin: '50px 56px' }}>
              {/* Sigh label + swirl */}
              <text x="67" y="21" fill="#4C1D95" fontSize="11.5" fontWeight="900" fontFamily="Outfit, sans-serif">
                sigh
              </text>
              <path d="M74 26C78 24 83 26 81 29C79 31 75 30 76 28" stroke="#4C1D95" strokeWidth="2" strokeLinecap="round" />
              {/* Lavender Face */}
              <circle cx="50" cy="56" r="29" fill={`url(#lavender-${uid})`} stroke="#111827" strokeWidth="3.2" />
              <ellipse cx="38" cy="39" rx="8.5" ry="4.5" transform="rotate(-24 38 39)" fill="#FFFFFF" opacity="0.45" />
              {/* Wincing Right Eye */}
              <path d="M66 51L56 56L66 61" stroke="#111827" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              {/* Frown */}
              <path d="M44 71C49 66 57 66 62 71" stroke="#111827" strokeWidth="3" strokeLinecap="round" />
              {/* Sweat drops */}
              <g className={anim ? 'animate-taunt-sweat-drop' : ''}>
                <path d="M67 35C64 41 64 44 67 44C70 44 70 41 67 35Z" fill={`url(#tear-${uid})`} stroke="#111827" strokeWidth="1.8" />
                <path d="M74 44C72 49 72 51 74 51C76 51 76 49 74 44Z" fill={`url(#tear-${uid})`} stroke="#111827" strokeWidth="1.6" />
              </g>
              {/* Facepalm Hand */}
              <path
                d="M17 77L28 60C27 52 29 44 33 43C36 42 38 45 38 48C39 42 43 41 45 43C47 45 46 50 45 53C48 48 51 49 52 52C53 55 49 62 46 66C43 70 36 74 31 82C26 86 15 83 17 77Z"
                fill="#C4B5FD"
                stroke="#111827"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
            </g>
          )}

          {id === 'sweat' && (
            <g className={anim ? 'animate-taunt-shiver' : ''} style={{ transformOrigin: '50px 54px' }}>
              {/* Butter-yellow Face */}
              <circle cx="48" cy="54" r="30" fill={`url(#butter-${uid})`} stroke="#111827" strokeWidth="3.2" />
              <ellipse cx="36" cy="36" rx="9.5" ry="5" transform="rotate(-24 36 36)" fill="#FFFFFF" opacity="0.52" />
              {/* Downcast Closed Eyes */}
              <path d="M31 53C33 58 40 58 42 53" stroke="#111827" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M54 53C56 58 63 58 65 53" stroke="#111827" strokeWidth="3.2" strokeLinecap="round" />
              {/* Rosy Blushes */}
              <ellipse cx="30" cy="61" rx="6" ry="3.4" fill="#FB7185" opacity="0.55" />
              <ellipse cx="66" cy="61" rx="6" ry="3.4" fill="#FB7185" opacity="0.55" />
              {/* Awkward Frown */}
              <path
                d="M39 70C42 64 54 64 57 70C53 71.5 43 71.5 39 70Z"
                fill="#7F1D1D"
                stroke="#111827"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              {/* Big Glossy Sweat Drop */}
              <g className={anim ? 'animate-taunt-sweat-drop' : ''}>
                <path
                  d="M73 19C65 32 64 41 73 41C82 41 81 32 73 19Z"
                  fill={`url(#tear-${uid})`}
                  stroke="#111827"
                  strokeWidth="2.8"
                  strokeLinejoin="round"
                />
                <ellipse cx="70" cy="33" rx="2" ry="4" transform="rotate(14 70 33)" fill="#FFFFFF" opacity="0.75" />
              </g>
            </g>
          )}

          {id === 'hug' && (
            <g className={anim ? 'animate-taunt-hug' : ''} style={{ transformOrigin: '50px 62px' }}>
              {/* Floating Hearts Above */}
              <g className={anim ? 'animate-taunt-float-up' : ''}>
                <path d="M50 22C47 17 40 19 42 25C44 29 50 33 50 33C50 33 56 29 58 25C60 19 53 17 50 22Z" fill="#F43F5E" stroke="#111827" strokeWidth="2.4" strokeLinejoin="round" />
                <path d="M35 15C33.5 12.5 30 13.5 31 16.5C32 18.5 35 20.5 35 20.5C35 20.5 38 18.5 39 16.5C40 13.5 36.5 12.5 35 15Z" fill="#FB7185" stroke="#111827" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M66 15C64.5 12.5 61 13.5 62 16.5C63 18.5 66 20.5 66 20.5C66 20.5 69 18.5 70 16.5C71 13.5 67.5 12.5 66 15Z" fill="#FB7185" stroke="#111827" strokeWidth="1.8" strokeLinejoin="round" />
              </g>
              {/* Blue Right Buddy */}
              <path
                d="M52 53C52 40 60 35 69 35C78 35 84 42 84 55V72C84 79 80 83 76 83C73 83 72 80 71 78H63C62 80 61 83 58 83C54 83 52 79 52 72V53Z"
                fill={`url(#blueBuddy-${uid})`}
                stroke="#111827"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              {/* Pink Left Buddy */}
              <path
                d="M16 55C16 42 22 35 31 35C41 35 48 41 48 53V72C48 79 45 83 41 83C38 83 37 80 36 78H28C27 80 26 83 23 83C19 83 16 79 16 72V55Z"
                fill={`url(#pinkBuddy-${uid})`}
                stroke="#111827"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              {/* Cute Squishy Hugging Arms */}
              <path
                d="M36 60C44 58 55 59 61 63C63 65 62 69 58 69C51 69 43 68 37 66"
                fill={`url(#pinkBuddy-${uid})`}
                stroke="#111827"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M66 64C59 66 51 67 45 64C42 63 43 59 46 59C52 59 59 58 65 57"
                fill={`url(#blueBuddy-${uid})`}
                stroke="#111827"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Pink Buddy Face */}
              <path d="M24 51C25.5 48.5 28.5 48.5 30 51" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M35 51C36.5 48.5 39.5 48.5 41 51" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M30 55C31.5 57 34 57 35.5 55" stroke="#111827" strokeWidth="2.2" strokeLinecap="round" />
              <ellipse cx="23" cy="55" rx="3" ry="1.8" fill="#FB7185" opacity="0.6" />
              {/* Blue Buddy Face */}
              <path d="M58 51C59.5 53.5 62.5 53.5 64 51" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M69 51C70.5 53.5 73.5 53.5 75 51" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M64.5 56C66 57.5 68 57.5 69.5 56" stroke="#111827" strokeWidth="2.2" strokeLinecap="round" />
              <ellipse cx="76" cy="55" rx="3" ry="1.8" fill="#FB7185" opacity="0.45" />
            </g>
          )}
        </g>
      </svg>
    );
  }
);
TauntStickerSvg.displayName = 'TauntStickerSvg';

export interface ActiveBoardTaunt {
  key: string;
  color: PlayerColor;
  emoteId: TauntEmoteId;
  senderName: string;
  createdAtMs: number;
}

interface BoardTauntOverlayProps {
  taunts: Partial<Record<PlayerColor, ActiveBoardTaunt>>;
}

/**
 * Corner-anchored animated sticker reaction bursts directly over each player's yard quadrant,
 * modeled after Clash Royale / Ludo King battle taunts (pointer-events-none so play never stalls).
 */
export const BoardTauntOverlay: React.FC<BoardTauntOverlayProps> = React.memo(({ taunts }) => {
  const entries = Object.values(taunts).filter(Boolean) as ActiveBoardTaunt[];
  if (entries.length === 0) return null;

  const cornerPos: Record<PlayerColor, string> = {
    red: 'top-[4%] left-[4%] items-start',
    green: 'top-[4%] right-[4%] items-end',
    blue: 'bottom-[4%] left-[4%] items-start',
    yellow: 'bottom-[4%] right-[4%] items-end',
  };

  const tailPos: Record<PlayerColor, string> = {
    red: '-top-2 left-5 rotate-45 border-t-2 border-l-2',
    green: '-top-2 right-5 rotate-45 border-t-2 border-l-2',
    blue: '-bottom-2 left-5 rotate-45 border-b-2 border-r-2',
    yellow: '-bottom-2 right-5 rotate-45 border-b-2 border-r-2',
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-visible" aria-live="polite">
      {entries.map((item) => {
        const def = getTauntDef(item.emoteId);
        const colorMeta = PLAYER_COLOR_META[item.color];
        return (
          <div
            key={item.key}
            className={`absolute flex flex-col ${cornerPos[item.color]} animate-taunt-stage`}
          >
            <div className="relative flex flex-col items-center rounded-[22px] bg-white/98 border-[2.5px] border-[#111827] px-3 pt-2 pb-1.5 shadow-[0_5px_0_#111827,0_12px_24px_rgba(15,23,42,0.28)]">
              <span
                className={`absolute w-3.5 h-3.5 bg-white border-[#111827] ${tailPos[item.color]}`}
                aria-hidden="true"
              />
              <TauntStickerSvg id={item.emoteId} size={68} animated />
              <div
                className="mt-0.5 px-2 py-0.5 rounded-lg text-[10px] font-display font-extrabold leading-none tracking-wide border border-[#111827]/15 whitespace-nowrap"
                style={{ backgroundColor: def.accentBg, color: def.accentText }}
              >
                {def.caption}
              </div>
              <span
                className="mt-0.5 text-[9px] font-extrabold leading-none max-w-[84px] truncate"
                style={{ color: colorMeta.dark }}
              >
                {item.senderName}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
});
BoardTauntOverlay.displayName = 'BoardTauntOverlay';

interface TauntPickerGridProps {
  cooldownLeftSec: number;
  muted: boolean;
  onToggleMute: () => void;
  onSelect: (id: TauntEmoteId) => void;
  onClose?: () => void;
  compact?: boolean;
}

export const TauntPickerGrid: React.FC<TauntPickerGridProps> = ({
  cooldownLeftSec,
  muted,
  onToggleMute,
  onSelect,
  onClose,
  compact = false,
}) => {
  const coolingDown = cooldownLeftSec > 0;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-xs font-extrabold text-[#111827] truncate">
            Table Taunts
          </span>
          {coolingDown && (
            <span className="text-[10px] font-mono tabular-nums font-bold text-[#B45309]">
              Ready in {cooldownLeftSec}s
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            className={`min-h-[30px] px-2 py-1 rounded-lg border text-[10px] font-display font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              muted
                ? 'bg-[#FEE2E2] border-[#EF4444] text-[#991B1B]'
                : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:border-[#111827]'
            }`}
            title={muted ? 'Unmute opponent taunts' : 'Mute opponent taunts'}
            aria-label={muted ? 'Unmute opponent taunts' : 'Mute opponent taunts'}
          >
            {muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            <span>{muted ? 'Muted' : 'Mute'}</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[30px] min-w-[30px] p-1 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] flex items-center justify-center cursor-pointer"
              aria-label="Close taunts"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className={`grid grid-cols-4 ${compact ? 'gap-1.5' : 'gap-2'}`}>
        {TAUNT_EMOTE_CATALOG.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={coolingDown}
            onClick={() => onSelect(item.id)}
            className={`group flex flex-col items-center justify-center rounded-2xl border-2 transition-transform cursor-pointer ${
              compact ? 'py-1.5 px-1 min-h-[66px]' : 'py-2 px-1.5 min-h-[72px]'
            } ${
              coolingDown
                ? 'bg-[#F8FAFC] border-[#E2E8F0] opacity-55 cursor-not-allowed'
                : 'bg-gradient-to-b from-white to-[#F8FCFF] border-[#CBD5E1] hover:border-[#111827] hover:-translate-y-0.5 active:scale-95 shadow-[0_2px_0_#CBD5E1] hover:shadow-[0_3px_0_#111827]'
            }`}
            aria-label={`Send ${item.label} taunt: ${item.caption}`}
            title={item.caption}
          >
            <TauntStickerSvg
              id={item.id}
              size={compact ? 40 : 44}
              animated={false}
              className="group-hover:scale-110 transition-transform duration-150"
            />
            <span className="mt-0.5 text-[10px] font-display font-extrabold leading-none text-[#111827] whitespace-nowrap">
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
