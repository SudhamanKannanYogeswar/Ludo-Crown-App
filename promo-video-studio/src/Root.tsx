import React from 'react';
import { Composition } from 'remotion';
import { GameplayClipReel, gameplayClipReelSchema } from './compositions/GameplayClipReel';
import { NoMercyViralHook, noMercyViralHookSchema } from './compositions/NoMercyViralHook';
import { PowerSpotlight, powerSpotlightSchema } from './compositions/PowerSpotlight';
import { StoreLaunchTrailer, storeLaunchTrailerSchema } from './compositions/StoreLaunchTrailer';
import { Team2v2Comeback, team2v2ComebackSchema } from './compositions/Team2v2Comeback';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* 1. Flagship Viral Hook Reel (9:16 · 1080×1920 · 60fps · 14s) */}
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
          ctaText: 'PLAY FREE · CLASSIC & NO MERCY',
          handleText: '@LudoCrownGame',
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 2. 17-Day Powers Series Generator (9:16 · 1080×1920 · 60fps · 12s) */}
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
          ctaText: 'COMMENT WHICH POWER NEXT!',
          handleText: '@LudoCrownGame',
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 3. 2v2 Partner Assist Comeback Reel (9:16 · 1080×1920 · 60fps · 13s) */}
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
          ctaText: 'TEAM UP 2v2 · PLAY FREE',
          handleText: '@LudoCrownGame',
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 4. Real Gameplay Screen-Recording Wrapper (9:16 · 1080×1920 · 60fps · 15s) */}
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
          ctaText: 'PLAY LUDO CROWN FREE',
          handleText: '@LudoCrownGame',
          clipStartSeconds: 0,
          keepClipAudio: true,
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 5. App Store & Google Play Launch Trailer (9:16 · 1080×1920 · 60fps · 15s) */}
      <Composition
        id="StoreLaunchTrailer"
        component={StoreLaunchTrailer}
        durationInFrames={15 * 60}
        fps={60}
        width={1080}
        height={1920}
        schema={storeLaunchTrailerSchema}
        defaultProps={{
          ctaText: 'DOWNLOAD LUDO CROWN',
          handleText: '@LudoCrownGame',
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />

      {/* 6. Instagram / LinkedIn / X Feed Video (4:5 · 1080×1350 · 60fps · 15s) */}
      <Composition
        id="StoreLaunchTrailer4x5"
        component={StoreLaunchTrailer}
        durationInFrames={15 * 60}
        fps={60}
        width={1080}
        height={1350}
        schema={storeLaunchTrailerSchema}
        defaultProps={{
          ctaText: 'DOWNLOAD LUDO CROWN',
          handleText: '@LudoCrownGame',
          audioTrackPath: '',
          showSafeZones: false,
        }}
      />
    </>
  );
};
