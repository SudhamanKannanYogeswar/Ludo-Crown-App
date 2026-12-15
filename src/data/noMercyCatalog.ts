import {
  NoMercyConfig,
  NoMercyPowerCategory,
  NoMercyPowerId,
  NoMercyTargetType,
  NoMercyVariant,
} from '../types';

export interface NoMercyPowerDef {
  id: NoMercyPowerId;
  category: NoMercyPowerCategory;
  name: string;
  shortName: string;
  description: string;
  targetType: NoMercyTargetType;
  badgeText: string;
  accentHex: string;
  bgGradient: string;
}

export interface NoMercyCategoryMeta {
  id: NoMercyPowerCategory;
  label: string;
  shortLabel: string;
  accentHex: string;
  pillBg: string;
  pillText: string;
  borderHex: string;
  /** Cohesive Ludo Crown tabletop suit tokens for idle & ready power cards */
  suitGradient: string;
  suitIdleSurface: string;
  suitIdleBorder: string;
  suitEmblemBg: string;
  suitEmblemText: string;
  suitTextOnActive: string;
}

export interface NoMercyVariantMeta {
  id: NoMercyVariant;
  name: string;
  tagline: string;
  badge: string;
  accentHex: string;
  gradient: string;
}

export const NO_MERCY_CATEGORY_META: Record<NoMercyPowerCategory, NoMercyCategoryMeta> = {
  attack: {
    id: 'attack',
    label: 'Attack',
    shortLabel: 'ATK',
    accentHex: '#e11d48',
    pillBg: 'bg-[#FFF1F2]',
    pillText: 'text-[#BE123C]',
    borderHex: '#fb7185',
    suitGradient: 'from-[#FB7185] via-[#E11D48] to-[#BE123C]',
    suitIdleSurface: 'bg-[#FFF5F7]',
    suitIdleBorder: 'border-[#FECDD3]',
    suitEmblemBg: 'bg-[#FFE4E6]',
    suitEmblemText: 'text-[#BE123C]',
    suitTextOnActive: 'text-white',
  },
  defense: {
    id: 'defense',
    label: 'Defense',
    shortLabel: 'DEF',
    accentHex: '#2563eb',
    pillBg: 'bg-[#EFF6FF]',
    pillText: 'text-[#1D4ED8]',
    borderHex: '#60a5fa',
    suitGradient: 'from-[#38BDF8] via-[#2563EB] to-[#1D4ED8]',
    suitIdleSurface: 'bg-[#F0F7FF]',
    suitIdleBorder: 'border-[#BFDBFE]',
    suitEmblemBg: 'bg-[#DBEAFE]',
    suitEmblemText: 'text-[#1D4ED8]',
    suitTextOnActive: 'text-white',
  },
  control: {
    id: 'control',
    label: 'Control',
    shortLabel: 'CTRL',
    accentHex: '#4f46e5',
    pillBg: 'bg-[#EEF2FF]',
    pillText: 'text-[#3730A3]',
    borderHex: '#818cf8',
    suitGradient: 'from-[#818CF8] via-[#4F46E5] to-[#3730A3]',
    suitIdleSurface: 'bg-[#F5F7FF]',
    suitIdleBorder: 'border-[#C7D2FE]',
    suitEmblemBg: 'bg-[#E0E7FF]',
    suitEmblemText: 'text-[#3730A3]',
    suitTextOnActive: 'text-white',
  },
  utility: {
    id: 'utility',
    label: 'Special',
    shortLabel: 'SPCL',
    accentHex: '#d97706',
    pillBg: 'bg-[#FFFBEB]',
    pillText: 'text-[#B45309]',
    borderHex: '#f59e0b',
    suitGradient: 'from-[#FEF08A] via-[#FACC15] to-[#F59E0B]',
    suitIdleSurface: 'bg-[#FFFDF0]',
    suitIdleBorder: 'border-[#FDE68A]',
    suitEmblemBg: 'bg-[#FEF3C7]',
    suitEmblemText: 'text-[#B45309]',
    suitTextOnActive: 'text-[#111827]',
  },
};

export const NO_MERCY_VARIANT_LIST: NoMercyVariantMeta[] = [
  {
    id: 'classic_chaos',
    name: 'Classic No Mercy',
    tagline: 'All 17 powers unlocked. Hit glowing ? Mystery Boxes on the track to loot.',
    badge: 'ALL POWERS',
    accentHex: '#f59e0b',
    gradient: 'from-amber-400 via-yellow-400 to-orange-500',
  },
  {
    id: 'custom_draft',
    name: 'Custom Powers',
    tagline: 'Pick your own deck of Attack, Defense, Control & Special powers before launch.',
    badge: 'CUSTOM DECK',
    accentHex: '#2563eb',
    gradient: 'from-sky-500 via-blue-600 to-indigo-600',
  },
  {
    id: 'battle_royale',
    name: 'Battle Royale',
    tagline: 'Last survivor stands! 4 Lives each, lethal strikes & sudden-death storms.',
    badge: 'LAST STANDING',
    accentHex: '#e11d48',
    gradient: 'from-rose-500 via-red-600 to-rose-700',
  },
  {
    id: 'chase_leader',
    name: 'Chase the Leader',
    tagline: 'Score points for 3–5 min, then crown #1! Leader defends while hunters attack.',
    badge: 'HUNT MODE',
    accentHex: '#059669',
    gradient: 'from-emerald-500 via-teal-600 to-emerald-700',
  },
];

export const NO_MERCY_POWER_CATALOG: NoMercyPowerDef[] = [
  // ATTACK — Royal Crimson Suit
  {
    id: 'instant_kill',
    category: 'attack',
    name: 'Orbital Strike',
    shortName: 'Strike',
    description: 'Vaporize any exposed opponent pin on the outer track back to yard.',
    targetType: 'enemy_pin',
    badgeText: 'KO',
    accentHex: '#e11d48',
    bgGradient: 'from-[#FB7185] via-[#E11D48] to-[#BE123C]',
  },
  {
    id: 'cluster_grenade',
    category: 'attack',
    name: 'Cluster Grenade',
    shortName: 'Grenade',
    description: 'Blast any main-track tile, hitting all exposed enemy pins within ±2 squares.',
    targetType: 'track_tile',
    badgeText: 'AOE',
    accentHex: '#e11d48',
    bgGradient: 'from-[#F97316] via-[#E11D48] to-[#BE123C]',
  },
  {
    id: 'knockback_5',
    category: 'attack',
    name: 'Shockwave -5',
    shortName: 'Push -5',
    description: 'Shove any exposed opponent outer-track pin 5 steps backward.',
    targetType: 'enemy_pin',
    badgeText: '-5',
    accentHex: '#e11d48',
    bgGradient: 'from-[#FB7185] via-[#E11D48] to-[#BE123C]',
  },
  {
    id: 'lightning_strike',
    category: 'attack',
    name: 'Sky Lightning',
    shortName: 'Bolt',
    description: 'Calls 2 random lightning bolts onto the outer track, zapping exposed pins!',
    targetType: 'instant',
    badgeText: 'ZAP',
    accentHex: '#e11d48',
    bgGradient: 'from-[#F59E0B] via-[#E11D48] to-[#BE123C]',
  },
  {
    id: 'landmine_trap',
    category: 'attack',
    name: 'Plasma Landmine',
    shortName: 'Landmine',
    description: 'Arm a mine on any track square. Triggers when any rival lands on OR crosses it!',
    targetType: 'track_tile',
    badgeText: 'MINE',
    accentHex: '#e11d48',
    bgGradient: 'from-[#F43F5E] via-[#DC2626] to-[#9F1239]',
  },

  // DEFENSE — Royal Cobalt Suit
  {
    id: 'iron_shield',
    category: 'defense',
    name: 'Iron Shield',
    shortName: 'Shield',
    description: 'Absorbs the next attack, grenade blast, knockback, or capture.',
    targetType: 'instant',
    badgeText: 'DEF',
    accentHex: '#2563eb',
    bgGradient: 'from-[#38BDF8] via-[#2563EB] to-[#1D4ED8]',
  },
  {
    id: 'dodge_evade',
    category: 'defense',
    name: 'Shadow Dodge',
    shortName: 'Dodge',
    description: 'Evades the next attack, mine, or capture and ninja-sidesteps your pin +2 squares forward!',
    targetType: 'instant',
    badgeText: 'EVA',
    accentHex: '#0284c7',
    bgGradient: 'from-[#2DD4BF] via-[#0284C7] to-[#1D4ED8]',
  },
  {
    id: 'blocker_wall',
    category: 'defense',
    name: 'Barricade Wall',
    shortName: 'Wall',
    description: 'Drop a 7-turn barrier on a track square. Opponents cannot cross or land on it!',
    targetType: 'track_tile',
    badgeText: 'WALL',
    accentHex: '#2563eb',
    bgGradient: 'from-[#60A5FA] via-[#2563EB] to-[#1E40AF]',
  },
  {
    id: 'cleanse_purge',
    category: 'defense',
    name: 'Aegis Cleanse',
    shortName: 'Cleanse',
    description: 'Melts any Freeze effect immediately and wraps your team in an Iron Shield.',
    targetType: 'instant',
    badgeText: 'PURE',
    accentHex: '#0284c7',
    bgGradient: 'from-[#38BDF8] via-[#0284C7] to-[#1D4ED8]',
  },
  {
    id: 'dont_follow',
    category: 'defense',
    name: "Don't Follow",
    shortName: 'No Follow',
    description: 'Ignites a blazing 3-tile trail behind your pin for its next 2 moves — rivals cannot cross it!',
    targetType: 'own_pin',
    badgeText: '2 MOVES',
    accentHex: '#059669',
    bgGradient: 'from-[#34D399] via-[#059669] to-[#047857]',
  },

  // CONTROL — Royal Indigo Suit
  {
    id: 'freeze_all',
    category: 'control',
    name: 'Cryo Freeze',
    shortName: 'Freeze',
    description: 'Encases all opponents in ice, skipping their next turn!',
    targetType: 'instant',
    badgeText: 'ICE',
    accentHex: '#4f46e5',
    bgGradient: 'from-[#38BDF8] via-[#4F46E5] to-[#3730A3]',
  },
  {
    id: 'reverse_turn',
    category: 'control',
    name: 'Uno Reverse',
    shortName: 'Reverse',
    description: 'Flips table turn order clockwise ↔ counter-clockwise (bonus skip in 1v1).',
    targetType: 'instant',
    badgeText: 'REV',
    accentHex: '#4f46e5',
    bgGradient: 'from-[#818CF8] via-[#4F46E5] to-[#3730A3]',
  },
  {
    id: 'pin_swap',
    category: 'control',
    name: 'Quantum Swap',
    shortName: 'Swap',
    description: 'Pick one of your outer-track pins & an exposed opponent pin (outside Safe Zones) to swap!',
    targetType: 'swap_pair',
    badgeText: 'SWAP',
    accentHex: '#4f46e5',
    bgGradient: 'from-[#A78BFA] via-[#4F46E5] to-[#3730A3]',
  },
  {
    id: 'wormhole_portal',
    category: 'control',
    name: 'Wormhole Rift',
    shortName: 'Wormhole',
    description: 'Link Start & End portals (9 turns). Crossing or landing on either warps pins forward or back!',
    targetType: 'wormhole_pair',
    badgeText: 'WARP',
    accentHex: '#4f46e5',
    bgGradient: 'from-[#818CF8] via-[#4F46E5] to-[#312E81]',
  },

  // UTILITY / SPECIAL — Sunlit Crown Gold Suit
  {
    id: 'nitro_boost',
    category: 'utility',
    name: 'Nitro Overdrive',
    shortName: 'Nitro +4',
    description: 'Adds +4 bonus steps to your next dice roll this turn!',
    targetType: 'instant',
    badgeText: '+4',
    accentHex: '#d97706',
    bgGradient: 'from-[#FEF08A] via-[#FACC15] to-[#F59E0B]',
  },
  {
    id: 'lucky_six',
    category: 'utility',
    name: 'Lucky 6',
    shortName: 'Lucky 6',
    description: 'Guarantees your next roll is a 6 — and never triggers the Triple-6 penalty!',
    targetType: 'instant',
    badgeText: '6!',
    accentHex: '#d97706',
    bgGradient: 'from-[#FEF08A] via-[#FACC15] to-[#D97706]',
  },
  {
    id: 'pick_power',
    category: 'utility',
    name: 'Pick Your Power',
    shortName: 'Wild Pick',
    description: 'Open the Power Vault and choose any active power from the match deck instantly!',
    targetType: 'deck_pick',
    badgeText: 'PICK',
    accentHex: '#d97706',
    bgGradient: 'from-[#FEF08A] via-[#F59E0B] to-[#D97706]',
  },
];

export const ALL_NO_MERCY_POWER_IDS: NoMercyPowerId[] = NO_MERCY_POWER_CATALOG.map((p) => p.id);

export const NO_MERCY_POWER_MAP: Record<NoMercyPowerId, NoMercyPowerDef> = NO_MERCY_POWER_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<NoMercyPowerId, NoMercyPowerDef>
);

export function getNoMercyPowerDef(id: NoMercyPowerId): NoMercyPowerDef {
  return NO_MERCY_POWER_MAP[id] || NO_MERCY_POWER_CATALOG[0];
}

export function getPowersByCategory(category: NoMercyPowerCategory): NoMercyPowerDef[] {
  return NO_MERCY_POWER_CATALOG.filter((p) => p.category === category);
}

export const DEFAULT_CUSTOM_DRAFT_POWERS: NoMercyPowerId[] = [...ALL_NO_MERCY_POWER_IDS];

export const LEADER_DEFENSE_POOL: NoMercyPowerId[] = [
  'iron_shield',
  'dodge_evade',
  'blocker_wall',
  'cleanse_purge',
  'dont_follow',
  'wormhole_portal',
  'lucky_six',
  'pick_power',
];

export const HUNTER_ATTACK_POOL: NoMercyPowerId[] = [
  'instant_kill',
  'cluster_grenade',
  'knockback_5',
  'lightning_strike',
  'landmine_trap',
  'pin_swap',
  'nitro_boost',
  'wormhole_portal',
  'pick_power',
];

export function createDefaultNoMercyConfig(variant: NoMercyVariant = 'classic_chaos'): NoMercyConfig {
  return {
    enabled: true,
    variant,
    enabledPowers:
      variant === 'custom_draft' ? [...DEFAULT_CUSTOM_DRAFT_POWERS] : [...ALL_NO_MERCY_POWER_IDS],
    chaseDurationMs: 240_000, // 4 min default (user can pick 3m / 4m / 5m)
  };
}

export function getNoMercyVariantMeta(variant: NoMercyVariant): NoMercyVariantMeta {
  return NO_MERCY_VARIANT_LIST.find((v) => v.id === variant) || NO_MERCY_VARIANT_LIST[0];
}
