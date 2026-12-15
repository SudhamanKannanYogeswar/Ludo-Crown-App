import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

export interface PhoneStage3DProps {
  children: React.ReactNode;
  width?: number;
  height?: number;
  tiltYDeg?: number;
  tiltXDeg?: number;
  shakeIntensity?: number;
  zoom?: number;
  glowColor?: string;
}

export const PhoneStage3D: React.FC<PhoneStage3DProps> = ({
  children,
  width = 580,
  height = 1040,
  tiltYDeg = 0,
  tiltXDeg = 0,
  shakeIntensity = 0,
  zoom = 1,
  glowColor = 'rgba(56, 189, 248, 0.35)',
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 140, mass: 0.9 },
  });

  const floatY = Math.sin((frame / fps) * 2.4) * 10;
  const shakeX = shakeIntensity > 0 ? Math.sin(frame * 2.7) * shakeIntensity : 0;
  const shakeY = shakeIntensity > 0 ? Math.cos(frame * 3.1) * shakeIntensity * 0.65 : 0;
  const scale = interpolate(enter, [0, 1], [0.84, 1]) * zoom;

  return (
    <div
      style={{
        perspective: 1600,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          position: 'relative',
          width,
          height,
          borderRadius: 68,
          padding: 16,
          background: 'linear-gradient(145deg, #334155 0%, #0F172A 45%, #1E293B 100%)',
          border: '4px solid #020617',
          boxShadow: `0 36px 80px rgba(2, 6, 23, 0.62), 0 0 90px ${glowColor}, inset 0 2px 2px rgba(255,255,255,0.35)`,
          transform: `translate3d(${shakeX}px, ${floatY + shakeY}px, 0) scale(${scale}) rotateY(${tiltYDeg}deg) rotateX(${tiltXDeg}deg)`,
          transformStyle: 'preserve-3d',
        }}
      >
        {/* Dynamic Island Notch */}
        <div
          style={{
            position: 'absolute',
            top: 28,
            left: '50%',
            transform: 'translateX(-50%)',
            width: 150,
            height: 32,
            borderRadius: 999,
            background: '#020617',
            zIndex: 40,
            boxShadow: 'inset 0 -1px 2px rgba(255,255,255,0.12)',
          }}
        />

        {/* Inner Screen Viewport */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            borderRadius: 54,
            overflow: 'hidden',
            background: '#0F172A',
            border: '2px solid rgba(255,255,255,0.08)',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};
