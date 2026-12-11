import React, { useState } from 'react';
import {
  Competition,
  CompetitionDocument,
  PublicInterestSettings,
  ViewMode,
} from '../types/competition';
import { StatusBadge } from '../components/StatusBadge';
import { DocumentCard } from '../components/DocumentCard';
import { ExpressionOfInterestSection } from '../components/ExpressionOfInterestSection';
import { StatusPill, describeTimeLeft } from '../components/CompetitionCard';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Clock,
  FileText,
  DollarSign,
  Users,
  ExternalLink,
  CheckCircle2,
  FileCheck,
  Building,
  Scale,
  Award,
  Share2,
  Gift,
  Eye,
  EyeOff,
} from 'lucide-react';

function getRegistrationFeePresentation(rawFee: string): {
  displayFee: string;
  note: string;
  isStudentExempt: boolean;
} {
  const fee = (rawFee || '').trim();
  if (!fee || fee.toLowerCase() === 'not specified') {
    return {
      displayFee: 'Not specified',
      note: 'Confirm fee requirements on the official competition page.',
      isStudentExempt: false,
    };
  }

  const isSponsoredOrExempt =
    /\$\s*135\b/i.test(fee) ||
    /\b135\s*usd\b/i.test(fee) ||
    /\bsponsored\b/i.test(fee) ||
    /\bfree\b/i.test(fee) ||
    /\bwaived\b/i.test(fee) ||
    /\bno\s*fee\b/i.test(fee) ||
    /^(\$|₦|€|£)?\s*0(\.00)?$/i.test(fee);

  if (isSponsoredOrExempt) {
    const sanitized = fee
      .replace(/\s*\([^)]*(?:sponsor|bursary|faculty)[^)]*\)/gi, '')
      .trim();
    return {
      displayFee: sanitized || fee,
      note: 'No payment is required from participating students.',
      isStudentExempt: true,
    };
  }

  return {
    displayFee: fee,
    note: 'Standard competition registration terms apply.',
    isStudentExempt: false,
  };
}

interface CompetitionDetailsViewProps {
  competition: Competition;
  onBack: () => void;
  onNavigate: (view: ViewMode) => void;
  isAdminPreview?: boolean;
  previewInterestSettings?: PublicInterestSettings;
  onAdminResolveDocumentUrl?: (
    doc: CompetitionDocument,
    download?: boolean
  ) => Promise<string | null>;
}

export const CompetitionDetailsView: React.FC<CompetitionDetailsViewProps> = ({
  competition,
  onBack,
  onNavigate,
  isAdminPreview = false,
  previewInterestSettings,
  onAdminResolveDocumentUrl,
}) => {
  const [copyFeedback, setCopyFeedback] = useState(false);

  const handleCopyLink = () => {
    const shareUrl = new URL(window.location.href);
    shareUrl.searchParams.set('competition', competition.id);
    navigator.clipboard.writeText(shareUrl.toString());
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2500);
  };

  // Group documents by category
  const mootProblems = competition.documents.filter(
    (d) => d.type === 'Moot Problem' || d.type === 'Clarifications'
  );
  const competitionRules = competition.documents.filter(
    (d) => d.type === 'Competition Rules' || d.type === 'Memorial Template' || d.type === 'Scoresheet Guidelines'
  );
  const otherDocuments = competition.documents.filter(
    (d) => d.type === 'Other'
  );

  const feeInfo = getRegistrationFeePresentation(competition.registrationFee);
  const timeLeft = describeTimeLeft(competition, Date.now());

  return (
    <div className="space-y-10 animate-fadeIn">
      {/* Admin Preview Banner */}
      {isAdminPreview && (
        <div
          className={`rounded-lg border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            competition.isPublished
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70 text-emerald-950 dark:text-emerald-200'
              : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800/70 text-amber-950 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs">
            {competition.isPublished ? (
              <Eye className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <EyeOff className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold uppercase tracking-wider text-[11px]">
                  Administrator Preview Mode
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    competition.isPublished
                      ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                      : 'bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                  }`}
                >
                  {competition.isPublished ? 'Published (Publicly Visible)' : 'Draft (unpublished, hidden from students)'}
                </span>
              </div>
              <p className="text-[11px] opacity-90">
                {competition.isPublished
                  ? 'You are previewing how this published competition appears to students.'
                  : 'This competition is currently unpublished. Only verified administrators can preview this page and test document downloads.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 transition-colors shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-brand-gold" />
            <span>Back to Admin Portal</span>
          </button>
        </div>
      )}

      {/* Back link + breadcrumb */}
      {!isAdminPreview && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[13px] text-slate-500 dark:text-slate-400">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 font-medium hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Competitions
          </button>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">/</span>
          <span className="font-mono text-xs text-slate-400 dark:text-slate-500 truncate">{competition.abbreviation}</span>
        </nav>
      )}


      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-x-14 gap-y-10 items-start">
        {/* Sidebar: one elevated panel for key facts and actions */}
        <aside className="lg:order-2 lg:sticky lg:top-20 lg:mt-1">
          <div className="rounded-lg border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-ink-raised overflow-hidden">
            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {competition.registeredStatus ? (
                  <StatusPill tone="registered">Uniuyo registered</StatusPill>
                ) : (
                  <StatusPill tone="closed">Not yet registered</StatusPill>
                )}
                {timeLeft && <span className="text-xs text-slate-500 dark:text-slate-400 tabular">{timeLeft}</span>}
              </div>
              <a
                href={competition.officialWebsite}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 h-11 rounded-md bg-blue-500 hover:bg-blue-400 text-slate-950 text-[15px] font-semibold transition-colors duration-200"
              >
                Official website
                <ExternalLink className="w-4 h-4" />
              </a>
              {!isAdminPreview && (
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="w-full flex items-center justify-center gap-2 h-10 rounded-md text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-ink-inset transition-colors duration-200 cursor-pointer"
                >
                  {copyFeedback ? <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Share2 className="w-4 h-4" />}
                  {copyFeedback ? 'Link copied' : 'Copy link to share'}
                </button>
              )}
            </div>

            <dl className="border-t border-slate-200 dark:border-white/[0.07] divide-y divide-slate-200 dark:divide-white/[0.07] text-sm">
              {[
                { label: 'Registration closes', value: competition.registrationDeadline, mono: true },
                { label: 'Memorial due', value: competition.memorialDeadline, mono: true },
                { label: 'Registration fee', value: feeInfo.displayFee, note: feeInfo.isStudentExempt ? 'Free for students' : undefined },
                { label: 'Team size', value: competition.numberOfParticipants },
              ].map((row) => (
                <div key={row.label} className="px-5 py-3 flex items-baseline justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400 shrink-0">{row.label}</dt>
                  <dd className="text-right">
                    <span className={`font-medium text-slate-900 dark:text-slate-100 ${row.mono ? 'font-mono tabular text-[13px]' : ''}`}>
                      {row.value || 'TBD'}
                    </span>
                    {row.note && <span className="block text-xs text-emerald-700 dark:text-emerald-400">{row.note}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

        </aside>

        {/* Main column: plain sections separated by hairlines */}
        <div className="lg:order-1 min-w-0 divide-y divide-slate-200 dark:divide-white/[0.07] [&>section]:py-10 [&>section:first-child]:pt-0">
          <header className="pb-10">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              <span className="font-medium text-blue-700 dark:text-blue-400">{competition.category}</span>
              <span className="text-slate-300 dark:text-slate-600"> · </span>
              {competition.edition}
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.05] tracking-[-0.03em] text-slate-900 dark:text-slate-50">
              {competition.name}
            </h1>
            {competition.fullName && competition.fullName !== competition.name && (
              <p className="mt-3 text-[15px] text-slate-500 dark:text-slate-400">{competition.fullName}</p>
            )}
            <p className="mt-5 text-base sm:text-[17px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-[65ch]">
              {competition.description}
            </p>
          </header>

          <section>
            <ExpressionOfInterestSection
              competitionId={competition.id}
              competitionName={competition.name}
              competitionAbbreviation={competition.abbreviation}
              previewSettings={
                isAdminPreview
                  ? previewInterestSettings || {
                      competitionId: competition.id,
                      isOpen: false,
                      customQuestions: [],
                    }
                  : undefined
              }
            />
          </section>

          <section aria-labelledby="documents-heading">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="documents-heading" className="text-xl font-bold text-slate-900 dark:text-slate-50">
                Documents
              </h2>
              <span className="font-mono tabular text-sm text-slate-400 dark:text-slate-500">
                {competition.documents.length}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              The moot problem, rules of procedure and templates.
            </p>

            {competition.documents.length === 0 ? (
              <p className="mt-6 rounded-lg border border-dashed border-slate-300 dark:border-white/[0.12] px-5 py-6 text-[13px] text-slate-500 dark:text-slate-400">
                Nothing uploaded yet. The problem, rules and clarifications show up here once the Board publishes them.
              </p>
            ) : (
              <div className="mt-6 space-y-8">
                {[
                  { title: 'Moot problem and clarifications', docs: mootProblems, empty: 'The moot problem has not been published yet.' },
                  { title: 'Rules and templates', docs: competitionRules, empty: 'Rules and templates have not been released yet.' },
                  { title: 'Other materials', docs: otherDocuments, empty: null as string | null },
                ]
                  .filter((g) => g.docs.length > 0 || g.empty)
                  .map((group) => (
                    <div key={group.title}>
                      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{group.title}</h3>
                      {group.docs.length > 0 ? (
                        <div className="mt-1 divide-y divide-slate-200 dark:divide-white/[0.06]">
                          {group.docs.map((doc) => (
                            <DocumentCard
                              key={doc.id}
                              document={doc}
                              onResolveUrl={
                                onAdminResolveDocumentUrl
                                  ? (download) => onAdminResolveDocumentUrl(doc, download)
                                  : undefined
                              }
                            />
                          ))}
                        </div>
                      ) : (
                        <p className="mt-2 text-[13px] text-slate-500 dark:text-slate-400">{group.empty}</p>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </section>

          <section aria-labelledby="dates-heading">
            <h2 id="dates-heading" className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Dates and venues
            </h2>
            <dl className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-7">
              {[
                { label: 'Registration closes', date: competition.registrationDeadline, place: 'Team entry and roster' },
                { label: 'Memorial due', date: competition.memorialDeadline, place: 'Written briefs for both sides' },
                { label: 'National rounds', date: competition.nationalRoundsDate, place: competition.nationalRoundsLocation },
                { label: 'Final rounds', date: competition.finalRoundsDate, place: competition.finalRoundsLocation },
              ].map((d) => (
                <div key={d.label} className="border-l-2 border-blue-500/70 pl-4">
                  <dt className="text-[13px] text-slate-500 dark:text-slate-400">{d.label}</dt>
                  <dd className="mt-1 font-mono tabular text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                    {d.date || 'TBD'}
                  </dd>
                  {d.place && (
                    <dd className="mt-1 flex items-start gap-1.5 text-[13px] text-slate-500 dark:text-slate-400">
                      <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      {d.place}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="timeline-heading">
            <h2 id="timeline-heading" className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Timeline
            </h2>
            {competition.timeline.length > 0 ? (
              <ol className="mt-6 max-w-[60ch] relative border-l border-slate-200 dark:border-white/[0.09] ml-1.5 space-y-5">
                {competition.timeline.map((step, idx) => {
                  const dot =
                    step.status === 'completed'
                      ? 'bg-slate-400 dark:bg-slate-500'
                      : step.status === 'current'
                      ? 'bg-blue-500 ring-4 ring-blue-500/20'
                      : 'bg-white dark:bg-ink-base border border-slate-300 dark:border-slate-600';
                  return (
                    <li key={step.id || idx} className="relative pl-5">
                      <span className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ${dot}`} />
                      <p className="font-mono tabular text-xs text-slate-500 dark:text-slate-400">{step.date}</p>
                      <p
                        className={`text-sm font-medium ${
                          step.status === 'completed'
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {step.phase}
                        {step.status === 'current' && (
                          <span className="ml-2 text-xs font-medium text-blue-700 dark:text-blue-400">Now</span>
                        )}
                      </p>
                      {step.description && (
                        <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">{step.description}</p>
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="mt-3 text-[13px] text-slate-500 dark:text-slate-400">
                Milestones appear here once the Board publishes them.
              </p>
            )}
          </section>

          <section aria-labelledby="requirements-heading">
            <h2 id="requirements-heading" className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Who can register
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{feeInfo.note}</p>
            {competition.registrationRequirements.length > 0 ? (
              <ol className="mt-6 space-y-3 max-w-[70ch]">
                {competition.registrationRequirements.map((req, idx) => (
                  <li key={idx} className="flex gap-4 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
                    <span className="font-mono tabular text-xs text-slate-400 dark:text-slate-500 pt-1 w-5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{req}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-4 text-[13px] text-slate-500 dark:text-slate-400">No requirements have been listed.</p>
            )}
          </section>

          <section aria-labelledby="benefits-heading">
            <h2 id="benefits-heading" className="text-xl font-bold text-slate-900 dark:text-slate-50">
              What you stand to gain
            </h2>
            {(competition.benefits || []).length > 0 ? (
              <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-4">
                {(competition.benefits || []).map((benefit, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
                    <Award className="w-[18px] h-[18px] mt-0.5 shrink-0 text-blue-700 dark:text-blue-400" />
                    {benefit}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-[13px] text-slate-500 dark:text-slate-400">
                Prizes and benefits have not been published yet.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
