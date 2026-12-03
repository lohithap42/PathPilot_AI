import { useRef, useState } from 'react';
import { LogOut, X } from 'lucide-react';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';

interface LogoutConfirmModalProps {
  isOpen: boolean;
  userEmail: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export function LogoutConfirmModal({
  isOpen,
  userEmail,
  onCancel,
  onConfirm,
}: LogoutConfirmModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useDialogFocusTrap(isOpen, dialogRef, () => {
    if (!loggingOut) onCancel();
  });

  if (!isOpen) return null;

  const handleConfirm = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onConfirm();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
      style={{ backgroundColor: 'var(--pp-overlay)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !loggingOut) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="logout-dialog-heading"
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border pp-surface p-6 shadow-2xl space-y-4 focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
              <LogOut className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="logout-dialog-heading"
                className="text-base font-bold pp-text-primary"
              >
                Sign out of PathPilot AI?
              </h2>
              <p className="text-xs pp-text-muted truncate">{userEmail}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={loggingOut}
            onClick={onCancel}
            aria-label="Cancel sign out"
            className="p-1.5 rounded-lg pp-text-muted hover:text-[var(--pp-text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm pp-text-secondary leading-relaxed">
          Your student profile, career roadmap, projects, and theme preference remain saved in your account and will be restored when you sign back in.
        </p>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={loggingOut}
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium rounded-lg border pp-btn-secondary cursor-pointer"
          >
            Stay Signed In
          </button>
          <button
            type="button"
            disabled={loggingOut}
            onClick={() => void handleConfirm()}
            className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{loggingOut ? 'Signing Out...' : 'Confirm Logout'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
