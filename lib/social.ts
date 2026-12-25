/**
 * social.ts — friends: @handles, friend codes, requests.
 * Server side lives in lib/migrations/003_friends_and_link_up.sql.
 */

import * as Linking from 'expo-linking';
import { supabase } from './supabase';
import { levelFromXP } from './xp';

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface PlayerCard {
  id:           string;
  handle:       string | null;
  display_name: string;
  total_xp:     number;
}

export interface FriendRow extends PlayerCard {
  friendship_id:      string;
  status:             'pending' | 'accepted';
  incoming:           boolean;
  workouts_this_week: number;
  last_workout_at:    string | null;
}

export interface MyIdentity {
  handle:       string | null;
  friend_code:  string | null;
  display_name: string;
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

export const HANDLE_RE = /^[a-z0-9_.]{3,20}$/;

/** "Erick T." → "erick_t" — a starting suggestion for the @handle field. */
export function suggestHandle(name: string, email?: string | null): string {
  const base = (name || email?.split('@')[0] || '')
    .toLowerCase().replace(/[^a-z0-9_.]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);
  return base.length >= 3 ? base : '';
}

export const levelOf = (xp: number) => levelFromXP(xp).level;

/** "Dani Rivera" is DR. */
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(w => w[0] ?? '').join('').toUpperCase() || '?';

export const initialOf = (name: string) => (name.trim()[0] ?? '?').toUpperCase();

/** Link that opens Redy straight to "add friend" with this code filled in. */
export function inviteLink(code: string): string {
  return Linking.createURL('/friends', { queryParams: { invite: code } });
}

function toCard(r: Record<string, unknown>): PlayerCard {
  return {
    id:           String(r.id),
    handle:       (r.handle as string | null) ?? null,
    display_name: String(r.display_name ?? 'Athlete'),
    total_xp:     Number(r.total_xp ?? 0),
  };
}

/** Postgres error code for "table/function doesn't exist" → migration not run yet. */
export const isMissingMigration = (e: unknown) => {
  const code = (e as { code?: string })?.code;
  return code === '42P01' || code === '42883' || code === 'PGRST202' || code === 'PGRST205';
};

// ─── Identity ──────────────────────────────────────────────────────────────────

export async function fetchMyIdentity(userId: string): Promise<MyIdentity> {
  const { data, error } = await supabase
    .from('profiles').select('handle, friend_code, username').eq('id', userId).maybeSingle();
  if (error) throw error;
  return {
    handle:       data?.handle ?? null,
    friend_code:  data?.friend_code ?? null,
    display_name: data?.username || data?.handle || 'You',
  };
}

/** Returns 'ok' | 'taken' | 'invalid'. */
export async function saveHandle(userId: string, raw: string): Promise<'ok' | 'taken' | 'invalid'> {
  const handle = raw.trim().replace(/^@/, '').toLowerCase();
  if (!HANDLE_RE.test(handle)) return 'invalid';
  const { error } = await supabase.from('profiles').upsert({ id: userId, handle }, { onConflict: 'id' });
  if (!error) return 'ok';
  if (error.code === '23505') return 'taken';
  if (error.code === '23514') return 'invalid';
  throw error;
}

// ─── Friends ───────────────────────────────────────────────────────────────────

/** Exact @handle or friend-code lookup. */
export async function findPlayer(query: string): Promise<PlayerCard | null> {
  const { data, error } = await supabase.rpc('find_player', { q: query });
  if (error) throw error;
  const row = (data as Record<string, unknown>[] | null)?.[0];
  return row ? toCard(row) : null;
}

export async function playerCards(ids: string[]): Promise<Map<string, PlayerCard>> {
  const map = new Map<string, PlayerCard>();
  if (!ids.length) return map;
  const { data, error } = await supabase.rpc('player_cards', { ids });
  if (error) throw error;
  for (const r of (data ?? []) as Record<string, unknown>[]) {
    const c = toCard(r); map.set(c.id, c);
  }
  return map;
}

export type RequestResult = 'requested' | 'accepted' | 'already_friends' | 'already_requested';

export async function sendFriendRequest(targetId: string): Promise<RequestResult> {
  const { data, error } = await supabase.rpc('send_friend_request', { target: targetId });
  if (error) throw error;
  return data as RequestResult;
}

export async function acceptFriend(friendshipId: string): Promise<void> {
  const { error } = await supabase.from('friendships').update({ status: 'accepted' }).eq('id', friendshipId);
  if (error) throw error;
}

/** Declines a request, cancels your own, or unfriends. */
export async function removeFriendship(friendshipId: string): Promise<void> {
  const { error } = await supabase.from('friendships').delete().eq('id', friendshipId);
  if (error) throw error;
}

export type ReportReason = 'abusive' | 'impersonation' | 'inappropriate_name' | 'other';

/** Sends a report about another user for the team to review. */
export async function reportPlayer(targetId: string, reason: ReportReason): Promise<void> {
  const { error } = await supabase.rpc('report_user', { target: targetId, why: reason });
  if (error) throw error;
}

/** Blocks a user: removes any friendship and stops new requests either way. */
export async function blockPlayer(targetId: string): Promise<void> {
  const { error } = await supabase.rpc('block_user', { target: targetId });
  if (error) throw error;
}

export async function fetchFriends(): Promise<FriendRow[]> {
  const { data, error } = await supabase.rpc('my_friends');
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map(r => ({
    ...toCard(r),
    friendship_id:      String(r.friendship_id),
    status:             r.status as FriendRow['status'],
    incoming:           !!r.incoming,
    workouts_this_week: Number(r.workouts_this_week ?? 0),
    last_workout_at:    (r.last_workout_at as string | null) ?? null,
  }));
}

/** "trained today", "trained 3 days ago", "no workouts yet": the end of a line about a friend. */
export function lastTrainedLabel(iso: string | null): string {
  if (!iso) return 'no workouts yet';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'trained today';
  if (days === 1) return 'trained yesterday';
  return `trained ${days} days ago`;
}
