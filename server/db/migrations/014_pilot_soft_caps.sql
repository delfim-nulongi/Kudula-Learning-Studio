-- ============================================================================
-- Migration 014: Pilot Soft Caps (Limites Leves de Consumo para plan_tier = 'pilot')
-- Kudula Learning Studio — Multi-Tenant B2B
--
-- Safe, idempotent, zero impact on individual prepaid plans or paid B2B plans.
-- ============================================================================

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS pilot_limits JSONB NOT NULL DEFAULT '{
    "tutor_messages_per_user_daily": 25,
    "quizzes_per_user_daily": 3,
    "max_official_pdfs": 15,
    "max_pdf_size_mb": 20,
    "org_ai_questions_monthly": 500,
    "org_quizzes_monthly": 50
  }'::jsonb;

-- Lightweight per-organization pilot AI usage log for accurate daily per-user
-- and rolling 30-day org-wide soft cap enforcement.
CREATE TABLE IF NOT EXISTS public.pilot_usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  event_kind TEXT NOT NULL CHECK (event_kind IN ('tutor_question', 'quiz_generated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pilot_usage_events_org_kind_created
  ON public.pilot_usage_events (organization_id, event_kind, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pilot_usage_events_org_user_kind_created
  ON public.pilot_usage_events (organization_id, user_id, event_kind, created_at DESC);

ALTER TABLE public.pilot_usage_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'pilot_usage_events'
      AND policyname = 'pilot_usage_events_admin_read'
  ) THEN
    CREATE POLICY pilot_usage_events_admin_read
      ON public.pilot_usage_events
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.users u
          WHERE u.id = auth.uid()::text AND u.role = 'admin'
        )
      );
  END IF;
END $$;
