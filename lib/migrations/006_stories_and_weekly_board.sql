-- ─────────────────────────────────────────────────────────────────────────────
-- Redy — Migration 006: Workout stories and the weekly board
--
-- Run ONCE in the Supabase dashboard → SQL Editor → New query → Run (after 005).
-- Safe to re-run. Adds one table and three functions. Changes nothing that exists.
--
-- Privacy model
--   • Nothing goes on a story by itself: you put a finished workout there.
--   • Your friends can see it for 24 hours: its name, time, lifts and sets.
--     After that only you can. Taking it down, or deleting the workout, ends it at once.
--   • The board shows you and your friends, never anyone else: name, level, and
--     this week's XP, time trained, workouts and Link Ups.
--   • People who are blocked either way never see each other in either one.
-- ─────────────────────────────────────────────────────────────────────────────


-- ─── 1. Stories ──────────────────────────────────────────────────────────────
-- Only says which workout is up and since when. The workout itself stays in workout_logs.

CREATE TABLE IF NOT EXISTS workout_stories (
  workout_log_id UUID        PRIMARY KEY REFERENCES workout_logs(id) ON DELETE CASCADE,
  user_id        UUID        NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workout_stories_user ON workout_stories (user_id, created_at DESC);

ALTER TABLE workout_stories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "see own stories" ON workout_stories;
CREATE POLICY "see own stories" ON workout_stories
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "post own workouts" ON workout_stories;
CREATE POLICY "post own workouts" ON workout_stories
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid()
              AND EXISTS (SELECT 1 FROM workout_logs w WHERE w.id = workout_log_id AND w.user_id = auth.uid()));

DROP POLICY IF EXISTS "take own stories down" ON workout_stories;
CREATE POLICY "take own stories down" ON workout_stories
  FOR DELETE TO authenticated USING (user_id = auth.uid());

-- The database fills in who and when, so a story can't be dated ahead to outlive its day.
REVOKE ALL ON workout_stories FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON workout_stories TO authenticated;
GRANT INSERT (workout_log_id) ON workout_stories TO authenticated;


-- ─── 2. Who is in it ─────────────────────────────────────────────────────────

-- You and your accepted friends. Only used inside the two functions below.
CREATE OR REPLACE FUNCTION my_circle() RETURNS SETOF UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() WHERE auth.uid() IS NOT NULL
  UNION
  SELECT o.id
    FROM friendships f
    CROSS JOIN LATERAL (SELECT CASE WHEN f.requester_id = auth.uid() THEN f.addressee_id ELSE f.requester_id END AS id) o
   WHERE f.status = 'accepted'
     AND auth.uid() IN (f.requester_id, f.addressee_id)
     AND NOT is_blocked_pair(auth.uid(), o.id);
$$;


-- ─── 3. The stories that are up now ──────────────────────────────────────────

CREATE OR REPLACE FUNCTION friend_stories()
RETURNS TABLE (
  workout_id UUID, user_id UUID, display_name TEXT, posted_at TIMESTAMPTZ,
  workout_name TEXT, duration INTEGER, total_volume NUMERIC, sets_detail JSONB
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.workout_log_id, s.user_id,
         COALESCE(NULLIF(trim(p.username), ''), p.handle, 'Athlete'),
         s.created_at, w.workout_name, w.duration, w.total_volume, w.sets_detail
    FROM my_circle() AS m(id)
    JOIN workout_stories s ON s.user_id = m.id
    JOIN workout_logs w    ON w.id = s.workout_log_id
    JOIN profiles p        ON p.id = s.user_id
   WHERE s.created_at > now() - interval '24 hours'
   ORDER BY s.created_at;
$$;


-- ─── 4. The weekly board ─────────────────────────────────────────────────────

-- The week starts on Monday where you are: utc_offset is your clock's minutes ahead of UTC.
-- Phones date workouts and finishes: one more than a day ahead would be on the board every week until then.
CREATE OR REPLACE FUNCTION weekly_board(utc_offset INTEGER DEFAULT 0)
RETURNS TABLE (
  id UUID, handle TEXT, display_name TEXT, total_xp BIGINT,
  week_xp BIGINT, week_seconds BIGINT, week_workouts INTEGER, week_linkups INTEGER
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH clock AS (
    SELECT make_interval(mins => LEAST(GREATEST(COALESCE(utc_offset, 0), -720), 840)) AS ahead
  ), week AS (
    SELECT (date_trunc('week', (now() AT TIME ZONE 'UTC') + ahead) - ahead) AT TIME ZONE 'UTC' AS began FROM clock
  )
  SELECT c.id, c.handle, c.display_name, c.total_xp,
         (SELECT COALESCE(SUM(x.amount), 0)::BIGINT FROM xp_logs x
           WHERE x.user_id = c.id AND x.created_at >= week.began),
         t.seconds, t.workouts,
         -- Trained together: both of you did at least one set
         (SELECT COUNT(*)::INTEGER FROM linkup_members a
           WHERE a.user_id = c.id AND a.finished_at >= week.began AND a.finished_at < now() + interval '1 day' AND a.sets_done > 0
             AND EXISTS (SELECT 1 FROM linkup_members b
                          WHERE b.session_id = a.session_id AND b.user_id <> a.user_id AND b.sets_done > 0))
    FROM my_circle() AS m(id)
    CROSS JOIN week
    CROSS JOIN LATERAL card_for(m.id) c
    CROSS JOIN LATERAL (
      SELECT COALESCE(SUM(w.duration), 0)::BIGINT AS seconds, COUNT(*)::INTEGER AS workouts
        FROM workout_logs w WHERE w.user_id = c.id AND w.logged_at >= week.began AND w.logged_at < now() + interval '1 day'
    ) t;
$$;


-- ─── 5. Who can call what ────────────────────────────────────────────────────

REVOKE EXECUTE ON FUNCTION my_circle(), friend_stories(), weekly_board(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION friend_stories(), weekly_board(INTEGER) TO authenticated;
