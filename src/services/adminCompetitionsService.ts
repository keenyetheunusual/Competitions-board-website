import { SupabaseClient } from '@supabase/supabase-js';
import { CompetitionDbRecord, CompetitionFormData } from '../types/competition';
import { formatDateDdmmyyyy } from '../utils/dateFormat';

/**
 * Generates a clean URL/database safe slug from the competition name.
 * e.g., "Uniuyo Moot 2027" -> "uniuyo-moot-2027"
 */
export function generateSlug(name: string, customId?: string): string {
  if (customId && customId.trim()) {
    return customId
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 60);
  }

  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 45);

  return base || `comp-${Date.now().toString(36)}`;
}

/**
 * Helper to ensure a unique ID by checking collisions in the database.
 */
async function ensureUniqueId(client: SupabaseClient, baseSlug: string): Promise<string> {
  let candidate = baseSlug;
  let counter = 1;

  while (true) {
    const { data, error } = await client
      .from('competitions')
      .select('id')
      .eq('id', candidate)
      .limit(1);

    if (error) {
      console.warn('[Admin] Collision check query error, appending timestamp:', error);
      return `${candidate}-${Date.now().toString().slice(-4)}`;
    }

    if (!data || data.length === 0) {
      return candidate;
    }

    counter += 1;
    candidate = `${baseSlug}-${counter}`;
    if (counter > 20) {
      return `${baseSlug}-${Math.random().toString(36).substring(2, 7)}`;
    }
  }
}

/**
 * Format ISO date string (YYYY-MM-DD) into DD/MM/YYYY display string.
 */
export function formatDisplayDate(isoDate?: string): string {
  if (!isoDate || !isoDate.trim()) return '';
  return formatDateDdmmyyyy(isoDate, isoDate);
}

/**
 * Fetches all competitions from public.competitions using the authenticated administrator client.
 * This includes internal board information (board_contact_person, team_coach, priority_level).
 */
export async function fetchAdminCompetitions(client: SupabaseClient): Promise<{
  competitions: CompetitionDbRecord[];
  error?: string;
}> {
  try {
    const { data, error } = await client
      .from('competitions')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      return { competitions: [], error: error.message };
    }

    return { competitions: data || [] };
  } catch (err: any) {
    return { competitions: [], error: err.message || 'Failed to fetch competitions' };
  }
}

/**
 * Maps form data to exact public.competitions database row format.
 */
function mapFormToDbPayload(
  formData: CompetitionFormData,
  id: string,
  options: { includeBenefits?: boolean; includeIsPublished?: boolean } = {}
) {
  const { includeBenefits = true, includeIsPublished = true } = options;
  const basePayload: Record<string, any> = {
    id,
    name: formData.name.trim(),
    abbreviation: formData.abbreviation?.trim() || null,
    full_name: formData.fullName?.trim() || null,
    edition: formData.edition?.trim() || null,
    description: formData.description?.trim() || null,
    category: formData.category?.trim() || 'International Moot',
    registration_deadline: formData.registrationDeadline?.trim() || null,
    registration_deadline_display: formData.registrationDeadlineDisplay?.trim() || null,
    memorial_deadline: formData.memorialDeadline?.trim() || null,
    memorial_deadline_display: formData.memorialDeadlineDisplay?.trim() || null,
    national_rounds_start_date: formData.nationalRoundsStartDate?.trim() || null,
    national_rounds_end_date: formData.nationalRoundsEndDate?.trim() || null,
    national_rounds_display: formData.nationalRoundsDisplay?.trim() || null,
    national_rounds_location: formData.nationalRoundsLocation?.trim() || null,
    final_rounds_start_date: formData.finalRoundsStartDate?.trim() || null,
    final_rounds_end_date: formData.finalRoundsEndDate?.trim() || null,
    final_rounds_display: formData.finalRoundsDisplay?.trim() || null,
    final_rounds_location: formData.finalRoundsLocation?.trim() || null,
    registered_status: Boolean(formData.registeredStatus),
    registration_fee: formData.registrationFee?.trim() || null,
    number_of_participants: formData.numberOfParticipants?.trim() || null,
    official_website: formData.officialWebsite?.trim() || null,
    registration_requirements: Array.isArray(formData.registrationRequirements)
      ? formData.registrationRequirements.filter((r) => r.trim().length > 0)
      : [],
    board_contact_person: formData.boardContactPerson?.trim() || null,
    team_coach: formData.teamCoach?.trim() || null,
    priority_level: formData.priorityLevel?.trim() || 'Medium',
    updated_at: new Date().toISOString(),
  };

  if (includeBenefits) {
    basePayload.benefits = Array.isArray(formData.benefits)
      ? formData.benefits.map((b) => b.trim()).filter((b) => b.length > 0)
      : [];
  }

  if (includeIsPublished) {
    basePayload.is_published = Boolean(formData.isPublished);
  }

  return basePayload;
}

function isMissingColumnError(error: any, columnName: string): boolean {
  if (!error) return false;
  const msg = String(error.message || '').toLowerCase();
  const code = String(error.code || '');
  return (
    (code === 'PGRST204' || code === '42703' || msg.includes('column') || msg.includes('schema cache')) &&
    msg.includes(columnName.toLowerCase())
  );
}

/**
 * Creates a new competition record in public.competitions.
 */
export async function createCompetition(
  client: SupabaseClient,
  formData: CompetitionFormData
): Promise<{ success: boolean; data?: CompetitionDbRecord; error?: string; warning?: string }> {
  try {
    if (!formData.name || !formData.name.trim()) {
      return { success: false, error: 'Competition Name is required.' };
    }

    const baseSlug = generateSlug(formData.name, formData.id);
    const uniqueId = await ensureUniqueId(client, baseSlug);
    const payload = mapFormToDbPayload(formData, uniqueId, {
      includeBenefits: true,
      includeIsPublished: true,
    });

    const { data, error } = await client
      .from('competitions')
      .insert([payload])
      .select('*')
      .single();

    if (error && (isMissingColumnError(error, 'benefits') || isMissingColumnError(error, 'is_published'))) {
      const missingBenefits = isMissingColumnError(error, 'benefits');
      const missingPublished = isMissingColumnError(error, 'is_published');
      const fallbackPayload = mapFormToDbPayload(formData, uniqueId, {
        includeBenefits: !missingBenefits,
        includeIsPublished: !missingPublished,
      });
      const retry = await client
        .from('competitions')
        .insert([fallbackPayload])
        .select('*')
        .single();

      if (retry.error && (isMissingColumnError(retry.error, 'benefits') || isMissingColumnError(retry.error, 'is_published'))) {
        const minimalPayload = mapFormToDbPayload(formData, uniqueId, {
          includeBenefits: false,
          includeIsPublished: false,
        });
        const retry2 = await client
          .from('competitions')
          .insert([minimalPayload])
          .select('*')
          .single();

        if (retry2.error) {
          return { success: false, error: retry2.error.message };
        }
        return {
          success: true,
          data: retry2.data,
          warning:
            'Competition saved, but Phase 5A/5C.1 columns (benefits/is_published) are not yet in Supabase. Run the pending SQL migration.',
        };
      }

      if (retry.error) {
        return { success: false, error: retry.error.message };
      }

      const warnings: string[] = [];
      if (missingPublished) {
        warnings.push('the "is_published" column is not yet in Supabase (run the Phase 5C.1 SQL migration)');
      }
      if (
        missingBenefits &&
        Array.isArray(formData.benefits) &&
        formData.benefits.some((b) => b.trim().length > 0)
      ) {
        warnings.push('the "benefits" column is not yet in Supabase (run the Phase 5A SQL migration)');
      }

      return {
        success: true,
        data: retry.data,
        warning: warnings.length > 0 ? `Competition saved, but ${warnings.join(' and ')}.` : undefined,
      };
    }

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Unexpected error creating competition' };
  }
}

/**
 * Updates an existing competition record in public.competitions.
 */
export async function updateCompetition(
  client: SupabaseClient,
  id: string,
  formData: CompetitionFormData
): Promise<{ success: boolean; data?: CompetitionDbRecord; error?: string; warning?: string }> {
  try {
    if (!id || !id.trim()) {
      return { success: false, error: 'Competition ID is required for updating.' };
    }
    if (!formData.name || !formData.name.trim()) {
      return { success: false, error: 'Competition Name is required.' };
    }

    const payload = mapFormToDbPayload(formData, id, {
      includeBenefits: true,
      includeIsPublished: true,
    });

    const { data, error } = await client
      .from('competitions')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();

    if (error && (isMissingColumnError(error, 'benefits') || isMissingColumnError(error, 'is_published'))) {
      const missingBenefits = isMissingColumnError(error, 'benefits');
      const missingPublished = isMissingColumnError(error, 'is_published');
      const fallbackPayload = mapFormToDbPayload(formData, id, {
        includeBenefits: !missingBenefits,
        includeIsPublished: !missingPublished,
      });
      const retry = await client
        .from('competitions')
        .update(fallbackPayload)
        .eq('id', id)
        .select('*')
        .single();

      if (retry.error && (isMissingColumnError(retry.error, 'benefits') || isMissingColumnError(retry.error, 'is_published'))) {
        const minimalPayload = mapFormToDbPayload(formData, id, {
          includeBenefits: false,
          includeIsPublished: false,
        });
        const retry2 = await client
          .from('competitions')
          .update(minimalPayload)
          .eq('id', id)
          .select('*')
          .single();

        if (retry2.error) {
          return { success: false, error: retry2.error.message };
        }
        return {
          success: true,
          data: retry2.data,
          warning:
            'Competition updated, but Phase 5A/5C.1 columns (benefits/is_published) are not yet in Supabase. Run the pending SQL migration.',
        };
      }

      if (retry.error) {
        return { success: false, error: retry.error.message };
      }

      const warnings: string[] = [];
      if (missingPublished) {
        warnings.push('the "is_published" column is not yet in Supabase (run the Phase 5C.1 SQL migration)');
      }
      if (
        missingBenefits &&
        Array.isArray(formData.benefits) &&
        formData.benefits.some((b) => b.trim().length > 0)
      ) {
        warnings.push('the "benefits" column is not yet in Supabase (run the Phase 5A SQL migration)');
      }

      return {
        success: true,
        data: retry.data,
        warning: warnings.length > 0 ? `Competition updated, but ${warnings.join(' and ')}.` : undefined,
      };
    }

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Unexpected error updating competition' };
  }
}

/**
 * Updates only the publishing status (`is_published`) of a competition.
 * Explicitly independent of EOI settings and `registered_status`.
 */
export async function updateCompetitionPublishedStatus(
  client: SupabaseClient,
  id: string,
  isPublished: boolean
): Promise<{ success: boolean; data?: CompetitionDbRecord; error?: string }> {
  try {
    if (!id || !id.trim()) {
      return { success: false, error: 'Competition ID is required.' };
    }

    const { data, error } = await client
      .from('competitions')
      .update({
        is_published: Boolean(isPublished),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      if (isMissingColumnError(error, 'is_published')) {
        return {
          success: false,
          error:
            'Publishing requires the "is_published" column. Please execute the Phase 5C.1 SQL migration in Supabase first.',
        };
      }
      return { success: false, error: error.message };
    }

    return { success: true, data: data as CompetitionDbRecord };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Unexpected error updating publishing status.',
    };
  }
}

/**
 * Deletes a competition record from public.competitions.
 * Cascades to attached documents and milestones according to PostgreSQL foreign key rules.
 */
export async function deleteCompetition(
  client: SupabaseClient,
  id: string
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!id || !id.trim()) {
      return { success: false, error: 'Competition ID is required for deletion.' };
    }

    const { error } = await client
      .from('competitions')
      .delete()
      .eq('id', id);

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Unexpected error deleting competition' };
  }
}

/**
 * Converts a database record into form data for the editor.
 */
export function mapDbRecordToFormData(record: CompetitionDbRecord): CompetitionFormData {
  return {
    id: record.id,
    name: record.name || '',
    abbreviation: record.abbreviation || '',
    fullName: record.full_name || '',
    edition: record.edition || '',
    description: record.description || '',
    category: record.category || 'International Moot',
    registrationDeadline: record.registration_deadline || '',
    registrationDeadlineDisplay: record.registration_deadline_display || '',
    registrationFee: record.registration_fee || '',
    registrationRequirements: Array.isArray(record.registration_requirements)
      ? [...record.registration_requirements]
      : [],
    benefits: Array.isArray(record.benefits)
      ? [...record.benefits]
      : [],
    registeredStatus: Boolean(record.registered_status),
    numberOfParticipants: record.number_of_participants || '',
    officialWebsite: record.official_website || '',
    memorialDeadline: record.memorial_deadline || '',
    memorialDeadlineDisplay: record.memorial_deadline_display || '',
    nationalRoundsStartDate: record.national_rounds_start_date || '',
    nationalRoundsEndDate: record.national_rounds_end_date || '',
    nationalRoundsDisplay: record.national_rounds_display || '',
    nationalRoundsLocation: record.national_rounds_location || '',
    finalRoundsStartDate: record.final_rounds_start_date || '',
    finalRoundsEndDate: record.final_rounds_end_date || '',
    finalRoundsDisplay: record.final_rounds_display || '',
    finalRoundsLocation: record.final_rounds_location || '',
    boardContactPerson: record.board_contact_person || '',
    teamCoach: record.team_coach || '',
    priorityLevel: (record.priority_level as any) || 'Medium',
    isPublished: record.is_published !== undefined ? Boolean(record.is_published) : false,
  };
}
