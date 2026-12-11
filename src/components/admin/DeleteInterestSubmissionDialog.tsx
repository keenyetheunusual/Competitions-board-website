import React from 'react';
import {
  AlertTriangle,
  FileText,
  Loader2,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { InterestSubmissionRecord } from '../../types/competition';

interface DeleteInterestSubmissionDialogProps {
  submission: InterestSubmissionRecord | null;
  competitionName: string;
  attachedFilesCount: number;
  isOpen: boolean;
  isDeleting: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirmDelete: (submissionId: string) => Promise<void>;
}

export const DeleteInterestSubmissionDialog: React.FC<
  DeleteInterestSubmissionDialogProps
> = ({
  submission,
  competitionName,
  attachedFilesCount,
  isOpen,
  isDeleting,
  error,
  onClose,
  onConfirmDelete,
}) => {
  if (!isOpen || !submission) return null;

  const handleConfirm = async () => {
    if (isDeleting) return;
    await onConfirmDelete(submission.id);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-eoi-submission-title"
    >
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-rose-200 dark:border-rose-900/70 shadow-2xl max-w-md w-full overflow-hidden animate-scaleIn">
        {/* Header */}
        <div className="p-5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-100 dark:border-rose-900/60 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0 border border-rose-200 dark:border-rose-800/70">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="delete-eoi-submission-title"
                className="text-base font-extrabold text-rose-950 dark:text-rose-100"
              >
                Delete Expression of Interest
              </h3>
              <p className="text-xs text-rose-700 dark:text-rose-300">Permanent Deletion Confirmation</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            aria-label="Close confirmation dialog"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 text-xs text-slate-600 dark:text-slate-300">
          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
            Are you sure you want to permanently delete this Expression of Interest submission?
          </p>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200 dark:border-slate-700 space-y-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                Student
              </span>
              <span className="text-sm font-extrabold text-slate-900 dark:text-white block">
                {submission.fullName}
              </span>
              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                {submission.email}
              </span>
            </div>

            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                Competition
              </span>
              <span className="text-xs font-bold text-brand-primary dark:text-blue-300 block">
                {competitionName}
              </span>
            </div>

            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-200 font-semibold">
              <FileText className="w-3.5 h-3.5 text-brand-primary dark:text-blue-400 shrink-0" />
              <span>
                {attachedFilesCount === 0
                  ? 'No uploaded documents attached to this submission.'
                  : `${attachedFilesCount} associated uploaded ${
                      attachedFilesCount === 1 ? 'document' : 'documents'
                    } will also be deleted.`}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Permanent Action</span>
            </div>
            <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-200/90">
              This submission record and all associated uploaded documents will be permanently deleted and cannot be recovered. Unrelated submissions are not affected.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200 text-xs leading-relaxed">
              <span className="font-bold">Deletion failed:</span> {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-ink-sunken border-t border-slate-200 dark:border-slate-700/80 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isDeleting}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-colors shadow-2xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Deleting...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>{error ? 'Retry Delete' : 'Delete Submission'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
