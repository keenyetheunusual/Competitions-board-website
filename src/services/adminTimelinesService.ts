import { SupabaseClient } from '@supabase/supabase-js';
import {
  CompetitionMilestoneDbRecord,
  MilestoneFormData,
  MilestoneStatus,
} from '../types/competition';
import { formatDisplayDate } from './adminCompetitionsService';

export const MILESTONE_STATUSES: MilestoneStatus[] = [
  'completed',
  'current',
  'upcoming',
];

/**
 * Sorts milestones chronologically by `milestone_date` ascending (undated rows last),
 * breaking ties using `sort_order` ascending and then `created_at` ascending.
 */
export function sortMilestonesChronologically(
  milestones: CompetitionMilestoneDbRecord[]
): CompetitionMilestoneDbRecord[] {
  return [...milestones].sort((a, b) => {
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
}

/**
 * Validates milestone form fields before database writes.
 */
export function validateMilestoneData(data: MilestoneFormData): {
  valid: boolean;
  error?: string;
} {
  if (!data.competitionId?.trim()) {
    return { valid: false, error: 'Please select a competition.' };
  }
  if (!data.phase?.trim()) {
    return { valid: false, error: 'Milestone / Phase name is required.' };
  }
  if (!MILESTONE_STATUSES.includes(data.status)) {
    return { valid: false, error: 'Invalid milestone status.' };
  }
  if (data.milestoneDate?.trim()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.milestoneDate.trim())) {
      return { valid: false, error: 'Milestone date must be in YYYY-MM-DD format.' };
    }
    const parsed = new Date(data.milestoneDate.trim() + 'T00:00:00Z');
    if (isNaN(parsed.getTime())) {
      return { valid: false, error: 'Milestone date is not a valid calendar date.' };
    }
  }
  return { valid: true };
}

/**
 * Fetches milestones from `public.competition_milestones` using the authenticated admin client.
 */
export async function fetchAdminMilestones(
  client: SupabaseClient,
  competitionId?: string
): Promise<{ milestones: CompetitionMilestoneDbRecord[]; error?: string }> {
  try {
    let query = client
      .from('competition_milestones')
      .select('*')
      .order('milestone_date', { ascending: true, nullsFirst: false })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (competitionId && competitionId !== 'ALL') {
      query = query.eq('competition_id', competitionId);
    }

    const { data, error } = await query;

    if (error) {
      return { milestones: [], error: error.message };
    }

    const sorted = sortMilestonesChronologically((data || []) as CompetitionMilestoneDbRecord[]);
    return { milestones: sorted };
  } catch (err: any) {
    return { milestones: [], error: err.message || 'Failed to fetch competition milestones' };
  }
}

/**
 * Inserts a new milestone into `public.competition_milestones`.
 */
export async function createCompetitionMilestone(
  client: SupabaseClient,
  formData: MilestoneFormData
): Promise<{ success: boolean; data?: CompetitionMilestoneDbRecord; error?: string }> {
  try {
    const validation = validateMilestoneData(formData);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const rawDate = formData.milestoneDate?.trim() || null;
    const display =
      formData.dateDisplay?.trim() ||
      (rawDate ? formatDisplayDate(rawDate) : null);

    const payload = {
      competition_id: formData.competitionId.trim(),
      phase: formData.phase.trim(),
      milestone_date: rawDate,
      date_display: display,
      description: formData.description?.trim() || null,
      status: formData.status,
      sort_order: Number.isFinite(formData.sortOrder) ? Number(formData.sortOrder) : 0,
    };

    const { data, error } = await client
      .from('competition_milestones')
      .insert([payload])
      .select('*')
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as CompetitionMilestoneDbRecord };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Unexpected error creating competition milestone.',
    };
  }
}

/**
 * Updates an existing milestone in `public.competition_milestones`.
 */
export async function updateCompetitionMilestone(
  client: SupabaseClient,
  id: string,
  formData: MilestoneFormData
): Promise<{ success: boolean; data?: CompetitionMilestoneDbRecord; error?: string }> {
  try {
    if (!id?.trim()) {
      return { success: false, error: 'Milestone ID is required.' };
    }
    const validation = validateMilestoneData(formData);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const rawDate = formData.milestoneDate?.trim() || null;
    const display =
      formData.dateDisplay?.trim() ||
      (rawDate ? formatDisplayDate(rawDate) : null);

    const payload = {
      competition_id: formData.competitionId.trim(),
      phase: formData.phase.trim(),
      milestone_date: rawDate,
      date_display: display,
      description: formData.description?.trim() || null,
      status: formData.status,
      sort_order: Number.isFinite(formData.sortOrder) ? Number(formData.sortOrder) : 0,
    };

    const { data, error } = await client
      .from('competition_milestones')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as CompetitionMilestoneDbRecord };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Unexpected error updating competition milestone.',
    };
  }
}

/**
 * Quickly updates a single milestone's status (`completed`, `current`, `upcoming`).
 */
export async function updateMilestoneStatus(
  client: SupabaseClient,
  id: string,
  status: MilestoneStatus
): Promise<{ success: boolean; data?: CompetitionMilestoneDbRecord; error?: string }> {
  try {
    if (!MILESTONE_STATUSES.includes(status)) {
      return { success: false, error: 'Invalid status value.' };
    }

    const { data, error } = await client
      .from('competition_milestones')
      .update({ status })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as CompetitionMilestoneDbRecord };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Failed to update milestone status.',
    };
  }
}

/**
 * Swaps the sort_order values between two milestones (or assigns sequential order if equal).
 */
export async function swapMilestoneOrder(
  client: SupabaseClient,
  first: CompetitionMilestoneDbRecord,
  second: CompetitionMilestoneDbRecord
): Promise<{ success: boolean; error?: string }> {
  try {
    let firstOrder = second.sort_order;
    let secondOrder = first.sort_order;

    if (firstOrder === secondOrder) {
      firstOrder = (first.sort_order ?? 0) + 1;
      secondOrder = first.sort_order ?? 0;
    }

    const [res1, res2] = await Promise.all([
      client.from('competition_milestones').update({ sort_order: firstOrder }).eq('id', first.id),
      client.from('competition_milestones').update({ sort_order: secondOrder }).eq('id', second.id),
    ]);

    if (res1.error) return { success: false, error: res1.error.message };
    if (res2.error) return { success: false, error: res2.error.message };

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to reorder milestones.' };
  }
}

/**
 * Deletes a milestone from `public.competition_milestones`.
 */
export async function deleteCompetitionMilestone(
  client: SupabaseClient,
  id: string
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!id?.trim()) {
      return { success: false, error: 'Milestone ID is required.' };
    }

    const { error } = await client
      .from('competition_milestones')
      .delete()
      .eq('id', id);

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Unexpected failure deleting competition milestone.',
    };
  }
}
