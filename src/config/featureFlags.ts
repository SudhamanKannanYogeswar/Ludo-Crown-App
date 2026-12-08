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
  /**
   * V2 Visual Overhaul: Vibrant royal arcade lobby layout, full-color 3D game tiles,
   * mobile-first above-the-fold fit, mobile Gems header & live social bar.
   * Flip to `false` to immediately revert to the original Classic white-card layout.
   */
  LOBBY_V2_VISUAL_OVERHAUL: false,
  /** Playful falling dice & periodic peeking cartoon stickers in menus and waiting rooms (auto-paused in live matches) */
  AMBIENT_STICKERS_AND_DICE: true,
  /**
   * Minimalist pure-white cards with soft staggered color shine sweeps in "More ways to play"
   * and the lower utility strip. Flip to `false` to immediately revert to tinted pastel cards.
   */
  MINIMAL_WHITE_MODE_CARDS: true,
} as const;
