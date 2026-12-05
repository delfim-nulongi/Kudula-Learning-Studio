-- Kudula Migration 004: Local Monetization (7-Day Exam Pass + Multicaixa Express Payment Proofs)
-- Fully idempotent & Supabase PostgreSQL + RLS compatible.

-- 1. Extend public.users with authoritative subscription & admin fields
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS plan_code VARCHAR(32) NOT NULL DEFAULT 'free';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS plan_status VARCHAR(32) NOT NULL DEFAULT 'free';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS plan_started_at TIMESTAMPTZ NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS plan_expires_at TIMESTAMPTZ NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_plan_code_valid'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_plan_code_valid
      CHECK (plan_code IN ('free', 'exam_pass_7d', 'essential', 'pro', 'premium'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_plan_status_valid'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_plan_status_valid
      CHECK (plan_status IN ('free', 'pending_verification', 'active', 'expired', 'rejected'));
  END IF;
END
$$;

-- 2. Payment Proofs table (Multicaixa Express receipts with 24h trust liberation)
CREATE TABLE IF NOT EXISTS public.payment_proofs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_id VARCHAR(32) NOT NULL CHECK (plan_id IN ('exam_pass_7d', 'essential', 'pro', 'premium')),
  amount_kz INTEGER NOT NULL CHECK (amount_kz > 0),
  reference_code VARCHAR(24) NOT NULL UNIQUE,
  proof_url TEXT NOT NULL,
  proof_mime_type VARCHAR(64) NOT NULL DEFAULT 'application/pdf',
  proof_filename VARCHAR(255) NOT NULL DEFAULT 'comprovativo.pdf',
  payer_phone VARCHAR(32) NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'approved', 'rejected')),
  reviewed_by TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ NULL,
  rejection_reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payment_proofs_user_created
  ON public.payment_proofs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_proofs_status_created
  ON public.payment_proofs (status, created_at DESC);

-- 3. Authoritative margin-protection usage metering table
CREATE TABLE IF NOT EXISTS public.billing_usage_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type VARCHAR(48) NOT NULL CHECK (
    event_type IN (
      'document_upload',
      'exam_solve',
      'exam_material',
      'voice_seconds',
      'tutor_message'
    )
  ),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  plan_code VARCHAR(32) NOT NULL DEFAULT 'free',
  reference_id TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_billing_usage_user_type_created
  ON public.billing_usage_events (user_id, event_type, created_at DESC);

-- 4. Strengthen client-side immutability trigger on public.users (prevent self-upgrade or admin escalation)
CREATE OR REPLACE FUNCTION public.kudula_guard_member_pass_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    IF NEW.member_number IS DISTINCT FROM OLD.member_number THEN
      RAISE EXCEPTION 'member_number cannot be modified by client';
    END IF;
    IF NEW.referral_code IS DISTINCT FROM OLD.referral_code THEN
      RAISE EXCEPTION 'referral_code cannot be modified by client';
    END IF;
    IF NEW.referred_by IS DISTINCT FROM OLD.referred_by THEN
      RAISE EXCEPTION 'referred_by cannot be modified by client';
    END IF;
    IF NEW.referrals_count IS DISTINCT FROM OLD.referrals_count THEN
      RAISE EXCEPTION 'referrals_count cannot be modified by client';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'role cannot be modified by client';
    END IF;
    IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
      RAISE EXCEPTION 'is_admin cannot be modified by client';
    END IF;
    IF NEW.plan_code IS DISTINCT FROM OLD.plan_code THEN
      RAISE EXCEPTION 'plan_code cannot be modified by client';
    END IF;
    IF NEW.plan_status IS DISTINCT FROM OLD.plan_status THEN
      RAISE EXCEPTION 'plan_status cannot be modified by client';
    END IF;
    IF NEW.plan_started_at IS DISTINCT FROM OLD.plan_started_at THEN
      RAISE EXCEPTION 'plan_started_at cannot be modified by client';
    END IF;
    IF NEW.plan_expires_at IS DISTINCT FROM OLD.plan_expires_at THEN
      RAISE EXCEPTION 'plan_expires_at cannot be modified by client';
    END IF;
    IF OLD.welcome_card_seen = TRUE AND NEW.welcome_card_seen = FALSE THEN
      RAISE EXCEPTION 'welcome_card_seen cannot be reverted to false';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 5. Row Level Security (RLS) on payment_proofs & billing_usage_events
ALTER TABLE public.payment_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_usage_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT (plan_code, plan_status, plan_started_at, plan_expires_at, is_admin)
      ON public.users TO authenticated;
    GRANT SELECT ON public.payment_proofs TO authenticated;
    GRANT SELECT ON public.billing_usage_events TO authenticated;

    IF EXISTS (
      SELECT 1 FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'auth' AND p.proname = 'uid'
    ) THEN
      DROP POLICY IF EXISTS payment_proofs_select_own ON public.payment_proofs;
      CREATE POLICY payment_proofs_select_own
        ON public.payment_proofs
        FOR SELECT
        TO authenticated
        USING (auth.uid()::text = user_id);

      DROP POLICY IF EXISTS billing_usage_select_own ON public.billing_usage_events;
      CREATE POLICY billing_usage_select_own
        ON public.billing_usage_events
        FOR SELECT
        TO authenticated
        USING (auth.uid()::text = user_id);
    END IF;
  END IF;
END
$$;
