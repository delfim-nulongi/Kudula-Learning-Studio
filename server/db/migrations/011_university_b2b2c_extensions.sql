-- ============================================================================
-- Kudula Learning Studio — Migration 011: Módulo Universitário / B2B2C
-- 3 Extensões:
--   1. Códigos de Turma / Cadeira (`departments.join_code` & `join_code_active`)
--   2. Activação por Lote (CSV) & Vouchers Institucionais (`license_vouchers`)
--   3. Auditoria de Monografia (TCC) & Modo Pré-Defesa (`thesis_audits`)
-- ============================================================================
-- Compatibilidade:
--   - Requer Migrations 008, 009 e 010.
--   - Mantém 100% intacto o ciclo pré-pago individual (30d / 7d, auto_renew = false,
--     reversão automática para 'free' sem acumulação de dívida).
--   - Referencia public.users(id) e public.documents(id) como TEXT, alinhado
--     ao schema real de Kudula estabelecido na Migration 009.
--   - Totalmente idempotente (seguro para re-execução no Supabase SQL Editor).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Extensão 1 — Códigos de Turma / Cadeira em public.departments
-- ----------------------------------------------------------------------------
ALTER TABLE public.departments
  ADD COLUMN IF NOT EXISTS join_code TEXT,
  ADD COLUMN IF NOT EXISTS join_code_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_departments_join_code_upper
  ON public.departments (UPPER(join_code))
  WHERE join_code IS NOT NULL AND LENGTH(TRIM(join_code)) > 0;

CREATE INDEX IF NOT EXISTS idx_departments_join_code_active
  ON public.departments (UPPER(join_code))
  WHERE join_code IS NOT NULL AND join_code_active = TRUE AND is_active = TRUE;

-- Permite a dept_manager e dept_supervisor gerir join_code do seu próprio departamento
DROP POLICY IF EXISTS dept_update_join_code_scoped ON public.departments;
CREATE POLICY dept_update_join_code_scoped ON public.departments
  FOR UPDATE
  USING (
    public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
        IN ('dept_manager', 'dept_supervisor')
      AND id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
    )
  )
  WITH CHECK (
    public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
        IN ('dept_manager', 'dept_supervisor')
      AND id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
    )
  );

-- ----------------------------------------------------------------------------
-- 2. Extensão 2 — Tabela: public.license_vouchers (+ registo de resgates)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.license_vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  code TEXT NOT NULL UNIQUE,
  plan_tier TEXT NOT NULL
    CHECK (plan_tier IN ('exam_mode', 'academic', 'pro', 'premium')),
  duration_days INTEGER NOT NULL
    CHECK (duration_days IN (7, 30, 90, 180)),
  max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_license_vouchers_org_active
  ON public.license_vouchers (organization_id, is_active, expires_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_license_vouchers_code_upper
  ON public.license_vouchers (UPPER(code));

CREATE TABLE IF NOT EXISTS public.license_voucher_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id UUID NOT NULL REFERENCES public.license_vouchers(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_tier TEXT NOT NULL,
  duration_days INTEGER NOT NULL,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_voucher_redemption_user UNIQUE (voucher_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_voucher_redemptions_org_user
  ON public.license_voucher_redemptions (organization_id, user_id);

ALTER TABLE public.license_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.license_voucher_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vouchers_select_scoped ON public.license_vouchers;
CREATE POLICY vouchers_select_scoped ON public.license_vouchers
  FOR SELECT
  USING (
    public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
      IN ('org_admin', 'owner', 'analyst')
    OR (
      public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_manager'
      AND (
        department_id IS NULL
        OR department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      )
    )
  );

DROP POLICY IF EXISTS vouchers_insert_org_admin ON public.license_vouchers;
CREATE POLICY vouchers_insert_org_admin ON public.license_vouchers
  FOR INSERT
  WITH CHECK (
    public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
  );

DROP POLICY IF EXISTS vouchers_update_org_admin ON public.license_vouchers;
CREATE POLICY vouchers_update_org_admin ON public.license_vouchers
  FOR UPDATE
  USING (
    public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
  )
  WITH CHECK (
    public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
  );

DROP POLICY IF EXISTS voucher_redemptions_select_scoped ON public.license_voucher_redemptions;
CREATE POLICY voucher_redemptions_select_scoped ON public.license_voucher_redemptions
  FOR SELECT
  USING (
    user_id = public.kudula_current_actor_id()
    OR public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
      IN ('org_admin', 'owner', 'analyst')
  );

-- ----------------------------------------------------------------------------
-- 3. Extensão 3 — Tabela: public.thesis_audits (Auditoria de TCC & Pré-Defesa)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.thesis_audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  advisor_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  thesis_document_id TEXT REFERENCES public.documents(id) ON DELETE SET NULL,
  reference_document_ids TEXT[] NOT NULL DEFAULT '{}',
  citation_audit_score NUMERIC(5,2) NOT NULL DEFAULT 0
    CHECK (citation_audit_score >= 0 AND citation_audit_score <= 100),
  flagged_citations_count INTEGER NOT NULL DEFAULT 0 CHECK (flagged_citations_count >= 0),
  audit_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  pre_defense_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  pre_defense_score NUMERIC(5,2)
    CHECK (pre_defense_score IS NULL OR (pre_defense_score >= 0 AND pre_defense_score <= 100)),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'reviewed', 'ready_for_defense', 'needs_revision')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_thesis_audits_org_dept
  ON public.thesis_audits (organization_id, department_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_thesis_audits_student
  ON public.thesis_audits (organization_id, student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_thesis_audits_advisor
  ON public.thesis_audits (organization_id, advisor_id)
  WHERE advisor_id IS NOT NULL;

ALTER TABLE public.thesis_audits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS thesis_audits_select_scoped ON public.thesis_audits;
CREATE POLICY thesis_audits_select_scoped ON public.thesis_audits
  FOR SELECT
  USING (
    public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) IS NOT NULL
    AND (
      student_id = public.kudula_current_actor_id()
      OR public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
        IN ('org_admin', 'owner', 'analyst')
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_manager'
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      )
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_supervisor'
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
        AND (
          advisor_id = public.kudula_current_actor_id()
          OR public.kudula_inst_is_supervisor_of(organization_id, public.kudula_current_actor_id(), student_id)
        )
      )
    )
  );

DROP POLICY IF EXISTS thesis_audits_insert_scoped ON public.thesis_audits;
CREATE POLICY thesis_audits_insert_scoped ON public.thesis_audits
  FOR INSERT
  WITH CHECK (
    public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) IS NOT NULL
    AND (
      (
        student_id = public.kudula_current_actor_id()
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      )
      OR public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id())
          IN ('dept_manager', 'dept_supervisor')
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      )
    )
  );

DROP POLICY IF EXISTS thesis_audits_update_scoped ON public.thesis_audits;
CREATE POLICY thesis_audits_update_scoped ON public.thesis_audits
  FOR UPDATE
  USING (
    public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) IS NOT NULL
    AND (
      student_id = public.kudula_current_actor_id()
      OR public.kudula_inst_can_manage_org(organization_id, public.kudula_current_actor_id())
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_manager'
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
      )
      OR (
        public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) = 'dept_supervisor'
        AND department_id = public.kudula_inst_active_dept(organization_id, public.kudula_current_actor_id())
        AND (
          advisor_id = public.kudula_current_actor_id()
          OR public.kudula_inst_is_supervisor_of(organization_id, public.kudula_current_actor_id(), student_id)
        )
      )
    )
  )
  WITH CHECK (
    public.kudula_inst_active_role(organization_id, public.kudula_current_actor_id()) IS NOT NULL
  );

-- ----------------------------------------------------------------------------
-- 4. Seed de Demonstração (1 Universidade, 1 Turma com join_code, Vouchers, 2 TCCs)
-- ----------------------------------------------------------------------------
INSERT INTO public.organizations (id, name, slug, org_type, plan_tier, max_seats, is_active)
VALUES (
  '11111111-1111-4111-8111-111111111103',
  'UAN — Faculdade de Economia',
  'uan-faculdade-economia',
  'university',
  'institutional',
  250,
  TRUE
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  org_type = 'university',
  is_active = TRUE;

INSERT INTO public.departments (
  id, organization_id, name, slug, is_active, join_code, join_code_active
)
VALUES (
  '22222222-2222-4222-8222-222222222221',
  '11111111-1111-4111-8111-111111111103',
  'Licenciatura em Finanças e Contabilidade',
  'licenciatura-financas-contabilidade',
  TRUE,
  'UAN-FIN-2027',
  TRUE
)
ON CONFLICT (id) DO UPDATE SET
  join_code = COALESCE(public.departments.join_code, EXCLUDED.join_code),
  join_code_active = TRUE;

-- Lote de Vouchers Institucionais de demonstração
INSERT INTO public.license_vouchers (
  id, organization_id, department_id, code, plan_tier, duration_days, max_uses, used_count, expires_at, is_active
)
VALUES
  (
    '77777777-7777-4777-8777-777777777701',
    '11111111-1111-4111-8111-111111111103',
    '22222222-2222-4222-8222-222222222221',
    'UAN-FIN-2027-TURMA',
    'academic',
    90,
    50,
    4,
    NOW() + INTERVAL '120 days',
    TRUE
  ),
  (
    '77777777-7777-4777-8777-777777777702',
    '11111111-1111-4111-8111-111111111103',
    '22222222-2222-4222-8222-222222222221',
    'UAN-TCC-PRO-001',
    'pro',
    180,
    1,
    0,
    NOW() + INTERVAL '90 days',
    TRUE
  ),
  (
    '77777777-7777-4777-8777-777777777703',
    '11111111-1111-4111-8111-111111111103',
    '22222222-2222-4222-8222-222222222221',
    'UAN-EXAME-7D-01',
    'exam_mode',
    7,
    20,
    2,
    NOW() + INTERVAL '45 days',
    TRUE
  )
ON CONFLICT (code) DO NOTHING;

-- Seed de contas universitárias e 2 Auditorias de TCC (apenas se as contas demo existirem/forem inseridas)
INSERT INTO public.users (id, name, email, role, profile_type, onboarding_completed)
VALUES
  ('usr_uan_reitor', 'Prof. Dr. Amílcar Sebastião', 'reitoria@uan.ao', 'user', 'teacher', TRUE),
  ('usr_uan_coord', 'Profa. Esperança Domingos', 'coordenador.financas@uan.ao', 'user', 'teacher', TRUE),
  ('usr_uan_orientador', 'Dr. Ernesto Kalunga', 'orientador.financas@uan.ao', 'user', 'teacher', TRUE),
  ('usr_uan_est_1', 'Cláudia Ndala', 'claudia.ndala@uan.ao', 'user', 'university', TRUE),
  ('usr_uan_est_2', 'Mateus Kiala', 'mateus.kiala@uan.ao', 'user', 'university', TRUE)
ON CONFLICT (id) DO NOTHING;

UPDATE public.departments
SET manager_user_id = 'usr_uan_coord'
WHERE id = '22222222-2222-4222-8222-222222222221'
  AND manager_user_id IS NULL;

INSERT INTO public.organization_members (id, organization_id, department_id, user_id, role, supervisor_id, is_active)
VALUES
  ('33333333-3333-4333-8333-333333333401', '11111111-1111-4111-8111-111111111103', NULL, 'usr_uan_reitor', 'org_admin', NULL, TRUE),
  ('33333333-3333-4333-8333-333333333402', '11111111-1111-4111-8111-111111111103', '22222222-2222-4222-8222-222222222211', 'usr_uan_coord', 'dept_manager', NULL, TRUE),
  ('33333333-3333-4333-8333-333333333403', '11111111-1111-4111-8111-111111111103', '22222222-2222-4222-8222-222222222211', 'usr_uan_orientador', 'dept_supervisor', NULL, TRUE),
  ('33333333-3333-4333-8333-333333333404', '11111111-1111-4111-8111-111111111103', '22222222-2222-4222-8222-222222222211', 'usr_uan_est_1', 'member', 'usr_uan_orientador', TRUE),
  ('33333333-3333-4333-8333-333333333405', '11111111-1111-4111-8111-111111111103', '22222222-2222-4222-8222-222222222211', 'usr_uan_est_2', 'member', 'usr_uan_orientador', TRUE)
ON CONFLICT (organization_id, user_id) DO NOTHING;

INSERT INTO public.thesis_audits (
  id, organization_id, department_id, student_id, advisor_id, title,
  citation_audit_score, flagged_citations_count, audit_summary, pre_defense_questions,
  pre_defense_score, status
)
VALUES
  (
    '88888888-8888-4888-8888-888888888801',
    '11111111-1111-4111-8111-111111111103',
    '22222222-2222-4222-8222-222222222211',
    'usr_uan_est_1',
    'usr_uan_orientador',
    'Impacto da Inclusão Financeira Digital nas PMEs de Luanda (2021–2026)',
    88.00,
    2,
    '[
      {"id":"cit_1","page":14,"excerpt":"O volume de pagamentos via Multicaixa Express cresceu 64% entre 2022 e 2025.","issue":"Indicar o relatório anual específico do BNA e a página exacta da tabela estatística.","severity":"medium","resolved":false},
      {"id":"cit_2","page":31,"excerpt":"Mais de 70% das microempresas entrevistadas reportam redução de custos de caixa.","issue":"Explicitar o tamanho da amostra (n) e o intervalo de confiança no capítulo metodológico.","severity":"low","resolved":false}
    ]'::jsonb,
    '[
      {"id":"q_1","category":"Metodologia","question":"Como garantiu a representatividade da amostra de PMEs nos diferentes municípios de Luanda?","answer":"Foi aplicada amostragem estratificada por sector (comércio, serviços e indústria leve) em 5 municípios com n=142 empresas.","score":86,"feedback":"Boa delimitação estatística; mencione o erro amostral na apresentação oral."},
      {"id":"q_2","category":"Fundamentação","question":"Qual a principal limitação do uso exclusivo de dados secundários do BNA na sua análise?","answer":"A desagregação municipal não é publicada trimestralmente, exigindo cruzamento com o inquérito primário.","score":82,"feedback":"Resposta sólida e crítica."}
    ]'::jsonb,
    84.00,
    'ready_for_defense'
  ),
  (
    '88888888-8888-4888-8888-888888888802',
    '11111111-1111-4111-8111-111111111103',
    '22222222-2222-4222-8222-222222222211',
    'usr_uan_est_2',
    'usr_uan_orientador',
    'Gestão de Tesouraria e Risco Cambial no Sector Bancário Angolano',
    64.00,
    6,
    '[
      {"id":"cit_m1","page":9,"excerpt":"A volatilidade cambial reduziu a margem financeira líquida em todos os bancos comerciais.","issue":"Afirmação generalista sem citação bibliográfica nem indicação de fonte/página identificável.","severity":"high","resolved":false},
      {"id":"cit_m2","page":22,"excerpt":"Segundo Basileia III, os requisitos de liquidez obrigam a cobertura de 150% em divisas.","issue":"Imprecisão normativa: o rácio LCR de Basileia III define mínimo de 100%, citar norma BNA aplicável.","severity":"high","resolved":false},
      {"id":"cit_m3","page":27,"excerpt":"Os instrumentos de hedging cambial são amplamente utilizados pelas tesourarias locais.","issue":"Sem referência empírica ou relatório de mercado que sustente a afirmação.","severity":"medium","resolved":false}
    ]'::jsonb,
    '[
      {"id":"qm_1","category":"Regulação","question":"Qual é a diferença prática entre o LCR de Basileia III e os avisos prudenciais do BNA?","answer":"Ambos medem liquidez de curto prazo em 30 dias.","score":58,"feedback":"Resposta incompleta: faltou detalhar activos líquidos de alta qualidade e limites de posição cambial do BNA."},
      {"id":"qm_2","category":"Resultados","question":"Como isolou o efeito da taxa de juro de referência da variação cambial no modelo?","answer":"Comparando os balanços anuais dos bancos.","score":66,"feedback":"Necessita especificação econométrica mais rigorosa."}
    ]'::jsonb,
    62.00,
    'needs_revision'
  )
ON CONFLICT (id) DO NOTHING;
