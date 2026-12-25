-- ============================================================================
-- Kudula Learning Studio — Migration 010: Painel Institucional / Corporativo
-- FASE 2 — Governança, Hierarquia, Controlo de Acessos & Biblioteca Oficial
-- ============================================================================
-- Compatibilidade:
--   - Requer a Migration 009 (tabelas organizations, departments,
--     organization_members, missions, mission_progress, department_learning_events
--     e funções kudula_current_actor_id / kudula_inst_active_role /
--     kudula_inst_active_dept).
--   - NÃO altera o ciclo pré-pago individual (30d / 7d) nem tabelas de faturação.
--   - Totalmente idempotente (seguro para re-execução no Supabase SQL Editor).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Índices auxiliares para gestão de equipa e biblioteca oficial
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_documents_org_dept_official
  ON public.documents (organization_id, department_id, is_official)
  WHERE organization_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_org_members_org_dept_status
  ON public.organization_members (organization_id, department_id, is_active);

-- ----------------------------------------------------------------------------
-- 2. Função auxiliar SECURITY DEFINER: verifica se o actor é gestor/admin activo
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.kudula_inst_can_manage_org(p_org_id UUID, p_user_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.kudula_inst_active_role(p_org_id, p_user_id) IN ('org_admin', 'owner');
$$;

-- ----------------------------------------------------------------------------
-- 3. Políticas RLS em public.departments (INSERT & UPDATE para org_admin/owner)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS dept_insert_org_admin ON public.departments;
CREATE POLICY dept_insert_org_admin ON public.departments
  FOR INSERT
  WITH CHECK (
    public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
  );

DROP POLICY IF EXISTS dept_update_org_admin ON public.departments;
CREATE POLICY dept_update_org_admin ON public.departments
  FOR UPDATE
  USING (
    public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
  )
  WITH CHECK (
    public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
  );

-- ----------------------------------------------------------------------------
-- 4. Políticas RLS em public.organization_members
--    - Utilizadores revogados (is_active = FALSE) perdem imediatamente acesso
--      porque kudula_inst_active_role(...) devolve NULL.
--    - org_admin/owner vê todos os membros (activos e revogados) da sua org.
--    - dept_manager vê todos os membros (activos e revogados) do seu departamento.
--    - dept_supervisor vê apenas a si e à sua equipa activa.
--    - member vê apenas a própria linha enquanto estiver activo.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS org_members_select_scoped ON public.organization_members;
CREATE POLICY org_members_select_scoped ON public.organization_members
  FOR SELECT
  USING (
    -- Apenas utilizadores com vínculo ACTIVO na organização podem ler esta tabela
    public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) IS NOT NULL
    AND (
      (user_id = public.kudula_current_actor_id() AND is_active = TRUE)
      OR public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
        IN ('org_admin', 'owner', 'analyst')
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_manager'
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      )
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_supervisor'
        AND is_active = TRUE
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
        AND supervisor_id = public.kudula_current_actor_id()
      )
    )
  );

-- INSERT em organization_members: org_admin/owner (qualquer dept/papel) ou dept_manager (seu dept, apenas supervisor/member)
DROP POLICY IF EXISTS org_members_insert_scoped ON public.organization_members;
CREATE POLICY org_members_insert_scoped ON public.organization_members
  FOR INSERT
  WITH CHECK (
    public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_manager'
      AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      AND role IN ('dept_supervisor', 'member')
    )
  );

-- UPDATE em organization_members (revogar/reativar is_active, atualizar papel/supervisor)
DROP POLICY IF EXISTS org_members_update_scoped ON public.organization_members;
CREATE POLICY org_members_update_scoped ON public.organization_members
  FOR UPDATE
  USING (
    public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_manager'
      AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      AND role IN ('dept_supervisor', 'member')
    )
  )
  WITH CHECK (
    public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_manager'
      AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      AND role IN ('dept_supervisor', 'member')
    )
  );

-- ----------------------------------------------------------------------------
-- 5. Políticas RLS em public.documents (Biblioteca Oficial & Controlo de Versões)
--    - Mantém compatibilidade total com documentos individuais (organization_id IS NULL).
--    - Para documentos institucionais (organization_id IS NOT NULL):
--      * Utilizadores revogados (is_active = FALSE) perdem acesso imediato.
--      * Membros activos vêem apenas manuais oficiais (is_official = TRUE) do seu dept.
--      * org_admin/owner vêem todos os manuais (oficiais e arquivados) da org.
--      * dept_manager/dept_supervisor vêem oficiais e arquivados do seu dept.
--      * INSERT/UPDATE (carregar manual oficial e arquivar/substituir is_official = FALSE)
--        permitidos a org_admin/owner (toda a org) e dept_manager/dept_supervisor (seu dept).
-- ----------------------------------------------------------------------------
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS documents_personal_owner_all ON public.documents;
CREATE POLICY documents_personal_owner_all ON public.documents
  FOR ALL
  USING (
    organization_id IS NULL
    AND owner_id = public.kudula_current_actor_id()
  )
  WITH CHECK (
    organization_id IS NULL
    AND owner_id = public.kudula_current_actor_id()
  );

DROP POLICY IF EXISTS documents_inst_select_scoped ON public.documents;
CREATE POLICY documents_inst_select_scoped ON public.documents
  FOR SELECT
  USING (
    organization_id IS NOT NULL
    AND public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) IS NOT NULL
    AND (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
        IN ('org_admin', 'owner', 'analyst')
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
          IN ('dept_manager', 'dept_supervisor')
        AND (
          department_id IS NULL
          OR department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
        )
      )
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'member'
        AND is_official = TRUE
        AND (
          department_id IS NULL
          OR department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
        )
      )
    )
  );

DROP POLICY IF EXISTS documents_inst_insert_scoped ON public.documents;
CREATE POLICY documents_inst_insert_scoped ON public.documents
  FOR INSERT
  WITH CHECK (
    organization_id IS NOT NULL
    AND (
      public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
          IN ('dept_manager', 'dept_supervisor')
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      )
    )
  );

DROP POLICY IF EXISTS documents_inst_update_scoped ON public.documents;
CREATE POLICY documents_inst_update_scoped ON public.documents
  FOR UPDATE
  USING (
    organization_id IS NOT NULL
    AND (
      public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
          IN ('dept_manager', 'dept_supervisor')
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      )
    )
  )
  WITH CHECK (
    organization_id IS NOT NULL
    AND (
      public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
          IN ('dept_manager', 'dept_supervisor')
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 6. Reforço de revogação imediata em mission_progress & missions
--    Garante que um utilizador com is_active = FALSE na organização não lê
--    missões nem progresso dessa organização mesmo sendo o user_id original.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS mission_progress_select_scoped ON public.mission_progress;
CREATE POLICY mission_progress_select_scoped ON public.mission_progress
  FOR SELECT
  USING (
    public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) IS NOT NULL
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
        AND public.kudula_inst_is_supervisor_of(organization_id, public.kudula_current_actor_id(), user_id)
      )
    )
  );
