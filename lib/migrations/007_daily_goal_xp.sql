-- ─────────────────────────────────────────────────────────────────────────────
-- Redy — Migration 007: Daily goal XP
--
-- Run ONCE in the Supabase dashboard → SQL Editor → New query → Run (after 005).
-- Safe to re-run. Adds one function. Changes nothing that exists.
-- ─────────────────────────────────────────────────────────────────────────────

-- Awards 100 XP for one daily goal: 'recovery', 'nutrition' or 'training'.
-- Safe to call any number of times: each goal is paid once per calendar day
-- (keyed by xp_logs.source), and only when you logged something for it that day.
-- Returns the XP it awarded: 100, or 0 when that goal was already paid today.
--
-- The day is the one where you are: utc_offset is your clock's minutes ahead of UTC.
CREATE OR REPLACE FUNCTION claim_daily_goal(goal TEXT, utc_offset INTEGER DEFAULT 0) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me     UUID        := auth.uid();
  ahead  INTERVAL    := make_interval(mins => LEAST(GREATEST(COALESCE(utc_offset, 0), -720), 840));
  today  TIMESTAMP   := date_trunc('day', (now() AT TIME ZONE 'UTC') + ahead);
  began  TIMESTAMPTZ := (today - ahead) AT TIME ZONE 'UTC';
  ends   TIMESTAMPTZ := began + interval '24 hours';
  src    TEXT        := 'goal_' || goal || ':' || to_char(today, 'YYYY-MM-DD');
  logged BOOLEAN;
BEGIN
  -- One claim at a time per person, so two phones at once are not both the first
  PERFORM 1 FROM profiles WHERE id = me FOR NO KEY UPDATE;

  IF EXISTS (SELECT 1 FROM xp_logs WHERE user_id = me AND source = src) THEN RETURN 0; END IF;

  logged := CASE goal
    WHEN 'recovery'  THEN EXISTS (SELECT 1 FROM recovery_logs l WHERE l.user_id = me AND l.logged_at >= began AND l.logged_at < ends)
    WHEN 'nutrition' THEN EXISTS (SELECT 1 FROM food_logs     l WHERE l.user_id = me AND l.logged_at >= began AND l.logged_at < ends)
    WHEN 'training'  THEN EXISTS (SELECT 1 FROM workout_logs  l WHERE l.user_id = me AND l.logged_at >= began AND l.logged_at < ends)
    ELSE FALSE
  END;
  IF NOT logged THEN RAISE EXCEPTION 'nothing_logged'; END IF;

  INSERT INTO xp_logs (user_id, amount, source) VALUES (me, 100, src);
  RETURN 100;
END $$;

REVOKE EXECUTE ON FUNCTION claim_daily_goal(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION claim_daily_goal(TEXT, INTEGER) TO authenticated;
