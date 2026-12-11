import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Loader2,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  formatLagosDeadlineDisplay,
  isEoiDeadlineExpired,
  lagosDateTimeToUtcIso,
} from '../../utils/eoiDeadline';

interface ReopenExpiredEoiDialogProps {
  isOpen: boolean;
  competitionName: string;
  expiredClosesAt: string | null;
  isSubmitting: boolean;
  error?: string | null;
  onClose: () => void;
  onReopenWithNewDeadline: (newClosesAtUtcIso: string) => Promise<void>;
  onClearDeadlineAndReopen: () => Promise<void>;
}

export const ReopenExpiredEoiDialog: React.FC<ReopenExpiredEoiDialogProps> = ({
  isOpen,
  competitionName,
  expiredClosesAt,
  isSubmitting,
  error,
  onClose,
  onReopenWithNewDeadline,
  onClearDeadlineAndReopen,
}) => {
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('23:59');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNewDate('');
      setNewTime('23:59');
      setLocalError(null);
    }
  }, [isOpen, competitionName]);

  if (!isOpen) return null;

  const handleSetNewDeadlineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setLocalError(null);

    if (!newDate) {
      setLocalError('Please choose a future closing date in Nigeria time (Africa/Lagos).');
      return;
    }

    const utcIso = lagosDateTimeToUtcIso(newDate, newTime || '23:59');
    if (!utcIso) {
      setLocalError('Please enter a valid date and time (HH:MM).');
      return;
    }

    if (isEoiDeadlineExpired(utcIso)) {
      setLocalError(
        'The selected EOI closing date and time is already in the past (Nigeria time). Choose a future date and time, or clear the deadline instead.'
      );
      return;
    }

    await onReopenWithNewDeadline(utcIso);
  };

  const handleClearAndReopen = async () => {
    if (isSubmitting) return;
    setLocalError(null);
    await onClearDeadlineAndReopen();
  };

  const formattedExpired = formatLagosDeadlineDisplay(expiredClosesAt);
  const displayedError = localError || error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reopen-expired-eoi-title"
    >
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-amber-200 dark:border-amber-800/70 shadow-2xl max-w-md w-full overflow-hidden animate-scaleIn">
        {/* Header */}
        <div className="p-5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-100 dark:border-amber-900/60 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 border border-amber-200 dark:border-amber-800/70">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="reopen-expired-eoi-title"
                className="text-base font-extrabold text-amber-950 dark:text-amber-100"
              >
                Reopen Expired EOI Form
              </h3>
              <p className="text-xs text-amber-800 dark:text-amber-300">{competitionName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close reopen dialog"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSetNewDeadlineSubmit} className="p-6 space-y-4 text-xs text-slate-600 dark:text-slate-300">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Previous EOI Deadline Passed
            </span>
            <p className="font-mono font-bold text-slate-900 dark:text-white text-xs">
              {formattedExpired || 'Expired'}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
              To reopen this Expression of Interest form, you must either set a{' '}
              <strong>new future deadline</strong> or{' '}
              <strong>explicitly clear the expired deadline</strong>.
            </p>
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
              Option 1: Set a New Future Deadline (Africa/Lagos, UTC+1)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Closing Date
                </span>
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => {
                    setNewDate(e.target.value);
                    setLocalError(null);
                  }}
                  disabled={isSubmitting}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken text-xs text-slate-900 dark:text-slate-100 dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500"
                />
              </div>
              <div>
                <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Closing Time (WAT)
                </span>
                <input
                  type="time"
                  value={newTime}
                  onChange={(e) => {
                    setNewTime(e.target.value);
                    setLocalError(null);
                  }}
                  disabled={isSubmitting}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken text-xs text-slate-900 dark:text-slate-100 dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !newDate}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>Set Future Deadline &amp; Reopen</span>
                </>
              )}
            </button>
          </div>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
            <span className="shrink mx-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Or
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
              Option 2: Clear Deadline &amp; Reopen Indefinitely
            </label>
            <button
              type="button"
              onClick={handleClearAndReopen}
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 font-bold text-xs shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5 text-brand-gold" />
              <Unlock className="w-3.5 h-3.5" />
              <span>Clear Expired Deadline &amp; Reopen</span>
            </button>
          </div>

          {displayedError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200 text-xs leading-relaxed">
              {displayedError}
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
