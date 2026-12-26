-- ============================================================================
-- Migration 012: Controlo Comercial do Modo Piloto (30 dias / 30 lugares)
-- Kudula Learning Studio — Painel Institucional & Admin Console
--
-- Alterações idempotentes e reversíveis:
--   1. Adiciona `pilot_expires_at TIMESTAMPTZ` a `public.organizations`.
--   2. Preenche 30 dias a partir de `created_at` (ou NOW()) para organizações
--      existentes em `plan_tier = 'pilot'` ainda sem data definida.
--   3. Alarga o CHECK de `public.organizations.plan_tier` para aceitar
--      ('pilot', 'institutional', 'corporate', 'enterprise') sem quebrar
--      dados existentes.
-- ============================================================================

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS pilot_expires_at TIMESTAMPTZ;

-- Define 30 dias para organizações existentes em 'pilot' que ainda não tenham data
UPDATE public.organizations
SET pilot_expires_at = COALESCE(created_at, NOW()) + INTERVAL '30 days'
WHERE plan_tier = 'pilot' AND pilot_expires_at IS NULL;

-- Garante compatibilidade de plan_tier com ('pilot', 'institutional', 'corporate', 'enterprise')
DO $$
DECLARE
  v_conname TEXT;
BEGIN
  SELECT c.conname
    INTO v_conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
   WHERE n.nspname = 'public'
     AND t.relname = 'organizations'
     AND c.contype = 'c'
     AND pg_get_constraintdef(c.oid) ILIKE '%plan_tier%';

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.organizations DROP CONSTRAINT %I', v_conname);
  END IF;

  ALTER TABLE public.organizations
    ADD CONSTRAINT organizations_plan_tier_check
    CHECK (plan_tier IN ('pilot', 'institutional', 'corporate', 'enterprise'));
END $$;

CREATE INDEX IF NOT EXISTS idx_organizations_plan_pilot_expires
  ON public.organizations (plan_tier, pilot_expires_at)
  WHERE plan_tier = 'pilot';
