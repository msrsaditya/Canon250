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
import { db, testConnection } from '../firebase';
import type { TrackerState, UserEntry } from '../types/media';
import { OperationType, handleFirestoreError } from '../utils/firestoreErrors';
import {
  isValidMediaId,
  isValidUid,
  sanitizeTrackerEntryFields,
  sanitizeUserProfileFields,
} from '../utils/firestorePayloads';

const BATCH_LIMIT = 400;

/** Per-document write queue to eliminate rapid-write setDoc/updateDoc race conditions. */
const entryWriteQueues = new Map<string, Promise<void>>();

function getErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return '';
}

function enqueueEntryWrite(key: string, task: () => Promise<void>): Promise<void> {
  const previous = entryWriteQueues.get(key) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  const cleanup = next.finally(() => {
    if (entryWriteQueues.get(key) === cleanup) {
      entryWriteQueues.delete(key);
    }
  });
  entryWriteQueues.set(key, cleanup);
  return next;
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

export async function ensureUserProfile(user: User): Promise<void> {
  if (!isValidUid(user.uid)) return;
  void testConnection();

  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const { displayName, photoURL } = sanitizeUserProfileFields({
    displayName: user.displayName,
    photoURL: user.photoURL,
    email: user.email,
  });

  let exists = false;
  let existingDisplayName: unknown = undefined;
  let existingPhotoURL: unknown = undefined;

  try {
    const snap = await getDoc(userRef);
    exists = snap.exists();
    if (exists) {
      const data = snap.data();
      existingDisplayName = data?.displayName;
      existingPhotoURL = data?.photoURL;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  // Skip redundant writes when the stored profile is already up to date.
  if (
    exists &&
    existingDisplayName === displayName &&
    existingPhotoURL === photoURL
  ) {
    return;
  }

  try {
    if (exists) {
      await updateDoc(userRef, {
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        photoURL,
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
}

export function subscribeUserEntries(
  uid: string,
  onData: (state: TrackerState, cloudIds: Set<string>) => void,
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
      const cloudIds = new Set<string>();

      snapshot.forEach((docSnap) => {
        const mediaId = docSnap.id;
        if (!isValidMediaId(mediaId)) return;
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

        cloudIds.add(mediaId);
        entries[mediaId] = {
          ...sanitized,
          updatedAt: formatTimestampToIso(data.updatedAt),
        };
      });

      onData({ version: 1, entries }, cloudIds);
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
 * Returns `'deleted'` if an empty entry was removed, `'saved'` if created/updated,
 * or `'noop'` if nothing needed persistence.
 */
export async function saveEntryToFirestore(
  uid: string,
  mediaId: string,
  entry: UserEntry,
  knownCloudIds: Set<string>,
): Promise<'saved' | 'deleted' | 'noop'> {
  if (!isValidUid(uid) || !isValidMediaId(mediaId)) return 'noop';

  let outcome: 'saved' | 'deleted' | 'noop' = 'noop';
  const queueKey = `${uid}/${mediaId}`;

  await enqueueEntryWrite(queueKey, async () => {
    const path = `users/${uid}/entries/${mediaId}`;
    const entryRef = doc(db, 'users', uid, 'entries', mediaId);
    const sanitized = sanitizeTrackerEntryFields(entry);
    const existsInCloud = knownCloudIds.has(mediaId);

    // Clean up empty documents instead of leaving ghost rows in Firestore.
    if (!hasTrackedActivity({ ...sanitized, updatedAt: entry.updatedAt })) {
      if (!existsInCloud) {
        outcome = 'noop';
        return;
      }
      try {
        await deleteDoc(entryRef);
        knownCloudIds.delete(mediaId);
        outcome = 'deleted';
        return;
      } catch (error) {
        if (getErrorCode(error) === 'not-found') {
          knownCloudIds.delete(mediaId);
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
        knownCloudIds.add(mediaId);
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
      knownCloudIds.add(mediaId);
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
          knownCloudIds.add(mediaId);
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
  existingCloudIds: Set<string>,
): Promise<number> {
  if (!isValidUid(uid)) return 0;

  const validPairs = Object.entries(entries).filter(
    ([mediaId, entry]) =>
      isValidMediaId(mediaId) &&
      (hasTrackedActivity(entry) || existingCloudIds.has(mediaId)),
  );

  if (validPairs.length === 0) return 0;

  const path = `users/${uid}/entries`;
  try {
    for (let i = 0; i < validPairs.length; i += BATCH_LIMIT) {
      const chunk = validPairs.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);

      for (const [mediaId, entry] of chunk) {
        const entryRef = doc(db, 'users', uid, 'entries', mediaId);
        const sanitized = sanitizeTrackerEntryFields(entry);
        if (!hasTrackedActivity({ ...sanitized, updatedAt: entry.updatedAt })) {
          batch.delete(entryRef);
        } else if (existingCloudIds.has(mediaId)) {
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

      for (const [mediaId, entry] of chunk) {
        if (hasTrackedActivity(entry)) {
          existingCloudIds.add(mediaId);
        } else {
          existingCloudIds.delete(mediaId);
        }
      }
    }
    return validPairs.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Replaces the user's cloud entries to match an imported JSON backup exactly:
 * upserts active imported entries and deletes omitted cloud documents.
 */
export async function replaceCloudEntries(
  uid: string,
  importedEntries: Record<string, UserEntry>,
  existingCloudIds: Set<string>,
): Promise<number> {
  if (!isValidUid(uid)) return 0;

  const activeImported = Object.entries(importedEntries).filter(
    ([mediaId, entry]) => isValidMediaId(mediaId) && hasTrackedActivity(entry),
  );
  const importedIdSet = new Set(activeImported.map(([id]) => id));

  const idsToDelete = Array.from(existingCloudIds).filter(
    (id) => isValidMediaId(id) && !importedIdSet.has(id),
  );

  type BatchOp =
    | { kind: 'delete'; mediaId: string }
    | { kind: 'upsert'; mediaId: string; entry: UserEntry };

  const ops: BatchOp[] = [
    ...idsToDelete.map((mediaId): BatchOp => ({ kind: 'delete', mediaId })),
    ...activeImported.map(
      ([mediaId, entry]): BatchOp => ({ kind: 'upsert', mediaId, entry }),
    ),
  ];

  if (ops.length === 0) return 0;

  const path = `users/${uid}/entries`;
  try {
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const chunk = ops.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);

      for (const op of chunk) {
        const entryRef = doc(db, 'users', uid, 'entries', op.mediaId);
        if (op.kind === 'delete') {
          batch.delete(entryRef);
        } else {
          const sanitized = sanitizeTrackerEntryFields(op.entry);
          if (existingCloudIds.has(op.mediaId)) {
            batch.update(entryRef, {
              ...sanitized,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(entryRef, {
              ownerId: uid,
              mediaId: op.mediaId,
              ...sanitized,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      await batch.commit();

      for (const op of chunk) {
        if (op.kind === 'delete') {
          existingCloudIds.delete(op.mediaId);
        } else {
          existingCloudIds.add(op.mediaId);
        }
      }
    }

    return activeImported.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearAllCloudEntries(
  uid: string,
  existingCloudIds: Set<string>,
): Promise<void> {
  if (!isValidUid(uid) || existingCloudIds.size === 0) return;

  const ids = Array.from(existingCloudIds).filter((id) => isValidMediaId(id));
  const path = `users/${uid}/entries`;

  try {
    for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
      const chunk = ids.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const mediaId of chunk) {
        batch.delete(doc(db, 'users', uid, 'entries', mediaId));
      }
      await batch.commit();
      for (const mediaId of chunk) {
        existingCloudIds.delete(mediaId);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
