/**
 * Food search as you type: waits 450 ms after the last key, needs at least
 * 3 characters, and ignores answers to queries that have since changed.
 */

import { useCallback, useEffect, useState } from 'react';

import { searchErrorKind, searchFoods, type SearchError } from './api';
import type { FoodResult } from './types';

export const MIN_QUERY = 3;
const DEBOUNCE_MS = 450;

export type SearchStatus = 'short' | 'loading' | 'error' | 'done';

interface Answer {
  q: string;
  attempt: number;
  results: FoodResult[];
  error: SearchError | null;
}

export function useFoodSearch(query: string) {
  const q = query.trim();
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    if (q.length < MIN_QUERY) return;
    let live = true;
    const t = setTimeout(() => {
      searchFoods(q)
        .then(results => { if (live) setAnswer({ q, attempt, results, error: null }); })
        .catch((err: unknown) => { if (live) setAnswer({ q, attempt, results: [], error: searchErrorKind(err) }); });
    }, DEBOUNCE_MS);
    return () => { live = false; clearTimeout(t); };
  }, [q, attempt]);

  const current = answer && answer.q === q && answer.attempt === attempt ? answer : null;
  const status: SearchStatus =
    q.length < MIN_QUERY ? 'short'
    : !current ? 'loading'
    : current.error ? 'error'
    : 'done';

  const retry = useCallback(() => setAttempt(a => a + 1), []);

  return {
    q,
    status,
    results: status === 'done' && current ? current.results : [],
    error: current?.error ?? null,
    retry,
  };
}
