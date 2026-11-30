import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  AtSign,
  Cloud,
  Eye,
  EyeOff,
  LogOut,
  MailCheck,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { claimUsernameForVerifiedUser } from '../services/firestoreSync';
import { getFriendlyErrorMessage } from '../utils/firestoreErrors';
import { isValidUsername, normalizeUsername } from '../utils/firestorePayloads';

type AuthFormMode = 'signin' | 'signup' | 'reset';

interface AccountModalProps {
  onClose: () => void;
  cloudSyncing: boolean;
  cloudReady: boolean;
  cloudError: string | null;
  syncedEntryCount: number;
  localActivityCount: number;
  importingLocal: boolean;
  profileUsername: string;
  onUsernameClaimed: (username: string) => void;
  onSyncLocalToCloud: () => void;
  onRetrySync: () => void;
}

const RESEND_COOLDOWN_SECONDS = 60;

function getInitials(name: string | null | undefined, email: string | null | undefined): string {
  const source = (name && name.trim()) || (email && email.split('@')[0]) || 'C';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function AccountModal({
  onClose,
  cloudSyncing,
  cloudReady,
  cloudError,
  syncedEntryCount,
  localActivityCount,
  importingLocal,
  profileUsername,
  onUsernameClaimed,
  onSyncLocalToCloud,
  onRetrySync,
}: AccountModalProps) {
  const {
    user,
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
  } = useAuth();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<AuthFormMode>('signin');
  const [identifier, setIdentifier] = useState<string>('');
  const [signupUsername, setSignupUsername] = useState<string>('');
  const [signupEmail, setSignupEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [resetIdentifier, setResetIdentifier] = useState<string>('');
  const [resetSent, setResetSent] = useState<boolean>(false);

  const [checkingVerification, setCheckingVerification] = useState<boolean>(false);
  const [resendingEmail, setResendingEmail] = useState<boolean>(false);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  const [claimDraft, setClaimDraft] = useState<string>('');
  const [claimingUsername, setClaimingUsername] = useState<boolean>(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);

  useDialogA11y(dialogRef, onClose);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const switchMode = (nextMode: AuthFormMode) => {
    clearAuthError();
    setMode(nextMode);
    setPassword('');
    setShowPassword(false);
    setResetSent(false);
    if (nextMode === 'reset' && identifier.trim() && !resetIdentifier.trim()) {
      setResetIdentifier(identifier.trim());
    }
  };

  const handleGoogleSignIn = async () => {
    const ok = await signInWithGoogle();
    if (ok) {
      clearAuthError();
    }
  };

  const handleSignInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await signInWithCredentials(identifier, password);
    if (ok) {
      setPassword('');
    }
  };

  const handleSignUpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await signUpWithCredentials({
      username: signupUsername,
      email: signupEmail,
      password,
    });
    if (ok) {
      setPassword('');
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setVerifyNotice('Verification link sent — check your inbox (and spam folder).');
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await sendPasswordReset(resetIdentifier);
    if (ok) {
      setResetSent(true);
    }
  };

  const handleRefreshVerification = async () => {
    setVerifyNotice(null);
    setCheckingVerification(true);
    try {
      const verified = await refreshVerificationStatus();
      if (!verified) {
        setVerifyNotice(
          'Not verified yet — click the link in your email inbox (check Spam too), then tap Refresh again.',
        );
      }
    } finally {
      setCheckingVerification(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0 || resendingEmail) return;
    setVerifyNotice(null);
    setResendingEmail(true);
    try {
      const sent = await resendVerificationEmail();
      if (sent) {
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        setVerifyNotice('Verification email sent. Check your inbox and spam folder.');
      }
    } finally {
      setResendingEmail(false);
    }
  };

  const handleClaimUsername = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !isEmailVerified) return;
    setClaimError(null);
    setClaimSuccess(null);

    const handle = normalizeUsername(claimDraft);
    if (!isValidUsername(handle)) {
      setClaimError(
        'Username must be 3–24 characters using letters, numbers, periods, or underscores (no consecutive periods).',
      );
      return;
    }

    setClaimingUsername(true);
    try {
      const claimed = await claimUsernameForVerifiedUser(user, handle);
      onUsernameClaimed(claimed);
      setClaimDraft('');
      setClaimSuccess(`Claimed @${claimed}`);
    } catch (err) {
      setClaimError(
        err instanceof Error && err.message && !err.message.startsWith('{')
          ? err.message
          : getFriendlyErrorMessage(err),
      );
    } finally {
      setClaimingUsername(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    onClose();
  };

  const pendingHandle =
    user?.displayName && isValidUsername(normalizeUsername(user.displayName))
      ? normalizeUsername(user.displayName)
      : '';

  const modalTitle = user
    ? isEmailVerified
      ? 'Your Account'
      : 'Verify Your Email'
    : mode === 'signup'
      ? 'Create Account'
      : mode === 'reset'
        ? 'Reset Password'
        : 'Sign In to Canon 250';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative z-10 w-full sm:max-w-md max-h-[90dvh] flex flex-col bg-[#111318] border-t sm:border border-[#22252F] rounded-t-2xl sm:rounded-lg shadow-2xl overflow-hidden focus:outline-none"
      >
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[#1E212B] shrink-0">
          <div className="flex items-center gap-2.5">
            {user && !isEmailVerified ? (
              <MailCheck className="w-4 h-4 text-[#F5C518]" aria-hidden="true" />
            ) : (
              <Cloud className="w-4 h-4 text-[#F5C518]" aria-hidden="true" />
            )}
            <h2
              id="account-modal-title"
              className="font-serif text-lg font-medium text-[#F3F2EE]"
            >
              {modalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center text-[#8E919E] hover:text-white rounded-md hover:bg-[#1B1E26] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5 overflow-y-auto overscroll-y-contain">
          {!user ? (
            <>
              {mode !== 'reset' && (
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-2 border-b border-[#1E212B] -mt-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'signin'}
                    onClick={() => switchMode('signin')}
                    className={`relative pb-3 text-sm font-medium transition-colors cursor-pointer ${
                      mode === 'signin'
                        ? 'text-[#F3F2EE]'
                        : 'text-[#8E919E] hover:text-[#D6D6D2]'
                    }`}
                  >
                    Sign In
                    {mode === 'signin' && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EAB308]"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'signup'}
                    onClick={() => switchMode('signup')}
                    className={`relative pb-3 text-sm font-medium transition-colors cursor-pointer ${
                      mode === 'signup'
                        ? 'text-[#F3F2EE]'
                        : 'text-[#8E919E] hover:text-[#D6D6D2]'
                    }`}
                  >
                    Create Account
                    {mode === 'signup' && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EAB308]"
                      />
                    )}
                  </button>
                </div>
              )}

              {authError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs text-[#FCA5A5] bg-[#2B1719] border border-[#5B252A] rounded-md leading-relaxed"
                >
                  {authError}
                </div>
              )}

              {mode === 'signin' && (
                <form onSubmit={handleSignInSubmit} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-signin-identifier"
                      className="block text-xs font-medium text-[#B7B9C2]"
                    >
                      Username or email
                    </label>
                    <input
                      id="auth-signin-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="john_doe or name@example.com"
                      disabled={signingIn}
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm text-[#F3F2EE] placeholder:text-[#666A78] bg-[#161920] border border-[#282C38] focus:border-[#EAB308] focus:outline-none rounded-md transition-colors"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="auth-signin-password"
                        className="block text-xs font-medium text-[#B7B9C2]"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-xs text-[#9A9CA6] hover:text-[#F5C518] transition-colors cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="auth-signin-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        disabled={signingIn}
                        className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 text-base sm:text-sm text-[#F3F2EE] placeholder:text-[#666A78] bg-[#161920] border border-[#282C38] focus:border-[#EAB308] focus:outline-none rounded-md transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center text-[#8E919E] hover:text-[#F3F2EE] rounded cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={signingIn}
                    className="w-full min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] active:scale-[0.98] disabled:opacity-60 rounded-md transition-all duration-150 cursor-pointer"
                  >
                    {signingIn ? 'Signing in…' : 'Sign In'}
                  </button>
                </form>
              )}

              {mode === 'signup' && (
                <form onSubmit={handleSignUpSubmit} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-signup-username"
                      className="block text-xs font-medium text-[#B7B9C2]"
                    >
                      Username
                    </label>
                    <input
                      id="auth-signup-username"
                      type="text"
                      value={signupUsername}
                      onChange={(e) => setSignupUsername(e.target.value)}
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="john_doe"
                      disabled={signingIn}
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm font-mono text-[#F3F2EE] placeholder:text-[#666A78] bg-[#161920] border border-[#282C38] focus:border-[#EAB308] focus:outline-none rounded-md transition-colors"
                    />
                    <p className="text-[11px] text-[#7D8190]">
                      3–24 chars: letters, numbers, periods, or underscores
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-signup-email"
                      className="block text-xs font-medium text-[#B7B9C2]"
                    >
                      Email
                    </label>
                    <input
                      id="auth-signup-email"
                      type="email"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="name@example.com"
                      disabled={signingIn}
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm text-[#F3F2EE] placeholder:text-[#666A78] bg-[#161920] border border-[#282C38] focus:border-[#EAB308] focus:outline-none rounded-md transition-colors"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-signup-password"
                      className="block text-xs font-medium text-[#B7B9C2]"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="auth-signup-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="new-password"
                        placeholder="At least 8 characters"
                        disabled={signingIn}
                        className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 text-base sm:text-sm text-[#F3F2EE] placeholder:text-[#666A78] bg-[#161920] border border-[#282C38] focus:border-[#EAB308] focus:outline-none rounded-md transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center text-[#8E919E] hover:text-[#F3F2EE] rounded cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={signingIn}
                    className="w-full min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] active:scale-[0.98] disabled:opacity-60 rounded-md transition-all duration-150 cursor-pointer"
                  >
                    {signingIn ? 'Creating account…' : 'Create Account'}
                  </button>

                  <p className="text-[11px] text-[#8E919E] leading-relaxed">
                    We&apos;ll send a verification link to your email before activating cloud
                    sync. Existing local progress stays safe and can be merged anytime.
                  </p>
                </form>
              )}

              {mode === 'reset' && (
                <div className="space-y-4">
                  {resetSent ? (
                    <div className="bg-[#161920] border border-[#272B38] rounded-md p-4 space-y-2">
                      <p className="text-sm font-medium text-[#F3F2EE]">
                        Check your email
                      </p>
                      <p className="text-xs text-[#9A9CA6] leading-relaxed">
                        If an account matches that username or email, we&apos;ve sent a password
                        reset link. Be sure to check your spam folder as well.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleResetSubmit} className="space-y-4" noValidate>
                      <p className="text-xs text-[#9A9CA6] leading-relaxed">
                        Enter your username or email address and we&apos;ll send you a link to
                        reset your password.
                      </p>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="auth-reset-identifier"
                          className="block text-xs font-medium text-[#B7B9C2]"
                        >
                          Username or email
                        </label>
                        <input
                          id="auth-reset-identifier"
                          type="text"
                          value={resetIdentifier}
                          onChange={(e) => setResetIdentifier(e.target.value)}
                          autoComplete="username"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          placeholder="john_doe or name@example.com"
                          disabled={signingIn}
                          className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm text-[#F3F2EE] placeholder:text-[#666A78] bg-[#161920] border border-[#282C38] focus:border-[#EAB308] focus:outline-none rounded-md transition-colors"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={signingIn}
                        className="w-full min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] active:scale-[0.98] disabled:opacity-60 rounded-md transition-all duration-150 cursor-pointer"
                      >
                        {signingIn ? 'Sending reset link…' : 'Send Reset Link'}
                      </button>
                    </form>
                  )}

                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium text-[#9A9CA6] hover:text-[#F3F2EE] transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Back to Sign In</span>
                  </button>
                </div>
              )}

              {mode !== 'reset' && (
                <>
                  <div className="relative flex items-center py-0.5">
                    <div className="flex-1 border-t border-[#1E212B]" />
                    <span className="px-3 text-[11px] uppercase tracking-wider text-[#6F7382]">
                      or
                    </span>
                    <div className="flex-1 border-t border-[#1E212B]" />
                  </div>

                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium bg-[#161920] text-[#F3F2EE] hover:bg-[#1D212B] border border-[#2B2F3C] active:scale-[0.98] disabled:opacity-60 rounded-md transition-all duration-150 cursor-pointer"
                  >
                    <svg
                      className="w-4 h-4 shrink-0"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3c-1.07.72-2.45 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.25v3.1A12 12 0 0 0 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.25 14.27A7.21 7.21 0 0 1 4.88 12c0-.79.14-1.56.37-2.27v-3.1H1.25A12 12 0 0 0 0 12c0 1.94.46 3.77 1.25 5.37l4-3.1Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.25 6.63l4 3.1C6.2 6.88 8.86 4.76 12 4.76Z"
                      />
                    </svg>
                    <span>
                      {signingIn ? 'Connecting…' : 'Continue with Google'}
                    </span>
                  </button>
                </>
              )}
            </>
          ) : !isEmailVerified ? (
            <>
              <div className="bg-[#161920] border border-[#2B2F3C] rounded-md p-4 space-y-2">
                <p className="text-sm text-[#F3F2EE] font-medium">
                  Confirm your email to activate cloud sync
                </p>
                <p className="text-xs text-[#9A9CA6] leading-relaxed">
                  We sent a verification link to{' '}
                  <span className="text-[#F3F2EE] font-medium">{user.email}</span>
                  {pendingHandle ? (
                    <>
                      {' '}
                      for{' '}
                      <span className="font-mono text-[#F5C518]">@{pendingHandle}</span>
                    </>
                  ) : null}
                  . Open the link in your inbox, then tap refresh below.
                </p>
                <p className="text-xs text-[#7D8190] leading-relaxed">
                  You can keep tracking titles locally in this browser while waiting — cloud
                  sync turns on automatically once verified.
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs text-[#FCA5A5] bg-[#2B1719] border border-[#5B252A] rounded-md"
                >
                  {authError}
                </div>
              )}

              {verifyNotice && (
                <div
                  role="status"
                  className="px-3.5 py-2.5 text-xs text-[#E8DFC8] bg-[#191610] border border-[#3E3217] rounded-md leading-relaxed"
                >
                  {verifyNotice}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={checkingVerification}
                  onClick={handleRefreshVerification}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] active:scale-[0.98] disabled:opacity-60 rounded-md transition-all duration-150 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${checkingVerification ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {checkingVerification
                      ? 'Checking verification…'
                      : "I've Verified — Refresh"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={resendingEmail || resendCooldown > 0}
                  onClick={handleResendVerification}
                  className="w-full min-h-[42px] inline-flex items-center justify-center px-4 py-2 text-xs font-medium text-[#D6D6D2] hover:text-white bg-[#161920] hover:bg-[#1D212B] border border-[#2B2F3C] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  {resendingEmail ? (
                    'Sending verification email…'
                  ) : resendCooldown > 0 ? (
                    <span className="font-mono tabular-nums">
                      Resend available in {resendCooldown}s
                    </span>
                  ) : (
                    'Resend Verification Email'
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#1E212B]">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#FCA5A5] bg-[#1A1619] border border-[#442529] hover:bg-[#241517] rounded-md transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] sm:min-h-0 px-4 py-2 text-xs font-medium text-[#D6D6D2] hover:text-white bg-[#181B22] border border-[#2B2F3C] rounded-md transition-colors cursor-pointer"
                >
                  Continue Locally
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3.5 pb-4 border-b border-[#1E212B]">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName ?? 'Profile avatar'}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-[#2D3240] shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-[#1C202A] border border-[#2D3240] flex items-center justify-center font-mono text-xs font-semibold text-[#F5C518] shrink-0">
                    {getInitials(profileUsername || user.displayName, user.email)}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#F3F2EE] truncate">
                    {user.displayName || profileUsername || 'User'}
                  </p>
                  {profileUsername && (
                    <p className="text-xs font-mono text-[#F5C518] truncate">
                      @{profileUsername}
                    </p>
                  )}
                  {user.email && (
                    <p className="text-xs text-[#9A9CA6] truncate">
                      {user.email}
                    </p>
                  )}
                </div>
              </div>

              <div className="bg-[#161920] border border-[#252934] rounded-md p-3.5 space-y-1">
                <p className="text-xs font-medium text-[#F3F2EE]">
                  {cloudSyncing ? 'Syncing cloud library…' : 'Cloud Sync Active'}
                </p>
                <p className="text-xs text-[#9A9CA6] font-mono tabular-nums">
                  {syncedEntryCount} tracked{' '}
                  {syncedEntryCount === 1 ? 'title' : 'titles'} saved in your
                  cloud library
                </p>
              </div>

              {(authError || cloudError) && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs text-[#FCA5A5] bg-[#2B1719] border border-[#5B252A] rounded-md flex flex-col gap-2"
                >
                  <span>{authError || cloudError}</span>
                  {cloudError && (
                    <div>
                      <button
                        type="button"
                        onClick={onRetrySync}
                        className="px-2.5 py-1 text-xs font-semibold text-[#F3F2EE] bg-[#441E22] hover:bg-[#5B252A] border border-[#7A3239] rounded transition-colors cursor-pointer"
                      >
                        Retry sync
                      </button>
                    </div>
                  )}
                </div>
              )}

              {!profileUsername && cloudReady && (
                <form
                  onSubmit={handleClaimUsername}
                  className="bg-[#161920] border border-[#252934] rounded-md p-3.5 space-y-2.5"
                  noValidate
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#F3F2EE]">
                    <AtSign className="w-3.5 h-3.5 text-[#F5C518]" aria-hidden="true" />
                    <span>Claim a Username (Optional)</span>
                  </div>
                  <p className="text-xs text-[#9A9CA6] leading-relaxed">
                    Add a username to your account.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={claimDraft}
                      onChange={(e) => setClaimDraft(e.target.value)}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="john_doe"
                      aria-label="Choose a username"
                      disabled={claimingUsername}
                      className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 text-base sm:text-xs font-mono text-[#F3F2EE] placeholder:text-[#666A78] bg-[#111318] border border-[#282C38] focus:border-[#EAB308] focus:outline-none rounded-md"
                    />
                    <button
                      type="submit"
                      disabled={claimingUsername || !claimDraft.trim()}
                      className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] disabled:opacity-50 rounded-md transition-colors shrink-0 cursor-pointer"
                    >
                      {claimingUsername ? 'Saving…' : 'Claim'}
                    </button>
                  </div>
                  {claimError && (
                    <p role="alert" className="text-xs text-[#FCA5A5]">
                      {claimError}
                    </p>
                  )}
                </form>
              )}

              {claimSuccess && (
                <div
                  role="status"
                  className="px-3.5 py-2 text-xs text-[#D6D6D2] bg-[#161920] border border-[#3B3318] rounded-md font-mono"
                >
                  {claimSuccess}
                </div>
              )}

              {localActivityCount > 0 && (
                <div className="bg-[#161920] border border-[#2B2F3C] rounded-md p-3.5 space-y-2.5">
                  <p className="text-xs text-[#D6D6D2] leading-relaxed">
                    You also have{' '}
                    <span className="font-mono text-[#F5C518] tabular-nums">
                      {localActivityCount}
                    </span>{' '}
                    locally saved{' '}
                    {localActivityCount === 1 ? 'entry' : 'entries'} in this
                    browser. Merge them into your cloud account anytime.
                  </p>
                  <button
                    type="button"
                    disabled={importingLocal || cloudSyncing || !cloudReady}
                    onClick={onSyncLocalToCloud}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {importingLocal
                        ? 'Uploading to Cloud…'
                        : !cloudReady
                          ? 'Waiting for Cloud Sync…'
                          : 'Merge Local Progress to Cloud'}
                    </span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#FCA5A5] bg-[#1A1619] border border-[#442529] hover:bg-[#241517] rounded-md transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] sm:min-h-0 px-4 py-2 text-xs font-medium text-[#D6D6D2] hover:text-white bg-[#181B22] border border-[#2B2F3C] rounded-md transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
