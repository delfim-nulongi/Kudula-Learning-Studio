/**
 * Kudula Learning Studio — Institutional / Corporate Panel Service (Phase 1 MVP)
 *
 * Implements strict server-side multi-tenant RBAC across 4 hierarchical roles:
 *   - org_admin (extensible for owner / analyst) -> all departments in organization
 *   - dept_manager -> full assigned department
 *   - dept_supervisor -> strictly their assigned team (supervisor_id = current_user_id)
 *   - member -> strictly their own missions and official documents
 *
 * Persistence priority:
 *   1. PostgreSQL via DATABASE_URL (`dbQuery` / `withDbTransaction`) — parameterized SQL
 *   2. Supabase Service Role REST (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`)
 *   3. Hydrated in-memory TW.TWINS pilot dataset (preview fallback when DB not migrated yet)
 */
import crypto from 'node:crypto';
import type {
  CreateMissionInput,
  CreateMissionResponse,
  CriticalTopicStat,
  DepartmentComparativeRow,
  DepartmentDetailResponse,
  DepartmentMemberProgressRow,
  InstitutionalAlertsResponse,
  InstitutionalContextResponse,
  InstitutionalDepartmentOption,
  InstitutionalExecutiveOverview,
  InstitutionalMembership,
  InstitutionalMissionSummary,
  MemberMissionItem,
  MemberMissionsResponse,
  MissionProgressStatus,
  OfficialDocumentOption,
  OrgMemberRole,
  OrgPlanTier,
  OrgType,
  RiskAlertItem,
  UserProfile,
} from '../../src/types/contracts.ts';
import {
  computeReadinessStatus,
  getRoleDisplayLabel,
} from '../../src/lib/institutional/orgLabels.ts';
import { dbQuery, isDatabaseReady, withDbTransaction } from '../db/postgres.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import {
  createDefaultOnboardingState,
  DEFAULT_SAFETY_PROFILE,
  DEFAULT_USER_PREFERENCES,
  foundationStore,
} from '../repositories/store.ts';
import { getSupabaseServiceConfig } from './supabaseAccountPersistence.ts';

// ----------------------------------------------------------------------------
// Internal normalized record types
// ----------------------------------------------------------------------------

interface OrgRecord {
  id: string;
  name: string;
  slug: string;
  orgType: OrgType;
  planTier: OrgPlanTier;
  maxSeats: number;
  isActive: boolean;
}

interface DeptRecord {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  managerUserId: string | null;
  isActive: boolean;
}

interface MemberRecord {
  id: string;
  organizationId: string;
  departmentId: string | null;
  userId: string;
  role: OrgMemberRole;
  supervisorId: string | null;
  isActive: boolean;
  joinedAt: string;
}

interface MissionRecord {
  id: string;
  organizationId: string;
  departmentId: string;
  documentId: string;
  title: string;
  description: string | null;
  minScore: number;
  dueAt: string;
  createdBy: string;
  isActive: boolean;
  createdAt: string;
}

interface ProgressRecord {
  id: string;
  organizationId: string;
  departmentId: string;
  missionId: string;
  userId: string;
  status: MissionProgressStatus;
  bestScore: number;
  attempts: number;
  lastAccessAt: string | null;
  completedAt: string | null;
}

interface LearningEventRecord {
  id: string;
  organizationId: string;
  departmentId: string;
  missionId: string | null;
  userId: string;
  topic: string;
  eventType: 'question' | 'quiz_error';
  createdAt: string;
}

interface UserLite {
  id: string;
  name: string;
  email: string;
}

interface InstitutionalDataset {
  organizations: OrgRecord[];
  departments: DeptRecord[];
  members: MemberRecord[];
  missions: MissionRecord[];
  progress: ProgressRecord[];
  events: LearningEventRecord[];
  officialDocuments: OfficialDocumentOption[];
  usersById: Map<string, UserLite>;
}

const TW_TWINS_ORG_ID = '11111111-1111-4111-8111-111111111101';
const ISK_ORG_ID = '11111111-1111-4111-8111-111111111102';
const DEPT_FIN_ID = '22222222-2222-4222-8222-222222222201';
const DEPT_RH_ID = '22222222-2222-4222-8222-222222222202';
const DEPT_COM_ID = '22222222-2222-4222-8222-222222222203';
const DEPT_ENG_ID = '22222222-2222-4222-8222-222222222211';

// Precomputed scrypt hash matching 009_institutional_panel_phase1.sql (pilot demo preview only)
const PILOT_DEMO_SCRYPT_HASH =
  '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae';

const PILOT_USERS_SEED: Array<{
  id: string;
  email: string;
  name: string;
  role: 'researcher' | 'student';
  courseOrFocus: string;
}> = [
  { id: 'usr_tw_admin', email: 'director@twtwins.ao', name: 'Carlos Mateus', role: 'researcher', courseOrFocus: 'Direcção Geral' },
  { id: 'usr_tw_mgr_fin', email: 'gestor.financas@twtwins.ao', name: 'Teresa Ndombaxi', role: 'researcher', courseOrFocus: 'Finanças' },
  { id: 'usr_tw_sup_fin', email: 'supervisor.financas@twtwins.ao', name: 'João Bumba', role: 'researcher', courseOrFocus: 'Finanças' },
  { id: 'usr_tw_mem_1', email: 'estagiario.ana@twtwins.ao', name: 'Ana Kiala', role: 'student', courseOrFocus: 'Finanças' },
  { id: 'usr_tw_mem_2', email: 'colaborador.paulo@twtwins.ao', name: 'Paulo Chicoti', role: 'student', courseOrFocus: 'Finanças' },
  { id: 'usr_tw_mem_3', email: 'estagiario.marta@twtwins.ao', name: 'Marta Lourenço', role: 'student', courseOrFocus: 'Finanças' },
  { id: 'usr_tw_mem_4', email: 'colaborador.david@twtwins.ao', name: 'David Sungo', role: 'student', courseOrFocus: 'Finanças' },
  { id: 'usr_tw_mgr_rh', email: 'gestor.rh@twtwins.ao', name: 'Helena Gaspar', role: 'researcher', courseOrFocus: 'Recursos Humanos' },
  { id: 'usr_tw_mem_5', email: 'estagiario.sofia@twtwins.ao', name: 'Sofia Domingos', role: 'student', courseOrFocus: 'Recursos Humanos' },
  { id: 'usr_tw_mem_6', email: 'colaborador.rui@twtwins.ao', name: 'Rui Teixeira', role: 'student', courseOrFocus: 'Recursos Humanos' },
  { id: 'usr_tw_mgr_com', email: 'gestor.comercial@twtwins.ao', name: 'Ernesto Manuel', role: 'researcher', courseOrFocus: 'Comercial' },
  { id: 'usr_tw_mem_7', email: 'comercial.ines@twtwins.ao', name: 'Inês Tavares', role: 'student', courseOrFocus: 'Comercial' },
  { id: 'usr_tw_mem_8', email: 'comercial.andre@twtwins.ao', name: 'André Quissanga', role: 'student', courseOrFocus: 'Comercial' },
];

function isoOffsetDays(daysDelta: number): string {
  return new Date(Date.now() + daysDelta * 24 * 60 * 60 * 1000).toISOString();
}

function isoOffsetHours(hoursDelta: number): string {
  return new Date(Date.now() + hoursDelta * 60 * 60 * 1000).toISOString();
}

function createPilotMemoryDataset(): InstitutionalDataset {
  const usersById = new Map<string, UserLite>();
  for (const u of PILOT_USERS_SEED) {
    usersById.set(u.id, { id: u.id, name: u.name, email: u.email });
  }

  return {
    organizations: [
      {
        id: TW_TWINS_ORG_ID,
        name: 'TW.TWINS',
        slug: 'tw-twins',
        orgType: 'corporate',
        planTier: 'pilot',
        maxSeats: 50,
        isActive: true,
      },
      {
        id: ISK_ORG_ID,
        name: 'Instituto Superior Kudula',
        slug: 'instituto-superior-kudula',
        orgType: 'university',
        planTier: 'pilot',
        maxSeats: 120,
        isActive: true,
      },
    ],
    departments: [
      { id: DEPT_FIN_ID, organizationId: TW_TWINS_ORG_ID, name: 'Finanças', slug: 'financas', managerUserId: 'usr_tw_mgr_fin', isActive: true },
      { id: DEPT_RH_ID, organizationId: TW_TWINS_ORG_ID, name: 'RH', slug: 'rh', managerUserId: 'usr_tw_mgr_rh', isActive: true },
      { id: DEPT_COM_ID, organizationId: TW_TWINS_ORG_ID, name: 'Comercial', slug: 'comercial', managerUserId: 'usr_tw_mgr_com', isActive: true },
      { id: DEPT_ENG_ID, organizationId: ISK_ORG_ID, name: 'Engenharia Informática', slug: 'engenharia-informatica', managerUserId: 'usr_tw_admin', isActive: true },
    ],
    members: [
      { id: '33333333-3333-4333-8333-333333333301', organizationId: TW_TWINS_ORG_ID, departmentId: null, userId: 'usr_tw_admin', role: 'org_admin', supervisorId: null, isActive: true, joinedAt: isoOffsetDays(-45) },
      { id: '33333333-3333-4333-8333-333333333302', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, userId: 'usr_tw_mgr_fin', role: 'dept_manager', supervisorId: null, isActive: true, joinedAt: isoOffsetDays(-40) },
      { id: '33333333-3333-4333-8333-333333333303', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, userId: 'usr_tw_sup_fin', role: 'dept_supervisor', supervisorId: 'usr_tw_mgr_fin', isActive: true, joinedAt: isoOffsetDays(-35) },
      { id: '33333333-3333-4333-8333-333333333304', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, userId: 'usr_tw_mem_1', role: 'member', supervisorId: 'usr_tw_sup_fin', isActive: true, joinedAt: isoOffsetDays(-25) },
      { id: '33333333-3333-4333-8333-333333333305', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, userId: 'usr_tw_mem_2', role: 'member', supervisorId: 'usr_tw_sup_fin', isActive: true, joinedAt: isoOffsetDays(-24) },
      { id: '33333333-3333-4333-8333-333333333306', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, userId: 'usr_tw_mem_3', role: 'member', supervisorId: 'usr_tw_sup_fin', isActive: true, joinedAt: isoOffsetDays(-22) },
      { id: '33333333-3333-4333-8333-333333333307', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, userId: 'usr_tw_mem_4', role: 'member', supervisorId: 'usr_tw_mgr_fin', isActive: true, joinedAt: isoOffsetDays(-20) },
      { id: '33333333-3333-4333-8333-333333333308', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_RH_ID, userId: 'usr_tw_mgr_rh', role: 'dept_manager', supervisorId: null, isActive: true, joinedAt: isoOffsetDays(-38) },
      { id: '33333333-3333-4333-8333-333333333309', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_RH_ID, userId: 'usr_tw_mem_5', role: 'member', supervisorId: 'usr_tw_mgr_rh', isActive: true, joinedAt: isoOffsetDays(-19) },
      { id: '33333333-3333-4333-8333-333333333310', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_RH_ID, userId: 'usr_tw_mem_6', role: 'member', supervisorId: 'usr_tw_mgr_rh', isActive: true, joinedAt: isoOffsetDays(-18) },
      { id: '33333333-3333-4333-8333-333333333311', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_COM_ID, userId: 'usr_tw_mgr_com', role: 'dept_manager', supervisorId: null, isActive: true, joinedAt: isoOffsetDays(-36) },
      { id: '33333333-3333-4333-8333-333333333312', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_COM_ID, userId: 'usr_tw_mem_7', role: 'member', supervisorId: 'usr_tw_mgr_com', isActive: true, joinedAt: isoOffsetDays(-17) },
      { id: '33333333-3333-4333-8333-333333333313', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_COM_ID, userId: 'usr_tw_mem_8', role: 'member', supervisorId: 'usr_tw_mgr_com', isActive: true, joinedAt: isoOffsetDays(-16) },
      { id: '33333333-3333-4333-8333-333333333399', organizationId: ISK_ORG_ID, departmentId: null, userId: 'usr_tw_admin', role: 'org_admin', supervisorId: null, isActive: true, joinedAt: isoOffsetDays(-30) },
    ],
    officialDocuments: [
      {
        id: 'doc_tw_fin_01',
        title: 'Manual de Fecho Contabilístico e Conciliação Bancária',
        originalFilename: 'manual-fecho-contabilistico-v2.1.pdf',
        versionLabel: 'v2.1',
        discipline: 'Finanças',
        departmentId: DEPT_FIN_ID,
        isOfficial: true,
        updatedAt: isoOffsetDays(-10),
      },
      {
        id: 'doc_tw_fin_02',
        title: 'Política de Controlo Interno e Auditoria Fiscal (AGT)',
        originalFilename: 'politica-controlo-interno-agt-v1.4.pdf',
        versionLabel: 'v1.4',
        discipline: 'Finanças',
        departmentId: DEPT_FIN_ID,
        isOfficial: true,
        updatedAt: isoOffsetDays(-8),
      },
      {
        id: 'doc_tw_rh_01',
        title: 'Código de Conduta, Ética e Lei Geral do Trabalho',
        originalFilename: 'codigo-conduta-lgt-v3.0.pdf',
        versionLabel: 'v3.0',
        discipline: 'RH',
        departmentId: DEPT_RH_ID,
        isOfficial: true,
        updatedAt: isoOffsetDays(-14),
      },
      {
        id: 'doc_tw_com_01',
        title: 'Playbook Comercial B2B e Gestão de Propostas',
        originalFilename: 'playbook-comercial-b2b-v1.2.pdf',
        versionLabel: 'v1.2',
        discipline: 'Comercial',
        departmentId: DEPT_COM_ID,
        isOfficial: true,
        updatedAt: isoOffsetDays(-6),
      },
      {
        id: 'doc_isk_eng_01',
        title: 'Guia Curricular de Algoritmos e Estruturas de Dados',
        originalFilename: 'guia-algoritmos-ed-v1.0.pdf',
        versionLabel: 'v1.0',
        discipline: 'Engenharia Informática',
        departmentId: DEPT_ENG_ID,
        isOfficial: true,
        updatedAt: isoOffsetDays(-5),
      },
    ],
    missions: [
      {
        id: '44444444-4444-4444-8444-444444444401',
        organizationId: TW_TWINS_ORG_ID,
        departmentId: DEPT_FIN_ID,
        documentId: 'doc_tw_fin_01',
        title: 'Certificação de Fecho Contabilístico Mensal',
        description:
          'Ler o manual oficial de fecho contabilístico, esclarecer dúvidas sobre conciliação bancária com o Tutor Kudu e atingir no mínimo 75% na avaliação.',
        minScore: 75,
        dueAt: isoOffsetDays(6),
        createdBy: 'usr_tw_mgr_fin',
        isActive: true,
        createdAt: isoOffsetDays(-12),
      },
      {
        id: '44444444-4444-4444-8444-444444444402',
        organizationId: TW_TWINS_ORG_ID,
        departmentId: DEPT_RH_ID,
        documentId: 'doc_tw_rh_01',
        title: 'Onboarding Ética & Lei Geral do Trabalho',
        description:
          'Estudar o Código de Conduta e os procedimentos disciplinares da LGT e alcançar 80% no simulado.',
        minScore: 80,
        dueAt: isoOffsetDays(4),
        createdBy: 'usr_tw_mgr_rh',
        isActive: true,
        createdAt: isoOffsetDays(-10),
      },
      {
        id: '44444444-4444-4444-8444-444444444403',
        organizationId: TW_TWINS_ORG_ID,
        departmentId: DEPT_COM_ID,
        documentId: 'doc_tw_com_01',
        title: 'Domínio do Playbook Comercial B2B',
        description: null,
        minScore: 75,
        dueAt: isoOffsetDays(9),
        createdBy: 'usr_tw_mgr_com',
        isActive: true,
        createdAt: isoOffsetDays(-9),
      },
    ],
    progress: [
      { id: '55555555-5555-4555-8555-555555555501', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_1', status: 'completed', bestScore: 88, attempts: 2, lastAccessAt: isoOffsetHours(-6), completedAt: isoOffsetDays(-1) },
      { id: '55555555-5555-4555-8555-555555555502', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_2', status: 'overdue', bestScore: 58, attempts: 3, lastAccessAt: isoOffsetDays(-7), completedAt: null },
      { id: '55555555-5555-4555-8555-555555555503', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_3', status: 'in_progress', bestScore: 68, attempts: 1, lastAccessAt: isoOffsetDays(-1), completedAt: null },
      { id: '55555555-5555-4555-8555-555555555504', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_4', status: 'completed', bestScore: 82, attempts: 1, lastAccessAt: isoOffsetHours(-12), completedAt: isoOffsetDays(-2) },
      { id: '55555555-5555-4555-8555-555555555505', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_RH_ID, missionId: '44444444-4444-4444-8444-444444444402', userId: 'usr_tw_mem_5', status: 'completed', bestScore: 91, attempts: 1, lastAccessAt: isoOffsetHours(-4), completedAt: isoOffsetDays(-1) },
      { id: '55555555-5555-4555-8555-555555555506', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_RH_ID, missionId: '44444444-4444-4444-8444-444444444402', userId: 'usr_tw_mem_6', status: 'overdue', bestScore: 52, attempts: 2, lastAccessAt: isoOffsetDays(-6), completedAt: null },
      { id: '55555555-5555-4555-8555-555555555507', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_COM_ID, missionId: '44444444-4444-4444-8444-444444444403', userId: 'usr_tw_mem_7', status: 'completed', bestScore: 84, attempts: 1, lastAccessAt: isoOffsetHours(-8), completedAt: isoOffsetDays(-1) },
      { id: '55555555-5555-4555-8555-555555555508', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_COM_ID, missionId: '44444444-4444-4444-8444-444444444403', userId: 'usr_tw_mem_8', status: 'in_progress', bestScore: 71, attempts: 1, lastAccessAt: isoOffsetDays(-2), completedAt: null },
    ],
    events: [
      { id: '66666666-6666-4666-8666-666666666601', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_2', topic: 'Conciliação Bancária & Diferenças Cambiais', eventType: 'quiz_error', createdAt: isoOffsetDays(-7) },
      { id: '66666666-6666-4666-8666-666666666602', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_2', topic: 'Conciliação Bancária & Diferenças Cambiais', eventType: 'quiz_error', createdAt: isoOffsetDays(-7) },
      { id: '66666666-6666-4666-8666-666666666603', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_3', topic: 'Conciliação Bancária & Diferenças Cambiais', eventType: 'quiz_error', createdAt: isoOffsetDays(-2) },
      { id: '66666666-6666-4666-8666-666666666604', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_1', topic: 'Conciliação Bancária & Diferenças Cambiais', eventType: 'quiz_error', createdAt: isoOffsetDays(-3) },
      { id: '66666666-6666-4666-8666-666666666605', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_2', topic: 'Retenção na Fonte & Apuramento de IVA (AGT)', eventType: 'quiz_error', createdAt: isoOffsetDays(-8) },
      { id: '66666666-6666-4666-8666-666666666606', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_3', topic: 'Retenção na Fonte & Apuramento de IVA (AGT)', eventType: 'quiz_error', createdAt: isoOffsetDays(-1) },
      { id: '66666666-6666-4666-8666-666666666607', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_4', topic: 'Retenção na Fonte & Apuramento de IVA (AGT)', eventType: 'quiz_error', createdAt: isoOffsetDays(-2) },
      { id: '66666666-6666-4666-8666-666666666608', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_2', topic: 'Mapa de Amortizações e Imobilizado', eventType: 'quiz_error', createdAt: isoOffsetDays(-7) },
      { id: '66666666-6666-4666-8666-666666666609', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_3', topic: 'Mapa de Amortizações e Imobilizado', eventType: 'quiz_error', createdAt: isoOffsetDays(-2) },
      { id: '66666666-6666-4666-8666-666666666610', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_RH_ID, missionId: '44444444-4444-4444-8444-444444444402', userId: 'usr_tw_mem_6', topic: 'Procedimentos Disciplinares na LGT', eventType: 'quiz_error', createdAt: isoOffsetDays(-6) },
      { id: '66666666-6666-4666-8666-666666666611', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_RH_ID, missionId: '44444444-4444-4444-8444-444444444402', userId: 'usr_tw_mem_6', topic: 'Procedimentos Disciplinares na LGT', eventType: 'quiz_error', createdAt: isoOffsetDays(-6) },
      { id: '66666666-6666-4666-8666-666666666612', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_COM_ID, missionId: '44444444-4444-4444-8444-444444444403', userId: 'usr_tw_mem_8', topic: 'Política de Descontos e Margem Mínima B2B', eventType: 'quiz_error', createdAt: isoOffsetDays(-2) },
      { id: '66666666-6666-4666-8666-666666666621', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_1', topic: 'Conciliação Bancária & Diferenças Cambiais', eventType: 'question', createdAt: isoOffsetDays(-1) },
      { id: '66666666-6666-4666-8666-666666666622', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_3', topic: 'Retenção na Fonte & Apuramento de IVA (AGT)', eventType: 'question', createdAt: isoOffsetDays(-1) },
      { id: '66666666-6666-4666-8666-666666666623', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_2', topic: 'Mapa de Amortizações e Imobilizado', eventType: 'question', createdAt: isoOffsetDays(-7) },
      { id: '66666666-6666-4666-8666-666666666624', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_FIN_ID, missionId: '44444444-4444-4444-8444-444444444401', userId: 'usr_tw_mem_4', topic: 'Fecho Contabilístico Mensal', eventType: 'question', createdAt: isoOffsetDays(-2) },
      { id: '66666666-6666-4666-8666-666666666625', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_RH_ID, missionId: '44444444-4444-4444-8444-444444444402', userId: 'usr_tw_mem_5', topic: 'Código de Conduta e Conflito de Interesses', eventType: 'question', createdAt: isoOffsetDays(-1) },
      { id: '66666666-6666-4666-8666-666666666626', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_RH_ID, missionId: '44444444-4444-4444-8444-444444444402', userId: 'usr_tw_mem_6', topic: 'Procedimentos Disciplinares na LGT', eventType: 'question', createdAt: isoOffsetDays(-6) },
      { id: '66666666-6666-4666-8666-666666666627', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_COM_ID, missionId: '44444444-4444-4444-8444-444444444403', userId: 'usr_tw_mem_7', topic: 'SLA de Propostas Empresariais', eventType: 'question', createdAt: isoOffsetDays(-1) },
      { id: '66666666-6666-4666-8666-666666666628', organizationId: TW_TWINS_ORG_ID, departmentId: DEPT_COM_ID, missionId: '44444444-4444-4444-8444-444444444403', userId: 'usr_tw_mem_8', topic: 'Política de Descontos e Margem Mínima B2B', eventType: 'question', createdAt: isoOffsetDays(-2) },
    ],
    usersById,
  };
}

let memoryDataset: InstitutionalDataset | null = null;
let pilotAccountsSeededInMemory = false;

function getMemoryDataset(): InstitutionalDataset {
  if (!memoryDataset) {
    memoryDataset = createPilotMemoryDataset();
  }
  return memoryDataset;
}

/**
 * Hydrates TW.TWINS demo accounts into the in-memory auth store in non-production
 * preview mode so all 4 hierarchical roles can sign in immediately without DB setup.
 */
export function ensureInstitutionalPilotAccountsSeeded(): void {
  if (pilotAccountsSeededInMemory) return;
  if (process.env.NODE_ENV === 'production' && process.env.KUDULA_ENABLE_INSTITUTIONAL_DEMO !== 'true') {
    return;
  }
  pilotAccountsSeededInMemory = true;

  const now = new Date().toISOString();
  for (const seed of PILOT_USERS_SEED) {
    const existing = foundationStore.userRepo.findById(seed.id) ?? foundationStore.userRepo.findByEmail(seed.email);
    if (!existing) {
      const onboarding = createDefaultOnboardingState('professional');
      onboarding.status = 'completed';
      onboarding.currentStep = 5;
      onboarding.completedAt = now;
      foundationStore.userRepo.upsert({
        id: seed.id,
        name: seed.name,
        email: seed.email,
        role: seed.role,
        profileType: 'professional',
        institution: 'TW.TWINS',
        courseOrFocus: seed.courseOrFocus,
        preferences: { ...DEFAULT_USER_PREFERENCES },
        safetyProfile: { ...DEFAULT_SAFETY_PROFILE },
        onboarding,
        onboardingCompleted: true,
        onboardingStep: 5,
        onboardingData: onboarding,
        welcomeCardSeen: true,
        createdAt: now,
      });
    }
    if (!foundationStore.credentialRepo.findByUserId(seed.id)) {
      foundationStore.credentialRepo.save({
        userId: seed.id,
        passwordHash: PILOT_DEMO_SCRYPT_HASH,
        passwordHistory: [],
        updatedAt: now,
      });
    }
  }
}

// ----------------------------------------------------------------------------
// Data loading helpers (PostgreSQL -> Supabase REST -> Memory Pilot fallback)
// ----------------------------------------------------------------------------

async function supabaseRestGet<T>(tableAndQuery: string): Promise<T[] | null> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${tableAndQuery}`, {
      method: 'GET',
      headers: {
        apikey: cfg.serviceRoleKey,
        Authorization: `Bearer ${cfg.serviceRoleKey}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as unknown;
    return Array.isArray(json) ? (json as T[]) : null;
  } catch {
    return null;
  }
}

async function supabaseRestInsert<T>(table: string, payload: unknown): Promise<T[] | null> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${table}`, {
      method: 'POST',
      headers: {
        apikey: cfg.serviceRoleKey,
        Authorization: `Bearer ${cfg.serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as unknown;
    return Array.isArray(json) ? (json as T[]) : null;
  } catch {
    return null;
  }
}

async function loadDatasetFromPostgres(): Promise<InstitutionalDataset | null> {
  if (!isDatabaseReady()) return null;
  try {
    const [orgRes, deptRes, memRes, missionRes, progRes, eventRes, docRes, userRes] =
      await Promise.all([
        dbQuery<{
          id: string;
          name: string;
          slug: string;
          org_type: OrgType;
          plan_tier: OrgPlanTier;
          max_seats: number;
          is_active: boolean;
        }>('SELECT id, name, slug, org_type, plan_tier, max_seats, is_active FROM public.organizations WHERE is_active = TRUE ORDER BY created_at ASC'),
        dbQuery<{
          id: string;
          organization_id: string;
          name: string;
          slug: string;
          manager_user_id: string | null;
          is_active: boolean;
        }>('SELECT id, organization_id, name, slug, manager_user_id, is_active FROM public.departments WHERE is_active = TRUE ORDER BY name ASC'),
        dbQuery<{
          id: string;
          organization_id: string;
          department_id: string | null;
          user_id: string;
          role: OrgMemberRole;
          supervisor_id: string | null;
          is_active: boolean;
          joined_at: string;
        }>('SELECT id, organization_id, department_id, user_id, role, supervisor_id, is_active, joined_at FROM public.organization_members WHERE is_active = TRUE'),
        dbQuery<{
          id: string;
          organization_id: string;
          department_id: string;
          document_id: string;
          title: string;
          description: string | null;
          min_score: number;
          due_at: string;
          created_by: string;
          is_active: boolean;
          created_at: string;
        }>('SELECT id, organization_id, department_id, document_id, title, description, min_score, due_at, created_by, is_active, created_at FROM public.missions WHERE is_active = TRUE ORDER BY created_at DESC'),
        dbQuery<{
          id: string;
          organization_id: string;
          department_id: string;
          mission_id: string;
          user_id: string;
          status: MissionProgressStatus;
          best_score: string | number;
          attempts: number;
          last_access_at: string | null;
          completed_at: string | null;
        }>('SELECT id, organization_id, department_id, mission_id, user_id, status, best_score, attempts, last_access_at, completed_at FROM public.mission_progress'),
        dbQuery<{
          id: string;
          organization_id: string;
          department_id: string;
          mission_id: string | null;
          user_id: string;
          topic: string;
          event_type: 'question' | 'quiz_error';
          created_at: string;
        }>('SELECT id, organization_id, department_id, mission_id, user_id, topic, event_type, created_at FROM public.department_learning_events ORDER BY created_at DESC LIMIT 2000'),
        dbQuery<{
          id: string;
          title: string;
          original_filename: string;
          version_label: string | null;
          discipline: string;
          department_id: string | null;
          is_official: boolean | null;
          updated_at: string;
        }>('SELECT id, title, original_filename, version_label, discipline, department_id, is_official, updated_at FROM public.documents WHERE is_official = TRUE ORDER BY updated_at DESC LIMIT 500'),
        dbQuery<{ id: string; name: string; email: string }>(
          'SELECT id, name, email FROM public.users',
        ),
      ]);

    const usersById = new Map<string, UserLite>();
    for (const u of userRes.rows) {
      usersById.set(u.id, { id: u.id, name: u.name, email: u.email });
    }

    return {
      organizations: orgRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        orgType: r.org_type,
        planTier: r.plan_tier,
        maxSeats: Number(r.max_seats),
        isActive: Boolean(r.is_active),
      })),
      departments: deptRes.rows.map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        name: r.name,
        slug: r.slug,
        managerUserId: r.manager_user_id,
        isActive: Boolean(r.is_active),
      })),
      members: memRes.rows.map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        departmentId: r.department_id,
        userId: r.user_id,
        role: r.role,
        supervisorId: r.supervisor_id,
        isActive: Boolean(r.is_active),
        joinedAt: new Date(r.joined_at).toISOString(),
      })),
      missions: missionRes.rows.map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        departmentId: r.department_id,
        documentId: r.document_id,
        title: r.title,
        description: r.description ?? null,
        minScore: Number(r.min_score),
        dueAt: new Date(r.due_at).toISOString(),
        createdBy: r.created_by,
        isActive: Boolean(r.is_active),
        createdAt: new Date(r.created_at).toISOString(),
      })),
      progress: progRes.rows.map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        departmentId: r.department_id,
        missionId: r.mission_id,
        userId: r.user_id,
        status: r.status,
        bestScore: Number(r.best_score),
        attempts: Number(r.attempts),
        lastAccessAt: r.last_access_at ? new Date(r.last_access_at).toISOString() : null,
        completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
      })),
      events: eventRes.rows.map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        departmentId: r.department_id,
        missionId: r.mission_id,
        userId: r.user_id,
        topic: r.topic,
        eventType: r.event_type,
        createdAt: new Date(r.created_at).toISOString(),
      })),
      officialDocuments: docRes.rows.map((r) => ({
        id: r.id,
        title: r.title,
        originalFilename: r.original_filename,
        versionLabel: r.version_label || 'v1.0',
        discipline: r.discipline || 'Geral',
        departmentId: r.department_id,
        isOfficial: Boolean(r.is_official ?? true),
        updatedAt: new Date(r.updated_at).toISOString(),
      })),
      usersById,
    };
  } catch {
    return null;
  }
}

async function loadDatasetFromSupabaseRest(): Promise<InstitutionalDataset | null> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return null;

  const [orgs, depts, members, missions, progress, events, docs, users] = await Promise.all([
    supabaseRestGet<Record<string, unknown>>('organizations?is_active=eq.true&order=created_at.asc'),
    supabaseRestGet<Record<string, unknown>>('departments?is_active=eq.true&order=name.asc'),
    supabaseRestGet<Record<string, unknown>>('organization_members?is_active=eq.true'),
    supabaseRestGet<Record<string, unknown>>('missions?is_active=eq.true&order=created_at.desc'),
    supabaseRestGet<Record<string, unknown>>('mission_progress'),
    supabaseRestGet<Record<string, unknown>>('department_learning_events?order=created_at.desc&limit=2000'),
    supabaseRestGet<Record<string, unknown>>('documents?is_official=eq.true&order=updated_at.desc&limit=500'),
    supabaseRestGet<Record<string, unknown>>('users?select=id,name,email'),
  ]);

  if (!orgs || !depts || !members || !missions || !progress || !events) {
    return null;
  }

  const usersById = new Map<string, UserLite>();
  for (const u of users ?? []) {
    usersById.set(String(u.id), {
      id: String(u.id),
      name: String(u.name ?? ''),
      email: String(u.email ?? ''),
    });
  }

  return {
    organizations: orgs.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      slug: String(r.slug),
      orgType: (r.org_type as OrgType) || 'corporate',
      planTier: (r.plan_tier as OrgPlanTier) || 'pilot',
      maxSeats: Number(r.max_seats ?? 50),
      isActive: Boolean(r.is_active ?? true),
    })),
    departments: depts.map((r) => ({
      id: String(r.id),
      organizationId: String(r.organization_id),
      name: String(r.name),
      slug: String(r.slug),
      managerUserId: r.manager_user_id ? String(r.manager_user_id) : null,
      isActive: Boolean(r.is_active ?? true),
    })),
    members: members.map((r) => ({
      id: String(r.id),
      organizationId: String(r.organization_id),
      departmentId: r.department_id ? String(r.department_id) : null,
      userId: String(r.user_id),
      role: (r.role as OrgMemberRole) || 'member',
      supervisorId: r.supervisor_id ? String(r.supervisor_id) : null,
      isActive: Boolean(r.is_active ?? true),
      joinedAt: String(r.joined_at ?? new Date().toISOString()),
    })),
    missions: missions.map((r) => ({
      id: String(r.id),
      organizationId: String(r.organization_id),
      departmentId: String(r.department_id),
      documentId: String(r.document_id),
      title: String(r.title),
      description: typeof r.description === 'string' && r.description.trim() ? r.description.trim() : null,
      minScore: Number(r.min_score ?? 75),
      dueAt: String(r.due_at),
      createdBy: String(r.created_by),
      isActive: Boolean(r.is_active ?? true),
      createdAt: String(r.created_at ?? new Date().toISOString()),
    })),
    progress: progress.map((r) => ({
      id: String(r.id),
      organizationId: String(r.organization_id),
      departmentId: String(r.department_id),
      missionId: String(r.mission_id),
      userId: String(r.user_id),
      status: (r.status as MissionProgressStatus) || 'pending',
      bestScore: Number(r.best_score ?? 0),
      attempts: Number(r.attempts ?? 0),
      lastAccessAt: r.last_access_at ? String(r.last_access_at) : null,
      completedAt: r.completed_at ? String(r.completed_at) : null,
    })),
    events: events.map((r) => ({
      id: String(r.id),
      organizationId: String(r.organization_id),
      departmentId: String(r.department_id),
      missionId: r.mission_id ? String(r.mission_id) : null,
      userId: String(r.user_id),
      topic: String(r.topic),
      eventType: r.event_type === 'question' ? 'question' : 'quiz_error',
      createdAt: String(r.created_at ?? new Date().toISOString()),
    })),
    officialDocuments: (docs ?? []).map((r) => ({
      id: String(r.id),
      title: String(r.title),
      originalFilename: String(r.original_filename ?? ''),
      versionLabel: String(r.version_label ?? 'v1.0'),
      discipline: String(r.discipline ?? 'Geral'),
      departmentId: r.department_id ? String(r.department_id) : null,
      isOfficial: Boolean(r.is_official ?? true),
      updatedAt: String(r.updated_at ?? new Date().toISOString()),
    })),
    usersById,
  };
}

async function resolveDataset(): Promise<{
  dataset: InstitutionalDataset;
  source: 'postgres' | 'supabase_rest' | 'memory';
}> {
  const fromPg = await loadDatasetFromPostgres();
  if (fromPg && fromPg.organizations.length > 0) {
    return { dataset: fromPg, source: 'postgres' };
  }
  const fromSupabase = await loadDatasetFromSupabaseRest();
  if (fromSupabase && fromSupabase.organizations.length > 0) {
    return { dataset: fromSupabase, source: 'supabase_rest' };
  }
  ensureInstitutionalPilotAccountsSeeded();
  return { dataset: getMemoryDataset(), source: 'memory' };
}

// ----------------------------------------------------------------------------
// RBAC & domain calculation helpers
// ----------------------------------------------------------------------------

function isExecutiveRole(role: OrgMemberRole): boolean {
  return role === 'org_admin' || role === 'owner' || role === 'analyst';
}

function canCreateMissionRole(role: OrgMemberRole): boolean {
  return (
    role === 'org_admin' ||
    role === 'owner' ||
    role === 'dept_manager' ||
    role === 'dept_supervisor'
  );
}

function canViewAlertsRole(role: OrgMemberRole): boolean {
  return (
    role === 'org_admin' ||
    role === 'owner' ||
    role === 'analyst' ||
    role === 'dept_manager' ||
    role === 'dept_supervisor'
  );
}

function daysSince(iso: string | null): number | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.floor(ms / (24 * 60 * 60 * 1000)));
}

function getEffectiveMembershipsForUser(
  dataset: InstitutionalDataset,
  user: UserProfile,
): InstitutionalMembership[] {
  const orgById = new Map(dataset.organizations.map((o) => [o.id, o]));
  const deptById = new Map(dataset.departments.map((d) => [d.id, d]));

  const rows = dataset.members.filter(
    (m) => m.isActive && m.userId === user.id && orgById.has(m.organizationId),
  );

  // If the authenticated user is a platform-level super admin without explicit org_members rows,
  // expose active organizations in org_admin mode so the platform owner can inspect pilot tenants.
  if (rows.length === 0 && user.role === 'admin' && dataset.organizations.length > 0) {
    return dataset.organizations.map((org) => ({
      membershipId: `platform_admin_${org.id}`,
      organizationId: org.id,
      organizationName: org.name,
      organizationSlug: org.slug,
      orgType: org.orgType,
      planTier: org.planTier,
      maxSeats: org.maxSeats,
      departmentId: null,
      departmentName: null,
      role: 'org_admin' as OrgMemberRole,
      supervisorId: null,
      isActive: true,
      joinedAt: user.createdAt,
    }));
  }

  return rows.map((m) => {
    const org = orgById.get(m.organizationId)!;
    const dept = m.departmentId ? deptById.get(m.departmentId) ?? null : null;
    return {
      membershipId: m.id,
      organizationId: org.id,
      organizationName: org.name,
      organizationSlug: org.slug,
      orgType: org.orgType,
      planTier: org.planTier,
      maxSeats: org.maxSeats,
      departmentId: dept?.id ?? m.departmentId,
      departmentName: dept?.name ?? null,
      role: m.role,
      supervisorId: m.supervisorId,
      isActive: m.isActive,
      joinedAt: m.joinedAt,
    };
  });
}

function assertOrgMembership(
  dataset: InstitutionalDataset,
  user: UserProfile,
  organizationId: string,
): InstitutionalMembership {
  const memberships = getEffectiveMembershipsForUser(dataset, user);
  const found = memberships.find((m) => m.organizationId === organizationId && m.isActive);
  if (!found) {
    throw new ApiProblemError({
      status: 403,
      code: 'INSTITUTIONAL_ACCESS_DENIED',
      title: 'Acesso institucional negado',
      detail: 'Não possui vínculo activo nesta organização.',
    });
  }
  return found;
}

function buildMissionSummary(
  mission: MissionRecord,
  docsById: Map<string, OfficialDocumentOption>,
): InstitutionalMissionSummary {
  const doc = docsById.get(mission.documentId);
  return {
    id: mission.id,
    organizationId: mission.organizationId,
    departmentId: mission.departmentId,
    documentId: mission.documentId,
    documentTitle: doc?.title ?? 'Documento Oficial',
    documentVersionLabel: doc?.versionLabel ?? 'v1.0',
    title: mission.title,
    description: mission.description ?? null,
    minScore: mission.minScore,
    dueAt: mission.dueAt,
    createdBy: mission.createdBy,
    createdAt: mission.createdAt,
    isActive: mission.isActive,
  };
}

function resolveUserLite(dataset: InstitutionalDataset, userId: string): UserLite {
  const fromDataset = dataset.usersById.get(userId);
  if (fromDataset) return fromDataset;
  const fromStore = foundationStore.userRepo.findById(userId);
  if (fromStore) {
    return { id: fromStore.id, name: fromStore.name, email: fromStore.email };
  }
  return { id: userId, name: 'Membro Institucional', email: '' };
}

function computeEffectiveStatus(
  progress: ProgressRecord | undefined,
  missionDueAt: string | null,
): MissionProgressStatus | null {
  if (!progress) return null;
  if (progress.status === 'completed') return 'completed';
  if (progress.status === 'overdue') return 'overdue';
  if (missionDueAt && new Date(missionDueAt).getTime() < Date.now()) {
    return 'overdue';
  }
  return progress.status;
}

// ----------------------------------------------------------------------------
// Public Service Operations
// ----------------------------------------------------------------------------

export async function getInstitutionalContextForUser(
  user: UserProfile,
  requestedOrgId?: string,
): Promise<InstitutionalContextResponse> {
  const { dataset } = await resolveDataset();
  const memberships = getEffectiveMembershipsForUser(dataset, user);

  if (memberships.length === 0) {
    return {
      memberships: [],
      activeMembership: null,
      accessibleDepartments: [],
      canViewExecutive: false,
      canManageMissions: false,
      canViewAlerts: false,
    };
  }

  const activeMembership =
    (requestedOrgId ? memberships.find((m) => m.organizationId === requestedOrgId) : null) ??
    memberships[0];

  const orgDepts = dataset.departments.filter(
    (d) => d.organizationId === activeMembership.organizationId && d.isActive,
  );

  const accessibleDepartments: InstitutionalDepartmentOption[] = isExecutiveRole(
    activeMembership.role,
  )
    ? orgDepts.map((d) => ({ id: d.id, name: d.name, slug: d.slug }))
    : orgDepts
        .filter((d) => d.id === activeMembership.departmentId)
        .map((d) => ({ id: d.id, name: d.name, slug: d.slug }));

  return {
    memberships,
    activeMembership,
    accessibleDepartments,
    canViewExecutive: isExecutiveRole(activeMembership.role),
    canManageMissions: canCreateMissionRole(activeMembership.role),
    canViewAlerts: canViewAlertsRole(activeMembership.role),
  };
}

export async function getInstitutionalExecutiveOverview(
  user: UserProfile,
  organizationId: string,
): Promise<InstitutionalExecutiveOverview> {
  const { dataset } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);

  if (!isExecutiveRole(membership.role)) {
    throw new ApiProblemError({
      status: 403,
      code: 'EXECUTIVE_VIEW_FORBIDDEN',
      title: 'Acesso restrito à direcção da organização',
      detail: 'Apenas administradores da organização podem aceder à visão executiva comparativa.',
    });
  }

  const org = dataset.organizations.find((o) => o.id === organizationId && o.isActive);
  if (!org) {
    throw new ApiProblemError({
      status: 404,
      code: 'ORGANIZATION_NOT_FOUND',
      title: 'Organização não encontrada',
      detail: 'A organização solicitada não existe ou encontra-se inactiva.',
    });
  }

  const orgDepts = dataset.departments.filter(
    (d) => d.organizationId === organizationId && d.isActive,
  );
  const orgMembers = dataset.members.filter(
    (m) => m.organizationId === organizationId && m.isActive,
  );
  const orgMissions = dataset.missions.filter(
    (m) => m.organizationId === organizationId && m.isActive,
  );
  const orgProgress = dataset.progress.filter((p) => p.organizationId === organizationId);

  const missionById = new Map(orgMissions.map((m) => [m.id, m]));

  let totalTrackedProgress = 0;
  let totalCompletedOnTime = 0;
  const globalScores: number[] = [];

  const departmentRows: DepartmentComparativeRow[] = orgDepts.map((dept) => {
    const deptMembers = orgMembers.filter((m) => m.departmentId === dept.id);
    const learnerMembers = deptMembers.filter((m) => m.role === 'member');
    const deptMissions = orgMissions.filter((m) => m.departmentId === dept.id);
    const activeMission = deptMissions[0] ?? null;

    const deptProgress = activeMission
      ? orgProgress.filter((p) => p.missionId === activeMission.id)
      : orgProgress.filter((p) => p.departmentId === dept.id);

    const leadUserId =
      dept.managerUserId ??
      deptMembers.find((m) => m.role === 'dept_manager' || m.role === 'dept_supervisor')?.userId ??
      null;
    const leadMember = leadUserId
      ? deptMembers.find((m) => m.userId === leadUserId)
      : undefined;
    const leadName = leadUserId ? resolveUserLite(dataset, leadUserId).name : 'Sem responsável';
    const leadRoleLabel = leadMember
      ? getRoleDisplayLabel(org.orgType, leadMember.role)
      : getRoleDisplayLabel(org.orgType, 'dept_manager');

    let completedCount = 0;
    let atRiskCount = 0;
    const deptScores: number[] = [];

    for (const p of deptProgress) {
      totalTrackedProgress += 1;
      const mission = missionById.get(p.missionId);
      const minScore = mission?.minScore ?? 75;
      if (p.status === 'completed') {
        completedCount += 1;
        const onTime =
          !mission ||
          !p.completedAt ||
          new Date(p.completedAt).getTime() <= new Date(mission.dueAt).getTime();
        if (onTime) totalCompletedOnTime += 1;
      }
      if (p.attempts > 0 || p.bestScore > 0) {
        deptScores.push(p.bestScore);
        globalScores.push(p.bestScore);
      }
      const readiness = computeReadinessStatus(p.bestScore, minScore, p.attempts);
      const inactiveDays = daysSince(p.lastAccessAt);
      if (readiness === 'at_risk' || (inactiveDays !== null && inactiveDays >= 5)) {
        atRiskCount += 1;
      }
    }

    const denominator = Math.max(deptProgress.length, learnerMembers.length);
    const completionRatePercent =
      denominator > 0 ? Math.round((completedCount / denominator) * 100) : 0;
    const averageScore =
      deptScores.length > 0
        ? Math.round((deptScores.reduce((a, b) => a + b, 0) / deptScores.length) * 10) / 10
        : null;

    return {
      departmentId: dept.id,
      departmentName: dept.name,
      leadName,
      leadRoleLabel,
      activeMembersCount: deptMembers.length,
      completionRatePercent,
      averageScore,
      atRiskCount,
    };
  });

  const globalOnTimeCompletionPercent =
    totalTrackedProgress > 0
      ? Math.round((totalCompletedOnTime / totalTrackedProgress) * 100)
      : 0;
  const overallAverageScore =
    globalScores.length > 0
      ? Math.round((globalScores.reduce((a, b) => a + b, 0) / globalScores.length) * 10) / 10
      : null;

  return {
    organizationId: org.id,
    organizationName: org.name,
    orgType: org.orgType,
    planTier: org.planTier,
    maxSeats: org.maxSeats,
    kpis: {
      totalDepartments: orgDepts.length,
      activeMembers: orgMembers.length,
      globalOnTimeCompletionPercent,
      overallAverageScore,
    },
    departments: departmentRows,
    generatedAt: new Date().toISOString(),
  };
}

export async function getDepartmentDetailForUser(
  user: UserProfile,
  organizationId: string,
  departmentId: string,
  requestedMissionId?: string,
): Promise<DepartmentDetailResponse> {
  const { dataset } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);

  if (membership.role === 'member') {
    throw new ApiProblemError({
      status: 403,
      code: 'DEPARTMENT_VIEW_FORBIDDEN',
      title: 'Acesso restrito à gestão ou supervisão',
      detail: 'Os membros têm acesso apenas às suas próprias missões e documentos.',
    });
  }

  if (!isExecutiveRole(membership.role) && membership.departmentId !== departmentId) {
    throw new ApiProblemError({
      status: 403,
      code: 'CROSS_DEPARTMENT_FORBIDDEN',
      title: 'Acesso negado a outro departamento',
      detail: 'Só pode visualizar dados do departamento ao qual está vinculado.',
    });
  }

  const org = dataset.organizations.find((o) => o.id === organizationId && o.isActive);
  const dept = dataset.departments.find(
    (d) => d.id === departmentId && d.organizationId === organizationId && d.isActive,
  );
  if (!org || !dept) {
    throw new ApiProblemError({
      status: 404,
      code: 'DEPARTMENT_NOT_FOUND',
      title: 'Departamento não encontrado',
      detail: 'O departamento solicitado não pertence a esta organização.',
    });
  }

  const docsById = new Map(dataset.officialDocuments.map((d) => [d.id, d]));
  const deptMissions = dataset.missions
    .filter((m) => m.organizationId === organizationId && m.departmentId === departmentId && m.isActive)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const activeMissionRecord =
    (requestedMissionId ? deptMissions.find((m) => m.id === requestedMissionId) : null) ??
    deptMissions[0] ??
    null;

  const scopedToSupervisorTeam = membership.role === 'dept_supervisor';

  // List active learners (role === 'member') in the department, strictly scoped by supervisor_id for supervisors
  const scopedMembers = dataset.members.filter((m) => {
    if (!m.isActive || m.organizationId !== organizationId || m.departmentId !== departmentId) {
      return false;
    }
    if (m.role !== 'member') return false;
    if (scopedToSupervisorTeam) {
      return m.supervisorId === user.id;
    }
    return true;
  });

  const progressByUserId = new Map<string, ProgressRecord>();
  if (activeMissionRecord) {
    for (const p of dataset.progress) {
      if (p.missionId === activeMissionRecord.id) {
        progressByUserId.set(p.userId, p);
      }
    }
  }

  const memberRows: DepartmentMemberProgressRow[] = scopedMembers
    .map((m) => {
      const u = resolveUserLite(dataset, m.userId);
      const supName = m.supervisorId ? resolveUserLite(dataset, m.supervisorId).name : null;
      const prog = progressByUserId.get(m.userId);
      const minScore = activeMissionRecord?.minScore ?? 75;
      const bestScore = prog?.bestScore ?? 0;
      const attempts = prog?.attempts ?? 0;
      const effectiveStatus = computeEffectiveStatus(prog, activeMissionRecord?.dueAt ?? null);
      const readiness = computeReadinessStatus(bestScore, minScore, attempts);

      return {
        userId: m.userId,
        memberName: u.name,
        memberEmail: u.email,
        role: m.role,
        supervisorId: m.supervisorId,
        supervisorName: supName,
        missionId: activeMissionRecord?.id ?? null,
        missionTitle: activeMissionRecord?.title ?? null,
        minScore,
        status: effectiveStatus,
        bestScore,
        attempts,
        readiness,
        lastAccessAt: prog?.lastAccessAt ?? null,
        daysInactive: daysSince(prog?.lastAccessAt ?? null),
        completedAt: prog?.completedAt ?? null,
      };
    })
    .sort((a, b) => a.memberName.localeCompare(b.memberName, 'pt'));

  const completedCount = memberRows.filter((r) => r.status === 'completed').length;
  const currentMissionCompletionPercent =
    memberRows.length > 0 ? Math.round((completedCount / memberRows.length) * 100) : 0;

  const scoredRows = memberRows.filter((r) => r.attempts > 0 || r.bestScore > 0);
  const averageScore =
    scoredRows.length > 0
      ? Math.round(
          (scoredRows.reduce((acc, r) => acc + r.bestScore, 0) / scoredRows.length) * 10,
        ) / 10
      : null;

  return {
    organizationId: org.id,
    organizationName: org.name,
    orgType: org.orgType,
    departmentId: dept.id,
    departmentName: dept.name,
    viewerRole: membership.role,
    scopedToSupervisorTeam,
    kpis: {
      activeMembers: memberRows.length,
      currentMissionCompletionPercent,
      averageScore,
    },
    activeMission: activeMissionRecord ? buildMissionSummary(activeMissionRecord, docsById) : null,
    missions: deptMissions.map((m) => buildMissionSummary(m, docsById)),
    members: memberRows,
    generatedAt: new Date().toISOString(),
  };
}

export async function getInstitutionalAlertsForUser(
  user: UserProfile,
  organizationId: string,
  requestedDepartmentId?: string,
): Promise<InstitutionalAlertsResponse> {
  const { dataset } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);

  if (!canViewAlertsRole(membership.role)) {
    throw new ApiProblemError({
      status: 403,
      code: 'ALERTS_VIEW_FORBIDDEN',
      title: 'Acesso restrito a alertas institucionais',
      detail: 'Apenas administradores, gestores e supervisores podem consultar alertas críticos.',
    });
  }

  const org = dataset.organizations.find((o) => o.id === organizationId && o.isActive);
  if (!org) {
    throw new ApiProblemError({
      status: 404,
      code: 'ORGANIZATION_NOT_FOUND',
      title: 'Organização não encontrada',
      detail: 'A organização solicitada não existe.',
    });
  }

  let effectiveDepartmentId: string | null = null;
  if (isExecutiveRole(membership.role)) {
    effectiveDepartmentId = requestedDepartmentId || null;
  } else {
    if (requestedDepartmentId && requestedDepartmentId !== membership.departmentId) {
      throw new ApiProblemError({
        status: 403,
        code: 'CROSS_DEPARTMENT_FORBIDDEN',
        title: 'Acesso negado a alertas de outro departamento',
        detail: 'Só pode consultar alertas do seu departamento.',
      });
    }
    effectiveDepartmentId = membership.departmentId;
  }

  const deptById = new Map(dataset.departments.map((d) => [d.id, d]));
  const missionById = new Map(dataset.missions.map((m) => [m.id, m]));

  // Determine allowed member userIds strictly by role/dept/supervisor scope
  const scopedMembers = dataset.members.filter((m) => {
    if (!m.isActive || m.organizationId !== organizationId || m.role !== 'member') return false;
    if (effectiveDepartmentId && m.departmentId !== effectiveDepartmentId) return false;
    if (membership.role === 'dept_supervisor') {
      return m.supervisorId === user.id;
    }
    return true;
  });
  const allowedUserIds = new Set(scopedMembers.map((m) => m.userId));

  // Filter learning events inside strict scope
  const scopedEvents = dataset.events.filter((e) => {
    if (e.organizationId !== organizationId) return false;
    if (effectiveDepartmentId && e.departmentId !== effectiveDepartmentId) return false;
    if (membership.role === 'dept_supervisor' && !allowedUserIds.has(e.userId)) return false;
    return true;
  });

  // Top 3 error topics (`event_type = 'quiz_error'`)
  const topicMap = new Map<
    string,
    { count: number; members: Set<string>; departmentName: string | null }
  >();
  let tutorKuduQuestionsCount = 0;

  for (const ev of scopedEvents) {
    if (ev.eventType === 'question') {
      tutorKuduQuestionsCount += 1;
      continue;
    }
    const existing = topicMap.get(ev.topic) ?? {
      count: 0,
      members: new Set<string>(),
      departmentName: deptById.get(ev.departmentId)?.name ?? null,
    };
    existing.count += 1;
    existing.members.add(ev.userId);
    topicMap.set(ev.topic, existing);
  }

  const topErrorTopics: CriticalTopicStat[] = Array.from(topicMap.entries())
    .map(([topic, data]) => ({
      topic,
      errorCount: data.count,
      affectedMembers: data.members.size,
      departmentName: data.departmentName,
    }))
    .sort((a, b) => b.errorCount - a.errorCount || b.affectedMembers - a.affectedMembers)
    .slice(0, 3);

  // Risk & Inactivity Alerts (5+ days inactive OR attempts >= 2 && bestScore < minScore)
  const riskAlerts: RiskAlertItem[] = [];
  for (const mem of scopedMembers) {
    const memberProgressList = dataset.progress.filter(
      (p) =>
        p.organizationId === organizationId &&
        p.userId === mem.userId &&
        (!effectiveDepartmentId || p.departmentId === effectiveDepartmentId),
    );
    // Evaluate most recent / active progress row
    const latestProg = memberProgressList.sort((a, b) => {
      const mA = missionById.get(a.missionId)?.createdAt ?? '';
      const mB = missionById.get(b.missionId)?.createdAt ?? '';
      return mB.localeCompare(mA);
    })[0];

    if (!latestProg) continue;
    const mission = missionById.get(latestProg.missionId);
    const minScore = mission?.minScore ?? 75;
    const inactiveDays = daysSince(latestProg.lastAccessAt);
    const reasons: Array<'inactive_5d' | 'low_score_attempts'> = [];

    if (inactiveDays !== null && inactiveDays >= 5 && latestProg.status !== 'completed') {
      reasons.push('inactive_5d');
    }
    if (latestProg.attempts >= 2 && latestProg.bestScore < minScore) {
      reasons.push('low_score_attempts');
    }

    if (reasons.length > 0) {
      const u = resolveUserLite(dataset, mem.userId);
      const deptName = mem.departmentId ? deptById.get(mem.departmentId)?.name ?? 'Geral' : 'Geral';
      riskAlerts.push({
        userId: mem.userId,
        memberName: u.name,
        memberEmail: u.email,
        departmentId: mem.departmentId ?? '',
        departmentName: deptName,
        missionTitle: mission?.title ?? null,
        reasons,
        daysInactive: inactiveDays,
        bestScore: latestProg.bestScore,
        minScore,
        attempts: latestProg.attempts,
        lastAccessAt: latestProg.lastAccessAt,
      });
    }
  }

  riskAlerts.sort((a, b) => b.reasons.length - a.reasons.length || (b.daysInactive ?? 0) - (a.daysInactive ?? 0));

  return {
    organizationId: org.id,
    organizationName: org.name,
    orgType: org.orgType,
    departmentId: effectiveDepartmentId,
    departmentName: effectiveDepartmentId ? deptById.get(effectiveDepartmentId)?.name ?? null : null,
    topErrorTopics,
    riskAlerts,
    tutorKuduQuestionsCount,
    generatedAt: new Date().toISOString(),
  };
}

export async function listOfficialDocumentsForOrg(
  user: UserProfile,
  organizationId: string,
  departmentId?: string,
): Promise<OfficialDocumentOption[]> {
  const { dataset } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);

  if (!isExecutiveRole(membership.role) && departmentId && departmentId !== membership.departmentId) {
    throw new ApiProblemError({
      status: 403,
      code: 'CROSS_DEPARTMENT_FORBIDDEN',
      title: 'Acesso negado aos documentos de outro departamento',
      detail: 'Só pode listar documentos oficiais do seu departamento.',
    });
  }

  const orgDeptIds = new Set(
    dataset.departments
      .filter((d) => d.organizationId === organizationId && d.isActive)
      .map((d) => d.id),
  );

  return dataset.officialDocuments.filter((doc) => {
    if (!doc.isOfficial) return false;
    if (doc.departmentId && !orgDeptIds.has(doc.departmentId)) return false;
    if (departmentId && doc.departmentId && doc.departmentId !== departmentId) return false;
    if (!isExecutiveRole(membership.role) && membership.departmentId && doc.departmentId) {
      return doc.departmentId === membership.departmentId;
    }
    return true;
  });
}

export async function createDepartmentMission(
  user: UserProfile,
  organizationId: string,
  departmentId: string,
  input: CreateMissionInput,
): Promise<CreateMissionResponse> {
  const { dataset, source } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);

  if (!canCreateMissionRole(membership.role)) {
    throw new ApiProblemError({
      status: 403,
      code: 'MISSION_CREATE_FORBIDDEN',
      title: 'Sem permissão para criar missões',
      detail: 'Apenas administradores, gestores ou supervisores podem atribuir novas missões.',
    });
  }

  if (!isExecutiveRole(membership.role) && membership.departmentId !== departmentId) {
    throw new ApiProblemError({
      status: 403,
      code: 'CROSS_DEPARTMENT_FORBIDDEN',
      title: 'Não pode criar missões noutro departamento',
      detail: 'A criação de missões está limitada ao departamento ao qual está vinculado.',
    });
  }

  const dept = dataset.departments.find(
    (d) => d.id === departmentId && d.organizationId === organizationId && d.isActive,
  );
  if (!dept) {
    throw new ApiProblemError({
      status: 404,
      code: 'DEPARTMENT_NOT_FOUND',
      title: 'Departamento não encontrado',
      detail: 'O departamento alvo não existe nesta organização.',
    });
  }

  const officialDocs = await listOfficialDocumentsForOrg(user, organizationId, departmentId);
  const selectedDoc = officialDocs.find((d) => d.id === input.documentId);
  if (!selectedDoc) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_OFFICIAL_DOCUMENT',
      title: 'Documento oficial inválido',
      detail: 'Seleccione um PDF oficial válido (is_official = true) associado à organização.',
    });
  }

  const dueDate = new Date(input.dueAt);
  if (Number.isNaN(dueDate.getTime())) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_DUE_DATE',
      title: 'Prazo inválido',
      detail: 'Indique uma data limite válida para a missão.',
    });
  }

  // Active members to receive automatic mission_progress rows (`status = 'pending'`)
  const targetMembers = dataset.members.filter((m) => {
    if (!m.isActive || m.organizationId !== organizationId || m.departmentId !== departmentId) {
      return false;
    }
    if (m.role !== 'member') return false;
    if (membership.role === 'dept_supervisor') {
      return m.supervisorId === user.id;
    }
    return true;
  });

  const missionId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const normalizedTitle = input.title.trim();
  const normalizedDescription =
    typeof input.description === 'string' && input.description.trim().length > 0
      ? input.description.trim().slice(0, 1200)
      : null;
  const normalizedMinScore = Math.max(0, Math.min(100, Math.round(input.minScore)));
  const dueAtIso = dueDate.toISOString();

  if (source === 'postgres' && isDatabaseReady()) {
    await withDbTransaction(async (client) => {
      await client.query(
        `INSERT INTO public.missions (
          id, organization_id, department_id, document_id, title, description, min_score, due_at, created_by, is_active, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9, TRUE, $10::timestamptz)`,
        [
          missionId,
          organizationId,
          departmentId,
          selectedDoc.id,
          normalizedTitle,
          normalizedDescription,
          normalizedMinScore,
          dueAtIso,
          user.id,
          createdAt,
        ],
      );

      for (const m of targetMembers) {
        await client.query(
          `INSERT INTO public.mission_progress (
            id, organization_id, department_id, mission_id, user_id, status, best_score, attempts
          ) VALUES ($1, $2, $3, $4, $5, 'pending', 0, 0)
          ON CONFLICT (mission_id, user_id) DO NOTHING`,
          [crypto.randomUUID(), organizationId, departmentId, missionId, m.userId],
        );
      }
    });
  } else if (source === 'supabase_rest') {
    const missionPayload: Record<string, unknown> = {
      id: missionId,
      organization_id: organizationId,
      department_id: departmentId,
      document_id: selectedDoc.id,
      title: normalizedTitle,
      min_score: normalizedMinScore,
      due_at: dueAtIso,
      created_by: user.id,
      is_active: true,
      created_at: createdAt,
    };
    if (normalizedDescription !== null) {
      missionPayload.description = normalizedDescription;
    }
    const inserted = await supabaseRestInsert('missions', missionPayload);
    if (!inserted) {
      throw new ApiProblemError({
        status: 500,
        code: 'MISSION_PERSIST_FAILED',
        title: 'Falha ao gravar missão no Supabase',
        detail: 'Não foi possível criar a missão institucional. Tente novamente.',
      });
    }
    if (targetMembers.length > 0) {
      await supabaseRestInsert(
        'mission_progress',
        targetMembers.map((m) => ({
          id: crypto.randomUUID(),
          organization_id: organizationId,
          department_id: departmentId,
          mission_id: missionId,
          user_id: m.userId,
          status: 'pending',
          best_score: 0,
          attempts: 0,
        })),
      );
    }
  } else {
    const mem = getMemoryDataset();
    mem.missions.unshift({
      id: missionId,
      organizationId,
      departmentId,
      documentId: selectedDoc.id,
      title: normalizedTitle,
      description: normalizedDescription,
      minScore: normalizedMinScore,
      dueAt: dueAtIso,
      createdBy: user.id,
      isActive: true,
      createdAt,
    });
    for (const m of targetMembers) {
      mem.progress.push({
        id: crypto.randomUUID(),
        organizationId,
        departmentId,
        missionId,
        userId: m.userId,
        status: 'pending',
        bestScore: 0,
        attempts: 0,
        lastAccessAt: null,
        completedAt: null,
      });
    }
  }

  return {
    mission: {
      id: missionId,
      organizationId,
      departmentId,
      documentId: selectedDoc.id,
      documentTitle: selectedDoc.title,
      documentVersionLabel: selectedDoc.versionLabel,
      title: normalizedTitle,
      description: normalizedDescription,
      minScore: normalizedMinScore,
      dueAt: dueAtIso,
      createdBy: user.id,
      createdAt,
      isActive: true,
    },
    assignedMembersCount: targetMembers.length,
  };
}

export async function getMemberOwnMissions(
  user: UserProfile,
  organizationId: string,
): Promise<MemberMissionsResponse> {
  const { dataset } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);

  const org = dataset.organizations.find((o) => o.id === organizationId && o.isActive);
  if (!org) {
    throw new ApiProblemError({
      status: 404,
      code: 'ORGANIZATION_NOT_FOUND',
      title: 'Organização não encontrada',
      detail: 'A organização solicitada não existe.',
    });
  }

  const deptById = new Map(dataset.departments.map((d) => [d.id, d]));
  const docsById = new Map(dataset.officialDocuments.map((d) => [d.id, d]));
  const missionById = new Map(dataset.missions.map((m) => [m.id, m]));

  // Strictly only the caller's own mission_progress rows inside this organization
  const ownProgress = dataset.progress.filter(
    (p) => p.organizationId === organizationId && p.userId === user.id,
  );

  const missions: MemberMissionItem[] = ownProgress
    .map((p): MemberMissionItem | null => {
      const mission = missionById.get(p.missionId);
      if (!mission || !mission.isActive) return null;
      const doc = docsById.get(mission.documentId);
      const effectiveStatus = computeEffectiveStatus(p, mission.dueAt) ?? 'pending';
      return {
        missionId: mission.id,
        title: mission.title,
        description: mission.description ?? null,
        departmentName: deptById.get(mission.departmentId)?.name ?? 'Geral',
        documentId: mission.documentId,
        documentTitle: doc?.title ?? 'Documento Oficial',
        documentVersionLabel: doc?.versionLabel ?? 'v1.0',
        minScore: mission.minScore,
        dueAt: mission.dueAt,
        status: effectiveStatus,
        bestScore: p.bestScore,
        attempts: p.attempts,
        readiness: computeReadinessStatus(p.bestScore, mission.minScore, p.attempts),
        lastAccessAt: p.lastAccessAt,
        completedAt: p.completedAt,
      };
    })
    .filter((item): item is MemberMissionItem => item !== null)
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());

  const officialDocuments = await listOfficialDocumentsForOrg(
    user,
    organizationId,
    membership.departmentId ?? undefined,
  );

  return {
    organizationId: org.id,
    organizationName: org.name,
    orgType: org.orgType,
    departmentName: membership.departmentName,
    missions,
    officialDocuments,
    generatedAt: new Date().toISOString(),
  };
}

function buildOrgSlug(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'org'}-${suffix}`;
}

/**
 * Creates a new organization (`plan_tier = 'pilot'`) and registers the newly created user
 * as `org_admin` (`is_active = true`) during institutional account registration.
 */
export async function createOrganizationForNewAdmin(input: {
  userId: string;
  userName?: string;
  userEmail?: string;
  organizationName: string;
  orgType: OrgType;
}): Promise<{
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  orgType: OrgType;
  role: 'org_admin';
}> {
  const cleanName = input.organizationName.trim().slice(0, 120);
  if (cleanName.length < 2) {
    throw new ApiProblemError({
      status: 422,
      code: 'INVALID_ORGANIZATION_NAME',
      title: 'Nome da organização inválido',
      detail: 'Indique um nome de organização com pelo menos 2 caracteres.',
      errors: [{ field: 'organizationName', message: 'Nome da organização obrigatório.' }],
    });
  }

  const orgType: OrgType =
    input.orgType === 'university' || input.orgType === 'academy' ? input.orgType : 'corporate';
  const organizationId = crypto.randomUUID();
  const membershipId = crypto.randomUUID();
  const slug = buildOrgSlug(cleanName);
  const now = new Date().toISOString();

  let persistedRemotely = false;

  if (isDatabaseReady()) {
    await withDbTransaction(async (client) => {
      await client.query(
        `INSERT INTO public.organizations (id, name, slug, org_type, plan_tier, max_seats, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'pilot', 50, TRUE, $5::timestamptz, $5::timestamptz)`,
        [organizationId, cleanName, slug, orgType, now],
      );
      await client.query(
        `INSERT INTO public.organization_members (id, organization_id, department_id, user_id, role, supervisor_id, is_active, joined_at, updated_at)
         VALUES ($1, $2, NULL, $3, 'org_admin', NULL, TRUE, $4::timestamptz, $4::timestamptz)
         ON CONFLICT (organization_id, user_id) DO UPDATE SET role = 'org_admin', is_active = TRUE, updated_at = EXCLUDED.updated_at`,
        [membershipId, organizationId, input.userId, now],
      );
    });
    persistedRemotely = true;
  } else if (getSupabaseServiceConfig() !== null) {
    const orgInserted = await supabaseRestInsert('organizations', {
      id: organizationId,
      name: cleanName,
      slug,
      org_type: orgType,
      plan_tier: 'pilot',
      max_seats: 50,
      is_active: true,
      created_at: now,
      updated_at: now,
    });
    if (orgInserted) {
      const memberInserted = await supabaseRestInsert('organization_members', {
        id: membershipId,
        organization_id: organizationId,
        department_id: null,
        user_id: input.userId,
        role: 'org_admin',
        supervisor_id: null,
        is_active: true,
        joined_at: now,
        updated_at: now,
      });
      if (memberInserted) {
        persistedRemotely = true;
      }
    }
  }

  // Always keep memory fallback hydrated when DB tables aren't migrated yet in preview
  if (!persistedRemotely) {
    const mem = getMemoryDataset();
    mem.organizations.unshift({
      id: organizationId,
      name: cleanName,
      slug,
      orgType,
      planTier: 'pilot',
      maxSeats: 50,
      isActive: true,
    });
    mem.members.push({
      id: membershipId,
      organizationId,
      departmentId: null,
      userId: input.userId,
      role: 'org_admin',
      supervisorId: null,
      isActive: true,
      joinedAt: now,
    });
    if (input.userName || input.userEmail) {
      mem.usersById.set(input.userId, {
        id: input.userId,
        name: input.userName ?? 'Administrador',
        email: input.userEmail ?? '',
      });
    }
  }

  return {
    organizationId,
    organizationName: cleanName,
    organizationSlug: slug,
    orgType,
    role: 'org_admin',
  };
}
