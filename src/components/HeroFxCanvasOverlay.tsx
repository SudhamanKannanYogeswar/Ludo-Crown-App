import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

export type MoveTrailStyle = 'flame' | 'portal' | 'bolt' | 'energy' | 'warp';
export type CaptureDeliveryStyle = 'projectile' | 'beam' | 'shield_ricochet' | 'fallback_burst';

export interface FxPalette {
  primary: string;
  secondary: string;
  glow: string;
  core: string;
}

export interface HeroFxCanvasHandle {
  emitStepTileEffect: (
    x: number,
    y: number,
    style: MoveTrailStyle,
    palette: FxPalette,
    scale?: number
  ) => void;
  emitMoveTrailBurst: (
    x: number,
    y: number,
    vx: number,
    vy: number,
    style: MoveTrailStyle,
    palette: FxPalette,
    scale?: number
  ) => void;
  emitCaptureFlightSpark: (
    x: number,
    y: number,
    delivery: CaptureDeliveryStyle,
    palette: FxPalette,
    scale?: number
  ) => void;
  emitCaptureImpact: (
    x: number,
    y: number,
    delivery: CaptureDeliveryStyle,
    palette: FxPalette,
    scale?: number
  ) => void;
  clearAll: () => void;
}

interface HeroFxCanvasOverlayProps {
  logicalWidth: number;
  logicalHeight: number;
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  life: number;
  maxLife: number;
  color: string;
  coreColor?: string;
  blend: 'lighter' | 'source-over';
  gravity: number;
  drag: number;
  wobblePhase: number;
  wobbleAmp: number;
}

interface TileEmitter {
  x: number;
  y: number;
  style: MoveTrailStyle | 'crater';
  palette: FxPalette;
  scale: number;
  age: number;
  maxAge: number;
  spawnAccum: number;
  arcAccum: number;
}

interface Shockwave {
  x: number;
  y: number;
  rStart: number;
  rEnd: number;
  lineWidth: number;
  color: string;
  age: number;
  maxAge: number;
}

interface Flash {
  x: number;
  y: number;
  radius: number;
  color: string;
  age: number;
  maxAge: number;
}

interface MiniArc {
  points: [number, number][];
  color: string;
  core: string;
  width: number;
  age: number;
  maxAge: number;
}

const MAX_PARTICLES = 180;

const glowSpriteCache = new Map<string, HTMLCanvasElement>();

function getGlowSprite(color: string, coreColor: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${coreColor}|${color}`;
  const cached = glowSpriteCache.get(key);
  if (cached) return cached;

  const size = 32;
  const half = size / 2;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const grad = octx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, coreColor);
  grad.addColorStop(0.45, color);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);

  if (glowSpriteCache.size > 48) {
    const firstKey = glowSpriteCache.keys().next().value;
    if (firstKey) glowSpriteCache.delete(firstKey);
  }
  glowSpriteCache.set(key, off);
  return off;
}

export const HeroFxCanvasOverlay = forwardRef<HeroFxCanvasHandle, HeroFxCanvasOverlayProps>(
  function HeroFxCanvasOverlay({ logicalWidth, logicalHeight, className = '' }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const canvasSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
    const rafRef = useRef<number | null>(null);
    const lastTsRef = useRef<number>(0);

    const particlesRef = useRef<Particle[]>([]);
    const emittersRef = useRef<TileEmitter[]>([]);
    const shockwavesRef = useRef<Shockwave[]>([]);
    const flashesRef = useRef<Flash[]>([]);
    const arcsRef = useRef<MiniArc[]>([]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const syncSize = () => {
        const rect = canvas.getBoundingClientRect();
        canvasSizeRef.current = { width: rect.width, height: rect.height };
      };
      syncSize();
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(syncSize);
        ro.observe(canvas);
        return () => ro.disconnect();
      }
      window.addEventListener('resize', syncSize);
      return () => window.removeEventListener('resize', syncSize);
    }, []);

    const pushParticle = (p: Particle) => {
      const list = particlesRef.current;
      if (list.length >= MAX_PARTICLES) {
        list.shift();
      }
      list.push(p);
    };

    const spawnJaggedArc = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      color: string,
      core: string,
      width = 2.4,
      jitterScale = 6,
      maxAge = 0.14
    ) => {
      const pts: [number, number][] = [];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const steps = 5;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const jitter = i === 0 || i === steps ? 0 : (Math.random() - 0.5) * 2 * jitterScale;
        pts.push([x0 + dx * u + nx * jitter, y0 + dy * u + ny * jitter]);
      }
      arcsRef.current.push({
        points: pts,
        color,
        core,
        width,
        age: 0,
        maxAge,
      });
    };

    const ensureLoop = () => {
      if (rafRef.current !== null) return;
      lastTsRef.current = performance.now();

      const tick = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - lastTsRef.current) / 1000));
        lastTsRef.current = now;

        const canvas = canvasRef.current;
        if (!canvas) {
          rafRef.current = null;
          return;
        }

        let { width: rectW, height: rectH } = canvasSizeRef.current;
        if (rectW <= 0 || rectH <= 0) {
          const measured = canvas.getBoundingClientRect();
          rectW = measured.width;
          rectH = measured.height;
          canvasSizeRef.current = { width: rectW, height: rectH };
        }
        if (rectW <= 0 || rectH <= 0) {
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        const dpr = Math.min(1.5, window.devicePixelRatio || 1);
        const targetW = Math.max(1, Math.round(rectW * dpr));
        const targetH = Math.max(1, Math.round(rectH * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          rafRef.current = null;
          return;
        }

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Exact SVG preserveAspectRatio="xMidYMid meet" transform mapping
        const scale = Math.min(rectW / logicalWidth, rectH / logicalHeight);
        const offsetX = (rectW - logicalWidth * scale) / 2;
        const offsetY = (rectH - logicalHeight * scale) / 2;
        ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);

        // 1) Update & draw persistent tile emitters (scorches, burning fire beds, portal rifts, static fields)
        const activeEmitters: TileEmitter[] = [];
        for (const em of emittersRef.current) {
          em.age += dt;
          if (em.age >= em.maxAge) continue;
          activeEmitters.push(em);

          const lifeNorm = 1 - em.age / em.maxAge;
          const intensity = Math.min(1, lifeNorm * 2.2);
          const s = em.scale;

          if (em.style === 'flame' || em.style === 'crater') {
            // Scorched dark char floor pad + glowing ember cracks
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            const scorchAlpha = Math.min(0.62, lifeNorm * 0.85);
            const scorchGrad = ctx.createRadialGradient(em.x, em.y + 4, 1, em.x, em.y + 4, 17 * s);
            scorchGrad.addColorStop(0, `rgba(17, 24, 39, ${scorchAlpha})`);
            scorchGrad.addColorStop(0.55, `rgba(67, 20, 7, ${scorchAlpha * 0.8})`);
            scorchGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = scorchGrad;
            ctx.beginPath();
            ctx.ellipse(em.x, em.y + 4, 17 * s, 11 * s, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Glowing magma bed at tile base
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const glowGrad = ctx.createRadialGradient(em.x, em.y + 3, 1, em.x, em.y + 3, 15 * s);
            glowGrad.addColorStop(0, em.palette.core);
            glowGrad.addColorStop(0.4, em.palette.primary);
            glowGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
            ctx.globalAlpha = 0.55 * intensity;
            ctx.fillStyle = glowGrad;
            ctx.beginPath();
            ctx.ellipse(em.x, em.y + 3, 15 * s, 9 * s, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Continuously spawn roaring flames, embers & smoke from this tile
            em.spawnAccum += dt * (em.style === 'crater' ? 46 : 38) * intensity;
            while (em.spawnAccum >= 1) {
              em.spawnAccum -= 1;
              const spreadX = (Math.random() - 0.5) * 18 * s;
              // Blazing fire tongue
              pushParticle({
                x: em.x + spreadX,
                y: em.y + 4 + (Math.random() - 0.5) * 5,
                vx: (Math.random() - 0.5) * 16 - spreadX * 0.4,
                vy: -(28 + Math.random() * 34) * s,
                size: (7.5 + Math.random() * 5.5) * s * (0.55 + 0.45 * intensity),
                endSize: 1.5 * s,
                life: 0,
                maxLife: 0.34 + Math.random() * 0.24,
                color: Math.random() < 0.45 ? em.palette.primary : em.palette.glow,
                coreColor: Math.random() < 0.55 ? em.palette.core : em.palette.secondary,
                blend: 'lighter',
                gravity: -28,
                drag: 0.96,
                wobblePhase: Math.random() * Math.PI * 2,
                wobbleAmp: 12,
              });

              // Rising smoke puff
              if (Math.random() < 0.42) {
                pushParticle({
                  x: em.x + (Math.random() - 0.5) * 14 * s,
                  y: em.y - 4 * s,
                  vx: (Math.random() - 0.5) * 12,
                  vy: -(18 + Math.random() * 18) * s,
                  size: (6 + Math.random() * 5) * s,
                  endSize: (13 + Math.random() * 5) * s,
                  life: 0,
                  maxLife: 0.65 + Math.random() * 0.35,
                  color: 'rgba(71, 85, 105, 0.42)',
                  blend: 'source-over',
                  gravity: -8,
                  drag: 0.98,
                  wobblePhase: Math.random() * Math.PI * 2,
                  wobbleAmp: 8,
                });
              }

              // Bright flying ember spark
              if (Math.random() < 0.32) {
                pushParticle({
                  x: em.x + (Math.random() - 0.5) * 14 * s,
                  y: em.y + 2,
                  vx: (Math.random() - 0.5) * 42 * s,
                  vy: -(42 + Math.random() * 44) * s,
                  size: 2.3 * s,
                  endSize: 0.4,
                  life: 0,
                  maxLife: 0.48 + Math.random() * 0.34,
                  color: em.palette.secondary,
                  coreColor: '#FFFFFF',
                  blend: 'lighter',
                  gravity: 16,
                  drag: 0.97,
                  wobblePhase: Math.random() * Math.PI * 2,
                  wobbleAmp: 18,
                });
              }
            }
          } else if (em.style === 'portal' || em.style === 'warp') {
            // Rotating glowing emerald/bronze dimensional rift vortex on the stepped tile
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const spin = em.age * 4.5;
            const ringR = 14.5 * s * (0.75 + 0.25 * Math.sin(em.age * 7));
            ctx.translate(em.x, em.y + 2);
            ctx.globalAlpha = 0.72 * intensity;

            const portalGlow = ctx.createRadialGradient(0, 0, 1, 0, 0, ringR * 1.25);
            portalGlow.addColorStop(0, em.palette.core);
            portalGlow.addColorStop(0.5, em.palette.primary);
            portalGlow.addColorStop(1, 'rgba(16, 185, 129, 0)');
            ctx.fillStyle = portalGlow;
            ctx.beginPath();
            ctx.arc(0, 0, ringR * 1.2, 0, Math.PI * 2);
            ctx.fill();

            ctx.rotate(spin);
            ctx.strokeStyle = em.palette.secondary;
            ctx.lineWidth = 2 * s;
            ctx.strokeRect(-ringR * 0.68, -ringR * 0.68, ringR * 1.36, ringR * 1.36);

            ctx.rotate(Math.PI / 4 - spin * 2);
            ctx.strokeStyle = em.palette.core;
            ctx.lineWidth = 1.6 * s;
            ctx.strokeRect(-ringR * 0.64, -ringR * 0.64, ringR * 1.28, ringR * 1.28);
            ctx.restore();

            em.spawnAccum += dt * 18 * intensity;
            while (em.spawnAccum >= 1) {
              em.spawnAccum -= 1;
              const ang = Math.random() * Math.PI * 2;
              const r = (10 + Math.random() * 8) * s;
              pushParticle({
                x: em.x + Math.cos(ang) * r,
                y: em.y + 2 + Math.sin(ang) * r * 0.65,
                vx: -Math.sin(ang) * 26 * s,
                vy: Math.cos(ang) * 16 * s - 16,
                size: 2.8 * s,
                endSize: 0.4,
                life: 0,
                maxLife: 0.45,
                color: Math.random() < 0.5 ? em.palette.primary : em.palette.secondary,
                coreColor: em.palette.core,
                blend: 'lighter',
                gravity: -10,
                drag: 0.96,
                wobblePhase: 0,
                wobbleAmp: 0,
              });
            }
          } else {
            // Electrified Tesla tile ('bolt' / 'energy'): static scorched glow + mini crackling arcs
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const glowGrad = ctx.createRadialGradient(em.x, em.y + 2, 1, em.x, em.y + 2, 16 * s);
            glowGrad.addColorStop(0, em.palette.core);
            glowGrad.addColorStop(0.45, em.palette.primary);
            glowGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
            ctx.globalAlpha = 0.48 * intensity;
            ctx.fillStyle = glowGrad;
            ctx.beginPath();
            ctx.arc(em.x, em.y + 2, 16 * s, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            em.arcAccum += dt * 12 * intensity;
            while (em.arcAccum >= 1) {
              em.arcAccum -= 1;
              const a1 = Math.random() * Math.PI * 2;
              const a2 = a1 + Math.PI * (0.6 + Math.random() * 0.8);
              const r = 13 * s;
              spawnJaggedArc(
                em.x + Math.cos(a1) * r * 0.4,
                em.y + Math.sin(a1) * r * 0.4,
                em.x + Math.cos(a2) * r,
                em.y + Math.sin(a2) * r,
                em.palette.primary,
                em.palette.core,
                2.2 * s,
                5 * s,
                0.13
              );
              pushParticle({
                x: em.x + (Math.random() - 0.5) * 14 * s,
                y: em.y + (Math.random() - 0.5) * 14 * s,
                vx: (Math.random() - 0.5) * 65 * s,
                vy: (Math.random() - 0.5) * 65 * s - 12,
                size: 2.5 * s,
                endSize: 0.3,
                life: 0,
                maxLife: 0.28,
                color: em.palette.secondary,
                coreColor: '#FFFFFF',
                blend: 'lighter',
                gravity: 25,
                drag: 0.92,
                wobblePhase: 0,
                wobbleAmp: 0,
              });
            }
          }
        }
        emittersRef.current = activeEmitters;

        // 2) Update & draw volumetric smoke ('source-over') then additive glowing particles ('lighter')
        const nextParticles: Particle[] = [];
        for (const p of particlesRef.current) {
          p.life += dt;
          if (p.life >= p.maxLife) continue;
          nextParticles.push(p);

          p.vx *= Math.pow(p.drag, dt * 60);
          p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt;
          const wobble = p.wobbleAmp > 0 ? Math.sin(p.life * 14 + p.wobblePhase) * p.wobbleAmp * dt : 0;
          p.x += p.vx * dt + wobble;
          p.y += p.vy * dt;
        }
        particlesRef.current = nextParticles;

        // Pass A: Smoke puffs (source-over)
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        for (const p of nextParticles) {
          if (p.blend !== 'source-over') continue;
          const t = p.life / p.maxLife;
          const r = p.size + (p.endSize - p.size) * t;
          const alpha = Math.sin(Math.min(1, t * 3) * (Math.PI / 2)) * (1 - t);
          if (r <= 0.2 || alpha <= 0.01) continue;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Pass B: Additive light particles via cached glow sprite stamps (zero per-particle gradient allocations!)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const p of nextParticles) {
          if (p.blend !== 'lighter') continue;
          const t = p.life / p.maxLife;
          const r = p.size + (p.endSize - p.size) * t;
          const alpha = (1 - t) * (1 - t * 0.35);
          if (r <= 0.2 || alpha <= 0.01) continue;

          ctx.globalAlpha = alpha;
          const sprite = getGlowSprite(p.color, p.coreColor || '#FFFFFF');
          if (sprite) {
            ctx.drawImage(sprite, p.x - r, p.y - r, r * 2, r * 2);
          } else {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();

        // 3) Jagged crackling lightning arcs
        const nextArcs: MiniArc[] = [];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const arc of arcsRef.current) {
          arc.age += dt;
          if (arc.age >= arc.maxAge) continue;
          nextArcs.push(arc);

          const alpha = 1 - arc.age / arc.maxAge;
          if (arc.points.length < 2) continue;

          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          ctx.globalAlpha = alpha * 0.55;
          ctx.strokeStyle = arc.color;
          ctx.lineWidth = arc.width * 2.4;
          ctx.beginPath();
          ctx.moveTo(arc.points[0][0], arc.points[0][1]);
          for (let i = 1; i < arc.points.length; i++) {
            ctx.lineTo(arc.points[i][0], arc.points[i][1]);
          }
          ctx.stroke();

          ctx.globalAlpha = alpha;
          ctx.strokeStyle = arc.core;
          ctx.lineWidth = arc.width * 0.85;
          ctx.stroke();
        }
        ctx.restore();
        arcsRef.current = nextArcs;

        // 4) Expanding supersonic shockwaves
        const nextWaves: Shockwave[] = [];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const w of shockwavesRef.current) {
          w.age += dt;
          if (w.age >= w.maxAge) continue;
          nextWaves.push(w);

          const t = w.age / w.maxAge;
          const eased = 1 - Math.pow(1 - t, 3);
          const r = w.rStart + (w.rEnd - w.rStart) * eased;
          ctx.globalAlpha = Math.max(0, 1 - t);
          ctx.strokeStyle = w.color;
          ctx.lineWidth = Math.max(0.8, w.lineWidth * (1 - t * 0.7));
          ctx.beginPath();
          ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
        shockwavesRef.current = nextWaves;

        // 5) Capture detonation flashes
        const nextFlashes: Flash[] = [];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const f of flashesRef.current) {
          f.age += dt;
          if (f.age >= f.maxAge) continue;
          nextFlashes.push(f);

          const t = f.age / f.maxAge;
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * (0.7 + t * 0.5));
          grad.addColorStop(0, '#FFFFFF');
          grad.addColorStop(0.45, f.color);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = Math.max(0, 1 - t * t);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius * (0.7 + t * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        flashesRef.current = nextFlashes;

        if (
          emittersRef.current.length > 0 ||
          particlesRef.current.length > 0 ||
          shockwavesRef.current.length > 0 ||
          flashesRef.current.length > 0 ||
          arcsRef.current.length > 0
        ) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    useEffect(() => {
      return () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        emitStepTileEffect(x, y, style, palette, scale = 1) {
          const maxAge =
            style === 'flame'
              ? 1.95
              : style === 'portal'
                ? 1.75
                : style === 'bolt'
                  ? 1.55
                  : 1.05;

          emittersRef.current.push({
            x,
            y,
            style,
            palette,
            scale,
            age: 0,
            maxAge,
            spawnAccum: 1.5,
            arcAccum: 1.5,
          });

          // Initial ignition burst right when stepping onto tile
          if (style === 'flame') {
            shockwavesRef.current.push({
              x,
              y: y + 3,
              rStart: 4 * scale,
              rEnd: 22 * scale,
              lineWidth: 3 * scale,
              color: palette.primary,
              age: 0,
              maxAge: 0.34,
            });
            for (let i = 0; i < 10; i++) {
              const ang = (i / 10) * Math.PI * 2;
              pushParticle({
                x,
                y: y + 2,
                vx: Math.cos(ang) * (28 + Math.random() * 24) * scale,
                vy: Math.sin(ang) * 16 * scale - 24 * scale,
                size: (6 + Math.random() * 3) * scale,
                endSize: 1.2,
                life: 0,
                maxLife: 0.38 + Math.random() * 0.16,
                color: i % 2 === 0 ? palette.primary : palette.secondary,
                coreColor: palette.core,
                blend: 'lighter',
                gravity: -15,
                drag: 0.94,
                wobblePhase: Math.random() * Math.PI * 2,
                wobbleAmp: 10,
              });
            }
          } else if (style === 'portal' || style === 'warp') {
            shockwavesRef.current.push({
              x,
              y: y + 2,
              rStart: 4 * scale,
              rEnd: 21 * scale,
              lineWidth: 2.8 * scale,
              color: palette.primary,
              age: 0,
              maxAge: 0.36,
            });
          } else {
            shockwavesRef.current.push({
              x,
              y: y + 2,
              rStart: 4 * scale,
              rEnd: 20 * scale,
              lineWidth: 2.5 * scale,
              color: palette.secondary,
              age: 0,
              maxAge: 0.25,
            });
          }

          ensureLoop();
        },

        emitMoveTrailBurst(x, y, vx, vy, style, palette, scale = 1) {
          const speed = Math.max(0.01, Math.hypot(vx, vy));
          const bx = -vx / speed;
          const by = -vy / speed;

          const count = style === 'flame' ? 4 : 3;
          for (let i = 0; i < count; i++) {
            if (style === 'flame') {
              pushParticle({
                x: x + (Math.random() - 0.5) * 6 * scale,
                y: y - 4 + (Math.random() - 0.5) * 6 * scale,
                vx: bx * (38 + Math.random() * 48) * scale + (Math.random() - 0.5) * 26,
                vy: by * (38 + Math.random() * 48) * scale - 18 * scale,
                size: (7 + Math.random() * 4) * scale,
                endSize: 1.4,
                life: 0,
                maxLife: 0.26 + Math.random() * 0.14,
                color: i === 0 ? palette.secondary : palette.primary,
                coreColor: palette.core,
                blend: 'lighter',
                gravity: -22,
                drag: 0.93,
                wobblePhase: Math.random() * Math.PI * 2,
                wobbleAmp: 14,
              });
              if (Math.random() < 0.35) {
                pushParticle({
                  x,
                  y: y - 2,
                  vx: bx * 20 * scale + (Math.random() - 0.5) * 16,
                  vy: -14 * scale,
                  size: 5 * scale,
                  endSize: 11 * scale,
                  life: 0,
                  maxLife: 0.45,
                  color: 'rgba(100, 116, 139, 0.36)',
                  blend: 'source-over',
                  gravity: -6,
                  drag: 0.96,
                  wobblePhase: 0,
                  wobbleAmp: 0,
                });
              }
            } else {
              pushParticle({
                x: x + (Math.random() - 0.5) * 8 * scale,
                y: y - 5 + (Math.random() - 0.5) * 8 * scale,
                vx: bx * 26 * scale + (Math.random() - 0.5) * 34,
                vy: by * 26 * scale + (Math.random() - 0.5) * 34,
                size: (3.2 + Math.random() * 2) * scale,
                endSize: 0.5,
                life: 0,
                maxLife: 0.28 + Math.random() * 0.14,
                color: i % 2 === 0 ? palette.primary : palette.secondary,
                coreColor: palette.core,
                blend: 'lighter',
                gravity: 0,
                drag: 0.94,
                wobblePhase: 0,
                wobbleAmp: 0,
              });
            }
          }

          if (style === 'bolt' && Math.random() < 0.45) {
            spawnJaggedArc(
              x,
              y - 5,
              x + bx * 20 * scale + (Math.random() - 0.5) * 16,
              y - 5 + by * 20 * scale + (Math.random() - 0.5) * 16,
              palette.primary,
              palette.core,
              2.3 * scale,
              6 * scale,
              0.11
            );
          }

          ensureLoop();
        },

        emitCaptureFlightSpark(x, y, delivery, palette, scale = 1) {
          if (delivery === 'projectile') {
            // Burning grenade fuse sparks + smoke trail
            pushParticle({
              x,
              y,
              vx: (Math.random() - 0.5) * 28 * scale,
              vy: -16 - Math.random() * 22 * scale,
              size: 4.5 * scale,
              endSize: 0.6,
              life: 0,
              maxLife: 0.25,
              color: palette.secondary,
              coreColor: palette.core,
              blend: 'lighter',
              gravity: 25,
              drag: 0.95,
              wobblePhase: 0,
              wobbleAmp: 0,
            });
            pushParticle({
              x,
              y,
              vx: (Math.random() - 0.5) * 14,
              vy: -10,
              size: 4.5 * scale,
              endSize: 10 * scale,
              life: 0,
              maxLife: 0.4,
              color: 'rgba(100, 116, 139, 0.35)',
              blend: 'source-over',
              gravity: -5,
              drag: 0.97,
              wobblePhase: 0,
              wobbleAmp: 0,
            });
          } else {
            for (let i = 0; i < 2; i++) {
              pushParticle({
                x: x + (Math.random() - 0.5) * 8,
                y: y + (Math.random() - 0.5) * 8,
                vx: (Math.random() - 0.5) * 55 * scale,
                vy: (Math.random() - 0.5) * 55 * scale,
                size: 3.4 * scale,
                endSize: 0.4,
                life: 0,
                maxLife: 0.24,
                color: i === 0 ? palette.primary : palette.secondary,
                coreColor: palette.core,
                blend: 'lighter',
                gravity: 0,
                drag: 0.94,
                wobblePhase: 0,
                wobbleAmp: 0,
              });
            }
          }
          ensureLoop();
        },

        emitCaptureImpact(x, y, delivery, palette, scale = 1) {
          // 1) White-hot blinding impact flash
          flashesRef.current.push({
            x,
            y: y - 4,
            radius: 38 * scale,
            color: palette.primary,
            age: 0,
            maxAge: 0.28,
          });

          // 2) Dual expanding supersonic shockwave rings
          shockwavesRef.current.push({
            x,
            y: y - 4,
            rStart: 6 * scale,
            rEnd: 46 * scale,
            lineWidth: 5 * scale,
            color: palette.secondary,
            age: 0,
            maxAge: 0.42,
          });
          shockwavesRef.current.push({
            x,
            y: y - 4,
            rStart: 4 * scale,
            rEnd: 32 * scale,
            lineWidth: 3 * scale,
            color: palette.core,
            age: 0,
            maxAge: 0.3,
          });

          // 3) High-velocity radial shrapnel & fireball sparks
          const sparkCount = delivery === 'fallback_burst' ? 18 : 38;
          for (let i = 0; i < sparkCount; i++) {
            const ang = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
            const spd = (55 + Math.random() * 95) * scale;
            pushParticle({
              x,
              y: y - 4,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 20 * scale,
              size: (5.2 + Math.random() * 5) * scale,
              endSize: 0.6,
              life: 0,
              maxLife: 0.38 + Math.random() * 0.28,
              color: i % 2 === 0 ? palette.primary : palette.secondary,
              coreColor: palette.core,
              blend: 'lighter',
              gravity: delivery === 'projectile' ? 75 : 20,
              drag: 0.93,
              wobblePhase: 0,
              wobbleAmp: 0,
            });
          }

          // 4) Specific finisher aftermath
          if (delivery === 'projectile') {
            // Lingering burning blast crater + billowing explosion smoke clouds
            for (let i = 0; i < 12; i++) {
              const ang = (i / 12) * Math.PI * 2;
              const spd = (24 + Math.random() * 34) * scale;
              pushParticle({
                x,
                y: y - 4,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 24 * scale,
                size: (8 + Math.random() * 6) * scale,
                endSize: (18 + Math.random() * 6) * scale,
                life: 0,
                maxLife: 0.72 + Math.random() * 0.32,
                color: 'rgba(51, 65, 85, 0.56)',
                blend: 'source-over',
                gravity: -16,
                drag: 0.95,
                wobblePhase: Math.random() * Math.PI * 2,
                wobbleAmp: 10,
              });
            }
            emittersRef.current.push({
              x,
              y,
              style: 'crater',
              palette,
              scale: scale * 1.15,
              age: 0,
              maxAge: 2.1,
              spawnAccum: 2,
              arcAccum: 0,
            });
          } else if (delivery === 'beam') {
            for (let i = 0; i < 6; i++) {
              const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
              spawnJaggedArc(
                x,
                y - 6,
                x + Math.cos(ang) * 32 * scale,
                y - 6 + Math.sin(ang) * 32 * scale,
                palette.primary,
                palette.core,
                2.8 * scale,
                7 * scale,
                0.2
              );
            }
            emittersRef.current.push({
              x,
              y,
              style: 'bolt',
              palette,
              scale: scale * 1.1,
              age: 0,
              maxAge: 1.4,
              spawnAccum: 2,
              arcAccum: 2,
            });
          } else if (delivery === 'shield_ricochet') {
            for (let i = 0; i < 4; i++) {
              const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
              spawnJaggedArc(
                x,
                y - 6,
                x + Math.cos(ang) * 26 * scale,
                y - 6 + Math.sin(ang) * 26 * scale,
                palette.glow,
                palette.core,
                2.4 * scale,
                5 * scale,
                0.16
              );
            }
          }

          ensureLoop();
        },

        clearAll() {
          particlesRef.current = [];
          emittersRef.current = [];
          shockwavesRef.current = [];
          flashesRef.current = [];
          arcsRef.current = [];
          const canvas = canvasRef.current;
          const ctx = canvas?.getContext('2d');
          if (canvas && ctx) {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
          }
        },
      }),
      [logicalHeight, logicalWidth]
    );

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
      />
    );
  }
);
