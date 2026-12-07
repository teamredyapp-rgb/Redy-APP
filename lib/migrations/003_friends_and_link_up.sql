-- ─────────────────────────────────────────────────────────────────────────────
-- Redy — Migration 003: Friends + Link Up (live partner workouts)
--
-- Run ONCE in the Supabase dashboard → SQL Editor → New query → Run.
-- Safe to re-run. Only adds columns, tables, policies and functions.
--
-- Privacy model
--   • Profiles stay private. Other people can only see a small "player card"
--     (display name, @handle, total XP) and only through the functions below:
--     an exact @handle / friend-code lookup, your friends, and people in a
--     Link Up with you. Nobody can list or browse all users.
--   • Link Up rows are visible only to the members of that session.
--   • Bonus XP is calculated by the database (claim_linkup_xp), once per
--     reward, so it can't be claimed twice.
-- ─────────────────────────────────────────────────────────────────────────────


-- ─── 1. Public identity: @handle + friend code ───────────────────────────────

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS handle      TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS friend_code TEXT;

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_handle_format;
ALTER TABLE profiles ADD  CONSTRAINT profiles_handle_format
  CHECK (handle IS NULL OR handle ~ '^[a-z0-9_.]{3,20}$');

CREATE UNIQUE INDEX IF NOT EXISTS profiles_handle_key      ON profiles (handle);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_friend_code_key ON profiles (friend_code);

-- 8-character code like "7F3A9C21" (hex: no O/0 or I/1 mix-ups)
-- SECURITY DEFINER so the uniqueness check sees every profile, not just your own
CREATE OR REPLACE FUNCTION gen_friend_code() RETURNS TEXT
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE c TEXT;
BEGIN
  LOOP
    c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM profiles WHERE friend_code = c);
  END LOOP;
  RETURN c;
END $$;

ALTER TABLE profiles ALTER COLUMN friend_code SET DEFAULT gen_friend_code();
UPDATE profiles SET friend_code = gen_friend_code() WHERE friend_code IS NULL;


-- ─── 2. Friendships ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS friendships (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  addressee_id UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status       TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (requester_id <> addressee_id)
);

-- One row per pair, whichever direction it was sent in
CREATE UNIQUE INDEX IF NOT EXISTS friendships_pair
  ON friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));

ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "see own friendships" ON friendships;
CREATE POLICY "see own friendships" ON friendships
  FOR SELECT TO authenticated
  USING (auth.uid() IN (requester_id, addressee_id));

DROP POLICY IF EXISTS "accept requests to me" ON friendships;
CREATE POLICY "accept requests to me" ON friendships
  FOR UPDATE TO authenticated
  USING (addressee_id = auth.uid())
  WITH CHECK (addressee_id = auth.uid() AND status = 'accepted');

DROP POLICY IF EXISTS "remove own friendships" ON friendships;
CREATE POLICY "remove own friendships" ON friendships
  FOR DELETE TO authenticated
  USING (auth.uid() IN (requester_id, addressee_id));
-- (No INSERT policy: requests go through send_friend_request below.)


-- ─── 3. Link Up tables ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS linkup_sessions (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  code       TEXT        NOT NULL,
  host_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plan       JSONB,      -- optional shared kit: { name, exercises: [...] }
  status     TEXT        NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'active', 'ended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  ended_at   TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS linkup_open_code ON linkup_sessions (code) WHERE status <> 'ended';

CREATE TABLE IF NOT EXISTS linkup_members (
  session_id  UUID          NOT NULL REFERENCES linkup_sessions(id) ON DELETE CASCADE,
  user_id     UUID          NOT NULL REFERENCES profiles(id)        ON DELETE CASCADE,
  joined_at   TIMESTAMPTZ   NOT NULL DEFAULT now(),
  sets_done   INTEGER       NOT NULL DEFAULT 0,
  volume      NUMERIC(12,2) NOT NULL DEFAULT 0,
  pr_count    INTEGER       NOT NULL DEFAULT 0,
  finished_at TIMESTAMPTZ,
  PRIMARY KEY (session_id, user_id)
);
CREATE INDEX IF NOT EXISTS linkup_members_user ON linkup_members (user_id, joined_at DESC);

CREATE TABLE IF NOT EXISTS linkup_events (
  id         BIGSERIAL   PRIMARY KEY,
  session_id UUID        NOT NULL REFERENCES linkup_sessions(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES profiles(id)        ON DELETE CASCADE,
  kind       TEXT        NOT NULL CHECK (kind IN ('set', 'pr', 'hype', 'finish')),
  payload    JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS linkup_events_session ON linkup_events (session_id, id);

CREATE TABLE IF NOT EXISTS linkup_invites (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID        NOT NULL REFERENCES linkup_sessions(id) ON DELETE CASCADE,
  from_id    UUID        NOT NULL REFERENCES profiles(id)        ON DELETE CASCADE,
  to_id      UUID        NOT NULL REFERENCES profiles(id)        ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, to_id)
);


-- ─── 4. Helpers (SECURITY DEFINER so policies don't recurse) ─────────────────

CREATE OR REPLACE FUNCTION is_linkup_member(sid UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM linkup_members WHERE session_id = sid AND user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION are_friends(a UUID, b UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM friendships
     WHERE status = 'accepted'
       AND LEAST(requester_id, addressee_id) = LEAST(a, b)
       AND GREATEST(requester_id, addressee_id) = GREATEST(a, b)
  );
$$;


-- ─── 5. Link Up security ─────────────────────────────────────────────────────

ALTER TABLE linkup_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE linkup_members  ENABLE ROW LEVEL SECURITY;
ALTER TABLE linkup_events   ENABLE ROW LEVEL SECURITY;
ALTER TABLE linkup_invites  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members see session" ON linkup_sessions;
CREATE POLICY "members see session" ON linkup_sessions
  FOR SELECT TO authenticated
  USING (is_linkup_member(id)
         OR EXISTS (SELECT 1 FROM linkup_invites i
                    WHERE i.session_id = linkup_sessions.id AND i.to_id = auth.uid()));

DROP POLICY IF EXISTS "host runs session" ON linkup_sessions;
CREATE POLICY "host runs session" ON linkup_sessions
  FOR UPDATE TO authenticated
  USING (host_id = auth.uid()) WITH CHECK (host_id = auth.uid());

DROP POLICY IF EXISTS "members see members" ON linkup_members;
CREATE POLICY "members see members" ON linkup_members
  FOR SELECT TO authenticated USING (is_linkup_member(session_id));

DROP POLICY IF EXISTS "update own member row" ON linkup_members;
CREATE POLICY "update own member row" ON linkup_members
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "leave session" ON linkup_members;
CREATE POLICY "leave session" ON linkup_members
  FOR DELETE TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "members see events" ON linkup_events;
CREATE POLICY "members see events" ON linkup_events
  FOR SELECT TO authenticated USING (is_linkup_member(session_id));

DROP POLICY IF EXISTS "members post events" ON linkup_events;
CREATE POLICY "members post events" ON linkup_events
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND is_linkup_member(session_id));

DROP POLICY IF EXISTS "see own invites" ON linkup_invites;
CREATE POLICY "see own invites" ON linkup_invites
  FOR SELECT TO authenticated USING (auth.uid() IN (from_id, to_id));

DROP POLICY IF EXISTS "invite friends" ON linkup_invites;
CREATE POLICY "invite friends" ON linkup_invites
  FOR INSERT TO authenticated
  WITH CHECK (from_id = auth.uid() AND is_linkup_member(session_id) AND are_friends(from_id, to_id));

DROP POLICY IF EXISTS "dismiss invites" ON linkup_invites;
CREATE POLICY "dismiss invites" ON linkup_invites
  FOR DELETE TO authenticated USING (auth.uid() IN (from_id, to_id));


-- ─── 6. Player cards (the only public view of a profile) ─────────────────────

CREATE OR REPLACE FUNCTION card_for(uid UUID)
RETURNS TABLE (id UUID, handle TEXT, display_name TEXT, total_xp BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.handle,
         COALESCE(NULLIF(trim(p.username), ''), p.handle, 'Athlete'),
         COALESCE((SELECT SUM(x.amount) FROM xp_logs x WHERE x.user_id = p.id), 0)::BIGINT
    FROM profiles p WHERE p.id = uid;
$$;
REVOKE EXECUTE ON FUNCTION card_for(UUID) FROM PUBLIC, anon, authenticated;

-- Exact @handle or friend-code lookup (no browsing)
CREATE OR REPLACE FUNCTION find_player(q TEXT)
RETURNS TABLE (id UUID, handle TEXT, display_name TEXT, total_xp BIGINT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE target UUID; clean TEXT := lower(trim(both ' ' from ltrim(trim(q), '@')));
BEGIN
  IF auth.uid() IS NULL OR length(clean) < 3 THEN RETURN; END IF;
  SELECT p.id INTO target FROM profiles p
   WHERE p.handle = clean OR p.friend_code = upper(clean)
   LIMIT 1;
  IF target IS NULL OR target = auth.uid() THEN RETURN; END IF;
  RETURN QUERY SELECT * FROM card_for(target);
END $$;

-- Cards for people you're connected to (friends, requests, Link Up partners)
CREATE OR REPLACE FUNCTION player_cards(ids UUID[])
RETURNS TABLE (id UUID, handle TEXT, display_name TEXT, total_xp BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.* FROM unnest(ids) AS u(uid)
  CROSS JOIN LATERAL card_for(u.uid) c
  WHERE u.uid = auth.uid()
     OR EXISTS (SELECT 1 FROM friendships f
                 WHERE (f.requester_id = auth.uid() AND f.addressee_id = u.uid)
                    OR (f.addressee_id = auth.uid() AND f.requester_id = u.uid))
     OR EXISTS (SELECT 1 FROM linkup_members a JOIN linkup_members b USING (session_id)
                 WHERE a.user_id = auth.uid() AND b.user_id = u.uid)
     OR EXISTS (SELECT 1 FROM linkup_invites i
                 WHERE i.to_id = auth.uid() AND i.from_id = u.uid);
$$;


-- ─── 7. Friends functions ────────────────────────────────────────────────────

-- Sends a request, or accepts theirs if they already asked you.
-- Returns 'requested' | 'accepted' | 'already_friends' | 'already_requested'
CREATE OR REPLACE FUNCTION send_friend_request(target UUID) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me UUID := auth.uid(); fr friendships%ROWTYPE;
BEGIN
  IF me IS NULL OR target IS NULL OR target = me THEN RAISE EXCEPTION 'invalid_target'; END IF;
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

-- Everyone you're connected to, with a little activity for the list
CREATE OR REPLACE FUNCTION my_friends()
RETURNS TABLE (
  friendship_id UUID, status TEXT, incoming BOOLEAN,
  id UUID, handle TEXT, display_name TEXT, total_xp BIGINT,
  workouts_this_week INTEGER, last_workout_at TIMESTAMPTZ
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT f.id, f.status, (f.addressee_id = auth.uid()),
         c.id, c.handle, c.display_name, c.total_xp,
         (SELECT COUNT(*)::INTEGER FROM workout_logs w
           WHERE w.user_id = c.id AND w.logged_at >= date_trunc('week', now())),
         (SELECT MAX(w.logged_at) FROM workout_logs w WHERE w.user_id = c.id)
    FROM friendships f
    CROSS JOIN LATERAL card_for(CASE WHEN f.requester_id = auth.uid() THEN f.addressee_id ELSE f.requester_id END) c
   WHERE auth.uid() IN (f.requester_id, f.addressee_id)
   ORDER BY f.status DESC, c.display_name;
$$;


-- ─── 8. Link Up functions ────────────────────────────────────────────────────

-- Start a session; returns it with a fresh 6-digit code.
CREATE OR REPLACE FUNCTION create_linkup(p_plan JSONB DEFAULT NULL) RETURNS linkup_sessions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me UUID := auth.uid(); new_code TEXT; s linkup_sessions;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  INSERT INTO profiles (id) VALUES (me) ON CONFLICT (id) DO NOTHING;

  -- Retire abandoned sessions so their codes can be reused
  UPDATE linkup_sessions SET status = 'ended', ended_at = now()
   WHERE status <> 'ended' AND created_at < now() - interval '12 hours';

  LOOP
    new_code := lpad((floor(random() * 1000000))::INT::TEXT, 6, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM linkup_sessions WHERE code = new_code AND status <> 'ended');
  END LOOP;

  INSERT INTO linkup_sessions (code, host_id, plan) VALUES (new_code, me, p_plan) RETURNING * INTO s;
  INSERT INTO linkup_members (session_id, user_id) VALUES (s.id, me);
  RETURN s;
END $$;

-- Join by code (max 6 people). Returns the session id.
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
  SELECT COUNT(*) INTO n FROM linkup_members WHERE session_id = sid;
  IF n >= 6 THEN RAISE EXCEPTION 'full'; END IF;

  INSERT INTO linkup_members (session_id, user_id) VALUES (sid, me);
  DELETE FROM linkup_invites WHERE session_id = sid AND to_id = me;
  RETURN sid;
END $$;

-- Awards this user's Link Up bonus XP. Safe to call any number of times:
-- each reward is written once (keyed by xp_logs.source).
--   +150  Showed up together  (you and at least one partner logged sets)
--   +50   per PR you hit       (up to 5)
--   +100  Double PR            (you AND a partner both hit a PR)
--   +75   Full squad           (3+ people, everyone finished)
CREATE OR REPLACE FUNCTION claim_linkup_xp(sid UUID) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me UUID := auth.uid(); mine linkup_members; partners INT; partner_prs INT;
  total_members INT; finished_members INT; awarded INT := 0; src TEXT;
BEGIN
  SELECT * INTO mine FROM linkup_members WHERE session_id = sid AND user_id = me;
  IF NOT FOUND OR mine.finished_at IS NULL OR mine.sets_done = 0 THEN RETURN 0; END IF;

  SELECT COUNT(*) FILTER (WHERE user_id <> me AND sets_done > 0),
         COUNT(*) FILTER (WHERE user_id <> me AND pr_count > 0),
         COUNT(*),
         COUNT(*) FILTER (WHERE finished_at IS NOT NULL AND sets_done > 0)
    INTO partners, partner_prs, total_members, finished_members
    FROM linkup_members WHERE session_id = sid;

  IF partners = 0 THEN RETURN 0; END IF;  -- a Link Up needs a partner

  src := 'linkup:' || sid || ':together';
  IF NOT EXISTS (SELECT 1 FROM xp_logs WHERE user_id = me AND source = src) THEN
    INSERT INTO xp_logs (user_id, amount, source) VALUES (me, 150, src); awarded := awarded + 150;
  END IF;

  IF mine.pr_count > 0 THEN
    src := 'linkup:' || sid || ':prs';
    IF NOT EXISTS (SELECT 1 FROM xp_logs WHERE user_id = me AND source = src) THEN
      INSERT INTO xp_logs (user_id, amount, source) VALUES (me, 50 * LEAST(mine.pr_count, 5), src);
      awarded := awarded + 50 * LEAST(mine.pr_count, 5);
    END IF;
  END IF;

  IF mine.pr_count > 0 AND partner_prs > 0 THEN
    src := 'linkup:' || sid || ':double_pr';
    IF NOT EXISTS (SELECT 1 FROM xp_logs WHERE user_id = me AND source = src) THEN
      INSERT INTO xp_logs (user_id, amount, source) VALUES (me, 100, src); awarded := awarded + 100;
    END IF;
  END IF;

  IF total_members >= 3 AND finished_members = total_members THEN
    src := 'linkup:' || sid || ':full_squad';
    IF NOT EXISTS (SELECT 1 FROM xp_logs WHERE user_id = me AND source = src) THEN
      INSERT INTO xp_logs (user_id, amount, source) VALUES (me, 75, src); awarded := awarded + 75;
    END IF;
  END IF;

  -- Everyone's done → close the session
  IF finished_members = total_members THEN
    UPDATE linkup_sessions SET status = 'ended', ended_at = COALESCE(ended_at, now()) WHERE id = sid;
  END IF;

  RETURN awarded;
END $$;

-- Catch-up: rewards that unlocked after you left (a partner PR'd later, etc.)
CREATE OR REPLACE FUNCTION claim_recent_linkup_xp() RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r RECORD; total INT := 0;
BEGIN
  FOR r IN SELECT session_id FROM linkup_members
            WHERE user_id = auth.uid() AND finished_at IS NOT NULL
              AND finished_at > now() - interval '3 days'
  LOOP
    total := total + claim_linkup_xp(r.session_id);
  END LOOP;
  RETURN total;
END $$;


-- ─── 9. Who can call what ────────────────────────────────────────────────────

REVOKE EXECUTE ON FUNCTION find_player(TEXT), player_cards(UUID[]), send_friend_request(UUID),
  my_friends(), create_linkup(JSONB), join_linkup(TEXT), claim_linkup_xp(UUID),
  claim_recent_linkup_xp(), is_linkup_member(UUID), are_friends(UUID, UUID), gen_friend_code()
  FROM PUBLIC, anon;
-- gen_friend_code() is the column default, so signed-in users need it when their profile is created
GRANT EXECUTE ON FUNCTION gen_friend_code() TO authenticated;
GRANT EXECUTE ON FUNCTION find_player(TEXT), player_cards(UUID[]), send_friend_request(UUID),
  my_friends(), create_linkup(JSONB), join_linkup(TEXT), claim_linkup_xp(UUID),
  claim_recent_linkup_xp(), is_linkup_member(UUID), are_friends(UUID, UUID)
  TO authenticated;


-- ─── 10. Live updates ────────────────────────────────────────────────────────

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['linkup_sessions', 'linkup_members', 'linkup_events', 'linkup_invites'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
