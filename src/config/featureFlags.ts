/**
 * Central Phased Rollback & Feature Switches.
 *
 * Flip any flag to `false` to cleanly disable a phase without touching core Ludo
 * gameplay, authentication, matchmaking, or saved user wallets/profiles.
 */
export const FEATURE_FLAGS = {
  /** Phase 1: Remote Hero/Tactical FX Loader + IndexedDB Cache + 3-Tier Fallback + Live Preview & Loadout */
  HERO_FX_PHASE_1: true,
  /** Phase 2: Seasonal Event Banner & Collectible Chibi Pin Showcase (100% Copyright-Safe) */
  SEASONAL_SHOWCASE_PHASE_2: true,
  /** Phase 3: Optional Hero Arcade Mode with Active Board Powers */
  HERO_ARCADE_PHASE_3: false,
} as const;
