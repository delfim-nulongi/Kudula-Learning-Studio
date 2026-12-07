-- ============================================================================
-- Kudula Learning Studio — Migration 005: Admin Console & User Subscriptions
-- Creates public.user_subscriptions with strict RLS, indexes, and idempotent
-- backfill from public.users so Admin Console metrics, payment approvals, and
-- ambassador/teacher subscription grants share a single canonical source of truth.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.user_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  plan_code VARCHAR(32) NOT NULL DEFAULT 'free',
  status VARCHAR(32) NOT NULL DEFAULT 'free',
  source VARCHAR(32) NOT NULL DEFAULT 'multicaixa_express',
  amount_kz INTEGER NOT NULL DEFAULT 0,
  payment_proof_id TEXT NULL REFERENCES public.payment_proofs(id) ON DELETE SET NULL,
  granted_by TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  grant_note TEXT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_status_expires
  ON public.user_subscriptions(status, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_plan_code
  ON public.user_subscriptions(plan_code, status);

CREATE INDEX IF NOT EXISTS idx_users_role_created_at
  ON public.users(role, created_at DESC);

ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'user_subscriptions'
      AND policyname = 'user_subscriptions_select_own'
  ) THEN
    CREATE POLICY user_subscriptions_select_own
      ON public.user_subscriptions
      FOR SELECT
      TO authenticated
      USING (auth.uid()::text = user_id);
  END IF;
END $$;

-- Idempotent backfill: ensure any existing paid/provisional user in public.users
-- has a matching row in public.user_subscriptions.
INSERT INTO public.user_subscriptions (
  id,
  user_id,
  plan_code,
  status,
  source,
  amount_kz,
  started_at,
  expires_at,
  created_at,
  updated_at
)
SELECT
  'sub_' || u.id,
  u.id,
  COALESCE(u.plan_code, 'free'),
  COALESCE(u.plan_status, 'free'),
  'multicaixa_express',
  CASE COALESCE(u.plan_code, 'free')
    WHEN 'exam_pass_7d' THEN 1500
    WHEN 'essential' THEN 5000
    WHEN 'pro' THEN 10000
    WHEN 'premium' THEN 14900
    ELSE 0
  END,
  COALESCE(u.plan_started_at, u.created_at, NOW()),
  u.plan_expires_at,
  COALESCE(u.plan_started_at, u.created_at, NOW()),
  NOW()
FROM public.users u
WHERE COALESCE(u.plan_code, 'free') <> 'free'
ON CONFLICT (user_id) DO NOTHING;
