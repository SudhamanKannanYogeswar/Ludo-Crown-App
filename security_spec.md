# Ludo Crown Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Zero-PII Public Profiles**: `/profiles/{userId}` holds only public game telemetry (`displayName`, `avatarId`, `elo`, `wins`, `league`). No email, phone, or private wallet data is stored in `/profiles`.
2. **Strict Wallet Isolation**: `/userWallets/{userId}` is readable and writable strictly by `request.auth.uid == userId` with verified email. `list` is permanently denied.
3. **Room Membership & Bounded Seats**: `/rooms/{roomId}` restricts `playerUids` and `seats` to at most 4 entries. Only members in `playerUids` can list their own active/private rooms, update seat presence/auto-play state (with unchanged `playerUids` and `seats.size()`), execute moves, or send chat messages. Optional `noMercy` rule configuration is bounded (`enabledPowers` <= 24) and immutable after match start, and optional `noMercyState` is strictly schema-validated with bounded lists/maps (`walls` <= 8, `mysteryTiles` <= 12, `landmines` <= 8, `wormholes` <= 6, `trailGuards` <= 8, `lastFx` <= 12 keys, color-keyed maps <= 4).
4. **Terminal State Locking**: Once a `/rooms/{roomId}` reaches `status == 'finished'` or a `/tournaments/{tournamentId}` reaches `status == 'completed'`, all subsequent updates are rejected.
5. **Master Gate Chat Isolation**: `/rooms/{roomId}/messages/{messageId}` verifies room membership against the parent `/rooms/{roomId}` document via `get()` on `get` and `create`, and validates `roomId == resource.data.roomId` and `senderUid == request.auth.uid`.
6. **Temporal & Immutable Integrity**: `createdAt` and owner fields (`uid`, `hostUid`, `creatorUid`, `roomCode`) are immutable after creation; `createdAt` / `updatedAt` must equal `request.time`.

7. **Super Admin & Delegated QA Role Isolation**: `/admins/{userId}` stores only `{ uid, role ('super_admin' | 'qa_tester'), permissions, displayLabel, grantedByUid, isProtectedRoot, createdAt, updatedAt }` (zero PII). Only the verified primary super admin (`request.auth.token.email_verified == true` matching root email) can bootstrap/protect their root doc (`isProtectedRoot: true`), and any verified `super_admin` can grant, update, or revoke non-root `super_admin` or `qa_tester` docs (`list` restricted strictly to `super_admin`). Regular players can only `get` their own `/admins/{uid}` doc. Scoped `qa_tester` permissions (`grant_resources`, `unlock_cosmetics`, `daily_reset`, `league_simulator`, etc.) are restricted strictly to the tester's own profile/wallet and never grant access to other players' wallets, rooms, or tournaments.

## 2. The "Dirty Dozen+" Adversarial Payloads
1. **Identity Spoofing on Profile Create**: User A attempts to create `/profiles/userB` with `uid: "userB"`. Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection on Profile Update**: User A updates `/profiles/userA` with `{ displayName: "King", isAdmin: true }`. Expected: `PERMISSION_DENIED`.
3. **Private Wallet Snooping**: User A attempts `get` on `/userWallets/userB`. Expected: `PERMISSION_DENIED`.
4. **Private Wallet Collection Scrape**: User A attempts `list` on `/userWallets`. Expected: `PERMISSION_DENIED`.
5. **Oversized String Resource Poisoning**: User A submits a 2,000-char `displayName` or `text` in chat. Expected: `PERMISSION_DENIED`.
6. **Invalid Document ID Poisoning**: User A attempts to create `/rooms/../../../evil$id`. Expected: `PERMISSION_DENIED`.
7. **Unverified Email Write Attempt**: User with `email_verified: false` tries to create a room or profile. Expected: `PERMISSION_DENIED`.
8. **Terminal Room Mutation**: Member tries to overwrite `winnerUid` after `status == 'finished'`. Expected: `PERMISSION_DENIED`.
9. **Unauthorized Room Hijack**: Non-member tries to update `tokens` and `turnIndex` in an active room. Expected: `PERMISSION_DENIED`.
10. **Cross-Room Chat Injection**: Non-member tries to create a message in `/rooms/room1/messages/msg1`. Expected: `PERMISSION_DENIED`.
11. **Backdated Timestamp Forgery**: Client sends `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()`. Expected: `PERMISSION_DENIED`.
12. **Tournament Overfill / Terminal Tamper**: User attempts to append a 9th entrant or modify a `completed` tournament. Expected: `PERMISSION_DENIED`.
13. **Admin Privilege Escalation**: Regular User A attempts to create `/admins/userA` with `{ uid: "userA", role: "super_admin" }`. Expected: `PERMISSION_DENIED`.
14. **Unverified Super-Email Spoof**: Unverified account (`email_verified: false`) claiming super admin email attempts to write `/admins/{uid}`. Expected: `PERMISSION_DENIED`.
15. **Admin Roster Enumeration**: Regular User A attempts `list` on `/admins`. Expected: `PERMISSION_DENIED`.

