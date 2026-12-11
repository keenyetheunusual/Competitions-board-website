import React, { useState } from 'react';
import { CompetitionDbRecord } from '../../types/competition';
import { AlertTriangle, Trash2, Loader2, X, ShieldAlert } from 'lucide-react';

interface DeleteCompetitionDialogProps {
  competition: CompetitionDbRecord | null;
  isOpen: boolean;
  isDeleting: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirmDelete: (id: string) => Promise<void>;
}

export const DeleteCompetitionDialog: React.FC<DeleteCompetitionDialogProps> = ({
  competition,
  isOpen,
  isDeleting,
  error,
  onClose,
  onConfirmDelete,
}) => {
  const [confirmInput, setConfirmInput] = useState('');

  if (!isOpen || !competition) return null;

  const handleConfirm = async () => {
    await onConfirmDelete(competition.id);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-rose-200 dark:border-rose-900/70 shadow-2xl max-w-md w-full overflow-hidden animate-scaleIn">
        {/* Header */}
        <div className="p-5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-100 dark:border-rose-900/60 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0 border border-rose-200 dark:border-rose-800/70">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-rose-950 dark:text-rose-100">
                Delete Competition Record
              </h3>
              <p className="text-xs text-rose-700 dark:text-rose-300">Permanent Database Action</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isDeleting}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 text-xs text-slate-600 dark:text-slate-300">
          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
            Are you sure you want to delete{' '}
            <strong className="text-slate-900 dark:text-white font-bold underline decoration-rose-400">
              {competition.name}
            </strong>{' '}
            (<code className="font-mono text-slate-600 dark:text-slate-300">{competition.id}</code>)?
          </p>

          {/* Cascading warning */}
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Cascading Deletion Warning</span>
            </div>
            <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-200/90">
              In accordance with database foreign key constraints, deleting this competition record will also permanently delete all associated moot problem documents and timeline milestones cataloged in PostgreSQL.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200 text-xs">
              <span className="font-bold">Error:</span> {error}
            </div>
          )}

          <div className="space-y-1.5 pt-1">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wide">
              Type <span className="font-mono text-rose-700 dark:text-rose-400">DELETE</span> to confirm:
            </label>
            <input
              type="text"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder="DELETE"
              disabled={isDeleting}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-ink-sunken border-t border-slate-200 dark:border-slate-700/80 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={confirmInput.trim() !== 'DELETE' || isDeleting}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-colors shadow-2xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Deleting...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>Permanently Delete</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
