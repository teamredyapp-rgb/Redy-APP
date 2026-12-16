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

/**
 * Deletes the account on the server. Throws an Error with a user-friendly
 * message if it could not. On success, close any open modal and then call
 * `forgetAccountOnDevice()`: signing out navigates to the login screen.
 */
export async function deleteMyAccount(): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-account', { body: {} });
  if (!error) return;

  // An earlier attempt may have finished on the server with its response lost
  const check = await supabase.auth.getUser();
  if (check.error?.code === 'user_not_found') return;

  if (error instanceof FunctionsHttpError) {
    if (error.context.status === 404) throw new Error('Account deletion isn’t available right now. Try again later.');
    const body = await error.context.json().catch(() => null);
    throw new Error(body?.error ?? "We couldn't delete your account. Try again.");
  }
  throw new Error('Could not reach the server. Check your connection and try again.');
}

/** Forgets everything kept on this phone (session, favorites, a workout in progress) and signs out. */
export async function forgetAccountOnDevice(): Promise<void> {
  await AsyncStorage.clear().catch(() => {});
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
}
