import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Remembers the last email used to sign in on this phone, so the login screen
 * can pre-fill it. Passwords are never stored by the app — iOS / Android
 * password autofill (Keychain / Google Password Manager) handles those.
 */
const KEY = 'redy_last_email';

export async function lastEmail(): Promise<string | null> {
  try { return await AsyncStorage.getItem(KEY); } catch { return null; }
}

export function rememberEmail(email: string): void {
  AsyncStorage.setItem(KEY, email.trim().toLowerCase()).catch(() => {});
}
