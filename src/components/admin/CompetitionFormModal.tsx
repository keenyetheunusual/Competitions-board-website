import React, { useState, useEffect } from 'react';
import { CompetitionDbRecord, CompetitionFormData } from '../../types/competition';
import {
  generateSlug,
  formatDisplayDate,
  mapDbRecordToFormData,
} from '../../services/adminCompetitionsService';
import { DateInputDDMMYYYY } from '../DateInputDDMMYYYY';
import {
  X,
  Save,
  Loader2,
  AlertCircle,
  Plus,
  Trash2,
  Calendar,
  Shield,
  HelpCircle,
  Sparkles,
  Link as LinkIcon,
  Gift,
  Globe,
  EyeOff,
} from 'lucide-react';

interface CompetitionFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialRecord?: CompetitionDbRecord | null;
  isSaving: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (formData: CompetitionFormData, id?: string) => Promise<boolean>;
}

const CATEGORY_OPTIONS = [
  'International Moot',
  'National Moot',
  'Regional Moot',
  'Specialised Law',
  'Academic Advocacy',
  'Arbitration',
  'Client Consultation',
  'Mediation & Negotiation',
  'Essay & Scholarly Writing',
];

const PRIORITY_OPTIONS: ('High' | 'Medium' | 'Routine')[] = ['High', 'Medium', 'Routine'];

export const CompetitionFormModal: React.FC<CompetitionFormModalProps> = ({
  isOpen,
  mode,
  initialRecord,
  isSaving,
  error,
  onClose,
  onSubmit,
}) => {
  const [activeSection, setActiveSection] = useState<'basic' | 'registration' | 'rounds' | 'internal'>('basic');
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [newRequirement, setNewRequirement] = useState('');
  const [newBenefit, setNewBenefit] = useState('');
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const [formData, setFormData] = useState<CompetitionFormData>({
    id: '',
    name: '',
    abbreviation: '',
    fullName: '',
    edition: '',
    description: '',
    category: 'International Moot',
    registrationDeadline: '',
    registrationDeadlineDisplay: '',
    registrationFee: '',
    registrationRequirements: [],
    benefits: [],
    registeredStatus: false,
    numberOfParticipants: '',
    officialWebsite: '',
    memorialDeadline: '',
    memorialDeadlineDisplay: '',
    nationalRoundsStartDate: '',
    nationalRoundsEndDate: '',
    nationalRoundsDisplay: '',
    nationalRoundsLocation: '',
    finalRoundsStartDate: '',
    finalRoundsEndDate: '',
    finalRoundsDisplay: '',
    finalRoundsLocation: '',
    boardContactPerson: '',
    teamCoach: '',
    priorityLevel: 'Medium',
    isPublished: false,
  });

  const [isDirty, setIsDirty] = useState(false);

  // Initialize form when opening or when initialRecord changes
  useEffect(() => {
    if (isOpen) {
      if (mode === 'edit' && initialRecord) {
        setFormData(mapDbRecordToFormData(initialRecord));
      } else {
        setFormData({
          id: '',
          name: '',
          abbreviation: '',
          fullName: '',
          edition: '2026/2027 Edition',
          description: '',
          category: 'International Moot',
          registrationDeadline: '',
          registrationDeadlineDisplay: '',
          registrationFee: 'Free Entry',
          registrationRequirements: [
            'Faculty of Law University of Uyo registered student',
            'Submission of applicant CV & academic profile',
          ],
          benefits: [],
          registeredStatus: false,
          numberOfParticipants: '4 Students (2 Advocates, 2 Researchers)',
          officialWebsite: '',
          memorialDeadline: '',
          memorialDeadlineDisplay: '',
          nationalRoundsStartDate: '',
          nationalRoundsEndDate: '',
          nationalRoundsDisplay: '',
          nationalRoundsLocation: '',
          finalRoundsStartDate: '',
          finalRoundsEndDate: '',
          finalRoundsDisplay: '',
          finalRoundsLocation: '',
          boardContactPerson: 'Competitions Board Secretariat',
          teamCoach: '',
          priorityLevel: 'Medium',
          isPublished: false,
        });
      }
      setActiveSection('basic');
      setIsDirty(false);
      setShowDiscardConfirm(false);
      setNewBenefit('');
      setNewRequirement('');
      setValidationErrors({});
    }
  }, [isOpen, mode, initialRecord]);

  if (!isOpen) return null;

  const handleChange = (field: keyof CompetitionFormData, value: any) => {
    setIsDirty(true);
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };

      // Auto-update generated slug if user updates name in create mode and hasn't manually edited slug
      if (field === 'name' && mode === 'create' && !prev.id) {
        // ID preview auto-generated
      }

      // Auto-suggest display dates if ISO dates are picked and display is blank
      if (field === 'registrationDeadline' && value && !prev.registrationDeadlineDisplay) {
        updated.registrationDeadlineDisplay = formatDisplayDate(value);
      }
      if (field === 'memorialDeadline' && value && !prev.memorialDeadlineDisplay) {
        updated.memorialDeadlineDisplay = formatDisplayDate(value);
      }

      return updated;
    });

    if (validationErrors[field]) {
      setValidationErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
  };

  const handleAddRequirement = () => {
    const trimmed = newRequirement.trim();
    if (!trimmed) return;
    setIsDirty(true);
    setFormData((prev) => ({
      ...prev,
      registrationRequirements: [...prev.registrationRequirements, trimmed],
    }));
    setNewRequirement('');
  };

  const handleRemoveRequirement = (index: number) => {
    setIsDirty(true);
    setFormData((prev) => ({
      ...prev,
      registrationRequirements: prev.registrationRequirements.filter((_, i) => i !== index),
    }));
  };

  const handleAddBenefit = () => {
    const trimmed = newBenefit.trim();
    if (!trimmed) return;
    setIsDirty(true);
    setFormData((prev) => ({
      ...prev,
      benefits: [...prev.benefits, trimmed],
    }));
    setNewBenefit('');
  };

  const handleRemoveBenefit = (index: number) => {
    setIsDirty(true);
    setFormData((prev) => ({
      ...prev,
      benefits: prev.benefits.filter((_, i) => i !== index),
    }));
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (!formData.name.trim()) {
      errors.name = 'Competition Name is required.';
    }

    if (formData.officialWebsite.trim()) {
      const url = formData.officialWebsite.trim();
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        errors.officialWebsite = 'Website URL must begin with http:// or https://';
      }
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      // Switch to section with error
      if (validationErrors.name) setActiveSection('basic');
      else if (validationErrors.officialWebsite) setActiveSection('registration');
      return;
    }

    const success = await onSubmit(formData, mode === 'edit' ? initialRecord?.id : undefined);
    if (success) {
      setIsDirty(false);
      onClose();
    }
  };

  const handleSafeClose = () => {
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full my-6 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-[#0B2545] text-white p-5 sm:p-6 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 bg-amber-400/20 px-2.5 py-0.5 rounded-full border border-amber-300/30">
                {mode === 'create' ? 'Database Creation' : 'Record Modification'}
              </span>
              <span className="text-xs text-slate-300">•</span>
              <span className="text-xs text-slate-300">Faculty of Law, Uniuyo</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
              {mode === 'create' ? 'Add New Competition' : `Edit: ${initialRecord?.name}`}
            </h2>
            <p className="text-xs text-slate-300">
              {mode === 'create'
                ? 'Populate all public and internal details for this advocacy competition.'
                : 'Modify and update official moot competition records in public.competitions.'}
            </p>
          </div>
          <button
            onClick={handleSafeClose}
            disabled={isSaving}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Close Form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-4 sm:px-6 overflow-x-auto shrink-0 gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setActiveSection('basic')}
            className={`py-3 px-3 text-xs font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeSection === 'basic'
                ? 'border-[#0B2545] text-[#0B2545]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            1. Basic Information
            {validationErrors.name && (
              <span className="ml-1.5 w-2 h-2 rounded-full bg-rose-500 inline-block"></span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('registration')}
            className={`py-3 px-3 text-xs font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeSection === 'registration'
                ? 'border-[#0B2545] text-[#0B2545]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            2. Registration & Fees
            {validationErrors.officialWebsite && (
              <span className="ml-1.5 w-2 h-2 rounded-full bg-rose-500 inline-block"></span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('rounds')}
            className={`py-3 px-3 text-xs font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeSection === 'rounds'
                ? 'border-[#0B2545] text-[#0B2545]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            3. Memorial & Rounds
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('internal')}
            className={`py-3 px-3 text-xs font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeSection === 'internal'
                ? 'border-amber-600 text-amber-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-amber-600" />
            <span>4. Internal Board Metadata</span>
          </button>
        </div>

        {/* Global Error Banner */}
        {error && (
          <div className="p-3 mx-4 sm:mx-6 mt-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <div className="space-y-0.5">
              <span className="font-bold">Database Operation Error:</span>
              <p>{error}</p>
            </div>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 text-xs text-slate-700">
          {/* SECTION 1: BASIC INFORMATION */}
          {activeSection === 'basic' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide">
                  Competition Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  placeholder="e.g. All-Nigeria Law Students Moot Championship"
                  required
                  className={`w-full px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
                    validationErrors.name ? 'border-rose-400 bg-rose-50/30' : 'border-slate-300 bg-white'
                  }`}
                />
                {validationErrors.name && (
                  <p className="text-[11px] text-rose-600 font-semibold">{validationErrors.name}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Abbreviation / Acronym
                  </label>
                  <input
                    type="text"
                    value={formData.abbreviation}
                    onChange={(e) => handleChange('abbreviation', e.target.value)}
                    placeholder="e.g. NLSM"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                  />
                  <p className="text-[10px] text-slate-400">Short label used on tags and timeline cards.</p>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Category
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => handleChange('category', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Full Formal Title
                  </label>
                  <input
                    type="text"
                    value={formData.fullName}
                    onChange={(e) => handleChange('fullName', e.target.value)}
                    placeholder="e.g. 15th Annual Nigerian Law School National Advocacy Tournament"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Edition / Academic Session
                  </label>
                  <input
                    type="text"
                    value={formData.edition}
                    onChange={(e) => handleChange('edition', e.target.value)}
                    placeholder="e.g. 14th Edition (2026/2027)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                  Description & Context
                </label>
                <textarea
                  rows={4}
                  value={formData.description}
                  onChange={(e) => handleChange('description', e.target.value)}
                  placeholder="Provide an overview of the competition, theme, advocacy focus, and university background..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs leading-relaxed"
                />
              </div>

              {/* What You Stand to Gain (Competition-specific benefits) */}
              <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wide">
                    <Gift className="w-4 h-4 text-amber-600" />
                    <span>What You Stand to Gain (Prizes, Awards &amp; Benefits)</span>
                  </label>
                  <span className="text-[10px] font-semibold text-amber-800">
                    {formData.benefits.length} benefit(s)
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Add competition-specific rewards such as cash prizes, certificates, trophies, fellowships, or international exposure.
                </p>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newBenefit}
                    onChange={(e) => setNewBenefit(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddBenefit();
                      }
                    }}
                    placeholder="e.g. Winner trophy & certificates of participation..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddBenefit}
                    className="inline-flex items-center gap-1 px-3 py-2 bg-[#0B2545] hover:bg-[#133E7C] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {formData.benefits.length > 0 ? (
                  <ul className="space-y-1.5 pt-1">
                    {formData.benefits.map((benefit, idx) => (
                      <li
                        key={idx}
                        className="flex items-center justify-between p-2 rounded-lg bg-white border border-amber-200/80 text-xs"
                      >
                        <span className="text-slate-800 flex-1 pr-2 font-medium">• {benefit}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveBenefit(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors cursor-pointer"
                          title="Remove benefit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">
                    No benefits added yet. Leave blank if none have been published.
                  </p>
                )}
              </div>

              {/* Public Visibility (Publishing Control) */}
              <div
                className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  formData.isPublished
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-amber-50/60 border-amber-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {formData.isPublished ? (
                      <Globe className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : (
                      <EyeOff className="w-4 h-4 text-amber-700 shrink-0" />
                    )}
                    <span className="font-bold text-slate-900 text-xs">
                      Public Hub Visibility:{' '}
                      {formData.isPublished ? 'Published (Visible to Students)' : 'Draft (Unpublished)'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {formData.isPublished
                      ? 'Visible on public listings, dashboard, calendar, search, and direct competition links. Independent of EOI status and team registration.'
                      : 'Hidden from all public pages and direct student URLs until published. Admins can still manage documents, milestones, and EOI settings.'}
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0 self-start sm:self-center">
                  <input
                    type="checkbox"
                    checked={formData.isPublished}
                    onChange={(e) => handleChange('isPublished', e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {/* Unique ID slug preview */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 text-[11px] uppercase tracking-wide">
                    Database Primary Key (ID)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {mode === 'edit' ? 'Immutable' : 'Auto-derived from title'}
                  </span>
                </div>
                {mode === 'create' ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={formData.id || generateSlug(formData.name)}
                      onChange={(e) => handleChange('id', e.target.value)}
                      placeholder="e.g. all-nigeria-moot-2027"
                      className="flex-1 font-mono text-xs px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleChange('id', generateSlug(formData.name))}
                      className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-200 hover:bg-slate-300 rounded text-slate-700"
                    >
                      Reset Slug
                    </button>
                  </div>
                ) : (
                  <code className="font-mono text-xs text-[#0B2545] font-bold block bg-white px-2.5 py-1.5 rounded border border-slate-200">
                    {initialRecord?.id}
                  </code>
                )}
              </div>
            </div>
          )}

          {/* SECTION 2: REGISTRATION & FEES */}
          {activeSection === 'registration' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Registration Deadline (DD/MM/YYYY)
                  </label>
                  <DateInputDDMMYYYY
                    value={formData.registrationDeadline}
                    onChange={(iso) => handleChange('registrationDeadline', iso)}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                      Deadline Display Text
                    </label>
                    {formData.registrationDeadline && (
                      <button
                        type="button"
                        onClick={() =>
                          handleChange(
                            'registrationDeadlineDisplay',
                            formatDisplayDate(formData.registrationDeadline)
                          )
                        }
                        className="text-[10px] text-blue-700 font-semibold hover:underline"
                      >
                        Auto-format date
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formData.registrationDeadlineDisplay}
                    onChange={(e) => handleChange('registrationDeadlineDisplay', e.target.value)}
                    placeholder="e.g. 28/11/2026 at 23:59 WAT"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Registration Fee
                  </label>
                  <input
                    type="text"
                    value={formData.registrationFee}
                    onChange={(e) => handleChange('registrationFee', e.target.value)}
                    placeholder="e.g. ₦35,000 / $50 or Free Entry"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Delegation / Participants
                  </label>
                  <input
                    type="text"
                    value={formData.numberOfParticipants}
                    onChange={(e) => handleChange('numberOfParticipants', e.target.value)}
                    placeholder="e.g. 4 Students (2 Oralists, 2 Researchers)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                  Official External Website URL
                </label>
                <div className="relative">
                  <LinkIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="url"
                    value={formData.officialWebsite}
                    onChange={(e) => handleChange('officialWebsite', e.target.value)}
                    placeholder="https://example.org/competition"
                    className={`w-full pl-8 pr-3 py-2 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
                      validationErrors.officialWebsite
                        ? 'border-rose-400 bg-rose-50/30'
                        : 'border-slate-300 bg-white'
                    }`}
                  />
                </div>
                {validationErrors.officialWebsite && (
                  <p className="text-[11px] text-rose-600 font-semibold">
                    {validationErrors.officialWebsite}
                  </p>
                )}
              </div>

              {/* Registered Status Toggle */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                <div>
                  <span className="block font-bold text-slate-900 text-xs">
                    Team Uniuyo Registration Status
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Indicate if the Faculty of Law has formally registered a delegation for this edition.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.registeredStatus}
                    onChange={(e) => handleChange('registeredStatus', e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {/* Dynamic Registration Requirements List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide">
                    Registration Requirements (PostgreSQL text[])
                  </label>
                  <span className="text-[10px] text-slate-400">
                    {formData.registrationRequirements.length} requirement(s) cataloged
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newRequirement}
                    onChange={(e) => setNewRequirement(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddRequirement();
                      }
                    }}
                    placeholder="Add an eligibility requirement (e.g. Faculty Dean recommendation)..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddRequirement}
                    className="inline-flex items-center gap-1 px-3 py-2 bg-[#0B2545] hover:bg-[#133E7C] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {formData.registrationRequirements.length > 0 ? (
                  <ul className="space-y-1.5 pt-1">
                    {formData.registrationRequirements.map((req, idx) => (
                      <li
                        key={idx}
                        className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/80 text-xs"
                      >
                        <span className="text-slate-700 flex-1 pr-2">• {req}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveRequirement(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">
                    No requirements specified yet. Use the field above to add eligibility criteria.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* SECTION 3: MEMORIAL & ROUNDS */}
          {activeSection === 'rounds' && (
            <div className="space-y-5 animate-fadeIn">
              {/* Memorial Submission */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <span className="font-bold text-[#0B2545] text-xs uppercase tracking-wide block">
                  Memorial / Brief Submission Phase
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase">
                      Memorial Deadline (DD/MM/YYYY)
                    </label>
                    <DateInputDDMMYYYY
                      value={formData.memorialDeadline}
                      onChange={(iso) => handleChange('memorialDeadline', iso)}
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-slate-600 uppercase">
                        Memorial Display Text
                      </label>
                      {formData.memorialDeadline && (
                        <button
                          type="button"
                          onClick={() =>
                            handleChange(
                              'memorialDeadlineDisplay',
                              formatDisplayDate(formData.memorialDeadline)
                            )
                          }
                          className="text-[10px] text-blue-700 font-semibold hover:underline"
                        >
                          Auto-format
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={formData.memorialDeadlineDisplay}
                      onChange={(e) => handleChange('memorialDeadlineDisplay', e.target.value)}
                      placeholder="e.g. 15/01/2027 at 23:59 WAT"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* National Qualifying Rounds */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <span className="font-bold text-slate-800 text-xs uppercase tracking-wide block">
                  National / Qualifying Rounds
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase">
                      Start Date (DD/MM/YYYY)
                    </label>
                    <DateInputDDMMYYYY
                      value={formData.nationalRoundsStartDate}
                      onChange={(iso) => handleChange('nationalRoundsStartDate', iso)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase">
                      End Date (DD/MM/YYYY)
                    </label>
                    <DateInputDDMMYYYY
                      value={formData.nationalRoundsEndDate}
                      onChange={(iso) => handleChange('nationalRoundsEndDate', iso)}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase">
                      Display Date (Text)
                    </label>
                    <input
                      type="text"
                      value={formData.nationalRoundsDisplay}
                      onChange={(e) => handleChange('nationalRoundsDisplay', e.target.value)}
                      placeholder="e.g. 10/03/2027 - 14/03/2027"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase">
                      Location / Venue
                    </label>
                    <input
                      type="text"
                      value={formData.nationalRoundsLocation}
                      onChange={(e) => handleChange('nationalRoundsLocation', e.target.value)}
                      placeholder="e.g. Nigerian Law School, Bwari, Abuja"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Final / International Rounds */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <span className="font-bold text-slate-800 text-xs uppercase tracking-wide block">
                  Final / International Championship Rounds
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase">
                      Start Date (DD/MM/YYYY)
                    </label>
                    <DateInputDDMMYYYY
                      value={formData.finalRoundsStartDate}
                      onChange={(iso) => handleChange('finalRoundsStartDate', iso)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase">
                      End Date (DD/MM/YYYY)
                    </label>
                    <DateInputDDMMYYYY
                      value={formData.finalRoundsEndDate}
                      onChange={(iso) => handleChange('finalRoundsEndDate', iso)}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase">
                      Display Date (Text)
                    </label>
                    <input
                      type="text"
                      value={formData.finalRoundsDisplay}
                      onChange={(e) => handleChange('finalRoundsDisplay', e.target.value)}
                      placeholder="e.g. April 20 - 25, 2027"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase">
                      Location / Venue
                    </label>
                    <input
                      type="text"
                      value={formData.finalRoundsLocation}
                      onChange={(e) => handleChange('finalRoundsLocation', e.target.value)}
                      placeholder="e.g. Peace Palace, The Hague, Netherlands"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: INTERNAL BOARD METADATA */}
          {activeSection === 'internal' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200/90 text-amber-900 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-800">
                  <Shield className="w-4 h-4 text-amber-600" />
                  <span>Strictly Internal Administrative Fields</span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  These three columns (<code className="font-mono">board_contact_person</code>,{' '}
                  <code className="font-mono">team_coach</code>, and{' '}
                  <code className="font-mono">priority_level</code>) exist only in{' '}
                  <code className="font-mono">public.competitions</code> and are strictly excluded
                  from the public view and public API.
                </p>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide">
                  Board Contact Person / Lead Coordinator
                </label>
                <input
                  type="text"
                  value={formData.boardContactPerson}
                  onChange={(e) => handleChange('boardContactPerson', e.target.value)}
                  placeholder="e.g. Dr. E. Udofia (Moot Board Director) or Staff Advisor"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide">
                  Assigned Team Coach / Faculty Mentor
                </label>
                <input
                  type="text"
                  value={formData.teamCoach}
                  onChange={(e) => handleChange('teamCoach', e.target.value)}
                  placeholder="e.g. Barrister A. Akpan (Faculty Advocate)"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0B2545] bg-white text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide">
                  Internal Board Priority Level
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {PRIORITY_OPTIONS.map((level) => (
                    <label
                      key={level}
                      className={`p-3 rounded-xl border flex items-center justify-center gap-2 cursor-pointer font-bold text-xs transition-all ${
                        formData.priorityLevel === level
                          ? level === 'High'
                            ? 'bg-rose-50 border-rose-300 text-rose-800 ring-2 ring-rose-400'
                            : level === 'Medium'
                            ? 'bg-amber-50 border-amber-300 text-amber-800 ring-2 ring-amber-400'
                            : 'bg-blue-50 border-blue-300 text-blue-800 ring-2 ring-blue-400'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="priorityLevel"
                        value={level}
                        checked={formData.priorityLevel === level}
                        onChange={() => handleChange('priorityLevel', level)}
                        className="sr-only"
                      />
                      <span>{level} Priority</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Form Actions Footer */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-slate-500 text-[11px]">
              {isDirty && (
                <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                  <span>Unsaved changes in form</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={handleSafeClose}
                disabled={isSaving}
                className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0B2545] hover:bg-[#133E7C] text-white text-xs font-bold rounded-lg transition-colors shadow-2xs cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                    <span>Saving to Supabase...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5 text-amber-400" />
                    <span>{mode === 'create' ? 'Create Competition' : 'Save Changes'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Discard Unsaved Changes Alert Modal */}
        {showDiscardConfirm && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-sm w-full p-5 space-y-3">
              <div className="flex items-center gap-2 text-amber-700 font-bold text-sm">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                <span>Discard Unsaved Changes?</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                You have unsaved changes in this form. If you close now, your modifications will not be saved to Supabase.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDiscardConfirm(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDiscardConfirm(false);
                    onClose();
                  }}
                  className="px-3 py-1.5 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg"
                >
                  Discard & Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
