import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import { resolveCanonicalMediaId } from '../data/catalog';
import type { TrackerState, UserEntry } from '../types/media';
import { OperationType, handleFirestoreError } from '../utils/firestoreErrors';
import {
  isLegacyMediaId,
  isValidMediaId,
  isValidUid,
  isValidUsername,
  normalizeUsername,
  sanitizeTrackerEntryFields,
  sanitizeUserProfileFields,
} from '../utils/firestorePayloads';

const BATCH_LIMIT = 400;

/**
 * Stable mutable registry of known Firestore document IDs for the active user.
 * Mutated in place on snapshot updates and writes so queued writes never read a stale Set reference.
 */
export interface CloudIdRegistry {
  canonical: Set<string>;
  legacy: Set<string>;
}

export function createCloudIdRegistry(): CloudIdRegistry {
  return {
    canonical: new Set<string>(),
    legacy: new Set<string>(),
  };
}

export function syncCloudIdRegistryInPlace(
  target: CloudIdRegistry,
  nextCanonical: Iterable<string>,
  nextLegacy: Iterable<string>,
): void {
  target.canonical.clear();
  for (const id of nextCanonical) {
    target.canonical.add(id);
  }
  target.legacy.clear();
  for (const id of nextLegacy) {
    target.legacy.add(id);
  }
}

export function clearCloudIdRegistry(target: CloudIdRegistry): void {
  target.canonical.clear();
  target.legacy.clear();
}

/**
 * Signals that a multi-batch Firestore operation committed at least one batch
 * before failing on a later batch, so callers must not claim full rollback.
 */
export class PartialCloudSyncError extends Error {
  readonly partial = true;
  readonly committedBatches: number;
  readonly totalBatches: number;
  readonly causeError: unknown;

  constructor(
    message: string,
    committedBatches: number,
    totalBatches: number,
    causeError: unknown,
  ) {
    super(message);
    this.name = 'PartialCloudSyncError';
    this.committedBatches = committedBatches;
    this.totalBatches = totalBatches;
    this.causeError = causeError;
  }
}

export function isPartialCloudSyncError(error: unknown): error is PartialCloudSyncError {
  return error instanceof PartialCloudSyncError;
}

/** Per-document write queue to eliminate rapid-write setDoc/updateDoc race conditions. */
const entryWriteQueues = new Map<string, Promise<void>>();

/** Per-UID lock to serialize bulk batch writes against single-entry writes. */
const uidBatchLocks = new Map<string, Promise<void>>();

function getErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return '';
}

function waitForPendingEntryWrites(uid: string): Promise<void> {
  const prefix = `${uid}/`;
  const pending: Promise<void>[] = [];
  for (const [key, promise] of entryWriteQueues.entries()) {
    if (key.startsWith(prefix)) {
      pending.push(promise.catch(() => undefined));
    }
  }
  return pending.length > 0 ? Promise.all(pending).then(() => undefined) : Promise.resolve();
}

function enqueueEntryWrite(
  uid: string,
  mediaId: string,
  task: () => Promise<void>,
): Promise<void> {
  const key = `${uid}/${mediaId}`;
  const previousDoc = entryWriteQueues.get(key) ?? Promise.resolve();
  const activeBatch = uidBatchLocks.get(uid) ?? Promise.resolve();
  const next = Promise.all([
    previousDoc.catch(() => undefined),
    activeBatch.catch(() => undefined),
  ]).then(task);
  const cleanup = next.finally(() => {
    if (entryWriteQueues.get(key) === cleanup) {
      entryWriteQueues.delete(key);
    }
  });
  entryWriteQueues.set(key, cleanup);
  return next;
}

function runWithUidBatchLock<T>(uid: string, task: () => Promise<T>): Promise<T> {
  const previousBatch = uidBatchLocks.get(uid) ?? Promise.resolve();
  const run = previousBatch
    .catch(() => undefined)
    .then(() => waitForPendingEntryWrites(uid))
    .then(task);
  const settled = run.then(
    () => undefined,
    () => undefined,
  );
  const cleanup = settled.finally(() => {
    if (uidBatchLocks.get(uid) === cleanup) {
      uidBatchLocks.delete(uid);
    }
  });
  uidBatchLocks.set(uid, cleanup);
  return run;
}

function formatTimestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

/**
 * Resolves a normalized username handle to its bound login email via /usernames/{username}.
 * Returns null if the handle is invalid or does not exist.
 */
export async function lookupEmailByUsername(rawUsername: string): Promise<string | null> {
  const handle = normalizeUsername(rawUsername);
  if (!isValidUsername(handle)) return null;

  const path = `usernames/${handle}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', handle));
    if (!snap.exists()) return null;
    const email = snap.data()?.email;
    return typeof email === 'string' && email.includes('@') ? email : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function isUsernameAvailable(rawUsername: string): Promise<boolean> {
  const handle = normalizeUsername(rawUsername);
  if (!isValidUsername(handle)) return false;

  const path = `usernames/${handle}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', handle));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Reserves a unique lowercase username for the signed-in user at /usernames/{username}.
 * Because firestore.rules forbids updates on /usernames, colliding claims fail cleanly.
 */
export async function reserveUsername(
  uid: string,
  rawUsername: string,
  email: string,
): Promise<string> {
  const handle = normalizeUsername(rawUsername);
  if (!isValidUid(uid) || !isValidUsername(handle)) {
    throw new Error('Username must be 3–24 characters using letters, numbers, periods, or underscores.');
  }
  const normalizedEmail = email.trim().toLowerCase();
  const path = `usernames/${handle}`;
  try {
    await setDoc(doc(db, 'usernames', handle), {
      uid,
      username: handle,
      email: normalizedEmail,
      createdAt: serverTimestamp(),
    });
    return handle;
  } catch (error) {
    if (getErrorCode(error) === 'permission-denied') {
      throw new Error('That username is already taken. Please choose another.');
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function resolveOwnedUsernameFromDisplayName(
  uid: string,
  displayName: string | null | undefined,
): Promise<string> {
  const candidate = normalizeUsername(displayName);
  if (!isValidUsername(candidate)) return '';
  try {
    const snap = await getDoc(doc(db, 'usernames', candidate));
    if (snap.exists() && snap.data()?.uid === uid) {
      return candidate;
    }
  } catch {
    // Ignore transient lookup failures; profile will still initialize cleanly
  }
  return '';
}

export async function ensureUserProfile(user: User): Promise<{ username: string }> {
  if (!isValidUid(user.uid)) return { username: '' };

  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  let exists = false;
  let existingDisplayName: unknown = undefined;
  let existingPhotoURL: unknown = undefined;
  let existingUsername: unknown = undefined;

  try {
    const snap = await getDoc(userRef);
    exists = snap.exists();
    if (exists) {
      const data = snap.data();
      existingDisplayName = data?.displayName;
      existingPhotoURL = data?.photoURL;
      existingUsername = data?.username;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  let resolvedUsername =
    typeof existingUsername === 'string' && isValidUsername(existingUsername)
      ? existingUsername
      : '';

  if (!resolvedUsername) {
    resolvedUsername = await resolveOwnedUsernameFromDisplayName(
      user.uid,
      user.displayName,
    );
  }

  const { displayName, photoURL, username } = sanitizeUserProfileFields({
    displayName: user.displayName,
    photoURL: user.photoURL,
    email: user.email,
    username: resolvedUsername,
  });

  // Skip redundant writes when the stored profile is already up to date.
  if (
    exists &&
    existingDisplayName === displayName &&
    existingPhotoURL === photoURL &&
    existingUsername === username
  ) {
    return { username };
  }

  try {
    if (exists) {
      await updateDoc(userRef, {
        displayName,
        photoURL,
        username,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        photoURL,
        username,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      exists ? OperationType.UPDATE : OperationType.CREATE,
      path,
    );
  }

  return { username };
}

/**
 * Allows an already-verified user (such as a Google Sign-In user) to claim a unique
 * @username handle and link it to their UserProfile document.
 */
export async function claimUsernameForVerifiedUser(
  user: User,
  rawUsername: string,
): Promise<string> {
  if (!user.emailVerified || !user.email) {
    throw new Error('Verify your email address before claiming a username.');
  }
  const handle = normalizeUsername(rawUsername);
  if (!isValidUsername(handle)) {
    throw new Error(
      'Username must be 3–24 characters using letters, numbers, periods, or underscores.',
    );
  }

  const available = await isUsernameAvailable(handle);
  if (!available) {
    throw new Error('That username is already taken. Please choose another.');
  }

  await reserveUsername(user.uid, handle, user.email);

  const userRef = doc(db, 'users', user.uid);
  const { displayName, photoURL, username } = sanitizeUserProfileFields({
    displayName: user.displayName,
    photoURL: user.photoURL,
    email: user.email,
    username: handle,
  });

  try {
    await updateDoc(userRef, {
      displayName,
      photoURL,
      username,
      updatedAt: serverTimestamp(),
    });
    return username;
  } catch (error) {
    // Clean up orphaned reservation if updating the profile fails
    await deleteDoc(doc(db, 'usernames', handle)).catch(() => undefined);
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }
}

export function subscribeUserEntries(
  uid: string,
  onData: (
    state: TrackerState,
    canonicalIds: Set<string>,
    legacyIds: Set<string>,
  ) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `users/${uid}/entries`;
  const entriesQuery = query(
    collection(db, 'users', uid, 'entries'),
    where('ownerId', '==', uid),
  );

  return onSnapshot(
    entriesQuery,
    (snapshot) => {
      const entries: Record<string, UserEntry> = {};
      const canonicalIds = new Set<string>();
      const legacyIds = new Set<string>();

      snapshot.forEach((docSnap) => {
        const rawId = docSnap.id;
        const canonicalId = resolveCanonicalMediaId(rawId);
        if (!canonicalId || !isValidMediaId(canonicalId)) return;

        const isCanonicalDoc = rawId === canonicalId;
        const data = docSnap.data();
        const sanitized = sanitizeTrackerEntryFields({
          watched: Boolean(data.watched),
          watchlist: Boolean(data.watchlist),
          personalRating:
            typeof data.personalRating === 'number' ? data.personalRating : null,
          watchedDate:
            typeof data.watchedDate === 'string' ? data.watchedDate : null,
          rewatchCount:
            typeof data.rewatchCount === 'number' ? data.rewatchCount : 0,
          episodesWatched:
            typeof data.episodesWatched === 'number' ? data.episodesWatched : 0,
          notes: typeof data.notes === 'string' ? data.notes : '',
        });

        if (isCanonicalDoc) {
          canonicalIds.add(canonicalId);
        } else if (isLegacyMediaId(rawId)) {
          legacyIds.add(rawId);
        }
        // Prefer canonical IMDb-ID document over any legacy rank-keyed document
        if (isCanonicalDoc || !entries[canonicalId]) {
          entries[canonicalId] = {
            ...sanitized,
            updatedAt: formatTimestampToIso(data.updatedAt),
          };
        }
      });

      onData({ version: 1, entries }, canonicalIds, legacyIds);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function hasTrackedActivity(entry: UserEntry): boolean {
  return (
    entry.watched ||
    entry.watchlist ||
    entry.personalRating !== null ||
    entry.watchedDate !== null ||
    entry.rewatchCount > 0 ||
    entry.episodesWatched > 0 ||
    entry.notes.trim().length > 0
  );
}

/**
 * Persists a single entry update cleanly in per-document serialized order.
 * Reads the live CloudIdRegistry inside the queued task so snapshot updates
 * can never cause stale-Set no-ops during rapid watch/unwatch toggles.
 */
export async function saveEntryToFirestore(
  uid: string,
  mediaId: string,
  entry: UserEntry,
  registry: CloudIdRegistry,
): Promise<'saved' | 'deleted' | 'noop'> {
  if (!isValidUid(uid) || !isValidMediaId(mediaId)) return 'noop';

  let outcome: 'saved' | 'deleted' | 'noop' = 'noop';

  await enqueueEntryWrite(uid, mediaId, async () => {
    const path = `users/${uid}/entries/${mediaId}`;
    const entryRef = doc(db, 'users', uid, 'entries', mediaId);
    const sanitized = sanitizeTrackerEntryFields(entry);
    const existsInCloud = registry.canonical.has(mediaId);

    // Clean up empty documents instead of leaving ghost rows in Firestore.
    if (!hasTrackedActivity({ ...sanitized, updatedAt: entry.updatedAt })) {
      if (!existsInCloud) {
        outcome = 'noop';
        return;
      }
      try {
        await deleteDoc(entryRef);
        registry.canonical.delete(mediaId);
        outcome = 'deleted';
        return;
      } catch (error) {
        if (getErrorCode(error) === 'not-found') {
          registry.canonical.delete(mediaId);
          outcome = 'deleted';
          return;
        }
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    }

    if (existsInCloud) {
      try {
        await updateDoc(entryRef, {
          ...sanitized,
          updatedAt: serverTimestamp(),
        });
        registry.canonical.add(mediaId);
        outcome = 'saved';
        return;
      } catch (error) {
        if (getErrorCode(error) !== 'not-found') {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    }

    try {
      await setDoc(entryRef, {
        ownerId: uid,
        mediaId,
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      registry.canonical.add(mediaId);
      outcome = 'saved';
    } catch (error) {
      // Recover cleanly if a concurrent tab/request created the document first
      // (security rules forbid modifying createdAt via setDoc on an existing doc).
      const code = getErrorCode(error);
      if (code === 'permission-denied' || code === 'already-exists') {
        try {
          await updateDoc(entryRef, {
            ...sanitized,
            updatedAt: serverTimestamp(),
          });
          registry.canonical.add(mediaId);
          outcome = 'saved';
          return;
        } catch (retryError) {
          handleFirestoreError(retryError, OperationType.UPDATE, path);
        }
      }
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  });

  return outcome;
}

export async function syncEntriesBatchToFirestore(
  uid: string,
  entries: Record<string, UserEntry>,
  registry: CloudIdRegistry,
): Promise<number> {
  if (!isValidUid(uid)) return 0;

  return runWithUidBatchLock(uid, async () => {
    const prepared = Object.entries(entries)
      .filter(([mediaId]) => isValidMediaId(mediaId))
      .map(([mediaId, entry]) => {
        const sanitized = sanitizeTrackerEntryFields(entry);
        const active = hasTrackedActivity({ ...sanitized, updatedAt: entry.updatedAt });
        return { mediaId, sanitized, active };
      })
      .filter(({ mediaId, active }) => active || registry.canonical.has(mediaId));

    if (prepared.length === 0) return 0;

    const totalBatches = Math.ceil(prepared.length / BATCH_LIMIT);
    let committedBatches = 0;
    const path = `users/${uid}/entries`;
    try {
      for (let i = 0; i < prepared.length; i += BATCH_LIMIT) {
        const chunk = prepared.slice(i, i + BATCH_LIMIT);
        const batch = writeBatch(db);

        for (const { mediaId, sanitized, active } of chunk) {
          const entryRef = doc(db, 'users', uid, 'entries', mediaId);
          if (!active) {
            batch.delete(entryRef);
          } else if (registry.canonical.has(mediaId)) {
            batch.update(entryRef, {
              ...sanitized,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(entryRef, {
              ownerId: uid,
              mediaId,
              ...sanitized,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        await batch.commit();
        committedBatches += 1;

        for (const { mediaId, active } of chunk) {
          if (active) {
            registry.canonical.add(mediaId);
          } else {
            registry.canonical.delete(mediaId);
          }
        }
      }
      return prepared.length;
    } catch (error) {
      if (committedBatches > 0) {
        throw new PartialCloudSyncError(
          `Only ${committedBatches} of ${totalBatches} cloud batches succeeded.`,
          committedBatches,
          totalBatches,
          error,
        );
      }
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
}

/**
 * Replaces the user's cloud entries to match an imported JSON backup exactly:
 * upserts active imported entries and deletes omitted canonical & legacy cloud documents.
 */
export async function replaceCloudEntries(
  uid: string,
  importedEntries: Record<string, UserEntry>,
  registry: CloudIdRegistry,
): Promise<number> {
  if (!isValidUid(uid)) return 0;

  return runWithUidBatchLock(uid, async () => {
    const activeImported = Object.entries(importedEntries)
      .filter(([mediaId]) => isValidMediaId(mediaId))
      .map(([mediaId, entry]) => {
        const sanitized = sanitizeTrackerEntryFields(entry);
        const active = hasTrackedActivity({ ...sanitized, updatedAt: entry.updatedAt });
        return { mediaId, sanitized, active };
      })
      .filter((item) => item.active);

    const importedIdSet = new Set(activeImported.map((item) => item.mediaId));

    const canonicalToDelete = Array.from(registry.canonical).filter(
      (id) => isValidMediaId(id) && !importedIdSet.has(id),
    );
    const legacyToDelete = Array.from(registry.legacy).filter((id) =>
      isLegacyMediaId(id),
    );

    type BatchOp =
      | { kind: 'delete-canonical'; mediaId: string }
      | { kind: 'delete-legacy'; mediaId: string }
      | {
          kind: 'upsert';
          mediaId: string;
          sanitized: ReturnType<typeof sanitizeTrackerEntryFields>;
        };

    const ops: BatchOp[] = [
      ...canonicalToDelete.map(
        (mediaId): BatchOp => ({ kind: 'delete-canonical', mediaId }),
      ),
      ...legacyToDelete.map(
        (mediaId): BatchOp => ({ kind: 'delete-legacy', mediaId }),
      ),
      ...activeImported.map(
        ({ mediaId, sanitized }): BatchOp => ({ kind: 'upsert', mediaId, sanitized }),
      ),
    ];

    if (ops.length === 0) return 0;

    const totalBatches = Math.ceil(ops.length / BATCH_LIMIT);
    let committedBatches = 0;
    const path = `users/${uid}/entries`;
    try {
      for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
        const chunk = ops.slice(i, i + BATCH_LIMIT);
        const batch = writeBatch(db);

        for (const op of chunk) {
          const entryRef = doc(db, 'users', uid, 'entries', op.mediaId);
          if (op.kind === 'delete-canonical' || op.kind === 'delete-legacy') {
            batch.delete(entryRef);
          } else if (registry.canonical.has(op.mediaId)) {
            batch.update(entryRef, {
              ...op.sanitized,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(entryRef, {
              ownerId: uid,
              mediaId: op.mediaId,
              ...op.sanitized,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        await batch.commit();
        committedBatches += 1;

        for (const op of chunk) {
          if (op.kind === 'delete-canonical') {
            registry.canonical.delete(op.mediaId);
          } else if (op.kind === 'delete-legacy') {
            registry.legacy.delete(op.mediaId);
          } else {
            registry.canonical.add(op.mediaId);
          }
        }
      }

      return activeImported.length;
    } catch (error) {
      if (committedBatches > 0) {
        throw new PartialCloudSyncError(
          `Only ${committedBatches} of ${totalBatches} cloud batches succeeded.`,
          committedBatches,
          totalBatches,
          error,
        );
      }
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
}

export async function clearAllCloudEntries(
  uid: string,
  registry: CloudIdRegistry,
): Promise<void> {
  if (!isValidUid(uid)) return;

  return runWithUidBatchLock(uid, async () => {
    const canonicalIds = Array.from(registry.canonical).filter((id) =>
      isValidMediaId(id),
    );
    const legacyIds = Array.from(registry.legacy).filter((id) =>
      isLegacyMediaId(id),
    );

    const targets = [
      ...canonicalIds.map((id) => ({ id, isLegacy: false })),
      ...legacyIds.map((id) => ({ id, isLegacy: true })),
    ];
    if (targets.length === 0) return;

    const totalBatches = Math.ceil(targets.length / BATCH_LIMIT);
    let committedBatches = 0;
    const path = `users/${uid}/entries`;

    try {
      for (let i = 0; i < targets.length; i += BATCH_LIMIT) {
        const chunk = targets.slice(i, i + BATCH_LIMIT);
        const batch = writeBatch(db);
        for (const target of chunk) {
          batch.delete(doc(db, 'users', uid, 'entries', target.id));
        }
        await batch.commit();
        committedBatches += 1;
        for (const target of chunk) {
          if (target.isLegacy) {
            registry.legacy.delete(target.id);
          } else {
            registry.canonical.delete(target.id);
          }
        }
      }
    } catch (error) {
      if (committedBatches > 0) {
        throw new PartialCloudSyncError(
          `Only ${committedBatches} of ${totalBatches} cloud clear batches succeeded.`,
          committedBatches,
          totalBatches,
          error,
        );
      }
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  });
}
