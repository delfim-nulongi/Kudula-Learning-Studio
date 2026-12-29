/**
 * Kudula Learning Studio — Global Platform Admin B2B / Multi-Tenant Command Center Service
 *
 * Strictly restricted to global platform admins (`actor.role === 'admin'`).
 * Every mutation persists synchronously (PostgreSQL -> Supabase REST -> Memory fallback)
 * and records an immutable audit entry in `public.audit_logs`.
 */
import crypto from 'node:crypto';
import type {
  AdminAuditLogRecord,
  AdminB2bHealthResponse,
  AdminGlobalVoucherRecord,
  AdminGlobalVouchersResponse,
  AdminOrgMemberOverrideInput,
  AdminOrgStructureDepartment,
  AdminOrgStructureMember,
  AdminOrgStructureResponse,
  AdminOrganizationRecord,
  CreateAdminOrganizationInput,
  CreateAdminOrganizationResponse,
  OrgMemberRole,
  OrgPlanTier,
  OrgType,
  PlanTier,
  UpdateAdminOrganizationInput,
  UserProfile,
  VoucherDurationDays,
} from '../../src/types/contracts.ts';
import { dbQuery, isDatabaseReady, withDbTransaction } from '../db/postgres.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import {
  createDefaultOnboardingState,
  DEFAULT_SAFETY_PROFILE,
  DEFAULT_USER_PREFERENCES,
  foundationStore,
} from '../repositories/store.ts';
import {
  buildOrgSlugInternal,
  computePilotStateInternal,
  defaultEnabledModulesForOrgTypeInternal,
  extractDbErrorInfoInternal,
  formatDbErrorDetailInternal,
  generateUniqueReferralCodeInternal,
  getInstitutionalMemoryDatasetInternal,
  loadAllOrganizationsForAdminInternal,
  supabaseRestGetInternal,
  supabaseRestInsertInternal,
  supabaseRestInsertWithErrorInternal,
  supabaseRestPatchInternal,
  toAdminOrganizationRecordInternal,
  updateAdminOrganization,
  type OrgRecord,
} from './institutionalService.ts';
import { getSupabaseServiceConfig } from './supabaseAccountPersistence.ts';
import {
  DEFAULT_PILOT_LIMITS,
  getPilotUsageForOrg,
} from './pilotSoftCapsService.ts';
import {
  matchesAdminOrgScope,
  type AdminAccountScope,
} from './demoDataClassifier.ts';
import {
  getMemoryThesisAuditsInternal,
  getMemoryVouchersInternal,
} from './universityExtensionsService.ts';

const VALID_ORG_TYPES = new Set<OrgType>(['corporate', 'university', 'academy']);
const VALID_ORG_PLANS = new Set<OrgPlanTier>(['pilot', 'institutional', 'corporate', 'enterprise']);
const VALID_MEMBER_ROLES = new Set<OrgMemberRole>([
  'org_admin',
  'owner',
  'analyst',
  'dept_manager',
  'dept_supervisor',
  'member',
]);

function assertGlobalAdmin(actor: UserProfile): void {
  if (actor.role !== 'admin') {
    throw new ApiProblemError({
      status: 403,
      code: 'ADMIN_ACCESS_REQUIRED',
      title: 'Acesso restrito a administradores globais',
      detail: 'Esta operação do Centro de Comando B2B requer privilégios de administrador global.',
    });
  }
}

function hashRandomPassword(): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const randomSecret = crypto.randomBytes(24).toString('hex');
  const derived = crypto.scryptSync(randomSecret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] || 'Administrador';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
    .slice(0, 80) || 'Administrador Institucional';
}

// ----------------------------------------------------------------------------
// Audit Logs (`public.audit_logs` — PG -> Supabase REST -> Memory)
// ----------------------------------------------------------------------------

function createSeededAuditLogs(): AdminAuditLogRecord[] {
  const now = Date.now();
  return [
    {
      id: '99999999-9999-4999-8999-999999999901',
      actorUserId: 'usr_admin_root',
      actorEmail: 'admin@kudula.ao',
      actorName: 'Admin Global Kudula',
      action: 'org_modules_updated',
      targetType: 'organization',
      targetId: '11111111-1111-4111-8111-111111111103',
      organizationId: '11111111-1111-4111-8111-111111111103',
      organizationName: 'UAN — Faculdade de Economia',
      summary: 'Módulos B2B2C activados: Códigos de Turma, Vouchers e Auditoria TCC.',
      metadata: { join_code: true, vouchers: true, thesis_audit: true },
      createdAt: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: '99999999-9999-4999-8999-999999999902',
      actorUserId: 'usr_admin_root',
      actorEmail: 'admin@kudula.ao',
      actorName: 'Admin Global Kudula',
      action: 'org_pilot_extended',
      targetType: 'organization',
      targetId: '11111111-1111-4111-8111-111111111102',
      organizationId: '11111111-1111-4111-8111-111111111102',
      organizationName: 'Instituto Superior Kudula',
      summary: 'Piloto configurado para 30 lugares e validade de 30 dias.',
      metadata: { maxSeats: 30, planTier: 'pilot' },
      createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: '99999999-9999-4999-8999-999999999903',
      actorUserId: 'usr_admin_root',
      actorEmail: 'admin@kudula.ao',
      actorName: 'Admin Global Kudula',
      action: 'org_created',
      targetType: 'organization',
      targetId: '11111111-1111-4111-8111-111111111101',
      organizationId: '11111111-1111-4111-8111-111111111101',
      organizationName: 'TW.TWINS',
      summary: 'Organização piloto criada (corporate · 30 lugares).',
      metadata: { orgType: 'corporate', planTier: 'pilot', maxSeats: 30 },
      createdAt: new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString(),
    },
  ];
}

let memoryAuditLogs: AdminAuditLogRecord[] | null = null;

function getMemoryAuditLogs(): AdminAuditLogRecord[] {
  if (!memoryAuditLogs) {
    memoryAuditLogs = createSeededAuditLogs();
  }
  return memoryAuditLogs;
}

export async function recordAdminAuditLog(
  actor: UserProfile,
  entry: {
    action: string;
    targetType: string;
    targetId: string;
    organizationId?: string | null;
    organizationName?: string | null;
    summary: string;
    metadata?: Record<string, unknown>;
  },
): Promise<AdminAuditLogRecord> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const record: AdminAuditLogRecord = {
    id,
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorName: actor.name,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    organizationId: entry.organizationId ?? null,
    organizationName: entry.organizationName ?? null,
    summary: entry.summary,
    metadata: entry.metadata ?? {},
    createdAt: now,
  };

  let persisted = false;

  if (isDatabaseReady()) {
    try {
      await dbQuery(
        `INSERT INTO public.audit_logs (
           id, actor_user_id, actor_email, actor_name, action, target_type, target_id,
           organization_id, organization_name, summary, metadata, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::timestamptz)`,
        [
          record.id,
          record.actorUserId,
          record.actorEmail,
          record.actorName,
          record.action,
          record.targetType,
          record.targetId,
          record.organizationId,
          record.organizationName,
          record.summary,
          JSON.stringify(record.metadata),
          record.createdAt,
        ],
      );
      persisted = true;
    } catch {
      // Table may not be migrated yet; fall back cleanly to memory audit feed
    }
  } else if (getSupabaseServiceConfig() !== null) {
    const inserted = await supabaseRestInsertInternal('audit_logs', {
      id: record.id,
      actor_user_id: record.actorUserId,
      actor_email: record.actorEmail,
      actor_name: record.actorName,
      action: record.action,
      target_type: record.targetType,
      target_id: record.targetId,
      organization_id: record.organizationId,
      organization_name: record.organizationName,
      summary: record.summary,
      metadata: record.metadata,
      created_at: record.createdAt,
    });
    if (inserted) {
      persisted = true;
    }
  }

  if (!persisted) {
    const list = getMemoryAuditLogs();
    list.unshift(record);
    if (list.length > 200) {
      list.length = 200;
    }
  }

  return record;
}

export async function listAdminAuditLogs(limit = 40): Promise<AdminAuditLogRecord[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));

  if (isDatabaseReady()) {
    try {
      const res = await dbQuery<{
        id: string;
        actor_user_id: string;
        actor_email: string;
        actor_name: string;
        action: string;
        target_type: string;
        target_id: string;
        organization_id: string | null;
        organization_name: string | null;
        summary: string;
        metadata: Record<string, unknown> | null;
        created_at: string;
      }>(
        `SELECT id, actor_user_id, actor_email, actor_name, action, target_type, target_id,
                organization_id, organization_name, summary, metadata, created_at
           FROM public.audit_logs
          ORDER BY created_at DESC
          LIMIT $1`,
        [safeLimit],
      );
      return res.rows.map((r) => ({
        id: r.id,
        actorUserId: r.actor_user_id,
        actorEmail: r.actor_email,
        actorName: r.actor_name,
        action: r.action,
        targetType: r.target_type,
        targetId: r.target_id,
        organizationId: r.organization_id,
        organizationName: r.organization_name,
        summary: r.summary,
        metadata: r.metadata && typeof r.metadata === 'object' ? r.metadata : {},
        createdAt: new Date(r.created_at).toISOString(),
      }));
    } catch {
      // Fall through to Supabase REST / Memory
    }
  }

  if (getSupabaseServiceConfig() !== null) {
    const rows = await supabaseRestGetInternal<Record<string, unknown>>(
      `audit_logs?order=created_at.desc&limit=${safeLimit}`,
    );
    if (rows) {
      return rows.map((r) => ({
        id: String(r.id),
        actorUserId: String(r.actor_user_id ?? ''),
        actorEmail: String(r.actor_email ?? ''),
        actorName: String(r.actor_name ?? ''),
        action: String(r.action ?? ''),
        targetType: String(r.target_type ?? 'organization'),
        targetId: String(r.target_id ?? ''),
        organizationId: r.organization_id ? String(r.organization_id) : null,
        organizationName: r.organization_name ? String(r.organization_name) : null,
        summary: String(r.summary ?? ''),
        metadata:
          r.metadata && typeof r.metadata === 'object'
            ? (r.metadata as Record<string, unknown>)
            : {},
        createdAt: r.created_at ? new Date(String(r.created_at)).toISOString() : new Date().toISOString(),
      }));
    }
  }

  return getMemoryAuditLogs().slice(0, safeLimit);
}

// ----------------------------------------------------------------------------
// Shared User Resolution / Provisioning Helper (for Org Admin & Member Override)
// ----------------------------------------------------------------------------

async function findOrProvisionUserByEmail(params: {
  source: 'postgres' | 'supabase_rest' | 'memory';
  email: string;
  name?: string;
  organizationName: string;
  orgType: OrgType;
}): Promise<{ userId: string; name: string; email: string; createdNewUserAccount: boolean }> {
  const email = normalizeEmail(params.email);
  const displayName = params.name?.trim() ? params.name.trim().slice(0, 120) : deriveNameFromEmail(email);
  const now = new Date().toISOString();
  const profileType = params.orgType === 'university' ? 'university' : 'professional';
  const onboarding = createDefaultOnboardingState(profileType);
  onboarding.status = 'completed';
  onboarding.currentStep = 5;
  onboarding.completedAt = now;

  if (params.source === 'postgres' && isDatabaseReady()) {
    const existingRes = await dbQuery<{ id: string; name: string; email: string }>(
      'SELECT id, name, email FROM public.users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [email],
    );
    if (existingRes.rows[0]) {
      return {
        userId: existingRes.rows[0].id,
        name: existingRes.rows[0].name,
        email: existingRes.rows[0].email,
        createdNewUserAccount: false,
      };
    }

    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const referralCode = generateUniqueReferralCodeInternal();
    const passwordHash = hashRandomPassword();
    try {
      await withDbTransaction(async (client) => {
        await client.query(
          `INSERT INTO public.users (
             id, name, email, role, profile_type, institution, course_or_focus,
             preferences, safety_profile, onboarding, onboarding_completed, onboarding_step,
             onboarding_data, referral_code, referrals_count, welcome_card_seen, created_at, updated_at
           ) VALUES (
             $1, $2, $3, 'user', $4, $5, 'Gestão Institucional',
             $6::jsonb, $7::jsonb, $8::jsonb, TRUE, 5,
             $8::jsonb, $9, 0, TRUE, $10::timestamptz, $10::timestamptz
           )`,
          [
            userId,
            displayName,
            email,
            profileType,
            params.organizationName,
            JSON.stringify(DEFAULT_USER_PREFERENCES),
            JSON.stringify(DEFAULT_SAFETY_PROFILE),
            JSON.stringify(onboarding),
            referralCode,
            now,
          ],
        );
        await client.query(
          `INSERT INTO public.user_credentials (user_id, password_hash, password_history, updated_at)
           VALUES ($1, $2, '[]'::jsonb, $3::timestamptz)
           ON CONFLICT (user_id) DO NOTHING`,
          [userId, passwordHash, now],
        );
      });
    } catch (err) {
      const dbErr = extractDbErrorInfoInternal(err);
      console.error('[adminB2b.findOrProvisionUser] public.users INSERT failed (postgres):', dbErr);
      throw new ApiProblemError({
        status: 500,
        code: 'USER_PROVISION_FAILED',
        title: 'Falha ao provisionar utilizador',
        detail: formatDbErrorDetailInternal(
          'Não foi possível criar a conta do utilizador no Supabase.',
          dbErr,
        ),
      });
    }
    return { userId, name: displayName, email, createdNewUserAccount: true };
  }

  if (params.source === 'supabase_rest') {
    const existingRows = await supabaseRestGetInternal<Record<string, unknown>>(
      `users?email=ilike.${encodeURIComponent(email)}&select=id,name,email&limit=1`,
    );
    if (existingRows && existingRows[0]) {
      return {
        userId: String(existingRows[0].id),
        name: String(existingRows[0].name ?? displayName),
        email: String(existingRows[0].email ?? email),
        createdNewUserAccount: false,
      };
    }

    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const referralCode = generateUniqueReferralCodeInternal();
    const inserted = await supabaseRestInsertWithErrorInternal<Record<string, unknown>>('users', {
      id: userId,
      name: displayName,
      email,
      role: 'user',
      profile_type: profileType,
      institution: params.organizationName,
      course_or_focus: 'Gestão Institucional',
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
    if (!inserted.data) {
      console.error('[adminB2b.findOrProvisionUser] Supabase public.users INSERT failed:', {
        code: inserted.error?.code ?? null,
        message: inserted.error?.message ?? 'Unknown error',
        details: inserted.error?.details ?? null,
        hint: inserted.error?.hint ?? null,
      });
      throw new ApiProblemError({
        status: 500,
        code: 'USER_PROVISION_FAILED',
        title: 'Falha ao provisionar utilizador',
        detail: formatDbErrorDetailInternal(
          'Não foi possível criar a conta do utilizador no Supabase.',
          inserted.error,
        ),
      });
    }
    await supabaseRestInsertInternal('user_credentials', {
      user_id: userId,
      password_hash: hashRandomPassword(),
      password_history: [],
      updated_at: now,
    });
    return { userId, name: displayName, email, createdNewUserAccount: true };
  }

  // Memory mode
  const mem = getInstitutionalMemoryDatasetInternal();
  for (const [, u] of mem.usersById.entries()) {
    if (u.email.toLowerCase() === email) {
      return { userId: u.id, name: u.name, email: u.email, createdNewUserAccount: false };
    }
  }
  const fromStore = foundationStore.userRepo.findByEmail(email);
  if (fromStore) {
    mem.usersById.set(fromStore.id, { id: fromStore.id, name: fromStore.name, email: fromStore.email });
    return {
      userId: fromStore.id,
      name: fromStore.name,
      email: fromStore.email,
      createdNewUserAccount: false,
    };
  }

  const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
  foundationStore.userRepo.upsert({
    id: userId,
    name: displayName,
    email,
    role: 'researcher',
    profileType,
    institution: params.organizationName,
    courseOrFocus: 'Gestão Institucional',
    preferences: { ...DEFAULT_USER_PREFERENCES },
    safetyProfile: { ...DEFAULT_SAFETY_PROFILE },
    onboarding,
    onboardingCompleted: true,
    onboardingStep: 5,
    onboardingData: onboarding,
    welcomeCardSeen: true,
    createdAt: now,
  });
  foundationStore.credentialRepo.save({
    userId,
    passwordHash: hashRandomPassword(),
    passwordHistory: [],
    updatedAt: now,
  });
  mem.usersById.set(userId, { id: userId, name: displayName, email });

  return { userId, name: displayName, email, createdNewUserAccount: true };
}

// ----------------------------------------------------------------------------
// Block 1: Create Organization + Audited Update
// ----------------------------------------------------------------------------

export async function createAdminOrganization(
  actor: UserProfile,
  input: CreateAdminOrganizationInput,
): Promise<CreateAdminOrganizationResponse> {
  assertGlobalAdmin(actor);

  const cleanName = input.name.trim().slice(0, 120);
  if (cleanName.length < 2) {
    throw new ApiProblemError({
      status: 422,
      code: 'INVALID_ORGANIZATION_NAME',
      title: 'Nome da organização inválido',
      detail: 'Indique um nome com pelo menos 2 caracteres.',
    });
  }

  if (!VALID_ORG_TYPES.has(input.orgType)) {
    throw new ApiProblemError({
      status: 422,
      code: 'INVALID_ORG_TYPE',
      title: 'Tipo de organização inválido',
      detail: 'Escolha corporate, university ou academy.',
    });
  }

  if (!VALID_ORG_PLANS.has(input.planTier)) {
    throw new ApiProblemError({
      status: 422,
      code: 'INVALID_PLAN_TIER',
      title: 'Plano institucional inválido',
      detail: 'Escolha pilot, institutional, corporate ou enterprise.',
    });
  }

  const maxSeats = Math.round(input.maxSeats);
  if (!Number.isFinite(maxSeats) || maxSeats < 1 || maxSeats > 100000) {
    throw new ApiProblemError({
      status: 422,
      code: 'INVALID_MAX_SEATS',
      title: 'Limite de lugares inválido',
      detail: 'Indique um número de lugares entre 1 e 100.000.',
    });
  }

  const cleanEmail = normalizeEmail(input.adminEmail);
  if (!cleanEmail.includes('@') || cleanEmail.length < 5) {
    throw new ApiProblemError({
      status: 422,
      code: 'INVALID_ADMIN_EMAIL',
      title: 'Email do primeiro administrador inválido',
      detail: 'Indique um endereço de email válido para o primeiro org_admin.',
    });
  }

  const nowDate = new Date();
  const now = nowDate.toISOString();
  let pilotExpiresAt: string | null = null;
  if (input.pilotExpiresAt) {
    const parsed = new Date(input.pilotExpiresAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new ApiProblemError({
        status: 422,
        code: 'INVALID_PILOT_EXPIRY',
        title: 'Data de validade do piloto inválida',
        detail: 'Indique uma data válida para a expiração do piloto.',
      });
    }
    pilotExpiresAt = parsed.toISOString();
  } else if (input.planTier === 'pilot') {
    pilotExpiresAt = new Date(nowDate.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  }

  const loaded = await loadAllOrganizationsForAdminInternal();
  const organizationId = crypto.randomUUID();
  const membershipId = crypto.randomUUID();
  const slug = buildOrgSlugInternal(cleanName);
  const enabledModules = defaultEnabledModulesForOrgTypeInternal(input.orgType);

  const provisionedAdmin = await findOrProvisionUserByEmail({
    source: loaded.source,
    email: cleanEmail,
    name: input.adminName,
    organizationName: cleanName,
    orgType: input.orgType,
  });

  if (loaded.source === 'postgres' && isDatabaseReady()) {
    await withDbTransaction(async (client) => {
      try {
        await client.query(
          `INSERT INTO public.organizations (
             id, name, slug, org_type, plan_tier, max_seats, pilot_expires_at,
             enabled_modules, is_active, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz, $8::jsonb, TRUE, $9::timestamptz, $9::timestamptz)`,
          [
            organizationId,
            cleanName,
            slug,
            input.orgType,
            input.planTier,
            maxSeats,
            pilotExpiresAt,
            JSON.stringify(enabledModules),
            now,
          ],
        );
      } catch {
        try {
          await client.query(
            `INSERT INTO public.organizations (
               id, name, slug, org_type, plan_tier, max_seats, pilot_expires_at,
               is_active, created_at, updated_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz, TRUE, $8::timestamptz, $8::timestamptz)`,
            [organizationId, cleanName, slug, input.orgType, input.planTier, maxSeats, pilotExpiresAt, now],
          );
        } catch {
          await client.query(
            `INSERT INTO public.organizations (
               id, name, slug, org_type, plan_tier, max_seats, is_active, created_at, updated_at
             ) VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7::timestamptz, $7::timestamptz)`,
            [organizationId, cleanName, slug, input.orgType, input.planTier, maxSeats, now],
          );
        }
      }

      await client.query(
        `INSERT INTO public.organization_members (
           id, organization_id, department_id, user_id, role, supervisor_id, is_active, joined_at, updated_at
         ) VALUES ($1, $2, NULL, $3, 'org_admin', NULL, TRUE, $4::timestamptz, $4::timestamptz)
         ON CONFLICT (organization_id, user_id)
         DO UPDATE SET role = 'org_admin', is_active = TRUE, updated_at = EXCLUDED.updated_at`,
        [membershipId, organizationId, provisionedAdmin.userId, now],
      );
    });
  } else if (loaded.source === 'supabase_rest') {
    let insertedOrg = await supabaseRestInsertInternal('organizations', {
      id: organizationId,
      name: cleanName,
      slug,
      org_type: input.orgType,
      plan_tier: input.planTier,
      max_seats: maxSeats,
      pilot_expires_at: pilotExpiresAt,
      enabled_modules: enabledModules,
      is_active: true,
      created_at: now,
      updated_at: now,
    });
    if (!insertedOrg) {
      insertedOrg = await supabaseRestInsertInternal('organizations', {
        id: organizationId,
        name: cleanName,
        slug,
        org_type: input.orgType,
        plan_tier: input.planTier,
        max_seats: maxSeats,
        pilot_expires_at: pilotExpiresAt,
        is_active: true,
        created_at: now,
        updated_at: now,
      });
    }
    if (!insertedOrg) {
      throw new ApiProblemError({
        status: 500,
        code: 'ORGANIZATION_CREATE_FAILED',
        title: 'Falha ao criar organização',
        detail: 'Não foi possível guardar a nova organização no Supabase.',
      });
    }
    await supabaseRestInsertInternal('organization_members', {
      id: membershipId,
      organization_id: organizationId,
      department_id: null,
      user_id: provisionedAdmin.userId,
      role: 'org_admin',
      supervisor_id: null,
      is_active: true,
      joined_at: now,
      updated_at: now,
    });
  } else {
    const mem = getInstitutionalMemoryDatasetInternal();
    mem.organizations.unshift({
      id: organizationId,
      name: cleanName,
      slug,
      orgType: input.orgType,
      planTier: input.planTier,
      maxSeats,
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
      userId: provisionedAdmin.userId,
      role: 'org_admin',
      supervisorId: null,
      isActive: true,
      joinedAt: now,
    });
  }

  const orgRecord: OrgRecord = {
    id: organizationId,
    name: cleanName,
    slug,
    orgType: input.orgType,
    planTier: input.planTier,
    maxSeats,
    pilotExpiresAt,
    enabledModules,
    pilotLimits: { ...DEFAULT_PILOT_LIMITS },
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const organization = toAdminOrganizationRecordInternal(orgRecord, {
    activeSeats: 1,
    departments: 0,
    missions: 0,
  });

  await recordAdminAuditLog(actor, {
    action: 'org_created',
    targetType: 'organization',
    targetId: organizationId,
    organizationId,
    organizationName: cleanName,
    summary: `Organização criada (${input.orgType} · plano ${input.planTier} · ${maxSeats} lugares) com org_admin ${provisionedAdmin.email}.`,
    metadata: {
      orgType: input.orgType,
      planTier: input.planTier,
      maxSeats,
      pilotExpiresAt,
      adminEmail: provisionedAdmin.email,
      createdNewUserAccount: provisionedAdmin.createdNewUserAccount,
    },
  });

  return {
    organization,
    adminMember: {
      membershipId,
      userId: provisionedAdmin.userId,
      name: provisionedAdmin.name,
      email: provisionedAdmin.email,
      createdNewUserAccount: provisionedAdmin.createdNewUserAccount,
    },
  };
}

export async function updateAdminOrganizationAudited(
  actor: UserProfile,
  organizationId: string,
  input: UpdateAdminOrganizationInput,
): Promise<AdminOrganizationRecord> {
  assertGlobalAdmin(actor);

  const loadedBefore = await loadAllOrganizationsForAdminInternal();
  const before = loadedBefore.organizations.find((o) => o.id === organizationId);
  const updated = await updateAdminOrganization(organizationId, input);

  const changes: string[] = [];
  let action = 'org_updated';

  if (before) {
    if (typeof input.isActive === 'boolean' && input.isActive !== before.isActive) {
      action = input.isActive ? 'org_reactivated' : 'org_paused';
      changes.push(input.isActive ? 'organização reactivada' : 'organização pausada');
    }
    if (input.enabledModules) {
      if (action === 'org_updated') action = 'org_modules_updated';
      const activeList = (
        [
          updated.enabledModules.join_code ? 'Códigos de Turma' : null,
          updated.enabledModules.vouchers ? 'Vouchers' : null,
          updated.enabledModules.thesis_audit ? 'Auditoria TCC' : null,
        ].filter(Boolean) as string[]
      );
      changes.push(
        `módulos B2B2C: ${activeList.length > 0 ? activeList.join(', ') : 'todos desactivados'}`,
      );
    }
    if (input.planTier && input.planTier !== before.planTier) {
      if (action === 'org_updated') action = 'org_plan_updated';
      changes.push(`plano ${before.planTier} → ${updated.planTier}`);
    }
    if (typeof input.maxSeats === 'number' && input.maxSeats !== before.maxSeats) {
      if (action === 'org_updated') action = 'org_seats_updated';
      changes.push(`lugares ${before.maxSeats} → ${updated.maxSeats}`);
    }
    if (input.pilotLimits) {
      if (action === 'org_updated') action = 'org_pilot_limits_updated';
      changes.push(
        `limites piloto: ${updated.pilotLimits.tutor_messages_per_user_daily} msg/dia · ${updated.pilotLimits.quizzes_per_user_daily} quizzes/dia · ${updated.pilotLimits.max_official_pdfs} PDFs (${updated.pilotLimits.max_pdf_size_mb} MB) · ${updated.pilotLimits.org_ai_questions_monthly} IA/mês · ${updated.pilotLimits.org_quizzes_monthly} simulados/mês`,
      );
    }
    if (input.pilotExpiresAt !== undefined && input.pilotExpiresAt !== before.pilotExpiresAt) {
      if (action === 'org_updated') action = 'org_pilot_extended';
      changes.push(
        updated.pilotExpiresAt
          ? `piloto válido até ${updated.pilotExpiresAt.slice(0, 10)}`
          : 'expiração do piloto removida',
      );
    }
  }

  await recordAdminAuditLog(actor, {
    action,
    targetType: 'organization',
    targetId: organizationId,
    organizationId,
    organizationName: updated.name,
    summary:
      changes.length > 0
        ? `Actualização de ${updated.name}: ${changes.join(' · ')}.`
        : `Configuração de ${updated.name} guardada.`,
    metadata: {
      input,
      resultingPlanTier: updated.planTier,
      resultingMaxSeats: updated.maxSeats,
      resultingPilotExpiresAt: updated.pilotExpiresAt,
      resultingEnabledModules: updated.enabledModules,
      resultingPilotLimits: updated.pilotLimits,
      resultingIsActive: updated.isActive,
    },
  });

  return updated;
}

// ----------------------------------------------------------------------------
// Block 3: Organization Structure (Departments, Org Admins & Member Override)
// ----------------------------------------------------------------------------

export async function getAdminOrganizationStructure(
  actor: UserProfile,
  organizationId: string,
): Promise<AdminOrgStructureResponse> {
  assertGlobalAdmin(actor);

  const loaded = await loadAllOrganizationsForAdminInternal();
  const org = loaded.organizations.find((o) => o.id === organizationId);
  if (!org) {
    throw new ApiProblemError({
      status: 404,
      code: 'ORGANIZATION_NOT_FOUND',
      title: 'Organização não encontrada',
      detail: 'A organização solicitada não existe.',
    });
  }

  const mem = loaded.source === 'memory' ? getInstitutionalMemoryDatasetInternal() : null;
  const monthMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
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

  const orgSummary = toAdminOrganizationRecordInternal(org, {
    activeSeats: loaded.activeSeatsByOrg.get(org.id) ?? 0,
    departments: loaded.departmentsByOrg.get(org.id) ?? 0,
    missions: loaded.missionsByOrg.get(org.id) ?? 0,
    pilotUsage,
  });

  let rawDepts: Array<{
    id: string;
    name: string;
    slug: string;
    joinCode: string | null;
    joinCodeActive: boolean;
  }> = [];
  let rawMembers: Array<{
    id: string;
    userId: string;
    departmentId: string | null;
    role: OrgMemberRole;
    isActive: boolean;
    joinedAt: string;
  }> = [];
  const usersById = new Map<string, { name: string; email: string }>();

  if (loaded.source === 'postgres' && isDatabaseReady()) {
    const [deptRes, memRes, userRes] = await Promise.all([
      dbQuery<{
        id: string;
        name: string;
        slug: string;
        join_code?: string | null;
        join_code_active?: boolean | null;
      }>(
        'SELECT id, name, slug, join_code, join_code_active FROM public.departments WHERE organization_id = $1 AND is_active = TRUE ORDER BY name ASC',
        [organizationId],
      ).catch(() =>
        dbQuery<{ id: string; name: string; slug: string }>(
          'SELECT id, name, slug FROM public.departments WHERE organization_id = $1 AND is_active = TRUE ORDER BY name ASC',
          [organizationId],
        ),
      ),
      dbQuery<{
        id: string;
        user_id: string;
        department_id: string | null;
        role: OrgMemberRole;
        is_active: boolean;
        joined_at: string;
      }>(
        'SELECT id, user_id, department_id, role, is_active, joined_at FROM public.organization_members WHERE organization_id = $1 ORDER BY is_active DESC, joined_at ASC',
        [organizationId],
      ),
      dbQuery<{ id: string; name: string; email: string }>('SELECT id, name, email FROM public.users'),
    ]);

    for (const u of userRes.rows) {
      usersById.set(u.id, { name: u.name, email: u.email });
    }
    rawDepts = deptRes.rows.map((d) => ({
      id: d.id,
      name: d.name,
      slug: d.slug,
      joinCode: 'join_code' in d && d.join_code ? String(d.join_code).toUpperCase() : null,
      joinCodeActive: 'join_code_active' in d && typeof d.join_code_active === 'boolean' ? d.join_code_active : true,
    }));
    rawMembers = memRes.rows.map((m) => ({
      id: m.id,
      userId: m.user_id,
      departmentId: m.department_id,
      role: m.role,
      isActive: Boolean(m.is_active),
      joinedAt: new Date(m.joined_at).toISOString(),
    }));
  } else if (loaded.source === 'supabase_rest') {
    const [depts, mems, users] = await Promise.all([
      supabaseRestGetInternal<Record<string, unknown>>(
        `departments?organization_id=eq.${encodeURIComponent(organizationId)}&is_active=eq.true&order=name.asc`,
      ),
      supabaseRestGetInternal<Record<string, unknown>>(
        `organization_members?organization_id=eq.${encodeURIComponent(organizationId)}&order=joined_at.asc`,
      ),
      supabaseRestGetInternal<Record<string, unknown>>('users?select=id,name,email'),
    ]);

    for (const u of users ?? []) {
      usersById.set(String(u.id), { name: String(u.name ?? ''), email: String(u.email ?? '') });
    }
    rawDepts = (depts ?? []).map((d) => ({
      id: String(d.id),
      name: String(d.name),
      slug: String(d.slug),
      joinCode: typeof d.join_code === 'string' && d.join_code.trim() ? d.join_code.trim().toUpperCase() : null,
      joinCodeActive: typeof d.join_code_active === 'boolean' ? d.join_code_active : true,
    }));
    rawMembers = (mems ?? []).map((m) => ({
      id: String(m.id),
      userId: String(m.user_id),
      departmentId: m.department_id ? String(m.department_id) : null,
      role: (m.role as OrgMemberRole) || 'member',
      isActive: Boolean(m.is_active ?? true),
      joinedAt: m.joined_at ? String(m.joined_at) : new Date().toISOString(),
    }));
  } else {
    const mem = getInstitutionalMemoryDatasetInternal();
    for (const [id, u] of mem.usersById.entries()) {
      usersById.set(id, { name: u.name, email: u.email });
    }
    rawDepts = mem.departments
      .filter((d) => d.organizationId === organizationId && d.isActive)
      .map((d) => ({
        id: d.id,
        name: d.name,
        slug: d.slug,
        joinCode: d.joinCode,
        joinCodeActive: d.joinCodeActive,
      }));
    rawMembers = mem.members
      .filter((m) => m.organizationId === organizationId)
      .map((m) => ({
        id: m.id,
        userId: m.userId,
        departmentId: m.departmentId,
        role: m.role,
        isActive: m.isActive,
        joinedAt: m.joinedAt,
      }));
  }

  const deptById = new Map(rawDepts.map((d) => [d.id, d]));

  const members: AdminOrgStructureMember[] = rawMembers.map((m) => {
    const u = usersById.get(m.userId) ?? foundationStore.userRepo.findById(m.userId);
    const dept = m.departmentId ? deptById.get(m.departmentId) ?? null : null;
    return {
      membershipId: m.id,
      userId: m.userId,
      name: u?.name || 'Membro Institucional',
      email: u?.email || '',
      role: m.role,
      departmentId: m.departmentId,
      departmentName: dept?.name ?? null,
      isActive: m.isActive,
      joinedAt: m.joinedAt,
    };
  });

  const departments: AdminOrgStructureDepartment[] = rawDepts.map((d) => {
    const deptMembers = members.filter((m) => m.departmentId === d.id);
    return {
      id: d.id,
      name: d.name,
      slug: d.slug,
      joinCode: d.joinCode,
      joinCodeActive: d.joinCodeActive,
      activeMembersCount: deptMembers.filter((m) => m.isActive).length,
      revokedMembersCount: deptMembers.filter((m) => !m.isActive).length,
    };
  });

  const orgAdmins = members.filter(
    (m) => m.role === 'org_admin' || m.role === 'owner',
  );

  return {
    organization: orgSummary,
    departments,
    orgAdmins,
    members,
    generatedAt: new Date().toISOString(),
  };
}

export async function addOrPromoteAdminOrgMember(
  actor: UserProfile,
  organizationId: string,
  input: AdminOrgMemberOverrideInput,
): Promise<AdminOrgStructureResponse> {
  assertGlobalAdmin(actor);

  const cleanEmail = normalizeEmail(input.email);
  if (!cleanEmail.includes('@') || cleanEmail.length < 5) {
    throw new ApiProblemError({
      status: 422,
      code: 'INVALID_MEMBER_EMAIL',
      title: 'Email inválido',
      detail: 'Indique um endereço de email válido.',
    });
  }

  const targetRole: OrgMemberRole = input.role && VALID_MEMBER_ROLES.has(input.role)
    ? input.role
    : 'org_admin';

  const loaded = await loadAllOrganizationsForAdminInternal();
  const org = loaded.organizations.find((o) => o.id === organizationId);
  if (!org) {
    throw new ApiProblemError({
      status: 404,
      code: 'ORGANIZATION_NOT_FOUND',
      title: 'Organização não encontrada',
      detail: 'A organização solicitada não existe.',
    });
  }

  const user = await findOrProvisionUserByEmail({
    source: loaded.source,
    email: cleanEmail,
    name: input.name,
    organizationName: org.name,
    orgType: org.orgType,
  });

  const effectiveDeptId =
    targetRole === 'org_admin' || targetRole === 'owner' || targetRole === 'analyst'
      ? null
      : (input.departmentId ?? null);

  const now = new Date().toISOString();
  const membershipId = crypto.randomUUID();
  let wasExisting = false;

  if (loaded.source === 'postgres' && isDatabaseReady()) {
    const existingRes = await dbQuery<{ id: string }>(
      'SELECT id FROM public.organization_members WHERE organization_id = $1 AND user_id = $2 LIMIT 1',
      [organizationId, user.userId],
    );
    wasExisting = Boolean(existingRes.rows[0]);
    if (existingRes.rows[0]) {
      await dbQuery(
        `UPDATE public.organization_members
            SET role = $2,
                department_id = $3,
                is_active = TRUE,
                updated_at = $4::timestamptz
          WHERE id = $1`,
        [existingRes.rows[0].id, targetRole, effectiveDeptId, now],
      );
    } else {
      await dbQuery(
        `INSERT INTO public.organization_members (
           id, organization_id, department_id, user_id, role, supervisor_id, is_active, joined_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, NULL, TRUE, $6::timestamptz, $6::timestamptz)`,
        [membershipId, organizationId, effectiveDeptId, user.userId, targetRole, now],
      );
    }
  } else if (loaded.source === 'supabase_rest') {
    const existingRows = await supabaseRestGetInternal<Record<string, unknown>>(
      `organization_members?organization_id=eq.${encodeURIComponent(organizationId)}&user_id=eq.${encodeURIComponent(user.userId)}&limit=1`,
    );
    if (existingRows && existingRows[0]) {
      wasExisting = true;
      await supabaseRestPatchInternal(
        `organization_members?id=eq.${encodeURIComponent(String(existingRows[0].id))}`,
        {
          role: targetRole,
          department_id: effectiveDeptId,
          is_active: true,
          updated_at: now,
        },
      );
    } else {
      const inserted = await supabaseRestInsertInternal('organization_members', {
        id: membershipId,
        organization_id: organizationId,
        department_id: effectiveDeptId,
        user_id: user.userId,
        role: targetRole,
        supervisor_id: null,
        is_active: true,
        joined_at: now,
        updated_at: now,
      });
      if (!inserted) {
        throw new ApiProblemError({
          status: 500,
          code: 'MEMBER_OVERRIDE_FAILED',
          title: 'Falha ao vincular membro',
          detail: 'Não foi possível registar o membro na organização no Supabase.',
        });
      }
    }
  } else {
    const mem = getInstitutionalMemoryDatasetInternal();
    const existing = mem.members.find(
      (m) => m.organizationId === organizationId && m.userId === user.userId,
    );
    if (existing) {
      wasExisting = true;
      existing.role = targetRole;
      existing.departmentId = effectiveDeptId;
      existing.isActive = true;
    } else {
      mem.members.push({
        id: membershipId,
        organizationId,
        departmentId: effectiveDeptId,
        userId: user.userId,
        role: targetRole,
        supervisorId: null,
        isActive: true,
        joinedAt: now,
      });
    }
  }

  await recordAdminAuditLog(actor, {
    action: targetRole === 'org_admin' ? 'org_admin_assigned' : 'org_member_override',
    targetType: 'organization_member',
    targetId: user.userId,
    organizationId,
    organizationName: org.name,
    summary: wasExisting
      ? `${user.email} promovido/actualizado para ${targetRole} em ${org.name}.`
      : `${user.email} adicionado como ${targetRole} em ${org.name}.`,
    metadata: {
      email: user.email,
      role: targetRole,
      departmentId: effectiveDeptId,
      wasExisting,
      createdNewUserAccount: user.createdNewUserAccount,
    },
  });

  return getAdminOrganizationStructure(actor, organizationId);
}

export async function toggleAdminOrgMemberStatus(
  actor: UserProfile,
  organizationId: string,
  membershipId: string,
  isActive: boolean,
): Promise<AdminOrgStructureResponse> {
  assertGlobalAdmin(actor);

  const loaded = await loadAllOrganizationsForAdminInternal();
  const org = loaded.organizations.find((o) => o.id === organizationId);
  if (!org) {
    throw new ApiProblemError({
      status: 404,
      code: 'ORGANIZATION_NOT_FOUND',
      title: 'Organização não encontrada',
      detail: 'A organização solicitada não existe.',
    });
  }

  const now = new Date().toISOString();
  let targetUserId = membershipId;

  if (loaded.source === 'postgres' && isDatabaseReady()) {
    const res = await dbQuery<{ id: string; user_id: string }>(
      `UPDATE public.organization_members
          SET is_active = $3,
              updated_at = $4::timestamptz
        WHERE id = $1 AND organization_id = $2
      RETURNING id, user_id`,
      [membershipId, organizationId, isActive, now],
    );
    if (!res.rows[0]) {
      throw new ApiProblemError({
        status: 404,
        code: 'MEMBERSHIP_NOT_FOUND',
        title: 'Membro não encontrado',
        detail: 'O vínculo solicitado não pertence a esta organização.',
      });
    }
    targetUserId = res.rows[0].user_id;
  } else if (loaded.source === 'supabase_rest') {
    const patched = await supabaseRestPatchInternal<Record<string, unknown>>(
      `organization_members?id=eq.${encodeURIComponent(membershipId)}&organization_id=eq.${encodeURIComponent(organizationId)}`,
      { is_active: isActive, updated_at: now },
    );
    if (!patched || !patched[0]) {
      throw new ApiProblemError({
        status: 404,
        code: 'MEMBERSHIP_NOT_FOUND',
        title: 'Membro não encontrado',
        detail: 'O vínculo solicitado não pertence a esta organização.',
      });
    }
    targetUserId = String(patched[0].user_id ?? membershipId);
  } else {
    const mem = getInstitutionalMemoryDatasetInternal();
    const target = mem.members.find(
      (m) => m.id === membershipId && m.organizationId === organizationId,
    );
    if (!target) {
      throw new ApiProblemError({
        status: 404,
        code: 'MEMBERSHIP_NOT_FOUND',
        title: 'Membro não encontrado',
        detail: 'O vínculo solicitado não pertence a esta organização.',
      });
    }
    target.isActive = isActive;
    targetUserId = target.userId;
  }

  await recordAdminAuditLog(actor, {
    action: isActive ? 'org_member_reactivated' : 'org_member_revoked',
    targetType: 'organization_member',
    targetId: membershipId,
    organizationId,
    organizationName: org.name,
    summary: isActive
      ? `Acesso de membro (${targetUserId}) reactivado em ${org.name}.`
      : `Acesso de membro (${targetUserId}) revogado em ${org.name}.`,
    metadata: { membershipId, userId: targetUserId, isActive },
  });

  return getAdminOrganizationStructure(actor, organizationId);
}

// ----------------------------------------------------------------------------
// Block 4: Global Vouchers Cross-Organization View & Deactivation
// ----------------------------------------------------------------------------

function toGlobalVoucherRecord(params: {
  id: string;
  code: string;
  organizationId: string;
  organizationName: string;
  departmentId: string | null;
  departmentName: string | null;
  planTier: PlanTier;
  durationDays: VoucherDurationDays;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  isActive: boolean;
  createdAt: string;
}): AdminGlobalVoucherRecord {
  const expiresMs = new Date(params.expiresAt).getTime();
  const isExpired = Number.isFinite(expiresMs) ? expiresMs < Date.now() : false;
  return {
    ...params,
    isExpired,
  };
}

export async function listGlobalAdminVouchers(
  actor: UserProfile,
): Promise<AdminGlobalVouchersResponse> {
  assertGlobalAdmin(actor);

  const loaded = await loadAllOrganizationsForAdminInternal();
  const orgNameById = new Map(loaded.organizations.map((o) => [o.id, o.name]));
  const deptNameById = new Map<string, string>();
  let vouchers: AdminGlobalVoucherRecord[] = [];

  if (loaded.source === 'postgres' && isDatabaseReady()) {
    try {
      const [vRes, dRes] = await Promise.all([
        dbQuery<{
          id: string;
          organization_id: string;
          department_id: string | null;
          code: string;
          plan_tier: PlanTier;
          duration_days: number;
          max_uses: number;
          used_count: number;
          expires_at: string;
          is_active: boolean;
          created_at: string;
        }>(
          `SELECT id, organization_id, department_id, code, plan_tier, duration_days,
                  max_uses, used_count, expires_at, is_active, created_at
             FROM public.institutional_vouchers
            ORDER BY created_at DESC
            LIMIT 500`,
        ),
        dbQuery<{ id: string; name: string }>('SELECT id, name FROM public.departments'),
      ]);
      for (const d of dRes.rows) deptNameById.set(d.id, d.name);

      vouchers = vRes.rows.map((v) =>
        toGlobalVoucherRecord({
          id: v.id,
          code: v.code,
          organizationId: v.organization_id,
          organizationName: orgNameById.get(v.organization_id) ?? 'Organização',
          departmentId: v.department_id,
          departmentName: v.department_id ? deptNameById.get(v.department_id) ?? null : null,
          planTier: v.plan_tier,
          durationDays: (Number(v.duration_days) as VoucherDurationDays) || 30,
          maxUses: Number(v.max_uses),
          usedCount: Number(v.used_count),
          expiresAt: new Date(v.expires_at).toISOString(),
          isActive: Boolean(v.is_active),
          createdAt: new Date(v.created_at).toISOString(),
        }),
      );
    } catch {
      vouchers = [];
    }
  } else if (loaded.source === 'supabase_rest') {
    const [vRows, dRows] = await Promise.all([
      supabaseRestGetInternal<Record<string, unknown>>(
        'institutional_vouchers?order=created_at.desc&limit=500',
      ),
      supabaseRestGetInternal<Record<string, unknown>>('departments?select=id,name'),
    ]);
    for (const d of dRows ?? []) deptNameById.set(String(d.id), String(d.name ?? ''));
    vouchers = (vRows ?? []).map((v) =>
      toGlobalVoucherRecord({
        id: String(v.id),
        code: String(v.code),
        organizationId: String(v.organization_id),
        organizationName: orgNameById.get(String(v.organization_id)) ?? 'Organização',
        departmentId: v.department_id ? String(v.department_id) : null,
        departmentName: v.department_id ? deptNameById.get(String(v.department_id)) ?? null : null,
        planTier: (v.plan_tier as PlanTier) || 'academic',
        durationDays: (Number(v.duration_days ?? 30) as VoucherDurationDays) || 30,
        maxUses: Number(v.max_uses ?? 1),
        usedCount: Number(v.used_count ?? 0),
        expiresAt: new Date(String(v.expires_at)).toISOString(),
        isActive: Boolean(v.is_active ?? true),
        createdAt: v.created_at ? new Date(String(v.created_at)).toISOString() : new Date().toISOString(),
      }),
    );
  } else {
    const mem = getInstitutionalMemoryDatasetInternal();
    for (const d of mem.departments) deptNameById.set(d.id, d.name);
    vouchers = getMemoryVouchersInternal().map((v) =>
      toGlobalVoucherRecord({
        id: v.id,
        code: v.code,
        organizationId: v.organizationId,
        organizationName: orgNameById.get(v.organizationId) ?? 'Organização',
        departmentId: v.departmentId,
        departmentName: v.departmentId ? deptNameById.get(v.departmentId) ?? null : null,
        planTier: v.planTier,
        durationDays: v.durationDays,
        maxUses: v.maxUses,
        usedCount: v.usedCount,
        expiresAt: v.expiresAt,
        isActive: v.isActive,
        createdAt: v.createdAt,
      }),
    );
  }

  return {
    vouchers,
    summary: {
      totalVouchers: vouchers.length,
      activeVouchers: vouchers.filter((v) => v.isActive && !v.isExpired && v.usedCount < v.maxUses).length,
      totalRedemptions: vouchers.reduce((acc, v) => acc + v.usedCount, 0),
      totalCapacity: vouchers.reduce((acc, v) => acc + v.maxUses, 0),
    },
    generatedAt: new Date().toISOString(),
  };
}

export async function deactivateGlobalAdminVoucher(
  actor: UserProfile,
  voucherId: string,
): Promise<AdminGlobalVoucherRecord> {
  assertGlobalAdmin(actor);

  const currentList = await listGlobalAdminVouchers(actor);
  const existing = currentList.vouchers.find((v) => v.id === voucherId);
  if (!existing) {
    throw new ApiProblemError({
      status: 404,
      code: 'VOUCHER_NOT_FOUND',
      title: 'Voucher não encontrado',
      detail: 'O voucher solicitado não existe.',
    });
  }

  const loaded = await loadAllOrganizationsForAdminInternal();

  if (loaded.source === 'postgres' && isDatabaseReady()) {
    await dbQuery(
      'UPDATE public.institutional_vouchers SET is_active = FALSE WHERE id = $1',
      [voucherId],
    );
  } else if (loaded.source === 'supabase_rest') {
    const patched = await supabaseRestPatchInternal(
      `institutional_vouchers?id=eq.${encodeURIComponent(voucherId)}`,
      { is_active: false },
    );
    if (!patched) {
      throw new ApiProblemError({
        status: 500,
        code: 'VOUCHER_DEACTIVATE_FAILED',
        title: 'Falha ao desactivar voucher',
        detail: 'Não foi possível desactivar o lote no Supabase.',
      });
    }
  } else {
    const target = getMemoryVouchersInternal().find((v) => v.id === voucherId);
    if (target) {
      target.isActive = false;
    }
  }

  await recordAdminAuditLog(actor, {
    action: 'voucher_deactivated',
    targetType: 'voucher',
    targetId: voucherId,
    organizationId: existing.organizationId,
    organizationName: existing.organizationName,
    summary: `Lote/Voucher ${existing.code} desactivado (${existing.usedCount}/${existing.maxUses} resgates utilizados).`,
    metadata: {
      code: existing.code,
      planTier: existing.planTier,
      durationDays: existing.durationDays,
      usedCount: existing.usedCount,
      maxUses: existing.maxUses,
    },
  });

  return {
    ...existing,
    isActive: false,
  };
}

// ----------------------------------------------------------------------------
// Block 5: B2B Health KPIs, 30-day API/Usage Consumption & Audit Feed
// ----------------------------------------------------------------------------

export async function getAdminB2bHealth(
  actor: UserProfile,
  scope: AdminAccountScope = 'real',
): Promise<AdminB2bHealthResponse> {
  assertGlobalAdmin(actor);

  const loaded = await loadAllOrganizationsForAdminInternal();
  const scopedOrganizations = loaded.organizations.filter((org) =>
    matchesAdminOrgScope({ id: org.id, name: org.name, slug: org.slug, isDemo: org.isDemo }, scope),
  );
  const scopedOrgIds = new Set(scopedOrganizations.map((o) => o.id));
  const cutoffIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const cutoffMs = Date.now() - 30 * 24 * 60 * 60 * 1000;

  let totalActiveOrganizations = 0;
  let pausedOrganizationsCount = 0;
  let pilotOrganizationsCount = 0;
  let pilotExpiringSoonCount = 0;
  let pilotExpiredCount = 0;
  let totalActiveB2bUsers = 0;

  for (const org of scopedOrganizations) {
    if (org.isActive) {
      totalActiveOrganizations += 1;
      totalActiveB2bUsers += loaded.activeSeatsByOrg.get(org.id) ?? 0;
    } else {
      pausedOrganizationsCount += 1;
    }

    if (org.planTier === 'pilot' && org.isActive) {
      pilotOrganizationsCount += 1;
      const pilot = computePilotStateInternal(org);
      if (pilot.isPilotExpired) {
        pilotExpiredCount += 1;
      } else if (pilot.pilotDaysRemaining !== null && pilot.pilotDaysRemaining <= 7) {
        pilotExpiringSoonCount += 1;
      }
    }
  }

  let missionsCreatedLast30d = 0;
  let tutorQuestionsLast30d = 0;
  let thesisAuditsLast30d = 0;

  if (loaded.source === 'postgres' && isDatabaseReady()) {
    const orgIdList = Array.from(scopedOrgIds);
    if (orgIdList.length > 0) {
      const [mRes, qRes, tRes] = await Promise.all([
        dbQuery<{ cnt: string }>(
          'SELECT COUNT(*)::text AS cnt FROM public.missions WHERE organization_id = ANY($2::uuid[]) AND created_at >= $1::timestamptz',
          [cutoffIso, orgIdList],
        ).catch(() => ({ rows: [{ cnt: '0' }] })),
        dbQuery<{ cnt: string }>(
          "SELECT COUNT(*)::text AS cnt FROM public.department_learning_events WHERE organization_id = ANY($2::uuid[]) AND event_type = 'question' AND created_at >= $1::timestamptz",
          [cutoffIso, orgIdList],
        ).catch(() => ({ rows: [{ cnt: '0' }] })),
        dbQuery<{ cnt: string }>(
          'SELECT COUNT(*)::text AS cnt FROM public.thesis_audits WHERE organization_id = ANY($2::uuid[]) AND created_at >= $1::timestamptz',
          [cutoffIso, orgIdList],
        ).catch(() => ({ rows: [{ cnt: '0' }] })),
      ]);

      missionsCreatedLast30d = Number(mRes.rows[0]?.cnt ?? 0);
      tutorQuestionsLast30d = Number(qRes.rows[0]?.cnt ?? 0);
      thesisAuditsLast30d = Number(tRes.rows[0]?.cnt ?? 0);
    }
  } else if (loaded.source === 'supabase_rest') {
    const encodedCutoff = encodeURIComponent(cutoffIso);
    const [mRows, qRows, tRows] = await Promise.all([
      supabaseRestGetInternal<Record<string, unknown>>(
        `missions?created_at=gte.${encodedCutoff}&select=id,organization_id`,
      ),
      supabaseRestGetInternal<Record<string, unknown>>(
        `department_learning_events?event_type=eq.question&created_at=gte.${encodedCutoff}&select=id,organization_id`,
      ),
      supabaseRestGetInternal<Record<string, unknown>>(
        `thesis_audits?created_at=gte.${encodedCutoff}&select=id,organization_id`,
      ),
    ]);
    missionsCreatedLast30d = (mRows ?? []).filter((r) => scopedOrgIds.has(String(r.organization_id))).length;
    tutorQuestionsLast30d = (qRows ?? []).filter((r) => scopedOrgIds.has(String(r.organization_id))).length;
    thesisAuditsLast30d = (tRows ?? []).filter((r) => scopedOrgIds.has(String(r.organization_id))).length;
  } else {
    const mem = getInstitutionalMemoryDatasetInternal();
    missionsCreatedLast30d = mem.missions.filter(
      (m) => scopedOrgIds.has(m.organizationId) && new Date(m.createdAt).getTime() >= cutoffMs,
    ).length;
    tutorQuestionsLast30d = mem.events.filter(
      (e) =>
        scopedOrgIds.has(e.organizationId) &&
        e.eventType === 'question' &&
        new Date(e.createdAt).getTime() >= cutoffMs,
    ).length;
    thesisAuditsLast30d = getMemoryThesisAuditsInternal().filter(
      (a) => scopedOrgIds.has(a.organizationId) && new Date(a.createdAt).getTime() >= cutoffMs,
    ).length;
  }

  const auditLogs = await listAdminAuditLogs(30);

  return {
    kpis: {
      totalActiveOrganizations,
      totalOrganizations: scopedOrganizations.length,
      pilotOrganizationsCount,
      pilotExpiringSoonCount,
      pilotExpiredCount,
      pausedOrganizationsCount,
      totalActiveB2bUsers,
      missionsCreatedLast30d,
      tutorQuestionsLast30d,
      thesisAuditsLast30d,
    },
    auditLogs,
    generatedAt: new Date().toISOString(),
  };
}
