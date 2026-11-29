import { useRef } from 'react';
import { Cloud, LogOut, UploadCloud, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface AccountModalProps {
  onClose: () => void;
  cloudSyncing: boolean;
  cloudReady: boolean;
  cloudError: string | null;
  syncedEntryCount: number;
  localActivityCount: number;
  importingLocal: boolean;
  onSyncLocalToCloud: () => void;
  onRetrySync: () => void;
}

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
  onSyncLocalToCloud,
  onRetrySync,
}: AccountModalProps) {
  const {
    user,
    signingIn,
    authError,
    clearAuthError,
    signInWithGoogle,
    signOutUser,
  } = useAuth();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useDialogA11y(dialogRef, onClose);

  const handleGoogleSignIn = async () => {
    const ok = await signInWithGoogle();
    if (ok) {
      clearAuthError();
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    onClose();
  };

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
            <Cloud className="w-4 h-4 text-[#F5C518]" aria-hidden="true" />
            <h2
              id="account-modal-title"
              className="font-serif text-lg font-medium text-[#F3F2EE]"
            >
              {user ? 'Your Account' : 'Sign In to Canon 250'}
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
              <div className="space-y-2">
                <p className="text-sm text-[#D6D6D2] leading-relaxed">
                  Sync your watched films, TV episode progress, 1–10 personal
                  ratings, and screening notes across devices with your Google
                  account.
                </p>
                <p className="text-xs text-[#8E919E] leading-relaxed">
                  Any progress you have logged in this browser stays safe and
                  can be merged into your cloud library after signing in.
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

              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleSignIn}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold bg-[#F3F2EE] text-[#0D0E11] hover:bg-white active:scale-[0.98] disabled:opacity-60 rounded-md transition-all duration-150 cursor-pointer"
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
                  {signingIn ? 'Opening Google Sign-In…' : 'Continue with Google'}
                </span>
              </button>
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
                    {getInitials(user.displayName, user.email)}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#F3F2EE] truncate">
                    {user.displayName || 'Cinema Member'}
                  </p>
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
                  {syncedEntryCount === 1 ? 'title' : 'titles'} stored in your
                  private cloud archive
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
