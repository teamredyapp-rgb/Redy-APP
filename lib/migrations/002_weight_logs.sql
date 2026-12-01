-- ─────────────────────────────────────────────────────────────────────────────
-- Redy — Migration 002: weight history
--
-- Run ONCE in the Supabase dashboard → SQL Editor → New query → Run.
-- Safe to re-run. Only adds a new table; nothing is deleted.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS weight_logs (
  id         UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID         NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  weight_lbs NUMERIC(5,1) NOT NULL CHECK (weight_lbs > 0 AND weight_lbs < 1500),
  logged_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS weight_logs_user_time ON weight_logs (user_id, logged_at DESC);

ALTER TABLE weight_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own rows" ON weight_logs;
CREATE POLICY "own rows" ON weight_logs
  FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Start each user's history with the weight already on their profile
INSERT INTO weight_logs (user_id, weight_lbs, logged_at)
SELECT p.id, p.current_weight, COALESCE(p.created_at, now())
FROM profiles p
WHERE p.current_weight IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM weight_logs w WHERE w.user_id = p.id);
