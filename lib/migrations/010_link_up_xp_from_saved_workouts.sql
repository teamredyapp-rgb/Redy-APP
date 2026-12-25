-- ─────────────────────────────────────────────────────────────────────────────
-- Redy — Migration 010: Link Up XP from saved workouts
--
-- Run ONCE in the Supabase dashboard → SQL Editor → New query → Run (after 008).
-- Safe to re-run. Adds one table, one index and one function, and CHANGES TWO EXISTING
-- FUNCTIONS (003): claim_linkup_xp and claim_recent_linkup_xp. An app that still calls
-- them the old way keeps working. No existing table, rule or row changes.
--
-- Before: a Link Up paid for the sets, records and finish each phone reported about
--         itself, as often as you liked.
-- After:
--   • You and a partner must both finish, each with a workout saved in that Link Up.
--   • The database counts the sets and records itself, from those workouts.
--   • A workout counts for one Link Up only.
--   • One Link Up pays per calendar day, where you are.
--   • What each reward is worth stays the same.
--
-- Running 003 again puts the old functions back: run 004 (blocking) and then this file after it.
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
  paid_on        DATE,       -- the calendar day it was paid for; empty while it is not
  PRIMARY KEY (session_id, user_id),
  UNIQUE (user_id, paid_on)  -- one paid Link Up a day
);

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

-- Everything one person saved, without reading everybody else's
CREATE INDEX IF NOT EXISTS workout_logs_user_time ON workout_logs (user_id, logged_at DESC);


-- ─── 3. The bonus XP ─────────────────────────────────────────────────────────

-- Awards this user's Link Up bonus XP. Safe to call any number of times:
-- each reward is written once (keyed by xp_logs.source).
--   +150  Finished together   (you and at least one partner)
--   +50   per record you set  (up to 5): heavier than you ever saved for that lift
--   +100  Double PR           (you AND a partner both set a record)
--   +75   Full squad          (3+ people, everyone finished)
-- One Link Up pays per calendar day, and the first one to pay is the one that counts.
-- The day is the one where you are: utc_offset is your clock's minutes ahead of UTC.
DROP FUNCTION IF EXISTS claim_linkup_xp(UUID);
CREATE OR REPLACE FUNCTION claim_linkup_xp(sid UUID, utc_offset INTEGER DEFAULT 0) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me UUID := auth.uid(); mine linkup_workouts; day DATE; partners INT; partner_records INT;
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
             -- The first time you do a lift is no record
             (COUNT(*) FILTER (WHERE a.heaviest > NULLIF(best.heaviest, 0)))::INTEGER AS records
        FROM saved_lifts(w.sets_detail) a
        LEFT JOIN (
          SELECT b.name, MAX(b.heaviest) AS heaviest
            FROM workout_logs p CROSS JOIN LATERAL saved_lifts(p.sets_detail) b
           WHERE p.user_id = m.user_id AND p.logged_at < w.logged_at
           GROUP BY b.name
        ) best USING (name)
    ) n
   WHERE m.session_id = sid AND n.sets > 0
     AND NOT EXISTS (SELECT 1 FROM linkup_workouts c WHERE c.session_id = sid AND c.user_id = m.user_id)
   ORDER BY m.user_id
  ON CONFLICT DO NOTHING;

  SELECT * INTO mine FROM linkup_workouts WHERE session_id = sid AND user_id = me;
  SELECT COUNT(*), COALESCE(MAX(w.records), 0) INTO partners, partner_records
    FROM linkup_workouts w JOIN linkup_members m USING (session_id, user_id)
   WHERE w.session_id = sid AND w.user_id <> me;
  IF mine.user_id IS NULL OR partners = 0 THEN RETURN 0; END IF;  -- a Link Up needs a partner

  -- The first time it pays, it takes its day. Later rewards for it still go through.
  IF mine.paid_on IS NULL THEN
    day := ((mine.counted_at AT TIME ZONE 'UTC')
            + make_interval(mins => LEAST(GREATEST(COALESCE(utc_offset, 0), -720), 840)))::DATE;
    IF EXISTS (SELECT 1 FROM linkup_workouts WHERE user_id = me AND paid_on = day) THEN RETURN 0; END IF;
    UPDATE linkup_workouts SET paid_on = day WHERE session_id = sid AND user_id = me;
  END IF;

  WITH paid AS (
    INSERT INTO xp_logs (user_id, amount, source)
    SELECT me, r.xp, 'linkup:' || sid || ':' || r.kind
      FROM (VALUES
        ('together',   150,                         TRUE),
        ('prs',        50 * LEAST(mine.records, 5), mine.records > 0),
        ('double_pr',  100,                         mine.records > 0 AND partner_records > 0),
        ('full_squad', 75,                          total_members >= 3 AND partners + 1 = total_members)
      ) AS r(kind, xp, earned)
     WHERE r.earned
       AND NOT EXISTS (SELECT 1 FROM xp_logs x WHERE x.user_id = me AND x.source = 'linkup:' || sid || ':' || r.kind)
    RETURNING amount
  )
  SELECT COALESCE(SUM(amount), 0) INTO awarded FROM paid;
  RETURN awarded;
END $$;

-- Catch-up: rewards that unlocked after you left (a partner finished later), oldest first
DROP FUNCTION IF EXISTS claim_recent_linkup_xp();
CREATE OR REPLACE FUNCTION claim_recent_linkup_xp(utc_offset INTEGER DEFAULT 0) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r RECORD; total INT := 0;
BEGIN
  FOR r IN SELECT session_id FROM linkup_members
            WHERE user_id = auth.uid() AND finished_at IS NOT NULL
              AND finished_at > now() - interval '3 days'
            ORDER BY finished_at
  LOOP
    total := total + claim_linkup_xp(r.session_id, utc_offset);
  END LOOP;
  RETURN total;
END $$;

REVOKE EXECUTE ON FUNCTION claim_linkup_xp(UUID, INTEGER), claim_recent_linkup_xp(INTEGER) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION claim_linkup_xp(UUID, INTEGER), claim_recent_linkup_xp(INTEGER) TO authenticated;
