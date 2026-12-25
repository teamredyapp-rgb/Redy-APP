/**
 * Favorites and recent foods, kept on the device per account, plus the item a
 * guest tried to add (kept in memory so it is still there after they sign up).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { FoodResult, MealType, Portion } from './types';

const FAVORITES_KEY = 'redy_food_favorites';
const RECENTS_KEY = 'redy_recent_foods';
export const RECENTS_MAX = 10;
/** "true" once an account agreed to send food photos to the AI service. */
export const AI_CONSENT_KEY = 'redy_ai_photo_consent';

// Stored per account so people sharing a phone keep separate lists.
// Lists saved before that change (one shared key) move to the first account that loads them.
async function loadPerUser(key: string, uid: string): Promise<FoodResult[]> {
  const own = await AsyncStorage.getItem(`${key}_${uid}`);
  if (own) return JSON.parse(own) as FoodResult[];
  const legacy = await AsyncStorage.getItem(key);
  if (!legacy) return [];
  await AsyncStorage.setItem(`${key}_${uid}`, legacy);
  await AsyncStorage.removeItem(key);
  return JSON.parse(legacy) as FoodResult[];
}

export async function loadFavorites(uid: string): Promise<FoodResult[]> {
  try { return await loadPerUser(FAVORITES_KEY, uid); } catch { return []; }
}

export function saveFavorites(uid: string, list: FoodResult[]): void {
  AsyncStorage.setItem(`${FAVORITES_KEY}_${uid}`, JSON.stringify(list)).catch(() => {});
}

export async function loadRecents(uid: string): Promise<FoodResult[]> {
  try { return await loadPerUser(RECENTS_KEY, uid); } catch { return []; }
}

export function saveRecents(uid: string, list: FoodResult[]): void {
  AsyncStorage.setItem(`${RECENTS_KEY}_${uid}`, JSON.stringify(list)).catch(() => {});
}

// ─── A guest's unsaved item ────────────────────────────────────────────────────

export interface GuestPick {
  food: FoodResult;
  portion: Portion;
  meal: MealType;
}

let guestPick: GuestPick | null = null;

/** Remember what a guest tried to add, so it can be offered again once they have an account. */
export function keepGuestPick(pick: GuestPick): void {
  guestPick = pick;
}

/** Hand back (once) the item a guest tried to add. */
export function takeGuestPick(): GuestPick | null {
  const p = guestPick;
  guestPick = null;
  return p;
}
