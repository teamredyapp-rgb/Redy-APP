-- ─────────────────────────────────────────────────────────────────────────────
-- Redy — Migration 008: Only the database writes XP
--
-- Run ONCE in the Supabase dashboard → SQL Editor → New query → Run (after 007).
-- Safe to re-run. CHANGES AN EXISTING RULE on xp_logs. Touches no rows.
--
-- Before: you could add, change and delete your own XP rows from a phone, so
--         anyone could give themselves any score.
-- After:  you can only read your own. XP comes from claim_daily_goal (007) and
--         claim_linkup_xp (003), which check what you did first.
--
-- An app from before 007 can no longer save daily goal XP.
-- ─────────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "own rows"   ON xp_logs;
DROP POLICY IF EXISTS "see own xp" ON xp_logs;
CREATE POLICY "see own xp" ON xp_logs
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- The policy is enough by itself. This also holds if 001 is run again, which puts
-- "own rows" back.
REVOKE ALL ON xp_logs FROM anon, authenticated;
GRANT SELECT ON xp_logs TO authenticated;
