-- ============================================================================
-- Migration 015: Demo & Automated Test Data Shielding, TTL Cleanup & Isolation
-- Kudula Learning Studio (PostgreSQL / Supabase)
--
-- Objectivos:
--   1. Adicionar colunas `is_demo` e `expires_at` a `public.users` e `public.organizations`.
--   2. Criar função `public.cleanup_expired_test_data()` (compatível com pg_cron)
--      para remover automaticamente contas/organizações demo expiradas em ordem FK segura.
--   3. Fornecer queries de PRÉ-VISUALIZAÇÃO (SELECT) antes de qualquer DELETE/UPDATE.
--   4. Remover de forma segura (ordem FK) apenas contas de testes automáticos G9 / scripts.
--   5. Isolar as organizações demo (UAN, TW.TWINS, Instituto Superior Kudula) e respectivas
--      contas seed com `is_demo = TRUE`, prefixo `[DEMO] ` e domínio `@demo.kudula.ao`,
--      sem tocar em nenhuma conta real (ex.: `@gmail.com`) nem organização real.
-- ============================================================================

-- ============================================================================
-- PASSO 1 — SCHEMA: Colunas `is_demo` e `expires_at` + Índices
-- ============================================================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NULL;

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_users_is_demo
  ON public.users (is_demo)
  WHERE is_demo = TRUE;

CREATE INDEX IF NOT EXISTS idx_users_demo_expires_at
  ON public.users (expires_at)
  WHERE is_demo = TRUE AND expires_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_organizations_is_demo
  ON public.organizations (is_demo)
  WHERE is_demo = TRUE;

CREATE INDEX IF NOT EXISTS idx_organizations_demo_expires_at
  ON public.organizations (expires_at)
  WHERE is_demo = TRUE AND expires_at IS NOT NULL;

-- ============================================================================
-- PASSO 2 — LIMPEZA AUTOMÁTICA TTL (`pg_cron` ready)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.cleanup_expired_test_data()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expired_user_ids TEXT[] := ARRAY[]::TEXT[];
  v_expired_org_ids  UUID[] := ARRAY[]::UUID[];
  v_deleted_users    INTEGER := 0;
  v_deleted_orgs     INTEGER := 0;
BEGIN
  -- 1. Seleccionar apenas contas marcadas explicitamente como demo E expiradas
  --    (protecção extra: nunca apagar admins nem contas pessoais @gmail.com sem is_demo=TRUE)
  SELECT COALESCE(ARRAY_AGG(id), ARRAY[]::TEXT[])
    INTO v_expired_user_ids
    FROM public.users
   WHERE is_demo = TRUE
     AND expires_at IS NOT NULL
     AND expires_at < NOW()
     AND COALESCE(role, '') <> 'admin';

  -- 2. Seleccionar apenas organizações demo expiradas
  SELECT COALESCE(ARRAY_AGG(id), ARRAY[]::UUID[])
    INTO v_expired_org_ids
    FROM public.organizations
   WHERE is_demo = TRUE
     AND expires_at IS NOT NULL
     AND expires_at < NOW();

  -- 3. Remover dependências em ordem segura de FK antes de apagar `public.users`
  IF COALESCE(ARRAY_LENGTH(v_expired_user_ids, 1), 0) > 0 THEN
    -- `missions.created_by` tem ON DELETE RESTRICT -> apagar primeiro
    IF to_regclass('public.missions') IS NOT NULL THEN
      DELETE FROM public.missions WHERE created_by = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.mission_progress') IS NOT NULL THEN
      DELETE FROM public.mission_progress WHERE user_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.department_learning_events') IS NOT NULL THEN
      DELETE FROM public.department_learning_events WHERE user_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.organization_members') IS NOT NULL THEN
      DELETE FROM public.organization_members WHERE user_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.pilot_usage_events') IS NOT NULL THEN
      DELETE FROM public.pilot_usage_events WHERE user_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.thesis_audits') IS NOT NULL THEN
      DELETE FROM public.thesis_audits WHERE user_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.learning_telemetry_events') IS NOT NULL THEN
      DELETE FROM public.learning_telemetry_events WHERE user_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.lesson_progress') IS NOT NULL THEN
      DELETE FROM public.lesson_progress WHERE owner_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.learning_exercise_attempts') IS NOT NULL THEN
      DELETE FROM public.learning_exercise_attempts WHERE owner_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.learning_exercises') IS NOT NULL THEN
      DELETE FROM public.learning_exercises WHERE owner_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.courses') IS NOT NULL THEN
      DELETE FROM public.courses WHERE owner_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.payment_proofs') IS NOT NULL THEN
      DELETE FROM public.payment_proofs WHERE user_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.user_subscriptions') IS NOT NULL THEN
      DELETE FROM public.user_subscriptions WHERE user_id = ANY(v_expired_user_ids);
    END IF;
    IF to_regclass('public.billing_usage_events') IS NOT NULL THEN
      DELETE FROM public.billing_usage_events WHERE user_id = ANY(v_expired_user_ids);
    END IF;

    -- Demais tabelas (user_credentials, user_sessions, workspaces, documents, etc.) têm ON DELETE CASCADE
    DELETE FROM public.users WHERE id = ANY(v_expired_user_ids);
    GET DIAGNOSTICS v_deleted_users = ROW_COUNT;
  END IF;

  -- 4. Remover organizações demo expiradas (cascateia departamentos, membros, missões, vouchers)
  IF COALESCE(ARRAY_LENGTH(v_expired_org_ids, 1), 0) > 0 THEN
    DELETE FROM public.organizations WHERE id = ANY(v_expired_org_ids);
    GET DIAGNOSTICS v_deleted_orgs = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'executed_at', NOW(),
    'deleted_users', v_deleted_users,
    'deleted_organizations', v_deleted_orgs
  );
END;
$$;

-- Opcional (se a extensão pg_cron estiver activa no Supabase -> Database -> Extensions):
-- SELECT cron.schedule(
--   'kudula-cleanup-expired-test-data',
--   '0 * * * *',
--   $$SELECT public.cleanup_expired_test_data();$$
-- );

-- ============================================================================
-- PASSO 3 — PRÉ-VISUALIZAÇÃO OBRIGATÓRIA (APENAS LEITURA — EXECUTE PRIMEIRO!)
-- Confirme no Supabase SQL Editor que NENHUMA conta real (@gmail.com, clientes
-- reais, etc.) aparece nas listas abaixo antes de correr os Passos 4 e 5.
-- ============================================================================

-- 3A. Contas de testes automáticos / scripts que serão ELIMINADAS no Passo 4:
SELECT id, name, email, role, created_at, 'DELETE_AUTOMATED_TEST' AS planned_action
FROM public.users
WHERE COALESCE(role, '') <> 'admin'
  AND LOWER(email) NOT LIKE '%@gmail.com'
  AND (
    LOWER(email) LIKE 'g9.student%@kudula.ao'
    OR LOWER(email) LIKE 'smoke.verify%@kudula.ao'
    OR LOWER(email) LIKE 'compliance_%@test.kudula.ao'
    OR LOWER(email) = 'diag@kudula.ao'
    OR LOWER(email) ~ '^gestor\.[0-9]+@'
  )
ORDER BY created_at DESC;

-- 3B. Organizações DEMO que serão marcadas com `is_demo = TRUE` e prefixo `[DEMO] ` no Passo 5:
SELECT id, name, slug, org_type, plan_tier, is_demo, created_at, 'TAG_DEMO_ORG' AS planned_action
FROM public.organizations
WHERE id IN (
    '11111111-1111-4111-8111-111111111101',
    '11111111-1111-4111-8111-111111111102',
    '11111111-1111-4111-8111-111111111103'
  )
  OR LOWER(name) IN (
    'uan — faculdade de economia',
    'tw.twins',
    'instituto superior kudula'
  )
  OR LOWER(slug) IN (
    'uan-faculdade-economia',
    'tw-twins',
    'instituto-superior-kudula'
  )
ORDER BY created_at DESC;

-- 3C. Contas seed DEMO que serão isoladas com `is_demo = TRUE` e `@demo.kudula.ao` no Passo 5:
SELECT id, name, email, role, is_demo, created_at, 'TAG_DEMO_SEED_USER' AS planned_action
FROM public.users
WHERE COALESCE(role, '') <> 'admin'
  AND LOWER(email) NOT LIKE '%@gmail.com'
  AND (
    id LIKE 'usr_uan_%'
    OR id LIKE 'usr_tw_%'
    OR LOWER(email) LIKE '%@twtwins.ao'
    OR LOWER(email) LIKE '%@fec.uan.ao'
    OR LOWER(email) LIKE '%@estudante.uan.ao'
    OR LOWER(email) LIKE '%@demo.kudula.ao'
    OR LOWER(email) IN (
      'reitoria@uan.ao',
      'coordenador.financas@uan.ao',
      'orientador.financas@uan.ao',
      'claudia.ndala@uan.ao',
      'mateus.kiala@uan.ao'
    )
  )
ORDER BY email ASC;

-- 3D. Verificação de segurança: contas REAIS que NÃO serão tocadas:
SELECT id, name, email, role, created_at, 'KEEP_REAL_USER' AS planned_action
FROM public.users
WHERE LOWER(email) LIKE '%@gmail.com'
   OR role = 'admin'
ORDER BY created_at DESC;

-- ============================================================================
-- PASSO 4 — LIMPEZA SEGURA (DELETE) DAS CONTAS DE TESTES AUTOMÁTICOS G9 / SCRIPTS
-- Execute após confirmar o resultado do SELECT 3A.
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _kudula_cleanup_test_user_ids (id TEXT PRIMARY KEY) ON COMMIT DROP;

INSERT INTO _kudula_cleanup_test_user_ids (id)
SELECT id
FROM public.users
WHERE COALESCE(role, '') <> 'admin'
  AND LOWER(email) NOT LIKE '%@gmail.com'
  AND (
    LOWER(email) LIKE 'g9.student%@kudula.ao'
    OR LOWER(email) LIKE 'smoke.verify%@kudula.ao'
    OR LOWER(email) LIKE 'compliance_%@test.kudula.ao'
    OR LOWER(email) = 'diag@kudula.ao'
    OR LOWER(email) ~ '^gestor\.[0-9]+@'
  );

-- 1. Apagar dependências com FK RESTRICT ou sem CASCADE primeiro
DELETE FROM public.missions
 WHERE created_by IN (SELECT id FROM _kudula_cleanup_test_user_ids);

DELETE FROM public.mission_progress
 WHERE user_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);

DELETE FROM public.department_learning_events
 WHERE user_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);

DELETE FROM public.organization_members
 WHERE user_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);

DELETE FROM public.learning_telemetry_events
 WHERE user_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);

DELETE FROM public.lesson_progress
 WHERE owner_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);

DELETE FROM public.learning_exercise_attempts
 WHERE owner_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);

DELETE FROM public.learning_exercises
 WHERE owner_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);

DELETE FROM public.courses
 WHERE owner_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);

-- Tabelas opcionais (monetização / piloto / TCC) tratadas com segurança via DO block
DO $$
BEGIN
  IF to_regclass('public.pilot_usage_events') IS NOT NULL THEN
    DELETE FROM public.pilot_usage_events WHERE user_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);
  END IF;
  IF to_regclass('public.thesis_audits') IS NOT NULL THEN
    DELETE FROM public.thesis_audits WHERE user_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);
  END IF;
  IF to_regclass('public.payment_proofs') IS NOT NULL THEN
    DELETE FROM public.payment_proofs WHERE user_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);
  END IF;
  IF to_regclass('public.user_subscriptions') IS NOT NULL THEN
    DELETE FROM public.user_subscriptions WHERE user_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);
  END IF;
  IF to_regclass('public.billing_usage_events') IS NOT NULL THEN
    DELETE FROM public.billing_usage_events WHERE user_id IN (SELECT id FROM _kudula_cleanup_test_user_ids);
  END IF;
END $$;

-- 2. Remover finalmente os utilizadores de teste (cascateia credenciais, sessões, workspaces, documentos)
DELETE FROM public.users
 WHERE id IN (SELECT id FROM _kudula_cleanup_test_user_ids);

COMMIT;

-- ============================================================================
-- PASSO 5 — ISOLAMENTO SEGURO DAS ORGANIZAÇÕES DEMO & CONTAS SEED
-- Marca `is_demo = TRUE`, adiciona prefixo `[DEMO] ` às organizações fictícias
-- e migra os e-mails seed para `@demo.kudula.ao` (evitando conflitos futuros
-- caso a UAN ou a TW.TWINS reais se registem na plataforma).
-- ============================================================================

BEGIN;

-- 5A. Marcar organizações demo com `is_demo = TRUE` e prefixo `[DEMO] `
UPDATE public.organizations
   SET is_demo = TRUE,
       name = CASE
         WHEN name LIKE '[DEMO] %' THEN name
         ELSE '[DEMO] ' || name
       END,
       updated_at = NOW()
 WHERE id IN (
     '11111111-1111-4111-8111-111111111101',
     '11111111-1111-4111-8111-111111111102',
     '11111111-1111-4111-8111-111111111103'
   )
   OR LOWER(name) IN (
     'uan — faculdade de economia',
     'tw.twins',
     'instituto superior kudula'
   )
   OR LOWER(slug) IN (
     'uan-faculdade-economia',
     'tw-twins',
     'instituto-superior-kudula'
   );

-- 5B. Marcar contas seed demo com `is_demo = TRUE` e isolar e-mails para `@demo.kudula.ao`
UPDATE public.users
   SET is_demo = TRUE,
       email = CASE
         WHEN LOWER(email) LIKE '%@demo.kudula.ao' THEN LOWER(email)
         ELSE LOWER(
           split_part(email, '@', 1)
           || '.'
           || regexp_replace(split_part(email, '@', 2), '[^a-zA-Z0-9]+', '-', 'g')
           || '@demo.kudula.ao'
         )
       END,
       updated_at = NOW()
 WHERE COALESCE(role, '') <> 'admin'
   AND LOWER(email) NOT LIKE '%@gmail.com'
   AND (
     id LIKE 'usr_uan_%'
     OR id LIKE 'usr_tw_%'
     OR LOWER(email) LIKE '%@twtwins.ao'
     OR LOWER(email) LIKE '%@fec.uan.ao'
     OR LOWER(email) LIKE '%@estudante.uan.ao'
     OR LOWER(email) LIKE '%@demo.kudula.ao'
     OR LOWER(email) IN (
       'reitoria@uan.ao',
       'coordenador.financas@uan.ao',
       'orientador.financas@uan.ao',
       'claudia.ndala@uan.ao',
       'mateus.kiala@uan.ao'
     )
   );

COMMIT;

-- ============================================================================
-- OPCIONAL (COMENTADO) — HARD DELETE DAS ORGANIZAÇÕES DEMO & CONTAS SEED
-- Se em vez de isolar preferir APAGAR definitivamente as organizações demo e
-- as contas seed, descomente o bloco abaixo após confirmar o SELECT 3B e 3C:
-- ============================================================================
-- BEGIN;
--   DELETE FROM public.missions
--    WHERE organization_id IN (SELECT id FROM public.organizations WHERE is_demo = TRUE)
--       OR created_by IN (SELECT id FROM public.users WHERE is_demo = TRUE AND COALESCE(role, '') <> 'admin');
--   DELETE FROM public.organizations WHERE is_demo = TRUE;
--   DELETE FROM public.users WHERE is_demo = TRUE AND COALESCE(role, '') <> 'admin' AND LOWER(email) NOT LIKE '%@gmail.com';
-- COMMIT;
