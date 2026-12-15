import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const POWERS = [
  { day: 1, slug: 'orbital-strike', name: 'Orbital Strike', desc: 'Vaporize any exposed opponent pin on the outer track straight back to yard.' },
  { day: 2, slug: 'cluster-grenade', name: 'Cluster Grenade', desc: 'Blast any track tile and knock out every exposed rival within ±2 squares.' },
  { day: 3, slug: 'shockwave-5', name: 'Shockwave -5', desc: 'Shove any rival outer-track pin 5 painful steps backward.' },
  { day: 4, slug: 'sky-lightning', name: 'Sky Lightning', desc: 'Summon 2 random lightning bolts across the board to zap exposed pins!' },
  { day: 5, slug: 'plasma-landmine', name: 'Plasma Landmine', desc: 'Arm a lethal mine on any tile. Detonates when rivals land on OR cross it!' },
  { day: 6, slug: 'iron-shield', name: 'Iron Shield', desc: 'Absorbs the next Orbital Strike, grenade blast, knockback, or capture.' },
  { day: 7, slug: 'shadow-dodge', name: 'Shadow Dodge', desc: 'Evades the next attack or capture and ninja-sidesteps +2 tiles forward!' },
  { day: 8, slug: 'barricade-wall', name: 'Barricade Wall', desc: 'Drop a 7-turn barrier on the track. Rivals cannot cross or land on it!' },
  { day: 9, slug: 'aegis-cleanse', name: 'Aegis Cleanse', desc: 'Melts any Freeze immediately and wraps your team in an Iron Shield.' },
  { day: 10, slug: 'dont-follow', name: "Don't Follow", desc: 'Ignites a 3-tile fire wall behind your pin for 2 moves — rivals cannot cross!' },
  { day: 11, slug: 'cryo-freeze', name: 'Cryo Freeze', desc: 'Encases every opponent in ice, skipping their next turn!' },
  { day: 12, slug: 'uno-reverse', name: 'Uno Reverse', desc: 'Reverses table turn order clockwise ↔ counter-clockwise (bonus skip in 1v1).' },
  { day: 13, slug: 'quantum-swap', name: 'Quantum Swap', desc: 'Swap your outer-track pin with any exposed rival pin outside Safe Zones!' },
  { day: 14, slug: 'wormhole-rift', name: 'Wormhole Rift', desc: 'Link Start & End portals for 9 turns. Crossing either warps pins instantly!' },
  { day: 15, slug: 'nitro-overdrive', name: 'Nitro Overdrive', desc: 'Adds +4 turbo bonus steps to your next dice roll this turn!' },
  { day: 16, slug: 'lucky-6', name: 'Lucky 6', desc: 'Guarantees your next roll is a 6 and never triggers the Triple-6 penalty!' },
  { day: 17, slug: 'pick-your-power', name: 'Pick Your Power', desc: 'Choose any active power from the match deck on the spot!' },
];

const startDay = Math.max(1, Number(process.argv[2] || 1));
const endDay = Math.min(17, Number(process.argv[3] || 17));
const handle = process.env.REEL_HANDLE || '@LudoCrownGame';
const audioTrackPath = process.env.REEL_AUDIO || '';

const outDir = path.resolve(process.cwd(), 'out', 'series-17');
fs.mkdirSync(outDir, { recursive: true });

const captions = [];

for (const item of POWERS) {
  if (item.day < startDay || item.day > endDay) continue;

  const dayStr = String(item.day).padStart(2, '0');
  const outFile = path.join(outDir, `Day-${dayStr}-${item.slug}.mp4`);
  const propsJson = JSON.stringify({
    powerDay: item.day,
    handleText: handle,
    audioTrackPath,
    showSafeZones: false,
  });

  console.log(`\n🎬 Rendering Day ${dayStr}/17: ${item.name} -> ${outFile}`);
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  execFileSync(
    npxCmd,
    [
      'remotion',
      'render',
      'src/index.ts',
      'PowerSpotlight',
      outFile,
      `--props=${propsJson}`,
      '--codec=h264',
      '--pixel-format=yuv420p',
    ],
    { stdio: 'inherit' }
  );

  captions.push(
    [
      `=== DAY ${dayStr}/17: ${item.name} (Day-${dayStr}-${item.slug}.mp4) ===`,
      `Day ${item.day}/17 of Ludo Crown No Mercy Powers: ${item.name}! 🔥🎲`,
      item.desc,
      '',
      '▶ Available FREE on Google Play Store',
      '🌐 Play Web: gen-lang-client-0829075952.web.app',
      `Tag a friend who would rage quit if you hit them with ${item.name} 👇`,
      `Follow ${handle} for Day ${Math.min(17, item.day + 1)}!`,
      '#LudoCrown #NoMercyLudo #LudoGame #GooglePlay #AndroidGames #GamingReels #BoardGames',
      '',
    ].join('\n')
  );
}

const captionFile = path.join(outDir, 'social-captions.txt');
fs.writeFileSync(captionFile, captions.join('\n'), 'utf8');
console.log(`\n✅ Done! Videos and captions saved to: ${outDir}`);
