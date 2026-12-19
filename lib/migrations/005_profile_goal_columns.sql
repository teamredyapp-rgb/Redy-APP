-- ─────────────────────────────────────────────────────────────────────────────
-- Redy: Migration 005, profile columns the app already saves
--
-- Run ONCE in the Supabase dashboard → SQL Editor → New query → Run.
-- Safe to re-run. Only adds three columns; nothing is deleted.
--
-- schema.sql lists these inside CREATE TABLE IF NOT EXISTS, which does nothing
-- on a database whose profiles table already existed. Without them the profile
-- save at the end of onboarding fails, so the account gets no profile row.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS height_cm      NUMERIC(5,1);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS goal           TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS activity_level TEXT;
