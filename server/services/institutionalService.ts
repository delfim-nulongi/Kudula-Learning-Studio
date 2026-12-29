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
  AddOrganizationMemberInput,
  AddOrganizationMemberResponse,
  AdminOrganizationRecord,
  AdminOrganizationsListResponse,
  ArchiveOfficialManualResponse,
  CreateDepartmentInput,
  CreateDepartmentResponse,
  CreateMissionInput,
  CreateMissionResponse,
  CriticalTopicStat,
  DepartmentComparativeRow,
  DepartmentDetailResponse,
  DepartmentMemberProgressRow,
  HeatmapMasteryStatus,
  HeatmapPeriodFilter,
  InstitutionalAlertsResponse,
  InstitutionalAssignableMemberOption,
  InstitutionalContextResponse,
  InstitutionalDepartmentOption,
  InstitutionalDepartmentSummary,
  InstitutionalExecutiveOverview,
  InstitutionalHeatmapCell,
  InstitutionalHeatmapMemberRow,
  InstitutionalHeatmapMissionOption,
  InstitutionalHeatmapResponse,
  InstitutionalHeatmapTopCriticalTopic,
  InstitutionalHeatmapTopicColumn,
  InstitutionalLibraryDocumentRow,
  InstitutionalLibraryResponse,
  InstitutionalMembership,
  InstitutionalMissionSummary,
  InstitutionalReportExportRow,
  InstitutionalSupervisorOption,
  InstitutionalTeamManagementResponse,
  InstitutionalTeamMemberRow,
  MemberMissionItem,
  MemberMissionsResponse,
  MissionProgressStatus,
  OfficialDocumentOption,
  OrgEnabledModules,
  OrgMemberRole,
  OrgPlanTier,
  OrgType,
  PilotLimitsConfig,
  PilotUsageSnapshot,
  ReadinessStatus,
  RiskAlertItem,
  UpdateAdminOrganizationInput,
  UpdateMemberStatusResponse,
  UploadOfficialManualResponse,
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
import {
  DEFAULT_PILOT_LIMITS,
  assertPilotOfficialPdfUploadAllowed,
  getPilotUsageForOrg,
  mergePilotLimits,
  normalizePilotLimits,
} from './pilotSoftCapsService.ts';
import {
  isDemoOrTestOrganization,
  matchesAdminOrgScope,
  type AdminAccountScope,
} from './demoDataClassifier.ts';
import { putStorageObject } from './storageService.ts';
import { getSupabaseServiceConfig } from './supabaseAccountPersistence.ts';

// ----------------------------------------------------------------------------
// Internal normalized record types
// ----------------------------------------------------------------------------

export interface OrgRecord {
  id: string;
  name: string;
  slug: string;
  orgType: OrgType;
  planTier: OrgPlanTier;
  maxSeats: number;
  pilotExpiresAt: string | null;
  enabledModules: OrgEnabledModules;
  pilotLimits: PilotLimitsConfig;
  isActive: boolean;
  isDemo?: boolean;
  expiresAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export function defaultEnabledModulesForOrgType(orgType: OrgType): OrgEnabledModules {
  const isUniversity = orgType === 'university';
  return {
    join_code: isUniversity,
    vouchers: isUniversity,
    thesis_audit: isUniversity,
  };
}

export function normalizeEnabledModules(
  raw: unknown,
  orgType: OrgType,
): OrgEnabledModules {
  const fallback = defaultEnabledModulesForOrgType(orgType);
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  const obj = raw as Record<string, unknown>;
  return {
    join_code: typeof obj.join_code === 'boolean' ? obj.join_code : fallback.join_code,
    vouchers: typeof obj.vouchers === 'boolean' ? obj.vouchers : fallback.vouchers,
    thesis_audit: typeof obj.thesis_audit === 'boolean' ? obj.thesis_audit : fallback.thesis_audit,
  };
}

export interface DeptRecord {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  managerUserId: string | null;
  joinCode: string | null;
  joinCodeActive: boolean;
  isActive: boolean;
}

export interface MemberRecord {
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

export interface UserLite {
  id: string;
  name: string;
  email: string;
}

export interface InstitutionalDataset {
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
export const UAN_FEC_ORG_ID = '11111111-1111-4111-8111-111111111103';
const DEPT_FIN_ID = '22222222-2222-4222-8222-222222222201';
const DEPT_RH_ID = '22222222-2222-4222-8222-222222222202';
const DEPT_COM_ID = '22222222-2222-4222-8222-222222222203';
const DEPT_ENG_ID = '22222222-2222-4222-8222-222222222211';
export const DEPT_UAN_FIN_ID = '22222222-2222-4222-8222-222222222221';

// Precomputed scrypt hash matching 009_institutional_panel_phase1.sql (pilot demo preview only)
const PILOT_DEMO_SCRYPT_HASH =
  '7a9e4c1b2f8d0e5a6b3c9f1d4e8a2b7c:85738a6c52c926c0c2c78cc57b6cef98dea210d505159e4ca9767c1dd3730b0c65e6a402cfb6ed6805027f4c0771c01b1ae94d1e638df0c8ece9913a4350baae';

const PILOT_USERS_SEED: Array<{
  id: string;
  email: string;
  name: string;
  role: 'researcher' | 'student';
  courseOrFocus: string;
  institution?: string;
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
  // University B2B2C Seed — UAN Faculdade de Economia
  { id: 'usr_uan_reitor', email: 'reitoria@fec.uan.ao', name: 'Prof. Dr. Domingos Kiala', role: 'researcher', courseOrFocus: 'Direcção Académica', institution: 'UAN — Faculdade de Economia' },
  { id: 'usr_uan_coord', email: 'coordenacao.financas@fec.uan.ao', name: 'Profa. Esperança Neto', role: 'researcher', courseOrFocus: 'Licenciatura em Finanças e Contabilidade', institution: 'UAN — Faculdade de Economia' },
  { id: 'usr_uan_orientador', email: 'orientador.tcc@fec.uan.ao', name: 'Prof. Manuel Muxima', role: 'researcher', courseOrFocus: 'Orientação de Monografias (TCC)', institution: 'UAN — Faculdade de Economia' },
  { id: 'usr_uan_est_1', email: 'beatriz.tcc@estudante.uan.ao', name: 'Beatriz Kambamba', role: 'student', courseOrFocus: 'Licenciatura em Finanças e Contabilidade', institution: 'UAN — Faculdade de Economia' },
  { id: 'usr_uan_est_2', email: 'tomas.tcc@estudante.uan.ao', name: 'Tomás Luamba', role: 'student', courseOrFocus: 'Licenciatura em Finanças e Contabilidade', institution: 'UAN — Faculdade de Economia' },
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
        maxSeats: 30,
        pilotExpiresAt: isoOffsetDays(5),
        enabledModules: { join_code: false, vouchers: false, thesis_audit: false },
        pilotLimits: { ...DEFAULT_PILOT_LIMITS },
        isActive: true,
        createdAt: isoOffsetDays(-25),
        updatedAt: isoOffsetDays(-1),
      },
      {
        id: ISK_ORG_ID,
        name: 'Instituto Superior Kudula',
        slug: 'instituto-superior-kudula',
        orgType: 'university',
        planTier: 'pilot',
        maxSeats: 30,
        pilotExpiresAt: isoOffsetDays(22),
        enabledModules: { join_code: true, vouchers: true, thesis_audit: true },
        pilotLimits: { ...DEFAULT_PILOT_LIMITS },
        isActive: true,
        createdAt: isoOffsetDays(-8),
        updatedAt: isoOffsetDays(-1),
      },
      {
        id: UAN_FEC_ORG_ID,
        name: 'UAN — Faculdade de Economia',
        slug: 'uan-faculdade-economia',
        orgType: 'university',
        planTier: 'institutional',
        maxSeats: 250,
        pilotExpiresAt: null,
        enabledModules: { join_code: true, vouchers: true, thesis_audit: true },
        pilotLimits: { ...DEFAULT_PILOT_LIMITS },
        isActive: true,
        createdAt: isoOffsetDays(-30),
        updatedAt: isoOffsetDays(-1),
      },
    ],
    departments: [
      { id: DEPT_FIN_ID, organizationId: TW_TWINS_ORG_ID, name: 'Finanças', slug: 'financas', managerUserId: 'usr_tw_mgr_fin', joinCode: null, joinCodeActive: true, isActive: true },
      { id: DEPT_RH_ID, organizationId: TW_TWINS_ORG_ID, name: 'RH', slug: 'rh', managerUserId: 'usr_tw_mgr_rh', joinCode: null, joinCodeActive: true, isActive: true },
      { id: DEPT_COM_ID, organizationId: TW_TWINS_ORG_ID, name: 'Comercial', slug: 'comercial', managerUserId: 'usr_tw_mgr_com', joinCode: null, joinCodeActive: true, isActive: true },
      { id: DEPT_ENG_ID, organizationId: ISK_ORG_ID, name: 'Engenharia Informática', slug: 'engenharia-informatica', managerUserId: 'usr_tw_admin', joinCode: 'ISK-ENG-2027', joinCodeActive: true, isActive: true },
      { id: DEPT_UAN_FIN_ID, organizationId: UAN_FEC_ORG_ID, name: 'Licenciatura em Finanças e Contabilidade', slug: 'licenciatura-financas-contabilidade', managerUserId: 'usr_uan_coord', joinCode: 'UAN-FIN-2027', joinCodeActive: true, isActive: true },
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
      // UAN — Faculdade de Economia members (including multi-org access for pilot admin)
      { id: '33333333-3333-4333-8333-333333333400', organizationId: UAN_FEC_ORG_ID, departmentId: null, userId: 'usr_tw_admin', role: 'org_admin', supervisorId: null, isActive: true, joinedAt: isoOffsetDays(-28) },
      { id: '33333333-3333-4333-8333-333333333401', organizationId: UAN_FEC_ORG_ID, departmentId: null, userId: 'usr_uan_reitor', role: 'org_admin', supervisorId: null, isActive: true, joinedAt: isoOffsetDays(-28) },
      { id: '33333333-3333-4333-8333-333333333402', organizationId: UAN_FEC_ORG_ID, departmentId: DEPT_UAN_FIN_ID, userId: 'usr_uan_coord', role: 'dept_manager', supervisorId: null, isActive: true, joinedAt: isoOffsetDays(-26) },
      { id: '33333333-3333-4333-8333-333333333403', organizationId: UAN_FEC_ORG_ID, departmentId: DEPT_UAN_FIN_ID, userId: 'usr_uan_orientador', role: 'dept_supervisor', supervisorId: 'usr_uan_coord', isActive: true, joinedAt: isoOffsetDays(-25) },
      { id: '33333333-3333-4333-8333-333333333404', organizationId: UAN_FEC_ORG_ID, departmentId: DEPT_UAN_FIN_ID, userId: 'usr_uan_est_1', role: 'member', supervisorId: 'usr_uan_orientador', isActive: true, joinedAt: isoOffsetDays(-20) },
      { id: '33333333-3333-4333-8333-333333333405', organizationId: UAN_FEC_ORG_ID, departmentId: DEPT_UAN_FIN_ID, userId: 'usr_uan_est_2', role: 'member', supervisorId: 'usr_uan_orientador', isActive: true, joinedAt: isoOffsetDays(-19) },
    ],
    officialDocuments: [
      {
        id: 'doc_tw_fin_01',
        title: 'Manual de Fecho Contabilístico e Conciliação Bancária',
        originalFilename: 'manual-fecho-contabilistico-v2.1.pdf',
        versionLabel: 'v2.1',
        discipline: 'Finanças',
        organizationId: TW_TWINS_ORG_ID,
        departmentId: DEPT_FIN_ID,
        isOfficial: true,
        createdAt: isoOffsetDays(-12),
        updatedAt: isoOffsetDays(-10),
      },
      {
        id: 'doc_tw_fin_00',
        title: 'Manual de Fecho Contabilístico e Conciliação Bancária',
        originalFilename: 'manual-fecho-contabilistico-v1.0.pdf',
        versionLabel: 'v1.0',
        discipline: 'Finanças',
        organizationId: TW_TWINS_ORG_ID,
        departmentId: DEPT_FIN_ID,
        isOfficial: false,
        createdAt: isoOffsetDays(-65),
        updatedAt: isoOffsetDays(-12),
      },
      {
        id: 'doc_tw_fin_02',
        title: 'Política de Controlo Interno e Auditoria Fiscal (AGT)',
        originalFilename: 'politica-controlo-interno-agt-v1.4.pdf',
        versionLabel: 'v1.4',
        discipline: 'Finanças',
        organizationId: TW_TWINS_ORG_ID,
        departmentId: DEPT_FIN_ID,
        isOfficial: true,
        createdAt: isoOffsetDays(-15),
        updatedAt: isoOffsetDays(-8),
      },
      {
        id: 'doc_tw_rh_01',
        title: 'Código de Conduta, Ética e Lei Geral do Trabalho',
        originalFilename: 'codigo-conduta-lgt-v3.0.pdf',
        versionLabel: 'v3.0',
        discipline: 'RH',
        organizationId: TW_TWINS_ORG_ID,
        departmentId: DEPT_RH_ID,
        isOfficial: true,
        createdAt: isoOffsetDays(-20),
        updatedAt: isoOffsetDays(-14),
      },
      {
        id: 'doc_tw_com_01',
        title: 'Playbook Comercial B2B e Gestão de Propostas',
        originalFilename: 'playbook-comercial-b2b-v1.2.pdf',
        versionLabel: 'v1.2',
        discipline: 'Comercial',
        organizationId: TW_TWINS_ORG_ID,
        departmentId: DEPT_COM_ID,
        isOfficial: true,
        createdAt: isoOffsetDays(-14),
        updatedAt: isoOffsetDays(-6),
      },
      {
        id: 'doc_isk_eng_01',
        title: 'Guia Curricular de Algoritmos e Estruturas de Dados',
        originalFilename: 'guia-algoritmos-ed-v1.0.pdf',
        versionLabel: 'v1.0',
        discipline: 'Engenharia Informática',
        organizationId: ISK_ORG_ID,
        departmentId: DEPT_ENG_ID,
        isOfficial: true,
        createdAt: isoOffsetDays(-10),
        updatedAt: isoOffsetDays(-5),
      },
      {
        id: 'doc_uan_tcc_guide',
        title: 'Normas Metodológicas de Monografia (TCC) e Citações APA/ABNT — FEC UAN',
        originalFilename: 'normas-tcc-uan-fec-2027.pdf',
        versionLabel: 'v2027.1',
        discipline: 'Finanças e Contabilidade',
        organizationId: UAN_FEC_ORG_ID,
        departmentId: DEPT_UAN_FIN_ID,
        isOfficial: true,
        createdAt: isoOffsetDays(-18),
        updatedAt: isoOffsetDays(-4),
      },
      {
        id: 'doc_uan_tcc_01',
        title: 'Impacto da Retenção do IVA no Fluxo de Caixa das PME em Luanda (2023–2026)',
        originalFilename: 'monografia-beatriz-kambamba-iva-pme.pdf',
        versionLabel: 'v1.2',
        discipline: 'Finanças e Contabilidade',
        organizationId: UAN_FEC_ORG_ID,
        departmentId: DEPT_UAN_FIN_ID,
        isOfficial: false,
        createdAt: isoOffsetDays(-7),
        updatedAt: isoOffsetDays(-2),
      },
      {
        id: 'doc_uan_tcc_02',
        title: 'Controlo Interno e Risco Cambial em Empresas Importadoras de Benguela',
        originalFilename: 'monografia-tomas-luamba-risco-cambial.pdf',
        versionLabel: 'v0.9',
        discipline: 'Finanças e Contabilidade',
        organizationId: UAN_FEC_ORG_ID,
        departmentId: DEPT_UAN_FIN_ID,
        isOfficial: false,
        createdAt: isoOffsetDays(-6),
        updatedAt: isoOffsetDays(-1),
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
        institution: seed.institution ?? 'TW.TWINS',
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

export interface SupabaseRestErrorInfo {
  status: number;
  code: string | null;
  message: string;
  details: string | null;
  hint: string | null;
}

function generateUniqueReferralCode(): string {
  const suffix = `${Math.random().toString(36).substring(2, 6)}${crypto
    .randomBytes(2)
    .toString('hex')}`
    .replace(/[^a-z0-9]/gi, '')
    .substring(0, 6)
    .toUpperCase();
  return `KDL-${suffix.padEnd(6, 'X')}`;
}

function extractDbErrorInfo(err: unknown): {
  code: string | null;
  message: string;
  details: string | null;
  hint: string | null;
} {
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    return {
      code: typeof rec.code === 'string' && rec.code.trim() ? rec.code.trim() : null,
      message:
        typeof rec.message === 'string' && rec.message.trim()
          ? rec.message.trim()
          : 'Erro desconhecido na base de dados.',
      details:
        typeof rec.detail === 'string' && rec.detail.trim()
          ? rec.detail.trim()
          : typeof rec.details === 'string' && rec.details.trim()
            ? rec.details.trim()
            : null,
      hint: typeof rec.hint === 'string' && rec.hint.trim() ? rec.hint.trim() : null,
    };
  }
  return {
    code: null,
    message: err instanceof Error ? err.message : String(err ?? 'Erro desconhecido'),
    details: null,
    hint: null,
  };
}

function formatDbErrorDetail(
  fallback: string,
  err: { code: string | null; message: string; details: string | null; hint: string | null } | null,
): string {
  if (!err) return fallback;
  const parts = [
    err.code ? `[${err.code}]` : null,
    err.message || null,
    err.details ? `(${err.details})` : null,
    err.hint ? `Dica: ${err.hint}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : fallback;
}

async function parseSupabaseRestError(res: Response): Promise<SupabaseRestErrorInfo> {
  const rawText = await res.text().catch(() => '');
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      return {
        status: res.status,
        code: typeof parsed.code === 'string' ? parsed.code : String(res.status),
        message:
          typeof parsed.message === 'string' && parsed.message.trim()
            ? parsed.message.trim()
            : rawText.slice(0, 400),
        details: typeof parsed.details === 'string' && parsed.details.trim() ? parsed.details.trim() : null,
        hint: typeof parsed.hint === 'string' && parsed.hint.trim() ? parsed.hint.trim() : null,
      };
    } catch {
      return {
        status: res.status,
        code: String(res.status),
        message: rawText.slice(0, 400),
        details: null,
        hint: null,
      };
    }
  }
  return {
    status: res.status,
    code: String(res.status),
    message: res.statusText || `HTTP ${res.status}`,
    details: null,
    hint: null,
  };
}

async function supabaseRestInsertWithError<T>(
  table: string,
  payload: unknown,
): Promise<{ data: T[] | null; error: SupabaseRestErrorInfo | null }> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return {
      data: null,
      error: {
        status: 500,
        code: 'SUPABASE_NOT_CONFIGURED',
        message: 'Supabase service role não está configurado no servidor.',
        details: null,
        hint: null,
      },
    };
  }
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
    if (!res.ok) {
      const error = await parseSupabaseRestError(res);
      return { data: null, error };
    }
    const json = (await res.json()) as unknown;
    return { data: Array.isArray(json) ? (json as T[]) : [], error: null };
  } catch (err) {
    return {
      data: null,
      error: {
        status: 500,
        code: 'SUPABASE_FETCH_ERROR',
        message: err instanceof Error ? err.message : 'Erro de ligação ao Supabase REST.',
        details: null,
        hint: null,
      },
    };
  }
}

async function supabaseRestPatchWithError<T>(
  tableAndQuery: string,
  payload: unknown,
): Promise<{ data: T[] | null; error: SupabaseRestErrorInfo | null }> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return {
      data: null,
      error: {
        status: 500,
        code: 'SUPABASE_NOT_CONFIGURED',
        message: 'Supabase service role não está configurado no servidor.',
        details: null,
        hint: null,
      },
    };
  }
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${tableAndQuery}`, {
      method: 'PATCH',
      headers: {
        apikey: cfg.serviceRoleKey,
        Authorization: `Bearer ${cfg.serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const error = await parseSupabaseRestError(res);
      return { data: null, error };
    }
    const json = (await res.json()) as unknown;
    return { data: Array.isArray(json) ? (json as T[]) : [], error: null };
  } catch (err) {
    return {
      data: null,
      error: {
        status: 500,
        code: 'SUPABASE_FETCH_ERROR',
        message: err instanceof Error ? err.message : 'Erro de ligação ao Supabase REST.',
        details: null,
        hint: null,
      },
    };
  }
}

async function supabaseRestInsert<T>(table: string, payload: unknown): Promise<T[] | null> {
  const res = await supabaseRestInsertWithError<T>(table, payload);
  return res.data;
}

async function supabaseRestPatch<T>(
  tableAndQuery: string,
  payload: unknown,
): Promise<T[] | null> {
  const res = await supabaseRestPatchWithError<T>(tableAndQuery, payload);
  return res.data;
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
          pilot_expires_at?: string | null;
          enabled_modules?: unknown;
          pilot_limits?: unknown;
          is_active: boolean;
          created_at?: string | null;
          updated_at?: string | null;
        }>(
          'SELECT id, name, slug, org_type, plan_tier, max_seats, pilot_expires_at, enabled_modules, pilot_limits, is_active, created_at, updated_at FROM public.organizations WHERE is_active = TRUE ORDER BY created_at ASC',
        ).catch(() =>
          dbQuery<{
            id: string;
            name: string;
            slug: string;
            org_type: OrgType;
            plan_tier: OrgPlanTier;
            max_seats: number;
            pilot_expires_at?: string | null;
            enabled_modules?: unknown;
            is_active: boolean;
            created_at?: string | null;
            updated_at?: string | null;
          }>(
            'SELECT id, name, slug, org_type, plan_tier, max_seats, pilot_expires_at, enabled_modules, is_active, created_at, updated_at FROM public.organizations WHERE is_active = TRUE ORDER BY created_at ASC',
          ).catch(() =>
            dbQuery<{
              id: string;
              name: string;
              slug: string;
              org_type: OrgType;
              plan_tier: OrgPlanTier;
              max_seats: number;
              is_active: boolean;
              created_at?: string | null;
              updated_at?: string | null;
            }>(
              'SELECT id, name, slug, org_type, plan_tier, max_seats, is_active, created_at, updated_at FROM public.organizations WHERE is_active = TRUE ORDER BY created_at ASC',
            ),
          ),
        ),
        dbQuery<{
          id: string;
          organization_id: string;
          name: string;
          slug: string;
          manager_user_id: string | null;
          join_code?: string | null;
          join_code_active?: boolean | null;
          is_active: boolean;
        }>(
          'SELECT id, organization_id, name, slug, manager_user_id, join_code, join_code_active, is_active FROM public.departments WHERE is_active = TRUE ORDER BY name ASC',
        ).catch(() =>
          dbQuery<{
            id: string;
            organization_id: string;
            name: string;
            slug: string;
            manager_user_id: string | null;
            is_active: boolean;
          }>(
            'SELECT id, organization_id, name, slug, manager_user_id, is_active FROM public.departments WHERE is_active = TRUE ORDER BY name ASC',
          ),
        ),
        dbQuery<{
          id: string;
          organization_id: string;
          department_id: string | null;
          user_id: string;
          role: OrgMemberRole;
          supervisor_id: string | null;
          is_active: boolean;
          joined_at: string;
        }>('SELECT id, organization_id, department_id, user_id, role, supervisor_id, is_active, joined_at FROM public.organization_members ORDER BY joined_at ASC'),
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
          organization_id: string | null;
          department_id: string | null;
          is_official: boolean | null;
          created_at: string;
          updated_at: string;
        }>('SELECT id, title, original_filename, version_label, discipline, organization_id, department_id, is_official, created_at, updated_at FROM public.documents WHERE organization_id IS NOT NULL ORDER BY updated_at DESC LIMIT 500'),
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
        pilotExpiresAt:
          'pilot_expires_at' in r && r.pilot_expires_at
            ? new Date(r.pilot_expires_at).toISOString()
            : null,
        enabledModules: normalizeEnabledModules(
          'enabled_modules' in r ? r.enabled_modules : undefined,
          r.org_type,
        ),
        pilotLimits: normalizePilotLimits('pilot_limits' in r ? r.pilot_limits : undefined),
        isActive: Boolean(r.is_active),
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined,
      })),
      departments: deptRes.rows.map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        name: r.name,
        slug: r.slug,
        managerUserId: r.manager_user_id,
        joinCode: 'join_code' in r && typeof r.join_code === 'string' && r.join_code.trim() ? r.join_code.trim().toUpperCase() : null,
        joinCodeActive: 'join_code_active' in r && typeof r.join_code_active === 'boolean' ? r.join_code_active : true,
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
        organizationId: r.organization_id,
        departmentId: r.department_id,
        isOfficial: Boolean(r.is_official ?? false),
        createdAt: new Date(r.created_at).toISOString(),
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
    supabaseRestGet<Record<string, unknown>>('organization_members?order=joined_at.asc'),
    supabaseRestGet<Record<string, unknown>>('missions?is_active=eq.true&order=created_at.desc'),
    supabaseRestGet<Record<string, unknown>>('mission_progress'),
    supabaseRestGet<Record<string, unknown>>('department_learning_events?order=created_at.desc&limit=2000'),
    supabaseRestGet<Record<string, unknown>>(
      'documents?organization_id=not.is.null&order=updated_at.desc&limit=500',
    ),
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
    organizations: orgs.map((r) => {
      const orgType = (r.org_type as OrgType) || 'corporate';
      return {
        id: String(r.id),
        name: String(r.name),
        slug: String(r.slug),
        orgType,
        planTier: (r.plan_tier as OrgPlanTier) || 'pilot',
        maxSeats: Number(r.max_seats ?? 30),
        pilotExpiresAt:
          typeof r.pilot_expires_at === 'string' && r.pilot_expires_at.trim()
            ? new Date(r.pilot_expires_at).toISOString()
            : null,
        enabledModules: normalizeEnabledModules(r.enabled_modules, orgType),
        pilotLimits: normalizePilotLimits(r.pilot_limits),
        isActive: Boolean(r.is_active ?? true),
        createdAt: typeof r.created_at === 'string' ? r.created_at : undefined,
        updatedAt: typeof r.updated_at === 'string' ? r.updated_at : undefined,
      };
    }),
    departments: depts.map((r) => ({
      id: String(r.id),
      organizationId: String(r.organization_id),
      name: String(r.name),
      slug: String(r.slug),
      managerUserId: r.manager_user_id ? String(r.manager_user_id) : null,
      joinCode: typeof r.join_code === 'string' && r.join_code.trim() ? r.join_code.trim().toUpperCase() : null,
      joinCodeActive: typeof r.join_code_active === 'boolean' ? r.join_code_active : true,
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
      organizationId: r.organization_id ? String(r.organization_id) : null,
      departmentId: r.department_id ? String(r.department_id) : null,
      isOfficial: Boolean(r.is_official ?? false),
      createdAt: String(r.created_at ?? r.updated_at ?? new Date().toISOString()),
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

function canManageTeamRole(role: OrgMemberRole): boolean {
  return role === 'org_admin' || role === 'owner' || role === 'dept_manager';
}

function canCreateDepartmentsRole(role: OrgMemberRole): boolean {
  return role === 'org_admin' || role === 'owner';
}

function canManageLibraryRole(role: OrgMemberRole): boolean {
  return (
    role === 'org_admin' ||
    role === 'owner' ||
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

function computePilotState(org: OrgRecord): {
  pilotExpiresAt: string | null;
  pilotDaysRemaining: number | null;
  isPilotExpired: boolean;
} {
  if (org.planTier !== 'pilot') {
    return {
      pilotExpiresAt: org.pilotExpiresAt ?? null,
      pilotDaysRemaining: null,
      isPilotExpired: false,
    };
  }
  const effectiveExpiresAt =
    org.pilotExpiresAt ??
    (org.createdAt
      ? new Date(new Date(org.createdAt).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
      : null);
  if (!effectiveExpiresAt) {
    return {
      pilotExpiresAt: null,
      pilotDaysRemaining: null,
      isPilotExpired: false,
    };
  }
  const expiresMs = new Date(effectiveExpiresAt).getTime();
  if (!Number.isFinite(expiresMs)) {
    return {
      pilotExpiresAt: null,
      pilotDaysRemaining: null,
      isPilotExpired: false,
    };
  }
  const diffMs = expiresMs - Date.now();
  const isPilotExpired = diffMs <= 0;
  const pilotDaysRemaining = isPilotExpired
    ? 0
    : Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
  return {
    pilotExpiresAt: effectiveExpiresAt,
    pilotDaysRemaining,
    isPilotExpired,
  };
}

export function assertPilotNotExpired(
  dataset: InstitutionalDataset,
  organizationId: string,
): void {
  const org = dataset.organizations.find((o) => o.id === organizationId);
  if (!org) return;
  const pilotState = computePilotState(org);
  if (org.planTier === 'pilot' && pilotState.isPilotExpired) {
    throw new ApiProblemError({
      status: 403,
      code: 'PILOT_EXPIRED_READ_ONLY',
      title: 'Modo Piloto expirado — acesso em modo apenas leitura',
      detail:
        'O período piloto desta organização terminou. Todos os dados, relatórios e notas estão preservados em modo de consulta. Contacte a equipa comercial da Kudula para prolongar o piloto ou activar o plano institucional.',
    });
  }
}

function getEffectiveMembershipsForUser(
  dataset: InstitutionalDataset,
  user: UserProfile,
): InstitutionalMembership[] {
  const orgById = new Map(dataset.organizations.map((o) => [o.id, o]));
  const deptById = new Map(dataset.departments.map((d) => [d.id, d]));

  const activeSeatsByOrg = new Map<string, number>();
  for (const m of dataset.members) {
    if (m.isActive) {
      activeSeatsByOrg.set(m.organizationId, (activeSeatsByOrg.get(m.organizationId) ?? 0) + 1);
    }
  }

  const rows = dataset.members.filter(
    (m) => m.isActive && m.userId === user.id && orgById.has(m.organizationId),
  );

  // Platform-level global admins always receive org_admin support access across all active
  // organizations so "Entrar Como" (Modo Suporte Admin) works for every tenant seamlessly.
  if (user.role === 'admin' && dataset.organizations.length > 0) {
    const explicitByOrgId = new Map(rows.map((m) => [m.organizationId, m]));
    return dataset.organizations.map((org) => {
      const explicit = explicitByOrgId.get(org.id);
      const pilot = computePilotState(org);
      return {
        membershipId: explicit?.id ?? `platform_admin_${org.id}`,
        organizationId: org.id,
        organizationName: org.name,
        organizationSlug: org.slug,
        orgType: org.orgType,
        planTier: org.planTier,
        maxSeats: org.maxSeats,
        activeSeatsCount: activeSeatsByOrg.get(org.id) ?? 0,
        pilotExpiresAt: pilot.pilotExpiresAt,
        pilotDaysRemaining: pilot.pilotDaysRemaining,
        isPilotExpired: pilot.isPilotExpired,
        enabledModules: org.enabledModules,
        pilotLimits: org.pilotLimits,
        departmentId: null,
        departmentName: null,
        role: 'org_admin' as OrgMemberRole,
        supervisorId: null,
        isActive: true,
        joinedAt: explicit?.joinedAt ?? user.createdAt,
      };
    });
  }

  return rows.map((m) => {
    const org = orgById.get(m.organizationId)!;
    const dept = m.departmentId ? deptById.get(m.departmentId) ?? null : null;
    const pilot = computePilotState(org);
    return {
      membershipId: m.id,
      organizationId: org.id,
      organizationName: org.name,
      organizationSlug: org.slug,
      orgType: org.orgType,
      planTier: org.planTier,
      maxSeats: org.maxSeats,
      activeSeatsCount: activeSeatsByOrg.get(org.id) ?? 0,
      pilotExpiresAt: pilot.pilotExpiresAt,
      pilotDaysRemaining: pilot.pilotDaysRemaining,
      isPilotExpired: pilot.isPilotExpired,
      enabledModules: org.enabledModules,
      pilotLimits: org.pilotLimits,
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
  const { dataset, source } = await resolveDataset();
  const memberships = getEffectiveMembershipsForUser(dataset, user);

  if (memberships.length === 0) {
    return {
      memberships: [],
      activeMembership: null,
      accessibleDepartments: [],
      canViewExecutive: false,
      canManageMissions: false,
      canViewAlerts: false,
      canManageTeam: false,
      canCreateDepartments: false,
      canManageLibrary: false,
      canViewHeatmap: false,
      canUseUniversityModule: false,
      canManageJoinCodes: false,
      canManageVouchers: false,
      canViewThesisAudits: false,
      isPilotReadOnly: false,
    };
  }

  const baseActiveMembership =
    (requestedOrgId ? memberships.find((m) => m.organizationId === requestedOrgId) : null) ??
    memberships[0];

  let activeMembership = baseActiveMembership;
  const activeOrg = dataset.organizations.find(
    (o) => o.id === baseActiveMembership.organizationId,
  );
  if (activeOrg && activeOrg.planTier === 'pilot') {
    const officialPdfsCount = dataset.officialDocuments.filter(
      (d) => d.organizationId === activeOrg.id && d.isOfficial,
    ).length;
    const monthMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const fallbackQ = dataset.events.filter(
      (e) =>
        e.organizationId === activeOrg.id &&
        e.eventType === 'question' &&
        new Date(e.createdAt).getTime() >= monthMs,
    ).length;
    const pilotUsage = await getPilotUsageForOrg({
      source,
      org: activeOrg,
      officialPdfsCount,
      userId: user.id,
      fallbackQuestionEventsLast30d: fallbackQ,
    });
    activeMembership = {
      ...baseActiveMembership,
      pilotUsage,
    };
  }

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

  const modules = activeMembership.enabledModules;
  const canUseUniversityModule =
    modules.join_code || modules.vouchers || modules.thesis_audit;
  const canManageJoinCodes =
    modules.join_code && canCreateMissionRole(activeMembership.role);
  const canManageVouchers =
    modules.vouchers && canManageTeamRole(activeMembership.role);
  const canViewThesisAudits = modules.thesis_audit;
  const isPilotReadOnly =
    activeMembership.planTier === 'pilot' && activeMembership.isPilotExpired;

  return {
    memberships,
    activeMembership,
    accessibleDepartments,
    canViewExecutive: isExecutiveRole(activeMembership.role),
    canManageMissions: canCreateMissionRole(activeMembership.role),
    canViewAlerts: canViewAlertsRole(activeMembership.role),
    canManageTeam:
      canManageTeamRole(activeMembership.role) ||
      (canUseUniversityModule && activeMembership.role === 'dept_supervisor'),
    canCreateDepartments: canCreateDepartmentsRole(activeMembership.role),
    canManageLibrary: canManageLibraryRole(activeMembership.role),
    canViewHeatmap: canViewAlertsRole(activeMembership.role),
    canUseUniversityModule,
    canManageJoinCodes,
    canManageVouchers,
    canViewThesisAudits,
    isPilotReadOnly,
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
    // Screen 4 (+ Nova Missão) & member docs MUST strictly show only active official docs
    if (!doc.isOfficial) return false;
    if (doc.organizationId && doc.organizationId !== organizationId) return false;
    if (!doc.organizationId && doc.departmentId && !orgDeptIds.has(doc.departmentId)) return false;
    if (doc.departmentId && !orgDeptIds.has(doc.departmentId)) return false;
    if (departmentId) {
      return doc.departmentId === departmentId;
    }
    if (!isExecutiveRole(membership.role) && membership.departmentId) {
      return doc.departmentId === membership.departmentId;
    }
    return true;
  });
}

export async function listAssignableMembersForDepartment(
  user: UserProfile,
  organizationId: string,
  departmentId: string,
): Promise<InstitutionalAssignableMemberOption[]> {
  const { dataset } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);

  if (!canCreateMissionRole(membership.role)) {
    throw new ApiProblemError({
      status: 403,
      code: 'MISSION_ASSIGNEE_LIST_FORBIDDEN',
      title: 'Sem permissão para listar destinatários',
      detail: 'Apenas administradores, gestores ou supervisores podem atribuir missões.',
    });
  }

  if (!isExecutiveRole(membership.role) && membership.departmentId !== departmentId) {
    throw new ApiProblemError({
      status: 403,
      code: 'CROSS_DEPARTMENT_FORBIDDEN',
      title: 'Acesso negado a outro departamento',
      detail: 'Só pode listar membros activos do departamento ao qual está vinculado.',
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
      detail: 'O departamento seleccionado não existe nesta organização.',
    });
  }

  const eligible = dataset.members.filter((m) => {
    if (!m.isActive || m.organizationId !== organizationId || m.departmentId !== departmentId) {
      return false;
    }
    if (m.role !== 'member') return false;
    if (membership.role === 'dept_supervisor') {
      return m.supervisorId === user.id;
    }
    return true;
  });

  return eligible
    .map((m) => {
      const info = resolveUserLite(dataset, m.userId);
      return {
        userId: m.userId,
        name: info.name,
        email: info.email,
        departmentId,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
}

export async function createDepartmentMission(
  user: UserProfile,
  organizationId: string,
  departmentId: string,
  input: CreateMissionInput,
): Promise<CreateMissionResponse> {
  const { dataset, source } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);
  assertPilotNotExpired(dataset, organizationId);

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

  // Active eligible learners in scope (`role = 'member'` and `is_active = true`)
  const eligibleMembers = dataset.members.filter((m) => {
    if (!m.isActive || m.organizationId !== organizationId || m.departmentId !== departmentId) {
      return false;
    }
    if (m.role !== 'member') return false;
    if (membership.role === 'dept_supervisor') {
      return m.supervisorId === user.id;
    }
    return true;
  });

  const requestedAssignee = input.assigneeUserId?.trim();
  let targetMembers = eligibleMembers;
  let assignedMemberName: string | null = null;

  if (requestedAssignee && requestedAssignee !== 'all') {
    const specificMember = eligibleMembers.find((m) => m.userId === requestedAssignee);
    if (!specificMember) {
      throw new ApiProblemError({
        status: 400,
        code: 'INVALID_MISSION_ASSIGNEE',
        title: 'Destinatário inválido',
        detail: 'O colaborador seleccionado não está activo ou não pertence ao escopo deste departamento.',
      });
    }
    targetMembers = [specificMember];
    assignedMemberName = resolveUserLite(dataset, specificMember.userId).name;
  }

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
    assignedMemberName,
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
  const nowDate = new Date();
  const now = nowDate.toISOString();
  const pilotExpiresAt = new Date(nowDate.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const enabledModules = defaultEnabledModulesForOrgType(orgType);

  let persistedRemotely = false;

  if (isDatabaseReady()) {
    await withDbTransaction(async (client) => {
      try {
        await client.query(
          `INSERT INTO public.organizations (id, name, slug, org_type, plan_tier, max_seats, pilot_expires_at, enabled_modules, is_active, created_at, updated_at)
           VALUES ($1, $2, $3, $4, 'pilot', 30, $5::timestamptz, $6::jsonb, TRUE, $7::timestamptz, $7::timestamptz)`,
          [organizationId, cleanName, slug, orgType, pilotExpiresAt, JSON.stringify(enabledModules), now],
        );
      } catch {
        try {
          await client.query(
            `INSERT INTO public.organizations (id, name, slug, org_type, plan_tier, max_seats, pilot_expires_at, is_active, created_at, updated_at)
             VALUES ($1, $2, $3, $4, 'pilot', 30, $5::timestamptz, TRUE, $6::timestamptz, $6::timestamptz)`,
            [organizationId, cleanName, slug, orgType, pilotExpiresAt, now],
          );
        } catch {
          await client.query(
            `INSERT INTO public.organizations (id, name, slug, org_type, plan_tier, max_seats, is_active, created_at, updated_at)
             VALUES ($1, $2, $3, $4, 'pilot', 30, TRUE, $5::timestamptz, $5::timestamptz)`,
            [organizationId, cleanName, slug, orgType, now],
          );
        }
      }
      await client.query(
        `INSERT INTO public.organization_members (id, organization_id, department_id, user_id, role, supervisor_id, is_active, joined_at, updated_at)
         VALUES ($1, $2, NULL, $3, 'org_admin', NULL, TRUE, $4::timestamptz, $4::timestamptz)
         ON CONFLICT (organization_id, user_id) DO UPDATE SET role = 'org_admin', is_active = TRUE, updated_at = EXCLUDED.updated_at`,
        [membershipId, organizationId, input.userId, now],
      );
    });
    persistedRemotely = true;
  } else if (getSupabaseServiceConfig() !== null) {
    let orgInserted = await supabaseRestInsert('organizations', {
      id: organizationId,
      name: cleanName,
      slug,
      org_type: orgType,
      plan_tier: 'pilot',
      max_seats: 30,
      pilot_expires_at: pilotExpiresAt,
      enabled_modules: enabledModules,
      is_active: true,
      created_at: now,
      updated_at: now,
    });
    if (!orgInserted) {
      orgInserted = await supabaseRestInsert('organizations', {
        id: organizationId,
        name: cleanName,
        slug,
        org_type: orgType,
        plan_tier: 'pilot',
        max_seats: 30,
        pilot_expires_at: pilotExpiresAt,
        is_active: true,
        created_at: now,
        updated_at: now,
      });
    }
    if (!orgInserted) {
      orgInserted = await supabaseRestInsert('organizations', {
        id: organizationId,
        name: cleanName,
        slug,
        org_type: orgType,
        plan_tier: 'pilot',
        max_seats: 30,
        is_active: true,
        created_at: now,
        updated_at: now,
      });
    }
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
      maxSeats: 30,
      pilotExpiresAt,
      enabledModules,
      pilotLimits: { ...DEFAULT_PILOT_LIMITS },
      isActive: true,
      createdAt: now,
      updatedAt: now,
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

// ============================================================================
// PHASE 2: Governance — Screen 5 (Team & Departments) & Screen 6 (Official Library)
// ============================================================================

function buildSlugBase(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'departamento'
  );
}

function buildTeamMemberRow(
  dataset: InstitutionalDataset,
  member: MemberRecord,
  viewerRole: OrgMemberRole,
  viewerUserId: string,
  activeAdminCount: number,
  deptById: Map<string, DeptRecord>,
): InstitutionalTeamMemberRow {
  const u = resolveUserLite(dataset, member.userId);
  const dept = member.departmentId ? deptById.get(member.departmentId) ?? null : null;
  const supervisorName = member.supervisorId
    ? resolveUserLite(dataset, member.supervisorId).name
    : null;

  const targetIsOrgAdmin = member.role === 'org_admin' || member.role === 'owner';
  const isLastActiveAdmin = targetIsOrgAdmin && member.isActive && activeAdminCount <= 1;
  const canToggleStatus =
    !isLastActiveAdmin &&
    (canCreateDepartmentsRole(viewerRole) ||
      (viewerRole === 'dept_manager' &&
        (member.role === 'dept_supervisor' || member.role === 'member') &&
        member.userId !== viewerUserId));

  return {
    membershipId: member.id,
    userId: member.userId,
    name: u.name,
    email: u.email,
    role: member.role,
    departmentId: member.departmentId,
    departmentName: dept?.name ?? null,
    supervisorId: member.supervisorId,
    supervisorName,
    isActive: member.isActive,
    joinedAt: member.joinedAt,
    canToggleStatus,
  };
}

export async function getInstitutionalTeamManagement(
  user: UserProfile,
  organizationId: string,
): Promise<InstitutionalTeamManagementResponse> {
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

  const isUniversitySupervisor =
    (org.orgType === 'university' || org.orgType === 'academy') &&
    membership.role === 'dept_supervisor';

  if (!canManageTeamRole(membership.role) && !isUniversitySupervisor) {
    throw new ApiProblemError({
      status: 403,
      code: 'TEAM_MANAGEMENT_FORBIDDEN',
      title: 'Acesso restrito à gestão de equipa',
      detail: 'Apenas administradores da organização e gestores de departamento podem aceder à gestão de equipa.',
    });
  }

  const isOrgAdmin = canCreateDepartmentsRole(membership.role);
  const orgDepts = dataset.departments.filter(
    (d) => d.organizationId === organizationId && d.isActive,
  );
  const deptById = new Map(orgDepts.map((d) => [d.id, d]));

  const allOrgMembers = dataset.members.filter((m) => m.organizationId === organizationId);
  const activeCount = allOrgMembers.filter((m) => m.isActive).length;
  const revokedCount = allOrgMembers.filter((m) => !m.isActive).length;
  const activeAdminCount = allOrgMembers.filter(
    (m) => m.isActive && (m.role === 'org_admin' || m.role === 'owner'),
  ).length;

  const visibleDepts = isOrgAdmin
    ? orgDepts
    : orgDepts.filter((d) => d.id === membership.departmentId);

  const visibleMembers = isOrgAdmin
    ? allOrgMembers
    : isUniversitySupervisor
      ? allOrgMembers.filter(
          (m) =>
            m.departmentId === membership.departmentId &&
            (m.supervisorId === user.id || m.userId === user.id),
        )
      : allOrgMembers.filter((m) => m.departmentId === membership.departmentId);

  const departments: InstitutionalDepartmentSummary[] = visibleDepts.map((dept) => {
    const deptMembers = allOrgMembers.filter((m) => m.departmentId === dept.id);
    const managerName = dept.managerUserId
      ? resolveUserLite(dataset, dept.managerUserId).name
      : deptMembers.find((m) => m.isActive && m.role === 'dept_manager')
        ? resolveUserLite(
            dataset,
            deptMembers.find((m) => m.isActive && m.role === 'dept_manager')!.userId,
          ).name
        : null;
    return {
      id: dept.id,
      name: dept.name,
      slug: dept.slug,
      managerUserId: dept.managerUserId,
      managerName,
      joinCode: dept.joinCode ?? null,
      joinCodeActive: dept.joinCodeActive ?? true,
      activeMembersCount: deptMembers.filter((m) => m.isActive).length,
      revokedMembersCount: deptMembers.filter((m) => !m.isActive).length,
    };
  });

  const supervisors: InstitutionalSupervisorOption[] = visibleMembers
    .filter(
      (m) =>
        m.isActive &&
        (m.role === 'dept_supervisor' || m.role === 'dept_manager' || m.role === 'org_admin' || m.role === 'owner'),
    )
    .map((m) => {
      const u = resolveUserLite(dataset, m.userId);
      return {
        userId: m.userId,
        name: u.name,
        email: u.email,
        role: m.role,
        departmentId: m.departmentId,
      };
    });

  const members: InstitutionalTeamMemberRow[] = visibleMembers
    .map((m) =>
      buildTeamMemberRow(dataset, m, membership.role, user.id, activeAdminCount, deptById),
    )
    .sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return a.name.localeCompare(b.name, 'pt');
    });

  return {
    organizationId: org.id,
    organizationName: org.name,
    orgType: org.orgType,
    planTier: org.planTier,
    viewerRole: membership.role,
    viewerDepartmentId: membership.departmentId,
    canCreateDepartments: isOrgAdmin,
    assignableRoles: isOrgAdmin
      ? ['org_admin', 'dept_manager', 'dept_supervisor', 'member']
      : isUniversitySupervisor
        ? []
        : ['dept_supervisor', 'member'],
    seats: {
      activeCount,
      revokedCount,
      maxSeats: org.maxSeats,
      availableSeats: Math.max(0, org.maxSeats - activeCount),
    },
    departments,
    supervisors,
    members,
    generatedAt: new Date().toISOString(),
  };
}

export async function createInstitutionalDepartment(
  user: UserProfile,
  organizationId: string,
  input: CreateDepartmentInput,
): Promise<CreateDepartmentResponse> {
  const { dataset, source } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);
  assertPilotNotExpired(dataset, organizationId);

  if (!canCreateDepartmentsRole(membership.role)) {
    throw new ApiProblemError({
      status: 403,
      code: 'DEPARTMENT_CREATE_FORBIDDEN',
      title: 'Apenas administradores podem criar departamentos',
      detail: 'Apenas o administrador da organização pode criar novos departamentos.',
    });
  }

  const cleanName = input.name.trim().slice(0, 100);
  if (cleanName.length < 2) {
    throw new ApiProblemError({
      status: 422,
      code: 'INVALID_DEPARTMENT_NAME',
      title: 'Nome de departamento inválido',
      detail: 'Indique um nome com pelo menos 2 caracteres.',
      errors: [{ field: 'name', message: 'Nome do departamento obrigatório.' }],
    });
  }

  const existingDepts = dataset.departments.filter(
    (d) => d.organizationId === organizationId && d.isActive,
  );
  if (existingDepts.some((d) => d.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new ApiProblemError({
      status: 409,
      code: 'DEPARTMENT_ALREADY_EXISTS',
      title: 'Departamento já existente',
      detail: `Já existe um departamento com o nome "${cleanName}" nesta organização.`,
    });
  }

  const baseSlug = buildSlugBase(cleanName);
  const slugConflict = existingDepts.some((d) => d.slug === baseSlug);
  const slug = slugConflict ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}` : baseSlug;
  const deptId = crypto.randomUUID();
  const now = new Date().toISOString();

  if (source === 'postgres' && isDatabaseReady()) {
    await dbQuery(
      `INSERT INTO public.departments (id, organization_id, name, slug, manager_user_id, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, NULL, TRUE, $5::timestamptz, $5::timestamptz)`,
      [deptId, organizationId, cleanName, slug, now],
    );
  } else if (source === 'supabase_rest') {
    const inserted = await supabaseRestInsert('departments', {
      id: deptId,
      organization_id: organizationId,
      name: cleanName,
      slug,
      manager_user_id: null,
      is_active: true,
      created_at: now,
      updated_at: now,
    });
    if (!inserted) {
      throw new ApiProblemError({
        status: 500,
        code: 'DEPARTMENT_PERSIST_FAILED',
        title: 'Falha ao criar departamento',
        detail: 'Não foi possível guardar o novo departamento no Supabase. Tente novamente.',
      });
    }
  } else {
    const mem = getMemoryDataset();
    mem.departments.push({
      id: deptId,
      organizationId,
      name: cleanName,
      slug,
      managerUserId: null,
      joinCode: null,
      joinCodeActive: true,
      isActive: true,
    });
  }

  return {
    department: {
      id: deptId,
      name: cleanName,
      slug,
      managerUserId: null,
      managerName: null,
      joinCode: null,
      joinCodeActive: true,
      activeMembersCount: 0,
      revokedMembersCount: 0,
    },
  };
}

export async function addInstitutionalMember(
  user: UserProfile,
  organizationId: string,
  input: AddOrganizationMemberInput,
): Promise<AddOrganizationMemberResponse> {
  const { dataset, source } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);
  assertPilotNotExpired(dataset, organizationId);

  if (!canManageTeamRole(membership.role)) {
    throw new ApiProblemError({
      status: 403,
      code: 'MEMBER_ADD_FORBIDDEN',
      title: 'Sem permissão para adicionar membros',
      detail: 'Apenas administradores e gestores de departamento podem adicionar membros.',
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

  const isOrgAdmin = canCreateDepartmentsRole(membership.role);
  const targetRole = input.role;

  // Enforce strict role hierarchy for dept_manager
  if (!isOrgAdmin && (targetRole === 'org_admin' || targetRole === 'dept_manager')) {
    throw new ApiProblemError({
      status: 403,
      code: 'ROLE_ASSIGNMENT_FORBIDDEN',
      title: 'Papel não autorizado',
      detail: 'Gestores de departamento só podem adicionar supervisores ou membros no seu departamento.',
    });
  }

  if (!isOrgAdmin && input.departmentId && input.departmentId !== membership.departmentId) {
    throw new ApiProblemError({
      status: 403,
      code: 'CROSS_DEPARTMENT_FORBIDDEN',
      title: 'Acesso restrito ao seu departamento',
      detail: 'Só pode adicionar membros ao departamento que gere.',
    });
  }

  const resolvedDepartmentId = isOrgAdmin
    ? input.departmentId || null
    : membership.departmentId;

  if (targetRole !== 'org_admin' && !resolvedDepartmentId) {
    throw new ApiProblemError({
      status: 422,
      code: 'DEPARTMENT_REQUIRED',
      title: 'Departamento obrigatório',
      detail: 'Seleccione um departamento para este membro.',
      errors: [{ field: 'departmentId', message: 'Seleccione um departamento.' }],
    });
  }

  if (resolvedDepartmentId) {
    const dept = dataset.departments.find(
      (d) => d.id === resolvedDepartmentId && d.organizationId === organizationId && d.isActive,
    );
    if (!dept) {
      throw new ApiProblemError({
        status: 404,
        code: 'DEPARTMENT_NOT_FOUND',
        title: 'Departamento não encontrado',
        detail: 'O departamento seleccionado não pertence a esta organização.',
      });
    }
    if (!isOrgAdmin && resolvedDepartmentId !== membership.departmentId) {
      throw new ApiProblemError({
        status: 403,
        code: 'CROSS_DEPARTMENT_FORBIDDEN',
        title: 'Acesso restrito ao seu departamento',
        detail: 'Só pode adicionar membros ao departamento que gere.',
      });
    }
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim().slice(0, 120);

  // Resolve supervisorId when role === 'member'
  let resolvedSupervisorId: string | null = null;
  if (targetRole === 'member' && input.supervisorId) {
    const supMember = dataset.members.find(
      (m) =>
        m.organizationId === organizationId &&
        m.userId === input.supervisorId &&
        m.isActive &&
        (m.role === 'dept_supervisor' || m.role === 'dept_manager' || m.role === 'org_admin' || m.role === 'owner'),
    );
    if (!supMember) {
      throw new ApiProblemError({
        status: 400,
        code: 'INVALID_SUPERVISOR',
        title: 'Supervisor inválido',
        detail: 'O supervisor seleccionado não está activo nesta organização.',
      });
    }
    resolvedSupervisorId = supMember.userId;
  }

  // Locate existing user by email (in dataset, PG, Supabase REST, or memory store)
  let targetUserId: string | null = null;
  let targetUserName = cleanName;
  let createdNewUserAccount = false;

  for (const u of dataset.usersById.values()) {
    if (u.email.trim().toLowerCase() === normalizedEmail) {
      targetUserId = u.id;
      targetUserName = u.name || cleanName;
      break;
    }
  }

  if (!targetUserId) {
    const storeUser = foundationStore.userRepo.findByEmail(normalizedEmail);
    if (storeUser) {
      targetUserId = storeUser.id;
      targetUserName = storeUser.name || cleanName;
    }
  }

  const now = new Date().toISOString();

  // Check if already a member of this organization
  const existingMembership = targetUserId
    ? dataset.members.find(
        (m) => m.organizationId === organizationId && m.userId === targetUserId,
      )
    : undefined;

  const activeSeatsCount = dataset.members.filter(
    (m) => m.organizationId === organizationId && m.isActive,
  ).length;

  const needsNewSeat = !existingMembership || !existingMembership.isActive;
  if (needsNewSeat && activeSeatsCount >= org.maxSeats) {
    throw new ApiProblemError({
      status: 409,
      code: 'SEAT_LIMIT_REACHED',
      title: 'Limite de lugares atingido',
      detail: `A organização atingiu o limite de ${org.maxSeats} lugares activos. Revogue um acesso inactivo ou solicite reforço de lugares.`,
    });
  }

  if (existingMembership && existingMembership.isActive) {
    throw new ApiProblemError({
      status: 409,
      code: 'MEMBER_ALREADY_ACTIVE',
      title: 'Utilizador já é membro activo',
      detail: `O e-mail ${normalizedEmail} já possui vínculo activo nesta organização.`,
    });
  }

  if (!targetUserId) {
    targetUserId = `usr_inst_${crypto.randomBytes(8).toString('hex')}`;
    createdNewUserAccount = true;
    const memoryRole = targetRole === 'member' ? 'student' : 'researcher';
    const profileType = org.orgType === 'university' ? 'university' : 'professional';
    const courseOrFocus = resolvedDepartmentId
      ? dataset.departments.find((d) => d.id === resolvedDepartmentId)?.name ?? org.name
      : org.name;
    const onboarding = createDefaultOnboardingState(profileType);
    onboarding.status = 'completed';
    onboarding.currentStep = 5;
    onboarding.completedAt = now;
    const referralCode = generateUniqueReferralCode();

    if (source === 'postgres' && isDatabaseReady()) {
      try {
        await dbQuery(
          `INSERT INTO public.users (
            id, email, name, role, profile_type, institution, course_or_focus,
            preferences, safety_profile, onboarding,
            onboarding_completed, onboarding_step, onboarding_data,
            referral_code, referrals_count, welcome_card_seen,
            created_at, updated_at
          ) VALUES (
            $1, $2, $3, 'user', $4, $5, $6,
            $7::jsonb, $8::jsonb, $9::jsonb,
            TRUE, 5, $9::jsonb,
            $10, 0, TRUE,
            $11::timestamptz, $11::timestamptz
          )
          ON CONFLICT (email) DO NOTHING`,
          [
            targetUserId,
            normalizedEmail,
            cleanName,
            profileType,
            org.name,
            courseOrFocus,
            JSON.stringify(DEFAULT_USER_PREFERENCES),
            JSON.stringify(DEFAULT_SAFETY_PROFILE),
            JSON.stringify(onboarding),
            referralCode,
            now,
          ],
        );
      } catch (err) {
        const dbErr = extractDbErrorInfo(err);
        console.error('[institutional.addMember] public.users INSERT failed (postgres):', dbErr);
        throw new ApiProblemError({
          status: 500,
          code: 'USER_PROVISION_FAILED',
          title: 'Falha ao registar utilizador',
          detail: formatDbErrorDetail(
            'Não foi possível criar o registo do utilizador no Supabase.',
            dbErr,
          ),
        });
      }
      const lookup = await dbQuery<{ id: string; name: string }>(
        'SELECT id, name FROM public.users WHERE lower(email) = lower($1) LIMIT 1',
        [normalizedEmail],
      );
      if (lookup.rows[0]) {
        targetUserId = lookup.rows[0].id;
        targetUserName = lookup.rows[0].name;
      }
    } else if (source === 'supabase_rest') {
      const existingRest = await supabaseRestGet<{ id: string; name: string }>(
        `users?email=ilike.${encodeURIComponent(normalizedEmail)}&select=id,name&limit=1`,
      );
      if (existingRest && existingRest[0]) {
        targetUserId = existingRest[0].id;
        targetUserName = existingRest[0].name || cleanName;
        createdNewUserAccount = false;
      } else {
        const userIns = await supabaseRestInsertWithError<Record<string, unknown>>('users', {
          id: targetUserId,
          email: normalizedEmail,
          name: cleanName,
          role: 'user',
          profile_type: profileType,
          institution: org.name,
          course_or_focus: courseOrFocus,
          preferences: DEFAULT_USER_PREFERENCES,
          safety_profile: DEFAULT_SAFETY_PROFILE,
          onboarding,
          onboarding_completed: true,
          onboarding_step: 5,
          onboarding_data: onboarding,
          referral_code: referralCode,
          referrals_count: 0,
          welcome_card_seen: true,
          created_at: now,
          updated_at: now,
        });
        if (!userIns.data) {
          console.error('[institutional.addMember] Supabase public.users INSERT failed:', {
            code: userIns.error?.code ?? null,
            message: userIns.error?.message ?? 'Unknown error',
            details: userIns.error?.details ?? null,
            hint: userIns.error?.hint ?? null,
          });
          throw new ApiProblemError({
            status: 500,
            code: 'USER_PROVISION_FAILED',
            title: 'Falha ao registar utilizador',
            detail: formatDbErrorDetail(
              'Não foi possível criar o registo do utilizador no Supabase.',
              userIns.error,
            ),
          });
        }
      }
    } else {
      foundationStore.userRepo.upsert({
        id: targetUserId,
        name: cleanName,
        email: normalizedEmail,
        role: memoryRole,
        profileType,
        institution: org.name,
        courseOrFocus,
        preferences: { ...DEFAULT_USER_PREFERENCES },
        safetyProfile: { ...DEFAULT_SAFETY_PROFILE },
        onboarding,
        onboardingCompleted: true,
        onboardingStep: 5,
        onboardingData: onboarding,
        referralCode,
        referralsCount: 0,
        welcomeCardSeen: true,
        createdAt: now,
      });
      getMemoryDataset().usersById.set(targetUserId, {
        id: targetUserId,
        name: cleanName,
        email: normalizedEmail,
      });
    }
  }

  const membershipId = existingMembership?.id ?? crypto.randomUUID();

  if (source === 'postgres' && isDatabaseReady()) {
    try {
      await dbQuery(
        `INSERT INTO public.organization_members (
           id, organization_id, department_id, user_id, role, supervisor_id, is_active, joined_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7::timestamptz, $7::timestamptz)
         ON CONFLICT (organization_id, user_id)
         DO UPDATE SET
           department_id = EXCLUDED.department_id,
           role = EXCLUDED.role,
           supervisor_id = EXCLUDED.supervisor_id,
           is_active = TRUE,
           updated_at = EXCLUDED.updated_at`,
        [
          membershipId,
          organizationId,
          resolvedDepartmentId,
          targetUserId,
          targetRole,
          resolvedSupervisorId,
          now,
        ],
      );
    } catch (err) {
      const dbErr = extractDbErrorInfo(err);
      console.error(
        '[institutional.addMember] public.organization_members INSERT failed (postgres):',
        dbErr,
      );
      throw new ApiProblemError({
        status: 500,
        code: 'USER_PROVISION_FAILED',
        title: 'Falha ao adicionar membro',
        detail: formatDbErrorDetail(
          'Não foi possível gravar o novo membro no Supabase.',
          dbErr,
        ),
      });
    }
  } else if (source === 'supabase_rest') {
    if (existingMembership) {
      const patched = await supabaseRestPatchWithError<Record<string, unknown>>(
        `organization_members?id=eq.${encodeURIComponent(membershipId)}&organization_id=eq.${encodeURIComponent(organizationId)}`,
        {
          department_id: resolvedDepartmentId,
          role: targetRole,
          supervisor_id: resolvedSupervisorId,
          is_active: true,
          updated_at: now,
        },
      );
      if (!patched.data) {
        console.error('[institutional.addMember] Supabase organization_members PATCH failed:', {
          code: patched.error?.code ?? null,
          message: patched.error?.message ?? 'Unknown error',
          details: patched.error?.details ?? null,
          hint: patched.error?.hint ?? null,
        });
        throw new ApiProblemError({
          status: 500,
          code: 'USER_PROVISION_FAILED',
          title: 'Falha ao actualizar membro',
          detail: formatDbErrorDetail(
            'Não foi possível reativar/actualizar o membro no Supabase.',
            patched.error,
          ),
        });
      }
    } else {
      const inserted = await supabaseRestInsertWithError<Record<string, unknown>>(
        'organization_members',
        {
          id: membershipId,
          organization_id: organizationId,
          department_id: resolvedDepartmentId,
          user_id: targetUserId,
          role: targetRole,
          supervisor_id: resolvedSupervisorId,
          is_active: true,
          joined_at: now,
          updated_at: now,
        },
      );
      if (!inserted.data) {
        console.error('[institutional.addMember] Supabase organization_members INSERT failed:', {
          code: inserted.error?.code ?? null,
          message: inserted.error?.message ?? 'Unknown error',
          details: inserted.error?.details ?? null,
          hint: inserted.error?.hint ?? null,
        });
        throw new ApiProblemError({
          status: 500,
          code: 'USER_PROVISION_FAILED',
          title: 'Falha ao adicionar membro',
          detail: formatDbErrorDetail(
            'Não foi possível gravar o novo membro no Supabase.',
            inserted.error,
          ),
        });
      }
    }
  } else {
    const mem = getMemoryDataset();
    if (existingMembership) {
      const idx = mem.members.findIndex((m) => m.id === existingMembership.id);
      if (idx >= 0) {
        mem.members[idx] = {
          ...mem.members[idx],
          departmentId: resolvedDepartmentId,
          role: targetRole,
          supervisorId: resolvedSupervisorId,
          isActive: true,
        };
      }
    } else {
      mem.members.push({
        id: membershipId,
        organizationId,
        departmentId: resolvedDepartmentId,
        userId: targetUserId,
        role: targetRole,
        supervisorId: resolvedSupervisorId,
        isActive: true,
        joinedAt: now,
      });
    }
    mem.usersById.set(targetUserId, {
      id: targetUserId,
      name: targetUserName,
      email: normalizedEmail,
    });
  }

  const deptById = new Map(
    dataset.departments
      .filter((d) => d.organizationId === organizationId)
      .map((d) => [d.id, d]),
  );
  const newMemberRec: MemberRecord = {
    id: membershipId,
    organizationId,
    departmentId: resolvedDepartmentId,
    userId: targetUserId,
    role: targetRole,
    supervisorId: resolvedSupervisorId,
    isActive: true,
    joinedAt: existingMembership?.joinedAt ?? now,
  };
  dataset.usersById.set(targetUserId, {
    id: targetUserId,
    name: targetUserName,
    email: normalizedEmail,
  });

  const activeAdminCount =
    dataset.members.filter(
      (m) => m.organizationId === organizationId && m.isActive && (m.role === 'org_admin' || m.role === 'owner'),
    ).length + (targetRole === 'org_admin' ? 1 : 0);

  return {
    member: buildTeamMemberRow(
      dataset,
      newMemberRec,
      membership.role,
      user.id,
      activeAdminCount,
      deptById,
    ),
    createdNewUserAccount,
    activeSeatsCount: activeSeatsCount + (needsNewSeat ? 1 : 0),
    maxSeats: org.maxSeats,
  };
}

export async function updateInstitutionalMemberStatus(
  user: UserProfile,
  organizationId: string,
  membershipId: string,
  isActive: boolean,
): Promise<UpdateMemberStatusResponse> {
  const { dataset, source } = await resolveDataset();
  const actorMembership = assertOrgMembership(dataset, user, organizationId);

  if (!canManageTeamRole(actorMembership.role)) {
    throw new ApiProblemError({
      status: 403,
      code: 'MEMBER_STATUS_FORBIDDEN',
      title: 'Sem permissão para alterar acessos',
      detail: 'Apenas administradores e gestores de departamento podem revogar ou reativar acessos.',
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

  const target = dataset.members.find(
    (m) => m.id === membershipId && m.organizationId === organizationId,
  );
  if (!target) {
    throw new ApiProblemError({
      status: 404,
      code: 'MEMBERSHIP_NOT_FOUND',
      title: 'Membro não encontrado',
      detail: 'O vínculo de membro solicitado não existe nesta organização.',
    });
  }

  const isOrgAdmin = canCreateDepartmentsRole(actorMembership.role);
  if (!isOrgAdmin) {
    if (
      target.departmentId !== actorMembership.departmentId ||
      target.role === 'org_admin' ||
      target.role === 'owner' ||
      target.role === 'dept_manager'
    ) {
      throw new ApiProblemError({
        status: 403,
        code: 'MEMBER_SCOPE_FORBIDDEN',
        title: 'Acção fora do seu departamento ou hierarquia',
        detail: 'Gestores só podem revogar ou reativar supervisores e membros do seu departamento.',
      });
    }
  }

  const orgMembers = dataset.members.filter((m) => m.organizationId === organizationId);
  const activeCount = orgMembers.filter((m) => m.isActive).length;
  const activeAdmins = orgMembers.filter(
    (m) => m.isActive && (m.role === 'org_admin' || m.role === 'owner'),
  );

  // Prevent locking out the organization by revoking the last active org_admin
  if (
    !isActive &&
    target.isActive &&
    (target.role === 'org_admin' || target.role === 'owner') &&
    activeAdmins.length <= 1
  ) {
    throw new ApiProblemError({
      status: 409,
      code: 'LAST_ADMIN_LOCKOUT',
      title: 'Não é possível revogar o último administrador activo',
      detail: 'Atribua outro administrador activo antes de revogar este acesso.',
    });
  }

  // Enforce seat cap on reactivation
  if (isActive && !target.isActive && activeCount >= org.maxSeats) {
    throw new ApiProblemError({
      status: 409,
      code: 'SEAT_LIMIT_REACHED',
      title: 'Limite de lugares atingido',
      detail: `Não há lugares livres (${activeCount}/${org.maxSeats}). Revogue outro membro antes de reativar este acesso.`,
    });
  }

  const now = new Date().toISOString();

  if (source === 'postgres' && isDatabaseReady()) {
    await dbQuery(
      `UPDATE public.organization_members
       SET is_active = $1, updated_at = $2::timestamptz
       WHERE id = $3 AND organization_id = $4`,
      [isActive, now, membershipId, organizationId],
    );
  } else if (source === 'supabase_rest') {
    const patched = await supabaseRestPatch(
      `organization_members?id=eq.${encodeURIComponent(membershipId)}&organization_id=eq.${encodeURIComponent(organizationId)}`,
      { is_active: isActive, updated_at: now },
    );
    if (!patched) {
      throw new ApiProblemError({
        status: 500,
        code: 'MEMBER_STATUS_PERSIST_FAILED',
        title: 'Falha ao actualizar estado do membro',
        detail: 'Não foi possível actualizar o acesso no Supabase.',
      });
    }
  } else {
    const mem = getMemoryDataset();
    const row = mem.members.find((m) => m.id === membershipId && m.organizationId === organizationId);
    if (row) row.isActive = isActive;
  }

  const nextActiveCount =
    target.isActive === isActive ? activeCount : activeCount + (isActive ? 1 : -1);
  const nextActiveAdminCount =
    target.role === 'org_admin' || target.role === 'owner'
      ? activeAdmins.length + (target.isActive === isActive ? 0 : isActive ? 1 : -1)
      : activeAdmins.length;

  const deptById = new Map(
    dataset.departments
      .filter((d) => d.organizationId === organizationId)
      .map((d) => [d.id, d]),
  );

  const updatedMemberRec: MemberRecord = { ...target, isActive };
  return {
    member: buildTeamMemberRow(
      dataset,
      updatedMemberRec,
      actorMembership.role,
      user.id,
      nextActiveAdminCount,
      deptById,
    ),
    activeSeatsCount: nextActiveCount,
    maxSeats: org.maxSeats,
  };
}

function buildLibraryDocumentRow(
  doc: OfficialDocumentOption,
  deptById: Map<string, DeptRecord>,
  missionCountByDocId: Map<string, number>,
): InstitutionalLibraryDocumentRow {
  const deptName = doc.departmentId
    ? deptById.get(doc.departmentId)?.name ?? doc.discipline ?? 'Geral'
    : doc.discipline || 'Organização';
  return {
    id: doc.id,
    title: doc.title,
    originalFilename: doc.originalFilename,
    departmentId: doc.departmentId,
    departmentName: deptName,
    versionLabel: doc.versionLabel || 'v1.0',
    isOfficial: Boolean(doc.isOfficial),
    associatedMissionsCount: missionCountByDocId.get(doc.id) ?? 0,
    uploadedAt: doc.createdAt ?? doc.updatedAt,
    updatedAt: doc.updatedAt,
  };
}

export async function getInstitutionalLibrary(
  user: UserProfile,
  organizationId: string,
  requestedDepartmentId?: string,
): Promise<InstitutionalLibraryResponse> {
  const { dataset } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);

  if (!canManageLibraryRole(membership.role)) {
    throw new ApiProblemError({
      status: 403,
      code: 'LIBRARY_MANAGEMENT_FORBIDDEN',
      title: 'Acesso restrito à Biblioteca Oficial',
      detail: 'Apenas administradores, gestores e supervisores podem gerir a Biblioteca Oficial.',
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

  const isOrgAdmin = isExecutiveRole(membership.role);
  if (!isOrgAdmin && requestedDepartmentId && requestedDepartmentId !== membership.departmentId) {
    throw new ApiProblemError({
      status: 403,
      code: 'CROSS_DEPARTMENT_FORBIDDEN',
      title: 'Acesso restrito ao seu departamento',
      detail: 'Só pode consultar os manuais oficiais do seu departamento.',
    });
  }

  const orgDepts = dataset.departments.filter(
    (d) => d.organizationId === organizationId && d.isActive,
  );
  const deptById = new Map(orgDepts.map((d) => [d.id, d]));
  const orgDeptIds = new Set(orgDepts.map((d) => d.id));

  const accessibleDepartments: InstitutionalDepartmentOption[] = isOrgAdmin
    ? orgDepts.map((d) => ({ id: d.id, name: d.name, slug: d.slug }))
    : orgDepts
        .filter((d) => d.id === membership.departmentId)
        .map((d) => ({ id: d.id, name: d.name, slug: d.slug }));

  const missionCountByDocId = new Map<string, number>();
  for (const m of dataset.missions) {
    if (m.organizationId !== organizationId) continue;
    missionCountByDocId.set(m.documentId, (missionCountByDocId.get(m.documentId) ?? 0) + 1);
  }

  const effectiveDeptFilter = isOrgAdmin ? requestedDepartmentId ?? null : membership.departmentId;

  const scopedDocs = dataset.officialDocuments.filter((doc) => {
    const belongsToOrg =
      doc.organizationId === organizationId ||
      (!doc.organizationId && Boolean(doc.departmentId && orgDeptIds.has(doc.departmentId)));
    if (!belongsToOrg) return false;
    if (effectiveDeptFilter) {
      return doc.departmentId === effectiveDeptFilter;
    }
    return true;
  });

  const documents = scopedDocs
    .map((doc) => buildLibraryDocumentRow(doc, deptById, missionCountByDocId))
    .sort((a, b) => {
      if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
      return new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime();
    });

  const officialCount = documents.filter((d) => d.isOfficial).length;
  return {
    organizationId: org.id,
    organizationName: org.name,
    orgType: org.orgType,
    viewerRole: membership.role,
    accessibleDepartments,
    documents,
    counts: {
      total: documents.length,
      official: officialCount,
      archived: documents.length - officialCount,
    },
    generatedAt: new Date().toISOString(),
  };
}

export async function uploadOfficialManual(
  user: UserProfile,
  organizationId: string,
  input: {
    title: string;
    departmentId: string;
    versionLabel: string;
    originalFilename?: string;
    fileBuffer?: Buffer;
    mimeType?: string;
    summaryText?: string;
  },
): Promise<UploadOfficialManualResponse> {
  const { dataset, source } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);
  assertPilotNotExpired(dataset, organizationId);

  const org = dataset.organizations.find((o) => o.id === organizationId);
  if (org && org.planTier === 'pilot') {
    const activeOfficialPdfsCount = dataset.officialDocuments.filter(
      (d) => d.organizationId === organizationId && d.isOfficial,
    ).length;
    assertPilotOfficialPdfUploadAllowed({
      org,
      activeOfficialPdfsCount,
      fileSizeBytes: input.fileBuffer?.length,
    });
  }

  if (!canManageLibraryRole(membership.role)) {
    throw new ApiProblemError({
      status: 403,
      code: 'MANUAL_UPLOAD_FORBIDDEN',
      title: 'Sem permissão para carregar manuais oficiais',
      detail: 'Apenas administradores, gestores e supervisores podem publicar manuais oficiais.',
    });
  }

  const isOrgAdmin = isExecutiveRole(membership.role);
  if (!isOrgAdmin && input.departmentId !== membership.departmentId) {
    throw new ApiProblemError({
      status: 403,
      code: 'CROSS_DEPARTMENT_FORBIDDEN',
      title: 'Acesso restrito ao seu departamento',
      detail: 'Só pode carregar manuais oficiais para o seu departamento.',
    });
  }

  const dept = dataset.departments.find(
    (d) => d.id === input.departmentId && d.organizationId === organizationId && d.isActive,
  );
  if (!dept) {
    throw new ApiProblemError({
      status: 404,
      code: 'DEPARTMENT_NOT_FOUND',
      title: 'Departamento não encontrado',
      detail: 'O departamento seleccionado não existe nesta organização.',
    });
  }

  const cleanTitle = input.title.trim().slice(0, 180);
  const cleanVersion = input.versionLabel.trim().slice(0, 32) || 'v1.0';
  if (cleanTitle.length < 3) {
    throw new ApiProblemError({
      status: 422,
      code: 'INVALID_MANUAL_TITLE',
      title: 'Título do manual inválido',
      detail: 'Indique um título com pelo menos 3 caracteres.',
    });
  }

  const docId = `doc_inst_${crypto.randomBytes(6).toString('hex')}`;
  const slugTitle = buildSlugBase(cleanTitle);
  const slugVer = cleanVersion.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  const safeOriginalFilename =
    input.originalFilename?.trim().replace(/[^a-zA-Z0-9._ -]/g, '').slice(0, 140) ||
    `${slugTitle}-${slugVer}.pdf`;
  const storageFilename = `official/${organizationId}/${docId}.pdf`;
  const now = new Date().toISOString();

  let sizeBytes = 128000;
  let sha256Prefix = crypto
    .createHash('sha256')
    .update(`${organizationId}:${dept.id}:${cleanTitle}:${cleanVersion}:${now}`)
    .digest('hex')
    .slice(0, 16);

  // If a real PDF file buffer was uploaded, verify PDF magic bytes and store securely
  if (input.fileBuffer && input.fileBuffer.length > 0) {
    const header = input.fileBuffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new ApiProblemError({
        status: 422,
        code: 'INVALID_PDF_FILE',
        title: 'Ficheiro PDF inválido',
        detail: 'Carregue um ficheiro PDF válido para a Biblioteca Oficial.',
      });
    }
    sizeBytes = input.fileBuffer.length;
    sha256Prefix = crypto
      .createHash('sha256')
      .update(input.fileBuffer)
      .digest('hex')
      .slice(0, 16);

    await putStorageObject({
      bucket: 'documents',
      objectKey: storageFilename,
      buffer: input.fileBuffer,
      contentType: 'application/pdf',
    });
  }

  const excerptText =
    input.summaryText?.trim().slice(0, 600) ||
    `Manual oficial (${cleanVersion}) do departamento ${dept.name}: ${cleanTitle}.`;

  if (source === 'postgres' && isDatabaseReady()) {
    await dbQuery(
      `INSERT INTO public.documents (
        id, owner_id, workspace_id, title, original_filename, format, mime_type,
        size_bytes, discipline, status, progress, word_count, char_count,
        excerpt, extracted_text, reading_progress, sha256_prefix, pipeline, storage_filename,
        is_official, version_label, organization_id, department_id, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, 'pdf', 'application/pdf',
        $6, $7, 'ready', 100, $8, $9,
        $10, $10, 0, $11, '[]'::jsonb, $12,
        TRUE, $13, $14, $15, $16::timestamptz, $16::timestamptz
      )`,
      [
        docId,
        user.id,
        `ws_org_${organizationId.slice(0, 8)}`,
        cleanTitle,
        safeOriginalFilename,
        sizeBytes,
        dept.name,
        excerptText.split(/\s+/).length,
        excerptText.length,
        excerptText,
        sha256Prefix,
        storageFilename,
        cleanVersion,
        organizationId,
        dept.id,
        now,
      ],
    );
  } else if (source === 'supabase_rest') {
    const inserted = await supabaseRestInsert('documents', {
      id: docId,
      owner_id: user.id,
      workspace_id: `ws_org_${organizationId.slice(0, 8)}`,
      title: cleanTitle,
      original_filename: safeOriginalFilename,
      format: 'pdf',
      mime_type: 'application/pdf',
      size_bytes: sizeBytes,
      discipline: dept.name,
      status: 'ready',
      progress: 100,
      word_count: excerptText.split(/\s+/).length,
      char_count: excerptText.length,
      excerpt: excerptText,
      extracted_text: excerptText,
      reading_progress: 0,
      sha256_prefix: sha256Prefix,
      pipeline: [],
      storage_filename: storageFilename,
      is_official: true,
      version_label: cleanVersion,
      organization_id: organizationId,
      department_id: dept.id,
      created_at: now,
      updated_at: now,
    });
    if (!inserted) {
      throw new ApiProblemError({
        status: 500,
        code: 'MANUAL_PERSIST_FAILED',
        title: 'Falha ao guardar manual oficial',
        detail: 'Não foi possível publicar o manual oficial no Supabase.',
      });
    }
  } else {
    const mem = getMemoryDataset();
    mem.officialDocuments.unshift({
      id: docId,
      title: cleanTitle,
      originalFilename: safeOriginalFilename,
      versionLabel: cleanVersion,
      discipline: dept.name,
      organizationId,
      departmentId: dept.id,
      isOfficial: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    document: {
      id: docId,
      title: cleanTitle,
      originalFilename: safeOriginalFilename,
      departmentId: dept.id,
      departmentName: dept.name,
      versionLabel: cleanVersion,
      isOfficial: true,
      associatedMissionsCount: 0,
      uploadedAt: now,
      updatedAt: now,
    },
  };
}

export async function archiveOfficialManual(
  user: UserProfile,
  organizationId: string,
  docId: string,
  replacement?: {
    title?: string;
    versionLabel?: string;
    originalFilename?: string;
    fileBuffer?: Buffer;
    mimeType?: string;
  },
): Promise<ArchiveOfficialManualResponse> {
  const { dataset, source } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);

  if (!canManageLibraryRole(membership.role)) {
    throw new ApiProblemError({
      status: 403,
      code: 'MANUAL_ARCHIVE_FORBIDDEN',
      title: 'Sem permissão para arquivar manuais',
      detail: 'Apenas administradores, gestores e supervisores podem arquivar ou substituir manuais oficiais.',
    });
  }

  const orgDepts = dataset.departments.filter(
    (d) => d.organizationId === organizationId && d.isActive,
  );
  const deptById = new Map(orgDepts.map((d) => [d.id, d]));
  const orgDeptIds = new Set(orgDepts.map((d) => d.id));

  const targetDoc = dataset.officialDocuments.find(
    (d) =>
      d.id === docId &&
      (d.organizationId === organizationId ||
        (!d.organizationId && Boolean(d.departmentId && orgDeptIds.has(d.departmentId)))),
  );
  if (!targetDoc) {
    throw new ApiProblemError({
      status: 404,
      code: 'OFFICIAL_DOCUMENT_NOT_FOUND',
      title: 'Manual oficial não encontrado',
      detail: 'O documento solicitado não pertence a esta organização.',
    });
  }

  const isOrgAdmin = isExecutiveRole(membership.role);
  if (!isOrgAdmin && targetDoc.departmentId !== membership.departmentId) {
    throw new ApiProblemError({
      status: 403,
      code: 'CROSS_DEPARTMENT_FORBIDDEN',
      title: 'Acesso restrito ao seu departamento',
      detail: 'Só pode arquivar ou substituir manuais oficiais do seu departamento.',
    });
  }

  const now = new Date().toISOString();

  if (source === 'postgres' && isDatabaseReady()) {
    await dbQuery(
      `UPDATE public.documents
       SET is_official = FALSE, updated_at = $1::timestamptz
       WHERE id = $2 AND organization_id = $3`,
      [now, docId, organizationId],
    );
  } else if (source === 'supabase_rest') {
    const patched = await supabaseRestPatch(
      `documents?id=eq.${encodeURIComponent(docId)}&organization_id=eq.${encodeURIComponent(organizationId)}`,
      { is_official: false, updated_at: now },
    );
    if (!patched) {
      throw new ApiProblemError({
        status: 500,
        code: 'MANUAL_ARCHIVE_FAILED',
        title: 'Falha ao arquivar manual',
        detail: 'Não foi possível actualizar o estado do documento no Supabase.',
      });
    }
  } else {
    const mem = getMemoryDataset();
    const row = mem.officialDocuments.find((d) => d.id === docId);
    if (row) {
      row.isOfficial = false;
      row.updatedAt = now;
    }
  }

  let replacementDocument: InstitutionalLibraryDocumentRow | null = null;
  if (replacement?.versionLabel?.trim() && targetDoc.departmentId) {
    const uploaded = await uploadOfficialManual(user, organizationId, {
      title: replacement.title?.trim() || targetDoc.title,
      departmentId: targetDoc.departmentId,
      versionLabel: replacement.versionLabel.trim(),
      originalFilename: replacement.originalFilename,
      fileBuffer: replacement.fileBuffer,
      mimeType: replacement.mimeType,
    });
    replacementDocument = uploaded.document;
  }

  const associatedMissionsCount = dataset.missions.filter(
    (m) => m.organizationId === organizationId && m.documentId === docId,
  ).length;

  return {
    archivedDocument: {
      id: targetDoc.id,
      title: targetDoc.title,
      originalFilename: targetDoc.originalFilename,
      departmentId: targetDoc.departmentId,
      departmentName: targetDoc.departmentId
        ? deptById.get(targetDoc.departmentId)?.name ?? targetDoc.discipline
        : targetDoc.discipline,
      versionLabel: targetDoc.versionLabel,
      isOfficial: false,
      associatedMissionsCount,
      uploadedAt: targetDoc.createdAt ?? targetDoc.updatedAt,
      updatedAt: now,
    },
    replacementDocument,
  };
}

// ----------------------------------------------------------------------------
// Phase 3: Competency Heatmap & Executive Reports (Screen 7)
// ----------------------------------------------------------------------------

function classifyMasteryStatus(scorePercent: number | null): HeatmapMasteryStatus {
  if (scorePercent === null) return 'not_evaluated';
  if (scorePercent >= 80) return 'mastered';
  if (scorePercent >= 50) return 'developing';
  return 'critical';
}

export async function getInstitutionalHeatmap(
  user: UserProfile,
  organizationId: string,
  options?: {
    departmentId?: string;
    missionId?: string;
    period?: HeatmapPeriodFilter;
  },
): Promise<InstitutionalHeatmapResponse> {
  const { dataset } = await resolveDataset();
  const membership = assertOrgMembership(dataset, user, organizationId);

  if (!canViewAlertsRole(membership.role)) {
    throw new ApiProblemError({
      status: 403,
      code: 'HEATMAP_VIEW_FORBIDDEN',
      title: 'Acesso restrito ao Mapa de Calor e Relatórios',
      detail: 'Apenas administradores, gestores e supervisores podem aceder ao Heatmap de Competências.',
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

  const isOrgAdmin = isExecutiveRole(membership.role);
  const requestedDeptId = options?.departmentId?.trim() || null;

  if (!isOrgAdmin && requestedDeptId && requestedDeptId !== membership.departmentId) {
    throw new ApiProblemError({
      status: 403,
      code: 'CROSS_DEPARTMENT_FORBIDDEN',
      title: 'Acesso negado a outro departamento',
      detail: 'Só pode visualizar o mapa de calor e relatórios do seu departamento.',
    });
  }

  const effectiveDepartmentId = isOrgAdmin ? requestedDeptId : membership.departmentId;
  const period: HeatmapPeriodFilter =
    options?.period === '30d' || options?.period === '90d' || options?.period === 'all'
      ? options.period
      : '30d';

  const orgDepts = dataset.departments.filter(
    (d) => d.organizationId === organizationId && d.isActive,
  );
  const deptById = new Map(orgDepts.map((d) => [d.id, d]));

  if (effectiveDepartmentId && !deptById.has(effectiveDepartmentId)) {
    throw new ApiProblemError({
      status: 404,
      code: 'DEPARTMENT_NOT_FOUND',
      title: 'Departamento não encontrado',
      detail: 'O departamento seleccionado não pertence a esta organização.',
    });
  }

  const accessibleDepartments: InstitutionalDepartmentOption[] = isOrgAdmin
    ? orgDepts.map((d) => ({ id: d.id, name: d.name, slug: d.slug }))
    : orgDepts
        .filter((d) => d.id === membership.departmentId)
        .map((d) => ({ id: d.id, name: d.name, slug: d.slug }));

  const docsById = new Map(dataset.officialDocuments.map((d) => [d.id, d]));

  // Missions within authorized org & selected department scope
  const scopedDeptMissions = dataset.missions
    .filter(
      (m) =>
        m.organizationId === organizationId &&
        m.isActive &&
        (!effectiveDepartmentId || m.departmentId === effectiveDepartmentId),
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const availableMissions: InstitutionalHeatmapMissionOption[] = scopedDeptMissions.map((m) => {
    const doc = docsById.get(m.documentId);
    return {
      id: m.id,
      title: m.title,
      departmentId: m.departmentId,
      departmentName: deptById.get(m.departmentId)?.name ?? 'Geral',
      documentTitle: doc?.title ?? 'Documento Oficial',
      documentVersionLabel: doc?.versionLabel ?? 'v1.0',
      minScore: m.minScore,
    };
  });

  const requestedMissionId = options?.missionId?.trim() || null;
  let activeMission: MissionRecord | null = null;
  if (requestedMissionId) {
    activeMission = scopedDeptMissions.find((m) => m.id === requestedMissionId) ?? null;
    if (!activeMission) {
      throw new ApiProblemError({
        status: 404,
        code: 'MISSION_NOT_FOUND',
        title: 'Missão não encontrada no escopo',
        detail: 'A missão seleccionada não pertence ao departamento ou organização autorizados.',
      });
    }
  }

  const missionsInScope = activeMission ? [activeMission] : scopedDeptMissions;
  const missionIdsInScope = new Set(missionsInScope.map((m) => m.id));
  const missionById = new Map(scopedDeptMissions.map((m) => [m.id, m]));

  // Strictly active learners (role === 'member' & is_active === true), scoped to supervisor team if dept_supervisor
  const scopedToSupervisorTeam = membership.role === 'dept_supervisor';
  const scopedMembers = dataset.members
    .filter((m) => {
      if (!m.isActive || m.organizationId !== organizationId || m.role !== 'member') {
        return false;
      }
      if (effectiveDepartmentId && m.departmentId !== effectiveDepartmentId) {
        return false;
      }
      if (activeMission && m.departmentId !== activeMission.departmentId) {
        return false;
      }
      if (scopedToSupervisorTeam && m.supervisorId !== user.id) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const nameA = resolveUserLite(dataset, a.userId).name;
      const nameB = resolveUserLite(dataset, b.userId).name;
      return nameA.localeCompare(nameB, 'pt');
    });

  const memberUserIds = new Set(scopedMembers.map((m) => m.userId));

  // Period cutoff
  const nowMs = Date.now();
  const cutoffMs =
    period === '30d'
      ? nowMs - 30 * 24 * 60 * 60 * 1000
      : period === '90d'
        ? nowMs - 90 * 24 * 60 * 60 * 1000
        : 0;

  const isWithinPeriod = (iso: string | null | undefined): boolean => {
    if (period === 'all') return true;
    if (!iso) return false;
    const ms = new Date(iso).getTime();
    return Number.isFinite(ms) && ms >= cutoffMs;
  };

  // Learning events strictly within authorized scope and period
  const scopedEvents = dataset.events.filter((ev) => {
    if (ev.organizationId !== organizationId) return false;
    if (effectiveDepartmentId && ev.departmentId !== effectiveDepartmentId) return false;
    if (activeMission && ev.missionId !== activeMission.id) return false;
    if (!memberUserIds.has(ev.userId)) return false;
    if (!isWithinPeriod(ev.createdAt)) return false;
    return true;
  });

  // Mission progress strictly within authorized scope
  const scopedProgress = dataset.progress.filter((p) => {
    if (p.organizationId !== organizationId) return false;
    if (!memberUserIds.has(p.userId)) return false;
    if (effectiveDepartmentId && p.departmentId !== effectiveDepartmentId) return false;
    if (activeMission && p.missionId !== activeMission.id) return false;
    if (!missionIdsInScope.has(p.missionId)) return false;
    return true;
  });

  // Discover unique topic columns from department_learning_events
  interface TopicAccumulator {
    id: string;
    topic: string;
    departmentId: string;
    departmentName: string;
    missionIds: Set<string>;
    errorCount: number;
    questionCount: number;
  }

  const topicMap = new Map<string, TopicAccumulator>();
  for (const ev of scopedEvents) {
    const cleanTopic = ev.topic.trim();
    if (!cleanTopic) continue;
    const key = `${ev.departmentId}::${cleanTopic.toLowerCase()}`;
    let acc = topicMap.get(key);
    if (!acc) {
      acc = {
        id: `topic_${crypto.createHash('sha1').update(key).digest('hex').slice(0, 10)}`,
        topic: cleanTopic,
        departmentId: ev.departmentId,
        departmentName: deptById.get(ev.departmentId)?.name ?? 'Geral',
        missionIds: new Set<string>(),
        errorCount: 0,
        questionCount: 0,
      };
      topicMap.set(key, acc);
    }
    if (ev.missionId) acc.missionIds.add(ev.missionId);
    if (ev.eventType === 'quiz_error') acc.errorCount += 1;
    else acc.questionCount += 1;
  }

  // Fallback: if no learning events exist in this period/mission yet, surface missions as competency modules
  if (topicMap.size === 0 && missionsInScope.length > 0) {
    for (const m of missionsInScope) {
      const key = `${m.departmentId}::${m.title.toLowerCase()}`;
      topicMap.set(key, {
        id: `topic_${crypto.createHash('sha1').update(key).digest('hex').slice(0, 10)}`,
        topic: m.title,
        departmentId: m.departmentId,
        departmentName: deptById.get(m.departmentId)?.name ?? 'Geral',
        missionIds: new Set([m.id]),
        errorCount: 0,
        questionCount: 0,
      });
    }
  }

  const sortedTopicAccs = Array.from(topicMap.values()).sort(
    (a, b) =>
      b.errorCount - a.errorCount ||
      b.questionCount - a.questionCount ||
      a.topic.localeCompare(b.topic, 'pt'),
  );

  // Build rows & cells
  const topicScoresById = new Map<string, number[]>();
  const topicAffectedUsersById = new Map<string, Set<string>>();
  for (const t of sortedTopicAccs) {
    topicScoresById.set(t.id, []);
    topicAffectedUsersById.set(t.id, new Set<string>());
  }

  let criticalGapsCount = 0;
  let evaluatedMembersCount = 0;
  let readyMembersCount = 0;
  const memberOverallScores: number[] = [];

  const rows: InstitutionalHeatmapMemberRow[] = [];
  const exportRows: InstitutionalReportExportRow[] = [];

  for (const mem of scopedMembers) {
    const userInfo = resolveUserLite(dataset, mem.userId);
    const deptName = mem.departmentId ? deptById.get(mem.departmentId)?.name ?? 'Geral' : 'Geral';
    const supervisorName = mem.supervisorId
      ? resolveUserLite(dataset, mem.supervisorId).name
      : null;

    const memberProgressList = scopedProgress.filter((p) => p.userId === mem.userId);
    const memberEvents = scopedEvents.filter((ev) => ev.userId === mem.userId);

    // Filter progress rows active in the selected period
    const periodProgressList = memberProgressList.filter((p) => {
      const m = missionById.get(p.missionId);
      if (period === 'all') return true;
      return (
        isWithinPeriod(p.lastAccessAt) ||
        isWithinPeriod(p.completedAt) ||
        (m ? isWithinPeriod(m.createdAt) : false)
      );
    });

    const totalAttempts = periodProgressList.reduce((acc, p) => acc + p.attempts, 0);
    const evaluatedProgress = periodProgressList.filter((p) => p.attempts > 0);
    const overallBestScore =
      evaluatedProgress.length > 0
        ? Math.round(
            evaluatedProgress.reduce((acc, p) => acc + p.bestScore, 0) / evaluatedProgress.length,
          )
        : null;

    const latestAccessMs = periodProgressList.reduce((latest, p) => {
      const ms = p.lastAccessAt ? new Date(p.lastAccessAt).getTime() : 0;
      return ms > latest ? ms : latest;
    }, 0);
    const lastAccessAt = latestAccessMs > 0 ? new Date(latestAccessMs).toISOString() : null;

    // Determine member readiness across their primary/latest mission in scope
    const primaryProg =
      [...periodProgressList].sort(
        (a, b) =>
          (b.lastAccessAt ? new Date(b.lastAccessAt).getTime() : 0) -
          (a.lastAccessAt ? new Date(a.lastAccessAt).getTime() : 0),
      )[0] ?? null;
    const primaryMission = primaryProg ? missionById.get(primaryProg.missionId) : null;
    const readiness: ReadinessStatus = primaryProg
      ? computeReadinessStatus(
          primaryProg.bestScore,
          primaryMission?.minScore ?? 75,
          primaryProg.attempts,
        )
      : 'in_progress';

    if (totalAttempts > 0 || memberEvents.length > 0) {
      evaluatedMembersCount += 1;
    }
    if (readiness === 'apto') {
      readyMembersCount += 1;
    }
    if (overallBestScore !== null) {
      memberOverallScores.push(overallBestScore);
    }

    const cells: Record<string, InstitutionalHeatmapCell> = {};

    for (const topicAcc of sortedTopicAccs) {
      const sameDept = !mem.departmentId || mem.departmentId === topicAcc.departmentId;
      if (!sameDept) {
        cells[topicAcc.id] = {
          topicId: topicAcc.id,
          topic: topicAcc.topic,
          scorePercent: null,
          status: 'not_evaluated',
          attempts: 0,
          errorCount: 0,
          questionCount: 0,
          lastEvaluatedAt: null,
          missionTitle: null,
        };
        continue;
      }

      const matchingProgress =
        topicAcc.missionIds.size > 0
          ? periodProgressList.filter((p) => topicAcc.missionIds.has(p.missionId))
          : periodProgressList;

      const cellEvents = memberEvents.filter(
        (ev) =>
          ev.departmentId === topicAcc.departmentId &&
          ev.topic.trim().toLowerCase() === topicAcc.topic.toLowerCase(),
      );
      const cellErrorCount = cellEvents.filter((ev) => ev.eventType === 'quiz_error').length;
      const cellQuestionCount = cellEvents.filter((ev) => ev.eventType === 'question').length;

      const cellAttempts = matchingProgress.reduce((acc, p) => acc + p.attempts, 0);
      const evaluatedCellProgress = matchingProgress.filter((p) => p.attempts > 0);
      const latestProgAccessMs = matchingProgress.reduce((latest, p) => {
        const ms = p.lastAccessAt ? new Date(p.lastAccessAt).getTime() : 0;
        return ms > latest ? ms : latest;
      }, 0);
      const latestEventMs = cellEvents.reduce((latest, ev) => {
        const ms = new Date(ev.createdAt).getTime();
        return ms > latest ? ms : latest;
      }, 0);
      const latestCombinedMs = Math.max(latestProgAccessMs, latestEventMs);
      const lastEvaluatedAt = latestCombinedMs > 0 ? new Date(latestCombinedMs).toISOString() : null;

      const firstMissionId =
        matchingProgress[0]?.missionId ?? Array.from(topicAcc.missionIds)[0] ?? null;
      const cellMissionTitle = firstMissionId ? missionById.get(firstMissionId)?.title ?? null : null;

      let scorePercent: number | null = null;
      if (cellAttempts > 0 || cellEvents.length > 0) {
        const baseScore =
          evaluatedCellProgress.length > 0
            ? Math.round(
                evaluatedCellProgress.reduce((acc, p) => acc + p.bestScore, 0) /
                  evaluatedCellProgress.length,
              )
            : cellErrorCount > 0
              ? 48
              : 75;

        let adjusted = baseScore - cellErrorCount * 12;
        if (cellErrorCount === 0 && cellQuestionCount === 0 && evaluatedCellProgress.length > 0) {
          adjusted = Math.min(100, baseScore + 4);
        } else if (cellErrorCount === 0 && cellQuestionCount > 0) {
          adjusted = Math.max(0, baseScore - 3);
        }
        scorePercent = Math.max(0, Math.min(100, Math.round(adjusted)));
      }

      const status = classifyMasteryStatus(scorePercent);
      if (status === 'critical') {
        criticalGapsCount += 1;
      }
      if (scorePercent !== null) {
        topicScoresById.get(topicAcc.id)?.push(scorePercent);
      }
      if (cellErrorCount > 0 || status === 'critical') {
        topicAffectedUsersById.get(topicAcc.id)?.add(mem.userId);
      }

      cells[topicAcc.id] = {
        topicId: topicAcc.id,
        topic: topicAcc.topic,
        scorePercent,
        status,
        attempts: cellAttempts,
        errorCount: cellErrorCount,
        questionCount: cellQuestionCount,
        lastEvaluatedAt,
        missionTitle: cellMissionTitle,
      };
    }

    rows.push({
      userId: mem.userId,
      memberName: userInfo.name,
      memberEmail: userInfo.email,
      departmentId: mem.departmentId,
      departmentName: deptName,
      supervisorName,
      overallBestScore,
      totalAttempts,
      readiness,
      lastAccessAt,
      cells,
    });

    // Build clean CSV / Executive Report rows per mission in scope
    if (periodProgressList.length > 0) {
      for (const prog of periodProgressList) {
        const mission = missionById.get(prog.missionId);
        const minScore = mission?.minScore ?? 75;
        exportRows.push({
          userId: mem.userId,
          memberName: userInfo.name,
          memberEmail: userInfo.email,
          departmentName: deptName,
          supervisorName: supervisorName ?? 'Não atribuído',
          missionTitle: mission?.title ?? 'Missão Institucional',
          status: computeEffectiveStatus(prog, mission?.dueAt ?? null),
          bestScore: prog.bestScore,
          minScore,
          attempts: prog.attempts,
          readiness: computeReadinessStatus(prog.bestScore, minScore, prog.attempts),
          lastAccessAt: prog.lastAccessAt,
        });
      }
    } else {
      exportRows.push({
        userId: mem.userId,
        memberName: userInfo.name,
        memberEmail: userInfo.email,
        departmentName: deptName,
        supervisorName: supervisorName ?? 'Não atribuído',
        missionTitle: activeMission?.title ?? 'Sem missão no período',
        status: null,
        bestScore: 0,
        minScore: activeMission?.minScore ?? 75,
        attempts: 0,
        readiness: 'in_progress',
        lastAccessAt: null,
      });
    }
  }

  const topics: InstitutionalHeatmapTopicColumn[] = sortedTopicAccs.map((t) => {
    const scores = topicScoresById.get(t.id) ?? [];
    const avg =
      scores.length > 0 ? Math.round(scores.reduce((acc, v) => acc + v, 0) / scores.length) : null;
    return {
      id: t.id,
      topic: t.topic,
      departmentId: t.departmentId,
      departmentName: t.departmentName,
      averageMasteryPct: avg,
      errorCount: t.errorCount,
      questionCount: t.questionCount,
      evaluatedCount: scores.length,
    };
  });

  const topCriticalTopics: InstitutionalHeatmapTopCriticalTopic[] = [...topics]
    .sort((a, b) => {
      if (b.errorCount !== a.errorCount) return b.errorCount - a.errorCount;
      const avgA = a.averageMasteryPct ?? 101;
      const avgB = b.averageMasteryPct ?? 101;
      return avgA - avgB;
    })
    .slice(0, 3)
    .map((t) => ({
      topic: t.topic,
      departmentName: t.departmentName,
      errorCount: t.errorCount,
      questionCount: t.questionCount,
      affectedMembersCount: topicAffectedUsersById.get(t.id)?.size ?? 0,
      averageMasteryPct: t.averageMasteryPct,
    }));

  const activeMembersCount = scopedMembers.length;
  const readinessRatePct =
    activeMembersCount > 0 ? Math.round((readyMembersCount / activeMembersCount) * 100) : 0;
  const averageScorePct =
    memberOverallScores.length > 0
      ? Math.round(
          memberOverallScores.reduce((acc, v) => acc + v, 0) / memberOverallScores.length,
        )
      : null;

  return {
    organizationId: org.id,
    organizationName: org.name,
    orgType: org.orgType,
    viewerRole: membership.role,
    scopedToSupervisorTeam,
    filters: {
      departmentId: effectiveDepartmentId,
      departmentName: effectiveDepartmentId ? deptById.get(effectiveDepartmentId)?.name ?? null : null,
      missionId: activeMission?.id ?? null,
      missionTitle: activeMission?.title ?? null,
      period,
    },
    accessibleDepartments,
    availableMissions,
    kpis: {
      activeMembersCount,
      evaluatedMembersCount,
      readyMembersCount,
      readinessRatePct,
      averageScorePct,
      criticalGapsCount,
      totalTopicsCount: topics.length,
    },
    topics,
    rows,
    topCriticalTopics,
    exportRows,
    generatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// PLATFORM ADMIN: Manual Control of Organizations & Pilots (/admin)
// ============================================================================

const VALID_ADMIN_ORG_PLANS = new Set<OrgPlanTier>([
  'pilot',
  'institutional',
  'corporate',
  'enterprise',
]);

async function loadAllOrganizationsForAdmin(): Promise<{
  source: 'postgres' | 'supabase_rest' | 'memory';
  organizations: OrgRecord[];
  activeSeatsByOrg: Map<string, number>;
  departmentsByOrg: Map<string, number>;
  missionsByOrg: Map<string, number>;
  officialPdfsByOrg: Map<string, number>;
}> {
  if (isDatabaseReady()) {
    try {
      const [orgRes, seatRes, deptRes, missionRes, pdfRes] = await Promise.all([
        dbQuery<{
          id: string;
          name: string;
          slug: string;
          org_type: OrgType;
          plan_tier: OrgPlanTier;
          max_seats: number;
          pilot_expires_at?: string | null;
          enabled_modules?: unknown;
          pilot_limits?: unknown;
          is_active: boolean;
          is_demo?: boolean | null;
          expires_at?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        }>(
          'SELECT id, name, slug, org_type, plan_tier, max_seats, pilot_expires_at, enabled_modules, pilot_limits, is_active, is_demo, expires_at, created_at, updated_at FROM public.organizations ORDER BY created_at DESC',
        ).catch(() =>
          dbQuery<{
            id: string;
            name: string;
            slug: string;
            org_type: OrgType;
            plan_tier: OrgPlanTier;
            max_seats: number;
            pilot_expires_at?: string | null;
            enabled_modules?: unknown;
            pilot_limits?: unknown;
            is_active: boolean;
            created_at?: string | null;
            updated_at?: string | null;
          }>(
            'SELECT id, name, slug, org_type, plan_tier, max_seats, pilot_expires_at, enabled_modules, pilot_limits, is_active, created_at, updated_at FROM public.organizations ORDER BY created_at DESC',
          ).catch(() =>
            dbQuery<{
              id: string;
              name: string;
              slug: string;
              org_type: OrgType;
              plan_tier: OrgPlanTier;
              max_seats: number;
              pilot_expires_at?: string | null;
              enabled_modules?: unknown;
              is_active: boolean;
              created_at?: string | null;
              updated_at?: string | null;
            }>(
              'SELECT id, name, slug, org_type, plan_tier, max_seats, pilot_expires_at, enabled_modules, is_active, created_at, updated_at FROM public.organizations ORDER BY created_at DESC',
            ).catch(() =>
              dbQuery<{
                id: string;
                name: string;
                slug: string;
                org_type: OrgType;
                plan_tier: OrgPlanTier;
                max_seats: number;
                is_active: boolean;
                created_at?: string | null;
                updated_at?: string | null;
              }>(
                'SELECT id, name, slug, org_type, plan_tier, max_seats, is_active, created_at, updated_at FROM public.organizations ORDER BY created_at DESC',
              ),
            ),
          ),
        ),
        dbQuery<{ organization_id: string; cnt: string }>(
          'SELECT organization_id, COUNT(*)::text AS cnt FROM public.organization_members WHERE is_active = TRUE GROUP BY organization_id',
        ),
        dbQuery<{ organization_id: string; cnt: string }>(
          'SELECT organization_id, COUNT(*)::text AS cnt FROM public.departments WHERE is_active = TRUE GROUP BY organization_id',
        ),
        dbQuery<{ organization_id: string; cnt: string }>(
          'SELECT organization_id, COUNT(*)::text AS cnt FROM public.missions WHERE is_active = TRUE GROUP BY organization_id',
        ),
        dbQuery<{ organization_id: string; cnt: string }>(
          'SELECT organization_id, COUNT(*)::text AS cnt FROM public.documents WHERE organization_id IS NOT NULL AND is_official = TRUE GROUP BY organization_id',
        ).catch(() => ({ rows: [] as Array<{ organization_id: string; cnt: string }> })),
      ]);

      const activeSeatsByOrg = new Map<string, number>(
        seatRes.rows.map((r) => [r.organization_id, Number(r.cnt ?? 0)]),
      );
      const departmentsByOrg = new Map<string, number>(
        deptRes.rows.map((r) => [r.organization_id, Number(r.cnt ?? 0)]),
      );
      const missionsByOrg = new Map<string, number>(
        missionRes.rows.map((r) => [r.organization_id, Number(r.cnt ?? 0)]),
      );
      const officialPdfsByOrg = new Map<string, number>(
        pdfRes.rows.map((r) => [r.organization_id, Number(r.cnt ?? 0)]),
      );

      return {
        source: 'postgres',
        organizations: orgRes.rows.map((r) => ({
          id: r.id,
          name: r.name,
          slug: r.slug,
          orgType: r.org_type,
          planTier: r.plan_tier,
          maxSeats: Number(r.max_seats),
          pilotExpiresAt:
            'pilot_expires_at' in r && r.pilot_expires_at
              ? new Date(r.pilot_expires_at).toISOString()
              : null,
          enabledModules: normalizeEnabledModules(
            'enabled_modules' in r ? r.enabled_modules : undefined,
            r.org_type,
          ),
          pilotLimits: normalizePilotLimits('pilot_limits' in r ? r.pilot_limits : undefined),
          isActive: Boolean(r.is_active),
          isDemo: 'is_demo' in r ? Boolean(r.is_demo) : undefined,
          expiresAt:
            'expires_at' in r && r.expires_at ? new Date(r.expires_at).toISOString() : null,
          createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
          updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
        })),
        activeSeatsByOrg,
        departmentsByOrg,
        missionsByOrg,
        officialPdfsByOrg,
      };
    } catch {
      // Fall through to Supabase REST / Memory
    }
  }

  if (getSupabaseServiceConfig() !== null) {
    const [orgs, members, depts, missions, officialDocs] = await Promise.all([
      supabaseRestGet<Record<string, unknown>>('organizations?order=created_at.desc'),
      supabaseRestGet<Record<string, unknown>>('organization_members?is_active=eq.true&select=organization_id'),
      supabaseRestGet<Record<string, unknown>>('departments?is_active=eq.true&select=organization_id'),
      supabaseRestGet<Record<string, unknown>>('missions?is_active=eq.true&select=organization_id'),
      supabaseRestGet<Record<string, unknown>>('documents?organization_id=not.is.null&is_official=eq.true&select=organization_id'),
    ]);

    if (orgs) {
      const activeSeatsByOrg = new Map<string, number>();
      for (const m of members ?? []) {
        const oid = String(m.organization_id);
        activeSeatsByOrg.set(oid, (activeSeatsByOrg.get(oid) ?? 0) + 1);
      }
      const departmentsByOrg = new Map<string, number>();
      for (const d of depts ?? []) {
        const oid = String(d.organization_id);
        departmentsByOrg.set(oid, (departmentsByOrg.get(oid) ?? 0) + 1);
      }
      const missionsByOrg = new Map<string, number>();
      for (const m of missions ?? []) {
        const oid = String(m.organization_id);
        missionsByOrg.set(oid, (missionsByOrg.get(oid) ?? 0) + 1);
      }
      const officialPdfsByOrg = new Map<string, number>();
      for (const d of officialDocs ?? []) {
        const oid = String(d.organization_id);
        officialPdfsByOrg.set(oid, (officialPdfsByOrg.get(oid) ?? 0) + 1);
      }

      return {
        source: 'supabase_rest',
        organizations: orgs.map((r) => {
          const orgType = (r.org_type as OrgType) || 'corporate';
          return {
            id: String(r.id),
            name: String(r.name),
            slug: String(r.slug),
            orgType,
            planTier: (r.plan_tier as OrgPlanTier) || 'pilot',
            maxSeats: Number(r.max_seats ?? 30),
            pilotExpiresAt:
              typeof r.pilot_expires_at === 'string' && r.pilot_expires_at.trim()
                ? new Date(r.pilot_expires_at).toISOString()
                : null,
            enabledModules: normalizeEnabledModules(r.enabled_modules, orgType),
            pilotLimits: normalizePilotLimits(r.pilot_limits),
            isActive: Boolean(r.is_active ?? true),
            isDemo: typeof r.is_demo === 'boolean' ? r.is_demo : undefined,
            expiresAt:
              typeof r.expires_at === 'string' && r.expires_at.trim()
                ? new Date(r.expires_at).toISOString()
                : null,
            createdAt: typeof r.created_at === 'string' ? r.created_at : new Date().toISOString(),
            updatedAt: typeof r.updated_at === 'string' ? r.updated_at : new Date().toISOString(),
          };
        }),
        activeSeatsByOrg,
        departmentsByOrg,
        missionsByOrg,
        officialPdfsByOrg,
      };
    }
  }

  const mem = getMemoryDataset();
  const activeSeatsByOrg = new Map<string, number>();
  for (const m of mem.members) {
    if (m.isActive) {
      activeSeatsByOrg.set(m.organizationId, (activeSeatsByOrg.get(m.organizationId) ?? 0) + 1);
    }
  }
  const departmentsByOrg = new Map<string, number>();
  for (const d of mem.departments) {
    if (d.isActive) {
      departmentsByOrg.set(d.organizationId, (departmentsByOrg.get(d.organizationId) ?? 0) + 1);
    }
  }
  const missionsByOrg = new Map<string, number>();
  for (const m of mem.missions) {
    if (m.isActive) {
      missionsByOrg.set(m.organizationId, (missionsByOrg.get(m.organizationId) ?? 0) + 1);
    }
  }
  const officialPdfsByOrg = new Map<string, number>();
  for (const doc of mem.officialDocuments) {
    if (doc.organizationId && doc.isOfficial) {
      officialPdfsByOrg.set(doc.organizationId, (officialPdfsByOrg.get(doc.organizationId) ?? 0) + 1);
    }
  }

  return {
    source: 'memory',
    organizations: mem.organizations,
    activeSeatsByOrg,
    departmentsByOrg,
    missionsByOrg,
    officialPdfsByOrg,
  };
}

function toAdminOrganizationRecord(
  org: OrgRecord,
  counts: {
    activeSeats: number;
    departments: number;
    missions: number;
    pilotUsage?: PilotUsageSnapshot;
  },
): AdminOrganizationRecord {
  const pilot = computePilotState(org);
  const nowIso = new Date().toISOString();
  const isDemo = isDemoOrTestOrganization({
    id: org.id,
    name: org.name,
    slug: org.slug,
    isDemo: org.isDemo,
  });
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    orgType: org.orgType,
    planTier: org.planTier,
    maxSeats: org.maxSeats,
    activeSeatsCount: counts.activeSeats,
    departmentsCount: counts.departments,
    missionsCount: counts.missions,
    pilotExpiresAt: pilot.pilotExpiresAt,
    pilotDaysRemaining: pilot.pilotDaysRemaining,
    isPilotExpired: pilot.isPilotExpired,
    enabledModules: org.enabledModules,
    pilotLimits: org.pilotLimits,
    pilotUsage: counts.pilotUsage,
    isActive: org.isActive,
    isDemo,
    expiresAt: org.expiresAt ?? null,
    createdAt: org.createdAt ?? nowIso,
    updatedAt: org.updatedAt ?? nowIso,
  };
}

export async function listAdminOrganizations(
  scope: AdminAccountScope = 'all',
): Promise<AdminOrganizationsListResponse> {
  const loaded = await loadAllOrganizationsForAdmin();
  const mem = loaded.source === 'memory' ? getMemoryDataset() : null;
  const monthMs = Date.now() - 30 * 24 * 60 * 60 * 1000;

  let realCount = 0;
  let demoCount = 0;
  for (const org of loaded.organizations) {
    if (
      isDemoOrTestOrganization({
        id: org.id,
        name: org.name,
        slug: org.slug,
        isDemo: org.isDemo,
      })
    ) {
      demoCount += 1;
    } else {
      realCount += 1;
    }
  }

  const scopedOrgs = loaded.organizations.filter((org) =>
    matchesAdminOrgScope({ id: org.id, name: org.name, slug: org.slug, isDemo: org.isDemo }, scope),
  );

  const organizations = await Promise.all(
    scopedOrgs.map(async (org) => {
      const fallbackQ = mem
        ? mem.events.filter(
            (e) =>
              e.organizationId === org.id &&
              e.eventType === 'question' &&
              new Date(e.createdAt).getTime() >= monthMs,
          ).length
        : 0;
      const pilotUsage = await getPilotUsageForOrg({
        source: loaded.source,
        org,
        officialPdfsCount: loaded.officialPdfsByOrg.get(org.id) ?? 0,
        fallbackQuestionEventsLast30d: fallbackQ,
      });
      return toAdminOrganizationRecord(org, {
        activeSeats: loaded.activeSeatsByOrg.get(org.id) ?? 0,
        departments: loaded.departmentsByOrg.get(org.id) ?? 0,
        missions: loaded.missionsByOrg.get(org.id) ?? 0,
        pilotUsage,
      });
    }),
  );

  return {
    organizations,
    realCount,
    demoCount,
    scope,
    generatedAt: new Date().toISOString(),
  };
}

export async function updateAdminOrganization(
  organizationId: string,
  input: UpdateAdminOrganizationInput,
): Promise<AdminOrganizationRecord> {
  const loaded = await loadAllOrganizationsForAdmin();
  const existing = loaded.organizations.find((o) => o.id === organizationId);
  if (!existing) {
    throw new ApiProblemError({
      status: 404,
      code: 'ORGANIZATION_NOT_FOUND',
      title: 'Organização não encontrada',
      detail: 'A organização solicitada não existe.',
    });
  }

  const nextMaxSeats =
    typeof input.maxSeats === 'number' ? Math.round(input.maxSeats) : existing.maxSeats;
  if (!Number.isFinite(nextMaxSeats) || nextMaxSeats < 1 || nextMaxSeats > 100000) {
    throw new ApiProblemError({
      status: 422,
      code: 'INVALID_MAX_SEATS',
      title: 'Limite de lugares inválido',
      detail: 'Indique um número de lugares entre 1 e 100.000.',
    });
  }

  const nextPlanTier: OrgPlanTier = input.planTier ?? existing.planTier;
  if (!VALID_ADMIN_ORG_PLANS.has(nextPlanTier)) {
    throw new ApiProblemError({
      status: 422,
      code: 'INVALID_PLAN_TIER',
      title: 'Plano institucional inválido',
      detail: 'Escolha um plano válido: pilot, institutional, corporate ou enterprise.',
    });
  }

  let nextPilotExpiresAt: string | null = existing.pilotExpiresAt;
  if (input.pilotExpiresAt !== undefined) {
    if (input.pilotExpiresAt === null || input.pilotExpiresAt === '') {
      nextPilotExpiresAt = null;
    } else {
      const parsed = new Date(input.pilotExpiresAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new ApiProblemError({
          status: 422,
          code: 'INVALID_PILOT_EXPIRY',
          title: 'Data de expiração do piloto inválida',
          detail: 'Indique uma data válida para a expiração do piloto.',
        });
      }
      nextPilotExpiresAt = parsed.toISOString();
    }
  }

  const nextIsActive =
    typeof input.isActive === 'boolean' ? input.isActive : existing.isActive;
  const nextEnabledModules: OrgEnabledModules = input.enabledModules
    ? {
        join_code:
          typeof input.enabledModules.join_code === 'boolean'
            ? input.enabledModules.join_code
            : existing.enabledModules.join_code,
        vouchers:
          typeof input.enabledModules.vouchers === 'boolean'
            ? input.enabledModules.vouchers
            : existing.enabledModules.vouchers,
        thesis_audit:
          typeof input.enabledModules.thesis_audit === 'boolean'
            ? input.enabledModules.thesis_audit
            : existing.enabledModules.thesis_audit,
      }
    : existing.enabledModules;
  const nextPilotLimits: PilotLimitsConfig = mergePilotLimits(
    existing.pilotLimits,
    input.pilotLimits,
  );
  const now = new Date().toISOString();

  if (loaded.source === 'postgres' && isDatabaseReady()) {
    try {
      await dbQuery(
        `UPDATE public.organizations
            SET max_seats = $2,
                plan_tier = $3,
                pilot_expires_at = $4::timestamptz,
                enabled_modules = $5::jsonb,
                pilot_limits = $6::jsonb,
                is_active = $7,
                updated_at = $8::timestamptz
          WHERE id = $1`,
        [
          organizationId,
          nextMaxSeats,
          nextPlanTier,
          nextPilotExpiresAt,
          JSON.stringify(nextEnabledModules),
          JSON.stringify(nextPilotLimits),
          nextIsActive,
          now,
        ],
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('pilot_limits') ||
        msg.includes('enabled_modules') ||
        msg.includes('pilot_expires_at')
      ) {
        try {
          await dbQuery(
            `UPDATE public.organizations
                SET max_seats = $2,
                    plan_tier = $3,
                    pilot_expires_at = $4::timestamptz,
                    enabled_modules = $5::jsonb,
                    is_active = $6,
                    updated_at = $7::timestamptz
              WHERE id = $1`,
            [
              organizationId,
              nextMaxSeats,
              nextPlanTier,
              nextPilotExpiresAt,
              JSON.stringify(nextEnabledModules),
              nextIsActive,
              now,
            ],
          );
        } catch {
          await dbQuery(
            `UPDATE public.organizations
                SET max_seats = $2,
                    plan_tier = $3,
                    is_active = $4,
                    updated_at = $5::timestamptz
              WHERE id = $1`,
            [organizationId, nextMaxSeats, nextPlanTier, nextIsActive, now],
          );
        }
      } else {
        throw err;
      }
    }
  } else if (loaded.source === 'supabase_rest') {
    let patched = await supabaseRestPatch(
      `organizations?id=eq.${encodeURIComponent(organizationId)}`,
      {
        max_seats: nextMaxSeats,
        plan_tier: nextPlanTier,
        pilot_expires_at: nextPilotExpiresAt,
        enabled_modules: nextEnabledModules,
        pilot_limits: nextPilotLimits,
        is_active: nextIsActive,
        updated_at: now,
      },
    );
    if (!patched) {
      patched = await supabaseRestPatch(
        `organizations?id=eq.${encodeURIComponent(organizationId)}`,
        {
          max_seats: nextMaxSeats,
          plan_tier: nextPlanTier,
          pilot_expires_at: nextPilotExpiresAt,
          enabled_modules: nextEnabledModules,
          is_active: nextIsActive,
          updated_at: now,
        },
      );
    }
    if (!patched) {
      patched = await supabaseRestPatch(
        `organizations?id=eq.${encodeURIComponent(organizationId)}`,
        {
          max_seats: nextMaxSeats,
          plan_tier: nextPlanTier,
          is_active: nextIsActive,
          updated_at: now,
        },
      );
    }
    if (!patched) {
      throw new ApiProblemError({
        status: 500,
        code: 'ORGANIZATION_UPDATE_FAILED',
        title: 'Falha ao actualizar organização',
        detail:
          'Não foi possível actualizar os dados da organização no Supabase. Confirme se a migração 014 foi aplicada.',
      });
    }
  } else {
    const mem = getMemoryDataset();
    const target = mem.organizations.find((o) => o.id === organizationId);
    if (target) {
      target.maxSeats = nextMaxSeats;
      target.planTier = nextPlanTier;
      target.pilotExpiresAt = nextPilotExpiresAt;
      target.enabledModules = nextEnabledModules;
      target.pilotLimits = nextPilotLimits;
      target.isActive = nextIsActive;
      target.updatedAt = now;
    }
  }

  const updatedOrg: OrgRecord = {
    ...existing,
    maxSeats: nextMaxSeats,
    planTier: nextPlanTier,
    pilotExpiresAt: nextPilotExpiresAt,
    enabledModules: nextEnabledModules,
    pilotLimits: nextPilotLimits,
    isActive: nextIsActive,
    updatedAt: now,
  };

  const mem = loaded.source === 'memory' ? getMemoryDataset() : null;
  const monthMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const fallbackQ = mem
    ? mem.events.filter(
        (e) =>
          e.organizationId === updatedOrg.id &&
          e.eventType === 'question' &&
          new Date(e.createdAt).getTime() >= monthMs,
      ).length
    : 0;
  const pilotUsage = await getPilotUsageForOrg({
    source: loaded.source,
    org: updatedOrg,
    officialPdfsCount: loaded.officialPdfsByOrg.get(organizationId) ?? 0,
    fallbackQuestionEventsLast30d: fallbackQ,
  });

  return toAdminOrganizationRecord(updatedOrg, {
    activeSeats: loaded.activeSeatsByOrg.get(organizationId) ?? 0,
    departments: loaded.departmentsByOrg.get(organizationId) ?? 0,
    missions: loaded.missionsByOrg.get(organizationId) ?? 0,
    pilotUsage,
  });
}

// ----------------------------------------------------------------------------
// Internal exports for universityExtensionsService.ts & adminB2bCommandService.ts
// ----------------------------------------------------------------------------

export const resolveInstitutionalDatasetInternal = resolveDataset;
export const getInstitutionalMemoryDatasetInternal = getMemoryDataset;
export const assertOrgMembershipInternal = assertOrgMembership;
export const assertPilotNotExpiredInternal = assertPilotNotExpired;
export const resolveUserLiteInternal = resolveUserLite;
export const supabaseRestGetInternal = supabaseRestGet;
export const supabaseRestInsertInternal = supabaseRestInsert;
export const supabaseRestInsertWithErrorInternal = supabaseRestInsertWithError;
export const supabaseRestPatchInternal = supabaseRestPatch;
export const generateUniqueReferralCodeInternal = generateUniqueReferralCode;
export const extractDbErrorInfoInternal = extractDbErrorInfo;
export const formatDbErrorDetailInternal = formatDbErrorDetail;
export const normalizeEnabledModulesInternal = normalizeEnabledModules;
export const defaultEnabledModulesForOrgTypeInternal = defaultEnabledModulesForOrgType;
export const loadAllOrganizationsForAdminInternal = loadAllOrganizationsForAdmin;
export const toAdminOrganizationRecordInternal = toAdminOrganizationRecord;
export const computePilotStateInternal = computePilotState;
export const buildOrgSlugInternal = buildOrgSlug;
