import React, { useEffect, useRef, useState } from 'react';
import { Check, Lock, Play, Sparkles, Swords, Zap } from 'lucide-react';
import {
  getCaptureFxPackById,
  getMoveFxPackById,
} from '../data/catalog';
import { tabletopAudio } from '../game/sound';
import {
  downloadAndCacheFxPack,
  getCachedPackSync,
  getMergedCaptureFxCatalog,
  getMergedMoveFxCatalog,
  resolvePinSkinSpec,
} from '../services/fxPackService';
import { FxPackSpec } from '../types';
import { HeroFxCanvasHandle, HeroFxCanvasOverlay } from './HeroFxCanvasOverlay';
import { CaptureFinisherLayer, MoveFxTrailLayer } from './HeroFxSvgOverlays';
import { PinSkinEmblem } from './PinSkinEmblem';

export interface PreviewTrigger {
  kind: 'move' | 'capture' | 'combo';
  nonce: number;
}

interface FxLivePreviewStageProps {
  previewPinSkinId: string;
  previewMoveFxId: string;
  previewCaptureFxId: string;
  focusCategory: 'pin' | 'moveFx' | 'captureFx';
  demoTrigger?: PreviewTrigger | null;
  onUnlockOrEquipFocus: () => void;
  focusOwned: boolean;
  focusEquipped: boolean;
  focusPrice: number;
  focusCurrency: 'coins' | 'gems';
  focusName: string;
}

const TRACK_TILES = [0, 1, 2, 3, 4, 5];
const TILE_SIZE = 54;
const TRACK_LEFT = 48;
const TRACK_Y = 74;

function tileCenterX(tileIdx: number): number {
  return TRACK_LEFT + tileIdx * TILE_SIZE + TILE_SIZE / 2;
}

// Built-in deterministic v2 preview choreography specs used instantly if offline/uncached
const PREVIEW_V2_FALLBACKS: Record<string, FxPackSpec> = {
  move_jet_dash: {
    packId: 'move_jet_dash',
    kind: 'move',
    version: 2,
    name: 'Thruster Dash',
    durationMs: 220,
    fallbackCategory: 'energy',
    palette: { primary: '#F97316', secondary: '#FACC15', glow: '#EA580C', core: '#FEF9C3' },
    moveFx: {
      trailStyle: 'flame',
      ringStyle: 'pulse',
      particleCount: 8,
      strokeWidth: 6,
      afterburnerScale: 1.4,
      smokePuffs: true,
      smokeColor: '#E2E8F0',
    },
  },
  move_chrono_portal: {
    packId: 'move_chrono_portal',
    kind: 'move',
    version: 2,
    name: 'Chrono Warp Rings',
    durationMs: 240,
    fallbackCategory: 'warp',
    palette: { primary: '#10B981', secondary: '#F59E0B', glow: '#6EE7B7', core: '#ECFDF5' },
    moveFx: {
      trailStyle: 'portal',
      ringStyle: 'runes',
      particleCount: 8,
      strokeWidth: 4,
      afterburnerScale: 1.25,
      smokePuffs: false,
    },
  },
  move_bolt_zip: {
    packId: 'move_bolt_zip',
    kind: 'move',
    version: 2,
    name: 'Arc Bolt Zip',
    durationMs: 200,
    fallbackCategory: 'energy',
    palette: { primary: '#0EA5E9', secondary: '#38BDF8', glow: '#7DD3FC', core: '#FFFFFF' },
    moveFx: {
      trailStyle: 'bolt',
      ringStyle: 'spark',
      particleCount: 9,
      strokeWidth: 4.5,
      afterburnerScale: 1.2,
      smokePuffs: false,
    },
  },
  capture_plasma_grenade: {
    packId: 'capture_plasma_grenade',
    kind: 'capture',
    version: 2,
    name: 'Pulse Grenade Toss',
    durationMs: 540,
    fallbackCategory: 'impact',
    palette: { primary: '#EF4444', secondary: '#F59E0B', glow: '#FB923C', core: '#FFFBEB' },
    captureFx: {
      delivery: 'projectile',
      arcHeight: 42,
      showReticle: true,
      rayCount: 12,
      shockwaveRadius: 44,
      smokePlume: true,
      boardShakePx: 4,
      shrapnelCount: 10,
    },
  },
  capture_arc_laser: {
    packId: 'capture_arc_laser',
    kind: 'capture',
    version: 2,
    name: 'Arc Laser Zap',
    durationMs: 500,
    fallbackCategory: 'energy',
    palette: { primary: '#06B6D4', secondary: '#8B5CF6', glow: '#67E8F9', core: '#FFFFFF' },
    captureFx: {
      delivery: 'beam',
      arcHeight: 0,
      showReticle: true,
      rayCount: 10,
      shockwaveRadius: 40,
      smokePlume: false,
      boardShakePx: 3,
      shrapnelCount: 8,
    },
  },
  capture_shield_bounce: {
    packId: 'capture_shield_bounce',
    kind: 'capture',
    version: 2,
    name: 'Aegis Shield Ricochet',
    durationMs: 520,
    fallbackCategory: 'shield',
    palette: { primary: '#2563EB', secondary: '#E11D48', glow: '#93C5FD', core: '#FFFFFF' },
    captureFx: {
      delivery: 'shield_ricochet',
      arcHeight: 30,
      showReticle: false,
      rayCount: 10,
      shockwaveRadius: 42,
      smokePlume: false,
      boardShakePx: 3.5,
      shrapnelCount: 8,
    },
  },
};

export function FxLivePreviewStage({
  previewPinSkinId,
  previewMoveFxId,
  previewCaptureFxId,
  focusCategory,
  demoTrigger,
  onUnlockOrEquipFocus,
  focusOwned,
  focusEquipped,
  focusPrice,
  focusCurrency,
  focusName,
}: FxLivePreviewStageProps) {
  const [heroX, setHeroX] = useState<number>(() => tileCenterX(0));
  const [heroLift, setHeroLift] = useState(0);
  const [victimX, setVictimX] = useState<number>(() => tileCenterX(5));
  const [victimLift, setVictimLift] = useState(0);
  const [victimShake, setVictimShake] = useState(0);
  const [victimOpacity, setVictimOpacity] = useState(1);
  const [stageShake, setStageShake] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPlaying, setIsPlaying] = useState(false);

  const [moveOverlay, setMoveOverlay] = useState<{
    style: 'flame' | 'portal' | 'bolt' | 'energy' | 'warp';
    pointsPx: [number, number][];
    progress: number;
    primary: string;
    secondary: string;
    glow: string;
    core: string;
    afterburnerScale: number;
    smokePuffs: boolean;
    smokeColor: string;
    particleCount: number;
  } | null>(null);

  const [captureOverlay, setCaptureOverlay] = useState<{
    fromPx: [number, number];
    toPx: [number, number];
    progress: number;
    delivery: 'projectile' | 'beam' | 'shield_ricochet' | 'fallback_burst';
    arcHeight: number;
    showReticle: boolean;
    primary: string;
    secondary: string;
    glow: string;
    core: string;
    rayCount: number;
    shockwaveRadius: number;
    smokePlume: boolean;
    shrapnelCount: number;
  } | null>(null);

  const [burstRing, setBurstRing] = useState<{ x: number; y: number; color: string } | null>(null);

  const runIdRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const fxCanvasRef = useRef<HeroFxCanvasHandle | null>(null);

  const pinSpec = resolvePinSkinSpec(previewPinSkinId);
  const moveCatalog =
    getMergedMoveFxCatalog().find((p) => p.id === previewMoveFxId) ||
    getMoveFxPackById(previewMoveFxId);
  const captureCatalog =
    getMergedCaptureFxCatalog().find((p) => p.id === previewCaptureFxId) ||
    getCaptureFxPackById(previewCaptureFxId);

  const resolveDemoSpec = async (fxId: string): Promise<FxPackSpec | null> => {
    if (fxId === 'move_classic' || fxId === 'capture_classic') return null;
    const cached = getCachedPackSync(fxId);
    if (cached) return cached;
    try {
      const downloaded = await downloadAndCacheFxPack(fxId, { timeoutMs: 2200 });
      if (downloaded.ok && downloaded.pack && downloaded.pack.kind !== 'pin') {
        return downloaded.pack;
      }
    } catch {
      // fall through
    }
    return PREVIEW_V2_FALLBACKS[fxId] || null;
  };

  useEffect(() => {
    return () => {
      runIdRef.current++;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      fxCanvasRef.current?.clearAll();
    };
  }, []);

  const animateLoop = (runId: number, durationMs: number, onProgress: (t: number) => void) =>
    new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        if (runIdRef.current === runId) onProgress(1);
        finish();
      }, durationMs + 300);

      const start = performance.now();
      const step = (now: number) => {
        if (done || runIdRef.current !== runId) {
          finish();
          return;
        }
        const t = Math.min(1, (now - start) / Math.max(1, durationMs));
        onProgress(t);
        if (t < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          finish();
        }
      };
      rafRef.current = requestAnimationFrame(step);
    });

  const playDemoSequence = async (kind: 'move' | 'capture' | 'combo') => {
    const runId = ++runIdRef.current;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    setIsPlaying(true);
    fxCanvasRef.current?.clearAll();
    setMoveOverlay(null);
    setCaptureOverlay(null);
    setBurstRing(null);
    setStageShake({ x: 0, y: 0 });
    setHeroX(tileCenterX(0));
    setHeroLift(0);
    setVictimX(tileCenterX(5));
    setVictimLift(0);
    setVictimShake(0);
    setVictimOpacity(1);

    try {
      const [moveSpec, captureSpec] = await Promise.all([
        kind === 'move' || kind === 'combo' ? resolveDemoSpec(previewMoveFxId) : Promise.resolve(null),
        kind === 'capture' || kind === 'combo'
          ? resolveDemoSpec(previewCaptureFxId)
          : Promise.resolve(null),
      ]);

      if (runIdRef.current !== runId) return;

      // Step A: Move Demo (hop across tiles 0 -> 1 -> 2 -> 3 -> 4, leaving every stepped tile burning/active!)
      if (kind === 'move' || kind === 'combo') {
        const stopTile = kind === 'combo' ? 3 : 4;
        const pointsHistory: [number, number][] = [[tileCenterX(0), TRACK_Y]];

        if (moveSpec?.moveFx) {
          fxCanvasRef.current?.emitStepTileEffect(
            tileCenterX(0),
            TRACK_Y,
            moveSpec.moveFx.trailStyle,
            moveSpec.palette,
            1.1
          );
        }

        for (let seg = 0; seg < stopTile; seg++) {
          if (runIdRef.current !== runId) return;
          const x0 = tileCenterX(seg);
          const x1 = tileCenterX(seg + 1);
          const segDur = moveSpec?.durationMs ? Math.max(190, Math.min(260, moveSpec.durationMs)) : 200;

          await animateLoop(runId, segDur, (t) => {
            const eased = 1 - Math.pow(1 - t, 2);
            const curX = x0 + (x1 - x0) * eased;
            const lift = Math.sin(t * Math.PI) * 20;
            setHeroX(curX);
            setHeroLift(lift);

            if (moveSpec?.moveFx) {
              setMoveOverlay({
                style: moveSpec.moveFx.trailStyle,
                pointsPx: [...pointsHistory.slice(-3), [curX, TRACK_Y - lift * 0.25]],
                progress: t,
                primary: moveSpec.palette.primary,
                secondary: moveSpec.palette.secondary,
                glow: moveSpec.palette.glow,
                core: moveSpec.palette.core,
                afterburnerScale: moveSpec.moveFx.afterburnerScale ?? 1.35,
                smokePuffs: moveSpec.moveFx.smokePuffs ?? moveSpec.moveFx.trailStyle === 'flame',
                smokeColor: moveSpec.moveFx.smokeColor ?? '#E2E8F0',
                particleCount: moveSpec.moveFx.particleCount ?? 8,
              });

              fxCanvasRef.current?.emitMoveTrailBurst(
                curX,
                TRACK_Y - lift * 0.35,
                x1 - x0,
                0,
                moveSpec.moveFx.trailStyle,
                moveSpec.palette,
                1.1
              );
            }
          });

          if (runIdRef.current !== runId) return;
          pointsHistory.push([x1, TRACK_Y]);
          tabletopAudio.playHopStep(seg);

          if (moveSpec?.moveFx) {
            fxCanvasRef.current?.emitStepTileEffect(
              x1,
              TRACK_Y,
              moveSpec.moveFx.trailStyle,
              moveSpec.palette,
              1.15
            );
          }
        }
        setMoveOverlay(null);
      } else {
        // Quick hop onto tile 3 before capture demo fires
        await animateLoop(runId, 260, (t) => {
          const eased = 1 - Math.pow(1 - t, 2);
          setHeroX(tileCenterX(0) + (tileCenterX(3) - tileCenterX(0)) * eased);
          setHeroLift(Math.sin(t * Math.PI) * 18);
        });
      }

      if (runIdRef.current !== runId) return;

      // Step B: Capture Finisher Demo (from tile 3 targeting Blue Pawn on tile 5)
      if (kind === 'capture' || kind === 'combo') {
        const fromPt: [number, number] = [tileCenterX(3), TRACK_Y];
        const toPt: [number, number] = [tileCenterX(5), TRACK_Y];

        if (captureSpec?.captureFx) {
          const cf = captureSpec.captureFx;
          const dur = Math.max(440, Math.min(620, captureSpec.durationMs));
          let impactFired = false;

          await animateLoop(runId, dur, (t) => {
            setCaptureOverlay({
              fromPx: fromPt,
              toPx: toPt,
              progress: t,
              delivery: cf.delivery,
              arcHeight: cf.arcHeight,
              showReticle: cf.showReticle,
              primary: captureSpec.palette.primary,
              secondary: captureSpec.palette.secondary,
              glow: captureSpec.palette.glow,
              core: captureSpec.palette.core,
              rayCount: cf.rayCount,
              shockwaveRadius: cf.shockwaveRadius,
              smokePlume: cf.smokePlume ?? cf.delivery === 'projectile',
              shrapnelCount: cf.shrapnelCount ?? 8,
            });

            if (cf.delivery === 'projectile' && t <= 0.56) {
              const ft = t / 0.56;
              const px = fromPt[0] + (toPt[0] - fromPt[0]) * ft;
              const py = fromPt[1] - 8 - Math.sin(ft * Math.PI) * cf.arcHeight;
              fxCanvasRef.current?.emitCaptureFlightSpark(px, py, cf.delivery, captureSpec.palette, 1.05);
            } else if (cf.delivery === 'shield_ricochet') {
              const out = t <= 0.52;
              const u = out ? t / 0.52 : (t - 0.52) / 0.48;
              const sx = out ? fromPt[0] + (toPt[0] - fromPt[0]) * u : toPt[0] + (fromPt[0] - toPt[0]) * u;
              const sy = TRACK_Y - Math.sin(u * Math.PI) * cf.arcHeight;
              fxCanvasRef.current?.emitCaptureFlightSpark(sx, sy - 10, cf.delivery, captureSpec.palette, 1.05);
            } else if (cf.delivery === 'beam' && t >= 0.25 && t <= 0.82) {
              fxCanvasRef.current?.emitCaptureFlightSpark(toPt[0], TRACK_Y - 10, cf.delivery, captureSpec.palette, 1.05);
            }

            const impactMoment =
              (cf.delivery === 'projectile' && t >= 0.56) ||
              (cf.delivery === 'shield_ricochet' && t >= 0.5) ||
              (cf.delivery === 'beam' && t >= 0.28);
            if (impactMoment && !impactFired) {
              impactFired = true;
              fxCanvasRef.current?.emitCaptureImpact(toPt[0], toPt[1], cf.delivery, captureSpec.palette, 1.2);
            }

            const shakeAmt = cf.boardShakePx ?? 3;
            const inImpact =
              (cf.delivery === 'projectile' && t > 0.56) ||
              (cf.delivery === 'beam' && t > 0.28 && t < 0.85) ||
              (cf.delivery === 'shield_ricochet' && t > 0.45 && t < 0.78);
            if (inImpact) {
              setStageShake({
                x: Math.sin(t * Math.PI * 16) * shakeAmt,
                y: Math.cos(t * Math.PI * 12) * shakeAmt * 0.7,
              });
            } else {
              setStageShake({ x: 0, y: 0 });
            }
          });
          setCaptureOverlay(null);
          setStageShake({ x: 0, y: 0 });
        } else {
          // Classic capture burst preview
          fxCanvasRef.current?.emitCaptureImpact(
            toPt[0],
            toPt[1],
            'fallback_burst',
            { primary: '#FACC15', secondary: '#FFE44D', glow: '#FDE047', core: '#FFFFFF' },
            1.0
          );
          setCaptureOverlay({
            fromPx: fromPt,
            toPx: toPt,
            progress: 0.5,
            delivery: 'fallback_burst',
            arcHeight: 16,
            showReticle: false,
            primary: '#FACC15',
            secondary: '#FFE44D',
            glow: '#FDE047',
            core: '#FFFFFF',
            rayCount: 8,
            shockwaveRadius: 34,
            smokePlume: false,
            shrapnelCount: 6,
          });
          await new Promise((r) => setTimeout(r, 220));
          setCaptureOverlay(null);
        }

        if (runIdRef.current !== runId) return;
        tabletopAudio.playCapture();
        setBurstRing({
          x: tileCenterX(5),
          y: TRACK_Y,
          color: captureSpec?.palette.primary || '#FACC15',
        });

        // Knock opponent Blue Pawn away + advance hero onto tile 5
        await animateLoop(runId, 340, (t) => {
          setVictimShake(Math.sin(t * Math.PI * 7) * 5 * (1 - t));
          setVictimLift(Math.sin(t * Math.PI) * 26);
          setVictimX(tileCenterX(5) + t * 56);
          setVictimOpacity(Math.max(0, 1 - t));
          setHeroX(tileCenterX(3) + (tileCenterX(5) - tileCenterX(3)) * Math.min(1, t * 1.15));
          setHeroLift(Math.sin(Math.min(1, t * 1.15) * Math.PI) * 18);
        });
      }

      if (runIdRef.current !== runId) return;
      // Pause briefly so user watches the burning tiles & smoke trail fade organically
      await new Promise((r) => setTimeout(r, 1150));
      if (runIdRef.current !== runId) return;

      // Reset neatly back to ready stance
      setHeroX(tileCenterX(0));
      setHeroLift(0);
      setVictimX(tileCenterX(5));
      setVictimLift(0);
      setVictimShake(0);
      setVictimOpacity(1);
      setBurstRing(null);
    } finally {
      if (runIdRef.current === runId) {
        setIsPlaying(false);
        setMoveOverlay(null);
        setCaptureOverlay(null);
        setStageShake({ x: 0, y: 0 });
      }
    }
  };

  useEffect(() => {
    if (!demoTrigger) return;
    void playDemoSequence(demoTrigger.kind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoTrigger?.nonce]);

  const categoryLabel =
    focusCategory === 'pin'
      ? 'Hero Pin'
      : focusCategory === 'moveFx'
        ? 'Move Trail'
        : 'Capture Finisher';

  return (
    <section
      aria-label="Live FX Preview Theater"
      className="studio-card rounded-3xl p-4 sm:p-5 space-y-3 border-2 border-[#111827] bg-gradient-to-b from-[#FFFFFF] to-[#F8FAFC]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#1D4ED8] uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
            <span>Live Board Preview</span>
            <span className="text-[#94A3B8]">·</span>
            <span className="text-[#475569] normal-case font-semibold truncate">
              {categoryLabel}: <strong className="text-[#111827]">{focusName}</strong>
            </span>
          </div>
          <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
            Preview any pin skin, move trail, or capture finisher live before spending Coins or Gems.
          </p>
        </div>

        <button
          type="button"
          onClick={onUnlockOrEquipFocus}
          className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl font-display font-extrabold text-xs cursor-pointer whitespace-nowrap shrink-0 ${
            focusEquipped
              ? 'bg-[#DCFCE7] text-[#047857] border-2 border-[#10B981]'
              : focusOwned
                ? 'game-btn-blue'
                : 'game-btn-gold'
          }`}
        >
          {focusEquipped ? (
            <>
              <Check className="w-3.5 h-3.5" />
              Equipped: {focusName}
            </>
          ) : focusOwned ? (
            <>Equip {focusName}</>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5" />
              Unlock {focusPrice.toLocaleString()} {focusCurrency === 'gems' ? 'Gems' : 'Coins'}
            </>
          )}
        </button>
      </div>

      {/* Interactive Mini Ludo Track Stage */}
      <div
        className="relative rounded-2xl border-2 border-[#111827] overflow-hidden shadow-inner"
        style={{
          background: 'linear-gradient(180deg, #E0F2FE 0%, #F8FAFC 62%, #E2E8F0 100%)',
          transform:
            stageShake.x !== 0 || stageShake.y !== 0
              ? `translate3d(${stageShake.x.toFixed(1)}px, ${stageShake.y.toFixed(1)}px, 0)`
              : undefined,
        }}
      >
        <div className="relative w-full h-32 sm:h-36">
          <svg viewBox="0 0 420 124" className="w-full h-full block select-none" aria-hidden="true">
          <defs>
            <linearGradient id="preview-pin-metal" x1="0.15" y1="0" x2="0.85" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#F1F5F9" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
            <radialGradient id="preview-red-jewel" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FCA5A5" />
              <stop offset="55%" stopColor="#EC1C24" />
              <stop offset="100%" stopColor="#991B1B" />
            </radialGradient>
            <radialGradient id="preview-blue-jewel" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#93C5FD" />
              <stop offset="55%" stopColor="#0095EB" />
              <stop offset="100%" stopColor="#075985" />
            </radialGradient>
          </defs>

          {/* Subtle tabletop floor strip */}
          <rect x={36} y={TRACK_Y - 26} width={348} height={54} rx={12} fill="#1E293B" opacity={0.1} />

          {/* 6 Crisp Mini Ludo Track Squares */}
          {TRACK_TILES.map((idx) => {
            const tx = TRACK_LEFT + idx * TILE_SIZE;
            const isStart = idx === 0;
            const isStar = idx === 3;
            const fill = isStart ? '#EC1C24' : isStar ? '#E0F2FE' : '#FFFFFF';
            return (
              <g key={`ptile-${idx}`}>
                <rect
                  x={tx}
                  y={TRACK_Y - 22}
                  width={TILE_SIZE}
                  height={46}
                  rx={idx === 0 || idx === 5 ? 8 : 0}
                  fill={fill}
                  stroke="#94A3B8"
                  strokeWidth={1.6}
                />
                {isStart && (
                  <polygon
                    points={`${tx + 27},${TRACK_Y - 9} ${tx + 30},${TRACK_Y - 2} ${tx + 38},${TRACK_Y - 1} ${tx + 32},${TRACK_Y + 4} ${tx + 34},${TRACK_Y + 11} ${tx + 27},${TRACK_Y + 7} ${tx + 20},${TRACK_Y + 11} ${tx + 22},${TRACK_Y + 4} ${tx + 16},${TRACK_Y - 1} ${tx + 24},${TRACK_Y - 2}`}
                    fill="#FFFFFF"
                    opacity={0.9}
                  />
                )}
                {isStar && (
                  <polygon
                    points={`${tx + 27},${TRACK_Y - 9} ${tx + 30},${TRACK_Y - 2} ${tx + 38},${TRACK_Y - 1} ${tx + 32},${TRACK_Y + 4} ${tx + 34},${TRACK_Y + 11} ${tx + 27},${TRACK_Y + 7} ${tx + 20},${TRACK_Y + 11} ${tx + 22},${TRACK_Y + 4} ${tx + 16},${TRACK_Y - 1} ${tx + 24},${TRACK_Y - 2}`}
                    fill="#FFCA28"
                    stroke="#B46B00"
                    strokeWidth={1.1}
                  />
                )}
              </g>
            );
          })}

          {/* Shared v2 Move FX Layer */}
          {moveOverlay && (
            <MoveFxTrailLayer
              style={moveOverlay.style}
              pointsPx={moveOverlay.pointsPx}
              progress={moveOverlay.progress}
              primary={moveOverlay.primary}
              secondary={moveOverlay.secondary}
              glow={moveOverlay.glow}
              core={moveOverlay.core}
              afterburnerScale={moveOverlay.afterburnerScale}
              smokePuffs={moveOverlay.smokePuffs}
              smokeColor={moveOverlay.smokeColor}
              particleCount={moveOverlay.particleCount}
            />
          )}

          {/* Impact Burst Ring */}
          {burstRing && (
            <g transform={`translate(${burstRing.x}, ${burstRing.y - 6})`} className="pointer-events-none">
              <circle cx={0} cy={0} r={22} fill="none" stroke={burstRing.color} strokeWidth={4} opacity={0.85} />
              <circle cx={0} cy={0} r={12} fill={burstRing.color} opacity={0.35} />
            </g>
          )}

          {/* Opponent Blue Target Pawn (Tile 5) */}
          <g transform={`translate(${victimX + victimShake}, ${TRACK_Y})`} opacity={victimOpacity}>
            <ellipse
              cx={0}
              cy={10}
              rx={13 * Math.max(0.55, 1 - victimLift / 48)}
              ry={5.5 * Math.max(0.55, 1 - victimLift / 48)}
              fill="rgba(15,23,42,0.28)"
            />
            <g transform={`translate(0, ${-victimLift})`}>
              <path
                d="M 0 9.5 C -4.8 2.2 -15.6 -6.8 -15.6 -16.4 C -15.6 -25.4 -8.6 -32.2 0 -32.2 C 8.6 -32.2 15.6 -25.4 15.6 -16.4 C 15.6 -6.8 4.8 2.2 0 9.5 Z"
                fill="url(#preview-pin-metal)"
                stroke="#111827"
                strokeWidth={2.2}
              />
              <circle cx={0} cy={-16.6} r={9.8} fill="url(#preview-blue-jewel)" stroke="#075985" strokeWidth={1.7} />
              <ellipse cx={-3.3} cy={-20} rx={3.2} ry={1.9} transform="rotate(-30 -3.3 -20)" fill="#FFFFFF" opacity={0.92} />
            </g>
          </g>

          {/* Hero Red Pawn wearing Previewed Pin Skin */}
          <g transform={`translate(${heroX}, ${TRACK_Y})`}>
            <ellipse
              cx={0}
              cy={10}
              rx={14 * Math.max(0.55, 1 - heroLift / 48)}
              ry={6 * Math.max(0.55, 1 - heroLift / 48)}
              fill="rgba(15,23,42,0.34)"
            />
            <g transform={`translate(0, ${-heroLift})`}>
              <path
                d="M 0 9.5 C -4.8 2.2 -15.6 -6.8 -15.6 -16.4 C -15.6 -25.4 -8.6 -32.2 0 -32.2 C 8.6 -32.2 15.6 -25.4 15.6 -16.4 C 15.6 -6.8 4.8 2.2 0 9.5 Z"
                fill="url(#preview-pin-metal)"
                stroke="#111827"
                strokeWidth={2.2}
              />
              <circle cx={0} cy={-16.6} r={9.8} fill="url(#preview-red-jewel)" stroke="#991B1B" strokeWidth={1.7} />
              <PinSkinEmblem pinSkinId={previewPinSkinId} cx={0} cy={-16.6} />
              {pinSpec.emblem === 'classic' && (
                <ellipse cx={-3.3} cy={-20} rx={3.2} ry={1.9} transform="rotate(-30 -3.3 -20)" fill="#FFFFFF" opacity={0.94} />
              )}
            </g>
          </g>

          {/* Shared v2 Capture Finisher Layer */}
          {captureOverlay && (
            <CaptureFinisherLayer
              fromPx={captureOverlay.fromPx}
              toPx={captureOverlay.toPx}
              progress={captureOverlay.progress}
              delivery={captureOverlay.delivery}
              arcHeight={captureOverlay.arcHeight}
              showReticle={captureOverlay.showReticle}
              primary={captureOverlay.primary}
              secondary={captureOverlay.secondary}
              glow={captureOverlay.glow}
              core={captureOverlay.core}
              rayCount={captureOverlay.rayCount}
              shockwaveRadius={captureOverlay.shockwaveRadius}
              smokePlume={captureOverlay.smokePlume}
              shrapnelCount={captureOverlay.shrapnelCount}
            />
          )}
          </svg>
          <HeroFxCanvasOverlay ref={fxCanvasRef} logicalWidth={420} logicalHeight={124} />
        </div>
      </div>

      {/* Active Loadout Summary + Demo Triggers */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="text-[11px] text-[#475569] flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            Pin: <strong className="text-[#111827]">{pinSpec.name}</strong>
          </span>
          <span className="text-[#CBD5E1]">·</span>
          <span>
            Move: <strong className="text-[#111827]">{moveCatalog.name}</strong>
          </span>
          <span className="text-[#CBD5E1]">·</span>
          <span>
            Capture: <strong className="text-[#111827]">{captureCatalog.name}</strong>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isPlaying}
            onClick={() => void playDemoSequence('move')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl bg-white border-2 border-[#111827] hover:bg-[#FEF9C3] disabled:opacity-60 font-display font-extrabold text-xs text-[#111827] cursor-pointer whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
            <span>Play Move FX</span>
          </button>
          <button
            type="button"
            disabled={isPlaying}
            onClick={() => void playDemoSequence('capture')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl bg-white border-2 border-[#111827] hover:bg-[#FFE4E6] disabled:opacity-60 font-display font-extrabold text-xs text-[#111827] cursor-pointer whitespace-nowrap"
          >
            <Swords className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
            <span>Play Capture FX</span>
          </button>
          <button
            type="button"
            disabled={isPlaying}
            onClick={() => void playDemoSequence('combo')}
            className="col-span-2 sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-xl game-btn-blue font-display font-extrabold text-xs disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>Test Full Combo</span>
          </button>
        </div>
      </div>
    </section>
  );
}
