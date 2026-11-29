# Security Specification — Canon 250 Firestore Rules

## 1. Data Invariants

1. **Default-Deny Catch-All**: Any collection or document not explicitly matched under `/users/{userId}` or `/users/{userId}/entries/{mediaId}` is denied for all reads and writes.
2. **Verified Identity Required**: Every write requires an authenticated user with `request.auth.token.email_verified == true`.
3. **Strict Owner Isolation (No PII Leaks)**: No user may read, list, create, update, or delete another user's profile or tracking entries. Listing `/users` is completely forbidden (`allow list: if false`).
4. **Master Gate Relational Sync**: Creating, reading (`get`), or updating a subcollection entry at `/users/{userId}/entries/{mediaId}` requires the parent `/users/{userId}` document to exist. Deleting an entry intentionally omits `parentUserExists` and permits deleting either canonical `^tt[0-9]{7,10}$` or legacy `^(movie|tv)-[0-9]{3}$` docs so an authenticated verified owner can always clean up subcollection documents.
5. **Immutable Identity & Timestamps**: `uid`, `ownerId`, `mediaId`, and `createdAt` cannot be modified after creation. `createdAt` on create and `updatedAt` on update must strictly equal `request.time`.
6. **Strict Schema & Volumetric Bounds**:
   - No ghost/shadow fields (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).
   - `displayName.size() <= 100`, `photoURL.size() <= 500` (must be `""` or match `^https?://.*`), `notes.size() <= 2000`.
   - `personalRating` must be `null` or integer `1..10`.
   - `rewatchCount` must be integer `0..99`.
   - `episodesWatched` must be integer `0..2000`.
   - `mediaId` on create/update/get must match `^tt[0-9]{7,10}$` (length 9..12).
7. **Secure List Queries**: Listing `/users/{userId}/entries` requires `isSignedIn() && userId == request.auth.uid && resource.data.ownerId == request.auth.uid` (no `get()`/`exists()` inside `allow list`).

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Be Rejected)

1. **Unauthenticated Read/Write**: Reading `/users/alice/entries/tt0111161` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Creating `/users/alice` with `auth.uid == 'alice'` and `auth.token.email_verified == false` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Profile Read (PII Isolation)**: User `bob` reading `/users/alice` -> `PERMISSION_DENIED`.
4. **Cross-Tenant Entry Spoofing**: User `bob` creating `/users/alice/entries/tt0111161` with `ownerId: 'bob'` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Own Path**: User `alice` creating `/users/alice/entries/tt0111161` with `ownerId: 'bob'` -> `PERMISSION_DENIED`.
6. **Ghost / Shadow Field Injection**: User `alice` creating `/users/alice` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Orphaned Entry Write (Master Gate Bypass)**: Creating `/users/alice/entries/tt0111161` when `/users/alice` parent document does not exist -> `PERMISSION_DENIED`.
8. **ID Poisoning & Dangerous URL Scheme**: Creating `/users/alice/entries/../../malicious_1500_char_id` or `photoURL: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
9. **Value Poisoning on Rating**: Updating `personalRating` to `999` or `"ten"` -> `PERMISSION_DENIED`.
10. **Denial-of-Wallet Oversized Notes**: Updating `notes` with a 10,000-character string (`> 2000`) -> `PERMISSION_DENIED`.
11. **Immutable Field Tampering**: Updating `createdAt` or `ownerId` or `mediaId` on an existing entry -> `PERMISSION_DENIED`.
12. **Client-Spoofed Timestamp**: Creating or updating with a backdated timestamp instead of `request.time` -> `PERMISSION_DENIED`.
