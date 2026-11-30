import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  isUsernameAvailable,
  lookupEmailByUsername,
  reserveUsername,
} from '../services/firestoreSync';
import {
  isEmailIdentifier,
  isValidEmailAddress,
  isValidUsername,
  normalizeUsername,
  validatePasswordInput,
} from '../utils/firestorePayloads';

export interface SignUpCredentialsInput {
  username: string;
  email: string;
  password: string;
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isEmailVerified: boolean;
  signingIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signInWithCredentials: (identifier: string, password: string) => Promise<boolean>;
  signUpWithCredentials: (input: SignUpCredentialsInput) => Promise<boolean>;
  sendPasswordReset: (identifier: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshVerificationStatus: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return '';
}

function formatGoogleAuthError(error: unknown): string | null {
  const code = getFirebaseErrorCode(error);

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return null;
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google Sign-In. Please check your connection.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This preview domain is not authorized for sign-in yet.';
  }
  return 'Could not complete Google Sign-In. Please try again.';
}

function formatPasswordAuthError(error: unknown, context: 'signin' | 'signup' | 'reset' | 'verify'): string {
  const code = getFirebaseErrorCode(error);

  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled in Firebase Console yet. Enable Authentication → Sign-in method → Email/Password.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting. Please check your internet connection and try again.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts right now. Please wait a minute before trying again.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled.';
  }

  if (context === 'signup') {
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/weak-password') {
      return 'Please choose a stronger password (at least 8 characters).';
    }
    if (error instanceof Error && error.message) {
      return error.message;
    }
    return 'Could not create your account right now. Please try again.';
  }

  if (context === 'signin') {
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-email'
    ) {
      return 'Invalid username/email or password.';
    }
    return 'Could not sign in right now. Please try again.';
  }

  if (context === 'reset') {
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid username or email address.';
    }
    return 'Could not send a password reset email right now. Please try again.';
  }

  return 'Could not send a verification email right now. Please try again shortly.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isEmailVerified, setIsEmailVerified] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setIsEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setUser(cred.user);
      setIsEmailVerified(Boolean(cred.user.emailVerified));
      return true;
    } catch (error) {
      const msg = formatGoogleAuthError(error);
      if (msg) {
        setAuthError(msg);
      }
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signInWithCredentials = useCallback(
    async (rawIdentifier: string, password: string): Promise<boolean> => {
      setAuthError(null);
      const identifier = rawIdentifier.trim();
      if (!identifier || !password) {
        setAuthError('Enter your username or email and password.');
        return false;
      }

      setSigningIn(true);
      try {
        let emailToUse = identifier.toLowerCase();
        if (!isEmailIdentifier(identifier)) {
          const handle = normalizeUsername(identifier);
          if (!isValidUsername(handle)) {
            setAuthError('Invalid username/email or password.');
            return false;
          }
          const resolvedEmail = await lookupEmailByUsername(handle);
          if (!resolvedEmail) {
            setAuthError('Invalid username/email or password.');
            return false;
          }
          emailToUse = resolvedEmail;
        }

        const cred = await signInWithEmailAndPassword(auth, emailToUse, password);
        if (!cred.user.emailVerified) {
          // Reload once in case the user verified their email right before signing in
          await cred.user.reload().catch(() => undefined);
          if (cred.user.emailVerified) {
            await cred.user.getIdToken(true).catch(() => undefined);
          }
        }
        setUser(cred.user);
        setIsEmailVerified(Boolean(cred.user.emailVerified));
        return true;
      } catch (error) {
        setAuthError(formatPasswordAuthError(error, 'signin'));
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    [],
  );

  const signUpWithCredentials = useCallback(
    async ({ username: rawUsername, email: rawEmail, password }: SignUpCredentialsInput): Promise<boolean> => {
      setAuthError(null);

      const handle = normalizeUsername(rawUsername);
      if (!isValidUsername(handle)) {
        setAuthError(
          'Username must be 3–24 characters using letters, numbers, periods, or underscores (no consecutive periods).',
        );
        return false;
      }

      const email = rawEmail.trim().toLowerCase();
      if (!isValidEmailAddress(email)) {
        setAuthError('Please enter a valid email address.');
        return false;
      }

      const passwordError = validatePasswordInput(password);
      if (passwordError) {
        setAuthError(passwordError);
        return false;
      }

      setSigningIn(true);
      let createdUser: User | null = null;
      try {
        const available = await isUsernameAvailable(handle);
        if (!available) {
          setAuthError('That username is already taken. Please choose another.');
          return false;
        }

        const cred = await createUserWithEmailAndPassword(auth, email, password);
        createdUser = cred.user;

        await updateProfile(createdUser, { displayName: handle }).catch(() => undefined);

        try {
          await reserveUsername(createdUser.uid, handle, email);
        } catch (reserveErr) {
          // Roll back newly created Auth account if username claim lost a race
          await deleteUser(createdUser).catch(() => signOut(auth).catch(() => undefined));
          createdUser = null;
          throw reserveErr;
        }

        await sendEmailVerification(createdUser).catch(() => {
          // Account and username are created; user can click Resend in the Verify view
        });

        setUser(createdUser);
        setIsEmailVerified(Boolean(createdUser.emailVerified));
        return true;
      } catch (error) {
        setAuthError(formatPasswordAuthError(error, 'signup'));
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    [],
  );

  const sendPasswordReset = useCallback(async (rawIdentifier: string): Promise<boolean> => {
    setAuthError(null);
    const identifier = rawIdentifier.trim();
    if (!identifier) {
      setAuthError('Enter your username or email address.');
      return false;
    }

    setSigningIn(true);
    try {
      let emailToUse: string | null = null;
      if (isEmailIdentifier(identifier)) {
        if (!isValidEmailAddress(identifier)) {
          setAuthError('Please enter a valid email address.');
          return false;
        }
        emailToUse = identifier.toLowerCase();
      } else {
        const handle = normalizeUsername(identifier);
        if (isValidUsername(handle)) {
          emailToUse = await lookupEmailByUsername(handle);
        }
      }

      if (emailToUse) {
        try {
          await sendPasswordResetEmail(auth, emailToUse);
        } catch (error) {
          const code = getFirebaseErrorCode(error);
          // Avoid leaking whether an email is registered while still reporting real errors
          if (code !== 'auth/user-not-found') {
            throw error;
          }
        }
      }

      return true;
    } catch (error) {
      setAuthError(formatPasswordAuthError(error, 'reset'));
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    const current = auth.currentUser;
    if (!current) return false;
    try {
      await sendEmailVerification(current);
      return true;
    } catch (error) {
      setAuthError(formatPasswordAuthError(error, 'verify'));
      return false;
    }
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    const current = auth.currentUser;
    if (!current) return false;
    try {
      await current.reload();
      if (current.emailVerified) {
        // Force-refresh ID token so Firestore rules immediately observe email_verified == true
        await current.getIdToken(true);
        setUser(auth.currentUser);
        setIsEmailVerified(true);
        return true;
      }
      setIsEmailVerified(false);
      return false;
    } catch (error) {
      setAuthError(formatPasswordAuthError(error, 'verify'));
      return false;
    }
  }, []);

  const signOutUser = useCallback(async (): Promise<void> => {
    setAuthError(null);
    try {
      await signOut(auth);
      setIsEmailVerified(false);
    } catch {
      setAuthError('Could not sign out right now. Please try again.');
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isEmailVerified,
        signingIn,
        authError,
        clearAuthError,
        signInWithGoogle,
        signInWithCredentials,
        signUpWithCredentials,
        sendPasswordReset,
        resendVerificationEmail,
        refreshVerificationStatus,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
