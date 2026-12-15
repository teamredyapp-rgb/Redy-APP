/**
 * accountDeletion.ts — permanently delete the signed-in user's account.
 *
 * The work happens in the Supabase Edge Function `delete-account`
 * (supabase/functions/delete-account), which removes the user's data and their
 * sign-in. Afterwards this clears everything Redy stored on the phone.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { FunctionsHttpError } from '@supabase/supabase-js';

import { supabase } from './supabase';

/** Throws an Error with a user-friendly message when the account could not be deleted. */
export async function deleteMyAccount(): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-account', { body: {} });

  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      throw new Error(body?.error ?? "We couldn't delete your account. Try again.");
    }
    throw new Error('Could not reach the server. Check your connection and try again.');
  }

  // The account is gone on the server. Forget everything kept on this phone:
  // the saved session, favorites, goals, a workout in progress and the last email.
  await AsyncStorage.clear().catch(() => {});
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
}
