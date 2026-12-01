-- ─────────────────────────────────────────────────────────────────────────────
-- Redy — Migration 001: lock down the database + add missing profile columns
--
-- Run this ONCE in the Supabase dashboard → SQL Editor → New query → Run.
-- Safe to re-run.
--
-- Why: the app ships with the public "anon" key. Without Row Level Security
-- (RLS), anyone holding that key can read, change or delete EVERY user's data.
-- These policies make each signed-in user able to see and change only their
-- own rows.
-- ─────────────────────────────────────────────────────────────────────────────


-- ─── 1. Columns the onboarding screen saves but the original schema lacked ───

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS age      INTEGER;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS gender   TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS body_fat NUMERIC(4,1);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS unit_system TEXT DEFAULT 'imperial';

ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS total_volume NUMERIC(12,2);
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS template_id  UUID;
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS sets_detail  JSONB DEFAULT '[]'::jsonb;


-- ─── 2. Move data from the old shared test user to the real account ─────────
-- Old test user: 00000000-0000-0000-0000-000000000001
-- Real account:  d156a0fe-e5e6-4dcb-82cc-c94602e0aac8

UPDATE food_logs         SET user_id = 'd156a0fe-e5e6-4dcb-82cc-c94602e0aac8' WHERE user_id = '00000000-0000-0000-0000-000000000001';
UPDATE workout_logs      SET user_id = 'd156a0fe-e5e6-4dcb-82cc-c94602e0aac8' WHERE user_id = '00000000-0000-0000-0000-000000000001';
UPDATE recovery_logs     SET user_id = 'd156a0fe-e5e6-4dcb-82cc-c94602e0aac8' WHERE user_id = '00000000-0000-0000-0000-000000000001';
UPDATE xp_logs           SET user_id = 'd156a0fe-e5e6-4dcb-82cc-c94602e0aac8' WHERE user_id = '00000000-0000-0000-0000-000000000001';
UPDATE workout_templates SET user_id = 'd156a0fe-e5e6-4dcb-82cc-c94602e0aac8' WHERE user_id = '00000000-0000-0000-0000-000000000001';
UPDATE custom_exercises  SET user_id = 'd156a0fe-e5e6-4dcb-82cc-c94602e0aac8' WHERE user_id = '00000000-0000-0000-0000-000000000001';

-- Favorites: skip any the real account already has (each exercise can only be favorited once)
DELETE FROM exercise_favorites old
 WHERE old.user_id = '00000000-0000-0000-0000-000000000001'
   AND EXISTS (SELECT 1 FROM exercise_favorites mine
                WHERE mine.user_id = 'd156a0fe-e5e6-4dcb-82cc-c94602e0aac8'
                  AND mine.exercise_id = old.exercise_id);
UPDATE exercise_favorites SET user_id = 'd156a0fe-e5e6-4dcb-82cc-c94602e0aac8' WHERE user_id = '00000000-0000-0000-0000-000000000001';

-- The test user now owns nothing, so it can be removed
DELETE FROM profiles WHERE id = '00000000-0000-0000-0000-000000000001';


-- ─── 3. Turn on Row Level Security ───────────────────────────────────────────

ALTER TABLE profiles           ENABLE ROW LEVEL SECURITY;
ALTER TABLE food_logs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_logs       ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_templates  ENABLE ROW LEVEL SECURITY;
ALTER TABLE recovery_logs      ENABLE ROW LEVEL SECURITY;
ALTER TABLE xp_logs            ENABLE ROW LEVEL SECURITY;
ALTER TABLE exercise_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE custom_exercises   ENABLE ROW LEVEL SECURITY;


-- ─── 4. "Only your own rows" policies ────────────────────────────────────────

DROP POLICY IF EXISTS "own profile" ON profiles;
CREATE POLICY "own profile" ON profiles
  FOR ALL TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'food_logs', 'workout_logs', 'workout_templates', 'recovery_logs',
    'xp_logs', 'exercise_favorites', 'custom_exercises'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "own rows" ON %I', t);
    EXECUTE format(
      'CREATE POLICY "own rows" ON %I FOR ALL TO authenticated
         USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())', t);
  END LOOP;
END $$;
