import { supabase } from '@/lib/supabase/client';

import { TimelineEntryType } from './logic';

export type EarlierActivity = Record<TimelineEntryType, Date | null>;

// The most recent record of each type from before the loaded range. Lets
// Timeline say truthfully whether anything older exists, and jump to it.
export async function fetchEarlierActivity(
  careRecipientId: string,
  medicationIds: string[],
  before: Date
): Promise<EarlierActivity> {
  const cutoff = before.toISOString();

  const [feed, diaper, note, medication] = await Promise.all([
    supabase
      .from('feeds')
      .select('fed_at')
      .eq('care_recipient_id', careRecipientId)
      .is('removed_at', null)
      .lt('fed_at', cutoff)
      .order('fed_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('diapers')
      .select('changed_at')
      .eq('care_recipient_id', careRecipientId)
      .is('removed_at', null)
      .lt('changed_at', cutoff)
      .order('changed_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('care_notes')
      .select('created_at')
      .eq('care_recipient_id', careRecipientId)
      .lt('created_at', cutoff)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    medicationIds.length === 0
      ? { data: null, error: null }
      : supabase
          .from('medication_events')
          .select('given_at')
          .in('medication_id', medicationIds)
          .is('removed_at', null)
          .lt('given_at', cutoff)
          .order('given_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
  ]);

  const error = feed.error ?? diaper.error ?? note.error ?? medication.error;
  if (error) throw error;

  return {
    feed: feed.data ? new Date(feed.data.fed_at) : null,
    diaper: diaper.data ? new Date(diaper.data.changed_at) : null,
    note: note.data ? new Date(note.data.created_at) : null,
    medication: medication.data ? new Date(medication.data.given_at) : null,
  };
}
