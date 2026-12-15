export type PowerSuit = 'attack' | 'defense' | 'control' | 'utility';

export interface LudoPowerItem {
  day: number;
  id: string;
  name: string;
  shortName: string;
  suit: PowerSuit;
  badge: string;
  hookLine: string;
  description: string;
  vfxStyle: 'strike' | 'blast' | 'push' | 'lightning' | 'mine' | 'shield' | 'dodge' | 'wall' | 'cleanse' | 'fire' | 'freeze' | 'reverse' | 'swap' | 'wormhole' | 'nitro' | 'lucky6' | 'vault';
}

export const SUIT_THEME: Record<
  PowerSuit,
  {
    label: string;
    top: string;
    mid: string;
    bottom: string;
    glow: string;
    textColor: string;
    pillBg: string;
  }
> = {
  attack: {
    label: 'ATTACK SUIT',
    top: '#FB7185',
    mid: '#E11D48',
    bottom: '#9F1239',
    glow: 'rgba(225, 29, 72, 0.55)',
    textColor: '#FFFFFF',
    pillBg: '#BE123C',
  },
  defense: {
    label: 'DEFENSE SUIT',
    top: '#3B82F6',
    mid: '#2563EB',
    bottom: '#1D4ED8',
    glow: 'rgba(37, 99, 235, 0.55)',
    textColor: '#FFFFFF',
    pillBg: '#1D4ED8',
  },
  control: {
    label: 'CONTROL SUIT',
    top: '#818CF8',
    mid: '#4F46E5',
    bottom: '#3730A3',
    glow: 'rgba(99, 102, 241, 0.55)',
    textColor: '#FFFFFF',
    pillBg: '#3730A3',
  },
  utility: {
    label: 'SPECIAL SUIT',
    top: '#FEF08A',
    mid: '#FACC15',
    bottom: '#D97706',
    glow: 'rgba(245, 158, 11, 0.55)',
    textColor: '#111827',
    pillBg: '#F59E0B',
  },
};

export const LUDO_CROWN_POWERS: LudoPowerItem[] = [
  {
    day: 1,
    id: 'instant_kill',
    name: 'Orbital Strike',
    shortName: 'Strike',
    suit: 'attack',
    badge: 'KO',
    hookLine: '1 STEP FROM WINNING? NOT ANYMORE.',
    description: 'Vaporize any exposed opponent pin on the outer track straight back to yard.',
    vfxStyle: 'strike',
  },
  {
    day: 2,
    id: 'cluster_grenade',
    name: 'Cluster Grenade',
    shortName: 'Grenade',
    suit: 'attack',
    badge: 'AOE',
    hookLine: 'WIPE OUT THE WHOLE SQUAD AT ONCE.',
    description: 'Blast any track tile and knock out every exposed rival within ±2 squares.',
    vfxStyle: 'blast',
  },
  {
    day: 3,
    id: 'knockback_5',
    name: 'Shockwave -5',
    shortName: 'Push -5',
    suit: 'attack',
    badge: '-5',
    hookLine: 'RIGHT BEFORE THEIR HOME RUN.',
    description: 'Shove any rival outer-track pin 5 painful steps backward.',
    vfxStyle: 'push',
  },
  {
    day: 4,
    id: 'lightning_strike',
    name: 'Sky Lightning',
    shortName: 'Bolt',
    suit: 'attack',
    badge: 'ZAP',
    hookLine: 'PURE CHAOS FROM THE SKY.',
    description: 'Summon 2 random lightning bolts across the board to zap exposed pins!',
    vfxStyle: 'lightning',
  },
  {
    day: 5,
    id: 'landmine_trap',
    name: 'Plasma Landmine',
    shortName: 'Landmine',
    suit: 'attack',
    badge: 'MINE',
    hookLine: 'WAIT FOR THEM TO STEP ON IT...',
    description: 'Arm a lethal mine on any tile. Detonates when rivals land on OR cross it!',
    vfxStyle: 'mine',
  },
  {
    day: 6,
    id: 'iron_shield',
    name: 'Iron Shield',
    shortName: 'Shield',
    suit: 'defense',
    badge: 'DEF',
    hookLine: 'UNTOUCHABLE ON THE TRACK.',
    description: 'Absorbs the next Orbital Strike, grenade blast, knockback, or capture.',
    vfxStyle: 'shield',
  },
  {
    day: 7,
    id: 'dodge_evade',
    name: 'Shadow Dodge',
    shortName: 'Dodge',
    suit: 'defense',
    badge: 'EVA',
    hookLine: 'THEY THOUGHT THEY CAUGHT YOU.',
    description: 'Evades the next attack or capture and ninja-sidesteps +2 tiles forward!',
    vfxStyle: 'dodge',
  },
  {
    day: 8,
    id: 'blocker_wall',
    name: 'Barricade Wall',
    shortName: 'Wall',
    suit: 'defense',
    badge: 'WALL',
    hookLine: 'LOCK DOWN THE ENTIRE LANE.',
    description: 'Drop a 7-turn barrier on the track. Rivals cannot cross or land on it!',
    vfxStyle: 'wall',
  },
  {
    day: 9,
    id: 'cleanse_purge',
    name: 'Aegis Cleanse',
    shortName: 'Cleanse',
    suit: 'defense',
    badge: 'PURE',
    hookLine: 'SHATTER ICE & SHIELD YOUR TEAM.',
    description: 'Melts any Freeze immediately and wraps your team in an Iron Shield.',
    vfxStyle: 'cleanse',
  },
  {
    day: 10,
    id: 'dont_follow',
    name: "Don't Follow",
    shortName: 'No Follow',
    suit: 'defense',
    badge: '2 MOVES',
    hookLine: 'LEAVE A BLAZING FIRE TRAIL.',
    description: 'Ignites a 3-tile fire wall behind your pin for 2 moves — rivals cannot cross!',
    vfxStyle: 'fire',
  },
  {
    day: 11,
    id: 'freeze_all',
    name: 'Cryo Freeze',
    shortName: 'Freeze',
    suit: 'control',
    badge: 'ICE',
    hookLine: 'FREEZE THE ENTIRE TABLE.',
    description: 'Encases every opponent in ice, skipping their next turn!',
    vfxStyle: 'freeze',
  },
  {
    day: 12,
    id: 'reverse_turn',
    name: 'Uno Reverse',
    shortName: 'Reverse',
    suit: 'control',
    badge: 'REV',
    hookLine: 'FLIP THE TURN ORDER INSTANTLY.',
    description: 'Reverses table turn order clockwise ↔ counter-clockwise (bonus skip in 1v1).',
    vfxStyle: 'reverse',
  },
  {
    day: 13,
    id: 'pin_swap',
    name: 'Quantum Swap',
    shortName: 'Swap',
    suit: 'control',
    badge: 'SWAP',
    hookLine: 'STEAL 1ST PLACE IN ONE TAP.',
    description: 'Swap your outer-track pin with any exposed rival pin outside Safe Zones!',
    vfxStyle: 'swap',
  },
  {
    day: 14,
    id: 'wormhole_portal',
    name: 'Wormhole Rift',
    shortName: 'Wormhole',
    suit: 'control',
    badge: 'WARP',
    hookLine: 'WARP ACROSS THE ENTIRE BOARD.',
    description: 'Link Start & End portals for 9 turns. Crossing either warps pins instantly!',
    vfxStyle: 'wormhole',
  },
  {
    day: 15,
    id: 'nitro_boost',
    name: 'Nitro Overdrive',
    shortName: 'Nitro +4',
    suit: 'utility',
    badge: '+4',
    hookLine: 'ROLL A 6? MAKE IT A 10.',
    description: 'Adds +4 turbo bonus steps to your next dice roll this turn!',
    vfxStyle: 'nitro',
  },
  {
    day: 16,
    id: 'lucky_six',
    name: 'Lucky 6',
    shortName: 'Lucky 6',
    suit: 'utility',
    badge: '6!',
    hookLine: 'GUARANTEED 6 — ZERO PENALTY.',
    description: 'Guarantees your next roll is a 6 and never triggers the Triple-6 penalty!',
    vfxStyle: 'lucky6',
  },
  {
    day: 17,
    id: 'pick_power',
    name: 'Pick Your Power',
    shortName: 'Wild Pick',
    suit: 'utility',
    badge: 'PICK',
    hookLine: 'OPEN THE VAULT. PICK ANY POWER.',
    description: 'Choose any active power from the match deck on the spot!',
    vfxStyle: 'vault',
  },
];

export function getPowerByDay(day: number): LudoPowerItem {
  const idx = Math.max(0, Math.min(LUDO_CROWN_POWERS.length - 1, Math.round(day) - 1));
  return LUDO_CROWN_POWERS[idx];
}

export function buildPowerSocialCaption(power: LudoPowerItem, handle: string): string {
  const cleanHandle = handle.trim() || '@LudoCrownGame';
  return [
    `Day ${power.day}/17 of Ludo Crown No Mercy Powers: ${power.name} 🔥🎲`,
    power.description,
    '',
    `Tag a friend who would rage quit if you used ${power.name} on them 👇`,
    `Follow ${cleanHandle} for Day ${Math.min(17, power.day + 1)}!`,
    '',
    '#LudoCrown #NoMercyLudo #LudoGame #MobileGames #GamingReels #BoardGames #IndieGame',
  ].join('\n');
}
