-- ============================================================================
-- Kudula Learning Studio — Migration 006: Unlimited Plans & Admin Audit Logs
--
-- 1. Adds `is_unlimited` flag to `public.user_subscriptions` (idempotent) so
--    administrators and strategic ambassadors can hold lifetime/unlimited plans
--    with `expires_at IS NULL`.
-- 2. Creates immutable `public.admin_audit_logs` table with strict RLS and
--    indexes to record every administrative subscription grant, extension, or
--    revocation.
-- ============================================================================

ALTER TABLE public.user_subscriptions
  ADD COLUMN IF NOT EXISTS is_unlimited BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_unlimited
  ON public.user_subscriptions(is_unlimited)
  WHERE is_unlimited = TRUE;

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id TEXT PRIMARY KEY,
  admin_user_id TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  target_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action VARCHAR(32) NOT NULL,
  plan_code VARCHAR(32) NOT NULL,
  duration_label VARCHAR(48) NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_target_created
  ON public.admin_audit_logs(target_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_admin_created
  ON public.admin_audit_logs(admin_user_id, created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Backfill is_unlimited for any existing active non-free subscription with NULL expires_at
UPDATE public.user_subscriptions
SET is_unlimited = TRUE
WHERE status = 'active'
  AND plan_code <> 'free'
  AND expires_at IS NULL
  AND is_unlimited = FALSE;
