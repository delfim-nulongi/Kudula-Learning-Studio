/**
 * Kudula Learning Studio — Admin Console Service
 *
 * Strictly parameterized PostgreSQL queries against real tables:
 * - public.users
 * - public.user_subscriptions
 * - public.payment_proofs
 * - public.documents
 * - public.studio_sessions
 * - public.billing_usage_events
 * - public.learning_telemetry_events (and optional public.learning_telemetry if present)
 * - public.lesson_progress
 * - public.courses / public.course_lessons
 */
import type {
  AdminDisciplineStat,
  AdminOverviewMetrics,
  AdminPlanBreakdownItem,
  AdminTelemetryEventRow,
  AdminTelemetryOverview,
  AdminUserRecord,
  AdminUsersListResponse,
  MonetizationPlanId,
  PaidMonetizationPlanId,
  UserBillingStatus,
  UserProfile,
  UserRole,
} from '../../src/types/contracts.ts';
import { dbQuery, isDatabaseReady, withDbTransaction } from '../db/postgres.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { structuredLogger } from './logger.ts';
import { foundationStore } from '../repositories/store.ts';
import { PLAN_RULES, syncMemorySubscription } from './monetizationService.ts';

const TEST_EMAIL_DOMAIN = '@kudula.ao';

const PLAN_LABELS: Record<MonetizationPlanId, string> = {
  free: 'Gratuito (Free)',
  exam_pass_7d: 'Passe Rápido de Exame — 7 Dias',
  essential: 'Plano Essencial',
  pro: 'Plano Pro',
  premium: 'Plano Premium',
};

const ALLOWED_ADMIN_ROLES: readonly UserRole[] = ['student', 'teacher', 'researcher', 'admin'];

function isTestEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase().endsWith(TEST_EMAIL_DOMAIN));
}

function normalizePlanCode(value: string | null | undefined): MonetizationPlanId {
  if (
    value === 'exam_pass_7d' ||
    value === 'essential' ||
    value === 'pro' ||
    value === 'premium'
  ) {
    return value;
  }
  return 'free';
}

function normalizePlanStatus(value: string | null | undefined): UserBillingStatus {
  if (
    value === 'pending_verification' ||
    value === 'active' ||
    value === 'expired' ||
    value === 'rejected'
  ) {
    return value;
  }
  return 'free';
}

function normalizeRole(value: string | null | undefined): UserRole {
  if (
    value === 'student' ||
    value === 'teacher' ||
    value === 'educator' ||
    value === 'researcher' ||
    value === 'admin'
  ) {
    return value;
  }
  return 'student';
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function toInt(value: number | string | null | undefined): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function toNullableFloat(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 10) / 10 : null;
}

/**
 * Neutralizes CSV formula injection (=, +, -, @, tab, CR) and applies RFC-4180 quoting.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Tab 1 — Real-time pitch metrics from PostgreSQL.
 */
export async function getAdminOverviewMetrics(
  includeTestAccounts: boolean,
): Promise<AdminOverviewMetrics> {
  const nowIso = new Date().toISOString();

  if (isDatabaseReady()) {
    const [
      userCountsRes,
      docsCountRes,
      examEventsRes,
      sessionsCountRes,
      telemetryCountRes,
      revenueRes,
      activeSubsRes,
      pendingProofsRes,
      planBreakdownRes,
      dailySignupsRes,
    ] = await Promise.all([
      dbQuery<{
        total_users: string;
        real_users: string;
        test_users: string;
        new_last_7d: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE $1::boolean OR LOWER(email) NOT LIKE '%@kudula.ao') AS total_users,
           COUNT(*) FILTER (WHERE LOWER(email) NOT LIKE '%@kudula.ao') AS real_users,
           COUNT(*) FILTER (WHERE LOWER(email) LIKE '%@kudula.ao') AS test_users,
           COUNT(*) FILTER (
             WHERE created_at >= NOW() - INTERVAL '7 days'
               AND ($1::boolean OR LOWER(email) NOT LIKE '%@kudula.ao')
           ) AS new_last_7d
         FROM public.users`,
        [includeTestAccounts],
      ),
      dbQuery<{ total_docs: string }>(
        `SELECT COUNT(*) AS total_docs
         FROM public.documents d
         JOIN public.users u ON u.id = d.owner_id
         WHERE $1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao'`,
        [includeTestAccounts],
      ),
      dbQuery<{ exam_generations: string }>(
        `SELECT COUNT(*) AS exam_generations
         FROM public.billing_usage_events e
         JOIN public.users u ON u.id = e.user_id
         WHERE e.event_kind IN ('exam_solve', 'exam_material')
           AND ($1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao')`,
        [includeTestAccounts],
      ),
      dbQuery<{ sessions_count: string }>(
        `SELECT COUNT(*) AS sessions_count
         FROM public.studio_sessions s
         JOIN public.users u ON u.id = s.owner_id
         WHERE $1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao'`,
        [includeTestAccounts],
      ),
      dbQuery<{ telemetry_count: string }>(
        `SELECT COUNT(*) AS telemetry_count
         FROM public.learning_telemetry_events t
         JOIN public.users u ON u.id = t.user_id
         WHERE $1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao'`,
        [includeTestAccounts],
      ),
      dbQuery<{ confirmed_revenue_kz: string }>(
        `SELECT COALESCE(SUM(p.amount_kz), 0) AS confirmed_revenue_kz
         FROM public.payment_proofs p
         JOIN public.users u ON u.id = p.user_id
         WHERE p.status = 'approved'
           AND ($1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao')`,
        [includeTestAccounts],
      ),
      dbQuery<{ active_subs: string }>(
        `SELECT COUNT(*) AS active_subs
         FROM public.user_subscriptions s
         JOIN public.users u ON u.id = s.user_id
         WHERE s.status = 'active'
           AND s.plan_code <> 'free'
           AND (s.expires_at IS NULL OR s.expires_at > NOW())
           AND ($1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao')`,
        [includeTestAccounts],
      ),
      dbQuery<{ pending_proofs: string }>(
        `SELECT COUNT(*) AS pending_proofs
         FROM public.payment_proofs p
         JOIN public.users u ON u.id = p.user_id
         WHERE p.status = 'pending_verification'
           AND ($1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao')`,
        [includeTestAccounts],
      ),
      dbQuery<{ plan_code: string; active_count: string; revenue_kz: string }>(
        `SELECT
           plans.plan_code,
           COALESCE(sub_counts.active_count, 0) AS active_count,
           COALESCE(proof_rev.revenue_kz, 0) AS revenue_kz
         FROM (
           VALUES ('exam_pass_7d'), ('essential'), ('pro'), ('premium')
         ) AS plans(plan_code)
         LEFT JOIN (
           SELECT s.plan_code, COUNT(*) AS active_count
           FROM public.user_subscriptions s
           JOIN public.users u ON u.id = s.user_id
           WHERE s.status = 'active'
             AND (s.expires_at IS NULL OR s.expires_at > NOW())
             AND ($1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao')
           GROUP BY s.plan_code
         ) sub_counts ON sub_counts.plan_code = plans.plan_code
         LEFT JOIN (
           SELECT p.plan_id AS plan_code, SUM(p.amount_kz) AS revenue_kz
           FROM public.payment_proofs p
           JOIN public.users u ON u.id = p.user_id
           WHERE p.status = 'approved'
             AND ($1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao')
           GROUP BY p.plan_id
         ) proof_rev ON proof_rev.plan_code = plans.plan_code`,
        [includeTestAccounts],
      ),
      dbQuery<{ signup_day: string; count: string }>(
        `SELECT
           TO_CHAR(gs.day, 'YYYY-MM-DD') AS signup_day,
           COUNT(u.id) AS count
         FROM generate_series(
           DATE_TRUNC('day', NOW() - INTERVAL '6 days'),
           DATE_TRUNC('day', NOW()),
           INTERVAL '1 day'
         ) AS gs(day)
         LEFT JOIN public.users u
           ON DATE_TRUNC('day', u.created_at) = gs.day
          AND ($1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao')
         GROUP BY gs.day
         ORDER BY gs.day ASC`,
        [includeTestAccounts],
      ),
    ]);

    const uc = userCountsRes.rows[0];
    const planBreakdown: AdminPlanBreakdownItem[] = planBreakdownRes.rows.map((row) => {
      const code = normalizePlanCode(row.plan_code);
      return {
        planCode: code,
        planName: PLAN_LABELS[code],
        activeCount: toInt(row.active_count),
        revenueKz: toInt(row.revenue_kz),
      };
    });

    return {
      includeTestAccounts,
      totalUsers: toInt(uc?.total_users),
      realUsersCount: toInt(uc?.real_users),
      testUsersCount: toInt(uc?.test_users),
      newUsersLast7Days: toInt(uc?.new_last_7d),
      totalDocuments: toInt(docsCountRes.rows[0]?.total_docs),
      examModeGenerations: toInt(examEventsRes.rows[0]?.exam_generations),
      studioSessionsCount: toInt(sessionsCountRes.rows[0]?.sessions_count),
      telemetryEventsCount: toInt(telemetryCountRes.rows[0]?.telemetry_count),
      confirmedRevenueKz: toInt(revenueRes.rows[0]?.confirmed_revenue_kz),
      activeSubscriptionsCount: toInt(activeSubsRes.rows[0]?.active_subs),
      pendingProofsCount: toInt(pendingProofsRes.rows[0]?.pending_proofs),
      planBreakdown,
      dailySignups7d: dailySignupsRes.rows.map((r) => ({
        date: r.signup_day,
        count: toInt(r.count),
      })),
      generatedAt: nowIso,
    };
  }

  // Fallback for local/test environments without PostgreSQL
  const allUsers = foundationStore.userRepo.listAll();
  const realUsers = allUsers.filter((u) => !isTestEmail(u.email));
  const testUsers = allUsers.filter((u) => isTestEmail(u.email));
  const scopedUsers = includeTestAccounts ? allUsers : realUsers;
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const newLast7d = scopedUsers.filter((u) => Date.parse(u.createdAt) >= sevenDaysAgo).length;

  let totalDocs = 0;
  for (const u of scopedUsers) {
    totalDocs += foundationStore.documentRepo.listByOwner(u.id).length;
  }

  return {
    includeTestAccounts,
    totalUsers: scopedUsers.length,
    realUsersCount: realUsers.length,
    testUsersCount: testUsers.length,
    newUsersLast7Days: newLast7d,
    totalDocuments: totalDocs,
    examModeGenerations: 0,
    studioSessionsCount: 0,
    telemetryEventsCount: 0,
    confirmedRevenueKz: 0,
    activeSubscriptionsCount: 0,
    pendingProofsCount: 0,
    planBreakdown: (['exam_pass_7d', 'essential', 'pro', 'premium'] as MonetizationPlanId[]).map(
      (code) => ({
        planCode: code,
        planName: PLAN_LABELS[code],
        activeCount: 0,
        revenueKz: 0,
      }),
    ),
    dailySignups7d: [],
    generatedAt: nowIso,
  };
}

/**
 * Tab 3 — Searchable user directory with roles and active subscriptions.
 */
export async function listAdminUsers(params: {
  search?: string;
  role?: string;
  includeTestAccounts: boolean;
  limit?: number;
  offset?: number;
}): Promise<AdminUsersListResponse> {
  const search = params.search?.trim() || '';
  const roleFilter =
    params.role && params.role !== 'all' && ['student', 'teacher', 'educator', 'researcher', 'admin'].includes(params.role)
      ? params.role
      : null;
  const limit = Math.min(Math.max(params.limit ?? 100, 1), 250);
  const offset = Math.max(params.offset ?? 0, 0);

  if (isDatabaseReady()) {
    const searchLike = search ? `%${search}%` : '';

    const [countRes, rowsRes] = await Promise.all([
      dbQuery<{ total: string }>(
        `SELECT COUNT(*) AS total
         FROM public.users u
         WHERE ($1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao')
           AND ($2::text IS NULL OR u.role = $2)
           AND (
             $3::text = ''
             OR u.name ILIKE $3
             OR u.email ILIKE $3
             OR COALESCE(u.phone, '') ILIKE $3
           )`,
        [params.includeTestAccounts, roleFilter, searchLike],
      ),
      dbQuery<{
        id: string;
        name: string;
        email: string;
        phone: string | null;
        role: string;
        institution: string;
        created_at: Date | string;
        plan_code: string | null;
        plan_status: string | null;
        plan_started_at: Date | string | null;
        plan_expires_at: Date | string | null;
        sub_source: string | null;
        documents_count: string;
      }>(
        `SELECT
           u.id,
           u.name,
           u.email,
           u.phone,
           u.role,
           u.institution,
           u.created_at,
           COALESCE(s.plan_code, u.plan_code, 'free') AS plan_code,
           COALESCE(s.status, u.plan_status, 'free') AS plan_status,
           COALESCE(s.started_at, u.plan_started_at) AS plan_started_at,
           COALESCE(s.expires_at, u.plan_expires_at) AS plan_expires_at,
           s.source AS sub_source,
           (SELECT COUNT(*) FROM public.documents d WHERE d.owner_id = u.id) AS documents_count
         FROM public.users u
         LEFT JOIN public.user_subscriptions s ON s.user_id = u.id
         WHERE ($1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao')
           AND ($2::text IS NULL OR u.role = $2)
           AND (
             $3::text = ''
             OR u.name ILIKE $3
             OR u.email ILIKE $3
             OR COALESCE(u.phone, '') ILIKE $3
           )
         ORDER BY u.created_at DESC
         LIMIT $4 OFFSET $5`,
        [params.includeTestAccounts, roleFilter, searchLike, limit, offset],
      ),
    ]);

    const nowMs = Date.now();
    const items: AdminUserRecord[] = rowsRes.rows.map((row) => {
      const planCode = normalizePlanCode(row.plan_code);
      let planStatus = normalizePlanStatus(row.plan_status);
      const expiresAt = toIso(row.plan_expires_at);
      if (
        (planStatus === 'active' || planStatus === 'pending_verification') &&
        expiresAt &&
        Date.parse(expiresAt) <= nowMs
      ) {
        planStatus = 'expired';
      }

      return {
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        role: normalizeRole(row.role),
        institution: row.institution,
        createdAt: toIso(row.created_at) ?? new Date().toISOString(),
        planCode,
        planName: PLAN_LABELS[planCode],
        planStatus,
        planStartedAt: toIso(row.plan_started_at),
        planExpiresAt: expiresAt,
        subscriptionSource: row.sub_source,
        documentsCount: toInt(row.documents_count),
        isTestAccount: isTestEmail(row.email),
      };
    });

    return {
      items,
      total: toInt(countRes.rows[0]?.total),
      includeTestAccounts: params.includeTestAccounts,
    };
  }

  // Memory fallback
  const searchLower = search.toLowerCase();
  const filtered = foundationStore.userRepo
    .listAll()
    .filter((u) => params.includeTestAccounts || !isTestEmail(u.email))
    .filter((u) => !roleFilter || u.role === roleFilter)
    .filter((u) => {
      if (!searchLower) return true;
      return (
        u.name.toLowerCase().includes(searchLower) ||
        u.email.toLowerCase().includes(searchLower) ||
        (u.phone ?? '').toLowerCase().includes(searchLower)
      );
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const sliced = filtered.slice(offset, offset + limit);
  return {
    items: sliced.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone ?? null,
      role: u.role,
      institution: u.institution,
      createdAt: u.createdAt,
      planCode: 'free',
      planName: PLAN_LABELS.free,
      planStatus: 'free',
      planStartedAt: null,
      planExpiresAt: null,
      subscriptionSource: null,
      documentsCount: foundationStore.documentRepo.listByOwner(u.id).length,
      isTestAccount: isTestEmail(u.email),
    })),
    total: filtered.length,
    includeTestAccounts: params.includeTestAccounts,
  };
}

/**
 * Tab 3 — Update user role safely (blocks admin self-demotion).
 */
export async function updateAdminUserRole(params: {
  targetUserId: string;
  nextRole: UserRole;
  adminUser: UserProfile;
}): Promise<AdminUserRecord> {
  if (!ALLOWED_ADMIN_ROLES.includes(params.nextRole)) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_ROLE',
      title: 'Perfil inválido',
      detail: 'Escolha um perfil válido: student, teacher, researcher ou admin.',
    });
  }

  if (params.targetUserId === params.adminUser.id && params.nextRole !== 'admin') {
    throw new ApiProblemError({
      status: 400,
      code: 'CANNOT_DEMOTE_SELF',
      title: 'Operação bloqueada por segurança',
      detail: 'Não é permitido remover os próprios privilégios de administrador nesta sessão.',
    });
  }

  const isNextAdmin = params.nextRole === 'admin';

  if (isDatabaseReady()) {
    const res = await dbQuery<{
      id: string;
      name: string;
      email: string;
      phone: string | null;
      role: string;
      institution: string;
      created_at: Date | string;
    }>(
      `UPDATE public.users
       SET role = $2,
           is_admin = $3,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, email, phone, role, institution, created_at`,
      [params.targetUserId, params.nextRole, isNextAdmin],
    );

    if (!res.rows[0]) {
      throw new ApiProblemError({
        status: 404,
        code: 'USER_NOT_FOUND',
        title: 'Utilizador não encontrado',
        detail: 'Não foi possível localizar o utilizador solicitado.',
      });
    }
  }

  // Keep in-memory session user cache synchronized
  foundationStore.userRepo.updateRole(params.targetUserId, params.nextRole);

  structuredLogger.info('admin.user.role_updated', {
    userId: params.adminUser.id,
    meta: { targetUserId: params.targetUserId, nextRole: params.nextRole },
  });

  const refreshed = await listAdminUsers({
    includeTestAccounts: true,
    limit: 1,
    search: foundationStore.userRepo.findById(params.targetUserId)?.email ?? '',
  });
  const exact = refreshed.items.find((u) => u.id === params.targetUserId);
  if (exact) return exact;

  const fallback = foundationStore.userRepo.findById(params.targetUserId);
  if (!fallback) {
    throw new ApiProblemError({
      status: 404,
      code: 'USER_NOT_FOUND',
      title: 'Utilizador não encontrado',
      detail: 'Não foi possível localizar o utilizador actualizado.',
    });
  }
  return {
    id: fallback.id,
    name: fallback.name,
    email: fallback.email,
    phone: fallback.phone ?? null,
    role: fallback.role,
    institution: fallback.institution,
    createdAt: fallback.createdAt,
    planCode: 'free',
    planName: PLAN_LABELS.free,
    planStatus: 'free',
    planStartedAt: null,
    planExpiresAt: null,
    subscriptionSource: null,
    documentsCount: foundationStore.documentRepo.listByOwner(fallback.id).length,
    isTestAccount: isTestEmail(fallback.email),
  };
}

/**
 * Tab 3 — Manually grant or extend a complimentary subscription (+7 days or +30 days)
 * for ambassadors, teachers, and strategic testers.
 */
export async function grantAdminUserSubscription(params: {
  targetUserId: string;
  days: 7 | 30;
  planCode?: PaidMonetizationPlanId;
  note?: string;
  adminUser: UserProfile;
}): Promise<AdminUserRecord> {
  const planCode: PaidMonetizationPlanId =
    params.planCode ?? (params.days === 7 ? 'exam_pass_7d' : 'pro');
  if (!PLAN_RULES[planCode]) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_PLAN_CODE',
      title: 'Plano inválido',
      detail: 'O plano seleccionado não é suportado para atribuição manual.',
    });
  }

  const now = new Date();
  const startedAtIso = now.toISOString();
  const grantMs = params.days * 24 * 60 * 60 * 1000;
  const cleanNote =
    params.note?.trim().slice(0, 240) ||
    `Oferta manual (${params.days} dias) atribuída pelo Admin Console.`;

  let finalExpiresAtIso = new Date(now.getTime() + grantMs).toISOString();

  if (isDatabaseReady()) {
    await withDbTransaction(async (client) => {
      const userRes = await client.query<{
        id: string;
        plan_status: string | null;
        plan_expires_at: Date | string | null;
      }>(
        `SELECT id, plan_status, plan_expires_at
         FROM public.users
         WHERE id = $1
         FOR UPDATE`,
        [params.targetUserId],
      );
      const userRow = userRes.rows[0];
      if (!userRow) {
        throw new ApiProblemError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Utilizador não encontrado',
          detail: 'Não foi possível localizar o utilizador para estender a subscrição.',
        });
      }

      const existingExpiresMs = userRow.plan_expires_at
        ? Date.parse(toIso(userRow.plan_expires_at) || '')
        : NaN;
      const baseMs =
        userRow.plan_status === 'active' && Number.isFinite(existingExpiresMs) && existingExpiresMs > now.getTime()
          ? existingExpiresMs
          : now.getTime();
      finalExpiresAtIso = new Date(baseMs + grantMs).toISOString();

      await client.query(
        `UPDATE public.users
         SET plan_code = $2,
             plan_status = 'active',
             plan_started_at = $3,
             plan_expires_at = $4,
             updated_at = NOW()
         WHERE id = $1`,
        [params.targetUserId, planCode, startedAtIso, finalExpiresAtIso],
      );

      await client.query(
        `INSERT INTO public.user_subscriptions (
           id, user_id, plan_code, status, source, amount_kz,
           payment_proof_id, granted_by, grant_note, started_at, expires_at, created_at, updated_at
         ) VALUES ($1, $2, $3, 'active', 'admin_grant', 0, NULL, $4, $5, $6, $7, NOW(), NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           plan_code = EXCLUDED.plan_code,
           status = 'active',
           source = 'admin_grant',
           granted_by = EXCLUDED.granted_by,
           grant_note = EXCLUDED.grant_note,
           started_at = EXCLUDED.started_at,
           expires_at = EXCLUDED.expires_at,
           updated_at = NOW()`,
        [
          `sub_${params.targetUserId}`,
          params.targetUserId,
          planCode,
          params.adminUser.id,
          cleanNote,
          startedAtIso,
          finalExpiresAtIso,
        ],
      );
    });
  } else {
    const existingUser = foundationStore.userRepo.findById(params.targetUserId);
    if (!existingUser) {
      throw new ApiProblemError({
        status: 404,
        code: 'USER_NOT_FOUND',
        title: 'Utilizador não encontrado',
        detail: 'Não foi possível localizar o utilizador para estender a subscrição.',
      });
    }
  }

  syncMemorySubscription({
    userId: params.targetUserId,
    planCode,
    planStatus: 'active',
    planStartedAt: startedAtIso,
    planExpiresAt: finalExpiresAtIso,
  });

  structuredLogger.info('admin.user.subscription_granted', {
    userId: params.adminUser.id,
    meta: {
      targetUserId: params.targetUserId,
      days: params.days,
      planCode,
      expiresAt: finalExpiresAtIso,
    },
  });

  const refreshed = await listAdminUsers({
    includeTestAccounts: true,
    limit: 5,
    search: foundationStore.userRepo.findById(params.targetUserId)?.email ?? '',
  });
  const exact = refreshed.items.find((u) => u.id === params.targetUserId);
  if (exact) return exact;

  const fallback = foundationStore.userRepo.findById(params.targetUserId)!;
  return {
    id: fallback.id,
    name: fallback.name,
    email: fallback.email,
    phone: fallback.phone ?? null,
    role: fallback.role,
    institution: fallback.institution,
    createdAt: fallback.createdAt,
    planCode,
    planName: PLAN_LABELS[planCode],
    planStatus: 'active',
    planStartedAt: startedAtIso,
    planExpiresAt: finalExpiresAtIso,
    subscriptionSource: 'admin_grant',
    documentsCount: foundationStore.documentRepo.listByOwner(fallback.id).length,
    isTestAccount: isTestEmail(fallback.email),
  };
}

/**
 * Tab 4 — Academic Telemetry (learning_telemetry_events, lesson_progress, top disciplines & topics).
 */
export async function getAdminAcademicTelemetry(
  includeTestAccounts: boolean,
): Promise<AdminTelemetryOverview> {
  const nowIso = new Date().toISOString();

  if (isDatabaseReady()) {
    const [
      telemetrySummaryRes,
      lessonSummaryRes,
      topDisciplinesRes,
      topTopicsRes,
      eventBreakdownRes,
      recentEventsRes,
    ] = await Promise.all([
      dbQuery<{ total_events: string }>(
        `SELECT COUNT(*) AS total_events
         FROM public.learning_telemetry_events t
         JOIN public.users u ON u.id = t.user_id
         WHERE $1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao'`,
        [includeTestAccounts],
      ),
      dbQuery<{
        total_lessons: string;
        completed_lessons: string;
        avg_quiz_score: string | null;
      }>(
        `SELECT
           COUNT(*) AS total_lessons,
           COUNT(*) FILTER (WHERE lp.completed = TRUE) AS completed_lessons,
           AVG(lp.best_quiz_score) FILTER (WHERE lp.best_quiz_score IS NOT NULL) AS avg_quiz_score
         FROM public.lesson_progress lp
         JOIN public.users u ON u.id = lp.user_id
         WHERE $1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao'`,
        [includeTestAccounts],
      ),
      dbQuery<{ discipline: string; doc_count: string }>(
        `SELECT
           COALESCE(NULLIF(TRIM(d.discipline), ''), 'Sem disciplina') AS discipline,
           COUNT(*) AS doc_count
         FROM public.documents d
         JOIN public.users u ON u.id = d.owner_id
         WHERE $1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao'
         GROUP BY 1
         ORDER BY doc_count DESC, discipline ASC
         LIMIT 8`,
        [includeTestAccounts],
      ),
      dbQuery<{ topic: string; course_count: string }>(
        `SELECT
           COALESCE(NULLIF(TRIM(c.topic), ''), c.title) AS topic,
           COUNT(*) AS course_count
         FROM public.courses c
         JOIN public.users u ON u.id = c.user_id
         WHERE $1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao'
         GROUP BY 1
         ORDER BY course_count DESC, topic ASC
         LIMIT 8`,
        [includeTestAccounts],
      ),
      dbQuery<{ event_type: string; event_count: string }>(
        `SELECT
           t.event_type,
           COUNT(*) AS event_count
         FROM public.learning_telemetry_events t
         JOIN public.users u ON u.id = t.user_id
         WHERE $1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao'
         GROUP BY t.event_type
         ORDER BY event_count DESC, t.event_type ASC
         LIMIT 10`,
        [includeTestAccounts],
      ),
      dbQuery<{
        id: string;
        user_id: string;
        user_name: string;
        user_email: string;
        event_type: string;
        course_title: string | null;
        lesson_title: string | null;
        score_percent: number | null;
        duration_seconds: number | null;
        created_at: Date | string;
      }>(
        `SELECT
           t.id,
           t.user_id,
           u.name AS user_name,
           u.email AS user_email,
           t.event_type,
           c.title AS course_title,
           cl.title AS lesson_title,
           t.score_percent,
           t.duration_seconds,
           t.created_at
         FROM public.learning_telemetry_events t
         JOIN public.users u ON u.id = t.user_id
         LEFT JOIN public.courses c ON c.id = t.course_id
         LEFT JOIN public.course_lessons cl ON cl.id = t.lesson_id
         WHERE $1::boolean OR LOWER(u.email) NOT LIKE '%@kudula.ao'
         ORDER BY t.created_at DESC
         LIMIT 50`,
        [includeTestAccounts],
      ),
    ]);

    const lessonSummary = lessonSummaryRes.rows[0];
    const topDisciplines: AdminDisciplineStat[] = topDisciplinesRes.rows.map((r) => ({
      label: r.discipline,
      category: 'discipline',
      count: toInt(r.doc_count),
    }));
    const topTopics: AdminDisciplineStat[] = topTopicsRes.rows.map((r) => ({
      label: r.topic,
      category: 'topic',
      count: toInt(r.course_count),
    }));
    const recentEvents: AdminTelemetryEventRow[] = recentEventsRes.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      userName: r.user_name,
      userEmail: r.user_email,
      eventType: r.event_type,
      courseTitle: r.course_title,
      lessonTitle: r.lesson_title,
      scorePercent: r.score_percent,
      durationSeconds: r.duration_seconds,
      createdAt: toIso(r.created_at) ?? nowIso,
    }));

    return {
      includeTestAccounts,
      totalEvents: toInt(telemetrySummaryRes.rows[0]?.total_events),
      totalLessonsTracked: toInt(lessonSummary?.total_lessons),
      completedLessonsCount: toInt(lessonSummary?.completed_lessons),
      averageQuizScore: toNullableFloat(lessonSummary?.avg_quiz_score),
      topDisciplines,
      topTopics,
      eventTypeBreakdown: eventBreakdownRes.rows.map((r) => ({
        eventType: r.event_type,
        count: toInt(r.event_count),
      })),
      recentEvents,
      generatedAt: nowIso,
    };
  }

  // Fallback when DB is not connected
  return {
    includeTestAccounts,
    totalEvents: 0,
    totalLessonsTracked: 0,
    completedLessonsCount: 0,
    averageQuizScore: null,
    topDisciplines: [],
    topTopics: [],
    eventTypeBreakdown: [],
    recentEvents: [],
    generatedAt: nowIso,
  };
}

/**
 * Tab 4 — Investor-ready CSV export (UTF-8 BOM + strict CSV formula-injection escaping).
 */
export async function buildAdminTelemetryCsv(includeTestAccounts: boolean): Promise<string> {
  const [overview, telemetry] = await Promise.all([
    getAdminOverviewMetrics(includeTestAccounts),
    getAdminAcademicTelemetry(includeTestAccounts),
  ]);

  const lines: string[] = [];
  const pushRow = (cells: Array<string | number | boolean | null | undefined>) => {
    lines.push(cells.map((c) => escapeCsvCell(c)).join(','));
  };

  pushRow(['Kudula Learning Studio — Relatório Executivo & Telemetria Académica']);
  pushRow(['Gerado em (UTC)', overview.generatedAt]);
  pushRow(['Âmbito de Contas', includeTestAccounts ? 'Todos os utilizadores (inclui @kudula.ao)' : 'Apenas utilizadores reais (exclui @kudula.ao)']);
  pushRow([]);

  pushRow(['RESUMO EXECUTIVO (PITCH)', 'VALOR']);
  pushRow(['Total de Utilizadores Registados', overview.totalUsers]);
  pushRow(['Novos Registos (Últimos 7 Dias)', overview.newUsersLast7Days]);
  pushRow(['Total de Documentos / Sebentas', overview.totalDocuments]);
  pushRow(['Gerações Modo Exame', overview.examModeGenerations]);
  pushRow(['Sessões Learning Studio', overview.studioSessionsCount]);
  pushRow(['Receita Total Confirmada (Kz)', overview.confirmedRevenueKz]);
  pushRow(['Subscrições Activas', overview.activeSubscriptionsCount]);
  pushRow(['Comprovativos Pendentes', overview.pendingProofsCount]);
  pushRow(['Eventos de Telemetria Académica', telemetry.totalEvents]);
  pushRow(['Lições Concluídas', telemetry.completedLessonsCount]);
  pushRow([
    'Média de Pontuação em Quizzes (%)',
    telemetry.averageQuizScore !== null ? telemetry.averageQuizScore : 'N/D',
  ]);
  pushRow([]);

  pushRow(['TOP DISCIPLINAS & TÓPICOS', 'CATEGORIA', 'QUANTIDADE']);
  for (const d of telemetry.topDisciplines) {
    pushRow([d.label, 'Disciplina (Documentos)', d.count]);
  }
  for (const t of telemetry.topTopics) {
    pushRow([t.label, 'Tópico (Cursos)', t.count]);
  }
  pushRow([]);

  pushRow([
    'EVENTOS RECENTES DE ESTUDO',
    'UTILIZADOR',
    'EMAIL',
    'TIPO DE EVENTO',
    'CURSO',
    'LIÇÃO',
    'PONTUAÇÃO (%)',
    'DURAÇÃO (S)',
    'DATA (UTC)',
  ]);
  for (const ev of telemetry.recentEvents) {
    pushRow([
      ev.id,
      ev.userName,
      ev.userEmail,
      ev.eventType,
      ev.courseTitle ?? '',
      ev.lessonTitle ?? '',
      ev.scorePercent ?? '',
      ev.durationSeconds ?? '',
      ev.createdAt,
    ]);
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
