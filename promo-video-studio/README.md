# Ludo Crown — Remotion Video-as-Code Promo Studio (Option 2)

This folder is **100% isolated** from the Ludo Crown web, iOS, and Android builds (**0 KB** added to your App Store / Google Play app).

It renders broadcast-quality **1080×1920 @ 60fps H.264 MP4** videos for:
- Instagram Reels, YouTube Shorts & TikTok (`9:16`)
- Instagram / LinkedIn / X Feed (`4:5`)
- Apple App Store App Previews & Google Play Feature Videos (`15s`)

---

## Path A — Run Locally Inside AWS Kiro (Fastest Editing & Live Preview)

### Step 1: Open the studio folder in AWS Kiro
1. Export or clone your Ludo Crown repo onto your laptop.
2. Open the repo in **AWS Kiro** and open the integrated terminal (`Ctrl + \`` or `Cmd + \``).
3. Move into the isolated studio folder:
   ```bash
   cd promo-video-studio
   ```

### Step 2: Install dependencies (one-time)
```bash
npm install
```
> **Office laptop note:** If `npm install` is blocked by corporate proxy/IT policy, skip straight to **Path B (GitHub Actions Cloud Render)** below — zero local installs required!

### Step 3: Open the Live Visual Timeline Studio
```bash
npm run studio
```
Your browser opens **Remotion Studio** with all 5 ready-to-edit compositions:
1. **`NoMercyViralHook`** (14s · 9:16) — Classic Ludo → Orbital Strike twist → 4-Suit Power Fan → End-Card
2. **`PowerSpotlight`** (12s · 9:16) — Switch `powerDay` (`1` to `17`) in the right sidebar to preview every No Mercy power
3. **`GameplayClipReel`** (15s · 9:16) — Wraps your real phone screen recording inside a 3D floating iPhone + kinetic viral captions
4. **`StoreLaunchTrailer`** (15s · 9:16) — Clean App Store & Play Store launch montage
5. **`StoreLaunchTrailer4x5`** (15s · 4:5) — Feed-ratio launch video

In the right sidebar you can edit **Hook text, CTA, Handle, Power Day, and Safe-Zone guides** live, and even ask **AWS Kiro** to tweak animations, timing, or add new scenes!

### Step 4: Drop in Real Ludo Crown Gameplay Clips & Music (Optional — Huge Viral Boost!)
1. Screen-record a 10–15 second crazy No Mercy moment on your phone.
2. Copy the video to `promo-video-studio/public/clips/gameplay.mp4`.
3. In Remotion Studio → select **`GameplayClipReel`** → set **`clipFileName`** to `clips/gameplay.mp4`.
4. *(Optional)* Put a royalty-free track in `promo-video-studio/public/audio/bgm.mp3` and set **`audioTrackPath`** to `audio/bgm.mp3` (or leave blank to attach trending audio directly inside Instagram Reels / TikTok).

### Step 5: Render 60fps MP4 Videos
Render any single reel from the terminal:
```bash
npm run render:viral       # -> out/ludo-crown-viral-hook.mp4
npm run render:clip        # -> out/ludo-crown-gameplay-reel.mp4
npm run render:store       # -> out/ludo-crown-store-preview.mp4
npm run render:store-4x5   # -> out/ludo-crown-feed-4x5.mp4
```

### Step 6: Batch-Render All 17 Daily Power Reels + Captions in 1 Command!
```bash
npm run render:all-17
```
Or render a few days at a time (e.g., Days 1–5):
```bash
node scripts/render-all-17-powers.mjs 1 5
```
All MP4s plus a ready-to-copy `social-captions.txt` file are saved to `promo-video-studio/out/series-17/`.

---

## Path B — Render in the Cloud via GitHub Actions (Zero Office-Laptop IT Friction)

If your office laptop blocks local Chromium/FFmpeg downloads:
1. Push your repo to **GitHub**.
2. Open your repo on GitHub → click the **Actions** tab.
3. Select **Render Ludo Crown Promo Reel (Cloud)** on the left.
4. Click **Run workflow** → pick your template, Power Day (1–17), CTA, and Handle → click **Run workflow**.
5. Wait ~60–90 seconds, click the finished run, and download the **60fps H.264 MP4** directly to your phone or laptop!
