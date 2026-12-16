import React from 'react';
import { Composition } from 'remotion';
import {
  EXACT_GAMEPLAY_SCENARIOS,
  ExactGameplayReel,
  exactGameplayReelSchema,
} from './compositions/ExactGameplayReel';
import { GameplayClipReel, gameplayClipReelSchema } from './compositions/GameplayClipReel';
import { LudoCrownLaunchReel, ludoCrownLaunchReelSchema } from './compositions/LudoCrownLaunchReel';
import { NoMercyViralHook, noMercyViralHookSchema } from './compositions/NoMercyViralHook';
import { PowerSpotlight, powerSpotlightSchema } from './compositions/PowerSpotlight';
import { ReelModesShowcase, reelModesShowcaseSchema } from './compositions/ReelModesShowcase';
import { StoreLaunchTrailer, storeLaunchTrailerSchema } from './compositions/StoreLaunchTrailer';
import { Team2v2Comeback, team2v2ComebackSchema } from './compositions/Team2v2Comeback';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* 1. FLAGSHIP 18s Instagram Launch Reel (9:16 · 1080×1920 · 60fps · 18s) */}
      <Composition
        id="LudoCrownLaunchReel"
        component={LudoCrownLaunchReel}
        durationInFrames={18 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={ludoCrownLaunchReelSchema}
        defaultProps={{
          gameplayClipPath: '',
          clipStartSeconds: 0,
          keepClipAudio: false,
          ctaText: 'PLAY FREE ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          enableSfx: true,
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 2. Dedicated Power Reel: Wormhole Rift (Day 14) */}
      <Composition
        id="ReelPowerWormhole"
        component={PowerSpotlight}
        durationInFrames={12 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={powerSpotlightSchema}
        defaultProps={{
          powerDay: 14,
          ctaText: 'PLAY FREE ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          enableSfx: true,
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 3. Dedicated Power Reel: Orbital Strike (Day 1) */}
      <Composition
        id="ReelPowerOrbitalStrike"
        component={PowerSpotlight}
        durationInFrames={12 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={powerSpotlightSchema}
        defaultProps={{
          powerDay: 1,
          ctaText: 'PLAY FREE ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          enableSfx: true,
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 4. Dedicated Power Reel: Cluster Grenade (Day 2) */}
      <Composition
        id="ReelPowerClusterGrenade"
        component={PowerSpotlight}
        durationInFrames={12 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={powerSpotlightSchema}
        defaultProps={{
          powerDay: 2,
          ctaText: 'PLAY FREE ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          enableSfx: true,
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 5. Dedicated Power Reel: Quantum Swap (Day 13) */}
      <Composition
        id="ReelPowerQuantumSwap"
        component={PowerSpotlight}
        durationInFrames={12 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={powerSpotlightSchema}
        defaultProps={{
          powerDay: 13,
          ctaText: 'PLAY FREE ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          enableSfx: true,
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 6. Dedicated 4 Modes + 2v2 Partner Assist Reel (13s · 60fps) */}
      <Composition
        id="ReelModesShowcase"
        component={ReelModesShowcase}
        durationInFrames={13 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={reelModesShowcaseSchema}
        defaultProps={{
          ctaText: 'PLAY FREE ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          enableSfx: true,
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 7. Dynamic 17-Day Powers Series Generator (Any Day 1-17) */}
      <Composition
        id="PowerSpotlight"
        component={PowerSpotlight}
        durationInFrames={12 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={powerSpotlightSchema}
        defaultProps={{
          powerDay: 1,
          ctaText: 'PLAY FREE ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          enableSfx: true,
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 8. Left The Safe Star Viral Hook Reel (9:16 · 14s) */}
      <Composition
        id="NoMercyViralHook"
        component={NoMercyViralHook}
        durationInFrames={14 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={noMercyViralHookSchema}
        defaultProps={{
          hookText: 'LEFT THE SAFE STAR...',
          twistText: 'UNTIL NO MERCY HITS!',
          ctaText: 'PLAY FREE ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 9. 2v2 Partner Assist Comeback Reel (9:16 · 13s) */}
      <Composition
        id="Team2v2Comeback"
        component={Team2v2Comeback}
        durationInFrames={13 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={team2v2ComebackSchema}
        defaultProps={{
          hookText: 'TAG YOUR LUDO PARTNER',
          ctaText: 'PLAY 2v2 ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 10. Real Gameplay Screen-Recording Wrapper (9:16 · 15s) */}
      <Composition
        id="GameplayClipReel"
        component={GameplayClipReel}
        durationInFrames={15 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={gameplayClipReelSchema}
        defaultProps={{
          clipFileName: '',
          topBadge: 'REAL GAMEPLAY · NO MERCY',
          hookHeadline: 'WATCH THIS INSANE LUDO COMEBACK',
          midCallout: 'WAIT FOR THE PLOT TWIST...',
          ctaText: 'PLAY FREE ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          clipStartSeconds: 0,
          keepClipAudio: true,
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 11. Google Play Store Launch Trailer (9:16 · 15s) */}
      <Composition
        id="StoreLaunchTrailer"
        component={StoreLaunchTrailer}
        durationInFrames={15 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={storeLaunchTrailerSchema}
        defaultProps={{
          ctaText: 'PLAY FREE ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 12. Instagram / LinkedIn / X Feed Video (4:5 · 1080×1350 · 15s) */}
      <Composition
        id="StoreLaunchTrailer4x5"
        component={StoreLaunchTrailer}
        durationInFrames={15 * 60}
        fps={60}
        width={1080}
        height={1350}
        schema={storeLaunchTrailerSchema}
        defaultProps={{
          ctaText: 'PLAY FREE ON GOOGLE PLAY',
          handleText: '@LudoCrownGame',
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 13–20. Exact Gameplay Recreation Series (8 × 18s · 9:16 · 1080×1920 · 60fps) */}
      {EXACT_GAMEPLAY_SCENARIOS.map((item) => (
        <Composition
          key={item.compositionId}
          id={item.compositionId}
          component={ExactGameplayReel}
          durationInFrames={18 * 60}
          fps={60}
          width={1080}
          height={1920}
          schema={exactGameplayReelSchema}
          defaultProps={{
            scenario: item.scenario,
            ctaText: 'PLAY FREE ON GOOGLE PLAY',
            handleText: '@LudoCrownGame',
            enableSfx: true,
            audioTrackPath: '',
            showSafeZones: false,
          }}
        />
      ))}
    </>
  );
};
