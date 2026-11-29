import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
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
import type { TrackerState, UserEntry } from '../types/media';
import { OperationType, handleFirestoreError } from '../utils/firestoreErrors';
import {
  isValidMediaId,
  isValidUid,
  sanitizeTrackerEntryFields,
  sanitizeUserProfileFields,
} from '../utils/firestorePayloads';

const BATCH_LIMIT = 400;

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
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const { displayName, photoURL } = sanitizeUserProfileFields({
    displayName: user.displayName,
    photoURL: user.photoURL,
    email: user.email,
  });

  let exists = false;
  try {
    const snap = await getDoc(userRef);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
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

export async function saveEntryToFirestore(
  uid: string,
  mediaId: string,
  entry: UserEntry,
  existsInCloud: boolean,
): Promise<void> {
  if (!isValidUid(uid) || !isValidMediaId(mediaId)) return;
  const path = `users/${uid}/entries/${mediaId}`;
  const entryRef = doc(db, 'users', uid, 'entries', mediaId);
  const sanitized = sanitizeTrackerEntryFields(entry);

  if (existsInCloud) {
    try {
      await updateDoc(entryRef, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
      return;
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: unknown }).code)
          : '';
      if (code !== 'not-found') {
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
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function hasTrackedActivity(entry: UserEntry): boolean {
  return (
    entry.watched ||
    entry.watchlist ||
    entry.personalRating !== null ||
    entry.rewatchCount > 0 ||
    entry.episodesWatched > 0 ||
    entry.notes.trim().length > 0
  );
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
        if (existingCloudIds.has(mediaId)) {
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
    }
    return validPairs.length;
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
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
