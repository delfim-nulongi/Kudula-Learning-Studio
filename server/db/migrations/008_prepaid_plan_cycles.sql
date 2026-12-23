-- ============================================================================
-- Kudula Learning Studio — Migration 008: Prepaid Plan Cycles (Zero Debt)
--
-- Implements strict prepaid access passes (30 days / 7 days Exam Mode) with:
--   - plan_tier: 'free' | 'exam_mode' | 'academic' | 'pro' | 'premium'
--   - plan_started_at: timestamp when the current prepaid cycle started
--   - plan_expires_at: timestamp when the prepaid pass expires (NULL for free/unlimited)
--   - auto_renew: always FALSE by default (no recurring debt or unpaid invoices)
--   - last_paid_plan_tier / last_plan_expired_at: tracks prior expired pass so UI can
--     offer "Reativar Plano" while preserving 100% of user documents, chats, and history
--   - Automatic expiration SQL functions:
--       1. public.revert_expired_prepaid_plans() -> batch-safe silent downgrade to 'free'
--       2. public.enforce_user_prepaid_plan_expiry(p_user_id TEXT) -> per-user check on
--          login, session hydration, or paid feature access
--
-- Fully idempotent & Supabase PostgreSQL + RLS compatible.
-- Does NOT remove or alter any general_education enums, columns, or existing rows.
-- ============================================================================

-- 1. Add prepaid cycle columns to public.users
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS plan_tier VARCHAR(32) NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS plan_started_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS plan_expires_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_paid_plan_tier VARCHAR(32) NULL,
  ADD COLUMN IF NOT EXISTS last_plan_expired_at TIMESTAMPTZ NULL;

-- 2. Add matching prepaid cycle columns to public.user_subscriptions
ALTER TABLE public.user_subscriptions
  ADD COLUMN IF NOT EXISTS plan_tier VARCHAR(32) NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS plan_started_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS plan_expires_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_unlimited BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_paid_plan_tier VARCHAR(32) NULL,
  ADD COLUMN IF NOT EXISTS last_plan_expired_at TIMESTAMPTZ NULL;

-- 3. Enforce valid prepaid plan_tier values (idempotent constraints)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_plan_tier_valid'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_plan_tier_valid
      CHECK (plan_tier IN ('free', 'exam_mode', 'academic', 'pro', 'premium'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_subscriptions_plan_tier_valid'
  ) THEN
    ALTER TABLE public.user_subscriptions
      ADD CONSTRAINT user_subscriptions_plan_tier_valid
      CHECK (plan_tier IN ('free', 'exam_mode', 'academic', 'pro', 'premium'));
  END IF;
END
$$;

-- 4. Backfill existing records non-destructively (preserve active paid users & unlimited grants)
UPDATE public.users
SET
  plan_tier = CASE COALESCE(plan_code, 'free')
    WHEN 'exam_pass_7d' THEN 'exam_mode'
    WHEN 'pass_7d' THEN 'exam_mode'
    WHEN 'essential' THEN 'academic'
    WHEN 'pro' THEN 'pro'
    WHEN 'premium' THEN 'premium'
    ELSE 'free'
  END,
  auto_renew = FALSE
WHERE plan_tier = 'free'
  AND COALESCE(plan_code, 'free') <> 'free';

UPDATE public.user_subscriptions
SET
  plan_tier = CASE COALESCE(plan_code, 'free')
    WHEN 'exam_pass_7d' THEN 'exam_mode'
    WHEN 'pass_7d' THEN 'exam_mode'
    WHEN 'essential' THEN 'academic'
    WHEN 'pro' THEN 'pro'
    WHEN 'premium' THEN 'premium'
    ELSE 'free'
  END,
  plan_started_at = COALESCE(plan_started_at, started_at),
  plan_expires_at = COALESCE(plan_expires_at, expires_at),
  auto_renew = FALSE;

-- 5. Partial indexes for fast expiration lookups
CREATE INDEX IF NOT EXISTS idx_users_prepaid_plan_expiry
  ON public.users (plan_expires_at)
  WHERE plan_tier <> 'free' AND plan_expires_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_prepaid_expiry
  ON public.user_subscriptions (plan_expires_at)
  WHERE plan_tier <> 'free' AND COALESCE(is_unlimited, FALSE) = FALSE AND plan_expires_at IS NOT NULL;

-- 6. Harden client-side immutability trigger on public.users (block client tampering with prepaid fields)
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
    IF NEW.plan_tier IS DISTINCT FROM OLD.plan_tier THEN
      RAISE EXCEPTION 'plan_tier cannot be modified by client';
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
    IF NEW.auto_renew IS DISTINCT FROM OLD.auto_renew THEN
      RAISE EXCEPTION 'auto_renew cannot be modified by client';
    END IF;
    IF NEW.last_paid_plan_tier IS DISTINCT FROM OLD.last_paid_plan_tier THEN
      RAISE EXCEPTION 'last_paid_plan_tier cannot be modified by client';
    END IF;
    IF NEW.last_plan_expired_at IS DISTINCT FROM OLD.last_plan_expired_at THEN
      RAISE EXCEPTION 'last_plan_expired_at cannot be modified by client';
    END IF;
    IF OLD.welcome_card_seen = TRUE AND NEW.welcome_card_seen = FALSE THEN
      RAISE EXCEPTION 'welcome_card_seen cannot be reverted to false';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 7. Read-only SELECT grant for authenticated users on the new prepaid columns
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT (plan_tier, auto_renew, last_paid_plan_tier, last_plan_expired_at)
      ON public.users TO authenticated;
  END IF;
END
$$;

-- 8. Automatic Zero-Debt Downgrade Function (Batch / Scheduled / pg_cron compatible)
-- Silently reverts every expired prepaid account back to 'free' without creating debt
-- or touching any uploaded PDFs, Tutor Kudu chats, or mock exam history.
CREATE OR REPLACE FUNCTION public.revert_expired_prepaid_plans()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_downgraded_count INTEGER := 0;
BEGIN
  WITH expired_targets AS (
    SELECT
      u.id AS user_id,
      COALESCE(NULLIF(s.plan_tier, 'free'), NULLIF(u.plan_tier, 'free'), 'academic') AS prev_tier,
      COALESCE(s.plan_expires_at, s.expires_at, u.plan_expires_at) AS expired_at_ts
    FROM public.users u
    LEFT JOIN public.user_subscriptions s ON s.user_id = u.id
    WHERE COALESCE(s.is_unlimited, FALSE) = FALSE
      AND (
        COALESCE(s.plan_tier, u.plan_tier, 'free') <> 'free'
        OR COALESCE(s.plan_code, u.plan_code, 'free') <> 'free'
      )
      AND COALESCE(s.plan_expires_at, s.expires_at, u.plan_expires_at) IS NOT NULL
      AND NOW() > COALESCE(s.plan_expires_at, s.expires_at, u.plan_expires_at)
  ),
  updated_users AS (
    UPDATE public.users u
    SET
      plan_tier = 'free',
      plan_code = 'free',
      plan_status = 'free',
      auto_renew = FALSE,
      last_paid_plan_tier = et.prev_tier,
      last_plan_expired_at = et.expired_at_ts,
      plan_started_at = NULL,
      plan_expires_at = NULL,
      updated_at = NOW()
    FROM expired_targets et
    WHERE u.id = et.user_id
    RETURNING u.id
  ),
  updated_subs AS (
    UPDATE public.user_subscriptions s
    SET
      plan_tier = 'free',
      plan_code = 'free',
      status = 'free',
      auto_renew = FALSE,
      last_paid_plan_tier = et.prev_tier,
      last_plan_expired_at = et.expired_at_ts,
      plan_started_at = NULL,
      plan_expires_at = NULL,
      expires_at = NULL,
      updated_at = NOW()
    FROM expired_targets et
    WHERE s.user_id = et.user_id
    RETURNING s.user_id
  )
  SELECT COUNT(*) INTO v_downgraded_count FROM updated_users;

  RETURN v_downgraded_count;
END;
$$;

-- 9. Per-User Automatic Expiration Check Function (called on login, session restore, or paid feature access)
CREATE OR REPLACE FUNCTION public.enforce_user_prepaid_plan_expiry(p_user_id TEXT)
RETURNS TABLE (
  plan_tier VARCHAR(32),
  plan_code VARCHAR(32),
  plan_status VARCHAR(32),
  plan_started_at TIMESTAMPTZ,
  plan_expires_at TIMESTAMPTZ,
  auto_renew BOOLEAN,
  is_unlimited BOOLEAN,
  last_paid_plan_tier VARCHAR(32),
  last_plan_expired_at TIMESTAMPTZ,
  downgraded_now BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_tier VARCHAR(32);
  v_plan_code VARCHAR(32);
  v_plan_status VARCHAR(32);
  v_started_at TIMESTAMPTZ;
  v_expires_at TIMESTAMPTZ;
  v_is_unlimited BOOLEAN := FALSE;
  v_last_paid_tier VARCHAR(32);
  v_last_expired_at TIMESTAMPTZ;
  v_downgraded BOOLEAN := FALSE;
BEGIN
  SELECT
    COALESCE(s.plan_tier, u.plan_tier, 'free'),
    COALESCE(s.plan_code, u.plan_code, 'free'),
    COALESCE(s.status, u.plan_status, 'free'),
    COALESCE(s.plan_started_at, s.started_at, u.plan_started_at),
    CASE
      WHEN s.user_id IS NOT NULL THEN COALESCE(s.plan_expires_at, s.expires_at)
      ELSE u.plan_expires_at
    END,
    COALESCE(s.is_unlimited, FALSE),
    COALESCE(s.last_paid_plan_tier, u.last_paid_plan_tier),
    COALESCE(s.last_plan_expired_at, u.last_plan_expired_at)
  INTO
    v_plan_tier,
    v_plan_code,
    v_plan_status,
    v_started_at,
    v_expires_at,
    v_is_unlimited,
    v_last_paid_tier,
    v_last_expired_at
  FROM public.users u
  LEFT JOIN public.user_subscriptions s ON s.user_id = u.id
  WHERE u.id = p_user_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Unlimited / lifetime admin grants NEVER expire
  IF v_is_unlimited AND v_plan_status = 'active' AND v_plan_code <> 'free' THEN
    RETURN QUERY SELECT
      v_plan_tier,
      v_plan_code,
      v_plan_status,
      v_started_at,
      NULL::TIMESTAMPTZ,
      FALSE,
      TRUE,
      v_last_paid_tier,
      v_last_expired_at,
      FALSE;
    RETURN;
  END IF;

  -- Silent Zero-Debt Automatic Downgrade when NOW() > plan_expires_at
  IF (v_plan_tier <> 'free' OR v_plan_code <> 'free')
     AND v_expires_at IS NOT NULL
     AND NOW() > v_expires_at THEN
    v_last_paid_tier := COALESCE(NULLIF(v_plan_tier, 'free'), v_last_paid_tier, 'academic');
    v_last_expired_at := v_expires_at;
    v_plan_tier := 'free';
    v_plan_code := 'free';
    v_plan_status := 'free';
    v_started_at := NULL;
    v_expires_at := NULL;
    v_downgraded := TRUE;

    UPDATE public.users
    SET
      plan_tier = 'free',
      plan_code = 'free',
      plan_status = 'free',
      auto_renew = FALSE,
      last_paid_plan_tier = v_last_paid_tier,
      last_plan_expired_at = v_last_expired_at,
      plan_started_at = NULL,
      plan_expires_at = NULL,
      updated_at = NOW()
    WHERE id = p_user_id;

    UPDATE public.user_subscriptions
    SET
      plan_tier = 'free',
      plan_code = 'free',
      status = 'free',
      auto_renew = FALSE,
      last_paid_plan_tier = v_last_paid_tier,
      last_plan_expired_at = v_last_expired_at,
      plan_started_at = NULL,
      plan_expires_at = NULL,
      expires_at = NULL,
      updated_at = NOW()
    WHERE user_id = p_user_id;
  END IF;

  RETURN QUERY SELECT
    v_plan_tier,
    v_plan_code,
    v_plan_status,
    v_started_at,
    v_expires_at,
    FALSE,
    FALSE,
    v_last_paid_tier,
    v_last_expired_at,
    v_downgraded;
END;
$$;

-- Restrict execution of SECURITY DEFINER downgrade routines strictly to backend/service roles
REVOKE ALL ON FUNCTION public.revert_expired_prepaid_plans() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enforce_user_prepaid_plan_expiry(TEXT) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.revert_expired_prepaid_plans() TO service_role;
    GRANT EXECUTE ON FUNCTION public.enforce_user_prepaid_plan_expiry(TEXT) TO service_role;
  END IF;
END
$$;
