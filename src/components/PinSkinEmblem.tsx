import React from 'react';
import { FEATURE_FLAGS } from '../config/featureFlags';
import {
  getCachedPinPackSync,
  resolvePinSkinSpec,
} from '../services/fxPackService';

interface PinSkinEmblemProps {
  pinSkinId?: string;
  cx?: number;
  cy?: number;
}

/**
 * Pure inline SVG crest overlay (<1 KB total) rendered inside a pawn's jewel orb.
 * Supports built-in skeleton emblems AND downloaded CDN vector pin add-ons.
 */
export function PinSkinEmblem({ pinSkinId, cx = 0, cy = -16.6 }: PinSkinEmblemProps) {
  if (!FEATURE_FLAGS.HERO_FX_PHASE_1) return null;
  const cachedRemotePin = getCachedPinPackSync(pinSkinId);
  if (cachedRemotePin && cachedRemotePin.layers.length > 0) {
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        {cachedRemotePin.layers.map((layer, idx) => {
          if (layer.type === 'circle') {
            return (
              <circle
                key={idx}
                cx={layer.cx}
                cy={layer.cy}
                r={layer.r}
                fill={layer.fill ?? 'none'}
                stroke={layer.stroke}
                strokeWidth={layer.strokeWidth}
                opacity={layer.opacity}
              />
            );
          }
          if (layer.type === 'rect') {
            return (
              <rect
                key={idx}
                x={layer.x}
                y={layer.y}
                width={layer.width}
                height={layer.height}
                rx={layer.rx}
                fill={layer.fill ?? 'none'}
                stroke={layer.stroke}
                strokeWidth={layer.strokeWidth}
                opacity={layer.opacity}
              />
            );
          }
          if (layer.type === 'polygon') {
            return (
              <polygon
                key={idx}
                points={layer.points}
                fill={layer.fill ?? 'none'}
                stroke={layer.stroke}
                strokeWidth={layer.strokeWidth}
                strokeLinejoin="round"
                opacity={layer.opacity}
              />
            );
          }
          return (
            <path
              key={idx}
              d={layer.d}
              fill={layer.fill ?? 'none'}
              stroke={layer.stroke}
              strokeWidth={layer.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={layer.opacity}
            />
          );
        })}
      </g>
    );
  }

  const spec = resolvePinSkinSpec(pinSkinId);
  if (spec.emblem === 'classic') return null;

  if (spec.emblem === 'remote_vector') {
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle
          cx={0}
          cy={0}
          r={10.4}
          fill={spec.accentPrimary}
          stroke={spec.accentSecondary}
          strokeWidth={1.8}
        />
        <polygon
          points="0,-5.5 1.8,-1.8 5.8,-1.2 2.9,1.6 3.6,5.5 0,3.6 -3.6,5.5 -2.9,1.6 -5.8,-1.2 -1.8,-1.8"
          fill={spec.accentSecondary}
          stroke="#111827"
          strokeWidth={0.7}
          strokeLinejoin="round"
        />
      </g>
    );
  }

  if (spec.emblem === 'aegis') {
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle cx={0} cy={0} r={10.8} fill="none" stroke="#E2E8F0" strokeWidth={2} />
        <circle cx={0} cy={0} r={7.2} fill="none" stroke="#1D4ED8" strokeWidth={1.6} opacity={0.88} />
        <path
          d="M 0 -5.2 L 1.4 -1.6 L 5.2 -1.4 L 2.2 1.1 L 3.2 4.8 L 0 2.7 L -3.2 4.8 L -2.2 1.1 L -5.2 -1.4 L -1.4 -1.6 Z"
          fill="#FFFFFF"
          stroke="#1E293B"
          strokeWidth={0.7}
          strokeLinejoin="round"
        />
      </g>
    );
  }

  if (spec.emblem === 'arc') {
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle cx={0} cy={0} r={10.4} fill="none" stroke="#0F172A" strokeWidth={1.6} />
        <circle cx={0} cy={0} r={7.8} fill="rgba(6, 182, 212, 0.25)" stroke="#22D3EE" strokeWidth={1.6} />
        <polygon
          points="0,-5.4 5.2,3.8 -5.2,3.8"
          fill="#ECFEFF"
          stroke="#0891B2"
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
        <circle cx={0} cy={0.8} r={1.8} fill="#38BDF8" />
      </g>
    );
  }

  if (spec.emblem === 'chrono') {
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle cx={0} cy={0} r={10.8} fill="none" stroke="#F59E0B" strokeWidth={1.8} />
        <rect
          x={-5.2}
          y={-5.2}
          width={10.4}
          height={10.4}
          fill="none"
          stroke="#6EE7B7"
          strokeWidth={1.4}
        />
        <rect
          x={-5.2}
          y={-5.2}
          width={10.4}
          height={10.4}
          transform="rotate(45)"
          fill="none"
          stroke="#A7F3D0"
          strokeWidth={1.4}
        />
        <circle cx={0} cy={0} r={2.3} fill="#ECFDF5" stroke="#059669" strokeWidth={0.9} />
      </g>
    );
  }

  if (spec.emblem === 'striker') {
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle cx={0} cy={0} r={10.6} fill="none" stroke="#FACC15" strokeWidth={1.8} />
        <path
          d="M -6 -2.5 L 0 4.8 L 6 -2.5 L 3.4 -4.5 L 0 -0.4 L -3.4 -4.5 Z"
          fill="#FACC15"
          stroke="#111827"
          strokeWidth={0.8}
          strokeLinejoin="round"
        />
        <circle cx={-3.2} cy={-4.8} r={1.2} fill="#FEF08A" />
        <circle cx={3.2} cy={-4.8} r={1.2} fill="#FEF08A" />
      </g>
    );
  }

  // Phase 2 Seasonal Collectible Chibi Hero Crests (100% original IP, jewel-ring safe)
  if (spec.emblem === 'chibi_titan') {
    // Chibi Iron Warden: emerald-bronze armored helm + twin gold brow plates + glowing visor slit
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle cx={0} cy={0} r={10.8} fill="#065F46" stroke="#F59E0B" strokeWidth={1.8} />
        {/* Armored helm dome */}
        <path
          d="M -7.5 1.2 C -7.5 -6.2 -3.8 -8.6 0 -8.6 C 3.8 -8.6 7.5 -6.2 7.5 1.2 L 5.2 6.8 L -5.2 6.8 Z"
          fill="#10B981"
          stroke="#111827"
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
        {/* Golden brow crown & cheek plates */}
        <path
          d="M -6.8 -1.8 L -2.2 -3.2 L 0 -5.6 L 2.2 -3.2 L 6.8 -1.8 L 5.6 1.2 L 0 0.2 L -5.6 1.2 Z"
          fill="#FBBF24"
          stroke="#78350F"
          strokeWidth={0.8}
          strokeLinejoin="round"
        />
        {/* Glowing chibi reactor visor slit */}
        <rect x={-4.8} y={1.4} width={9.6} height={2.4} rx={1.2} fill="#FEF08A" stroke="#111827" strokeWidth={0.7} />
        <circle cx={0} cy={5.2} r={1.4} fill="#FDE68A" />
      </g>
    );
  }

  if (spec.emblem === 'chibi_aegis') {
    // Chibi Captain Vanguard: cobalt winged helm + crisp white forehead star
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle cx={0} cy={0} r={10.8} fill="#1E3A8A" stroke="#E2E8F0" strokeWidth={1.7} />
        {/* Cute mini side wings */}
        <path d="M -8 -2 L -12 -5.8 L -9.8 0.8 Z" fill="#FFFFFF" stroke="#1E293B" strokeWidth={0.7} />
        <path d="M 8 -2 L 12 -5.8 L 9.8 0.8 Z" fill="#FFFFFF" stroke="#1E293B" strokeWidth={0.7} />
        {/* Chibi cobalt helmet */}
        <path
          d="M -7.4 1.5 C -7.4 -5.8 -4 -8.2 0 -8.2 C 4 -8.2 7.4 -5.8 7.4 1.5 L 5.6 5.6 L -5.6 5.6 Z"
          fill="#2563EB"
          stroke="#0F172A"
          strokeWidth={1}
        />
        {/* Visor cutout & rosy chibi face */}
        <path d="M -4.8 1.8 L 4.8 1.8 L 4.2 5.4 L -4.2 5.4 Z" fill="#FDE68A" stroke="#0F172A" strokeWidth={0.7} />
        <circle cx={-2.1} cy={3.4} r={0.9} fill="#0F172A" />
        <circle cx={2.1} cy={3.4} r={0.9} fill="#0F172A" />
        {/* Bright Vanguard forehead star */}
        <path
          d="M 0 -6.4 L 1.1 -3.6 L 4 -3.5 L 1.7 -1.7 L 2.5 1.1 L 0 -0.6 L -2.5 1.1 L -1.7 -1.7 L -4 -3.5 L -1.1 -3.6 Z"
          fill="#FFFFFF"
          stroke="#1E293B"
          strokeWidth={0.6}
        />
      </g>
    );
  }

  if (spec.emblem === 'chibi_pulse') {
    // Chibi Arc Sentinel: crimson-gold mech faceplate with glowing cyan optic eyes
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle cx={0} cy={0} r={10.8} fill="#991B1B" stroke="#FACC15" strokeWidth={1.8} />
        {/* Crimson helmet dome */}
        <path
          d="M -7.4 2 C -7.4 -5.8 -4.2 -8.4 0 -8.4 C 4.2 -8.4 7.4 -5.8 7.4 2 L 4.8 7 L -4.8 7 Z"
          fill="#DC2626"
          stroke="#111827"
          strokeWidth={1.1}
        />
        {/* Golden chibi faceplate */}
        <path
          d="M -5.8 -2.8 L -2.4 -4 L -1.5 -1.8 L 1.5 -1.8 L 2.4 -4 L 5.8 -2.8 L 4.5 5.2 L -4.5 5.2 Z"
          fill="#FACC15"
          stroke="#78350F"
          strokeWidth={0.8}
          strokeLinejoin="round"
        />
        {/* Glowing cyan optic eyes */}
        <rect x={-4.3} y={-0.6} width={3.1} height={1.9} rx={0.9} fill="#ECFEFF" stroke="#0891B2" strokeWidth={0.7} />
        <rect x={1.2} y={-0.6} width={3.1} height={1.9} rx={0.9} fill="#ECFEFF" stroke="#0891B2" strokeWidth={0.7} />
        {/* Tiny chest reactor triangle */}
        <polygon points="0,2.4 2.4,5.4 -2.4,5.4" fill="#22D3EE" stroke="#0F172A" strokeWidth={0.6} />
      </g>
    );
  }

  if (spec.emblem === 'chibi_mystic') {
    // Chibi Sorcerer Sovereign: astral crimson collar + twin gold horn brow + emerald eye rune
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle cx={0} cy={0} r={10.8} fill="#4C1D95" stroke="#10B981" strokeWidth={1.7} />
        {/* High astral collar cape behind head */}
        <path
          d="M -9 3 L -6.8 -5.5 L 0 -2 L 6.8 -5.5 L 9 3 L 4 6.8 L -4 6.8 Z"
          fill="#BE123C"
          stroke="#FACC15"
          strokeWidth={1}
          strokeLinejoin="round"
        />
        {/* Chibi mystic crown head */}
        <circle cx={0} cy={0.8} r={5.4} fill="#EDE9FE" stroke="#111827" strokeWidth={0.9} />
        {/* Twin golden brow horns */}
        <path
          d="M -5.2 -2.2 Q -2.2 -7.2 0 -4.2 Q 2.2 -7.2 5.2 -2.2"
          fill="none"
          stroke="#FACC15"
          strokeWidth={1.8}
          strokeLinecap="round"
        />
        {/* Glowing emerald mystic diamond rune */}
        <polygon points="0,-5.4 2.4,-2.4 0,0.6 -2.4,-2.4" fill="#10B981" stroke="#ECFDF5" strokeWidth={0.8} />
        <circle cx={-1.9} cy={2} r={0.85} fill="#1E1B4B" />
        <circle cx={1.9} cy={2} r={0.85} fill="#1E1B4B" />
      </g>
    );
  }

  if (spec.emblem === 'crown_sovereign') {
    // 30-Day Crown Pass Tier 30 Exclusive: royal sapphire halo + 5-point golden sovereign crown
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle cx={0} cy={0} r={10.8} fill="#1E3A8A" stroke="#FACC15" strokeWidth={1.9} />
        <circle cx={0} cy={0} r={8.2} fill="none" stroke="#93C5FD" strokeWidth={0.9} opacity={0.8} />
        <path
          d="M -6.4 4.2 L -7.2 -2.6 L -3.2 0.8 L 0 -5.4 L 3.2 0.8 L 7.2 -2.6 L 6.4 4.2 Z"
          fill="#FACC15"
          stroke="#78350F"
          strokeWidth={0.9}
          strokeLinejoin="round"
        />
        <rect x={-6} y={4.2} width={12} height={2} rx={0.9} fill="#FDE047" stroke="#78350F" strokeWidth={0.7} />
        <circle cx={0} cy={-5.8} r={1.25} fill="#FEF9C3" stroke="#92400E" strokeWidth={0.5} />
        <circle cx={0} cy={1.8} r={1.3} fill="#EF4444" />
      </g>
    );
  }

  if (spec.emblem === 'royal_monarch') {
    // Royal Crown Track Tier 30 Exclusive: imperial burgundy halo, twin gold wings, faceted diamond crown
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle cx={0} cy={0} r={10.8} fill="#881337" stroke="#FDE047" strokeWidth={2} />
        <circle cx={0} cy={0} r={8.3} fill="none" stroke="#FDA4AF" strokeWidth={0.85} strokeDasharray="2.2 1.4" />
        <path
          d="M -6.8 3.8 L -7.6 -2.2 L -3.6 0.4 L 0 -6.4 L 3.6 0.4 L 7.6 -2.2 L 6.8 3.8 Z"
          fill="#FDE047"
          stroke="#78350F"
          strokeWidth={0.9}
          strokeLinejoin="round"
        />
        <polygon points="0,-3.2 2.2,0.5 0,3.6 -2.2,0.5" fill="#38BDF8" stroke="#FFFFFF" strokeWidth={0.65} />
        <rect x={-6.2} y={3.9} width={12.4} height={2.1} rx={1} fill="#F59E0B" stroke="#78350F" strokeWidth={0.7} />
        <circle cx={0} cy={-6.6} r={1.3} fill="#FFFFFF" stroke="#B45309" strokeWidth={0.5} />
      </g>
    );
  }

  if (spec.emblem === 'ambassador') {
    // Invite & Earn Exclusive: emerald-gold laurel crest with radiant twin-wing star
    return (
      <g transform={`translate(${cx}, ${cy})`} className="pointer-events-none">
        <circle cx={0} cy={0} r={10.8} fill="#065F46" stroke="#FDE047" strokeWidth={1.9} />
        <path
          d="M -7.5 3.6 Q -9 -2.5 -4.8 -6.2 M 7.5 3.6 Q 9 -2.5 4.8 -6.2"
          fill="none"
          stroke="#6EE7B7"
          strokeWidth={1.8}
          strokeLinecap="round"
        />
        <polygon
          points="0,-6.2 1.8,-1.8 6.4,-1.4 2.8,1.6 3.9,6 0,3.6 -3.9,6 -2.8,1.6 -6.4,-1.4 -1.8,-1.8"
          fill="#FACC15"
          stroke="#111827"
          strokeWidth={0.8}
          strokeLinejoin="round"
        />
        <circle cx={0} cy={0.3} r={1.5} fill="#FEF9C3" />
      </g>
    );
  }

  return null;
}

