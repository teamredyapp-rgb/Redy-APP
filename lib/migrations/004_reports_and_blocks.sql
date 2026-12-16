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

-- Block someone: ends any friendship or pending request, stops new ones, and
-- separates the two of you in any Link Up that is still open. In your own
-- session they are removed; in anyone else's, you are the one who leaves.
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
  DELETE FROM linkup_members m
   USING linkup_sessions s
   WHERE s.id = m.session_id AND s.status <> 'ended'
     AND m.user_id = CASE WHEN s.host_id = me THEN target ELSE me END
     AND EXISTS (SELECT 1 FROM linkup_members x WHERE x.session_id = s.id AND x.user_id = me)
     AND EXISTS (SELECT 1 FROM linkup_members y WHERE y.session_id = s.id AND y.user_id = target);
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

-- Joining by code is refused when anyone already in the session is blocked
-- either way. It answers 'not_found' so a block is not revealed.
CREATE OR REPLACE FUNCTION join_linkup(p_code TEXT) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me UUID := auth.uid(); sid UUID; n INT;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  INSERT INTO profiles (id) VALUES (me) ON CONFLICT (id) DO NOTHING;

  SELECT id INTO sid FROM linkup_sessions
   WHERE code = trim(p_code) AND status <> 'ended' AND created_at > now() - interval '12 hours'
   LIMIT 1;
  IF sid IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;

  IF EXISTS (SELECT 1 FROM linkup_members WHERE session_id = sid AND user_id = me) THEN RETURN sid; END IF;
  IF EXISTS (SELECT 1 FROM linkup_members WHERE session_id = sid AND is_blocked_pair(me, user_id)) THEN
    RAISE EXCEPTION 'not_found';
  END IF;
  SELECT COUNT(*) INTO n FROM linkup_members WHERE session_id = sid;
  IF n >= 6 THEN RAISE EXCEPTION 'full'; END IF;

  INSERT INTO linkup_members (session_id, user_id) VALUES (sid, me);
  DELETE FROM linkup_invites WHERE session_id = sid AND to_id = me;
  RETURN sid;
END $$;

-- Profile cards are never returned across a block.
CREATE OR REPLACE FUNCTION player_cards(ids UUID[])
RETURNS TABLE (id UUID, handle TEXT, display_name TEXT, total_xp BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.* FROM unnest(ids) AS u(uid)
  CROSS JOIN LATERAL card_for(u.uid) c
  WHERE u.uid = auth.uid()
     OR (NOT is_blocked_pair(auth.uid(), u.uid) AND (
          EXISTS (SELECT 1 FROM friendships f
                   WHERE (f.requester_id = auth.uid() AND f.addressee_id = u.uid)
                      OR (f.addressee_id = auth.uid() AND f.requester_id = u.uid))
       OR EXISTS (SELECT 1 FROM linkup_members a JOIN linkup_members b USING (session_id)
                   WHERE a.user_id = auth.uid() AND b.user_id = u.uid)
       OR EXISTS (SELECT 1 FROM linkup_invites i
                   WHERE i.to_id = auth.uid() AND i.from_id = u.uid)));
$$;

-- ─── Account deletion ────────────────────────────────────────────────────────
-- Removes everything a user owns in one transaction: it all goes, or none of
-- it does. Only the delete-account Edge Function (service_role) may call it.
CREATE OR REPLACE FUNCTION delete_user_data(uid UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'invalid_user'; END IF;
  DELETE FROM linkup_events      WHERE user_id = uid;
  DELETE FROM linkup_members     WHERE user_id = uid;
  DELETE FROM linkup_invites     WHERE from_id = uid OR to_id = uid;
  DELETE FROM linkup_sessions    WHERE host_id = uid;
  DELETE FROM friendships        WHERE requester_id = uid OR addressee_id = uid;
  DELETE FROM user_blocks        WHERE blocker_id = uid OR blocked_id = uid;
  DELETE FROM user_reports       WHERE reporter_id = uid OR reported_id = uid;
  DELETE FROM food_logs          WHERE user_id = uid;
  DELETE FROM workout_logs       WHERE user_id = uid;
  DELETE FROM recovery_logs      WHERE user_id = uid;
  DELETE FROM xp_logs            WHERE user_id = uid;
  DELETE FROM exercise_favorites WHERE user_id = uid;
  DELETE FROM weight_logs        WHERE user_id = uid;
  DELETE FROM workout_templates  WHERE user_id = uid;
  DELETE FROM custom_exercises   WHERE user_id = uid;
  DELETE FROM profiles           WHERE id = uid;
END $$;

REVOKE EXECUTE ON FUNCTION delete_user_data(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_user_data(UUID) TO service_role;

-- ─── Minimum age ─────────────────────────────────────────────────────────────
-- Matches LEGAL.minAge in constants/legal.ts. NOT VALID leaves existing rows
-- alone so this can run safely; check for any with:
--   SELECT id, age FROM profiles WHERE age < 13;
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_age_range;
ALTER TABLE profiles ADD  CONSTRAINT profiles_age_range
  CHECK (age IS NULL OR (age >= 13 AND age <= 120)) NOT VALID;

-- ─── Who can call what ───────────────────────────────────────────────────────

REVOKE EXECUTE ON FUNCTION is_blocked_pair(UUID, UUID), block_user(UUID), report_user(UUID, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION block_user(UUID), report_user(UUID, TEXT) TO authenticated;
-- is_blocked_pair is only used inside the functions above (they run as their owner)

REVOKE EXECUTE ON FUNCTION find_player(TEXT), send_friend_request(UUID), join_linkup(TEXT), player_cards(UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION find_player(TEXT), send_friend_request(UUID), join_linkup(TEXT), player_cards(UUID[]) TO authenticated;
