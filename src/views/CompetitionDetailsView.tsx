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

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Admin Preview Banner */}
      {isAdminPreview && (
        <div
          className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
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
                  {competition.isPublished ? 'Published (Publicly Visible)' : 'Draft (Unpublished — Hidden from Students)'}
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-brand-primary dark:bg-blue-700 hover:bg-brand-secondary dark:hover:bg-blue-600 text-white transition-colors shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-brand-gold" />
            <span>Back to Admin Portal</span>
          </button>
        </div>
      )}

      {/* Navigation and Breadcrumbs */}
      {!isAdminPreview && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
            <button
              onClick={() => onNavigate('dashboard')}
              className="hover:text-brand-primary dark:hover:text-blue-300 transition-colors cursor-pointer"
            >
              Dashboard
            </button>
            <span>/</span>
            <button
              onClick={() => onNavigate('competitions')}
              className="hover:text-brand-primary dark:hover:text-blue-300 transition-colors cursor-pointer"
            >
              All Competitions
            </button>
            <span>/</span>
            <span className="text-slate-800 dark:text-slate-200 font-bold truncate max-w-[200px]">
              {competition.abbreviation}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-[#0E1B36] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152546] transition-colors shadow-2xs cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>{copyFeedback ? 'Link Copied!' : 'Share Record'}</span>
            </button>

            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-slate-100 dark:bg-[#152546] hover:bg-slate-200 dark:hover:bg-[#1B3058] text-slate-800 dark:text-slate-200 transition-colors shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              <span>Back to Competitions</span>
            </button>
          </div>
        </div>
      )}

      {/* Hero Header Card */}
      <div className="bg-white dark:bg-[#0E1B36] rounded-2xl border border-slate-200 dark:border-slate-700/80 p-6 sm:p-8 shadow-xs relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md font-mono text-xs font-bold bg-brand-primary dark:bg-blue-700 text-white">
                {competition.abbreviation}
              </span>
              <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-300 border border-blue-200 dark:border-blue-800/70">
                {competition.edition}
              </span>
              <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-slate-100 dark:bg-[#152546] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {competition.category}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-brand-primary dark:text-white tracking-tight leading-tight">
              {competition.name}
            </h1>

            <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
              {competition.fullName}
            </p>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
              {competition.description}
            </p>
          </div>

          {/* Right Status Block */}
          <div className="flex lg:flex-col items-center lg:items-end justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-[#132342] border border-slate-200/90 dark:border-slate-700/80 shrink-0">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block lg:text-right mb-1">
                University Registration Status
              </span>
              <div className="flex items-center gap-2 lg:justify-end">
                <StatusBadge registered={competition.registeredStatus} size="lg" />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={competition.officialWebsite}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-brand-primary dark:bg-blue-700 hover:bg-brand-secondary dark:hover:bg-blue-600 text-white transition-all shadow-2xs"
              >
                <span>Official Website</span>
                <ExternalLink className="w-3.5 h-3.5 text-brand-gold" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Student Expression of Interest */}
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

      {/* Competition Documents & Resources (Moot problem, Competition rules, Other materials) */}
      <div className="bg-white dark:bg-[#0E1B36] rounded-2xl border border-slate-200 dark:border-slate-700/80 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Scale className="w-5 h-5 text-brand-primary dark:text-blue-400" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Official Competition Documents &amp; Materials
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Download the official moot problem, case dossier, rules of procedure, and study templates.
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 text-xs font-semibold self-start sm:self-auto">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{competition.documents.length} {competition.documents.length === 1 ? 'Document' : 'Documents'} Available</span>
          </div>
        </div>

        {competition.documents.length === 0 ? (
          <div className="p-8 rounded-xl bg-slate-50 dark:bg-[#132342] border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
            <FileText className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">No Documents Uploaded Yet</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Official moot problems, competition rules, and clarifications for this competition will appear here for public download once uploaded by the Competitions Board.
            </p>
          </div>
        ) : (
          <>
            {/* Moot Problem Sub-section */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  1. Moot Problem &amp; Case Record
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {mootProblems.length > 0 ? (
                  mootProblems.map((doc) => (
                    <DocumentCard
                      key={doc.id}
                      document={doc}
                      onResolveUrl={
                        onAdminResolveDocumentUrl
                          ? (download) => onAdminResolveDocumentUrl(doc, download)
                          : undefined
                      }
                    />
                  ))
                ) : (
                  <div className="col-span-full p-4 rounded-xl bg-slate-50 dark:bg-[#132342] text-slate-500 dark:text-slate-400 text-xs border border-dashed border-slate-300 dark:border-slate-700 text-center">
                    Moot problem or clarifications pending official publication.
                  </div>
                )}
              </div>
            </div>

            {/* Competition Rules Sub-section */}
            <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-brand-primary dark:bg-blue-400"></span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  2. Competition Rules, Regulations &amp; Templates
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {competitionRules.length > 0 ? (
                  competitionRules.map((doc) => (
                    <DocumentCard
                      key={doc.id}
                      document={doc}
                      onResolveUrl={
                        onAdminResolveDocumentUrl
                          ? (download) => onAdminResolveDocumentUrl(doc, download)
                          : undefined
                      }
                    />
                  ))
                ) : (
                  <div className="col-span-full p-4 rounded-xl bg-slate-50 dark:bg-[#132342] text-slate-500 dark:text-slate-400 text-xs border border-dashed border-slate-300 dark:border-slate-700 text-center">
                    Rules and template files pending release.
                  </div>
                )}
              </div>
            </div>

            {/* Other Supplementary Materials Sub-section (rendered when Other docs exist) */}
            {otherDocuments.length > 0 && (
              <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-slate-500 dark:bg-slate-400"></span>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    3. Supplementary &amp; Other Materials
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {otherDocuments.map((doc) => (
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
              </div>
            )}
          </>
        )}
      </div>

      {/* 2-Column Layout: Dates & Registration on Left, Timeline on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Dates and Registration Requirements (2 cols) */}
        <div className="lg:col-span-2 space-y-8">
          {/* Section: Dates and Rounds */}
          <div className="bg-white dark:bg-[#0E1B36] rounded-2xl border border-slate-200 dark:border-slate-700/80 p-6 shadow-xs space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-brand-primary dark:text-blue-400" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Dates & Locations</h2>
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Official Schedule</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Registration Deadline */}
              <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 space-y-1">
                <div className="flex items-center gap-1.5 text-amber-900 dark:text-amber-300 font-bold text-xs">
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Registration Deadline</span>
                </div>
                <p className="text-base font-extrabold text-slate-900 dark:text-white">
                  {competition.registrationDeadline}
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300/90 font-medium">
                  Official team entry & roster closure
                </p>
              </div>

              {/* Memorial/Brief Deadline */}
              <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-800/60 space-y-1">
                <div className="flex items-center gap-1.5 text-indigo-900 dark:text-indigo-300 font-bold text-xs">
                  <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Memorial / Brief Deadline</span>
                </div>
                <p className="text-base font-extrabold text-slate-900 dark:text-white">
                  {competition.memorialDeadline}
                </p>
                <p className="text-xs text-indigo-800 dark:text-indigo-300/90 font-medium">
                  Applicant & Respondent written briefs due
                </p>
              </div>

              {/* National/Elimination Rounds */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#132342] border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-bold text-xs">
                  <MapPin className="w-4 h-4 text-brand-primary dark:text-blue-400" />
                  <span>National / Elimination Rounds</span>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {competition.nationalRoundsDate}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 flex items-start gap-1">
                  <Building className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                  <span>{competition.nationalRoundsLocation}</span>
                </p>
              </div>

              {/* Final Rounds */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#132342] border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-bold text-xs">
                  <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Final Rounds</span>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {competition.finalRoundsDate}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 flex items-start gap-1">
                  <Building className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                  <span>{competition.finalRoundsLocation}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Section: Registration Requirements, Fee & Participants */}
          <div className="bg-white dark:bg-[#0E1B36] rounded-2xl border border-slate-200 dark:border-slate-700/80 p-6 shadow-xs space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-brand-primary dark:text-blue-400" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Registration Details & Requirements</h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Registration Fee */}
              {(() => {
                const feeInfo = getRegistrationFeePresentation(competition.registrationFee);
                return (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#132342] border border-slate-200 dark:border-slate-700 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wide">
                      <DollarSign className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Registration Fee</span>
                    </div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {feeInfo.displayFee}
                    </p>
                    <p
                      className={`text-xs ${
                        feeInfo.isStudentExempt
                          ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {feeInfo.note}
                    </p>
                  </div>
                );
              })()}

              {/* Number of Participants */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#132342] border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wide">
                  <Users className="w-4 h-4 text-brand-primary dark:text-blue-400" />
                  <span>Team Delegation Size</span>
                </div>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {competition.numberOfParticipants}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Max allowable university delegates
                </p>
              </div>
            </div>

            {/* Checklist of Registration Requirements */}
            <div className="space-y-3 pt-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Institutional Eligibility & Registration Requirements
              </h3>
              <ul className="space-y-2.5">
                {competition.registrationRequirements.map((req, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 bg-slate-50/80 dark:bg-[#132342] p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-700"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{req}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Section: What You Stand to Gain */}
          <div className="bg-white dark:bg-[#0E1B36] rounded-2xl border border-slate-200 dark:border-slate-700/80 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">What You Stand to Gain</h2>
              </div>
              <span className="text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800/70">
                Benefits &amp; Recognition
              </span>
            </div>

            {(competition.benefits || []).length > 0 ? (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(competition.benefits || []).map((benefit, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs text-slate-800 dark:text-amber-100 bg-amber-50/50 dark:bg-amber-950/35 p-3 rounded-xl border border-amber-200/70 dark:border-amber-800/60"
                  >
                    <Award className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed font-medium">{benefit}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#132342] border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400 text-center">
                Specific prizes, awards, and participation benefits for this competition have not been published yet.
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Competition Timeline */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0E1B36] rounded-2xl border border-slate-200 dark:border-slate-700/80 p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-brand-primary dark:text-blue-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Competition Timeline</h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Key Milestones</span>
            </div>

            {/* Stepper Timeline */}
            {competition.timeline.length > 0 ? (
              <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-700">
                {competition.timeline.map((step, idx) => {
                  let badgeDot = 'bg-slate-300 dark:bg-slate-600 border-white dark:border-[#0E1B36] ring-2 ring-slate-100 dark:ring-slate-800';
                  let textColor = 'text-slate-500 dark:text-slate-400';

                  if (step.status === 'completed') {
                    badgeDot = 'bg-emerald-600 border-white dark:border-[#0E1B36] ring-2 ring-emerald-100 dark:ring-emerald-900/60';
                    textColor = 'text-emerald-800 dark:text-emerald-300';
                  } else if (step.status === 'current') {
                    badgeDot = 'bg-amber-500 border-white dark:border-[#0E1B36] ring-4 ring-amber-100 dark:ring-amber-900/60 animate-pulse';
                    textColor = 'text-amber-900 dark:text-amber-300 font-bold';
                  }

                  return (
                    <div key={step.id || idx} className="relative">
                      {/* Node Dot */}
                      <div
                        className={`absolute -left-6 top-1 w-3.5 h-3.5 rounded-full border-2 ${badgeDot}`}
                      />

                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                            {step.phase}
                          </span>
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded ${textColor} ${
                              step.status === 'current'
                                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300'
                                : step.status === 'completed'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {step.status}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-brand-primary dark:text-blue-400 mt-0.5">
                          {step.date}
                        </p>
                        {step.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                            {step.description}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-slate-50 dark:bg-[#132342] border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-1.5">
                <Clock className="w-6 h-6 text-slate-400 dark:text-slate-500 mx-auto" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">No Milestones Scheduled Yet</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Competition timeline milestones will appear here once published by the Competitions Board.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
