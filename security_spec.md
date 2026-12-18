# Security Specification — Footbito Social Football Manager

## 1. Data Invariants
1. **PII Isolation**: User email addresses reside exclusively under `/users/{userId}/private/{docId}` and are readable/writable only by `request.auth.uid == userId`.
2. **League Privacy**: A league document and its subcollections (`members`, `minigameScores`, `feed`) are readable only by approved members (`request.auth.uid in memberUids`), pending applicants (on the league doc), or the league admin.
3. **Admin Authority**: Only the league's `adminId` (or bootstrapped platform admin with verified email) can approve/reject members, change league status (`lobby` -> `active` -> `offseason`), or replace bots.
4. **Immutable Ownership & Timestamps**: `adminId`, `leagueId`, `userId`, and `createdAt` cannot be forged or overwritten after creation; `createdAt`/`updatedAt` must equal `request.time`.
5. **Bounded Arrays & Strict Schemas**: `memberUids` and `pendingUids` are strictly bounded to `<= 20` items (matching the 10–20 team cap). Every write validates strict `keys().hasAll(...)` / `hasOnly(...)`, string lengths, and ID regex patterns.
6. **Minigame Integrity**: A manager can only write their own `minigameScores` (`userId == request.auth.uid`), with `attemptsUsed` strictly `1..3` and `bestScore` non-negative integer `<= 100000`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Rejected)
1. **PII Leak Read**: Non-owner attempting `get` on `/users/{victimUid}/private/info`.
2. **Shadow Field Injection**: Creating a `/users/{uid}` doc with extra ghost field `isAdmin: true`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting to create a league.
4. **ID Poisoning**: Creating `/leagues/{1500_char_garbage_id}` violating `isValidId()`.
5. **Identity Spoofing on League Create**: Creating a league with `adminId: "someone_else"`.
6. **Non-Member League Read**: Outsider attempting `get` or `list` on `/leagues/{leagueId}` where their UID is not in `memberUids`.
7. **Unauthorized Status Skip**: Non-admin member attempting to update league `status` from `lobby` to `active`.
8. **Immutable Field Tamper**: League admin attempting to overwrite `createdAt` or `adminId`.
9. **Array Overflow**: Updating `memberUids` with 25 UIDs (`> 20` cap).
10. **Minigame Attempt Exploit**: Submitting `attemptsUsed: 99` or `bestScore: 999999999` or spoofing another user's `userId`.
11. **Value Poisoning on Update**: Updating `status` to a boolean `true` instead of an allowed enum string.
12. **Forged Timestamp**: Creating a feed event with a backdated client timestamp instead of `request.time`.
