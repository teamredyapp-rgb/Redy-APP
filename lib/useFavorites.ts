import { useCallback, useEffect, useState } from 'react';
import { useAuth } from './authContext';
import { addFavorite, fetchFavoriteIds, removeFavorite } from './database';

const NO_FAVORITES: Set<string> = new Set();

/**
 * Shared hook for exercise favorites of the signed-in user.
 * Loads from Supabase when the user is known; toggles are applied
 * optimistically and synced to the database in the background.
 */
export function useFavorites() {
  const { userId } = useAuth();
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    fetchFavoriteIds(userId)
      .then(ids => { if (!cancelled) setFavorites(new Set(ids)); })
      .catch(() => {/* network error — start with empty set */})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [userId]);

  const toggle = useCallback((exerciseId: string) => {
    if (!userId) return;
    const wasFav = favorites.has(exerciseId);

    const apply = (fav: boolean) => setFavorites(prev => {
      const next = new Set(prev);
      if (fav) next.add(exerciseId); else next.delete(exerciseId);
      return next;
    });

    // Optimistic update, rolled back if the save fails
    apply(!wasFav);
    (wasFav ? removeFavorite(userId, exerciseId) : addFavorite(userId, exerciseId))
      .catch(() => apply(wasFav));
  }, [userId, favorites]);

  return userId
    ? { favorites, toggle, loading }
    : { favorites: NO_FAVORITES, toggle, loading: false };
}
