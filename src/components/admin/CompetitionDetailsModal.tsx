import React from 'react';
import { CompetitionDbRecord } from '../../types/competition';
import { formatDateDdmmyyyy } from '../../utils/dateFormat';
import {
  X,
  Trophy,
  Calendar,
  MapPin,
  ExternalLink,
  Shield,
  User,
  Users,
  Clock,
  Edit,
  Tag,
  DollarSign,
  FileCheck,
  Gift,
  Globe,
  EyeOff,
} from 'lucide-react';

interface CompetitionDetailsModalProps {
  competition: CompetitionDbRecord;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (competition: CompetitionDbRecord) => void;
  onPreview?: (competition: CompetitionDbRecord) => void;
}

export const CompetitionDetailsModal: React.FC<CompetitionDetailsModalProps> = ({
  competition,
  isOpen,
  onClose,
  onEdit,
  onPreview,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs animate-fadeIn overflow-y-auto">
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xl max-w-2xl w-full my-8 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-brand-primary dark:bg-ink-base text-white p-5 sm:p-6 flex items-start justify-between gap-4 shrink-0 border-b border-transparent dark:border-slate-700/80">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-gold bg-brand-gold/15 px-2.5 py-0.5 rounded-full border border-brand-gold/40">
                {competition.category || 'Moot Court'}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                  competition.is_published
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                    : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                }`}
              >
                {competition.is_published ? (
                  <Globe className="w-3 h-3" />
                ) : (
                  <EyeOff className="w-3 h-3" />
                )}
                <span>{competition.is_published ? 'Published' : 'Draft'}</span>
              </span>
              {competition.edition && (
                <span className="text-[11px] text-slate-300 font-medium">
                  {competition.edition}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
              {competition.name}
            </h2>
            {competition.full_name && competition.full_name !== competition.name && (
              <p className="text-xs text-slate-300 italic">{competition.full_name}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 space-y-6 overflow-y-auto text-xs text-slate-700 dark:text-slate-300">
          {/* Key Meta Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200/80 dark:border-slate-700">
              <span className="text-slate-400 dark:text-slate-400 block mb-0.5 font-medium">Abbreviation</span>
              <span className="font-bold text-brand-primary dark:text-blue-300 text-sm">{competition.abbreviation || 'N/A'}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200/80 dark:border-slate-700">
              <span className="text-slate-400 dark:text-slate-400 block mb-0.5 font-medium">Registration Status</span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[11px] ${
                  competition.registered_status
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {competition.registered_status ? 'Registered' : 'Not Registered'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200/80 dark:border-slate-700">
              <span className="text-slate-400 dark:text-slate-400 block mb-0.5 font-medium">Registration Fee</span>
              <span className="font-semibold text-slate-800 dark:text-slate-100">{competition.registration_fee || 'Not specified'}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200/80 dark:border-slate-700">
              <span className="text-slate-400 dark:text-slate-400 block mb-0.5 font-medium">Internal Priority</span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[11px] ${
                  competition.priority_level === 'High'
                    ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                    : competition.priority_level === 'Medium'
                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                    : 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                }`}
              >
                {competition.priority_level || 'Medium'}
              </span>
            </div>
          </div>

          {/* Description */}
          {competition.description && (
            <div className="space-y-1">
              <h3 className="font-bold text-slate-900 dark:text-white uppercase tracking-wide text-[11px]">
                Overview & Description
              </h3>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50/70 dark:bg-ink-inset p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700">
                {competition.description}
              </p>
            </div>
          )}

          {/* Internal Board Information - Highlighted */}
          <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 space-y-2.5">
            <div className="flex items-center gap-1.5 text-amber-900 dark:text-amber-300 font-bold text-xs">
              <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Internal Board Management Information (Private)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Board Contact Person</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {competition.board_contact_person || 'Not assigned'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Assigned Team Coach</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {competition.team_coach || 'Not assigned'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Team Delegation Size</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {competition.number_of_participants || 'Unspecified'}
                </span>
              </div>
            </div>
          </div>

          {/* Deadlines & Calendar Information */}
          <div className="space-y-3">
            <h3 className="font-bold text-slate-900 dark:text-white uppercase tracking-wide text-[11px]">
              Key Deadlines & Competition Stages
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200/80 dark:border-slate-700 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-brand-primary dark:text-blue-300">
                  <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Registration Deadline</span>
                </div>
                <p className="text-slate-800 dark:text-slate-100 font-medium">
                  {competition.registration_deadline
                    ? formatDateDdmmyyyy(competition.registration_deadline)
                    : competition.registration_deadline_display || 'TBD'}
                </p>
                {competition.registration_deadline && (
                  <p className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                    ISO: {competition.registration_deadline}
                  </p>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200/80 dark:border-slate-700 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                  <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Memorial Deadline</span>
                </div>
                <p className="text-slate-800 dark:text-slate-100 font-medium">
                  {competition.memorial_deadline
                    ? formatDateDdmmyyyy(competition.memorial_deadline)
                    : competition.memorial_deadline_display || 'TBD'}
                </p>
                {competition.memorial_deadline && (
                  <p className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                    ISO: {competition.memorial_deadline}
                  </p>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200/80 dark:border-slate-700 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                  <MapPin className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>National Rounds</span>
                </div>
                <p className="text-slate-800 dark:text-slate-100 font-medium">
                  {competition.national_rounds_start_date
                    ? competition.national_rounds_end_date &&
                      competition.national_rounds_end_date !== competition.national_rounds_start_date
                      ? `${formatDateDdmmyyyy(competition.national_rounds_start_date)} - ${formatDateDdmmyyyy(competition.national_rounds_end_date)}`
                      : formatDateDdmmyyyy(competition.national_rounds_start_date)
                    : competition.national_rounds_display || 'TBD'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                  Location: {competition.national_rounds_location || 'To be announced'}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200/80 dark:border-slate-700 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                  <Trophy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Final / International Rounds</span>
                </div>
                <p className="text-slate-800 dark:text-slate-100 font-medium">
                  {competition.final_rounds_start_date
                    ? competition.final_rounds_end_date &&
                      competition.final_rounds_end_date !== competition.final_rounds_start_date
                      ? `${formatDateDdmmyyyy(competition.final_rounds_start_date)} - ${formatDateDdmmyyyy(competition.final_rounds_end_date)}`
                      : formatDateDdmmyyyy(competition.final_rounds_start_date)
                    : competition.final_rounds_display || 'TBD'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                  Location: {competition.final_rounds_location || 'To be announced'}
                </p>
              </div>
            </div>
          </div>

          {/* What You Stand to Gain */}
          <div className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white uppercase tracking-wide text-[11px] flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>What You Stand to Gain</span>
            </h3>
            {competition.benefits && competition.benefits.length > 0 ? (
              <ul className="space-y-1.5 bg-amber-50/50 dark:bg-amber-950/30 p-3 rounded-xl border border-amber-200/80 dark:border-amber-800/60">
                {competition.benefits.map((benefit, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-slate-800 dark:text-slate-200">
                    <Trophy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-400 dark:text-slate-500 italic">No benefits listed.</p>
            )}
          </div>

          {/* Registration Requirements */}
          <div className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white uppercase tracking-wide text-[11px]">
              Registration Requirements
            </h3>
            {competition.registration_requirements && competition.registration_requirements.length > 0 ? (
              <ul className="space-y-1.5 bg-slate-50 dark:bg-ink-inset p-3 rounded-xl border border-slate-200/80 dark:border-slate-700">
                {competition.registration_requirements.map((req, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
                    <FileCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-400 dark:text-slate-500 italic">No specific requirements listed.</p>
            )}
          </div>

          {/* Links & Technical Details */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400 dark:text-slate-500">
            <div>
              Database ID: <code className="font-mono text-slate-700 dark:text-slate-300 font-bold">{competition.id}</code>
            </div>
            {competition.official_website && (
              <a
                href={competition.official_website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 font-semibold"
              >
                <span>Visit Official Website</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 dark:bg-ink-sunken border-t border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-end gap-3 shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            Close
          </button>
          {onPreview && (
            <button
              onClick={() => {
                onClose();
                onPreview(competition);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white dark:bg-ink-inset border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-ink-hover text-brand-primary dark:text-blue-300 text-xs font-bold rounded-lg transition-colors shadow-2xs cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Preview Student Page</span>
            </button>
          )}
          <button
            onClick={() => {
              onClose();
              onEdit(competition);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 text-xs font-bold rounded-lg transition-colors shadow-2xs cursor-pointer"
          >
            <Edit className="w-3.5 h-3.5" />
            <span>Edit Competition</span>
          </button>
        </div>
      </div>
    </div>
  );
};
