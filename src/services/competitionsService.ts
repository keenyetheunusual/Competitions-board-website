import { Competition, CompetitionDocument, TimelineMilestone } from '../types/competition';
import { formatDateDdmmyyyy } from '../utils/dateFormat';
import { isEffectiveEoiOpen } from '../utils/eoiDeadline';

export interface CompetitionsResponse {
  competitions: Competition[];
  connected: boolean;
  source: 'supabase' | 'sample' | 'unconfigured' | 'error';
  error?: string;
}

/**
 * Formats a single competition date in DD/MM/YYYY when an ISO date exists,
 * while preserving custom text (e.g. ranges or timestamps with hours).
 */
function resolveSingleDateDisplay(isoDate?: string | null, display?: string | null): string {
  const isoFormatted = isoDate ? formatDateDdmmyyyy(isoDate, '') : '';
  const trimmedDisplay = (display || '').trim();

  if (isoFormatted) {
    if (!trimmedDisplay) return isoFormatted;
    // If custom display has extra time/note details (like "at 23:59 WAT"), keep it
    if (/\d{1,2}:\d{2}|WAT|UTC|GMT|EST|TBD/i.test(trimmedDisplay)) {
      return trimmedDisplay;
    }
    return isoFormatted;
  }

  return trimmedDisplay || 'TBD';
}

function resolveRangeDateDisplay(
  startIso?: string | null,
  endIso?: string | null,
  display?: string | null
): string {
  const startFormatted = startIso ? formatDateDdmmyyyy(startIso, '') : '';
  const endFormatted = endIso ? formatDateDdmmyyyy(endIso, '') : '';
  const trimmedDisplay = (display || '').trim();

  if (startFormatted && endFormatted && startFormatted !== endFormatted) {
    return `${startFormatted} – ${endFormatted}`;
  }
  if (startFormatted) {
    return startFormatted;
  }
  return trimmedDisplay || 'TBD';
}

export function mapSupabaseToCompetition(row: any): Competition {
  const regDeadlineDisplay = resolveSingleDateDisplay(
    row.registration_deadline,
    row.registration_deadline_display
  );
  const memDeadlineDisplay = resolveSingleDateDisplay(
    row.memorial_deadline,
    row.memorial_deadline_display
  );

  const rawDocs = Array.isArray(row.documents) ? [...row.documents] : [];
  rawDocs.sort((a: any, b: any) => {
    const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return String(b.uploaded_at || '').localeCompare(String(a.uploaded_at || ''));
  });

  const documents: CompetitionDocument[] = rawDocs.map((doc: any) => ({
    id: doc.id || `doc-${Math.random().toString(36).substring(2, 9)}`,
    title: doc.title || 'Untitled Document',
    type: doc.type || 'Other',
    filename: doc.filename || 'document.pdf',
    size: doc.size_display || (doc.file_size_bytes ? `${Math.round(doc.file_size_bytes / 1024)} KB` : 'N/A'),
    updatedDate: doc.uploaded_at
      ? formatDateDdmmyyyy(doc.uploaded_at, 'Recent')
      : 'Recent',
    description: doc.description || '',
    storagePath: doc.storage_path || undefined,
    publicUrl: doc.public_url || undefined,
    fileSizeBytes: doc.file_size_bytes ? Number(doc.file_size_bytes) : undefined,
    sortOrder: typeof doc.sort_order === 'number' ? doc.sort_order : 0,
  }));

  const rawTimeline = Array.isArray(row.timeline) ? [...row.timeline] : [];
  rawTimeline.sort((a: any, b: any) => {
    const aDate = a.milestone_date || '';
    const bDate = b.milestone_date || '';
    if (aDate && bDate && aDate !== bDate) {
      return aDate.localeCompare(bDate);
    }
    if (aDate && !bDate) return -1;
    if (!aDate && bDate) return 1;
    const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return String(a.created_at || '').localeCompare(String(b.created_at || ''));
  });

  const timeline: TimelineMilestone[] = rawTimeline.map((m: any) => ({
    id: m.id,
    phase: m.phase || 'Milestone',
    date: resolveSingleDateDisplay(m.milestone_date, m.date_display),
    rawDate: m.milestone_date || undefined,
    description: m.description || '',
    status: (m.status === 'completed' || m.status === 'current' || m.status === 'upcoming') ? m.status : 'upcoming',
    sortOrder: typeof m.sort_order === 'number' ? m.sort_order : 0,
  }));

  const benefits: string[] = Array.isArray(row.benefits)
    ? row.benefits.filter((b: any) => typeof b === 'string' && b.trim().length > 0).map((b: string) => b.trim())
    : [];

  return {
    id: row.id,
    name: row.name || 'Untitled Competition',
    abbreviation: row.abbreviation || 'COMP',
    fullName: row.full_name || row.name || '',
    edition: row.edition || 'Current Edition',
    description: row.description || '',
    category: row.category || 'International Moot',
    registrationDeadline: regDeadlineDisplay,
    registrationDeadlineIso: row.registration_deadline || '',
    memorialDeadline: memDeadlineDisplay,
    memorialDeadlineIso: row.memorial_deadline || '',
    nationalRoundsDate: resolveRangeDateDisplay(
      row.national_rounds_start_date,
      row.national_rounds_end_date,
      row.national_rounds_display
    ),
    nationalRoundsStartDateIso: row.national_rounds_start_date || undefined,
    nationalRoundsEndDateIso: row.national_rounds_end_date || undefined,
    nationalRoundsLocation: row.national_rounds_location || 'To be announced',
    finalRoundsDate: resolveRangeDateDisplay(
      row.final_rounds_start_date,
      row.final_rounds_end_date,
      row.final_rounds_display
    ),
    finalRoundsStartDateIso: row.final_rounds_start_date || undefined,
    finalRoundsEndDateIso: row.final_rounds_end_date || undefined,
    finalRoundsLocation: row.final_rounds_location || 'To be announced',
    registeredStatus: Boolean(row.registered_status),
    registrationFee: row.registration_fee || 'Not specified',
    numberOfParticipants: row.number_of_participants || 'Unspecified',
    officialWebsite: row.official_website || '#',
    registrationRequirements: Array.isArray(row.registration_requirements) ? row.registration_requirements : [],
    benefits,
    timeline,
    documents,
    boardContactPerson: row.board_contact_person,
    teamCoach: row.team_coach,
    priorityLevel: row.priority_level || 'Medium',
    isPublished: row.is_published !== undefined ? Boolean(row.is_published) : true,
    eoiOpen: isEffectiveEoiOpen(row.eoi_open === true, row.eoi_closes_at || null),
    eoiClosesAt: row.eoi_closes_at || null,
  };
}

export async function fetchCompetitionsFromApi(): Promise<CompetitionsResponse> {
  try {
    const res = await fetch('/api/competitions');
    if (!res.ok) {
      const errorJson = await res.json().catch(() => ({}));
      return {
        competitions: [],
        connected: false,
        source: 'error',
        error: errorJson.error || `Server responded with status ${res.status}`,
      };
    }

    const data = await res.json();
    const rawList = Array.isArray(data.competitions) ? data.competitions : [];
    const mapped = rawList.map(mapSupabaseToCompetition);

    return {
      competitions: mapped,
      connected: Boolean(data.connected),
      source: data.source === 'supabase' ? 'supabase' : 'unconfigured',
      error: data.error,
    };
  } catch (err: any) {
    return {
      competitions: [],
      connected: false,
      source: 'error',
      error: err.message || 'Network error connecting to backend API',
    };
  }
}
