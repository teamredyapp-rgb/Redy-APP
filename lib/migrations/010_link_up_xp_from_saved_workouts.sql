-- ─────────────────────────────────────────────────────────────────────────────
-- Redy — Migration 010: Link Up XP from saved workouts
--
-- Run ONCE in the Supabase dashboard → SQL Editor → New query → Run (after 008).
-- Safe to re-run. Adds one table and one function, and CHANGES AN EXISTING
-- FUNCTION: claim_linkup_xp (003). No existing table, rule or row changes.
--
-- Before: a Link Up paid for the sets, records and finish each phone reported about
--         itself, as often as you liked.
-- After:
--   • You and a partner must both finish, each with a workout saved in that Link Up.
--   • The database counts the sets and records itself, from those workouts.
--   • A workout counts for one Link Up only.
--   • Link Ups pay once a day: at least 16 hours apart.
--   • What each reward is worth stays the same.
--
-- Running 003 again puts the old claim_linkup_xp back: run this file after it.
-- ─────────────────────────────────────────────────────────────────────────────


-- ─── 1. What the database counted ────────────────────────────────────────────
-- One row per person per finished Link Up. Nobody can read or write it from a phone.
-- It has no link to linkup_sessions on purpose: a host who deletes their account takes
-- the session with them, and that must not make room for another paid Link Up today.

CREATE TABLE IF NOT EXISTS linkup_workouts (
  session_id     UUID        NOT NULL,
  user_id        UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  workout_log_id UUID        UNIQUE   REFERENCES workout_logs(id) ON DELETE SET NULL,
  sets           INTEGER     NOT NULL,
  records        INTEGER     NOT NULL,
  counted_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, user_id)
);
CREATE INDEX IF NOT EXISTS linkup_workouts_user ON linkup_workouts (user_id, counted_at DESC);

ALTER TABLE linkup_workouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON linkup_workouts FROM PUBLIC, anon, authenticated;


-- ─── 2. Reading a saved workout ──────────────────────────────────────────────

-- Each lift in workout_logs.sets_detail: how many sets, and the heaviest weight done for
-- at least one rep. A phone wrote it, so anything that is not a lift with sets is skipped.
CREATE OR REPLACE FUNCTION saved_lifts(detail JSONB)
RETURNS TABLE (name TEXT, sets INTEGER, heaviest NUMERIC)
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT lower(trim(x->>'name')), COUNT(*)::INTEGER,
         MAX(GREATEST(substring(s->>'weight'   from '^\s*(\d{1,6}(?:\.\d{1,3})?)')::NUMERIC,
                      substring(s->>'r_weight' from '^\s*(\d{1,6}(?:\.\d{1,3})?)')::NUMERIC))
           FILTER (WHERE s->>'reps' ~ '^\s*0*[1-9]' OR s->>'r_reps' ~ '^\s*0*[1-9]')
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(detail) = 'array' THEN detail ELSE '[]' END) x
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(x->'sets') = 'array' THEN x->'sets' ELSE '[]' END) s
   WHERE jsonb_typeof(x->'name') = 'string' AND jsonb_typeof(s) = 'object'
   GROUP BY 1;
$$;
REVOKE EXECUTE ON FUNCTION saved_lifts(JSONB) FROM PUBLIC, anon, authenticated;


-- ─── 3. The bonus XP ─────────────────────────────────────────────────────────

-- Awards this user's Link Up bonus XP. Safe to call any number of times:
-- each reward is written once (keyed by xp_logs.source).
--   +150  Finished together   (you and at least one partner)
--   +50   per record you set  (up to 5): heavier than you ever saved for that lift
--   +100  Double PR           (you AND a partner both set a record)
--   +75   Full squad          (3+ people, everyone finished)
CREATE OR REPLACE FUNCTION claim_linkup_xp(sid UUID) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me UUID := auth.uid(); my_records INT; partners INT; partner_records INT;
  total_members INT; finished_members INT; awarded INT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM linkup_members
                  WHERE session_id = sid AND user_id = me AND finished_at IS NOT NULL AND sets_done > 0)
  THEN RETURN 0; END IF;

  -- Everyone's done → close the session
  SELECT COUNT(*), COUNT(*) FILTER (WHERE finished_at IS NOT NULL AND sets_done > 0)
    INTO total_members, finished_members FROM linkup_members WHERE session_id = sid;
  IF total_members > 1 AND finished_members = total_members THEN
    UPDATE linkup_sessions SET status = 'ended', ended_at = COALESCE(ended_at, now()) WHERE id = sid;
  END IF;

  -- One claim at a time per person, so two phones at once are not both the first
  PERFORM 1 FROM profiles WHERE id = me FOR NO KEY UPDATE;

  -- Count everyone who finished, once: the last workout they saved between joining and
  -- finishing. The hour is for a phone whose clock is behind.
  INSERT INTO linkup_workouts (session_id, user_id, workout_log_id, sets, records)
  SELECT m.session_id, m.user_id, w.id, n.sets, n.records
    FROM linkup_members m
    CROSS JOIN LATERAL (
      SELECT l.id, l.logged_at, l.sets_detail FROM workout_logs l
       WHERE l.user_id = m.user_id
         AND l.logged_at BETWEEN m.joined_at - interval '1 hour' AND m.finished_at
         AND NOT EXISTS (SELECT 1 FROM linkup_workouts used WHERE used.workout_log_id = l.id)
       ORDER BY l.logged_at DESC LIMIT 1
    ) w
    CROSS JOIN LATERAL (
      SELECT SUM(a.sets)::INTEGER AS sets,
             (COUNT(*) FILTER (WHERE a.heaviest > (
               -- The first time you do a lift is no record
               SELECT NULLIF(MAX(b.heaviest), 0)
                 FROM workout_logs p CROSS JOIN LATERAL saved_lifts(p.sets_detail) b
                WHERE p.user_id = m.user_id AND p.logged_at < w.logged_at AND b.name = a.name
             )))::INTEGER AS records
        FROM saved_lifts(w.sets_detail) a
    ) n
   WHERE m.session_id = sid AND n.sets > 0
     AND NOT EXISTS (SELECT 1 FROM linkup_workouts c WHERE c.session_id = sid AND c.user_id = m.user_id)
   ORDER BY m.user_id
  ON CONFLICT DO NOTHING;

  SELECT MAX(w.records) FILTER (WHERE w.user_id = me),
         COUNT(*)       FILTER (WHERE w.user_id <> me),
         COALESCE(MAX(w.records) FILTER (WHERE w.user_id <> me), 0)
    INTO my_records, partners, partner_records
    FROM linkup_workouts w JOIN linkup_members m USING (session_id, user_id)
   WHERE w.session_id = sid;
  IF my_records IS NULL OR partners = 0 THEN RETURN 0; END IF;  -- a Link Up needs a partner

  -- Another one already paid within 16 hours of this one, before or after it
  IF EXISTS (
    SELECT 1 FROM linkup_workouts this
      JOIN linkup_workouts other ON other.user_id = me AND other.session_id <> sid
       AND other.counted_at > this.counted_at - interval '16 hours'
       AND other.counted_at < this.counted_at + interval '16 hours'
      JOIN xp_logs x ON x.user_id = me AND x.source = 'linkup:' || other.session_id || ':together'
     WHERE this.user_id = me AND this.session_id = sid
  ) THEN RETURN 0; END IF;

  WITH paid AS (
    INSERT INTO xp_logs (user_id, amount, source)
    SELECT me, r.xp, 'linkup:' || sid || ':' || r.kind
      FROM (VALUES
        ('together',   150,                       TRUE),
        ('prs',        50 * LEAST(my_records, 5), my_records > 0),
        ('double_pr',  100,                       my_records > 0 AND partner_records > 0),
        ('full_squad', 75,                        total_members >= 3 AND partners + 1 = total_members)
      ) AS r(kind, xp, earned)
     WHERE r.earned
       AND NOT EXISTS (SELECT 1 FROM xp_logs x WHERE x.user_id = me AND x.source = 'linkup:' || sid || ':' || r.kind)
    RETURNING amount
  )
  SELECT COALESCE(SUM(amount), 0) INTO awarded FROM paid;
  RETURN awarded;
END $$;

REVOKE EXECUTE ON FUNCTION claim_linkup_xp(UUID) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION claim_linkup_xp(UUID) TO authenticated;
