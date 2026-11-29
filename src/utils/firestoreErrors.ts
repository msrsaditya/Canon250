import { auth } from '../firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getFriendlyErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  let innerMessage = raw;
  let emailVerified: boolean | undefined = auth.currentUser?.emailVerified;

  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (typeof parsed.error === 'string') {
      innerMessage = parsed.error;
    }
    if (typeof parsed.authInfo?.emailVerified === 'boolean') {
      emailVerified = parsed.authInfo.emailVerified;
    }
  } catch {
    // Not a JSON-serialized FirestoreErrorInfo
  }

  const lower = innerMessage.toLowerCase();
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Cloud storage quota was temporarily exceeded. Please try again later or export a JSON backup.';
  }
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    if (auth.currentUser && emailVerified === false) {
      return 'Your account email must be verified before saving changes to cloud sync.';
    }
    return 'Your session does not have permission to access this cloud record. Please sign in again.';
  }
  if (lower.includes('offline') || lower.includes('network')) {
    return 'Unable to reach cloud sync right now. Check your connection and try again.';
  }
  return 'Something went wrong while syncing your tracker data. Please try again.';
}
