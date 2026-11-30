# Security Specification — Canon 250 Firestore Rules

## 1. Data Invariants

1. **Default-Deny Catch-All**: Any collection or document not explicitly matched under `/usernames/{username}`, `/users/{userId}`, or `/users/{userId}/entries/{mediaId}` is denied for all reads and writes.
2. **Verified Identity Required for Cloud Sync**: Every write to `/users/{userId}` and `/users/{userId}/entries/{mediaId}` requires an authenticated user with `request.auth.token.email_verified == true`.
3. **Strict Owner Isolation (No Directory Scraping)**: No user may read, list, create, update, or delete another user's profile or tracking entries. Listing `/users` and `/usernames` is completely forbidden (`allow list: if false`).
4. **Username Reservation Integrity (`/usernames/{username}`)**:
   - Single-document `get` is permitted only for syntactically valid handles (`^[a-z0-9][a-z0-9._]{1,22}[a-z0-9]$`, 3–24 chars) to enable pre-auth username-to-email lookup on static hosting.
   - `create` requires `isSignedIn()`, exact `uid == request.auth.uid`, `email == request.auth.token.email.lower()`, `username == path`, and `createdAt == request.time`.
   - `update` is always denied (`allow update: if false`) so reservations are immutable.
   - `delete` is allowed only for the owner (`existing().uid == request.auth.uid`).
5. **Master Gate Relational Sync**: Creating, reading (`get`), or updating a subcollection entry at `/users/{userId}/entries/{mediaId}` requires the parent `/users/{userId}` document to exist. Deleting an entry intentionally omits `parentUserExists` and permits deleting either canonical `^tt[0-9]{7,10}$` or legacy `^(movie|tv)-[0-9]{3}$` docs so an authenticated verified owner can always clean up subcollection documents.
6. **Immutable Identity & Timestamps**: `uid`, `ownerId`, `mediaId`, and `createdAt` cannot be modified after creation. `createdAt` on create and `updatedAt` on update must strictly equal `request.time`.
7. **Strict Schema & Volumetric Bounds**:
   - No ghost/shadow fields (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).
   - `displayName.size() <= 100`, `photoURL.size() <= 500` (must be `""` or match `^https?://.*`), `username` must be `""` or match `^[a-z0-9][a-z0-9._]{1,22}[a-z0-9]$`, `notes.size() <= 2000`.
   - `personalRating` must be `null` or number `1..10` (tenths precision `1.0..10.0`).
   - `rewatchCount` must be integer `0..99`.
   - `episodesWatched` must be integer `0..2000`.
   - `mediaId` on create/update/get must match `^tt[0-9]{7,10}$` (length 9..12).
8. **Secure List Queries**: Listing `/users/{userId}/entries` requires `isSignedIn() && userId == request.auth.uid && resource.data.ownerId == request.auth.uid` (no `get()`/`exists()` inside `allow list`).

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Be Rejected)

1. **Unauthenticated Profile/Entry Read/Write**: Reading `/users/alice/entries/tt0111161` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Cloud Write**: Creating `/users/alice` with `auth.uid == 'alice'` and `auth.token.email_verified == false` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Profile Read (PII Isolation)**: User `bob` reading `/users/alice` -> `PERMISSION_DENIED`.
4. **Username Collection Scraping**: Listing `/usernames` as any user or unauthenticated client -> `PERMISSION_DENIED`.
5. **Username Hijacking / Email Spoofing**: User `bob` creating `/usernames/alice_handle` with `uid: 'alice'` or `email: 'victim@example.com'` (not matching `request.auth.token.email.lower()`) -> `PERMISSION_DENIED`.
6. **Username Reservation Overwrite / Mutation**: User `alice` or `bob` updating an existing `/usernames/john_doe` document -> `PERMISSION_DENIED`.
7. **Cross-Tenant Entry Spoofing & Identity Spoofing**: User `bob` creating `/users/alice/entries/tt0111161` or `alice` setting `ownerId: 'bob'` -> `PERMISSION_DENIED`.
8. **Ghost / Shadow Field Injection**: Creating `/users/alice` or `/usernames/jane_doe` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
9. **Orphaned Entry Write (Master Gate Bypass)**: Creating `/users/alice/entries/tt0111161` when `/users/alice` parent document does not exist -> `PERMISSION_DENIED`.
10. **ID Poisoning & Dangerous URL Scheme**: Creating `/users/alice/entries/../../malicious_1500_char_id`, `/usernames/A..B`, or `photoURL: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
11. **Value Poisoning & Oversized Notes**: Updating `personalRating` to `999` or `"ten"`, or `notes` with 10,000 chars (`> 2000`) -> `PERMISSION_DENIED`.
12. **Immutable Field Tampering & Spoofed Timestamps**: Updating `createdAt`, `ownerId`, or `mediaId`, or passing a client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
