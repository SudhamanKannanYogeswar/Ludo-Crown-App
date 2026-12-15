/**
 * Authentic 52-square Ludo Crown outer track coordinates (row, col) in 15×15 board grid.
 * Matches live gameplay geometry so every pin hop, knockback, swap, wormhole, and strike
 * happens strictly on LEGAL outer-track exposed squares (never on Safe Stars or Home Columns).
 */

export type GridCoord = [number, number]; // [row, col]

export const OUTER_TRACK: GridCoord[] = [
  // Red arm top row (moving right -> indices 0..4; index 0 = Red Start SAFE)
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // Green arm left col (moving up -> indices 5..10; index 8 = [2,6] SAFE STAR)
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // Top turn (index 11 = [0,7] Green home entry — EXPOSED!)
  [0, 7], [0, 8],
  // Green arm right col (moving down -> indices 13..18; index 13 = [1,8] Green Start SAFE)
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // Yellow arm top row (moving right -> indices 18..23; index 21 = [6,12] SAFE STAR)
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  // Right turn (index 24 = [7,14] Yellow home entry — EXPOSED!)
  [7, 14], [8, 14],
  // Yellow arm bottom row (moving left -> indices 26..30; index 26 = [8,13] Yellow Start SAFE)
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // Blue arm right col (moving down -> indices 31..36; index 34 = [12,8] SAFE STAR)
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  // Bottom turn (index 37 = [14,7] Blue home entry — EXPOSED!)
  [14, 7], [14, 6],
  // Blue arm left col (moving up -> indices 39..43; index 39 = [13,6] Blue Start SAFE)
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // Red arm bottom row (moving left -> indices 44..49; index 47 = [8,2] SAFE STAR)
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  // Left turn (index 50 = [7,0] Red home entry — EXPOSED! 1 step from Red safe home stretch!)
  [7, 0],
  // Final connector back before Red Start (index 51 = [6,0])
  [6, 0],
];

// Safe outer-track indices (Start squares + Star squares) — NEVER valid attack/swap targets!
export const SAFE_TRACK_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

// Red home column (immune to attacks — used strictly when finishing home legally)
export const RED_HOME_RUN: GridCoord[] = [
  [7, 1],
  [7, 2],
  [7, 3],
  [7, 4],
  [7, 5],
  [7, 6.4],
];

export function getOuterTrackCoord(index: number): GridCoord {
  const len = OUTER_TRACK.length;
  const wrapped = ((index % len) + len) % len;
  return OUTER_TRACK[wrapped];
}

/**
 * Smooth square-by-square Ludo pin hop along a sequence of legal board coordinates.
 * Returns `{ row, col, lift }` where `lift` peaks mid-hop between each square.
 */
export function sampleHopPath(
  path: GridCoord[],
  progress01: number
): { row: number; col: number; lift: number } {
  if (path.length === 0) return { row: 7, col: 7, lift: 0 };
  if (path.length === 1 || progress01 <= 0) {
    return { row: path[0][0], col: path[0][1], lift: 0 };
  }
  if (progress01 >= 1) {
    const last = path[path.length - 1];
    return { row: last[0], col: last[1], lift: 0 };
  }

  const segments = path.length - 1;
  const scaled = progress01 * segments;
  const segIdx = Math.min(segments - 1, Math.floor(scaled));
  const localT = scaled - segIdx;

  const [r0, c0] = path[segIdx];
  const [r1, c1] = path[segIdx + 1];

  return {
    row: r0 + (r1 - r0) * localT,
    col: c0 + (c1 - c0) * localT,
    lift: Math.sin(localT * Math.PI) * 0.85,
  };
}

/**
 * Build a slice of OUTER_TRACK moving forward or backward step-by-step.
 */
export function buildTrackSteps(startIdx: number, deltaSteps: number): GridCoord[] {
  const steps: GridCoord[] = [getOuterTrackCoord(startIdx)];
  const dir = deltaSteps >= 0 ? 1 : -1;
  const count = Math.abs(deltaSteps);
  for (let i = 1; i <= count; i++) {
    steps.push(getOuterTrackCoord(startIdx + dir * i));
  }
  return steps;
}
