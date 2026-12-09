-- Kudula Learning Studio — Migration 007: Persistent Onboarding State for All Profiles
-- Adds dedicated queryable columns (`onboarding_completed`, `onboarding_step`, `onboarding_data`)
-- to `public.users` and backfills existing rows from the legacy `onboarding` JSONB column.
-- Fully idempotent: safe to run repeatedly in Supabase SQL Editor or on server boot.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS onboarding_step INTEGER NOT NULL DEFAULT 1;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS onboarding_data JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Backfill existing users from the legacy `onboarding` JSONB column without discarding saved data
UPDATE public.users
SET
  onboarding_completed = CASE
    WHEN onboarding_completed = TRUE THEN TRUE
    WHEN COALESCE(onboarding->>'status', '') = 'completed' THEN TRUE
    ELSE FALSE
  END,
  onboarding_step = GREATEST(
    1,
    LEAST(
      5,
      CASE
        WHEN COALESCE(onboarding->>'currentStep', '') ~ '^[0-9]+$'
          THEN (onboarding->>'currentStep')::integer
        ELSE COALESCE(onboarding_step, 1)
      END
    )
  ),
  onboarding_data = CASE
    WHEN onboarding_data IS NULL OR onboarding_data = '{}'::jsonb THEN
      COALESCE(onboarding, '{}'::jsonb) || jsonb_build_object('profileType', profile_type)
    ELSE onboarding_data
  END
WHERE onboarding IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_users_onboarding_completed
  ON public.users (onboarding_completed);
