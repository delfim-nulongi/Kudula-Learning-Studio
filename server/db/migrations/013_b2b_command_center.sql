-- ============================================================================
-- Migration 013: Centro de Comando B2B / Multi-Tenant (Admin Global)
-- Kudula Learning Studio
--
-- Alterações idempotentes e reversíveis:
--   1. Garante `pilot_expires_at` e adiciona `enabled_modules JSONB` em
--      `public.organizations`.
--   2. Activa automaticamente os 3 módulos universitários para `org_type = 'university'`.
--   3. Define prazo padrão de 30 dias para pilotos existentes sem data de expiração.
--   4. Cria a tabela imutável `public.audit_logs` com RLS estrito para
--      registo de todas as acções administrativas do Painel Admin Global.
-- ============================================================================

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS pilot_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS enabled_modules JSONB NOT NULL
    DEFAULT '{"join_code": false, "vouchers": false, "thesis_audit": false}'::jsonb;

-- Activa automaticamente os 3 módulos universitários para organizações 'university'
UPDATE public.organizations
SET enabled_modules = '{"join_code": true, "vouchers": true, "thesis_audit": true}'::jsonb
WHERE org_type = 'university';

-- Define prazo padrão de 30 dias para pilotos existentes sem data de expiração
UPDATE public.organizations
SET pilot_expires_at = COALESCE(created_at, NOW()) + INTERVAL '30 days'
WHERE plan_tier = 'pilot' AND pilot_expires_at IS NULL;

-- Tabela imutável de auditoria administrativa global (B2B / Multi-Tenant)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  organization_id UUID NULL REFERENCES public.organizations(id) ON DELETE SET NULL,
  organization_name TEXT NULL,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created
  ON public.audit_logs (organization_id, created_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Apenas administradores globais (ou service_role) podem ler ou inserir registos de auditoria.
-- Nenhuma política de UPDATE ou DELETE é criada, garantindo imutabilidade do registo.
DROP POLICY IF EXISTS audit_logs_global_admin_select ON public.audit_logs;
CREATE POLICY audit_logs_global_admin_select ON public.audit_logs
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()::text AND u.role = 'admin'
    )
  );

DROP POLICY IF EXISTS audit_logs_global_admin_insert ON public.audit_logs;
CREATE POLICY audit_logs_global_admin_insert ON public.audit_logs
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()::text AND u.role = 'admin'
    )
  );

-- Política adicional de leitura/gestão global em public.organizations para administradores globais
DROP POLICY IF EXISTS org_global_admin_all ON public.organizations;
CREATE POLICY org_global_admin_all ON public.organizations
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()::text AND u.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()::text AND u.role = 'admin'
    )
  );
