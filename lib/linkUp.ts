/**
 * linkUp.ts — live partner workouts.
 *
 * Everyone logs on their own phone. Each person's member row carries their
 * running totals (sets, volume, PRs) and an event feed carries the moments
 * worth seeing live (a set, a PR, a hype, finishing). Supabase Realtime pushes
 * both to every phone in the session; a slow poll covers dropped sockets.
 *
 * Server side lives in lib/migrations/003_friends_and_link_up.sql. Those totals are for
 * show: bonus XP is counted from the saved workouts, in 010_link_up_xp_from_saved_workouts.sql.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { playerCards, type PlayerCard } from './social';
import { topWeight } from './sets';
import { utcOffset, type LogExerciseDetail, type WorkoutLog } from './database';
import type { TemplateRef, WorkoutExercise } from './workoutContext';

// ─── Types ─────────────────────────────────────────────────────────────────────

export type LinkUpStatus = 'lobby' | 'active' | 'ended';

export interface LinkUpPlan { name: string; exercises: TemplateRef[] }

export interface LinkUpSession {
  id:         string;
  code:       string;
  host_id:    string;
  plan:       LinkUpPlan | null;
  status:     LinkUpStatus;
  created_at: string;
  started_at: string | null;
}

export interface LinkUpMember {
  session_id:  string;
  user_id:     string;
  joined_at:   string;
  sets_done:   number;
  volume:      number;
  pr_count:    number;
  finished_at: string | null;
}

export type LinkUpEventKind = 'set' | 'pr' | 'hype' | 'finish';

export interface LinkUpEvent {
  id:         number;
  session_id: string;
  user_id:    string;
  kind:       LinkUpEventKind;
  payload:    Record<string, unknown>;
  created_at: string;
}

export interface LinkUpInvite {
  id:         string;
  session_id: string;
  from_id:    string;
  code:       string;
  created_at: string;
}

// ─── The Link Up this phone is in (survives app restarts) ──────────────────────

const ACTIVE_KEY = 'redy_active_linkup';

interface ActiveLinkUp { sessionId: string; code: string }

let active: ActiveLinkUp | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

AsyncStorage.getItem(ACTIVE_KEY)
  .then(raw => { if (raw && !active) { active = JSON.parse(raw); emit(); } })
  .catch(() => {});

export function setActiveLinkUp(next: ActiveLinkUp | null) {
  active = next;
  emit();
  (next ? AsyncStorage.setItem(ACTIVE_KEY, JSON.stringify(next)) : AsyncStorage.removeItem(ACTIVE_KEY))
    .catch(() => {});
}

export function getActiveLinkUp(): ActiveLinkUp | null { return active; }

export function useActiveLinkUp(): ActiveLinkUp | null {
  return useSyncExternalStore(
    l => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => active,
    () => active,
  );
}

// ─── API ───────────────────────────────────────────────────────────────────────

export function linkUpInviteLink(code: string): string {
  return Linking.createURL('/partner', { queryParams: { join: code } });
}

export async function createLinkUp(plan: LinkUpPlan | null): Promise<LinkUpSession> {
  const { data, error } = await supabase.rpc('create_linkup', { p_plan: plan });
  if (error) throw error;
  const s = data as LinkUpSession;
  setActiveLinkUp({ sessionId: s.id, code: s.code });
  return s;
}

/** Throws Error('not_found' | 'full') for the cases worth explaining. */
export async function joinLinkUp(code: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_linkup', { p_code: code.trim() });
  if (error) {
    if (/not_found/.test(error.message)) throw new Error('not_found');
    if (/full/.test(error.message))      throw new Error('full');
    throw error;
  }
  setActiveLinkUp({ sessionId: String(data), code: code.trim() });
  return String(data);
}

export async function fetchSession(sid: string): Promise<LinkUpSession | null> {
  const { data, error } = await supabase.from('linkup_sessions').select('*').eq('id', sid).maybeSingle();
  if (error) throw error;
  return data as LinkUpSession | null;
}

export async function fetchMembers(sid: string): Promise<LinkUpMember[]> {
  const { data, error } = await supabase
    .from('linkup_members').select('*').eq('session_id', sid).order('joined_at');
  if (error) throw error;
  return ((data ?? []) as LinkUpMember[]).map(m => ({ ...m, volume: Number(m.volume) }));
}

async function fetchRecentEvents(sid: string): Promise<LinkUpEvent[]> {
  const { data, error } = await supabase
    .from('linkup_events').select('*').eq('session_id', sid)
    .order('id', { ascending: false }).limit(40);
  if (error) throw error;
  return ((data ?? []) as LinkUpEvent[]).reverse();
}

export async function startLinkUp(sid: string, plan: LinkUpPlan | null): Promise<void> {
  const { error } = await supabase.from('linkup_sessions')
    .update({ status: 'active', started_at: new Date().toISOString(), plan })
    .eq('id', sid);
  if (error) throw error;
}

export async function leaveLinkUp(sid: string, userId: string): Promise<void> {
  setActiveLinkUp(null);
  await supabase.from('linkup_members').delete().eq('session_id', sid).eq('user_id', userId);
}

export async function postLinkUpEvent(
  sid: string, userId: string, kind: LinkUpEventKind, payload: Record<string, unknown> = {},
): Promise<void> {
  const { error } = await supabase.from('linkup_events').insert({ session_id: sid, user_id: userId, kind, payload });
  if (error) throw error;
}

export interface MemberStats { sets_done: number; volume: number; pr_count: number }

export async function updateMyStats(sid: string, userId: string, stats: MemberStats): Promise<void> {
  const { error } = await supabase.from('linkup_members')
    .update(stats).eq('session_id', sid).eq('user_id', userId);
  if (error) throw error;
}

// A finish waits on this phone until it has arrived: without it nobody in the Link Up gets the bonus.
type Finish = MemberStats & { finished_at: string };
const finishKey = (userId: string, sid: string) => `redy_linkup_finish_${userId}_${sid}`;
const sending = new Map<string, Promise<void>>();

async function sendFinish(sid: string, userId: string, finish: Finish): Promise<void> {
  const { error } = await supabase.from('linkup_members')
    .update(finish).eq('session_id', sid).eq('user_id', userId);
  if (error) throw error;
  await AsyncStorage.removeItem(finishKey(userId, sid)).catch(() => {});
  postLinkUpEvent(sid, userId, 'finish', { sets: finish.sets_done, prs: finish.pr_count }).catch(() => {});
}

/** Sends a finish that never arrived, with the time it had: your workout is looked up by it. */
function resendFinish(sid: string, userId: string): Promise<void> {
  const key = finishKey(userId, sid);
  const now = sending.get(key) ?? AsyncStorage.getItem(key).catch(() => null)
    .then(raw => (raw ? sendFinish(sid, userId, JSON.parse(raw) as Finish) : undefined))
    .finally(() => { sending.delete(key); });
  sending.set(key, now);
  return now;
}

/** Marks you finished, tells the group, and claims your bonus XP. Save the workout first: the XP is counted from it. */
export async function finishLinkUp(sid: string, userId: string, stats: MemberStats): Promise<number> {
  const finish = { ...stats, finished_at: new Date().toISOString() };
  await AsyncStorage.setItem(finishKey(userId, sid), JSON.stringify(finish)).catch(() => {});
  await sendFinish(sid, userId, finish);
  return claimLinkUpXP(sid, userId);
}

export async function claimLinkUpXP(sid: string, userId: string): Promise<number> {
  await resendFinish(sid, userId);
  const { data, error } = await supabase.rpc('claim_linkup_xp', { sid, utc_offset: utcOffset() });
  if (error) throw error;
  return Number(data ?? 0);
}

/** Rewards that unlocked after you left (a partner finished later). Silent on failure. */
export async function claimRecentLinkUpXP(userId: string): Promise<number> {
  const prefix = finishKey(userId, '');
  const lost = (await AsyncStorage.getAllKeys().catch(() => [])).filter(k => k.startsWith(prefix));
  await Promise.all(lost.map(k => resendFinish(k.slice(prefix.length), userId).catch(() => {})));
  const { data, error } = await supabase.rpc('claim_recent_linkup_xp', { utc_offset: utcOffset() });
  return error ? 0 : Number(data ?? 0);
}

/** XP already awarded to you for one session, by reward. */
export async function fetchMyLinkUpXP(sid: string, userId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from('xp_logs').select('source, amount').eq('user_id', userId).like('source', `linkup:${sid}:%`);
  if (error) throw error;
  const out: Record<string, number> = {};
  for (const r of data ?? []) out[String(r.source).split(':')[2]] = Number(r.amount);
  return out;
}

export async function inviteFriend(sid: string, fromId: string, toId: string): Promise<void> {
  const { error } = await supabase.from('linkup_invites')
    .upsert({ session_id: sid, from_id: fromId, to_id: toId }, { onConflict: 'session_id,to_id', ignoreDuplicates: true });
  if (error) throw error;
}

export async function fetchMyInvites(userId: string): Promise<(LinkUpInvite & { from: PlayerCard | null })[]> {
  const { data, error } = await supabase
    .from('linkup_invites')
    .select('id, session_id, from_id, created_at, linkup_sessions(code, status, created_at)')
    .eq('to_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;

  const cutoff = Date.now() - 12 * 3_600_000;
  const open = ((data ?? []) as unknown as {
    id: string; session_id: string; from_id: string; created_at: string;
    linkup_sessions: { code: string; status: LinkUpStatus; created_at: string } | null;
  }[]).filter(r => r.linkup_sessions && r.linkup_sessions.status !== 'ended'
                 && new Date(r.linkup_sessions.created_at).getTime() > cutoff);

  const cards = await playerCards([...new Set(open.map(r => r.from_id))]).catch(() => new Map());
  return open.map(r => ({
    id: r.id, session_id: r.session_id, from_id: r.from_id, created_at: r.created_at,
    code: r.linkup_sessions!.code, from: cards.get(r.from_id) ?? null,
  }));
}

export async function dismissInvite(id: string): Promise<void> {
  await supabase.from('linkup_invites').delete().eq('id', id);
}

// ─── Live session hook ─────────────────────────────────────────────────────────

export interface LinkUpLive {
  session: LinkUpSession | null;
  members: LinkUpMember[];
  events:  LinkUpEvent[];
  cards:   Map<string, PlayerCard>;
  loading: boolean;
  error:   string | null;
  refresh: () => void;
}

/**
 * Live view of one session. `onEvent` fires for each new event from someone
 * else (for toasts / haptics); it is never called for history.
 */
export function useLinkUpLive(
  sid: string | null | undefined,
  myId: string | null | undefined,
  onEvent?: (e: LinkUpEvent) => void,
): LinkUpLive {
  const [session, setSession] = useState<LinkUpSession | null>(null);
  const [members, setMembers] = useState<LinkUpMember[]>([]);
  const [events,  setEvents]  = useState<LinkUpEvent[]>([]);
  const [cards,   setCards]   = useState<Map<string, PlayerCard>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);

  const onEventRef = useRef(onEvent);
  const seenEvents = useRef(new Set<number>());
  const cardsRef   = useRef(cards);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);
  useEffect(() => { cardsRef.current = cards; }, [cards]);

  const loadCards = useCallback(async (ids: string[]) => {
    const missing = ids.filter(id => !cardsRef.current.has(id));
    if (!missing.length) return;
    const fetched = await playerCards(missing).catch(() => new Map<string, PlayerCard>());
    setCards(prev => new Map([...prev, ...fetched]));
  }, []);

  const refresh = useCallback(async () => {
    if (!sid) return;
    try {
      const [s, m] = await Promise.all([fetchSession(sid), fetchMembers(sid)]);
      setSession(s);
      setMembers(m);
      setError(s ? null : 'This session has ended or you were removed.');
      void loadCards(m.map(x => x.user_id));
    } catch (e) {
      setError((e as Error)?.message ?? 'Could not load this session.');
    } finally {
      setLoading(false);
    }
  }, [sid, loadCards]);

  useEffect(() => {
    if (!sid) return;
    let channel: RealtimeChannel | null = null;
    let cancelled = false;

    void refresh();
    fetchRecentEvents(sid)
      .then(evs => {
        if (cancelled) return;
        evs.forEach(e => seenEvents.current.add(e.id));
        setEvents(evs);
      })
      .catch(() => {});

    channel = supabase
      .channel(`linkup:${sid}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'linkup_members', filter: `session_id=eq.${sid}` },
        () => { void refresh(); })
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'linkup_sessions', filter: `id=eq.${sid}` },
        payload => setSession(payload.new as LinkUpSession))
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'linkup_events', filter: `session_id=eq.${sid}` },
        payload => {
          const e = payload.new as LinkUpEvent;
          if (seenEvents.current.has(e.id)) return;
          seenEvents.current.add(e.id);
          setEvents(prev => [...prev.slice(-39), e]);
          if (e.user_id !== myId) onEventRef.current?.(e);
        })
      .subscribe();

    // Safety net if the socket drops (backgrounded app, weak gym signal)
    const poll = setInterval(() => { void refresh(); }, 12_000);

    return () => {
      cancelled = true;
      clearInterval(poll);
      if (channel) supabase.removeChannel(channel);
    };
  }, [sid, myId, refresh]);

  return { session, members, events, cards, loading, error, refresh };
}

// ─── PRs against your own history ──────────────────────────────────────────────

/**
 * Heaviest weight ever logged per exercise (by name), from saved workouts.
 * A Link Up PR means beating this — so first-time exercises never count.
 */
export function bestByExercise(workouts: WorkoutLog[]): Map<string, number> {
  const best = new Map<string, number>();
  for (const w of workouts) {
    for (const ex of (w.sets_detail ?? []) as LogExerciseDetail[]) {
      const key = ex.name.toLowerCase();
      for (const s of ex.sets) {
        if ((parseInt(s.reps) || 0) <= 0) continue;
        const top = topWeight(s.weight, s.r_weight);
        if (top > (best.get(key) ?? 0)) best.set(key, top);
      }
    }
  }
  return best;
}

/** Heaviest completed set for one exercise in the current workout. */
export function sessionBest(ex: WorkoutExercise): number {
  return ex.sets
    .filter(s => s.done && (parseInt(s.reps) || (ex.unilateral && parseInt(s.rReps ?? '')) || 0) > 0)
    .reduce((m, s) => Math.max(m, topWeight(s.weight, ex.unilateral ? s.rWeight : undefined)), 0);
}

/** Running totals for the member row. */
export function liveStats(exercises: WorkoutExercise[], history: Map<string, number>): MemberStats {
  let sets = 0, volume = 0, prs = 0;
  for (const ex of exercises) {
    const done = ex.sets.filter(s => s.done);
    sets += done.length;
    for (const s of done) {
      const w = parseFloat(s.weight) || 0, r = parseInt(s.reps) || 0;
      volume += w * r;
      if (ex.unilateral) volume += (parseFloat(s.rWeight ?? '') || 0) * (parseInt(s.rReps ?? '') || 0);
    }
    const prev = history.get(ex.name.toLowerCase()) ?? 0;
    if (prev > 0 && sessionBest(ex) > prev) prs++;
  }
  return { sets_done: sets, volume: Math.round(volume), pr_count: prs };
}
