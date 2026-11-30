-- ─────────────────────────────────────────────────────────────────────────────
-- Redy — Database Schema
-- Paste this entire file into the Supabase SQL Editor and run it once.
-- Safe to re-run: all statements use CREATE TABLE IF NOT EXISTS.
-- ─────────────────────────────────────────────────────────────────────────────


-- ─── Profiles ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS profiles (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  username       TEXT,
  current_weight NUMERIC(5,2),
  goal_weight    NUMERIC(5,2),
  height_cm      NUMERIC(5,1),
  goal           TEXT,
  activity_level TEXT,
  unit_system    TEXT        DEFAULT 'imperial',
  created_at     TIMESTAMPTZ DEFAULT now()
);


-- ─── Food Logs ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS food_logs (
  id         UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID         REFERENCES profiles(id) ON DELETE CASCADE,
  food_name  TEXT         NOT NULL,
  calories   INTEGER      NOT NULL,
  protein    NUMERIC(6,1) NOT NULL,
  carbs      NUMERIC(6,1) NOT NULL,
  fat        NUMERIC(6,1) NOT NULL,
  meal_type  TEXT         NOT NULL,
  logged_at  TIMESTAMPTZ  DEFAULT now()
);


-- ─── Workout Templates ────────────────────────────────────────────────────────
-- Exercises are stored as a JSONB array directly on the template row.
-- Each element: { exercise_id, name, muscle, sort_order, prev_weight, prev_reps }

CREATE TABLE IF NOT EXISTS public.workout_templates (
  id                 UUID                     PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID,
  name               TEXT                     NOT NULL,
  exercises          JSONB                    DEFAULT '[]'::jsonb,
  estimated_duration INTEGER,
  last_performed     TIMESTAMP WITH TIME ZONE,
  created_at         TIMESTAMP WITH TIME ZONE DEFAULT now()
);


-- ─── Workout Logs ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS workout_logs (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        REFERENCES profiles(id) ON DELETE CASCADE,
  workout_name  TEXT        NOT NULL,
  duration      INTEGER,
  exercises     INTEGER,
  total_volume  NUMERIC(12,2),
  template_id   UUID        REFERENCES workout_templates(id) ON DELETE SET NULL,
  sets_detail   JSONB       DEFAULT '[]'::jsonb,
  logged_at     TIMESTAMPTZ DEFAULT now()
);

-- Run this if workout_logs already exists without sets_detail:
-- ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS sets_detail JSONB DEFAULT '[]'::jsonb;


-- ─── Recovery Logs ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS recovery_logs (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        REFERENCES profiles(id) ON DELETE CASCADE,
  sleep_hours   NUMERIC(4,1) NOT NULL,
  energy_level  INTEGER      NOT NULL,
  soreness      INTEGER      NOT NULL,
  mood          INTEGER      NOT NULL,
  score         NUMERIC(4,1) NOT NULL,
  logged_at     TIMESTAMPTZ  DEFAULT now()
);


-- ─── XP Logs ──────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS xp_logs (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        REFERENCES profiles(id) ON DELETE CASCADE,
  amount     INTEGER     NOT NULL,
  source     TEXT        NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);


-- ─── Exercise Favorites ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS exercise_favorites (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        REFERENCES profiles(id) ON DELETE CASCADE,
  exercise_id TEXT        NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, exercise_id)
);


-- ─── Custom Exercises ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.custom_exercises (
  id                   UUID                     PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID,
  name                 TEXT                     NOT NULL,
  primary_muscle_group TEXT,
  equipment_type       TEXT,
  notes                TEXT,
  created_at           TIMESTAMP WITH TIME ZONE DEFAULT now()
);


-- ─── Dev seed — placeholder user for local testing ────────────────────────────
-- Remove this block before going to production.

INSERT INTO profiles (id)
VALUES ('00000000-0000-0000-0000-000000000001')
ON CONFLICT (id) DO NOTHING;


-- ─── Row Level Security (enable once auth is wired up) ────────────────────────
-- Uncomment these lines when Supabase Auth is integrated.

-- ALTER TABLE profiles           ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE food_logs          ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE workout_logs       ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE recovery_logs      ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE xp_logs            ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE exercise_favorites ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE custom_exercises   ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE workout_templates  ENABLE ROW LEVEL SECURITY;
