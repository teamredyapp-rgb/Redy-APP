import { useCallback, useEffect, useState } from 'react';
import { addFavorite, DEV_USER_ID, fetchFavoriteIds, removeFavorite } from './database';

/**
 * Shared hook for exercise favorites.
 * Loads from Supabase on mount; toggles are applied optimistically
 * and synced to the database in the background.
 */
export function useFavorites() {
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    fetchFavoriteIds(DEV_USER_ID)
      .then(ids => setFavorites(new Set(ids)))
      .catch(() => {/* network error — start with empty set */})
      .finally(() => setLoading(false));
  }, []);

  const toggle = useCallback((exerciseId: string) => {
    const wasFav = favorites.has(exerciseId);

    // Optimistic update
    setFavorites(prev => {
      const next = new Set(prev);
      wasFav ? next.delete(exerciseId) : next.add(exerciseId);
      return next;
    });

    // Persist in background — silently roll back on error
    if (wasFav) {
      removeFavorite(DEV_USER_ID, exerciseId).catch(() => {
        setFavorites(prev => { const n = new Set(prev); n.add(exerciseId); return n; });
      });
    } else {
      addFavorite(DEV_USER_ID, exerciseId).catch(() => {
        setFavorites(prev => { const n = new Set(prev); n.delete(exerciseId); return n; });
      });
    }
  }, [favorites]);

  return { favorites, toggle, loading };
}
