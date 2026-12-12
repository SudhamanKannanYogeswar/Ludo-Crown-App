import React, { useEffect, useRef } from 'react';
import { NO_MERCY_POWER_CATALOG } from '../data/noMercyCatalog';
import { MAIN_TRACK } from '../game/ludoEngine';
import { NoMercyFxEvent, NoMercyPowerId, PlayerColor } from '../types';

const POWER_CATEGORY_COLORS: Record<string, { bg: string; glow: string }> = {
  attack: { bg: '#EF4444', glow: '#FCA5A5' },
  defense: { bg: '#0284C7', glow: '#7DD3FC' },
  control: { bg: '#7C3AED', glow: '#D8B4FE' },
  utility: { bg: '#F59E0B', glow: '#FEF08A' },
};

const REEL_CYCLE_IDS: NoMercyPowerId[] = [
  'instant_kill',
  'lucky_six',
  'iron_shield',
  'wormhole_portal',
  'landmine_trap',
  'dont_follow',
  'freeze_all',
  'pick_power',
  'nitro_boost',
  'cluster_grenade',
  'pin_swap',
];

function resolveAcquiredPowerId(outcomeTag?: string): NoMercyPowerId | null {
  if (!outcomeTag) return null;
  const normalized = outcomeTag.replace(/^\+/, '').trim().toUpperCase();
  if (!normalized) return null;
  const match = NO_MERCY_POWER_CATALOG.find(
    (p) =>
      p.shortName.toUpperCase() === normalized ||
      p.name.toUpperCase() === normalized ||
      p.id.toUpperCase() === normalized
  );
  return match ? match.id : null;
}

const LOGICAL_SIZE = 600;
const CELL = 40;
const YARD_SIZE = 6 * CELL; // 240

const YARD_RECTS: Record<PlayerColor, { x: number; y: number; cx: number; cy: number }> = {
  red: { x: 0, y: 0, cx: 120, cy: 120 },
  green: { x: 360, y: 0, cx: 480, cy: 120 },
  yellow: { x: 360, y: 360, cx: 480, cy: 480 },
  blue: { x: 0, y: 360, cx: 120, cy: 480 },
};

const ALL_PLAYER_COLORS: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];

interface HousePalette {
  primary: string;
  bright: string;
  deep: string;
  rgb: string;
}

const HOUSE_PALETTES: Record<PlayerColor, HousePalette> = {
  red: { primary: '#F43F5E', bright: '#FDA4AF', deep: '#9F1239', rgb: '244, 63, 94' },
  green: { primary: '#10B981', bright: '#6EE7B7', deep: '#065F46', rgb: '16, 185, 129' },
  yellow: { primary: '#F59E0B', bright: '#FEF08A', deep: '#92400E', rgb: '245, 158, 11' },
  blue: { primary: '#2563EB', bright: '#7DD3FC', deep: '#1E3A8A', rgb: '37, 99, 235' },
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  stroke?: string;
  life: number;
  maxLife: number;
  drag: number;
  gravity: number;
  rot: number;
  vrot: number;
  kind: 'spark' | 'smoke' | 'star' | 'ice' | 'shard' | 'ring';
}

function getTrackCenter(gIdx: number): [number, number] | null {
  const coord = MAIN_TRACK[gIdx];
  if (!coord) return null;
  return [(coord[1] + 0.5) * CELL, (coord[0] + 0.5) * CELL];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/**
 * Computes a control point for a graceful quadratic Bezier arc curving toward board interior
 */
function getArcControl(
  from: [number, number],
  to: [number, number],
  arcLift = 72
): [number, number] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dist = Math.hypot(dx, dy) || 1;
  const midX = (from[0] + to[0]) / 2;
  const midY = (from[1] + to[1]) / 2;
  const nx = -dy / dist;
  const ny = dx / dist;
  const lift = Math.min(arcLift, dist * 0.34);

  const ax = midX + nx * lift;
  const ay = midY + ny * lift;
  const bx = midX - nx * lift;
  const by = midY - ny * lift;
  const da = Math.hypot(ax - 300, ay - 300);
  const db = Math.hypot(bx - 300, by - 300);
  return da <= db ? [ax, ay] : [bx, by];
}

function evalQuad(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  t: number
): [number, number] {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
  ];
}

function evalQuadTangent(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  t: number
): number {
  const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
  const dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
  return Math.atan2(dy, dx);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawStarPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  spikes: number,
  rot = 0
) {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rot + (Math.PI * i) / spikes - Math.PI / 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawHexagon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = rot + (Math.PI / 3) * i - Math.PI / 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * Draws a tapered, glowing colored energy ribbon along a sub-segment [tStart, tEnd]
 * of a quadratic Bezier curve so beams genuinely streak from the player's house to the target.
 */
function drawEnergyRibbon(
  ctx: CanvasRenderingContext2D,
  p0: [number, number],
  ctrl: [number, number],
  p2: [number, number],
  tStart: number,
  tEnd: number,
  palette: HousePalette,
  alpha: number,
  coreColor = '#FFFFFF',
  widthScale = 1
) {
  const a0 = clamp01(tStart);
  const a1 = clamp01(tEnd);
  if (a1 - a0 <= 0.005 || alpha <= 0.01) return;

  const steps = 24;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const u = a0 + ((a1 - a0) * i) / steps;
    pts.push(evalQuad(p0, ctrl, p2, u));
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer radiant bloom
  ctx.globalAlpha = alpha * 0.45;
  ctx.strokeStyle = palette.bright;
  ctx.lineWidth = 20 * widthScale;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  // Mid vivid player color beam
  ctx.globalAlpha = alpha * 0.92;
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 10 * widthScale;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  // Hot white/accent core
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = coreColor;
  ctx.lineWidth = 3.6 * widthScale;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws a procedural jagged lightning bolt between two points (re-seeds every ~50ms for crisp electric crackle).
 */
function drawJaggedLightning(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  outerColor: string,
  coreColor: string,
  width: number,
  alpha: number,
  jitter = 16
) {
  if (alpha <= 0.01) return;
  const segments = 7;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const pts: Array<[number, number]> = [[x1, y1]];
  let s = seed * 16807 + 12345;
  for (let i = 1; i < segments; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const rand = ((s % 1000) / 1000 - 0.5) * 2;
    const frac = i / segments;
    const taper = Math.sin(frac * Math.PI);
    pts.push([
      x1 + dx * frac + nx * rand * jitter * taper,
      y1 + dy * frac + ny * rand * jitter * taper,
    ]);
  }
  pts.push([x2, y2]);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Electric outer halo
  ctx.globalAlpha = alpha * 0.45;
  ctx.strokeStyle = outerColor;
  ctx.lineWidth = width * 2.7;
  ctx.beginPath();
  pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();

  // Dark cel outline
  ctx.globalAlpha = alpha * 0.9;
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = width * 1.45;
  ctx.beginPath();
  pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();

  // Main bolt body
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = outerColor;
  ctx.lineWidth = width;
  ctx.beginPath();
  pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();

  // White-hot center filament
  ctx.strokeStyle = coreColor;
  ctx.lineWidth = Math.max(2, width * 0.42);
  ctx.beginPath();
  pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the dramatic glowing Player House initiation aura (illuminates the 6x6 corner yard
 * with radial bloom, double pulsing border, scanning corner brackets, and radiating waves).
 */
function drawPlayerHouseInitiation(
  ctx: CanvasRenderingContext2D,
  color: PlayerColor,
  t: number,
  mode: 'launch' | 'buff' | 'pickup'
) {
  const rect = YARD_RECTS[color];
  const palette = HOUSE_PALETTES[color];
  if (!rect || !palette) return;

  const { x, y, cx, cy } = rect;
  const fadeIn = clamp01(t / 0.12);
  const fadeOut = mode === 'buff' ? clamp01((1 - t) / 0.25) : clamp01((0.78 - t) / 0.28);
  const intensity = fadeIn * fadeOut;
  if (intensity <= 0.01) return;

  const pulse = 0.85 + 0.15 * Math.sin(t * Math.PI * 10);

  ctx.save();

  // 1. Radiant color bloom filling the player's 6x6 house
  const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 170);
  grad.addColorStop(0, `rgba(${palette.rgb}, ${(0.62 * intensity).toFixed(3)})`);
  grad.addColorStop(0.55, `rgba(${palette.rgb}, ${(0.34 * intensity).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${palette.rgb}, ${(0.14 * intensity).toFixed(3)})`);
  drawRoundedRectPath(ctx, x + 2, y + 2, YARD_SIZE - 4, YARD_SIZE - 4, 14);
  ctx.fillStyle = grad;
  ctx.fill();

  // 2. Bold glowing double border framing the active house
  ctx.globalAlpha = intensity * pulse;
  ctx.strokeStyle = palette.bright;
  ctx.lineWidth = 10;
  ctx.stroke();

  drawRoundedRectPath(ctx, x + 5, y + 5, YARD_SIZE - 10, YARD_SIZE - 10, 11);
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 4.5;
  ctx.stroke();

  // 3. Crisp animated corner launch brackets
  const inset = 9 + (1 - easeOutCubic(clamp01(t / 0.22))) * 14;
  const clen = 34;
  ctx.globalAlpha = intensity;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  // TL
  ctx.moveTo(x + inset, y + inset + clen);
  ctx.lineTo(x + inset, y + inset);
  ctx.lineTo(x + inset + clen, y + inset);
  // TR
  ctx.moveTo(x + YARD_SIZE - inset - clen, y + inset);
  ctx.lineTo(x + YARD_SIZE - inset, y + inset);
  ctx.lineTo(x + YARD_SIZE - inset, y + inset + clen);
  // BL
  ctx.moveTo(x + inset, y + YARD_SIZE - inset - clen);
  ctx.lineTo(x + inset, y + YARD_SIZE - inset);
  ctx.lineTo(x + inset + clen, y + YARD_SIZE - inset);
  // BR
  ctx.moveTo(x + YARD_SIZE - inset - clen, y + YARD_SIZE - inset);
  ctx.lineTo(x + YARD_SIZE - inset, y + YARD_SIZE - inset);
  ctx.lineTo(x + YARD_SIZE - inset, y + YARD_SIZE - inset - clen);
  ctx.stroke();

  // 4. Two expanding shockwave rings bursting out of the house center
  for (let i = 0; i < 2; i++) {
    const rt = clamp01((t - i * 0.08) / 0.42);
    if (rt > 0 && rt < 1) {
      const r = 22 + easeOutCubic(rt) * 112;
      ctx.globalAlpha = (1 - rt) * 0.85;
      ctx.strokeStyle = i === 0 ? '#FFFFFF' : palette.bright;
      ctx.lineWidth = (1 - rt) * 7 + 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 5. Rotating energy sunburst inside the house during charge-up
  if (mode !== 'pickup') {
    const burstScale = easeOutBack(clamp01(t / 0.22));
    const burstFade = mode === 'buff' ? fadeOut : clamp01((0.46 - t) / 0.18);
    if (burstFade > 0.01) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(burstScale, burstScale);
      ctx.globalAlpha = burstFade * 0.9;
      drawStarPolygon(ctx, 0, 0, 56, 28, 10, t * 2.4);
      ctx.fillStyle = palette.primary;
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      drawStarPolygon(ctx, 0, 0, 38, 18, 10, -t * 1.8);
      ctx.fillStyle = palette.bright;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = palette.deep;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

/**
 * Draws crisp cel-shaded cartoon objects (used both in house launch medallion & flying projectile)
 */
function drawRocket(ctx: CanvasRenderingContext2D, palette: HousePalette, flameScale = 1) {
  // Animated roaring flame jet at tail (pointing left along -X since nose points +X)
  if (flameScale > 0) {
    ctx.beginPath();
    ctx.moveTo(-14, -7);
    ctx.quadraticCurveTo(-26 - flameScale * 14, 0, -14, 7);
    ctx.closePath();
    ctx.fillStyle = '#F97316';
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.quadraticCurveTo(-21 - flameScale * 8, 0, -14, 4);
    ctx.closePath();
    ctx.fillStyle = '#FEF08A';
    ctx.fill();
  }

  // Side fins in caster's house color
  ctx.fillStyle = palette.primary;
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.lineTo(-17, -17);
  ctx.lineTo(-14, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-6, 8);
  ctx.lineTo(-17, 17);
  ctx.lineTo(-14, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // White fuselage pointing +X
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.quadraticCurveTo(12, -11, -13, -9);
  ctx.lineTo(-13, 9);
  ctx.quadraticCurveTo(12, 11, 22, 0);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();

  // Colored nose cone
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.quadraticCurveTo(15, -7, 8, -8);
  ctx.lineTo(8, 8);
  ctx.quadraticCurveTo(15, 7, 22, 0);
  ctx.closePath();
  ctx.fillStyle = palette.primary;
  ctx.fill();
  ctx.stroke();

  // Cockpit porthole
  ctx.beginPath();
  ctx.arc(-1, 0, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#38BDF8';
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

function drawLitBomb(ctx: CanvasRenderingContext2D, palette: HousePalette, sparkPhase: number) {
  // Fuse stem
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(2, -13);
  ctx.quadraticCurveTo(10, -24, 18, -19);
  ctx.stroke();

  // Fizzing fuse spark
  drawStarPolygon(ctx, 19, -19, 8 + Math.sin(sparkPhase * 28) * 2.5, 3.5, 6, sparkPhase * 12);
  ctx.fillStyle = '#FEF08A';
  ctx.fill();
  ctx.strokeStyle = '#F43F5E';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Fuse cap
  ctx.fillStyle = '#64748B';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.4;
  drawRoundedRectPath(ctx, -5, -16, 10, 6, 2);
  ctx.fill();
  ctx.stroke();

  // Glossy bomb sphere rimmed with caster's color
  ctx.beginPath();
  ctx.arc(0, 2, 15, 0, Math.PI * 2);
  ctx.fillStyle = '#1E293B';
  ctx.fill();
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 3.6;
  ctx.stroke();

  // Inner ink outline
  ctx.beginPath();
  ctx.arc(0, 2, 12.5, 0, Math.PI * 2);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Gloss highlight
  ctx.save();
  ctx.translate(-5, -3);
  ctx.rotate(-0.45);
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.5, 5.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fill();
  ctx.restore();
}

function drawBoomerang(ctx: CanvasRenderingContext2D, palette: HousePalette) {
  ctx.beginPath();
  ctx.moveTo(-18, -12);
  ctx.quadraticCurveTo(6, -20, 18, 13);
  ctx.quadraticCurveTo(10, 16, 5, 8);
  ctx.quadraticCurveTo(1, -4, -14, -2);
  ctx.quadraticCurveTo(-20, -4, -18, -12);
  ctx.closePath();
  ctx.fillStyle = palette.primary;
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Bright racing stripes
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(6, -2);
  ctx.lineTo(13, 3);
  ctx.moveTo(-12, -8);
  ctx.lineTo(-6, -9);
  ctx.stroke();
}

function drawThunderCloud(ctx: CanvasRenderingContext2D, x: number, y: number, palette: HousePalette | null, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.moveTo(-26, 9);
  ctx.bezierCurveTo(-33, 9, -37, 2, -33, -5);
  ctx.bezierCurveTo(-30, -11, -23, -13, -18, -10);
  ctx.bezierCurveTo(-14, -20, -2, -23, 6, -18);
  ctx.bezierCurveTo(14, -22, 25, -17, 27, -8);
  ctx.bezierCurveTo(34, -7, 37, 1, 33, 7);
  ctx.bezierCurveTo(30, 10, 26, 11, 20, 11);
  ctx.lineTo(-22, 11);
  ctx.closePath();

  ctx.fillStyle = '#334155';
  ctx.fill();
  ctx.strokeStyle = palette ? palette.primary : '#111827';
  ctx.lineWidth = 3.8;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Bright cloud rim highlight
  ctx.beginPath();
  ctx.moveTo(-17, -2);
  ctx.quadraticCurveTo(-6, -13, 7, -10);
  ctx.quadraticCurveTo(14, -12, 19, -4);
  ctx.strokeStyle = palette ? palette.bright : '#94A3B8';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

function drawShieldCrest(ctx: CanvasRenderingContext2D, scale: number, innerColor: string) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(24, -18);
  ctx.lineTo(21, 5);
  ctx.quadraticCurveTo(18, 20, 0, 30);
  ctx.quadraticCurveTo(-18, 20, -21, 5);
  ctx.lineTo(-24, -18);
  ctx.closePath();
  ctx.fillStyle = '#38BDF8';
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3.4;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Right facet shading
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(17, -14);
  ctx.lineTo(15, 4);
  ctx.quadraticCurveTo(12, 14, 0, 22);
  ctx.closePath();
  ctx.fillStyle = '#0284C7';
  ctx.fill();

  // Center jewel
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(8, -2);
  ctx.lineTo(0, 10);
  ctx.lineTo(-8, -2);
  ctx.closePath();
  ctx.fillStyle = innerColor;
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}

function drawGhostCrest(ctx: CanvasRenderingContext2D, scale: number, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(-20, 20);
  ctx.lineTo(-20, -4);
  ctx.bezierCurveTo(-20, -18, -11, -26, 0, -26);
  ctx.bezierCurveTo(11, -26, 20, -18, 20, -4);
  ctx.lineTo(20, 20);
  ctx.lineTo(13, 13);
  ctx.lineTo(6, 20);
  ctx.lineTo(0, 13);
  ctx.lineTo(-6, 20);
  ctx.lineTo(-13, 13);
  ctx.closePath();
  ctx.fillStyle = '#2DD4BF';
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Eyes
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(-7, -6, 4.5, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(7, -6, 4.5, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(-5.5, -5.5, 2.3, 0, Math.PI * 2);
  ctx.arc(8.5, -5.5, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSnowflakeCrystal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, alpha: number) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;

  drawHexagon(ctx, 0, 0, r, 0);
  ctx.fillStyle = '#BAE6FD';
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();

  drawHexagon(ctx, 0, 0, r * 0.7, 0);
  ctx.fillStyle = '#E0F2FE';
  ctx.fill();

  ctx.strokeStyle = '#0284C7';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = (Math.PI / 3) * i;
    const dx = Math.cos(a) * r * 0.62;
    const dy = Math.sin(a) * r * 0.62;
    ctx.beginPath();
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#0284C7';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawBrickWall(ctx: CanvasRenderingContext2D, palette: HousePalette, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);
  drawRoundedRectPath(ctx, -19, -15, 38, 30, 6);
  ctx.fillStyle = palette.primary;
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-19, 0);
  ctx.lineTo(19, 0);
  ctx.moveTo(0, -15);
  ctx.lineTo(0, 0);
  ctx.moveTo(-9.5, 0);
  ctx.lineTo(-9.5, 15);
  ctx.moveTo(9.5, 0);
  ctx.lineTo(9.5, 15);
  ctx.stroke();

  drawRoundedRectPath(ctx, -14, -11, 11, 4.5, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fill();
  ctx.restore();
}

function drawLuckySixDie(ctx: CanvasRenderingContext2D, scale = 1, glowPhase = 0) {
  ctx.save();
  ctx.scale(scale, scale);

  // Outer radiant gold bevel
  drawRoundedRectPath(ctx, -20, -20, 40, 40, 9);
  const grad = ctx.createLinearGradient(-20, -20, 20, 20);
  grad.addColorStop(0, '#FFFBEB');
  grad.addColorStop(0.32, '#FDE047');
  grad.addColorStop(0.75, '#F59E0B');
  grad.addColorStop(1, '#B45309');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Inner bright face
  drawRoundedRectPath(ctx, -15, -15, 30, 30, 6);
  ctx.fillStyle = '#FEF9C3';
  ctx.fill();
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 6 bold crimson-gold casino pips
  const pips: Array<[number, number]> = [
    [-8, -9],
    [8, -9],
    [-8, 0],
    [8, 0],
    [-8, 9],
    [8, 9],
  ];
  pips.forEach(([px, py]) => {
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#B91C1C';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px - 0.8, py - 0.8, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = '#FCA5A5';
    ctx.fill();
  });

  // Animated diagonal golden sheen sweep
  const sweep = ((glowPhase * 1.8) % 1.4) - 0.2;
  ctx.save();
  drawRoundedRectPath(ctx, -18, -18, 36, 36, 8);
  ctx.clip();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#FFFFFF';
  ctx.translate(-28 + sweep * 64, 0);
  ctx.rotate(0.45);
  ctx.fillRect(-5, -30, 10, 60);
  ctx.restore();

  ctx.restore();
}

function drawLandmineDisc(
  ctx: CanvasRenderingContext2D,
  palette: HousePalette,
  pulsePhase = 0,
  scale = 1
) {
  ctx.save();
  ctx.scale(scale, scale);

  // 6 perimeter pressure prongs
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
    ctx.lineTo(Math.cos(a) * 19, Math.sin(a) * 19);
    ctx.stroke();
  }
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11);
    ctx.lineTo(Math.cos(a) * 18.5, Math.sin(a) * 18.5);
    ctx.stroke();
  }

  // Heavy metallic casing
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fillStyle = '#1E293B';
  ctx.fill();
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Inner armor ring
  ctx.beginPath();
  ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
  ctx.fillStyle = '#334155';
  ctx.fill();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Pulsing red proximity sensor LED dome
  const blink = 0.65 + 0.35 * Math.sin(pulsePhase * 18);
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = blink > 0.72 ? '#FF2A55' : '#EF4444';
  ctx.fill();
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-1.6, -1.6, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.restore();
}

function drawCosmicWormhole(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  primaryColor: string,
  accentColor: string,
  alpha: number
) {
  if (alpha <= 0.01 || r <= 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;

  // Gravitational outer aura
  const halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.45);
  halo.addColorStop(0, 'rgba(15, 23, 42, 0.95)');
  halo.addColorStop(0.55, primaryColor);
  halo.addColorStop(0.82, accentColor);
  halo.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Outer counter-rotating spiral arms
  ctx.save();
  ctx.rotate(rot);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const baseA = (Math.PI / 2) * i;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, baseA, baseA + 0.95);
    ctx.stroke();
  }
  ctx.restore();

  // Inner fast-spinning spiral ring
  ctx.save();
  ctx.rotate(-rot * 1.65);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Deep singularity core + rim highlight
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = '#090D1F';
  ctx.fill();
  ctx.strokeStyle = '#E9D5FF';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.restore();
}

function drawFlameTrailBarrier(ctx: CanvasRenderingContext2D, phase = 0, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);

  // Outer emerald plasma blaze
  ctx.beginPath();
  ctx.moveTo(0, -19);
  ctx.bezierCurveTo(14, -8, 16, 7, 0, 18);
  ctx.bezierCurveTo(-16, 7, -14, -8, 0, -19);
  ctx.closePath();
  ctx.fillStyle = '#10B981';
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Inner cyan-white core
  const shimmer = 1 + Math.sin(phase * 16) * 0.08;
  ctx.scale(shimmer, shimmer);
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.bezierCurveTo(7, -2, 8, 7, 0, 12);
  ctx.bezierCurveTo(-8, 7, -7, -2, 0, -10);
  ctx.closePath();
  ctx.fillStyle = '#A7F3D0';
  ctx.fill();

  // Prohibition bar across center
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, 2);
  ctx.lineTo(7, 2);
  ctx.stroke();
  ctx.restore();
}

function drawPowerVaultCards(ctx: CanvasRenderingContext2D, phase = 0, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);
  const cards = [
    { angle: -0.34, dx: -8, dy: 2, fill: '#38BDF8' },
    { angle: 0.34, dx: 8, dy: 2, fill: '#A855F7' },
    { angle: 0, dx: 0, dy: -2, fill: '#F43F5E' },
  ];
  cards.forEach((c) => {
    ctx.save();
    ctx.translate(c.dx, c.dy);
    ctx.rotate(c.angle + Math.sin(phase * 10) * 0.05);
    drawRoundedRectPath(ctx, -9, -13, 18, 26, 4);
    ctx.fillStyle = c.fill;
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.2;
    drawRoundedRectPath(ctx, -6.5, -10.5, 13, 21, 2.5);
    ctx.stroke();
    ctx.restore();
  });
  drawStarPolygon(ctx, 0, -2, 6.5, 3, 4, phase * 4);
  ctx.fillStyle = '#FEF08A';
  ctx.fill();
  ctx.restore();
}

function drawTargetReticle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, color: string, alpha: number) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;

  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 4 crosshair ticks
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r * 0.52), Math.sin(a) * (r * 0.52));
    ctx.lineTo(Math.cos(a) * (r * 1.22), Math.sin(a) * (r * 1.22));
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.8;
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r * 0.52), Math.sin(a) * (r * 0.52));
    ctx.lineTo(Math.cos(a) * (r * 1.22), Math.sin(a) * (r * 1.22));
    ctx.stroke();
  }

  ctx.restore();
}

function drawHousePowerEmblem(
  ctx: CanvasRenderingContext2D,
  fx: NoMercyFxEvent,
  x: number,
  y: number,
  palette: HousePalette,
  t: number
) {
  const pop = easeOutBack(clamp01(t / 0.22));
  const fade = clamp01((0.46 - t) / 0.14);
  if (fade <= 0.01) return;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pop * 0.92, pop * 0.92);
  ctx.globalAlpha = fade;

  switch (fx.powerId) {
    case 'instant_kill':
      ctx.rotate(-0.6);
      drawRocket(ctx, palette, 0.8);
      break;
    case 'cluster_grenade':
      drawLitBomb(ctx, palette, t);
      break;
    case 'lightning_strike':
      // Chunky yellow lightning icon
      ctx.beginPath();
      ctx.moveTo(4, -20);
      ctx.lineTo(-10, 2);
      ctx.lineTo(-1, 2);
      ctx.lineTo(-6, 20);
      ctx.lineTo(12, -3);
      ctx.lineTo(3, -3);
      ctx.closePath();
      ctx.fillStyle = '#FACC15';
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.stroke();
      break;
    case 'knockback_5':
      ctx.rotate(t * 6);
      drawBoomerang(ctx, palette);
      break;
    case 'blocker_wall':
      drawBrickWall(ctx, palette, 0.85);
      break;
    case 'freeze_all':
      drawSnowflakeCrystal(ctx, 0, 0, 20, t * 2, 1);
      break;
    case 'reverse_turn':
      ctx.strokeStyle = palette.deep;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 14, -Math.PI * 0.75, Math.PI * 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 14, Math.PI * 0.25, Math.PI * 1.15);
      ctx.stroke();
      break;
    case 'pin_swap':
      ctx.strokeStyle = palette.primary;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(-8, 0, 9, 0, Math.PI * 2);
      ctx.arc(8, 0, 9, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'iron_shield':
      drawShieldCrest(ctx, 0.72, '#38BDF8');
      break;
    case 'dodge_evade':
      drawGhostCrest(ctx, 0.72, 1);
      break;
    case 'cleanse_purge':
      drawStarPolygon(ctx, 0, 0, 17, 7, 4, t * 2.5);
      ctx.fillStyle = '#67E8F9';
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      drawStarPolygon(ctx, 11, -10, 6, 2.5, 4, -t * 3);
      ctx.fillStyle = '#FEF08A';
      ctx.fill();
      break;
    case 'nitro_boost':
      // Chunky nitro rocket flame badge
      ctx.beginPath();
      ctx.moveTo(0, -19);
      ctx.bezierCurveTo(13, -7, 15, 8, 0, 19);
      ctx.bezierCurveTo(-15, 8, -13, -7, 0, -19);
      ctx.closePath();
      ctx.fillStyle = '#F97316';
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.bezierCurveTo(6, -1, 7, 7, 0, 13);
      ctx.bezierCurveTo(-7, 7, -6, -1, 0, -8);
      ctx.closePath();
      ctx.fillStyle = '#FEF08A';
      ctx.fill();
      break;
    case 'lucky_six':
      drawLuckySixDie(ctx, 0.72, t);
      break;
    case 'dont_follow':
      drawFlameTrailBarrier(ctx, t, 0.92);
      break;
    case 'landmine_trap':
    case 'landmine_detonate':
      drawLandmineDisc(ctx, palette, t, 0.88);
      break;
    case 'wormhole_portal':
    case 'wormhole_warp':
      drawCosmicWormhole(ctx, 0, 0, 15, t * 5, '#8B5CF6', '#22D3EE', 1);
      break;
    case 'pick_power':
      drawPowerVaultCards(ctx, t, 0.96);
      break;
    default:
      drawStarPolygon(ctx, 0, 0, 16, 7, 5, t * 3);
      ctx.fillStyle = '#FEF08A';
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      break;
  }

  ctx.restore();
}

function drawAcquiredPowerMedallion(
  ctx: CanvasRenderingContext2D,
  powerId: NoMercyPowerId,
  x: number,
  y: number,
  scale: number,
  alpha: number,
  palette: HousePalette,
  t: number,
  holographic = false
) {
  if (alpha <= 0.01 || scale <= 0.02) return;
  const def = NO_MERCY_POWER_CATALOG.find((p) => p.id === powerId);
  const catStyle = POWER_CATEGORY_COLORS[def?.category || 'utility'] || POWER_CATEGORY_COLORS.utility;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  // Radiant golden outer glow halo
  const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, 44);
  halo.addColorStop(0, holographic ? 'rgba(254, 240, 138, 0.85)' : 'rgba(250, 204, 21, 0.72)');
  halo.addColorStop(0.55, `rgba(${palette.rgb}, 0.32)`);
  halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.fill();

  // Spinning golden sunburst rays behind coin
  if (!holographic) {
    ctx.save();
    ctx.rotate(t * 2.8);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.78)';
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(4.5, -34);
      ctx.lineTo(-4.5, -34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Outer golden coin rim
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  const rimGrad = ctx.createLinearGradient(-22, -22, 22, 22);
  rimGrad.addColorStop(0, '#FFF7B2');
  rimGrad.addColorStop(0.5, '#FACC15');
  rimGrad.addColorStop(1, '#D97706');
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Inner category-colored core
  ctx.beginPath();
  ctx.arc(0, 0, 20.5, 0, Math.PI * 2);
  const coreGrad = ctx.createRadialGradient(-6, -7, 2, 0, 0, 22);
  coreGrad.addColorStop(0, '#FFFFFF');
  coreGrad.addColorStop(0.35, catStyle.glow);
  coreGrad.addColorStop(1, catStyle.bg);
  ctx.fillStyle = coreGrad;
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Power emblem centered cleanly inside coin
  drawHousePowerEmblem(
    ctx,
    { id: 0, powerId, actorColor: 'yellow', trackIndices: [] },
    0,
    0,
    palette,
    0.2
  );

  // Diagonal glossy specular highlight
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(-6, -12, 16, 7, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

export function getNoMercyFxDurationMs(fx: NoMercyFxEvent): number {
  if (
    fx.powerId === 'mystery_pickup' ||
    fx.powerId === 'landmine_detonate' ||
    fx.powerId === 'wormhole_portal' ||
    fx.powerId === 'wormhole_warp' ||
    fx.powerId === 'pick_power'
  ) {
    return 1800;
  }
  if (
    fx.powerId === 'lucky_six' ||
    fx.powerId === 'dont_follow' ||
    fx.powerId === 'landmine_trap'
  ) {
    return 1650;
  }
  if (
    fx.powerId === 'iron_shield' ||
    fx.powerId === 'dodge_evade' ||
    fx.powerId === 'cleanse_purge' ||
    fx.powerId === 'nitro_boost'
  ) {
    return 1450;
  }
  return 1750;
}

interface NoMercyBoardFxProps {
  fx: NoMercyFxEvent;
}

/**
 * High-DPI 60fps Canvas 2D Cinematic Power VFX Engine (Zero Dialog Boxes!)
 *
 * Drives real requestAnimationFrame projectile physics, player-house initiation glows,
 * animated colored energy ribbons, live spark/ember/ice particle systems, and crisp
 * cel-shaded impacts directly over the 600x600 board so every player immediately understands:
 *   1. WHO cast the power (illuminated corner house + colored launch crest)
 *   2. WHAT power was used (the actual themed rocket/bomb/lightning/frost/boomerang/shield/UFO)
 *   3. WHERE it landed (curved energy beam + synchronized particle explosion on the exact tiles)
 */
export const NoMercyBoardFx = React.memo(function NoMercyBoardFx({ fx }: NoMercyBoardFxProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !fx) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_SIZE * dpr;
    canvas.height = LOGICAL_SIZE * dpr;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const durationMs = getNoMercyFxDurationMs(fx);
    const trackIndices = Array.isArray(fx.trackIndices) ? fx.trackIndices : [];
    const targetPts = trackIndices
      .map((idx) => getTrackCenter(idx))
      .filter((pt): pt is [number, number] => Boolean(pt));
    const anchorTrack = targetPts[0] || null;

    const actorRect = YARD_RECTS[fx.actorColor] || { x: 0, y: 0, cx: 300, cy: 300 };
    const actorYard: [number, number] = [actorRect.cx, actorRect.cy];
    const actorPalette = HOUSE_PALETTES[fx.actorColor] || HOUSE_PALETTES.red;

    const targetColor = fx.targetColor;
    const targetRect = targetColor ? YARD_RECTS[targetColor] : undefined;
    const targetYard: [number, number] = targetRect ? [targetRect.cx, targetRect.cy] : actorYard;
    const targetPalette = targetColor ? HOUSE_PALETTES[targetColor] : actorPalette;

    const isSelfBuff =
      fx.powerId === 'iron_shield' ||
      fx.powerId === 'dodge_evade' ||
      fx.powerId === 'cleanse_purge' ||
      fx.powerId === 'nitro_boost' ||
      fx.powerId === 'lucky_six' ||
      fx.powerId === 'pick_power';

    const isRangedCast =
      fx.powerId === 'instant_kill' ||
      fx.powerId === 'cluster_grenade' ||
      fx.powerId === 'lightning_strike' ||
      fx.powerId === 'knockback_5' ||
      fx.powerId === 'blocker_wall' ||
      fx.powerId === 'freeze_all' ||
      fx.powerId === 'reverse_turn' ||
      fx.powerId === 'pin_swap' ||
      fx.powerId === 'dont_follow' ||
      fx.powerId === 'landmine_trap' ||
      fx.powerId === 'wormhole_portal' ||
      fx.powerId === 'defense_block';

    const particles: Particle[] = [];
    let impacted = false;
    let secondaryBurst = false;
    let lastTrailEmit = 0;

    const spawnBurst = (
      x: number,
      y: number,
      count: number,
      colors: string[],
      kind: Particle['kind'],
      speedMin: number,
      speedMax: number,
      sizeMin: number,
      sizeMax: number,
      lifeMs = 560,
      gravity = 0
    ) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: sizeMin + Math.random() * (sizeMax - sizeMin),
          color: colors[i % colors.length],
          life: 0,
          maxLife: lifeMs * (0.72 + Math.random() * 0.5),
          drag: kind === 'smoke' ? 0.93 : 0.94,
          gravity,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 10,
          kind,
        });
      }
    };

    const spawnTrail = (
      x: number,
      y: number,
      color: string,
      kind: Particle['kind'] = 'spark',
      size = 5
    ) => {
      particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 45,
        vy: (Math.random() - 0.5) * 45,
        size,
        color,
        life: 0,
        maxLife: 320 + Math.random() * 180,
        drag: 0.92,
        gravity: 0,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        kind,
      });
    };

    // Initial house launch burst for player-cast powers
    if (isRangedCast || isSelfBuff) {
      spawnBurst(
        actorYard[0],
        actorYard[1],
        18,
        [actorPalette.primary, actorPalette.bright, '#FFFFFF'],
        fx.powerId === 'freeze_all' ? 'ice' : 'star',
        55,
        165,
        4,
        8,
        520
      );
      if (fx.powerId === 'cleanse_purge') {
        // Shattering ice shards flying off caster's house!
        spawnBurst(
          actorYard[0],
          actorYard[1],
          16,
          ['#BAE6FD', '#38BDF8', '#FFFFFF'],
          'shard',
          95,
          230,
          6,
          12,
          760,
          160
        );
      }
    }

    const startMs = performance.now();
    let prevMs = startMs;
    let rafId = 0;

    const renderFrame = (nowMs: number) => {
      const elapsed = reducedMotion ? durationMs * 0.55 : nowMs - startMs;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - prevMs) / 1000));
      prevMs = nowMs;
      const t = clamp01(elapsed / durationMs);

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

      // ---------------------------------------------------------------
      // 1. PLAYER HOUSE ORIGIN ILLUMINATION
      // ---------------------------------------------------------------
      if (isRangedCast) {
        drawPlayerHouseInitiation(ctx, fx.actorColor, t, 'launch');
        drawHousePowerEmblem(ctx, fx, actorYard[0], actorYard[1], actorPalette, t);
      } else if (isSelfBuff) {
        drawPlayerHouseInitiation(ctx, fx.actorColor, t, 'buff');
      } else if (fx.powerId === 'mystery_pickup') {
        const houseArriveT = clamp01((t - 0.62) / 0.38);
        if (houseArriveT > 0) {
          drawPlayerHouseInitiation(ctx, fx.actorColor, houseArriveT, 'pickup');
        }
      }

      // ---------------------------------------------------------------
      // 2. POWER-SPECIFIC 60FPS CHOREOGRAPHY
      // ---------------------------------------------------------------
      const flightT = clamp01((t - 0.16) / 0.36); // 0.16 -> 0.52 (smooth flight)
      const easedFlight = easeInOutCubic(flightT);
      const impactT = clamp01((t - 0.5) / 0.5); // 0.50 -> 1.00 (explosive impact & fade)

      // 2A. ORBITAL STRIKE — Rocket launches from Player House -> Target Reticle -> Explosion
      if (fx.powerId === 'instant_kill' && anchorTrack) {
        const ctrl = getArcControl(actorYard, anchorTrack, 95);

        // Locking targeting crosshair + orbital sightline beam on victim tile BEFORE rocket arrives
        if (t < 0.6) {
          const lockAlpha = clamp01(t / 0.15) * clamp01((0.6 - t) / 0.12);
          const lockR = 32 - easeOutCubic(clamp01(t / 0.45)) * 10;
          ctx.save();
          ctx.globalAlpha = lockAlpha * 0.55;
          const beamGrad = ctx.createLinearGradient(anchorTrack[0], 0, anchorTrack[0], anchorTrack[1]);
          beamGrad.addColorStop(0, 'rgba(244,63,94,0)');
          beamGrad.addColorStop(1, actorPalette.primary);
          ctx.strokeStyle = beamGrad;
          ctx.lineWidth = 4 + Math.sin(t * 42) * 1.5;
          ctx.beginPath();
          ctx.moveTo(anchorTrack[0], 0);
          ctx.lineTo(anchorTrack[0], anchorTrack[1]);
          ctx.stroke();
          ctx.restore();
          drawTargetReticle(ctx, anchorTrack[0], anchorTrack[1], lockR, t * 5.2, actorPalette.primary, lockAlpha);
        }

        // Rocket in flight
        if (flightT > 0 && t < 0.56) {
          const head = evalQuad(actorYard, ctrl, anchorTrack, easedFlight);
          const angle = evalQuadTangent(actorYard, ctrl, anchorTrack, easedFlight);
          drawEnergyRibbon(ctx, actorYard, ctrl, anchorTrack, Math.max(0, easedFlight - 0.42), easedFlight, actorPalette, 0.95, '#FEF08A');

          if (nowMs - lastTrailEmit > 22 && flightT < 0.96) {
            lastTrailEmit = nowMs;
            spawnTrail(head[0], head[1], '#FEF08A', 'spark', 4.5);
            spawnTrail(head[0], head[1], actorPalette.bright, 'smoke', 7);
          }

          ctx.save();
          ctx.translate(head[0], head[1]);
          ctx.rotate(angle);
          const sc = 1 + Math.sin(flightT * Math.PI) * 0.25;
          ctx.scale(sc, sc);
          drawRocket(ctx, actorPalette, 0.7 + Math.sin(nowMs * 0.04) * 0.35);
          ctx.restore();
        }

        // Impact Explosion (upgraded with blinding flash core, shards, & dual shockwaves)
        if (impactT > 0) {
          if (!impacted) {
            impacted = true;
            spawnBurst(anchorTrack[0], anchorTrack[1], 32, [actorPalette.primary, '#FACC15', '#FFFFFF', '#F97316'], 'spark', 85, 280, 4, 9.5, 700);
            spawnBurst(anchorTrack[0], anchorTrack[1], 12, [actorPalette.bright, '#FEF08A'], 'smoke', 35, 115, 10, 18, 640);
            spawnBurst(anchorTrack[0], anchorTrack[1], 10, ['#FEF08A', actorPalette.primary, '#FFFFFF'], 'shard', 95, 220, 5, 9, 580, 180);
          }
          const boomFade = clamp01((1 - impactT) / 0.42);
          const ringR = 14 + easeOutCubic(impactT) * 68;
          ctx.save();
          // Brief white-hot flash disk
          if (impactT < 0.24) {
            const flashAlpha = 1 - impactT / 0.24;
            ctx.globalAlpha = flashAlpha * 0.85;
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(anchorTrack[0], anchorTrack[1], 16 + impactT * 120, 0, Math.PI * 2);
            ctx.fill();
          }
          // Dual concentric shockwaves
          ctx.globalAlpha = (1 - impactT) * 0.92;
          ctx.strokeStyle = actorPalette.primary;
          ctx.lineWidth = (1 - impactT) * 9 + 2;
          ctx.beginPath();
          ctx.arc(anchorTrack[0], anchorTrack[1], ringR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = (1 - impactT) * 0.7;
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = (1 - impactT) * 5 + 1;
          ctx.beginPath();
          ctx.arc(anchorTrack[0], anchorTrack[1], ringR * 0.68, 0, Math.PI * 2);
          ctx.stroke();

          ctx.translate(anchorTrack[0], anchorTrack[1]);
          const starScale = easeOutBack(clamp01(impactT / 0.28)) * (1 - impactT * 0.22);
          ctx.scale(starScale, starScale);
          ctx.globalAlpha = boomFade;
          drawStarPolygon(ctx, 0, 0, 42, 19, 10, impactT * 1.4);
          ctx.fillStyle = actorPalette.primary;
          ctx.fill();
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 3.4;
          ctx.stroke();

          drawStarPolygon(ctx, 0, 0, 25, 11, 10, -impactT * 1.1);
          ctx.fillStyle = '#FEF08A';
          ctx.fill();
          ctx.restore();
        }
      }

      // 2B. CLUSTER GRENADE — 3D Lobbed Lit Bomb -> Multi-Tile Explosion
      if (fx.powerId === 'cluster_grenade' && anchorTrack) {
        const ctrl = getArcControl(actorYard, anchorTrack, 120);

        // Pulsing danger blast zone ring on landing tiles during flight
        if (t < 0.56) {
          const warnAlpha = clamp01(t / 0.14) * clamp01((0.56 - t) / 0.1) * (0.65 + 0.35 * Math.sin(t * 28));
          ctx.save();
          ctx.globalAlpha = warnAlpha;
          ctx.fillStyle = `rgba(${actorPalette.rgb}, 0.18)`;
          ctx.strokeStyle = actorPalette.primary;
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(anchorTrack[0], anchorTrack[1], 56, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Tumbling Bomb in parabolic flight + ground shadow
        if (flightT > 0 && t < 0.54) {
          const head = evalQuad(actorYard, ctrl, anchorTrack, easedFlight);
          const groundX = actorYard[0] + (anchorTrack[0] - actorYard[0]) * easedFlight;
          const groundY = actorYard[1] + (anchorTrack[1] - actorYard[1]) * easedFlight;
          const heightFactor = Math.sin(flightT * Math.PI);

          drawEnergyRibbon(ctx, actorYard, ctrl, anchorTrack, Math.max(0, easedFlight - 0.36), easedFlight, actorPalette, 0.72, '#FEF08A', 0.72);

          // Ground shadow tracking below lobbed bomb
          ctx.save();
          ctx.fillStyle = `rgba(15, 23, 42, ${(0.28 - heightFactor * 0.12).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(groundX, groundY + 8, 15 - heightFactor * 5, 6 - heightFactor * 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (nowMs - lastTrailEmit > 24) {
            lastTrailEmit = nowMs;
            spawnTrail(head[0], head[1] - 12, '#FEF08A', 'spark', 4);
          }

          ctx.save();
          ctx.translate(head[0], head[1]);
          ctx.rotate(flightT * Math.PI * 3.4);
          const bombScale = 0.95 + heightFactor * 0.5;
          ctx.scale(bombScale, bombScale);
          drawLitBomb(ctx, actorPalette, t);
          ctx.restore();
        }

        // Multi-tile Blast Impact
        if (impactT > 0) {
          if (!impacted) {
            impacted = true;
            spawnBurst(anchorTrack[0], anchorTrack[1], 36, ['#F97316', '#FACC15', actorPalette.primary, '#FFFFFF'], 'spark', 95, 290, 4, 10, 720);
            spawnBurst(anchorTrack[0], anchorTrack[1], 14, ['#FB923C', '#FEF08A'], 'smoke', 40, 145, 12, 22, 660);
            spawnBurst(anchorTrack[0], anchorTrack[1], 12, ['#F97316', '#FDE047', '#334155'], 'shard', 90, 240, 5, 10, 620, 210);
            targetPts.slice(1).forEach(([px, py]) => {
              spawnBurst(px, py, 12, [actorPalette.primary, '#FACC15', '#FFFFFF'], 'spark', 45, 140, 3.5, 7, 540);
            });
          }

          const fade = clamp01((1 - impactT) / 0.42);
          // Dual blast radius rings
          ctx.save();
          ctx.globalAlpha = (1 - impactT) * 0.88;
          ctx.strokeStyle = actorPalette.primary;
          ctx.lineWidth = (1 - impactT) * 10 + 2;
          ctx.beginPath();
          ctx.arc(anchorTrack[0], anchorTrack[1], 18 + easeOutCubic(impactT) * 74, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = (1 - impactT) * 0.72;
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = (1 - impactT) * 5 + 1.5;
          ctx.beginPath();
          ctx.arc(anchorTrack[0], anchorTrack[1], 10 + easeOutCubic(impactT) * 52, 0, Math.PI * 2);
          ctx.stroke();

          // Secondary tile blasts
          targetPts.slice(1).forEach(([px, py]) => {
            ctx.save();
            ctx.translate(px, py);
            const sc = easeOutBack(clamp01(impactT / 0.3));
            ctx.scale(sc, sc);
            ctx.globalAlpha = fade;
            drawStarPolygon(ctx, 0, 0, 23, 10, 7, impactT * 1.5);
            ctx.fillStyle = actorPalette.primary;
            ctx.fill();
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = 2.6;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, 7, 0, Math.PI * 2);
            ctx.fillStyle = '#FEF08A';
            ctx.fill();
            ctx.restore();
          });

          // Main comic explosion starburst
          ctx.save();
          ctx.translate(anchorTrack[0], anchorTrack[1]);
          const sc = easeOutBack(clamp01(impactT / 0.25));
          ctx.scale(sc, sc);
          ctx.globalAlpha = fade;
          drawStarPolygon(ctx, 0, 0, 44, 20, 9, impactT);
          ctx.fillStyle = '#F97316';
          ctx.fill();
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 3.5;
          ctx.stroke();

          drawStarPolygon(ctx, 0, 0, 27, 12, 9, -impactT * 1.4);
          ctx.fillStyle = '#FACC15';
          ctx.fill();
          ctx.restore();
          ctx.restore();
        }
      }

      // 2C. SKY LIGHTNING & SUDDEN DEATH STORM — Electric Arc from House -> Storm Clouds -> Forked Bolts
      if (fx.powerId === 'lightning_strike' || fx.powerId === 'storm_strike') {
        const isPlayerCast = fx.powerId === 'lightning_strike';
        const flickerSeed = Math.floor(nowMs / 48);

        targetPts.forEach(([tx, ty], idx) => {
          const cloudY = Math.max(34, ty - 92);

          // 1. Crackling actor-colored electric tether from House -> Storm Cloud
          if (isPlayerCast && t > 0.1 && t < 0.72) {
            const arcProg = easeOutCubic(clamp01((t - 0.1) / 0.28));
            const ex = actorYard[0] + (tx - actorYard[0]) * arcProg;
            const ey = actorYard[1] + (cloudY - actorYard[1]) * arcProg;
            const arcAlpha = clamp01((0.72 - t) / 0.18);
            drawJaggedLightning(
              ctx,
              actorYard[0],
              actorYard[1],
              ex,
              ey,
              flickerSeed + idx * 17,
              actorPalette.primary,
              '#FEF08A',
              5.2,
              arcAlpha,
              18
            );
          }

          // 2. Storm cloud materializing above target tile
          const cloudT = isPlayerCast ? clamp01((t - 0.24) / 0.2) : clamp01(t / 0.18);
          const cloudFade = clamp01((1 - t) / 0.22);
          if (cloudT > 0 && cloudFade > 0.01) {
            ctx.save();
            ctx.globalAlpha = cloudFade;
            drawThunderCloud(ctx, tx, cloudY, isPlayerCast ? actorPalette : null, easeOutBack(cloudT));
            ctx.restore();
          }

          // 3. Blazing forked lightning bolt slamming down onto target tile!
          const strikeStart = isPlayerCast ? 0.42 : 0.22;
          const strikeT = clamp01((t - strikeStart) / 0.58);
          if (strikeT > 0) {
            if (!impacted && idx === 0) {
              impacted = true;
              targetPts.forEach(([px, py]) => {
                spawnBurst(
                  px,
                  py,
                  22,
                  [isPlayerCast ? actorPalette.primary : '#FACC15', '#FEF08A', '#FFFFFF'],
                  'spark',
                  75,
                  230,
                  3.5,
                  8,
                  620
                );
              });
            }

            const boltFlicker = strikeT < 0.55 ? (Math.floor(nowMs / 55) % 2 === 0 ? 1 : 0.65) : clamp01((1 - strikeT) / 0.45);
            drawJaggedLightning(
              ctx,
              tx,
              cloudY + 10,
              tx,
              ty,
              flickerSeed + 99 + idx * 31,
              '#FACC15',
              '#FFFFFF',
              8,
              boltFlicker,
              16
            );
            // Branching side forks for higher voltage realism
            drawJaggedLightning(
              ctx,
              tx,
              cloudY + (ty - cloudY) * 0.48,
              tx + (idx % 2 === 0 ? 28 : -28),
              ty - 8,
              flickerSeed + 173 + idx * 19,
              '#38BDF8',
              '#FFFFFF',
              3.5,
              boltFlicker * 0.72,
              10
            );

            // Expanding impact shockwave in caster's color
            ctx.save();
            ctx.globalAlpha = (1 - strikeT) * 0.9;
            ctx.strokeStyle = isPlayerCast ? actorPalette.primary : '#F59E0B';
            ctx.lineWidth = (1 - strikeT) * 8 + 2;
            ctx.beginPath();
            ctx.arc(tx, ty, 12 + easeOutCubic(strikeT) * 48, 0, Math.PI * 2);
            ctx.stroke();

            ctx.translate(tx, ty);
            ctx.scale(easeOutBack(clamp01(strikeT / 0.22)), easeOutBack(clamp01(strikeT / 0.22)));
            ctx.globalAlpha = clamp01((1 - strikeT) / 0.4);
            drawStarPolygon(ctx, 0, 0, 28, 12, 8, strikeT * 1.8);
            ctx.fillStyle = isPlayerCast ? actorPalette.primary : '#FACC15';
            ctx.fill();
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = 2.8;
            ctx.stroke();
            ctx.restore();
          }
        });
      }

      // 2D. SHOCKWAVE -5 (KNOCKBACK) — Whirling Boomerang from House -> Victim -> Kinetic Pushback
      if (fx.powerId === 'knockback_5' && anchorTrack) {
        const destTrack = targetPts[1] || null;
        const ctrl = getArcControl(actorYard, anchorTrack, 76);

        if (flightT > 0 && t < 0.54) {
          const head = evalQuad(actorYard, ctrl, anchorTrack, easedFlight);
          drawEnergyRibbon(ctx, actorYard, ctrl, anchorTrack, Math.max(0, easedFlight - 0.38), easedFlight, actorPalette, 0.9, '#FEF08A');
          if (nowMs - lastTrailEmit > 24) {
            lastTrailEmit = nowMs;
            spawnTrail(head[0], head[1], actorPalette.bright, 'spark', 4.5);
          }
          ctx.save();
          ctx.translate(head[0], head[1]);
          ctx.rotate(flightT * Math.PI * 7);
          drawBoomerang(ctx, actorPalette);
          ctx.restore();
        }

        if (impactT > 0) {
          if (!impacted) {
            impacted = true;
            spawnBurst(anchorTrack[0], anchorTrack[1], 22, [actorPalette.primary, '#FEF08A', '#FFFFFF'], 'spark', 65, 200, 4, 8, 560);
            if (destTrack) {
              spawnBurst(destTrack[0], destTrack[1], 14, [actorPalette.bright, actorPalette.primary, '#FFFFFF'], 'star', 45, 130, 4, 7, 520);
            }
          }

          // Visible kinetic shove wave pushing from old tile -> destination tile
          if (destTrack) {
            const pushProg = easeOutCubic(clamp01(impactT / 0.5));
            const pushFade = clamp01((1 - impactT) / 0.42);
            const pushCtrl = getArcControl(anchorTrack, destTrack, 24);
            drawEnergyRibbon(ctx, anchorTrack, pushCtrl, destTrack, 0, pushProg, actorPalette, pushFade, '#FEF08A', 1.15);

            // 3 glowing kinetic push chevrons along the knockback path
            const angle = Math.atan2(destTrack[1] - anchorTrack[1], destTrack[0] - anchorTrack[0]);
            for (let i = 0; i < 3; i++) {
              const ct = clamp01(pushProg - i * 0.14);
              const px = anchorTrack[0] + (destTrack[0] - anchorTrack[0]) * ct;
              const py = anchorTrack[1] + (destTrack[1] - anchorTrack[1]) * ct;
              ctx.save();
              ctx.translate(px, py);
              ctx.rotate(angle);
              ctx.globalAlpha = pushFade * (1 - i * 0.22);
              ctx.strokeStyle = '#FFFFFF';
              ctx.lineWidth = 4.5;
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';
              ctx.beginPath();
              ctx.moveTo(-8, -12);
              ctx.lineTo(6, 0);
              ctx.lineTo(-8, 12);
              ctx.stroke();
              ctx.restore();
            }

            // Destination landing ring
            ctx.save();
            ctx.globalAlpha = pushFade;
            ctx.strokeStyle = actorPalette.primary;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(destTrack[0], destTrack[1], 14 + pushProg * 16, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Impact boom ring at hit tile
          ctx.save();
          ctx.globalAlpha = (1 - impactT) * 0.9;
          ctx.strokeStyle = actorPalette.primary;
          ctx.lineWidth = (1 - impactT) * 8 + 2;
          ctx.beginPath();
          ctx.arc(anchorTrack[0], anchorTrack[1], 14 + easeOutCubic(impactT) * 44, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2E. BARRICADE WALL — Colored Bricks catapult from House -> Slam onto Tile with Dust
      if (fx.powerId === 'blocker_wall' && anchorTrack) {
        const ctrl = getArcControl(actorYard, anchorTrack, 92);

        if (flightT > 0 && t < 0.54) {
          const head = evalQuad(actorYard, ctrl, anchorTrack, easedFlight);
          drawEnergyRibbon(ctx, actorYard, ctrl, anchorTrack, Math.max(0, easedFlight - 0.35), easedFlight, actorPalette, 0.85, '#FFFFFF', 0.85);
          ctx.save();
          ctx.translate(head[0], head[1]);
          ctx.rotate(flightT * Math.PI * 2);
          drawBrickWall(ctx, actorPalette, 0.85 + Math.sin(flightT * Math.PI) * 0.35);
          ctx.restore();
        }

        if (impactT > 0) {
          if (!impacted) {
            impacted = true;
            spawnBurst(anchorTrack[0], anchorTrack[1], 14, ['#E2E8F0', '#FFFFFF', actorPalette.bright], 'smoke', 40, 130, 8, 16, 620);
            spawnBurst(anchorTrack[0], anchorTrack[1], 18, [actorPalette.primary, '#FEF08A', '#FFFFFF'], 'spark', 60, 180, 3.5, 7, 560);
          }
          const slamY = anchorTrack[1] - (1 - easeOutCubic(clamp01(impactT / 0.22))) * 22;
          const fade = clamp01((1 - impactT) / 0.38);

          ctx.save();
          ctx.globalAlpha = (1 - impactT) * 0.85;
          ctx.strokeStyle = actorPalette.primary;
          ctx.lineWidth = (1 - impactT) * 8 + 2;
          ctx.beginPath();
          ctx.arc(anchorTrack[0], anchorTrack[1], 14 + easeOutCubic(impactT) * 44, 0, Math.PI * 2);
          ctx.stroke();

          ctx.translate(anchorTrack[0], slamY);
          const squash = impactT < 0.25 ? 1.15 : 1;
          ctx.scale(squash, 2 - squash);
          ctx.globalAlpha = fade;
          drawBrickWall(ctx, actorPalette, 1.08);
          ctx.restore();
        }
      }

      // 2F. CRYO FREEZE — 3 Frost Comets shoot from Caster's House -> ONLY the 3 Opponent Houses Freeze!
      if (fx.powerId === 'freeze_all') {
        const rivals = ALL_PLAYER_COLORS.filter((c) => c !== fx.actorColor);
        rivals.forEach((rivalColor, idx) => {
          const rRect = YARD_RECTS[rivalColor];
          const targetPt: [number, number] = [rRect.cx, rRect.cy];
          const ctrl = getArcControl(actorYard, targetPt, 55);
          const localFlight = clamp01((t - 0.14 - idx * 0.04) / 0.34);
          const eased = easeInOutCubic(localFlight);
          const localImpact = clamp01((t - 0.46 - idx * 0.04) / 0.54);

          if (localFlight > 0 && localImpact < 0.15) {
            const head = evalQuad(actorYard, ctrl, targetPt, eased);
            drawEnergyRibbon(ctx, actorYard, ctrl, targetPt, Math.max(0, eased - 0.45), eased, actorPalette, 0.92, '#E0F2FE', 0.95);
            if (nowMs - lastTrailEmit > 26) {
              lastTrailEmit = nowMs;
              spawnTrail(head[0], head[1], '#BAE6FD', 'ice', 5.5);
            }
            drawSnowflakeCrystal(ctx, head[0], head[1], 16, localFlight * 6, 1);
          }

          if (localImpact > 0) {
            if (!impacted && idx === 0) {
              impacted = true;
              rivals.forEach((rc) => {
                const rr = YARD_RECTS[rc];
                spawnBurst(rr.cx, rr.cy, 20, ['#E0F2FE', '#38BDF8', '#FFFFFF', '#7DD3FC'], 'ice', 60, 195, 5, 11, 700);
              });
            }
            const iceFade = clamp01((1 - localImpact) / 0.38);
            const iceAppear = easeOutCubic(clamp01(localImpact / 0.2));

            // Frosted crystalline ice overlay strictly on opponent houses
            ctx.save();
            ctx.globalAlpha = iceFade * iceAppear;
            drawRoundedRectPath(ctx, rRect.x + 4, rRect.y + 4, YARD_SIZE - 8, YARD_SIZE - 8, 12);
            ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
            ctx.fill();
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 6.5;
            ctx.stroke();

            // Geometric radiating ice crack lines inside frozen house
            ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
            ctx.lineWidth = 2.6;
            for (let k = 0; k < 6; k++) {
              const a = (Math.PI / 3) * k + 0.3;
              const reach = 95 * iceAppear;
              ctx.beginPath();
              ctx.moveTo(rRect.cx, rRect.cy);
              ctx.lineTo(rRect.cx + Math.cos(a) * reach, rRect.cy + Math.sin(a) * reach);
              ctx.stroke();
            }
            ctx.restore();

            drawSnowflakeCrystal(
              ctx,
              rRect.cx,
              rRect.cy,
              32 * easeOutBack(clamp01(localImpact / 0.25)),
              localImpact * 1.4,
              iceFade
            );
          }
        });
      }

      // 2G. UNO REVERSE — Comet from House -> Center -> Giant Board-Wide Spinning Direction Ring
      if (fx.powerId === 'reverse_turn') {
        const center: [number, number] = [300, 300];
        const ctrl = getArcControl(actorYard, center, 44);
        const isCCW = Boolean(fx.outcomeTag && (fx.outcomeTag.includes('CCW') || fx.outcomeTag.includes('↺')));
        const dir = isCCW ? -1 : 1;

        if (flightT > 0 && t < 0.54) {
          const head = evalQuad(actorYard, ctrl, center, easedFlight);
          drawEnergyRibbon(ctx, actorYard, ctrl, center, Math.max(0, easedFlight - 0.45), easedFlight, actorPalette, 0.95, '#FFFFFF');
          ctx.save();
          ctx.translate(head[0], head[1]);
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.fillStyle = actorPalette.primary;
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.restore();
        }

        if (impactT > 0) {
          if (!impacted) {
            impacted = true;
            spawnBurst(300, 300, 26, [actorPalette.primary, actorPalette.bright, '#A855F7', '#FFFFFF'], 'star', 80, 240, 4.5, 9, 680);
          }
          const fade = clamp01((1 - impactT) / 0.38);
          const spin = dir * easeOutCubic(impactT) * Math.PI * 2.2;
          const sweepR = 54 + easeOutCubic(clamp01(impactT / 0.45)) * 96;

          ctx.save();
          ctx.translate(300, 300);
          ctx.rotate(spin);
          ctx.globalAlpha = fade;

          // Giant sweeping direction ring with 2 bold curved arrows showing the new turn direction!
          for (let i = 0; i < 2; i++) {
            ctx.save();
            ctx.rotate(i * Math.PI);
            // Outer glow arc
            ctx.strokeStyle = actorPalette.bright;
            ctx.lineWidth = 18;
            ctx.lineCap = 'round';
            ctx.globalAlpha = fade * 0.38;
            ctx.beginPath();
            ctx.arc(0, 0, sweepR, -0.35, 1.85);
            ctx.stroke();

            // Crisp player-colored arrow body
            ctx.globalAlpha = fade;
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = 13;
            ctx.beginPath();
            ctx.arc(0, 0, sweepR, -0.35, 1.85);
            ctx.stroke();

            ctx.strokeStyle = actorPalette.primary;
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.arc(0, 0, sweepR, -0.35, 1.85);
            ctx.stroke();

            // Arrowhead pointing in exact turn direction
            const headAngle = dir > 0 ? 1.95 : -0.45;
            const ax = Math.cos(headAngle) * sweepR;
            const ay = Math.sin(headAngle) * sweepR;
            ctx.save();
            ctx.translate(ax, ay);
            ctx.rotate(headAngle + (dir > 0 ? Math.PI / 2 : -Math.PI / 2));
            ctx.beginPath();
            ctx.moveTo(18, 0);
            ctx.lineTo(-10, -14);
            ctx.lineTo(-6, 0);
            ctx.lineTo(-10, 14);
            ctx.closePath();
            ctx.fillStyle = '#FEF08A';
            ctx.fill();
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = 3;
            ctx.lineJoin = 'round';
            ctx.stroke();
            ctx.restore();

            ctx.restore();
          }

          // Center medallion
          ctx.beginPath();
          ctx.arc(0, 0, 28 * easeOutBack(clamp01(impactT / 0.25)), 0, Math.PI * 2);
          ctx.fillStyle = actorPalette.primary;
          ctx.fill();
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 3.5;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2H. QUANTUM SWAP — Twin Beams from House -> Two Spinning Portals -> Visible Cross-Swap Orbs!
      if (fx.powerId === 'pin_swap' && targetPts.length >= 2) {
        const p1 = targetPts[0];
        const p2 = targetPts[1];
        const c1 = getArcControl(actorYard, p1, 56);
        const c2 = getArcControl(actorYard, p2, 56);

        // Phase 1: Twin tractor beams lock onto both pins
        if (flightT > 0 && t < 0.62) {
          const beamAlpha = clamp01((0.62 - t) / 0.16);
          drawEnergyRibbon(ctx, actorYard, c1, p1, Math.max(0, easedFlight - 0.55), easedFlight, actorPalette, beamAlpha, '#F5D0FE');
          drawEnergyRibbon(ctx, actorYard, c2, p2, Math.max(0, easedFlight - 0.55), easedFlight, actorPalette, beamAlpha, '#F5D0FE');
        }

        // Phase 2: Portals open & two luminous orbs visibly cross-fly between p1 <-> p2!
        if (impactT > 0) {
          if (!impacted) {
            impacted = true;
            spawnBurst(p1[0], p1[1], 18, [actorPalette.primary, '#D946EF', '#FEF08A'], 'star', 55, 160, 4, 8, 620);
            spawnBurst(p2[0], p2[1], 18, [targetPalette.primary, '#D946EF', '#FEF08A'], 'star', 55, 160, 4, 8, 620);
          }

          const swapFade = clamp01((1 - impactT) / 0.35);
          const swapProg = easeInOutCubic(clamp01(impactT / 0.62));

          // Opposing curved swap paths
          const dx = p2[0] - p1[0];
          const dy = p2[1] - p1[1];
          const dist = Math.hypot(dx, dy) || 1;
          const nx = -dy / dist;
          const ny = dx / dist;
          const lift = Math.min(72, dist * 0.36);
          const midX = (p1[0] + p2[0]) / 2;
          const midY = (p1[1] + p2[1]) / 2;
          const arcA: [number, number] = [midX + nx * lift, midY + ny * lift];
          const arcB: [number, number] = [midX - nx * lift, midY - ny * lift];

          drawEnergyRibbon(ctx, p1, arcA, p2, Math.max(0, swapProg - 0.45), swapProg, actorPalette, swapFade, '#FFFFFF', 0.9);
          drawEnergyRibbon(ctx, p2, arcB, p1, Math.max(0, swapProg - 0.45), swapProg, targetPalette, swapFade, '#FFFFFF', 0.9);

          // Two glowing cross-flying swap orbs with live stardust trails
          const orbA = evalQuad(p1, arcA, p2, swapProg);
          const orbB = evalQuad(p2, arcB, p1, swapProg);
          if (nowMs - lastTrailEmit > 26 && swapProg < 0.96) {
            lastTrailEmit = nowMs;
            spawnTrail(orbA[0], orbA[1], actorPalette.bright, 'star', 5.5);
            spawnTrail(orbB[0], orbB[1], targetPalette.bright, 'star', 5.5);
          }
          [
            { pos: orbA, pal: actorPalette },
            { pos: orbB, pal: targetPalette },
          ].forEach(({ pos, pal }) => {
            ctx.save();
            ctx.globalAlpha = swapFade;
            ctx.beginPath();
            ctx.arc(pos[0], pos[1], 13.5, 0, Math.PI * 2);
            ctx.fillStyle = pal.primary;
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 3.2;
            ctx.stroke();
            ctx.restore();
          });

          // Spinning vortex portals at both swapped tiles
          [p1, p2].forEach(([px, py]) => {
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(impactT * 6);
            ctx.globalAlpha = swapFade;
            ctx.strokeStyle = '#D946EF';
            ctx.lineWidth = 4.5;
            ctx.setLineDash([10, 6]);
            ctx.beginPath();
            ctx.arc(0, 0, 26, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          });
        }
      }

      // 2I. SELF-BUFFS — Full Cinematic Power-Up Showcase Right Inside Caster's House
      if (fx.powerId === 'iron_shield') {
        const fade = clamp01((1 - t) / 0.28);
        const domeR = 44 + easeOutCubic(clamp01(t / 0.45)) * 58;
        ctx.save();
        ctx.translate(actorYard[0], actorYard[1]);
        ctx.globalAlpha = fade;

        // Expanding Hexagonal Shield Dome
        drawHexagon(ctx, 0, 0, domeR, t * 0.5);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.fill();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 5;
        ctx.stroke();

        // 4 Orbiting Cyan Shield Plates locking inward
        const orbitR = 76 * (1 - easeOutCubic(clamp01(t / 0.55))) + 38;
        for (let i = 0; i < 4; i++) {
          const a = t * 4.6 + (Math.PI / 2) * i;
          ctx.save();
          ctx.translate(Math.cos(a) * orbitR, Math.sin(a) * orbitR);
          drawHexagon(ctx, 0, 0, 12, a);
          ctx.fillStyle = '#BAE6FD';
          ctx.fill();
          ctx.strokeStyle = '#0284C7';
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
        }

        // Big Center Shield Crest
        drawShieldCrest(ctx, easeOutBack(clamp01(t / 0.28)) * 1.35, actorPalette.bright);
        ctx.restore();
      }

      if (fx.powerId === 'dodge_evade') {
        const fade = clamp01((1 - t) / 0.28);
        ctx.save();
        ctx.translate(actorYard[0], actorYard[1]);
        ctx.globalAlpha = fade;

        // 3 swirling phantom ghost afterimages orbiting the house
        for (let i = 0; i < 3; i++) {
          const a = t * 5.2 + (Math.PI * 2 * i) / 3;
          const r = 56 * Math.sin(clamp01(t * 1.4) * Math.PI * 0.65);
          ctx.save();
          ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
          drawGhostCrest(ctx, 0.8, 0.52);
          ctx.restore();
        }

        drawGhostCrest(ctx, easeOutBack(clamp01(t / 0.26)) * 1.32, 1);
        ctx.restore();
      }

      if (fx.powerId === 'cleanse_purge') {
        const fade = clamp01((1 - t) / 0.28);
        ctx.save();
        ctx.translate(actorYard[0], actorYard[1]);
        ctx.globalAlpha = fade;

        // Golden-emerald healing wave
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 7 * (1 - t * 0.6);
        ctx.beginPath();
        ctx.arc(0, 0, 20 + easeOutCubic(t) * 86, 0, Math.PI * 2);
        ctx.stroke();

        // Spinning radiant healing sunburst
        const sc = easeOutBack(clamp01(t / 0.28));
        ctx.scale(sc, sc);
        drawStarPolygon(ctx, 0, 0, 42, 16, 4, t * 2.2);
        ctx.fillStyle = '#FEF08A';
        ctx.fill();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 3.2;
        ctx.stroke();

        drawStarPolygon(ctx, 0, 0, 24, 9, 4, -t * 3 + Math.PI / 4);
        ctx.fillStyle = '#34D399';
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (fx.powerId === 'nitro_boost') {
        const fade = clamp01((1 - t) / 0.28);
        if (nowMs - lastTrailEmit > 28 && t < 0.72) {
          lastTrailEmit = nowMs;
          particles.push({
            x: actorYard[0] + (Math.random() - 0.5) * 90,
            y: actorYard[1] + 55,
            vx: (Math.random() - 0.5) * 28,
            vy: -140 - Math.random() * 140,
            size: 5 + Math.random() * 5,
            color: Math.random() > 0.45 ? '#FEF08A' : '#F97316',
            life: 0,
            maxLife: 460,
            drag: 0.96,
            gravity: -40,
            rot: 0,
            vrot: 6,
            kind: 'spark',
          });
        }

        ctx.save();
        ctx.translate(actorYard[0], actorYard[1]);
        ctx.globalAlpha = fade;

        // 3 Rising Golden Turbo Chevrons (▲ ▲ ▲) surging up across the house!
        for (let i = 0; i < 3; i++) {
          const ct = clamp01((t - i * 0.1) / 0.65);
          const cy = 54 - easeOutCubic(ct) * 116;
          ctx.save();
          ctx.translate(0, cy);
          ctx.globalAlpha = fade * Math.sin(ct * Math.PI);
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 11;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(-36, 12);
          ctx.lineTo(0, -14);
          ctx.lineTo(36, 12);
          ctx.stroke();

          ctx.strokeStyle = i % 2 === 0 ? '#FEF08A' : '#F97316';
          ctx.lineWidth = 6.5;
          ctx.stroke();
          ctx.restore();
        }

        // Roaring Nitro Fireball Core
        const fScale = easeOutBack(clamp01(t / 0.24)) * (1 + Math.sin(t * 24) * 0.06);
        ctx.scale(fScale, fScale);
        ctx.beginPath();
        ctx.moveTo(0, -38);
        ctx.bezierCurveTo(18, -18, 28, -2, 23, 15);
        ctx.bezierCurveTo(19, 28, 8, 34, 0, 34);
        ctx.bezierCurveTo(-13, 34, -26, 24, -24, 8);
        ctx.bezierCurveTo(-22, -5, -14, -15, -7, -20);
        ctx.bezierCurveTo(-9, -10, -4, -4, -2, -7);
        ctx.bezierCurveTo(-3, -19, -1, -29, 0, -38);
        ctx.closePath();
        ctx.fillStyle = '#F97316';
        ctx.fill();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.bezierCurveTo(10, -3, 13, 8, 11, 18);
        ctx.bezierCurveTo(8, 25, 3, 27, 0, 27);
        ctx.bezierCurveTo(-8, 27, -12, 21, -11, 11);
        ctx.bezierCurveTo(-10, 3, -4, -5, 0, -14);
        ctx.closePath();
        ctx.fillStyle = '#FEF08A';
        ctx.fill();
        ctx.restore();
      }

      // 2J. DEFENSE BLOCK — Attacker's Orb smashes into Defender's Shield & RICOCHETS away!
      if (fx.powerId === 'defense_block') {
        const hitPt = anchorTrack || targetYard;
        const isDodge = Boolean(fx.outcomeTag?.includes('DODGE'));
        const ctrl = getArcControl(actorYard, hitPt, 60);

        // Incoming attacker shot
        if (fx.actorColor !== fx.targetColor && flightT > 0 && t < 0.56) {
          const head = evalQuad(actorYard, ctrl, hitPt, easedFlight);
          drawEnergyRibbon(ctx, actorYard, ctrl, hitPt, Math.max(0, easedFlight - 0.4), easedFlight, actorPalette, 0.9, '#FFFFFF');
          ctx.save();
          ctx.beginPath();
          ctx.arc(head[0], head[1], 10, 0, Math.PI * 2);
          ctx.fillStyle = actorPalette.primary;
          ctx.fill();
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.restore();
        }

        // Ricochet bounce + Shield/Ghost deflection burst
        if (impactT > 0) {
          if (!impacted) {
            impacted = true;
            spawnBurst(
              hitPt[0],
              hitPt[1],
              24,
              isDodge ? ['#2DD4BF', '#99F6E4', '#FFFFFF'] : ['#38BDF8', '#BAE6FD', '#FFFFFF'],
              'spark',
              80,
              220,
              4,
              8,
              600
            );
          }

          const fade = clamp01((1 - impactT) / 0.4);
          // Ricocheting deflected orb bouncing off!
          const bounceAngle = Math.atan2(actorYard[1] - hitPt[1], actorYard[0] - hitPt[0]) + 0.85;
          const bounceDist = easeOutCubic(impactT) * 110;
          const bx = hitPt[0] + Math.cos(bounceAngle) * bounceDist;
          const by = hitPt[1] + Math.sin(bounceAngle) * bounceDist;
          ctx.save();
          ctx.globalAlpha = fade;
          ctx.strokeStyle = actorPalette.bright;
          ctx.lineWidth = 4;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.moveTo(hitPt[0], hitPt[1]);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.beginPath();
          ctx.arc(bx, by, 8, 0, Math.PI * 2);
          ctx.fillStyle = actorPalette.primary;
          ctx.fill();

          // Defender house brief protective border flash
          if (targetColor && targetColor !== fx.actorColor) {
            const dr = YARD_RECTS[targetColor];
            drawRoundedRectPath(ctx, dr.x + 5, dr.y + 5, YARD_SIZE - 10, YARD_SIZE - 10, 12);
            ctx.fillStyle = isDodge ? 'rgba(45, 212, 191, 0.2)' : 'rgba(56, 189, 248, 0.22)';
            ctx.fill();
            ctx.strokeStyle = isDodge ? '#0D9488' : '#0284C7';
            ctx.lineWidth = 6;
            ctx.stroke();
          }

          // Shield / Ghost deflection icon right on blocked tile
          ctx.translate(hitPt[0], hitPt[1]);
          if (isDodge) {
            drawGhostCrest(ctx, easeOutBack(clamp01(impactT / 0.25)) * 0.95, 1);
          } else {
            drawShieldCrest(ctx, easeOutBack(clamp01(impactT / 0.25)) * 1.05, targetPalette.bright);
          }
          ctx.restore();
        }
      }

      // 2K. MYSTERY CRATE PICKUP — 3-Beat Treasure Burst -> Power Emblem Reveal -> Curved Delivery into Collector's House!
      if (fx.powerId === 'mystery_pickup' && anchorTrack) {
        const acquiredPower = resolveAcquiredPowerId(fx.outcomeTag);
        const revealAnchor: [number, number] = [anchorTrack[0], Math.max(46, anchorTrack[1] - 32)];
        const ctrl = getArcControl(revealAnchor, actorYard, 78);

        // Beat 1 spawn: crate shatter + golden star burst + wooden/gold crate shards
        if (!impacted) {
          impacted = true;
          spawnBurst(
            anchorTrack[0],
            anchorTrack[1],
            22,
            ['#FACC15', '#FEF08A', '#FB923C', actorPalette.primary, '#FFFFFF'],
            'star',
            60,
            195,
            4.5,
            9.5,
            680
          );
          spawnBurst(
            anchorTrack[0],
            anchorTrack[1] - 4,
            10,
            ['#F59E0B', '#B45309', '#FDE047', '#FFFFFF'],
            'shard',
            75,
            180,
            5,
            10,
            640,
            260
          );
        }

        // Beat 1 (0 -> 0.30): Golden vortex + vertical treasure beam + rapid holographic reel flash
        const crateBurstFade = clamp01((0.36 - t) / 0.16);
        if (crateBurstFade > 0.01) {
          const ringR = 14 + easeOutCubic(clamp01(t / 0.32)) * 42;
          ctx.save();
          ctx.globalAlpha = crateBurstFade * 0.9;
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 4.5 * crateBurstFade;
          ctx.beginPath();
          ctx.arc(anchorTrack[0], anchorTrack[1], ringR, 0, Math.PI * 2);
          ctx.stroke();

          // Rising golden light pillar from the opened crate
          const pillarGrad = ctx.createLinearGradient(
            anchorTrack[0],
            anchorTrack[1] + 10,
            anchorTrack[0],
            revealAnchor[1] - 34
          );
          pillarGrad.addColorStop(0, 'rgba(250, 204, 21, 0.82)');
          pillarGrad.addColorStop(0.6, 'rgba(254, 240, 138, 0.42)');
          pillarGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = pillarGrad;
          ctx.beginPath();
          ctx.moveTo(anchorTrack[0] - 16, anchorTrack[1] + 6);
          ctx.lineTo(anchorTrack[0] + 16, anchorTrack[1] + 6);
          ctx.lineTo(anchorTrack[0] + 28, revealAnchor[1] - 30);
          ctx.lineTo(anchorTrack[0] - 28, revealAnchor[1] - 30);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Holographic 3-frame slot spin right above crate (t: 0.03 -> 0.23)
        if (t >= 0.03 && t < 0.23) {
          const spinIdx = Math.floor(((t - 0.03) / 0.2) * 5) % REEL_CYCLE_IDS.length;
          const previewId = REEL_CYCLE_IDS[spinIdx];
          const pop = easeOutBack(clamp01((t - 0.03) / 0.1));
          drawAcquiredPowerMedallion(
            ctx,
            previewId,
            revealAnchor[0],
            revealAnchor[1] - (1 - pop) * 14,
            0.78 * pop,
            0.88,
            actorPalette,
            t,
            true
          );
        }

        // Beat 2 (0.22 -> 0.66): Real Acquired Power Emblem Pops -> Swoops along Glowing Energy Ribbon to House!
        if (t >= 0.22 && t < 0.68) {
          const lockPop = easeOutBack(clamp01((t - 0.22) / 0.12));
          const zipT = clamp01((t - 0.34) / 0.32);
          const easedZip = easeInOutCubic(zipT);
          const pos = zipT > 0 ? evalQuad(revealAnchor, ctrl, actorYard, easedZip) : revealAnchor;

          if (zipT > 0) {
            drawEnergyRibbon(
              ctx,
              revealAnchor,
              ctrl,
              actorYard,
              Math.max(0, easedZip - 0.55),
              easedZip,
              actorPalette,
              0.96,
              '#FEF08A',
              1.15
            );
            if (nowMs - lastTrailEmit > 22 && zipT < 0.96) {
              lastTrailEmit = nowMs;
              spawnTrail(pos[0], pos[1], '#FEF08A', 'star', 6);
              spawnTrail(pos[0], pos[1], actorPalette.bright, 'spark', 4.5);
            }
          }

          const flyScale = zipT > 0 ? 1.08 + Math.sin(zipT * Math.PI) * 0.24 : 1.08 * lockPop;
          if (acquiredPower) {
            drawAcquiredPowerMedallion(
              ctx,
              acquiredPower,
              pos[0],
              pos[1],
              flyScale,
              1,
              actorPalette,
              t,
              false
            );
          } else {
            ctx.save();
            ctx.translate(pos[0], pos[1]);
            ctx.scale(flyScale, flyScale);
            drawStarPolygon(ctx, 0, 0, 22, 10, 5, t * 4);
            ctx.fillStyle = '#FACC15';
            ctx.fill();
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = 2.8;
            ctx.stroke();
            ctx.restore();
          }
        }

        // Beat 3 (0.64 -> 1.00): Arrival Burst inside Collector's House + Proud Medallion Flash!
        if (t >= 0.64) {
          if (!secondaryBurst) {
            secondaryBurst = true;
            spawnBurst(
              actorYard[0],
              actorYard[1],
              26,
              ['#FACC15', '#FEF08A', actorPalette.primary, actorPalette.bright, '#FFFFFF'],
              'star',
              65,
              215,
              5,
              10.5,
              740
            );
          }
          const arriveT = clamp01((t - 0.64) / 0.36);
          const settleFade = clamp01((1 - arriveT) / 0.28);
          const houseBounce = 1.05 + Math.sin(Math.min(1, arriveT * 2.2) * Math.PI) * 0.26;

          // Double celebratory shockwave rings inside the collector's house
          ctx.save();
          ctx.globalAlpha = (1 - arriveT) * 0.9;
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 5 * (1 - arriveT);
          ctx.beginPath();
          ctx.arc(actorYard[0], actorYard[1], 24 + easeOutCubic(arriveT) * 86, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 3 * (1 - arriveT);
          ctx.beginPath();
          ctx.arc(actorYard[0], actorYard[1], 14 + easeOutCubic(arriveT) * 60, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          if (acquiredPower && settleFade > 0.01) {
            drawAcquiredPowerMedallion(
              ctx,
              acquiredPower,
              actorYard[0],
              actorYard[1],
              houseBounce,
              settleFade,
              actorPalette,
              t,
              false
            );
          }
        }
      }

      // 2L. CHASE LEADER CROWNED — Golden Crown Burst + Royal Beam into Leader's House
      if (fx.powerId === 'leader_crown') {
        if (!impacted) {
          impacted = true;
          spawnBurst(300, 300, 28, ['#FACC15', '#FEF08A', '#F59E0B', '#FFFFFF'], 'star', 70, 220, 5, 10, 750);
        }
        const fade = clamp01((1 - t) / 0.3);
        if (targetColor) {
          const ctrl = getArcControl([300, 300], targetYard, 42);
          const beamP = easeOutCubic(clamp01((t - 0.12) / 0.42));
          drawEnergyRibbon(ctx, [300, 300], ctrl, targetYard, Math.max(0, beamP - 0.55), beamP, HOUSE_PALETTES.yellow, fade, '#FFFFFF', 1.1);
          drawPlayerHouseInitiation(ctx, targetColor, t, 'buff');
        }
        ctx.save();
        ctx.translate(300, 300);
        ctx.globalAlpha = fade;
        const sc = easeOutBack(clamp01(t / 0.24)) * 1.25;
        ctx.scale(sc, sc);
        ctx.beginPath();
        ctx.moveTo(-28, 16);
        ctx.lineTo(-24, -14);
        ctx.lineTo(-8, 0);
        ctx.lineTo(0, -22);
        ctx.lineTo(8, 0);
        ctx.lineTo(24, -14);
        ctx.lineTo(28, 16);
        ctx.closePath();
        ctx.fillStyle = '#FACC15';
        ctx.fill();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 3.4;
        ctx.lineJoin = 'round';
        ctx.stroke();
        drawRoundedRectPath(ctx, -28, 14, 56, 9, 4);
        ctx.fillStyle = '#F59E0B';
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 2M. LUCKY 6 — Radiant Golden 6-Die Slams into Caster's House with Twin Orbital Gold Rings!
      if (fx.powerId === 'lucky_six') {
        const fade = clamp01((1 - t) / 0.28);
        if (!impacted && t >= 0.24) {
          impacted = true;
          spawnBurst(
            actorYard[0],
            actorYard[1],
            32,
            ['#FEF08A', '#FACC15', '#F59E0B', '#FFFFFF'],
            'star',
            70,
            235,
            5,
            10.5,
            760
          );
        }
        if (nowMs - lastTrailEmit > 30 && t < 0.76) {
          lastTrailEmit = nowMs;
          spawnTrail(
            actorYard[0] + (Math.random() - 0.5) * 95,
            actorYard[1] + (Math.random() - 0.5) * 95,
            '#FEF08A',
            'star',
            5.5
          );
        }

        ctx.save();
        ctx.translate(actorYard[0], actorYard[1]);
        ctx.globalAlpha = fade;

        // Spinning golden sunburst halo
        ctx.save();
        ctx.rotate(t * 2.6);
        drawStarPolygon(ctx, 0, 0, 74 * easeOutCubic(clamp01(t / 0.32)), 36, 12, 0);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
        ctx.fill();
        ctx.restore();

        // Twin tilted golden orbital energy rings
        for (let rIdx = 0; rIdx < 2; rIdx++) {
          ctx.save();
          ctx.rotate(rIdx === 0 ? 0.42 + t * 1.4 : -0.42 - t * 1.4);
          ctx.scale(1, 0.42);
          ctx.strokeStyle = rIdx === 0 ? '#FACC15' : '#FEF08A';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(0, 0, 62 + easeOutCubic(t) * 28, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Expanding shockwaves on slam
        if (t >= 0.24) {
          const slamT = clamp01((t - 0.24) / 0.76);
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = (1 - slamT) * 7 + 1.5;
          ctx.globalAlpha = (1 - slamT) * 0.9;
          ctx.beginPath();
          ctx.arc(0, 0, 24 + easeOutCubic(slamT) * 92, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 3D Golden Lucky-6 Die dropping in & bouncing
        const dropT = clamp01(t / 0.28);
        const dropY = (1 - easeOutCubic(dropT)) * -76;
        const spinDie = (1 - easeOutCubic(dropT)) * Math.PI * 2.2;
        const bounceScale =
          t < 0.28
            ? 0.8 + dropT * 0.75
            : 1.48 + Math.sin(clamp01((t - 0.28) / 0.22) * Math.PI) * 0.22;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(0, dropY);
        ctx.rotate(spinDie);
        drawLuckySixDie(ctx, bounceScale, t);
        ctx.restore();

        ctx.restore();
      }

      // 2N. DON'T FOLLOW — Emerald Plasma Lance from House -> Pin Ignites Swirling Barrier Trail!
      if (fx.powerId === 'dont_follow' && anchorTrack) {
        const ctrl = getArcControl(actorYard, anchorTrack, 72);
        const emeraldPalette: HousePalette = {
          primary: '#10B981',
          bright: '#6EE7B7',
          deep: '#065F46',
          rgb: '16, 185, 129',
        };

        if (flightT > 0 && t < 0.56) {
          const head = evalQuad(actorYard, ctrl, anchorTrack, easedFlight);
          drawEnergyRibbon(
            ctx,
            actorYard,
            ctrl,
            anchorTrack,
            Math.max(0, easedFlight - 0.45),
            easedFlight,
            emeraldPalette,
            0.96,
            '#ECFDF5',
            1.05
          );
          if (nowMs - lastTrailEmit > 22) {
            lastTrailEmit = nowMs;
            spawnTrail(head[0], head[1], '#34D399', 'spark', 5);
            spawnTrail(head[0], head[1], '#A7F3D0', 'star', 5.5);
          }
          ctx.save();
          ctx.translate(head[0], head[1]);
          drawFlameTrailBarrier(ctx, t, 0.95);
          ctx.restore();
        }

        if (impactT > 0) {
          if (!impacted) {
            impacted = true;
            spawnBurst(
              anchorTrack[0],
              anchorTrack[1],
              26,
              ['#10B981', '#34D399', '#A7F3D0', '#FEF08A', '#FFFFFF'],
              'spark',
              60,
              210,
              4,
              8.5,
              680
            );
          }
          const fade = clamp01((1 - impactT) / 0.36);
          ctx.save();
          ctx.translate(anchorTrack[0], anchorTrack[1]);

          // Expanding blazing emerald hazard ring
          ctx.globalAlpha = (1 - impactT) * 0.92;
          ctx.strokeStyle = '#10B981';
          ctx.lineWidth = (1 - impactT) * 8 + 2;
          ctx.beginPath();
          ctx.arc(0, 0, 14 + easeOutCubic(impactT) * 52, 0, Math.PI * 2);
          ctx.stroke();

          // Orbiting emerald plasma barrier shields around guarded pin
          ctx.globalAlpha = fade;
          for (let i = 0; i < 4; i++) {
            const a = impactT * 5.2 + (Math.PI / 2) * i;
            const ox = Math.cos(a) * 28;
            const oy = Math.sin(a) * 28;
            ctx.beginPath();
            ctx.arc(ox, oy, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = '#34D399';
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }

          drawFlameTrailBarrier(ctx, impactT, easeOutBack(clamp01(impactT / 0.25)) * 1.15);
          ctx.restore();
        }
      }

      // 2O. LANDMINE DEPLOY — Metallic Proximity Mine Lobs to Tile & Arms with Crimson Radar Sweep!
      if (fx.powerId === 'landmine_trap' && anchorTrack) {
        const ctrl = getArcControl(actorYard, anchorTrack, 108);

        if (flightT > 0 && t < 0.54) {
          const head = evalQuad(actorYard, ctrl, anchorTrack, easedFlight);
          const groundX = actorYard[0] + (anchorTrack[0] - actorYard[0]) * easedFlight;
          const groundY = actorYard[1] + (anchorTrack[1] - actorYard[1]) * easedFlight;
          const liftH = Math.sin(flightT * Math.PI);

          drawEnergyRibbon(
            ctx,
            actorYard,
            ctrl,
            anchorTrack,
            Math.max(0, easedFlight - 0.38),
            easedFlight,
            actorPalette,
            0.78,
            '#FCA5A5',
            0.8
          );

          ctx.save();
          ctx.fillStyle = `rgba(15,23,42,${(0.28 - liftH * 0.1).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(groundX, groundY + 7, 14 - liftH * 4, 5.5 - liftH * 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          ctx.save();
          ctx.translate(head[0], head[1]);
          ctx.rotate(flightT * Math.PI * 3);
          drawLandmineDisc(ctx, actorPalette, t, 0.92 + liftH * 0.32);
          ctx.restore();
        }

        if (impactT > 0) {
          if (!impacted) {
            impacted = true;
            spawnBurst(
              anchorTrack[0],
              anchorTrack[1],
              16,
              ['#F43F5E', '#FB923C', '#FEF08A', '#FFFFFF'],
              'spark',
              50,
              155,
              3,
              6.5,
              520
            );
            spawnBurst(
              anchorTrack[0],
              anchorTrack[1],
              8,
              ['#CBD5E1', '#94A3B8'],
              'smoke',
              30,
              90,
              7,
              14,
              500
            );
          }

          const fade = clamp01((1 - impactT) / 0.36);
          ctx.save();
          ctx.translate(anchorTrack[0], anchorTrack[1]);

          // Pulsing red proximity radar sweep
          for (let r = 0; r < 2; r++) {
            const rt = clamp01((impactT - r * 0.18) / 0.72);
            if (rt > 0 && rt < 1) {
              ctx.globalAlpha = (1 - rt) * 0.85;
              ctx.strokeStyle = '#EF4444';
              ctx.lineWidth = 3.2;
              ctx.beginPath();
              ctx.arc(0, 0, 12 + easeOutCubic(rt) * 44, 0, Math.PI * 2);
              ctx.stroke();
            }
          }

          ctx.globalAlpha = fade;
          const squash = impactT < 0.22 ? 1.18 : 1;
          ctx.scale(squash, 2 - squash);
          drawLandmineDisc(ctx, actorPalette, t * 2, 1.05);
          ctx.restore();
        }
      }

      // 2P. LANDMINE DETONATE — Massive Multi-Stage Plasma Fireball, Shockwave & Shrapnel!
      if (fx.powerId === 'landmine_detonate' && anchorTrack) {
        if (!impacted && t >= 0.08) {
          impacted = true;
          spawnBurst(
            anchorTrack[0],
            anchorTrack[1],
            40,
            ['#EF4444', '#F97316', '#FACC15', '#FFFFFF'],
            'spark',
            100,
            320,
            4.5,
            11,
            820
          );
          spawnBurst(
            anchorTrack[0],
            anchorTrack[1],
            16,
            ['#475569', '#FB923C', '#FEF08A'],
            'smoke',
            45,
            165,
            13,
            26,
            840
          );
          spawnBurst(
            anchorTrack[0],
            anchorTrack[1],
            16,
            ['#334155', '#EF4444', '#FDE047', '#FFFFFF'],
            'shard',
            110,
            275,
            5.5,
            11,
            720,
            240
          );
        }

        const detT = clamp01((t - 0.08) / 0.92);
        const fade = clamp01((1 - detT) / 0.42);
        ctx.save();
        ctx.translate(anchorTrack[0], anchorTrack[1]);

        // Brief sensor warning flash (0 -> 0.12)
        if (t < 0.14) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
          ctx.beginPath();
          ctx.arc(0, 0, 28, 0, Math.PI * 2);
          ctx.fill();
          drawLandmineDisc(ctx, actorPalette, t * 8, 1.25);
        }

        if (detT > 0) {
          // Blinding core flash
          if (detT < 0.22) {
            ctx.globalAlpha = (1 - detT / 0.22) * 0.95;
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(0, 0, 22 + detT * 180, 0, Math.PI * 2);
            ctx.fill();
          }

          // Scorch crater ring
          ctx.globalAlpha = fade * 0.65;
          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.fill();

          // Dual expanding fire shockwaves
          ctx.globalAlpha = (1 - detT) * 0.95;
          ctx.strokeStyle = '#EF4444';
          ctx.lineWidth = (1 - detT) * 12 + 2;
          ctx.beginPath();
          ctx.arc(0, 0, 18 + easeOutCubic(detT) * 92, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = (1 - detT) * 0.85;
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = (1 - detT) * 7 + 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 12 + easeOutCubic(detT) * 64, 0, Math.PI * 2);
          ctx.stroke();

          // Multi-layered comic explosion starburst
          const starSc = easeOutBack(clamp01(detT / 0.24)) * (1 - detT * 0.2);
          ctx.scale(starSc, starSc);
          ctx.globalAlpha = fade;
          drawStarPolygon(ctx, 0, 0, 52, 22, 11, detT * 1.2);
          ctx.fillStyle = '#EA580C';
          ctx.fill();
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 3.8;
          ctx.stroke();

          drawStarPolygon(ctx, 0, 0, 32, 14, 11, -detT * 1.6);
          ctx.fillStyle = '#FACC15';
          ctx.fill();
        }
        ctx.restore();
      }

      // 2Q. WORMHOLE RIFT OPEN — Twin Singularity Beams Tear Open Linked Cosmic Portals!
      if (fx.powerId === 'wormhole_portal' && targetPts.length >= 2) {
        const pA = targetPts[0];
        const pB = targetPts[1];
        const cA = getArcControl(actorYard, pA, 62);
        const cB = getArcControl(actorYard, pB, 62);
        const cosmicPalette: HousePalette = {
          primary: '#8B5CF6',
          bright: '#C4B5FD',
          deep: '#4C1D95',
          rgb: '139, 92, 246',
        };

        if (flightT > 0 && t < 0.56) {
          const beamAlpha = clamp01((0.56 - t) / 0.14);
          drawEnergyRibbon(ctx, actorYard, cA, pA, Math.max(0, easedFlight - 0.5), easedFlight, cosmicPalette, beamAlpha, '#67E8F9', 1);
          drawEnergyRibbon(ctx, actorYard, cB, pB, Math.max(0, easedFlight - 0.5), easedFlight, cosmicPalette, beamAlpha, '#F0ABFC', 1);
        }

        if (impactT > 0) {
          if (!impacted) {
            impacted = true;
            spawnBurst(pA[0], pA[1], 22, ['#8B5CF6', '#22D3EE', '#E9D5FF', '#FFFFFF'], 'star', 55, 175, 4, 8.5, 700);
            spawnBurst(pB[0], pB[1], 22, ['#C084FC', '#22D3EE', '#F0ABFC', '#FFFFFF'], 'star', 55, 175, 4, 8.5, 700);
          }

          const fade = clamp01((1 - impactT) / 0.34);
          const tetherCtrl = getArcControl(pA, pB, 68);
          const tetherProg = easeOutCubic(clamp01(impactT / 0.45));

          // Crackling cosmic tether linking Portal A <-> Portal B
          drawEnergyRibbon(ctx, pA, tetherCtrl, pB, 0, tetherProg, cosmicPalette, fade * 0.92, '#67E8F9', 1.15);

          // Bidirectional glowing spacetime pulse orbs cruising both directions
          const pulseA = evalQuad(pA, tetherCtrl, pB, (impactT * 1.9) % 1);
          const pulseB = evalQuad(pB, tetherCtrl, pA, (impactT * 1.9 + 0.5) % 1);
          [pulseA, pulseB].forEach(([px, py], i) => {
            ctx.save();
            ctx.globalAlpha = fade;
            ctx.beginPath();
            ctx.arc(px, py, 7.5, 0, Math.PI * 2);
            ctx.fillStyle = i === 0 ? '#22D3EE' : '#F0ABFC';
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.2;
            ctx.stroke();
            ctx.restore();
          });

          const portalR = 26 * easeOutBack(clamp01(impactT / 0.3));
          drawCosmicWormhole(ctx, pA[0], pA[1], portalR, impactT * 6.5, '#7C3AED', '#22D3EE', fade);
          drawCosmicWormhole(ctx, pB[0], pB[1], portalR, -impactT * 6.5, '#A855F7', '#F472B6', fade);
        }
      }

      // 2R. WORMHOLE WARP — Singularity Implosion -> Hyper-Speed Starlight Tunnel -> Re-Materialize Burst!
      if (fx.powerId === 'wormhole_warp' && targetPts.length >= 2) {
        const fromPt = targetPts[0];
        const toPt = targetPts[1];
        const warpCtrl = getArcControl(fromPt, toPt, 78);
        const warpFlight = clamp01((t - 0.14) / 0.44);
        const easedWarp = easeInOutCubic(warpFlight);
        const exitT = clamp01((t - 0.56) / 0.44);

        // Implosion vortex at Entry portal
        if (t < 0.55) {
          const entryFade = clamp01((0.55 - t) / 0.22);
          const implodeR = Math.max(8, 34 * (1 - clamp01(t / 0.45) * 0.55));
          drawCosmicWormhole(ctx, fromPt[0], fromPt[1], implodeR, t * 9, '#7C3AED', '#22D3EE', entryFade);
        }

        // Hyper-speed comet streaking through spacetime tunnel
        if (warpFlight > 0 && t < 0.68) {
          const comet = evalQuad(fromPt, warpCtrl, toPt, easedWarp);
          const fadeRibbon = clamp01((0.68 - t) / 0.16);
          drawEnergyRibbon(ctx, fromPt, warpCtrl, toPt, Math.max(0, easedWarp - 0.55), easedWarp, actorPalette, fadeRibbon, '#67E8F9', 1.35);

          if (nowMs - lastTrailEmit > 18 && warpFlight < 0.96) {
            lastTrailEmit = nowMs;
            spawnTrail(comet[0], comet[1], '#22D3EE', 'star', 6.5);
            spawnTrail(comet[0], comet[1], '#E879F9', 'spark', 5);
          }

          ctx.save();
          ctx.translate(comet[0], comet[1]);
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.strokeStyle = actorPalette.primary;
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.restore();
        }

        // Explosive Cosmic Re-Materialization at Exit Portal
        if (exitT > 0) {
          if (!impacted) {
            impacted = true;
            spawnBurst(
              toPt[0],
              toPt[1],
              30,
              ['#22D3EE', '#A855F7', actorPalette.primary, '#FEF08A', '#FFFFFF'],
              'star',
              65,
              230,
              4.5,
              10,
              740
            );
          }
          const fade = clamp01((1 - exitT) / 0.36);
          drawCosmicWormhole(
            ctx,
            toPt[0],
            toPt[1],
            28 * easeOutBack(clamp01(exitT / 0.25)),
            -exitT * 8,
            '#8B5CF6',
            '#22D3EE',
            fade
          );

          ctx.save();
          ctx.globalAlpha = (1 - exitT) * 0.92;
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = (1 - exitT) * 8 + 2;
          ctx.beginPath();
          ctx.arc(toPt[0], toPt[1], 14 + easeOutCubic(exitT) * 64, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2S. PICK YOUR POWER — Prismatic Power Vault Fan -> Chosen Power Summon into House!
      if (fx.powerId === 'pick_power') {
        const summonedId = resolveAcquiredPowerId(fx.outcomeTag);
        const fade = clamp01((1 - t) / 0.28);

        if (!impacted && t >= 0.34) {
          impacted = true;
          spawnBurst(
            actorYard[0],
            actorYard[1],
            32,
            ['#EC4899', '#A855F7', '#38BDF8', '#FACC15', '#FFFFFF'],
            'star',
            70,
            230,
            5,
            10.5,
            780
          );
        }

        ctx.save();
        ctx.translate(actorYard[0], actorYard[1]);
        ctx.globalAlpha = fade;

        // Prismatic orbiting ring
        ctx.save();
        ctx.rotate(t * 3.8);
        ctx.strokeStyle = '#EC4899';
        ctx.lineWidth = 5;
        ctx.setLineDash([14, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, 56 + easeOutCubic(t) * 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Phase 1 (0 -> 0.38): Fanned holographic Power Vault cards appear
        if (t < 0.42) {
          const cardFade = clamp01((0.42 - t) / 0.14);
          ctx.save();
          ctx.globalAlpha = cardFade;
          drawPowerVaultCards(ctx, t * 2, easeOutBack(clamp01(t / 0.22)) * 1.65);
          ctx.restore();
        }

        // Phase 2 (0.32 -> 1.0): Summoned power medallion erupts proudly!
        if (t >= 0.32 && summonedId) {
          const sumT = clamp01((t - 0.32) / 0.68);
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = (1 - sumT) * 7 + 1.5;
          ctx.globalAlpha = (1 - sumT) * 0.9;
          ctx.beginPath();
          ctx.arc(0, 0, 22 + easeOutCubic(sumT) * 86, 0, Math.PI * 2);
          ctx.stroke();

          drawAcquiredPowerMedallion(
            ctx,
            summonedId,
            0,
            0,
            easeOutBack(clamp01(sumT / 0.26)) * 1.28,
            fade,
            actorPalette,
            t,
            false
          );
        }

        ctx.restore();
      }

      // ---------------------------------------------------------------
      // 3. UPDATE & DRAW LIVE 60FPS PHYSICS PARTICLES
      // ---------------------------------------------------------------
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt * 1000;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;

        const lifeRatio = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = clamp01(lifeRatio * 1.15);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);

        if (p.kind === 'smoke') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (1.5 - lifeRatio * 0.5), 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
        } else if (p.kind === 'star') {
          drawStarPolygon(ctx, 0, 0, p.size * lifeRatio + 2, (p.size * lifeRatio + 2) * 0.45, 4, 0);
          ctx.fillStyle = p.color;
          ctx.fill();
        } else if (p.kind === 'ice') {
          drawHexagon(ctx, 0, 0, p.size * (0.5 + lifeRatio * 0.5), 0);
          ctx.fillStyle = p.color;
          ctx.fill();
        } else if (p.kind === 'shard') {
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.lineTo(p.size * 0.55, 0);
          ctx.lineTo(0, p.size * 0.8);
          ctx.lineTo(-p.size * 0.45, 0);
          ctx.closePath();
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.strokeStyle = '#0284C7';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else {
          // Crisp glowing spark dot
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1.5, p.size * lifeRatio), 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();

      if (!reducedMotion && elapsed < durationMs) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [fx]);

  if (!fx) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-20"
    />
  );
});
