import { PostgrestError } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase/client';
import { Database } from '@/lib/supabase/database.types';
import { DiaperType } from '@/types';

export type Diaper = Database['public']['Tables']['diapers']['Row'];

export async function fetchLatestDiaper(careRecipientId: string): Promise<Diaper | null> {
  const { data, error } = await supabase
    .from('diapers')
    .select('*')
    .eq('care_recipient_id', careRecipientId)
    .is('removed_at', null)
    .order('changed_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function fetchDiapersSince(careRecipientId: string, since: Date): Promise<Diaper[]> {
  const { data, error } = await supabase
    .from('diapers')
    .select('*')
    .eq('care_recipient_id', careRecipientId)
    .is('removed_at', null)
    .gte('changed_at', since.toISOString())
    .order('changed_at', { ascending: false });

  if (error) throw error;
  return data;
}

export async function createDiaperChange(
  careRecipientId: string,
  type: DiaperType
): Promise<{ data: Diaper | null; error: PostgrestError | Error | null }> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return { data: null, error: userError ?? new Error('Not authenticated') };
  }

  const { data, error } = await supabase
    .from('diapers')
    .insert({ care_recipient_id: careRecipientId, type, created_by: userData.user.id })
    .select()
    .single();

  return { data, error };
}

export async function updateDiaperChange(
  id: string,
  type: DiaperType,
  changedAt: Date
): Promise<{ error: PostgrestError | null }> {
  const { error } = await supabase
    .from('diapers')
    .update({ type, changed_at: changedAt.toISOString() })
    .eq('id', id)
    .select('id')
    .single();
  return { error };
}

/** Hides the record. The database sets the real time of removal. */
export async function removeDiaperChange(id: string): Promise<{ error: PostgrestError | null }> {
  const { error } = await supabase
    .from('diapers')
    .update({ removed_at: new Date().toISOString() })
    .eq('id', id)
    .select('id')
    .single();
  return { error };
}
