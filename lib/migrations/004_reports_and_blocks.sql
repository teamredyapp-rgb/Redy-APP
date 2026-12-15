-- ─────────────────────────────────────────────────────────────────────────────
-- Redy — Migration 004: Report and block other users
--
-- Run ONCE in the Supabase dashboard → SQL Editor → New query → Run (after 003).
-- Safe to re-run. Adds two tables and three functions, and makes friend search
-- and friend requests respect blocks.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_id UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE TABLE IF NOT EXISTS user_reports (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reported_id UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reason      TEXT        NOT NULL CHECK (reason IN ('abusive', 'impersonation', 'inappropriate_name', 'other')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (reporter_id <> reported_id)
);

-- Locked down: people reach these only through the functions below.
-- Reports are read by you, in the dashboard.
ALTER TABLE user_blocks  ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "see own blocks" ON user_blocks;
CREATE POLICY "see own blocks" ON user_blocks
  FOR SELECT TO authenticated USING (blocker_id = auth.uid());

DROP POLICY IF EXISTS "remove own blocks" ON user_blocks;
CREATE POLICY "remove own blocks" ON user_blocks
  FOR DELETE TO authenticated USING (blocker_id = auth.uid());

-- ─── Functions ───────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION is_blocked_pair(a UUID, b UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_blocks
     WHERE (blocker_id = a AND blocked_id = b) OR (blocker_id = b AND blocked_id = a)
  );
$$;

-- Block someone: ends any friendship or pending request and stops new ones.
CREATE OR REPLACE FUNCTION block_user(target UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me UUID := auth.uid();
BEGIN
  IF me IS NULL OR target IS NULL OR target = me THEN RAISE EXCEPTION 'invalid_target'; END IF;
  INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (me, target) ON CONFLICT DO NOTHING;
  DELETE FROM friendships
   WHERE LEAST(requester_id, addressee_id) = LEAST(me, target)
     AND GREATEST(requester_id, addressee_id) = GREATEST(me, target);
  DELETE FROM linkup_invites
   WHERE (from_id = me AND to_id = target) OR (from_id = target AND to_id = me);
END $$;

-- Report someone for the team to review.
CREATE OR REPLACE FUNCTION report_user(target UUID, why TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me UUID := auth.uid();
BEGIN
  IF me IS NULL OR target IS NULL OR target = me THEN RAISE EXCEPTION 'invalid_target'; END IF;
  INSERT INTO user_reports (reporter_id, reported_id, reason) VALUES (me, target, why);
END $$;

-- Friend search skips anyone who blocked you or whom you blocked.
CREATE OR REPLACE FUNCTION find_player(q TEXT)
RETURNS TABLE (id UUID, handle TEXT, display_name TEXT, total_xp BIGINT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE target UUID; clean TEXT := lower(trim(both ' ' from ltrim(trim(q), '@')));
BEGIN
  IF auth.uid() IS NULL OR length(clean) < 3 THEN RETURN; END IF;
  SELECT p.id INTO target FROM profiles p
   WHERE p.handle = clean OR p.friend_code = upper(clean)
   LIMIT 1;
  IF target IS NULL OR target = auth.uid() OR is_blocked_pair(auth.uid(), target) THEN RETURN; END IF;
  RETURN QUERY SELECT * FROM card_for(target);
END $$;

-- Friend requests refuse blocked pairs.
CREATE OR REPLACE FUNCTION send_friend_request(target UUID) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me UUID := auth.uid(); fr friendships%ROWTYPE;
BEGIN
  IF me IS NULL OR target IS NULL OR target = me THEN RAISE EXCEPTION 'invalid_target'; END IF;
  IF is_blocked_pair(me, target) THEN RAISE EXCEPTION 'invalid_target'; END IF;
  INSERT INTO profiles (id) VALUES (me) ON CONFLICT (id) DO NOTHING;

  SELECT * INTO fr FROM friendships
   WHERE LEAST(requester_id, addressee_id) = LEAST(me, target)
     AND GREATEST(requester_id, addressee_id) = GREATEST(me, target);

  IF FOUND THEN
    IF fr.status = 'accepted' THEN RETURN 'already_friends'; END IF;
    IF fr.addressee_id = me THEN
      UPDATE friendships SET status = 'accepted' WHERE id = fr.id;
      RETURN 'accepted';
    END IF;
    RETURN 'already_requested';
  END IF;

  INSERT INTO friendships (requester_id, addressee_id) VALUES (me, target);
  RETURN 'requested';
END $$;

-- ─── Who can call what ───────────────────────────────────────────────────────

REVOKE EXECUTE ON FUNCTION is_blocked_pair(UUID, UUID), block_user(UUID), report_user(UUID, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION block_user(UUID), report_user(UUID, TEXT) TO authenticated;
-- is_blocked_pair is only used inside the functions above (they run as their owner)

REVOKE EXECUTE ON FUNCTION find_player(TEXT), send_friend_request(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION find_player(TEXT), send_friend_request(UUID) TO authenticated;
