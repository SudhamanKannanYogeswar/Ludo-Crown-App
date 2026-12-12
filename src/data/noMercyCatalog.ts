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
    accentHex: '#dc2626',
    pillBg: 'bg-rose-50',
    pillText: 'text-rose-700',
    borderHex: '#f43f5e',
  },
  defense: {
    id: 'defense',
    label: 'Defense',
    shortLabel: 'DEF',
    accentHex: '#0284c7',
    pillBg: 'bg-sky-50',
    pillText: 'text-sky-700',
    borderHex: '#38bdf8',
  },
  control: {
    id: 'control',
    label: 'Control',
    shortLabel: 'CTRL',
    accentHex: '#7c3aed',
    pillBg: 'bg-purple-50',
    pillText: 'text-purple-700',
    borderHex: '#a855f7',
  },
  utility: {
    id: 'utility',
    label: 'Special',
    shortLabel: 'SPCL',
    accentHex: '#d97706',
    pillBg: 'bg-amber-50',
    pillText: 'text-amber-800',
    borderHex: '#f59e0b',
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
  // ATTACK
  {
    id: 'instant_kill',
    category: 'attack',
    name: 'Orbital Strike',
    shortName: 'Strike',
    description: 'Vaporize any exposed opponent pin on the outer track back to yard.',
    targetType: 'enemy_pin',
    badgeText: 'KO',
    accentHex: '#ef4444',
    bgGradient: 'from-rose-600 to-red-700',
  },
  {
    id: 'cluster_grenade',
    category: 'attack',
    name: 'Cluster Grenade',
    shortName: 'Grenade',
    description: 'Blast any main-track tile, hitting all exposed enemy pins within ±2 squares.',
    targetType: 'track_tile',
    badgeText: 'AOE',
    accentHex: '#f97316',
    bgGradient: 'from-orange-500 to-red-600',
  },
  {
    id: 'knockback_5',
    category: 'attack',
    name: 'Shockwave -5',
    shortName: 'Push -5',
    description: 'Shove any exposed opponent outer-track pin 5 steps backward.',
    targetType: 'enemy_pin',
    badgeText: '-5',
    accentHex: '#fb7185',
    bgGradient: 'from-pink-600 to-rose-700',
  },
  {
    id: 'lightning_strike',
    category: 'attack',
    name: 'Sky Lightning',
    shortName: 'Bolt',
    description: 'Calls 2 random lightning bolts onto the outer track, zapping exposed pins!',
    targetType: 'instant',
    badgeText: 'ZAP',
    accentHex: '#facc15',
    bgGradient: 'from-amber-500 to-rose-600',
  },
  {
    id: 'landmine_trap',
    category: 'attack',
    name: 'Plasma Landmine',
    shortName: 'Landmine',
    description: 'Arm a mine on any track square. Triggers when any rival lands on OR crosses it!',
    targetType: 'track_tile',
    badgeText: 'MINE',
    accentHex: '#f43f5e',
    bgGradient: 'from-red-600 to-orange-600',
  },

  // DEFENSE
  {
    id: 'iron_shield',
    category: 'defense',
    name: 'Iron Shield',
    shortName: 'Shield',
    description: 'Absorbs the next attack, grenade blast, knockback, or capture.',
    targetType: 'instant',
    badgeText: 'DEF',
    accentHex: '#38bdf8',
    bgGradient: 'from-sky-500 to-blue-700',
  },
  {
    id: 'dodge_evade',
    category: 'defense',
    name: 'Shadow Dodge',
    shortName: 'Dodge',
    description: 'Evades the next attack, mine, or capture and ninja-sidesteps your pin +2 squares forward!',
    targetType: 'instant',
    badgeText: 'EVA',
    accentHex: '#2dd4bf',
    bgGradient: 'from-teal-500 to-emerald-700',
  },
  {
    id: 'blocker_wall',
    category: 'defense',
    name: 'Barricade Wall',
    shortName: 'Wall',
    description: 'Drop a 7-turn barrier on a track square. Opponents cannot cross or land on it!',
    targetType: 'track_tile',
    badgeText: 'WALL',
    accentHex: '#60a5fa',
    bgGradient: 'from-indigo-500 to-blue-700',
  },
  {
    id: 'cleanse_purge',
    category: 'defense',
    name: 'Aegis Cleanse',
    shortName: 'Cleanse',
    description: 'Melts any Freeze effect immediately and wraps your team in an Iron Shield.',
    targetType: 'instant',
    badgeText: 'PURE',
    accentHex: '#67e8f9',
    bgGradient: 'from-cyan-500 to-sky-700',
  },
  {
    id: 'dont_follow',
    category: 'defense',
    name: "Don't Follow",
    shortName: 'No Follow',
    description: 'Ignites a blazing 3-tile trail behind your pin for its next 2 moves — rivals cannot cross it!',
    targetType: 'own_pin',
    badgeText: '2 MOVES',
    accentHex: '#10b981',
    bgGradient: 'from-emerald-500 to-teal-700',
  },

  // CONTROL
  {
    id: 'freeze_all',
    category: 'control',
    name: 'Cryo Freeze',
    shortName: 'Freeze',
    description: 'Encases all opponents in ice, skipping their next turn!',
    targetType: 'instant',
    badgeText: 'ICE',
    accentHex: '#22d3ee',
    bgGradient: 'from-cyan-500 to-blue-700',
  },
  {
    id: 'reverse_turn',
    category: 'control',
    name: 'Uno Reverse',
    shortName: 'Reverse',
    description: 'Flips table turn order clockwise ↔ counter-clockwise (bonus skip in 1v1).',
    targetType: 'instant',
    badgeText: 'REV',
    accentHex: '#c084fc',
    bgGradient: 'from-purple-600 to-indigo-700',
  },
  {
    id: 'pin_swap',
    category: 'control',
    name: 'Quantum Swap',
    shortName: 'Swap',
    description: 'Pick one of your outer-track pins & an exposed opponent pin (outside Safe Zones) to swap!',
    targetType: 'swap_pair',
    badgeText: 'SWAP',
    accentHex: '#e879f9',
    bgGradient: 'from-fuchsia-600 to-purple-700',
  },
  {
    id: 'wormhole_portal',
    category: 'control',
    name: 'Wormhole Rift',
    shortName: 'Wormhole',
    description: 'Link Start & End portals (9 turns). Crossing or landing on either warps pins forward or back!',
    targetType: 'wormhole_pair',
    badgeText: 'WARP',
    accentHex: '#8b5cf6',
    bgGradient: 'from-violet-600 to-indigo-700',
  },

  // UTILITY / SPECIAL
  {
    id: 'nitro_boost',
    category: 'utility',
    name: 'Nitro Overdrive',
    shortName: 'Nitro +4',
    description: 'Adds +4 bonus steps to your next dice roll this turn!',
    targetType: 'instant',
    badgeText: '+4',
    accentHex: '#fbbf24',
    bgGradient: 'from-amber-400 to-orange-600',
  },
  {
    id: 'lucky_six',
    category: 'utility',
    name: 'Lucky 6',
    shortName: 'Lucky 6',
    description: 'Guarantees your next roll is a 6 — and never triggers the Triple-6 penalty!',
    targetType: 'instant',
    badgeText: '6!',
    accentHex: '#eab308',
    bgGradient: 'from-yellow-400 to-amber-600',
  },
  {
    id: 'pick_power',
    category: 'utility',
    name: 'Pick Your Power',
    shortName: 'Wild Pick',
    description: 'Open the Power Vault and choose any active power from the match deck instantly!',
    targetType: 'deck_pick',
    badgeText: 'PICK',
    accentHex: '#ec4899',
    bgGradient: 'from-pink-500 to-violet-600',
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
