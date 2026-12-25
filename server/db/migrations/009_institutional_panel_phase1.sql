-- ============================================================================
-- Kudula Learning Studio — Migration 009: Painel Institucional / Corporativo
-- FASE 1 (MVP Piloto) — Multi-Organização Nativa (Base preparada para Fase F6)
-- ============================================================================
-- Compatibilidade:
--   - NÃO altera tabelas nem regras do ciclo pré-pago individual (30d / 7d).
--   - Referencia public.users(id) e public.documents(id) como TEXT (alinhado ao
--     schema real de Kudula) com UUID nas novas entidades institucionais.
--   - Garante UNIQUE (organization_id, user_id) em organization_members para
--     suporte nativo multi-organização com isolamento estrito por tenant.
--   - Totalmente idempotente (seguro para re-execução no Supabase SQL Editor).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Evolução segura de public.documents (documentos oficiais institucionais)
-- ----------------------------------------------------------------------------
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS is_official BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS version_label TEXT NOT NULL DEFAULT 'v1.0',
  ADD COLUMN IF NOT EXISTS organization_id UUID,
  ADD COLUMN IF NOT EXISTS department_id UUID;

-- ----------------------------------------------------------------------------
-- 2. Tabela: organizations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  org_type TEXT NOT NULL DEFAULT 'corporate'
    CHECK (org_type IN ('corporate', 'university', 'academy')),
  plan_tier TEXT NOT NULL DEFAULT 'pilot'
    CHECK (plan_tier IN ('pilot', 'institutional', 'enterprise')),
  max_seats INTEGER NOT NULL DEFAULT 50 CHECK (max_seats > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. Tabela: departments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  manager_user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_departments_org_slug UNIQUE (organization_id, slug)
);

-- ----------------------------------------------------------------------------
-- 4. Tabela: organization_members (RBAC 4 níveis + extensível para owner/analyst)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL
    CHECK (role IN ('org_admin', 'dept_manager', 'dept_supervisor', 'member', 'owner', 'analyst')),
  supervisor_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_org_members_org_user UNIQUE (organization_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 5. Tabela: missions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.missions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES public.documents(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  description TEXT,
  min_score INTEGER NOT NULL DEFAULT 75 CHECK (min_score >= 0 AND min_score <= 100),
  due_at TIMESTAMPTZ NOT NULL,
  created_by TEXT NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.missions
  ADD COLUMN IF NOT EXISTS description TEXT;

-- ----------------------------------------------------------------------------
-- 6. Tabela: mission_progress
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mission_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  mission_id UUID NOT NULL REFERENCES public.missions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'completed', 'overdue')),
  best_score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (best_score >= 0 AND best_score <= 100),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_access_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_mission_progress_mission_user UNIQUE (mission_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 7. Tabela: department_learning_events (Tópicos Críticos & Dúvidas Tutor Kudu)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.department_learning_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  mission_id UUID REFERENCES public.missions(id) ON DELETE SET NULL,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('question', 'quiz_error')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 8. Índices de performance e isolamento multi-tenant
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_departments_org
  ON public.departments (organization_id) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_org_members_org_active
  ON public.organization_members (organization_id, is_active);

CREATE INDEX IF NOT EXISTS idx_org_members_user_active
  ON public.organization_members (user_id, is_active);

CREATE INDEX IF NOT EXISTS idx_org_members_dept_role
  ON public.organization_members (organization_id, department_id, role)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_org_members_supervisor
  ON public.organization_members (organization_id, department_id, supervisor_id)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_missions_org_dept_due
  ON public.missions (organization_id, department_id, due_at DESC);

CREATE INDEX IF NOT EXISTS idx_mission_progress_mission_status
  ON public.mission_progress (mission_id, status);

CREATE INDEX IF NOT EXISTS idx_mission_progress_org_dept_user
  ON public.mission_progress (organization_id, department_id, user_id);

CREATE INDEX IF NOT EXISTS idx_dept_learning_events_dept_type_created
  ON public.department_learning_events (department_id, event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_dept_learning_events_org_type
  ON public.department_learning_events (organization_id, event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_documents_org_official
  ON public.documents (organization_id, is_official)
  WHERE organization_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 9. Funções auxiliares SECURITY DEFINER para RLS sem recursão
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.kudula_current_actor_id()
RETURNS TEXT
LANGUAGE SQL
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.sub', true), ''),
    NULLIF(current_setting('app.current_user_id', true), '')
  );
$$;

CREATE OR REPLACE FUNCTION public.kudula_inst_active_role(p_org_id UUID, p_user_id TEXT)
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT om.role
  FROM public.organization_members om
  WHERE om.organization_id = p_org_id
    AND om.user_id = p_user_id
    AND om.is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.kudula_inst_active_dept(p_org_id UUID, p_user_id TEXT)
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT om.department_id
  FROM public.organization_members om
  WHERE om.organization_id = p_org_id
    AND om.user_id = p_user_id
    AND om.is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.kudula_inst_is_supervisor_of(
  p_org_id UUID,
  p_supervisor_id TEXT,
  p_member_user_id TEXT
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = p_member_user_id
      AND om.supervisor_id = p_supervisor_id
      AND om.is_active = TRUE
  );
$$;

-- ----------------------------------------------------------------------------
-- 10. Row Level Security (RLS) estrito por organization_id, department_id e role
-- ----------------------------------------------------------------------------
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mission_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_learning_events ENABLE ROW LEVEL SECURITY;

-- organizations: apenas membros activos da organização
DROP POLICY IF EXISTS org_select_active_members ON public.organizations;
CREATE POLICY org_select_active_members ON public.organizations
  FOR SELECT
  USING (
    is_active = TRUE
    AND public.kudula_inst_active_role(id, public.kudula_current_actor_id()) IS NOT NULL
  );

-- departments: org_admin/owner/analyst vê todos os departamentos; restantes apenas o próprio departamento
DROP POLICY IF EXISTS dept_select_scoped ON public.departments;
CREATE POLICY dept_select_scoped ON public.departments
  FOR SELECT
  USING (
    is_active = TRUE
    AND (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
        IN ('org_admin', 'owner', 'analyst')
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) IS NOT NULL
        AND id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      )
    )
  );

-- organization_members: org_admin vê toda a org; dept_manager vê o dept; dept_supervisor vê a si e à sua equipa; member vê apenas a própria linha
DROP POLICY IF EXISTS org_members_select_scoped ON public.organization_members;
CREATE POLICY org_members_select_scoped ON public.organization_members
  FOR SELECT
  USING (
    is_active = TRUE
    AND (
      user_id = public.kudula_current_actor_id()
      OR public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
        IN ('org_admin', 'owner', 'analyst')
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_manager'
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      )
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_supervisor'
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
        AND supervisor_id = public.kudula_current_actor_id()
      )
    )
  );

-- missions: leitura limitada à organização/departamento do membro activo
DROP POLICY IF EXISTS missions_select_scoped ON public.missions;
CREATE POLICY missions_select_scoped ON public.missions
  FOR SELECT
  USING (
    public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
      IN ('org_admin', 'owner', 'analyst')
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
        IN ('dept_manager', 'dept_supervisor', 'member')
      AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
    )
  );

-- missions: criação apenas por org_admin/owner ou dept_manager/dept_supervisor do respectivo departamento
DROP POLICY IF EXISTS missions_insert_scoped ON public.missions;
CREATE POLICY missions_insert_scoped ON public.missions
  FOR INSERT
  WITH CHECK (
    public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
      IN ('org_admin', 'owner')
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
        IN ('dept_manager', 'dept_supervisor')
      AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
    )
  );

-- mission_progress: estritamente isolado por tenant, departamento, supervisor e utilizador
DROP POLICY IF EXISTS mission_progress_select_scoped ON public.mission_progress;
CREATE POLICY mission_progress_select_scoped ON public.mission_progress
  FOR SELECT
  USING (
    user_id = public.kudula_current_actor_id()
    OR public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
      IN ('org_admin', 'owner', 'analyst')
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_manager'
      AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
    )
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_supervisor'
      AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      AND public.kudula_inst_is_supervisor_of(organization_id, public.kudula_current_actor_id(), user_id)
    )
  );

DROP POLICY IF EXISTS mission_progress_insert_scoped ON public.mission_progress;
CREATE POLICY mission_progress_insert_scoped ON public.mission_progress
  FOR INSERT
  WITH CHECK (
    public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
      IN ('org_admin', 'owner')
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
        IN ('dept_manager', 'dept_supervisor')
      AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
    )
  );

DROP POLICY IF EXISTS mission_progress_update_own ON public.mission_progress;
CREATE POLICY mission_progress_update_own ON public.mission_progress
  FOR UPDATE
  USING (
    user_id = public.kudula_current_actor_id()
    OR public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
      IN ('org_admin', 'owner', 'dept_manager')
  );

-- department_learning_events: leitura para gestão/supervisão dentro do escopo e escrita pelo próprio membro activo
DROP POLICY IF EXISTS dept_events_select_scoped ON public.department_learning_events;
CREATE POLICY dept_events_select_scoped ON public.department_learning_events
  FOR SELECT
  USING (
    user_id = public.kudula_current_actor_id()
    OR public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
      IN ('org_admin', 'owner', 'analyst')
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_manager'
      AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
    )
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_supervisor'
      AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      AND public.kudula_inst_is_supervisor_of(organization_id, public.kudula_current_actor_id(), user_id)
    )
  );

DROP POLICY IF EXISTS dept_events_insert_active_member ON public.department_learning_events;
CREATE POLICY dept_events_insert_active_member ON public.department_learning_events
  FOR INSERT
  WITH CHECK (
    user_id = public.kudula_current_actor_id()
    AND public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) IS NOT NULL
  );

-- ============================================================================
-- 11. SEED DE DEMONSTRAÇÃO — PILOTO "TW.TWINS" (Idempotente)
-- Senha das contas piloto de teste: TwinsPilot#2026 (alterar/remover em prod)
-- ============================================================================

-- 11.1 Utilizadores piloto TW.TWINS em public.users
INSERT INTO public.users (
  id, email, name, role, profile_type, institution, course_or_focus,
  onboarding_completed, onboarding_step, onboarding_data, created_at, updated_at
) VALUES
  ('usr_tw_admin',    'director@twtwins.ao',            'Carlos Mateus',     'researcher', 'professional', 'TW.TWINS', 'Direcção Geral', TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '45 days', NOW()),
  ('usr_tw_mgr_fin',  'gestor.financas@twtwins.ao',     'Teresa Ndombaxi',   'researcher', 'professional', 'TW.TWINS', 'Finanças',       TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '40 days', NOW()),
  ('usr_tw_sup_fin',  'supervisor.financas@twtwins.ao', 'João Bumba',        'researcher', 'professional', 'TW.TWINS', 'Finanças',       TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '35 days', NOW()),
  ('usr_tw_mem_1',    'estagiario.ana@twtwins.ao',      'Ana Kiala',         'student',    'professional', 'TW.TWINS', 'Finanças',       TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '25 days', NOW()),
  ('usr_tw_mem_2',    'colaborador.paulo@twtwins.ao',   'Paulo Chicoti',     'student',    'professional', 'TW.TWINS', 'Finanças',       TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '24 days', NOW()),
  ('usr_tw_mem_3',    'estagiario.marta@twtwins.ao',    'Marta Lourenço',    'student',    'professional', 'TW.TWINS', 'Finanças',       TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '22 days', NOW()),
  ('usr_tw_mem_4',    'colaborador.david@twtwins.ao',   'David Sungo',       'student',    'professional', 'TW.TWINS', 'Finanças',       TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '20 days', NOW()),
  ('usr_tw_mgr_rh',   'gestor.rh@twtwins.ao',           'Helena Gaspar',     'researcher', 'professional', 'TW.TWINS', 'Recursos Humanos', TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '38 days', NOW()),
  ('usr_tw_mem_5',    'estagiario.sofia@twtwins.ao',    'Sofia Domingos',    'student',    'professional', 'TW.TWINS', 'Recursos Humanos', TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '19 days', NOW()),
  ('usr_tw_mem_6',    'colaborador.rui@twtwins.ao',     'Rui Teixeira',      'student',    'professional', 'TW.TWINS', 'Recursos Humanos', TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '18 days', NOW()),
  ('usr_tw_mgr_com',  'gestor.comercial@twtwins.ao',    'Ernesto Manuel',    'researcher', 'professional', 'TW.TWINS', 'Comercial',      TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '36 days', NOW()),
  ('usr_tw_mem_7',    'comercial.ines@twtwins.ao',      'Inês Tavares',      'student',    'professional', 'TW.TWINS', 'Comercial',      TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '17 days', NOW()),
  ('usr_tw_mem_8',    'comercial.andre@twtwins.ao',     'André Quissanga',   'student',    'professional', 'TW.TWINS', 'Comercial',      TRUE, 5, '{"profileType":"professional","completed":true}'::jsonb, NOW() - INTERVAL '16 days', NOW())
ON CONFLICT (id) DO NOTHING;

-- 11.2 Credenciais piloto (hash scrypt compatível com authService.ts)
INSERT INTO public.user_credentials (user_id, password_hash)
VALUES
  ('usr_tw_admin',   '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_mgr_fin', '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_sup_fin', '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_mem_1',   '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_mem_2',   '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_mem_3',   '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_mem_4',   '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_mgr_rh',  '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_mem_5',   '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_mem_6',   '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_mgr_com', '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_mem_7',   '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae'),
  ('usr_tw_mem_8',   '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae')
ON CONFLICT (user_id) DO NOTHING;

-- 11.3 Organizações (TW.TWINS principal + 2ª organização universitária para testar seletor multi-org)
INSERT INTO public.organizations (id, name, slug, org_type, plan_tier, max_seats, is_active)
VALUES
  ('11111111-1111-4111-8111-111111111101', 'TW.TWINS', 'tw-twins', 'corporate', 'pilot', 50, TRUE),
  ('11111111-1111-4111-8111-111111111102', 'Instituto Superior Kudula', 'instituto-superior-kudula', 'university', 'pilot', 120, TRUE)
ON CONFLICT (id) DO NOTHING;

-- 11.4 Departamentos
INSERT INTO public.departments (id, organization_id, name, slug, manager_user_id, is_active)
VALUES
  ('22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111101', 'Finanças', 'financas', 'usr_tw_mgr_fin', TRUE),
  ('22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111101', 'RH', 'rh', 'usr_tw_mgr_rh', TRUE),
  ('22222222-2222-4222-8222-222222222203', '11111111-1111-4111-8111-111111111101', 'Comercial', 'comercial', 'usr_tw_mgr_com', TRUE),
  ('22222222-2222-4222-8222-222222222211', '11111111-1111-4111-8111-111111111102', 'Engenharia Informática', 'engenharia-informatica', 'usr_tw_admin', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 11.5 Membros da Organização (cobrindo os 4 níveis hierárquicos)
INSERT INTO public.organization_members (
  id, organization_id, department_id, user_id, role, supervisor_id, is_active
) VALUES
  -- TW.TWINS (corporate)
  ('33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111101', NULL, 'usr_tw_admin',   'org_admin',       NULL,             TRUE),
  ('33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', 'usr_tw_mgr_fin', 'dept_manager',    NULL,             TRUE),
  ('33333333-3333-4333-8333-333333333303', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', 'usr_tw_sup_fin', 'dept_supervisor', 'usr_tw_mgr_fin', TRUE),
  ('33333333-3333-4333-8333-333333333304', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', 'usr_tw_mem_1',   'member',          'usr_tw_sup_fin', TRUE),
  ('33333333-3333-4333-8333-333333333305', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', 'usr_tw_mem_2',   'member',          'usr_tw_sup_fin', TRUE),
  ('33333333-3333-4333-8333-333333333306', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', 'usr_tw_mem_3',   'member',          'usr_tw_sup_fin', TRUE),
  ('33333333-3333-4333-8333-333333333307', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', 'usr_tw_mem_4',   'member',          'usr_tw_mgr_fin', TRUE),
  ('33333333-3333-4333-8333-333333333308', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', 'usr_tw_mgr_rh',  'dept_manager',    NULL,             TRUE),
  ('33333333-3333-4333-8333-333333333309', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', 'usr_tw_mem_5',   'member',          'usr_tw_mgr_rh',  TRUE),
  ('33333333-3333-4333-8333-333333333310', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', 'usr_tw_mem_6',   'member',          'usr_tw_mgr_rh',  TRUE),
  ('33333333-3333-4333-8333-333333333311', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203', 'usr_tw_mgr_com', 'dept_manager',    NULL,             TRUE),
  ('33333333-3333-4333-8333-333333333312', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203', 'usr_tw_mem_7',   'member',          'usr_tw_mgr_com', TRUE),
  ('33333333-3333-4333-8333-333333333313', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203', 'usr_tw_mem_8',   'member',          'usr_tw_mgr_com', TRUE),
  -- Segunda organização para usr_tw_admin (valida seletor multi-organização e adaptação de rótulos university)
  ('33333333-3333-4333-8333-333333333399', '11111111-1111-4111-8111-111111111102', NULL, 'usr_tw_admin',   'org_admin',       NULL,             TRUE)
ON CONFLICT (organization_id, user_id) DO NOTHING;

-- 11.6 Documentos Oficiais PDF (is_official = TRUE, version_label)
INSERT INTO public.documents (
  id, owner_id, workspace_id, title, original_filename, format, mime_type,
  size_bytes, discipline, status, progress, word_count, char_count,
  excerpt, extracted_text, reading_progress, sha256_prefix, pipeline, storage_filename,
  is_official, version_label, organization_id, department_id
) VALUES
  (
    'doc_tw_fin_01', 'usr_tw_admin', 'ws_tw_twins',
    'Manual de Fecho Contabilístico e Conciliação Bancária',
    'manual-fecho-contabilistico-v2.1.pdf', 'pdf', 'application/pdf',
    428500, 'Finanças', 'ready', 100, 3200, 19800,
    'Procedimentos oficiais de fecho mensal, reconciliação bancária, mapa de amortizações e validação fiscal AGT.',
    'Manual oficial da TW.TWINS para fecho contabilístico mensal, conciliação bancária, apuramento de IVA e retenções na fonte.',
    0, 'twfin01a', '[]'::jsonb, 'official/tw-twins/manual-fecho-contabilistico-v2.1.pdf',
    TRUE, 'v2.1', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201'
  ),
  (
    'doc_tw_fin_02', 'usr_tw_admin', 'ws_tw_twins',
    'Política de Controlo Interno e Auditoria Fiscal (AGT)',
    'politica-controlo-interno-agt-v1.4.pdf', 'pdf', 'application/pdf',
    312400, 'Finanças', 'ready', 100, 2450, 15100,
    'Normas de segregação de funções, aprovação de despesas e conformidade com a Administração Geral Tributária.',
    'Política corporativa de controlo interno, matriz de aprovações, retenção na fonte e retenção de IVA em prestações de serviços.',
    0, 'twfin02b', '[]'::jsonb, 'official/tw-twins/politica-controlo-interno-agt-v1.4.pdf',
    TRUE, 'v1.4', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201'
  ),
  (
    'doc_tw_rh_01', 'usr_tw_admin', 'ws_tw_twins',
    'Código de Conduta, Ética e Lei Geral do Trabalho',
    'codigo-conduta-lgt-v3.0.pdf', 'pdf', 'application/pdf',
    518900, 'RH', 'ready', 100, 4100, 25400,
    'Direitos, deveres, avaliação de desempenho e procedimentos disciplinares alinhados à Lei Geral do Trabalho.',
    'Código de conduta corporativa da TW.TWINS, políticas de integração de estagiários, férias, assiduidade e conformidade laboral.',
    0, 'twrh01c', '[]'::jsonb, 'official/tw-twins/codigo-conduta-lgt-v3.0.pdf',
    TRUE, 'v3.0', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202'
  ),
  (
    'doc_tw_com_01', 'usr_tw_admin', 'ws_tw_twins',
    'Playbook Comercial B2B e Gestão de Propostas',
    'playbook-comercial-b2b-v1.2.pdf', 'pdf', 'application/pdf',
    389200, 'Comercial', 'ready', 100, 2890, 17900,
    'Qualificação de contas empresariais, política de descontos, SLA de resposta e negociação consultiva.',
    'Playbook oficial da equipa comercial TW.TWINS cobrindo diagnóstico B2B, proposta de valor, margens mínimas e pós-venda.',
    0, 'twcom01d', '[]'::jsonb, 'official/tw-twins/playbook-comercial-b2b-v1.2.pdf',
    TRUE, 'v1.2', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203'
  ),
  (
    'doc_isk_eng_01', 'usr_tw_admin', 'ws_isk',
    'Guia Curricular de Algoritmos e Estruturas de Dados',
    'guia-algoritmos-ed-v1.0.pdf', 'pdf', 'application/pdf',
    295000, 'Engenharia Informática', 'ready', 100, 2600, 16100,
    'Referência oficial de complexidade assintótica, árvores balanceadas e grafos para o 2º ano.',
    'Guia oficial de avaliação da disciplina de Algoritmos e Estruturas de Dados do Instituto Superior Kudula.',
    0, 'iskeng01', '[]'::jsonb, 'official/isk/guia-algoritmos-ed-v1.0.pdf',
    TRUE, 'v1.0', '11111111-1111-4111-8111-111111111102', '22222222-2222-4222-8222-222222222211'
  )
ON CONFLICT (id) DO NOTHING;

-- 11.7 Missões Activas
INSERT INTO public.missions (
  id, organization_id, department_id, document_id, title, min_score, due_at, created_by, is_active
) VALUES
  (
    '44444444-4444-4444-8444-444444444401',
    '11111111-1111-4111-8111-111111111101',
    '22222222-2222-4222-8222-222222222201',
    'doc_tw_fin_01',
    'Certificação de Fecho Contabilístico Mensal',
    75,
    NOW() + INTERVAL '6 days',
    'usr_tw_mgr_fin',
    TRUE
  ),
  (
    '44444444-4444-4444-8444-444444444402',
    '11111111-1111-4111-8111-111111111101',
    '22222222-2222-4222-8222-222222222202',
    'doc_tw_rh_01',
    'Onboarding Ética & Lei Geral do Trabalho',
    80,
    NOW() + INTERVAL '4 days',
    'usr_tw_mgr_rh',
    TRUE
  ),
  (
    '44444444-4444-4444-8444-444444444403',
    '11111111-1111-4111-8111-111111111101',
    '22222222-2222-4222-8222-222222222203',
    'doc_tw_com_01',
    'Domínio do Playbook Comercial B2B',
    75,
    NOW() + INTERVAL '9 days',
    'usr_tw_mgr_com',
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

-- 11.8 Progresso das Missões (inclui casos Apto, Em curso, Atrasado, Em risco e Inactivo 5+ dias)
INSERT INTO public.mission_progress (
  id, organization_id, department_id, mission_id, user_id,
  status, best_score, attempts, last_access_at, completed_at
) VALUES
  -- Finanças
  ('55555555-5555-4555-8555-555555555501', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_1', 'completed',   88, 2, NOW() - INTERVAL '6 hours', NOW() - INTERVAL '1 day'),
  ('55555555-5555-4555-8555-555555555502', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_2', 'overdue',     58, 3, NOW() - INTERVAL '7 days',  NULL),
  ('55555555-5555-4555-8555-555555555503', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_3', 'in_progress', 68, 1, NOW() - INTERVAL '1 day',   NULL),
  ('55555555-5555-4555-8555-555555555504', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_4', 'completed',   82, 1, NOW() - INTERVAL '12 hours', NOW() - INTERVAL '2 days'),
  -- RH
  ('55555555-5555-4555-8555-555555555505', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', '44444444-4444-4444-8444-444444444402', 'usr_tw_mem_5', 'completed',   91, 1, NOW() - INTERVAL '4 hours', NOW() - INTERVAL '1 day'),
  ('55555555-5555-4555-8555-555555555506', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', '44444444-4444-4444-8444-444444444402', 'usr_tw_mem_6', 'overdue',     52, 2, NOW() - INTERVAL '6 days',  NULL),
  -- Comercial
  ('55555555-5555-4555-8555-555555555507', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203', '44444444-4444-4444-8444-444444444403', 'usr_tw_mem_7', 'completed',   84, 1, NOW() - INTERVAL '8 hours', NOW() - INTERVAL '1 day'),
  ('55555555-5555-4555-8555-555555555508', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203', '44444444-4444-4444-8444-444444444403', 'usr_tw_mem_8', 'in_progress', 71, 1, NOW() - INTERVAL '2 days',  NULL)
ON CONFLICT (mission_id, user_id) DO NOTHING;

-- 11.9 Eventos de Aprendizagem (Top 3 Tópicos com Maior Erro + Dúvidas Tutor Kudu)
INSERT INTO public.department_learning_events (
  id, organization_id, department_id, mission_id, user_id, topic, event_type, created_at
) VALUES
  -- Erros de quiz — Finanças
  ('66666666-6666-4666-8666-666666666601', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_2', 'Conciliação Bancária & Diferenças Cambiais', 'quiz_error', NOW() - INTERVAL '7 days'),
  ('66666666-6666-4666-8666-666666666602', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_2', 'Conciliação Bancária & Diferenças Cambiais', 'quiz_error', NOW() - INTERVAL '7 days'),
  ('66666666-6666-4666-8666-666666666603', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_3', 'Conciliação Bancária & Diferenças Cambiais', 'quiz_error', NOW() - INTERVAL '2 days'),
  ('66666666-6666-4666-8666-666666666604', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_1', 'Conciliação Bancária & Diferenças Cambiais', 'quiz_error', NOW() - INTERVAL '3 days'),
  ('66666666-6666-4666-8666-666666666605', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_2', 'Retenção na Fonte & Apuramento de IVA (AGT)', 'quiz_error', NOW() - INTERVAL '8 days'),
  ('66666666-6666-4666-8666-666666666606', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_3', 'Retenção na Fonte & Apuramento de IVA (AGT)', 'quiz_error', NOW() - INTERVAL '1 day'),
  ('66666666-6666-4666-8666-666666666607', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_4', 'Retenção na Fonte & Apuramento de IVA (AGT)', 'quiz_error', NOW() - INTERVAL '2 days'),
  ('66666666-6666-4666-8666-666666666608', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_2', 'Mapa de Amortizações e Imobilizado', 'quiz_error', NOW() - INTERVAL '7 days'),
  ('66666666-6666-4666-8666-666666666609', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_3', 'Mapa de Amortizações e Imobilizado', 'quiz_error', NOW() - INTERVAL '2 days'),
  -- Erros de quiz — RH & Comercial
  ('66666666-6666-4666-8666-666666666610', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', '44444444-4444-4444-8444-444444444402', 'usr_tw_mem_6', 'Procedimentos Disciplinares na LGT', 'quiz_error', NOW() - INTERVAL '6 days'),
  ('66666666-6666-4666-8666-666666666611', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', '44444444-4444-4444-8444-444444444402', 'usr_tw_mem_6', 'Procedimentos Disciplinares na LGT', 'quiz_error', NOW() - INTERVAL '6 days'),
  ('66666666-6666-4666-8666-666666666612', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203', '44444444-4444-4444-8444-444444444403', 'usr_tw_mem_8', 'Política de Descontos e Margem Mínima B2B', 'quiz_error', NOW() - INTERVAL '2 days'),
  -- Dúvidas respondidas pelo Tutor Kudu
  ('66666666-6666-4666-8666-666666666621', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_1', 'Conciliação Bancária & Diferenças Cambiais', 'question', NOW() - INTERVAL '1 day'),
  ('66666666-6666-4666-8666-666666666622', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_3', 'Retenção na Fonte & Apuramento de IVA (AGT)', 'question', NOW() - INTERVAL '1 day'),
  ('66666666-6666-4666-8666-666666666623', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_2', 'Mapa de Amortizações e Imobilizado', 'question', NOW() - INTERVAL '7 days'),
  ('66666666-6666-4666-8666-666666666624', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '44444444-4444-4444-8444-444444444401', 'usr_tw_mem_4', 'Fecho Contabilístico Mensal', 'question', NOW() - INTERVAL '2 days'),
  ('66666666-6666-4666-8666-666666666625', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', '44444444-4444-4444-8444-444444444402', 'usr_tw_mem_5', 'Código de Conduta e Conflito de Interesses', 'question', NOW() - INTERVAL '1 day'),
  ('66666666-6666-4666-8666-666666666626', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', '44444444-4444-4444-8444-444444444402', 'usr_tw_mem_6', 'Procedimentos Disciplinares na LGT', 'question', NOW() - INTERVAL '6 days'),
  ('66666666-6666-4666-8666-666666666627', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203', '44444444-4444-4444-8444-444444444403', 'usr_tw_mem_7', 'SLA de Propostas Empresariais', 'question', NOW() - INTERVAL '1 day'),
  ('66666666-6666-4666-8666-666666666628', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203', '44444444-4444-4444-8444-444444444403', 'usr_tw_mem_8', 'Política de Descontos e Margem Mínima B2B', 'question', NOW() - INTERVAL '2 days')
ON CONFLICT (id) DO NOTHING;
