-- ─────────────────────────────────────────────────────────────────────────────
-- Redy — Migration 009: A friend request can only be accepted
--
-- Run ONCE in the Supabase dashboard → SQL Editor → New query → Run (after 003).
-- Safe to re-run. CHANGES AN EXISTING RULE on friendships. Touches no rows.
--
-- Before: whoever got a request could change any part of it while accepting, also
--         who it came from, and so become friends with somebody who never asked.
-- After:  accepting can only change its status. Who may accept stays the same
--         ("accept requests to me" in 003).
-- ─────────────────────────────────────────────────────────────────────────────

REVOKE UPDATE ON friendships FROM anon, authenticated;
GRANT UPDATE (status) ON friendships TO authenticated;
