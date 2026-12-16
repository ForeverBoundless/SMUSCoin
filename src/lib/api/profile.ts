import type { ProfileRow } from '@/types/database';
import { supabase } from '../supabase';
import { toError } from './errors';

export type Profile = ProfileRow;

function normalize(row: ProfileRow): Profile {
  return { ...row, cash_balance: Number(row.cash_balance), smus_balance: Number(row.smus_balance) };
}

/**
 * The signed-in trader's profile. If the row is missing, ask the database to
 * repair it (ensure_smus_profile never changes an existing balance).
 */
export async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id,handle,cash_balance,smus_balance,created_at')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw toError(error);
  if (data) return normalize(data);

  const repaired = await supabase.rpc('ensure_smus_profile');
  if (repaired.error) {
    throw new Error(
      'Your sign-in is active, but your SMUSCoin profile is missing. The account-reliability database migration may not be installed: ' +
        repaired.error.message,
    );
  }
  const row = (Array.isArray(repaired.data) ? repaired.data[0] : repaired.data) as ProfileRow | null;
  if (!row) {
    throw new Error(
      'You’re signed in, but your account has no profile yet. Run the account reliability migration in the Supabase SQL Editor.',
    );
  }
  return normalize(row);
}
