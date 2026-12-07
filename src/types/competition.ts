export type DocumentType =
  | 'Moot Problem'
  | 'Competition Rules'
  | 'Clarifications'
  | 'Memorial Template'
  | 'Scoresheet Guidelines'
  | 'Other';

export type MilestoneStatus = 'completed' | 'current' | 'upcoming';

export interface CompetitionDocument {
  id: string;
  title: string;
  type: DocumentType;
  filename: string;
  size: string;
  updatedDate: string;
  description?: string;
  storagePath?: string;
  publicUrl?: string;
  fileSizeBytes?: number;
  sortOrder?: number;
}

export interface TimelineMilestone {
  id?: string;
  phase: string;
  date: string;
  rawDate?: string; // YYYY-MM-DD
  description: string;
  status: MilestoneStatus;
  sortOrder?: number;
}

export interface Competition {
  id: string;
  name: string;
  abbreviation: string;
  fullName: string;
  edition: string;
  description: string;
  category:
    | 'International Moot'
    | 'National Moot'
    | 'Regional Moot'
    | 'Specialised Law'
    | 'Academic Advocacy'
    | 'Arbitration'
    | 'Client Consultation'
    | 'Mediation & Negotiation'
    | 'Essay & Scholarly Writing';
  
  // Dates and locations
  registrationDeadline: string; // Formatted string, e.g. "20/11/2026"
  registrationDeadlineIso: string; // YYYY-MM-DD
  memorialDeadline: string; // Formatted string, e.g. "12/01/2027"
  memorialDeadlineIso: string; // YYYY-MM-DD
  nationalRoundsDate: string;
  nationalRoundsStartDateIso?: string;
  nationalRoundsEndDateIso?: string;
  nationalRoundsLocation: string;
  finalRoundsDate: string;
  finalRoundsStartDateIso?: string;
  finalRoundsEndDateIso?: string;
  finalRoundsLocation: string;
  
  // Registration and participation
  registeredStatus: boolean; // Yes or No
  registrationFee: string;
  numberOfParticipants: string;
  officialWebsite: string;
  registrationRequirements: string[];
  benefits?: string[];
  
  // Timeline and documents
  timeline: TimelineMilestone[];
  documents: CompetitionDocument[];
  
  // Administrative meta for Uniuyo Board
  boardContactPerson?: string;
  teamCoach?: string;
  priorityLevel?: 'High' | 'Medium' | 'Routine';
  isPublished?: boolean;
  eoiOpen?: boolean;
  eoiClosesAt?: string | null;
}

export type ViewMode = 
  | 'dashboard' 
  | 'competitions' 
  | 'details' 
  | 'calendar' 
  | 'admin-login' 
  | 'admin-dashboard';

export interface AdminProfile {
  userId: string;
  email?: string;
  role: 'super_admin' | 'admin';
  createdAt?: string;
}

export interface CompetitionDbRecord {
  id: string;
  name: string;
  abbreviation: string | null;
  full_name: string | null;
  edition: string | null;
  description: string | null;
  category: string | null;
  registration_deadline: string | null;
  registration_deadline_display: string | null;
  memorial_deadline: string | null;
  memorial_deadline_display: string | null;
  national_rounds_start_date: string | null;
  national_rounds_end_date: string | null;
  national_rounds_display: string | null;
  national_rounds_location: string | null;
  final_rounds_start_date: string | null;
  final_rounds_end_date: string | null;
  final_rounds_display: string | null;
  final_rounds_location: string | null;
  registered_status: boolean;
  registration_fee: string | null;
  number_of_participants: string | null;
  official_website: string | null;
  registration_requirements: string[] | null;
  benefits?: string[] | null;
  board_contact_person: string | null;
  team_coach: string | null;
  priority_level: string | null;
  is_published?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CompetitionFormData {
  id?: string;
  name: string;
  abbreviation: string;
  fullName: string;
  edition: string;
  description: string;
  category: string;
  registrationDeadline: string;
  registrationDeadlineDisplay: string;
  registrationFee: string;
  registrationRequirements: string[];
  benefits: string[];
  registeredStatus: boolean;
  numberOfParticipants: string;
  officialWebsite: string;
  memorialDeadline: string;
  memorialDeadlineDisplay: string;
  nationalRoundsStartDate: string;
  nationalRoundsEndDate: string;
  nationalRoundsDisplay: string;
  nationalRoundsLocation: string;
  finalRoundsStartDate: string;
  finalRoundsEndDate: string;
  finalRoundsDisplay: string;
  finalRoundsLocation: string;
  boardContactPerson: string;
  teamCoach: string;
  priorityLevel: 'High' | 'Medium' | 'Routine';
  isPublished: boolean;
}

export interface CompetitionDocumentDbRecord {
  id: string;
  competition_id: string;
  title: string;
  type: DocumentType;
  filename: string;
  storage_path: string | null;
  file_size_bytes: number | null;
  size_display: string | null;
  description: string | null;
  sort_order: number;
  uploaded_at: string;
}

export interface CompetitionMilestoneDbRecord {
  id: string;
  competition_id: string;
  phase: string;
  milestone_date: string | null;
  date_display: string | null;
  description: string | null;
  status: MilestoneStatus;
  sort_order: number;
  created_at: string;
}

export interface DocumentMetadataFormData {
  competitionId: string;
  title: string;
  type: DocumentType;
  description: string;
  sortOrder: number;
}

export interface MilestoneFormData {
  competitionId: string;
  phase: string;
  milestoneDate: string;
  dateDisplay: string;
  description: string;
  status: MilestoneStatus;
  sortOrder: number;
}

export type InterestQuestionType =
  | 'short_text'
  | 'long_text'
  | 'multiple_choice'
  | 'checkboxes'
  | 'dropdown'
  | 'file_upload'
  | 'linear_scale'
  | 'rating'
  | 'date'
  | 'time'
  | 'yes_no';

export interface InterestQuestion {
  id: string;
  label: string;
  description?: string;
  type: InterestQuestionType;
  required: boolean;
  // short_text / long_text
  placeholder?: string;
  // multiple_choice / checkboxes / dropdown
  options?: string[];
  allowOther?: boolean;
  // file_upload
  allowedFileTypes?: string[];
  maxFileSizeMb?: number;
  maxFiles?: number;
  // linear_scale
  scaleMin?: number;
  scaleMax?: number;
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
  // rating
  ratingMax?: number;
}

export interface InterestUploadedFileRef {
  uploadId: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  storagePath?: string;
  deleteToken?: string;
}

export type InterestAnswerValue =
  | string
  | number
  | string[]
  | InterestUploadedFileRef[];

export interface PublicInterestSettings {
  competitionId: string;
  isOpen: boolean;
  closesAt?: string | null;
  closedReason?: 'DEADLINE_EXPIRED' | 'MANUAL_CLOSED' | null;
  customQuestions: InterestQuestion[];
  updatedAt?: string;
}

export interface AdminInterestSettings extends PublicInterestSettings {
  whatsappGroupUrl: string;
  createdAt?: string;
}

export interface InterestSubmissionPayload {
  competitionId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  level: string;
  answers: Record<string, InterestAnswerValue>;
}

export interface InterestSubmissionResponse {
  success: boolean;
  submissionId?: string;
  competitionId?: string;
  submittedAt?: string;
  whatsappGroupUrl?: string | null;
  error?: string;
  closedReason?: 'DEADLINE_EXPIRED' | 'MANUAL_CLOSED' | null;
  closesAt?: string | null;
  code?:
    | 'DUPLICATE_SUBMISSION'
    | 'INTEREST_CLOSED'
    | 'VALIDATION_ERROR'
    | 'SCHEMA_PENDING'
    | 'UPLOAD_CONFIG_PENDING'
    | 'SERVER_ERROR';
}

export interface InterestSubmissionRecord {
  id: string;
  competitionId: string;
  fullName: string;
  email: string;
  normalizedEmail: string;
  phoneNumber: string;
  level: string;
  answers: Record<string, any>;
  submittedAt: string;
}
