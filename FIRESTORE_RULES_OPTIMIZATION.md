# Firestore Security Rules Expression-Budget Guide (Ludo Crown)

> **Purpose:** Permanent engineering reference documenting the root cause and fix for the No Mercy `PERMISSION_DENIED` (`Missing or insufficient permissions.`) failure during match start/gameplay updates, and rules authoring guardrails so future powers or modes never re-trigger this issue.

---

## 1. Root Cause Summary

Cloud Firestore Security Rules enforces a **hard per-request limit of 1,000 evaluated expressions**. When a single write exceeds 1,000 expressions, Firestore aborts immediately and returns `PERMISSION_DENIED` — even when every field is valid and even for verified Super Admin accounts.

### Why Only No Mercy `update` Failed (Before vs. After Adding the 5 New Powers)

1. **Classic Ludo (`create` & `update`):**
   - Neither `noMercy` nor `noMercyState` is present, so both optional validators short-circuit immediately.
   - Total evaluated expressions: ~630–730 tokens (well under 1,000) → **always passed**.
2. **No Mercy Waiting Room (`create`):**
   - Only `noMercy` config is written (`noMercyState` does not exist yet).
   - Total evaluated expressions: ~740 tokens → **always passed**.
3. **No Mercy Match Start / Gameplay Turn / Exit (`update`):**
   - **Before adding the 5 new powers (`lucky_six`, `dont_follow`, `landmine_trap`, `wormhole_portal`, `pick_power`):**
     `allow update` re-ran full `isValidRoom(incoming())` + `isValidNoMercyConfig` + the original 17-key `isValidNoMercyState` + repeated `incoming()` / `existing()` helper calls + `diff().affectedKeys()` (~900–980 expressions — right on the razor's edge of the 1,000-expression cap).
   - **After adding the 5 new powers:**
     Adding 4 new optional keys (`luckySix`, `landmines`, `wormholes`, `trailGuards`) and their validation checks pushed `isValidNoMercyState` to ~414 tokens and total `allow update` evaluation to **~1,250+ expressions**, crossing the 1,000-expression cliff on every No Mercy `update` (match start, turns, and exiting/forfeiting active No Mercy rooms).

---

## 2. The Permanent Fix Applied to `firestore.rules`

All Eight Pillars of hardened security remain strictly enforced (verified email, membership, immutable host/code/createdAt, `updatedAt == request.time`, strict allowed keys, bounded list/map sizes, `npx eslint firestore.rules` = 0 errors):

1. **`let` bindings inside `canUpdateRoom(roomId)`:**
   - Computes `inc = request.resource.data`, `cur = resource.data`, and `changed = inc.diff(cur).affectedKeys()` **once** instead of re-invoking `incoming()`, `existing()`, and `.diff()` across every Action branch.
2. **Dedicated `isValidRoomUpdate(inc, cur, changed)`:**
   - Full immutable-field validation (`roomCode` regex, `hostUid` format, `visibility`, `mode`, `maxPlayers`, `entryStake`) runs once on `create` (`isValidRoom`).
   - On `update`, every normal player action restricts modified fields via `changed.hasOnly([...])` and locks `hostUid`, `roomCode`, `createdAt`, and `updatedAt == request.time`.
   - `noMercy` and `noMercyState` validators **only execute when `'noMercy' in changed` or `'noMercyState' in changed`** (O(1) set lookup — avoids deep map/array comparisons and avoids re-validating immutable `noMercy` config on match start and every gameplay turn!).
3. **Streamlined `isValidNoMercyConfig` and `isValidNoMercyState`:**
   - `isValidNoMercyConfig` uses `cfg.size() == 4 && cfg.keys().hasAll([...])` (mathematically equivalent to `hasAll && hasOnly`, halving key-list scans).
   - `isValidNoMercyState` uses `st.size() >= 16 && st.size() <= 21 && st.keys().hasOnly([...])` while keeping strict bounds on all variable-length collections (`mysteryTiles <= 12`, `walls <= 8`, `heldPowers <= 4`, `lastFx <= 12`, `luckySix <= 4`, `landmines <= 8`, `wormholes <= 6`, `trailGuards <= 8`).
4. **Named Database Config in `firebase.json`:**
   - Bound `"firestore": { "database": "ai-studio-bee52bc4-9611-4504-9242-509b9bba5333", "rules": "firestore.rules" }` explicitly so CLI and platform rules deployments always target the active named database.

---

## 3. Guardrails for Future Powers & Game Modes

When adding new powers, board hazards, or game modes in the future:

- **NEVER** re-run full `isValidRoom` + `isValidNoMercyConfig` + `isValidNoMercyState` unconditionally on `rooms/{roomId}` `allow update`. Always gate nested-map validators behind `('fieldName' in changed)`.
- **Avoid double key scans** (`hasAll` + `hasOnly` on the same 15–25 element map). Prefer `size()` + `hasOnly([...])` on nested runtime state maps.
- **Avoid deep equality (`inc.nestedMap == cur.nestedMap`)** on large nested maps or lists — use `!('nestedMap' in changed)` via `inc.diff(cur).affectedKeys()` instead.
- **Keep `allow update` total evaluated tokens well below 600** on the heaviest write path.
- **Always validate rules before deploy:** run `npx eslint firestore.rules` and deploy via `DeployRules` / `deploy_firebase`.

---

## 4. Concurrency & Firebase Free Tier Note

- The **1,000-expression limit is strictly per individual request** — it does **not** restrict simultaneous games or concurrent players.
- Multiple matches can run concurrently on Firebase's free Spark tier (quota: 50,000 reads/day and 20,000 writes/day across the database, roughly 150–300 full multiplayer matches/day before needing Blaze pay-as-you-go).

---

## 5. Related Playbook

- See **`NO_MERCY_POWERS_PLAYBOOK.md`** for the complete end-to-end checklist whenever adding or modifying No Mercy powers (Firestore schema/rules budget, `lastFx.id` type safety, pass-through mechanics, shuffle-bag availability, targeting UX, VFX, and SFX).

