# No Mercy Powers — End-to-End Engineering Playbook (Ludo Crown)

> **Purpose:** Permanent step-by-step checklist to follow EVERY time a new No Mercy power, hazard, or mode is added so we never re-introduce Firestore `PERMISSION_DENIED` errors, duplicate animations, missing powers, or broken targeting.
>
> **Companion Doc:** See `FIRESTORE_RULES_OPTIMIZATION.md` for the full breakdown of the Firestore 1,000-expression rules limit.

---

## 1. Firestore Schema & Security Rules (CHECK FIRST — Prevents `PERMISSION_DENIED`)

Whenever a new power adds a field to `NoMercyRoomState` or increases the total power count:

1. **Check `firestore.rules` -> `isValidNoMercyConfig`:**
   - Verify `cfg.enabledPowers.size() <= 24` still accommodates the new total power count (`ALL_NO_MERCY_POWER_IDS.length`).
2. **Check `firestore.rules` -> `isValidNoMercyState`:**
   - Update `st.keys().hasOnly([...])` AND the `st.size() >= 16 && st.size() <= N` upper bound if adding any optional top-level key.
   - **Rule Budget Guardrail:** NEVER add nested loops, `hasAll` + `hasOnly` double scans, or unconditional `isValidNoMercyState` checks on `allow update`. Keep `allow update` gated by `('noMercyState' in changed)` and well below 600 evaluated expressions (hard Firestore cap is 1,000).
   - Prefer packing minor per-color flags or reusing existing bounded structures over adding many new top-level keys.
3. **Check `src/services/firestoreService.ts` -> `sanitizeNoMercyStateForFirestore`:**
   - Sanitize and size-clamp every new field so writes NEVER exceed `firestore.rules` size bounds.
   - **CRITICAL:** Keep `lastFx.id` as a finite integer **`number`** (NEVER convert it to a string!). Converting `lastFx.id` to a string causes optimistic vs. server snapshot mismatches that replay every animation and sound effect twice.
   - Also keep `normalizeRoomDocSnapshot` normalizing any legacy string `lastFx.id` back to a number.
4. **Always Lint & Deploy Rules After ANY `firestore.rules` Edit:**
   - Verify `firebase.json` still binds `"database": "ai-studio-bee52bc4-9611-4504-9242-509b9bba5333"`.
   - Run `npx eslint firestore.rules` (must have 0 errors) and deploy rules before finishing the turn.

---

## 2. Online Sync & Animation Deduplication (Prevents Double FX / Rollbacks)

1. **Once-Per-Event FX Playback:**
   - `LudoBoard.tsx` (`playedNmFxIdsRef`) and `MatchArena.tsx` (`observedNmFxIdsRef`) deduplicate using a bounded `Set<string>` of `String(fx.id)`.
   - Always pass `key={String(nmFxActive.id)}` to `<NoMercyBoardFx />`.
2. **Optimistic Roll-Phase Power Protection:**
   - `AppContext.tsx` tracks `lastFxId` inside `pendingOptimisticTurnRef` so routine seat-presence heartbeats never revert an in-flight roll-phase power cast.
3. **Bot Animation Pacing:**
   - Register every new `NoMercyFxEvent['powerId']` duration in `getNoMercyFxDurationMs()` (`src/components/NoMercyBoardFx.tsx`) so bots wait for the full VFX duration before rolling the dice.

---

## 3. Gameplay Mechanics & Fairness Checklist

For every new power added to `src/types.ts`, `src/data/noMercyCatalog.ts`, and `src/game/noMercyEngine.ts`:

1. **Pass-Through vs. Exact Landing:**
   - Board traps, portals, walls, trails, and `?` mystery crates must check **`traversedGlobals`** (every outer-track square crossed during the move), not just the final landing tile.
   - Consider chain combos (e.g., Shockwave -5 pushing a pin into a Landmine or Wormhole, or Wormhole exiting onto a Landmine).
2. **Safe Zone & Home Protection:**
   - Never allow offensive strikes, swaps, mines, walls, or portals on `SAFE_TRACK_INDICES` (the 8 safe squares) or inside Home Column (`51..55`) / Home Finish (`56`).
3. **Defense Consistency (Shield vs. Shadow Dodge):**
   - Route offensive/disruptive hits through `tryAbsorbPowerHit(nextNoMercy, targetColor)`.
   - When blocked by `'dodge'`, call `applyShadowDodgeSidestep(...)` so Shadow Dodge performs its signature +2 forward sidestep.
4. **Full Deck Availability (No Invisible Powers):**
   - Add the new power ID to `NO_MERCY_POWER_CATALOG` (which feeds `ALL_NO_MERCY_POWER_IDS` and `DEFAULT_CUSTOM_DRAFT_POWERS`).
   - Add it to `LEADER_DEFENSE_POOL` or `HUNTER_ATTACK_POOL` if appropriate for Chase the Leader.
   - Verify `pickRandomPowerForSeat` shuffle-bag automatically rotates it into `?` Mystery Crates, and add smart usage logic in `chooseNoMercyBotAction` (including Wild Pick variety).
5. **Zero-Waste Casting Guards:**
   - Add preconditions in `MatchArena.tsx` (`handleSelectPower`) so players cannot accidentally waste the power when no valid target exists or when the same buff is already primed.
   - Mirror the readiness check in `NoMercyPowerHud.tsx` (`isPowerReadyNow`) so the dock softens unready powers and only pulses ready recommendations.

---

## 4. Mobile-First Targeting, VFX, SFX & Copy Checklist

1. **Targeting Ergonomics (`LudoBoard.tsx` + `NoMercyPowerHud.tsx`):**
   - Track-tile targeting overlays MUST render in the **top SVG layer above all pins** so crowded pins never block taps on mobile.
   - Pin-targeting powers should expose 1-tap quick pin chips in `NoMercyPowerHud.tsx` (`quickPinTargets`).
   - Update targeting prompt strings in `NoMercyPowerHud.tsx` to clearly explain pass-through or multi-step behavior.
2. **VFX & Audio:**
   - Add dedicated high-impact Canvas VFX in `src/components/NoMercyBoardFx.tsx` and register its duration in `getNoMercyFxDurationMs`.
   - Add board shake trigger in `LudoBoard.tsx` if it is a heavy impact power.
   - Add audio hook in `playNoMercySfx` (`src/components/MatchArena.tsx`) and synth in `src/game/sound.ts`.
3. **HUD Icons & Counter Guide:**
   - Add icon mapping in `NoMercyPowerIcon` (`NoMercyPowerHud.tsx`) and counter/safe-star metadata in `POWER_COUNTER_INFO`.
   - Keep descriptions in `noMercyCatalog.ts` short, accurate, and jargon-free.

---

## 5. Final Verification Before Shipping Any Power Update

- [ ] `npx eslint firestore.rules` passes with 0 errors (and deployed if `firestore.rules` changed)
- [ ] `compile_applet` (Vite production build) passes cleanly
- [ ] `lint_applet` (`tsc --noEmit`) passes cleanly
- [ ] Test **both** Classic Ludo and No Mercy (Classic Chaos, Custom Powers, Battle Royale, Chase the Leader) — start match, cast new power, cross board hazard, loot `?` crate, exit/rematch.
