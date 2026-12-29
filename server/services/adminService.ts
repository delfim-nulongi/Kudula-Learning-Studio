/**
 * Kudula Learning Studio — Admin Console Service
 *
 * Strictly parameterized PostgreSQL queries (and Supabase Service Role REST fallback
 * when `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are configured without a direct PG pool)
 * against the real tables:
 * - public.users (including member_number, role, plan_*)
 * - public.user_subscriptions
 * - public.payment_proofs
 * - public.documents
 * - public.studio_sessions
 * - public.billing_usage_events (column: event_type)
 * - public.learning_telemetry_events (columns: user_id, course_id, lesson_id, event_type, result, duration_ms, timestamp)
 * - public.lesson_progress (columns: owner_id, status, best_quiz_score_percent)
 * - public.courses (column: owner_id, topic, title) / public.course_lessons
 */
import crypto from 'node:crypto';
import type {
  AdminAccountScope,
  AdminDailySignupPoint,
  AdminDisciplineStat,
  AdminOverviewMetrics,
  AdminPlanBreakdownItem,
  AdminSubscriptionDuration,
  AdminSubscriptionPlanInput,
  AdminTelemetryEventRow,
  AdminTelemetryOverview,
  AdminUserRecord,
  AdminUsersListResponse,
  MonetizationPlanId,
  UserBillingStatus,
  UserProfile,
  UserRole,
} from '../../src/types/contracts.ts';
import { dbQuery, isDatabaseReady, withDbTransaction } from '../db/postgres.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { foundationStore } from '../repositories/store.ts';
import {
  buildDemoUserSqlCondition,
  buildUserScopeWhereClause,
  isDemoOrTestUser,
  matchesAdminUserScope,
} from './demoDataClassifier.ts';
import { structuredLogger } from './logger.ts';
import {
  getMemorySubscription,
  PLAN_RULES,
  planCodeToTier,
  syncMemorySubscription,
} from './monetizationService.ts';
import { getSupabaseServiceConfig, type SupabaseRestConfig } from './supabaseAccountPersistence.ts';

const PLAN_LABELS: Record<MonetizationPlanId, string> = {
  free: 'Plano Grátis (Free)',
  exam_pass_7d: 'Passe Modo Exame — 7 Dias',
  essential: 'Plano Base / Académico',
  pro: 'Plano Pro / Avançado',
  premium: 'Plano Premium / Profissional',
};

const ALLOWED_ADMIN_ROLES: readonly UserRole[] = ['student', 'teacher', 'researcher', 'admin'];

let cachedPgHasDemoColumns: { value: boolean; checkedAt: number } | null = null;
const DEMO_COLUMN_CHECK_TTL_MS = 60_000;

async function hasUsersDemoColumnsInPg(): Promise<boolean> {
  const now = Date.now();
  if (cachedPgHasDemoColumns && now - cachedPgHasDemoColumns.checkedAt < DEMO_COLUMN_CHECK_TTL_MS) {
    return cachedPgHasDemoColumns.value;
  }
  try {
    const res = await dbQuery<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1
           FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'users'
            AND column_name = 'is_demo'
       ) AS exists`,
    );
    const hasCol = Boolean(res.rows[0]?.exists);
    cachedPgHasDemoColumns = { value: hasCol, checkedAt: now };
    return hasCol;
  } catch {
    return false;
  }
}

async function supabaseRestSelectUsersWithOptionalDemo<T>(
  cfg: SupabaseRestConfig,
  baseColumns: string,
  tailQuery: string,
): Promise<T[]> {
  try {
    const withDemoRes = await fetch(
      `${cfg.url}/rest/v1/users?select=${baseColumns},is_demo,expires_at${tailQuery}`,
      {
        method: 'GET',
        headers: buildRestHeaders(cfg.serviceRoleKey),
      },
    );
    if (withDemoRes.ok) {
      const data = await withDemoRes.json().catch(() => []);
      return Array.isArray(data) ? (data as T[]) : [];
    }
  } catch {
    // Fall through to pre-migration query without is_demo / expires_at
  }
  return supabaseRestSelect<T>(cfg, `users?select=${baseColumns}${tailQuery}`);
}

function resolveScopeFromInput(scopeOrIncludeTest: AdminAccountScope | boolean): AdminAccountScope {
  if (typeof scopeOrIncludeTest === 'boolean') {
    return scopeOrIncludeTest ? 'all' : 'real';
  }
  return scopeOrIncludeTest;
}

function normalizePlanCode(value: string | null | undefined): MonetizationPlanId {
  if (value === 'pass_7d' || value === 'exam_pass_7d') {
    return 'exam_pass_7d';
  }
  if (value === 'essential' || value === 'pro' || value === 'premium') {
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

function toNullableInt(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

function toNullableFloat(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 10) / 10 : null;
}

function parseScoreFromTelemetryResult(result: string | null | undefined): number | null {
  if (!result) return null;
  const match = String(result).match(/(\d+(?:\.\d+)?)\s*%?/);
  if (!match) return null;
  const num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  return Math.round(num * 10) / 10;
}

function buildRestHeaders(serviceRoleKey: string, prefer?: string): Record<string, string> {
  const isJwt = serviceRoleKey.split('.').length === 3;
  const headers: Record<string, string> = {
    apikey: serviceRoleKey,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (isJwt) {
    headers.Authorization = `Bearer ${serviceRoleKey}`;
  }
  if (prefer) {
    headers.Prefer = prefer;
  }
  return headers;
}

async function supabaseRestSelect<T>(
  cfg: SupabaseRestConfig,
  pathWithQuery: string,
): Promise<T[]> {
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${pathWithQuery}`, {
      method: 'GET',
      headers: buildRestHeaders(cfg.serviceRoleKey),
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => []);
    return Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  }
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

function buildLast7DaysSkeleton(): Map<string, number> {
  const map = new Map<string, number>();
  const now = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    map.set(d.toISOString().slice(0, 10), 0);
  }
  return map;
}

/**
 * Tab 1 — Real-time pitch metrics from PostgreSQL or Supabase REST.
 */
export async function getAdminOverviewMetrics(
  scopeOrIncludeTest: AdminAccountScope | boolean,
): Promise<AdminOverviewMetrics> {
  const scope = resolveScopeFromInput(scopeOrIncludeTest);
  const includeTestAccounts = scope !== 'real';
  const nowIso = new Date().toISOString();

  if (isDatabaseReady()) {
    const includeIsDemoColumn = await hasUsersDemoColumnsInPg();
    const demoExprNoAlias = buildDemoUserSqlCondition('', { includeIsDemoColumn });
    const scopeClauseNoAlias = buildUserScopeWhereClause(scope, '', { includeIsDemoColumn });
    const scopeClauseU = buildUserScopeWhereClause(scope, 'u', { includeIsDemoColumn });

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
           COUNT(*) FILTER (WHERE ${scopeClauseNoAlias}) AS total_users,
           COUNT(*) FILTER (WHERE NOT ${demoExprNoAlias}) AS real_users,
           COUNT(*) FILTER (WHERE ${demoExprNoAlias}) AS test_users,
           COUNT(*) FILTER (
             WHERE created_at >= NOW() - INTERVAL '7 days'
               AND (${scopeClauseNoAlias})
           ) AS new_last_7d
         FROM public.users`,
      ),
      dbQuery<{ total_docs: string }>(
        `SELECT COUNT(*) AS total_docs
         FROM public.documents d
         JOIN public.users u ON u.id = d.owner_id
         WHERE ${scopeClauseU}`,
      ),
      dbQuery<{ exam_generations: string }>(
        `SELECT COUNT(*) AS exam_generations
         FROM public.billing_usage_events e
         JOIN public.users u ON u.id = e.user_id
         WHERE e.event_type IN ('exam_solve', 'exam_material')
           AND (${scopeClauseU})`,
      ),
      dbQuery<{ sessions_count: string }>(
        `SELECT COUNT(*) AS sessions_count
         FROM public.studio_sessions s
         JOIN public.users u ON u.id = s.owner_id
         WHERE ${scopeClauseU}`,
      ),
      dbQuery<{ telemetry_count: string }>(
        `SELECT COUNT(*) AS telemetry_count
         FROM public.learning_telemetry_events t
         JOIN public.users u ON u.id = t.user_id
         WHERE ${scopeClauseU}`,
      ),
      dbQuery<{ confirmed_revenue_kz: string }>(
        `SELECT COALESCE(SUM(p.amount_kz), 0) AS confirmed_revenue_kz
         FROM public.payment_proofs p
         JOIN public.users u ON u.id = p.user_id
         WHERE p.status = 'approved'
           AND (${scopeClauseU})`,
      ),
      dbQuery<{ active_subs: string }>(
        `SELECT COUNT(*) AS active_subs
         FROM public.user_subscriptions s
         JOIN public.users u ON u.id = s.user_id
         WHERE s.status = 'active'
           AND s.plan_code <> 'free'
           AND (s.expires_at IS NULL OR s.expires_at > NOW())
           AND (${scopeClauseU})`,
      ),
      dbQuery<{ pending_proofs: string }>(
        `SELECT COUNT(*) AS pending_proofs
         FROM public.payment_proofs p
         JOIN public.users u ON u.id = p.user_id
         WHERE p.status = 'pending_verification'
           AND (${scopeClauseU})`,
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
             AND (${scopeClauseU})
           GROUP BY s.plan_code
         ) sub_counts ON sub_counts.plan_code = plans.plan_code
         LEFT JOIN (
           SELECT p.plan_id AS plan_code, SUM(p.amount_kz) AS revenue_kz
           FROM public.payment_proofs p
           JOIN public.users u ON u.id = p.user_id
           WHERE p.status = 'approved'
             AND (${scopeClauseU})
           GROUP BY p.plan_id
         ) proof_rev ON proof_rev.plan_code = plans.plan_code`,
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
          AND (${scopeClauseU})
         GROUP BY gs.day
         ORDER BY gs.day ASC`,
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
      scope,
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

  // Supabase Service Role REST API path (works live even without DATABASE_URL pool)
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    const [usersRows, docsRows, billingEventsRows, sessionsRows, telemetryRows, proofsRows, subsRows] =
      await Promise.all([
        supabaseRestSelectUsersWithOptionalDemo<{
          id: string;
          email: string;
          created_at: string;
          plan_code?: string | null;
          plan_status?: string | null;
          plan_expires_at?: string | null;
          is_demo?: boolean | null;
          expires_at?: string | null;
        }>(supabaseCfg, 'id,email,created_at,plan_code,plan_status,plan_expires_at', '&limit=5000'),
        supabaseRestSelect<{ id: string; owner_id: string }>(
          supabaseCfg,
          'documents?select=id,owner_id&limit=10000',
        ),
        supabaseRestSelect<{ id: string; user_id: string; event_type: string }>(
          supabaseCfg,
          'billing_usage_events?select=id,user_id,event_type&event_type=in.(exam_solve,exam_material)&limit=10000',
        ),
        supabaseRestSelect<{ id: string; owner_id: string }>(
          supabaseCfg,
          'studio_sessions?select=id,owner_id&limit=10000',
        ),
        supabaseRestSelect<{ id: string; user_id: string }>(
          supabaseCfg,
          'learning_telemetry_events?select=id,user_id&limit=10000',
        ),
        supabaseRestSelect<{
          id: string;
          user_id: string;
          plan_id: string;
          amount_kz: number;
          status: string;
        }>(supabaseCfg, 'payment_proofs?select=id,user_id,plan_id,amount_kz,status&limit=5000'),
        supabaseRestSelect<{
          user_id: string;
          plan_code: string;
          status: string;
          expires_at: string | null;
        }>(supabaseCfg, 'user_subscriptions?select=user_id,plan_code,status,expires_at&limit=5000'),
      ]);

    const realUsers = usersRows.filter((u) => !isDemoOrTestUser({ id: u.id, email: u.email, isDemo: u.is_demo }));
    const testUsers = usersRows.filter((u) => isDemoOrTestUser({ id: u.id, email: u.email, isDemo: u.is_demo }));
    const scopedUsers = usersRows.filter((u) =>
      matchesAdminUserScope({ id: u.id, email: u.email, isDemo: u.is_demo }, scope),
    );
    const scopedUserIds = new Set(scopedUsers.map((u) => u.id));
    const nowMs = Date.now();
    const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;

    const dailyMap = buildLast7DaysSkeleton();
    let newUsersLast7Days = 0;
    for (const u of scopedUsers) {
      const ts = Date.parse(u.created_at);
      if (Number.isFinite(ts) && ts >= sevenDaysAgo) {
        newUsersLast7Days += 1;
      }
      const dayKey = (u.created_at || '').slice(0, 10);
      if (dailyMap.has(dayKey)) {
        dailyMap.set(dayKey, (dailyMap.get(dayKey) ?? 0) + 1);
      }
    }

    const activeByPlan = new Map<MonetizationPlanId, number>();
    const revByPlan = new Map<MonetizationPlanId, number>();
    let activeSubscriptionsCount = 0;

    if (subsRows.length > 0) {
      for (const s of subsRows) {
        if (!scopedUserIds.has(s.user_id)) continue;
        const code = normalizePlanCode(s.plan_code);
        const notExpired = !s.expires_at || Date.parse(s.expires_at) > nowMs;
        if (s.status === 'active' && code !== 'free' && notExpired) {
          activeSubscriptionsCount += 1;
          activeByPlan.set(code, (activeByPlan.get(code) ?? 0) + 1);
        }
      }
    } else {
      for (const u of scopedUsers) {
        const code = normalizePlanCode(u.plan_code);
        const notExpired = !u.plan_expires_at || Date.parse(u.plan_expires_at) > nowMs;
        if (u.plan_status === 'active' && code !== 'free' && notExpired) {
          activeSubscriptionsCount += 1;
          activeByPlan.set(code, (activeByPlan.get(code) ?? 0) + 1);
        }
      }
    }

    let confirmedRevenueKz = 0;
    let pendingProofsCount = 0;
    for (const p of proofsRows) {
      if (!scopedUserIds.has(p.user_id)) continue;
      if (p.status === 'approved') {
        const amt = toInt(p.amount_kz);
        confirmedRevenueKz += amt;
        const code = normalizePlanCode(p.plan_id);
        revByPlan.set(code, (revByPlan.get(code) ?? 0) + amt);
      } else if (p.status === 'pending_verification') {
        pendingProofsCount += 1;
      }
    }

    const planCodes: MonetizationPlanId[] = ['exam_pass_7d', 'essential', 'pro', 'premium'];
    const planBreakdown: AdminPlanBreakdownItem[] = planCodes.map((code) => ({
      planCode: code,
      planName: PLAN_LABELS[code],
      activeCount: activeByPlan.get(code) ?? 0,
      revenueKz: revByPlan.get(code) ?? 0,
    }));

    const dailySignups7d: AdminDailySignupPoint[] = Array.from(dailyMap.entries()).map(
      ([date, count]) => ({ date, count }),
    );

    return {
      includeTestAccounts,
      scope,
      totalUsers: scopedUsers.length,
      realUsersCount: realUsers.length,
      testUsersCount: testUsers.length,
      newUsersLast7Days,
      totalDocuments: docsRows.filter((d) => scopedUserIds.has(d.owner_id)).length,
      examModeGenerations: billingEventsRows.filter((e) => scopedUserIds.has(e.user_id)).length,
      studioSessionsCount: sessionsRows.filter((s) => scopedUserIds.has(s.owner_id)).length,
      telemetryEventsCount: telemetryRows.filter((t) => scopedUserIds.has(t.user_id)).length,
      confirmedRevenueKz,
      activeSubscriptionsCount,
      pendingProofsCount,
      planBreakdown,
      dailySignups7d,
      generatedAt: nowIso,
    };
  }

  // Fallback for local/test environments without PostgreSQL or Supabase
  const allUsers = foundationStore.userRepo.listAll();
  const realUsers = allUsers.filter((u) => !isDemoOrTestUser({ id: u.id, email: u.email, isDemo: u.isDemo }));
  const testUsers = allUsers.filter((u) => isDemoOrTestUser({ id: u.id, email: u.email, isDemo: u.isDemo }));
  const scopedUsers = allUsers.filter((u) =>
    matchesAdminUserScope({ id: u.id, email: u.email, isDemo: u.isDemo }, scope),
  );
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const newLast7d = scopedUsers.filter((u) => Date.parse(u.createdAt) >= sevenDaysAgo).length;

  let totalDocs = 0;
  for (const u of scopedUsers) {
    totalDocs += foundationStore.documentRepo.listByOwner(u.id).length;
  }

  return {
    includeTestAccounts,
    scope,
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
 * Tab 3 — Searchable user directory with id, member_number, roles, and active subscriptions.
 */
export async function listAdminUsers(params: {
  search?: string;
  role?: string;
  includeTestAccounts?: boolean;
  scope?: AdminAccountScope;
  limit?: number;
  offset?: number;
}): Promise<AdminUsersListResponse> {
  const scope: AdminAccountScope =
    params.scope ?? (params.includeTestAccounts ? 'all' : 'real');
  const includeTestAccounts = scope !== 'real';
  const search = params.search?.trim() || '';
  const roleFilter =
    params.role &&
    params.role !== 'all' &&
    ['student', 'teacher', 'educator', 'researcher', 'admin'].includes(params.role)
      ? params.role
      : null;
  const limit = Math.min(Math.max(params.limit ?? 100, 1), 250);
  const offset = Math.max(params.offset ?? 0, 0);

  if (isDatabaseReady()) {
    const includeIsDemoColumn = await hasUsersDemoColumnsInPg();
    const scopeClauseU = buildUserScopeWhereClause(scope, 'u', { includeIsDemoColumn });
    const demoColsSelect = includeIsDemoColumn
      ? 'COALESCE(u.is_demo, FALSE) AS is_demo, u.expires_at AS demo_expires_at,'
      : 'FALSE AS is_demo, NULL::timestamptz AS demo_expires_at,';
    const searchLike = search ? `%${search}%` : '';

    const [countRes, rowsRes] = await Promise.all([
      dbQuery<{ total: string }>(
        `SELECT COUNT(*) AS total
         FROM public.users u
         WHERE (${scopeClauseU})
           AND ($1::text IS NULL OR u.role = $1)
           AND (
             $2::text = ''
             OR u.name ILIKE $2
             OR u.email ILIKE $2
             OR COALESCE(u.phone, '') ILIKE $2
             OR CAST(COALESCE(u.member_number, 0) AS TEXT) ILIKE $2
           )`,
        [roleFilter, searchLike],
      ),
      dbQuery<{
        id: string;
        member_number: number | string | null;
        name: string;
        email: string;
        phone: string | null;
        role: string;
        institution: string;
        created_at: Date | string;
        is_demo: boolean | null;
        demo_expires_at: Date | string | null;
        plan_code: string | null;
        plan_status: string | null;
        plan_started_at: Date | string | null;
        plan_expires_at: Date | string | null;
        is_unlimited: boolean | null;
        sub_source: string | null;
        documents_count: string;
      }>(
        `SELECT
           u.id,
           u.member_number,
           u.name,
           u.email,
           u.phone,
           u.role,
           u.institution,
           u.created_at,
           ${demoColsSelect}
           COALESCE(s.plan_code, u.plan_code, 'free') AS plan_code,
           COALESCE(s.status, u.plan_status, 'free') AS plan_status,
           COALESCE(s.started_at, u.plan_started_at) AS plan_started_at,
           CASE
             WHEN s.user_id IS NOT NULL THEN s.expires_at
             ELSE u.plan_expires_at
           END AS plan_expires_at,
           COALESCE(s.is_unlimited, FALSE) AS is_unlimited,
           s.source AS sub_source,
           (SELECT COUNT(*) FROM public.documents d WHERE d.owner_id = u.id) AS documents_count
         FROM public.users u
         LEFT JOIN public.user_subscriptions s ON s.user_id = u.id
         WHERE (${scopeClauseU})
           AND ($1::text IS NULL OR u.role = $1)
           AND (
             $2::text = ''
             OR u.name ILIKE $2
             OR u.email ILIKE $2
             OR COALESCE(u.phone, '') ILIKE $2
             OR CAST(COALESCE(u.member_number, 0) AS TEXT) ILIKE $2
           )
         ORDER BY u.created_at DESC
         LIMIT $3 OFFSET $4`,
        [roleFilter, searchLike, limit, offset],
      ),
    ]);

    const nowMs = Date.now();
    const items: AdminUserRecord[] = rowsRes.rows.map((row) => {
      const planCode = normalizePlanCode(row.plan_code);
      let planStatus = normalizePlanStatus(row.plan_status);
      const rawExpiresAt = toIso(row.plan_expires_at);
      const isUnlimited =
        planStatus === 'active' &&
        planCode !== 'free' &&
        (Boolean(row.is_unlimited) || rawExpiresAt === null);
      const expiresAt = isUnlimited ? null : rawExpiresAt;

      if (
        !isUnlimited &&
        (planStatus === 'active' || planStatus === 'pending_verification') &&
        expiresAt &&
        Date.parse(expiresAt) <= nowMs
      ) {
        planStatus = 'expired';
      }

      const isDemo = isDemoOrTestUser({
        id: row.id,
        email: row.email,
        isDemo: row.is_demo,
      });

      return {
        id: row.id,
        memberNumber: toNullableInt(row.member_number),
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
        isUnlimited,
        subscriptionSource: row.sub_source,
        documentsCount: toInt(row.documents_count),
        isTestAccount: isDemo,
        isDemo,
        expiresAt: toIso(row.demo_expires_at),
      };
    });

    return {
      items,
      total: toInt(countRes.rows[0]?.total),
      includeTestAccounts,
      scope,
    };
  }

  // Supabase Service Role REST API path
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    const fetchSubsWithOptionalUnlimited = async () => {
      const res = await fetch(
        `${supabaseCfg.url}/rest/v1/user_subscriptions?select=user_id,plan_code,status,source,started_at,expires_at,is_unlimited&limit=5000`,
        { method: 'GET', headers: buildRestHeaders(supabaseCfg.serviceRoleKey) },
      );
      if (res.ok) {
        const data = await res.json().catch(() => []);
        return Array.isArray(data)
          ? (data as Array<{
              user_id: string;
              plan_code: string;
              status: string;
              source?: string | null;
              started_at?: string | null;
              expires_at?: string | null;
              is_unlimited?: boolean | null;
            }>)
          : [];
      }
      // Graceful fallback if migration 006 (is_unlimited column) has not been applied yet
      return supabaseRestSelect<{
        user_id: string;
        plan_code: string;
        status: string;
        source?: string | null;
        started_at?: string | null;
        expires_at?: string | null;
        is_unlimited?: boolean | null;
      }>(
        supabaseCfg,
        'user_subscriptions?select=user_id,plan_code,status,source,started_at,expires_at&limit=5000',
      );
    };

    const [usersRows, subsRows, docsRows] = await Promise.all([
      supabaseRestSelectUsersWithOptionalDemo<{
        id: string;
        member_number?: number | null;
        name: string;
        email: string;
        phone?: string | null;
        role: string;
        institution?: string | null;
        created_at: string;
        plan_code?: string | null;
        plan_status?: string | null;
        plan_started_at?: string | null;
        plan_expires_at?: string | null;
        is_demo?: boolean | null;
        expires_at?: string | null;
      }>(
        supabaseCfg,
        'id,member_number,name,email,phone,role,institution,created_at,plan_code,plan_status,plan_started_at,plan_expires_at',
        '&order=created_at.desc&limit=5000',
      ),
      fetchSubsWithOptionalUnlimited(),
      supabaseRestSelect<{ owner_id: string }>(supabaseCfg, 'documents?select=owner_id&limit=10000'),
    ]);

    const subMap = new Map(subsRows.map((s) => [s.user_id, s]));
    const docCounts = new Map<string, number>();
    for (const d of docsRows) {
      docCounts.set(d.owner_id, (docCounts.get(d.owner_id) ?? 0) + 1);
    }

    const searchLower = search.toLowerCase();
    const nowMs = Date.now();
    const filtered = usersRows
      .filter((u) => matchesAdminUserScope({ id: u.id, email: u.email, isDemo: u.is_demo }, scope))
      .filter((u) => !roleFilter || u.role === roleFilter)
      .filter((u) => {
        if (!searchLower) return true;
        return (
          (u.name || '').toLowerCase().includes(searchLower) ||
          (u.email || '').toLowerCase().includes(searchLower) ||
          (u.phone || '').toLowerCase().includes(searchLower) ||
          String(u.member_number ?? '').includes(searchLower)
        );
      });

    const sliced = filtered.slice(offset, offset + limit);
    return {
      items: sliced.map((row) => {
        const sub = subMap.get(row.id);
        const planCode = normalizePlanCode(sub?.plan_code ?? row.plan_code);
        let planStatus = normalizePlanStatus(sub?.status ?? row.plan_status);
        const rawExpiresAt = toIso(sub ? sub.expires_at : row.plan_expires_at);
        const isUnlimited =
          planStatus === 'active' &&
          planCode !== 'free' &&
          (Boolean(sub?.is_unlimited) || rawExpiresAt === null);
        const expiresAt = isUnlimited ? null : rawExpiresAt;

        if (
          !isUnlimited &&
          (planStatus === 'active' || planStatus === 'pending_verification') &&
          expiresAt &&
          Date.parse(expiresAt) <= nowMs
        ) {
          planStatus = 'expired';
        }
        const isDemo = isDemoOrTestUser({ id: row.id, email: row.email, isDemo: row.is_demo });
        return {
          id: row.id,
          memberNumber: toNullableInt(row.member_number),
          name: row.name,
          email: row.email,
          phone: row.phone ?? null,
          role: normalizeRole(row.role),
          institution: row.institution ?? '',
          createdAt: toIso(row.created_at) ?? new Date().toISOString(),
          planCode,
          planName: PLAN_LABELS[planCode],
          planStatus,
          planStartedAt: toIso(sub?.started_at ?? row.plan_started_at),
          planExpiresAt: expiresAt,
          isUnlimited,
          subscriptionSource: sub?.source ?? null,
          documentsCount: docCounts.get(row.id) ?? 0,
          isTestAccount: isDemo,
          isDemo,
          expiresAt: toIso(row.expires_at),
        };
      }),
      total: filtered.length,
      includeTestAccounts,
      scope,
    };
  }

  // Memory fallback (CI / NODE_ENV=test)
  const searchLower = search.toLowerCase();
  const filtered = foundationStore.userRepo
    .listAll()
    .filter((u) => matchesAdminUserScope({ id: u.id, email: u.email, isDemo: u.isDemo }, scope))
    .filter((u) => !roleFilter || u.role === roleFilter)
    .filter((u) => {
      if (!searchLower) return true;
      return (
        u.name.toLowerCase().includes(searchLower) ||
        u.email.toLowerCase().includes(searchLower) ||
        (u.phone ?? '').toLowerCase().includes(searchLower) ||
        String(u.memberNumber ?? '').includes(searchLower)
      );
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const sliced = filtered.slice(offset, offset + limit);
  return {
    items: sliced.map((u) => {
      const memSub = getMemorySubscription(u.id);
      const planCode = memSub?.planCode ?? 'free';
      const planStatus = memSub?.planStatus ?? 'free';
      const isUnlimited = Boolean(memSub?.isUnlimited && planStatus === 'active' && planCode !== 'free');
      const isDemo = isDemoOrTestUser({ id: u.id, email: u.email, isDemo: u.isDemo });
      return {
        id: u.id,
        memberNumber: u.memberNumber ?? null,
        name: u.name,
        email: u.email,
        phone: u.phone ?? null,
        role: u.role,
        institution: u.institution,
        createdAt: u.createdAt,
        planCode,
        planName: PLAN_LABELS[planCode],
        planStatus,
        planStartedAt: memSub?.planStartedAt ?? null,
        planExpiresAt: isUnlimited ? null : (memSub?.planExpiresAt ?? null),
        isUnlimited,
        subscriptionSource: planCode !== 'free' ? 'admin_grant' : null,
        documentsCount: foundationStore.documentRepo.listByOwner(u.id).length,
        isTestAccount: isDemo,
        isDemo,
        expiresAt: u.expiresAt ?? null,
      };
    }),
    total: filtered.length,
    includeTestAccounts,
    scope,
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
  const nowIso = new Date().toISOString();

  if (isDatabaseReady()) {
    const res = await dbQuery<{ id: string }>(
      `UPDATE public.users
       SET role = $2,
           is_admin = $3,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id`,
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
  } else {
    const supabaseCfg = getSupabaseServiceConfig();
    if (supabaseCfg) {
      const res = await fetch(
        `${supabaseCfg.url}/rest/v1/users?id=eq.${encodeURIComponent(params.targetUserId)}`,
        {
          method: 'PATCH',
          headers: buildRestHeaders(supabaseCfg.serviceRoleKey, 'return=representation'),
          body: JSON.stringify({
            role: params.nextRole,
            is_admin: isNextAdmin,
            updated_at: nowIso,
          }),
        },
      );
      if (!res.ok) {
        throw new ApiProblemError({
          status: 500,
          code: 'ADMIN_ROLE_UPDATE_FAILED',
          title: 'Erro ao atualizar perfil no Supabase',
          detail: 'Não foi possível persistir o novo perfil na tabela public.users.',
        });
      }
      const rows = (await res.json().catch(() => [])) as Array<{ id: string }>;
      if (!rows.length) {
        throw new ApiProblemError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Utilizador não encontrado',
          detail: 'Não foi possível localizar o utilizador solicitado.',
        });
      }
    }
  }

  // Keep in-memory session user cache synchronized
  foundationStore.userRepo.updateRole(params.targetUserId, params.nextRole);

  structuredLogger.info('admin.user.role_updated', {
    userId: params.adminUser.id,
    meta: { targetUserId: params.targetUserId, nextRole: params.nextRole },
  });

  const refreshed = await listAdminUsers({ includeTestAccounts: true, limit: 250 });
  const exact = refreshed.items.find((u) => u.id === params.targetUserId);
  if (exact) return exact;

  throw new ApiProblemError({
    status: 404,
    code: 'USER_NOT_FOUND',
    title: 'Utilizador não encontrado',
    detail: 'Não foi possível localizar o utilizador actualizado.',
  });
}

function resolveDurationDays(
  duration?: AdminSubscriptionDuration,
  days?: 7 | 30 | 90 | 365,
): number | null {
  if (duration === '7d') return 7;
  if (duration === '30d') return 30;
  if (duration === '90d') return 90;
  if (duration === '365d') return 365;
  if (duration === 'unlimited' || duration === 'revoke') return null;
  if (days === 7 || days === 30 || days === 90 || days === 365) return days;
  return null;
}

/**
 * Tab 3 — Administratively grant, extend, make unlimited/lifetime, or revoke a user's
 * subscription across all Kudula plans (free, pass_7d/exam_pass_7d, essential, pro, premium)
 * while recording an immutable audit entry in `public.admin_audit_logs`.
 */
export async function grantAdminUserSubscription(params: {
  targetUserId: string;
  planCode?: AdminSubscriptionPlanInput;
  duration?: AdminSubscriptionDuration;
  days?: 7 | 30 | 90 | 365;
  reason?: string;
  note?: string;
  adminUser: UserProfile;
}): Promise<AdminUserRecord> {
  const isRevoke = params.duration === 'revoke' || params.planCode === 'free';
  const isUnlimited = !isRevoke && params.duration === 'unlimited';
  const durationDays = isRevoke || isUnlimited ? null : resolveDurationDays(params.duration, params.days);

  if (!isRevoke && !isUnlimited && !durationDays) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_SUBSCRIPTION_DURATION',
      title: 'Duração inválida',
      detail: 'Indique uma duração válida (+7d, +30d, +90d, +365d, unlimited ou revoke).',
    });
  }

  const canonicalPlanCode: MonetizationPlanId = isRevoke
    ? 'free'
    : params.planCode
      ? normalizePlanCode(params.planCode)
      : durationDays === 7
        ? 'exam_pass_7d'
        : 'pro';

  if (!isRevoke && (canonicalPlanCode === 'free' || !PLAN_RULES[canonicalPlanCode])) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_PLAN_CODE',
      title: 'Plano inválido',
      detail: 'Escolha um plano válido: pass_7d, essential, pro ou premium.',
    });
  }

  const rawReason = (params.reason ?? params.note ?? '').trim();
  if ((isUnlimited || canonicalPlanCode === 'premium') && rawReason.length < 5) {
    throw new ApiProblemError({
      status: 400,
      code: 'ADMIN_REASON_REQUIRED',
      title: 'Motivo obrigatório para concessão privilegiada',
      detail:
        'Para atribuir o Plano Premium ou Acesso Ilimitado / Vitalício, é obrigatório indicar um motivo com pelo menos 5 caracteres.',
    });
  }

  const durationLabel = isRevoke
    ? 'Revogado (Gratuito)'
    : isUnlimited
      ? 'Ilimitado / Vitalício'
      : `+${durationDays} dias`;

  const cleanReason =
    rawReason.slice(0, 300) ||
    (isRevoke
      ? 'Plano revogado manualmente no Admin Console (regresso ao Gratuito).'
      : `Oferta manual (${durationLabel}) atribuída pelo Admin Console.`);

  const auditId = `aud_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const now = new Date();
  const nowIso = now.toISOString();
  const grantMs = durationDays ? durationDays * 24 * 60 * 60 * 1000 : 0;

  let nextStatus: UserBillingStatus = isRevoke ? 'free' : 'active';
  let nextStartedAtIso: string | null = isRevoke ? null : nowIso;
  let finalExpiresAtIso: string | null =
    isRevoke || isUnlimited ? null : new Date(now.getTime() + grantMs).toISOString();
  let auditAction: 'revoke' | 'grant_unlimited' | 'extend' | 'grant' = isRevoke
    ? 'revoke'
    : isUnlimited
      ? 'grant_unlimited'
      : 'grant';
  const nextSource = isRevoke ? 'admin_revoke' : 'admin_grant';

  if (isDatabaseReady()) {
    await withDbTransaction(async (client) => {
      const userRes = await client.query<{
        id: string;
        plan_code: string | null;
        plan_status: string | null;
        plan_expires_at: Date | string | null;
      }>(
        `SELECT id, plan_code, plan_status, plan_expires_at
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
          detail: 'Não foi possível localizar o utilizador para atualizar a subscrição.',
        });
      }

      if (!isRevoke && !isUnlimited && durationDays) {
        const existingExpiresMs = userRow.plan_expires_at
          ? Date.parse(toIso(userRow.plan_expires_at) || '')
          : NaN;
        const canExtendExisting =
          userRow.plan_status === 'active' &&
          Number.isFinite(existingExpiresMs) &&
          existingExpiresMs > now.getTime();
        const baseMs = canExtendExisting ? existingExpiresMs : now.getTime();
        finalExpiresAtIso = new Date(baseMs + grantMs).toISOString();
        if (canExtendExisting) {
          auditAction = 'extend';
        }
      }

      const nextPlanTier = planCodeToTier(canonicalPlanCode);

      await client.query(
        `UPDATE public.users
         SET plan_code = $2,
             plan_tier = $3,
             plan_status = $4,
             plan_started_at = $5,
             plan_expires_at = $6,
             auto_renew = FALSE,
             updated_at = NOW()
         WHERE id = $1`,
        [
          params.targetUserId,
          canonicalPlanCode,
          nextPlanTier,
          nextStatus,
          nextStartedAtIso,
          finalExpiresAtIso,
        ],
      );

      await client.query(
        `INSERT INTO public.user_subscriptions (
           id, user_id, plan_code, plan_tier, status, source, amount_kz,
           payment_proof_id, granted_by, grant_note, is_unlimited, auto_renew,
           started_at, expires_at, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, 0, NULL, $7, $8, $9, FALSE, COALESCE($10::timestamptz, NOW()), $11::timestamptz, NOW(), NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           plan_code = EXCLUDED.plan_code,
           plan_tier = EXCLUDED.plan_tier,
           status = EXCLUDED.status,
           source = EXCLUDED.source,
           granted_by = EXCLUDED.granted_by,
           grant_note = EXCLUDED.grant_note,
           is_unlimited = EXCLUDED.is_unlimited,
           auto_renew = FALSE,
           started_at = EXCLUDED.started_at,
           expires_at = EXCLUDED.expires_at,
           updated_at = NOW()`,
        [
          `sub_${params.targetUserId}`,
          params.targetUserId,
          canonicalPlanCode,
          nextPlanTier,
          nextStatus,
          nextSource,
          params.adminUser.id,
          cleanReason,
          isUnlimited,
          nextStartedAtIso,
          finalExpiresAtIso,
        ],
      );

      // Immutable administrative audit record
      await client.query(
        `INSERT INTO public.admin_audit_logs (
           id, admin_user_id, target_user_id, action, plan_code, duration_label, reason, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
        [
          auditId,
          params.adminUser.id,
          params.targetUserId,
          auditAction,
          canonicalPlanCode,
          durationLabel,
          cleanReason,
        ],
      );
    });
  } else {
    const supabaseCfg = getSupabaseServiceConfig();
    if (supabaseCfg) {
      const existingRows = await supabaseRestSelect<{
        id: string;
        plan_status?: string | null;
        plan_expires_at?: string | null;
      }>(
        supabaseCfg,
        `users?id=eq.${encodeURIComponent(params.targetUserId)}&select=id,plan_status,plan_expires_at&limit=1`,
      );
      const userRow = existingRows[0];
      if (!userRow) {
        throw new ApiProblemError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Utilizador não encontrado',
          detail: 'Não foi possível localizar o utilizador para atualizar a subscrição.',
        });
      }

      if (!isRevoke && !isUnlimited && durationDays) {
        const existingExpiresMs = userRow.plan_expires_at ? Date.parse(userRow.plan_expires_at) : NaN;
        const canExtendExisting =
          userRow.plan_status === 'active' &&
          Number.isFinite(existingExpiresMs) &&
          existingExpiresMs > now.getTime();
        const baseMs = canExtendExisting ? existingExpiresMs : now.getTime();
        finalExpiresAtIso = new Date(baseMs + grantMs).toISOString();
        if (canExtendExisting) {
          auditAction = 'extend';
        }
      }

      const nextPlanTier = planCodeToTier(canonicalPlanCode);
      const userPatchBase = {
        plan_code: canonicalPlanCode,
        plan_status: nextStatus,
        plan_started_at: nextStartedAtIso,
        plan_expires_at: finalExpiresAtIso,
        updated_at: nowIso,
      };

      let updateRes = await fetch(
        `${supabaseCfg.url}/rest/v1/users?id=eq.${encodeURIComponent(params.targetUserId)}`,
        {
          method: 'PATCH',
          headers: buildRestHeaders(supabaseCfg.serviceRoleKey, 'return=minimal'),
          body: JSON.stringify({
            ...userPatchBase,
            plan_tier: nextPlanTier,
            auto_renew: false,
          }),
        },
      );
      if (!updateRes.ok && updateRes.status === 400) {
        updateRes = await fetch(
          `${supabaseCfg.url}/rest/v1/users?id=eq.${encodeURIComponent(params.targetUserId)}`,
          {
            method: 'PATCH',
            headers: buildRestHeaders(supabaseCfg.serviceRoleKey, 'return=minimal'),
            body: JSON.stringify(userPatchBase),
          },
        );
      }
      if (!updateRes.ok) {
        throw new ApiProblemError({
          status: 500,
          code: 'SUBSCRIPTION_GRANT_FAILED',
          title: 'Falha ao atualizar subscrição',
          detail: 'Não foi possível gravar a subscrição em public.users.',
        });
      }

      const subPayloadBase = {
        id: `sub_${params.targetUserId}`,
        user_id: params.targetUserId,
        plan_code: canonicalPlanCode,
        status: nextStatus,
        source: nextSource,
        amount_kz: 0,
        payment_proof_id: null,
        granted_by: params.adminUser.id,
        grant_note: cleanReason,
        started_at: nextStartedAtIso ?? nowIso,
        expires_at: finalExpiresAtIso,
        updated_at: nowIso,
      };

      let subUpsertRes = await fetch(
        `${supabaseCfg.url}/rest/v1/user_subscriptions?on_conflict=user_id`,
        {
          method: 'POST',
          headers: buildRestHeaders(
            supabaseCfg.serviceRoleKey,
            'resolution=merge-duplicates,return=minimal',
          ),
          body: JSON.stringify({
            ...subPayloadBase,
            plan_tier: nextPlanTier,
            auto_renew: false,
            is_unlimited: isUnlimited,
          }),
        },
      );

      // Graceful fallback if migration 008 or 006 columns have not been executed in Supabase SQL Editor yet
      if (!subUpsertRes.ok && subUpsertRes.status === 400) {
        subUpsertRes = await fetch(
          `${supabaseCfg.url}/rest/v1/user_subscriptions?on_conflict=user_id`,
          {
            method: 'POST',
            headers: buildRestHeaders(
              supabaseCfg.serviceRoleKey,
              'resolution=merge-duplicates,return=minimal',
            ),
            body: JSON.stringify({
              ...subPayloadBase,
              is_unlimited: isUnlimited,
            }),
          },
        );
      }
      if (!subUpsertRes.ok && subUpsertRes.status === 400) {
        await fetch(`${supabaseCfg.url}/rest/v1/user_subscriptions?on_conflict=user_id`, {
          method: 'POST',
          headers: buildRestHeaders(
            supabaseCfg.serviceRoleKey,
            'resolution=merge-duplicates,return=minimal',
          ),
          body: JSON.stringify(subPayloadBase),
        }).catch(() => {});
      }

      // Immutable audit log in public.admin_audit_logs
      await fetch(`${supabaseCfg.url}/rest/v1/admin_audit_logs`, {
        method: 'POST',
        headers: buildRestHeaders(supabaseCfg.serviceRoleKey, 'return=minimal'),
        body: JSON.stringify({
          id: auditId,
          admin_user_id: params.adminUser.id,
          target_user_id: params.targetUserId,
          action: auditAction,
          plan_code: canonicalPlanCode,
          duration_label: durationLabel,
          reason: cleanReason,
          created_at: nowIso,
        }),
      }).catch(() => {});
    } else if (!foundationStore.userRepo.findById(params.targetUserId)) {
      throw new ApiProblemError({
        status: 404,
        code: 'USER_NOT_FOUND',
        title: 'Utilizador não encontrado',
        detail: 'Não foi possível localizar o utilizador para atualizar a subscrição.',
      });
    }
  }

  syncMemorySubscription({
    userId: params.targetUserId,
    planCode: canonicalPlanCode,
    planStatus: nextStatus,
    planStartedAt: nextStartedAtIso,
    planExpiresAt: finalExpiresAtIso,
    isUnlimited,
  });

  structuredLogger.info('admin.user.subscription_audit', {
    userId: params.adminUser.id,
    meta: {
      auditId,
      action: auditAction,
      targetUserId: params.targetUserId,
      planCode: canonicalPlanCode,
      durationLabel,
      isUnlimited,
      expiresAt: finalExpiresAtIso,
      reason: cleanReason,
    },
  });

  const refreshed = await listAdminUsers({ includeTestAccounts: true, limit: 250 });
  const exact = refreshed.items.find((u) => u.id === params.targetUserId);
  if (exact) return exact;

  throw new ApiProblemError({
    status: 404,
    code: 'USER_NOT_FOUND',
    title: 'Utilizador não encontrado',
    detail: 'Não foi possível localizar o utilizador actualizado.',
  });
}

/**
 * Tab 4 — Academic Telemetry (learning_telemetry_events, lesson_progress, top disciplines & topics).
 * Uses exact schema column names:
 * - lesson_progress: owner_id, status = 'completed', best_quiz_score_percent
 * - learning_telemetry_events: user_id, course_id, lesson_id, event_type, result, duration_ms, timestamp
 * - courses: owner_id, topic, title
 */
export async function getAdminAcademicTelemetry(
  scopeOrIncludeTest: AdminAccountScope | boolean,
): Promise<AdminTelemetryOverview> {
  const scope = resolveScopeFromInput(scopeOrIncludeTest);
  const includeTestAccounts = scope !== 'real';
  const nowIso = new Date().toISOString();

  if (isDatabaseReady()) {
    const includeIsDemoColumn = await hasUsersDemoColumnsInPg();
    const scopeClauseU = buildUserScopeWhereClause(scope, 'u', { includeIsDemoColumn });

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
         WHERE ${scopeClauseU}`,
      ),
      dbQuery<{
        total_lessons: string;
        completed_lessons: string;
        avg_quiz_score: string | null;
      }>(
        `SELECT
           COUNT(*) AS total_lessons,
           COUNT(*) FILTER (WHERE lp.status = 'completed') AS completed_lessons,
           AVG(lp.best_quiz_score_percent) FILTER (WHERE lp.best_quiz_score_percent IS NOT NULL) AS avg_quiz_score
         FROM public.lesson_progress lp
         JOIN public.users u ON u.id = lp.owner_id
         WHERE ${scopeClauseU}`,
      ),
      dbQuery<{ discipline: string; doc_count: string }>(
        `SELECT
           COALESCE(NULLIF(TRIM(d.discipline), ''), 'Sem disciplina') AS discipline,
           COUNT(*) AS doc_count
         FROM public.documents d
         JOIN public.users u ON u.id = d.owner_id
         WHERE ${scopeClauseU}
         GROUP BY 1
         ORDER BY doc_count DESC, discipline ASC
         LIMIT 8`,
      ),
      dbQuery<{ topic: string; course_count: string }>(
        `SELECT
           COALESCE(NULLIF(TRIM(c.topic), ''), c.title) AS topic,
           COUNT(*) AS course_count
         FROM public.courses c
         JOIN public.users u ON u.id = c.owner_id
         WHERE ${scopeClauseU}
         GROUP BY 1
         ORDER BY course_count DESC, topic ASC
         LIMIT 8`,
      ),
      dbQuery<{ event_type: string; event_count: string }>(
        `SELECT
           t.event_type,
           COUNT(*) AS event_count
         FROM public.learning_telemetry_events t
         JOIN public.users u ON u.id = t.user_id
         WHERE ${scopeClauseU}
         GROUP BY t.event_type
         ORDER BY event_count DESC, t.event_type ASC
         LIMIT 10`,
      ),
      dbQuery<{
        id: string;
        user_id: string;
        user_name: string;
        user_email: string;
        event_type: string;
        course_title: string | null;
        lesson_title: string | null;
        result: string | null;
        duration_ms: number | null;
        event_ts: Date | string;
      }>(
        `SELECT
           t.id,
           t.user_id,
           u.name AS user_name,
           u.email AS user_email,
           t.event_type,
           c.title AS course_title,
           cl.title AS lesson_title,
           t.result,
           t.duration_ms,
           t.timestamp AS event_ts
         FROM public.learning_telemetry_events t
         JOIN public.users u ON u.id = t.user_id
         LEFT JOIN public.courses c ON c.id = t.course_id
         LEFT JOIN public.course_lessons cl ON cl.id = t.lesson_id
         WHERE ${scopeClauseU}
         ORDER BY t.timestamp DESC
         LIMIT 50`,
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
      scorePercent: parseScoreFromTelemetryResult(r.result),
      durationSeconds:
        r.duration_ms !== null && r.duration_ms !== undefined
          ? Math.max(0, Math.round(r.duration_ms / 1000))
          : null,
      createdAt: toIso(r.event_ts) ?? nowIso,
    }));

    return {
      includeTestAccounts,
      scope,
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

  // Supabase Service Role REST API path
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    const [usersRows, docsRows, coursesRows, lessonsRows, progressRows, telemetryRows] =
      await Promise.all([
        supabaseRestSelectUsersWithOptionalDemo<{
          id: string;
          name: string;
          email: string;
          is_demo?: boolean | null;
        }>(supabaseCfg, 'id,name,email', '&limit=5000'),
        supabaseRestSelect<{ owner_id: string; discipline?: string | null }>(
          supabaseCfg,
          'documents?select=owner_id,discipline&limit=10000',
        ),
        supabaseRestSelect<{ id: string; owner_id: string; title: string; topic?: string | null }>(
          supabaseCfg,
          'courses?select=id,owner_id,title,topic&limit=5000',
        ),
        supabaseRestSelect<{ id: string; title: string }>(
          supabaseCfg,
          'course_lessons?select=id,title&limit=10000',
        ),
        supabaseRestSelect<{
          owner_id: string;
          status: string;
          best_quiz_score_percent: number | null;
        }>(
          supabaseCfg,
          'lesson_progress?select=owner_id,status,best_quiz_score_percent&limit=10000',
        ),
        supabaseRestSelect<{
          id: string;
          user_id: string;
          course_id: string | null;
          lesson_id: string | null;
          event_type: string;
          result: string | null;
          duration_ms: number | null;
          timestamp: string;
        }>(
          supabaseCfg,
          'learning_telemetry_events?select=id,user_id,course_id,lesson_id,event_type,result,duration_ms,timestamp&order=timestamp.desc&limit=1000',
        ),
      ]);

    const userMap = new Map(usersRows.map((u) => [u.id, u]));
    const scopedUserIds = new Set(
      usersRows
        .filter((u) => matchesAdminUserScope({ id: u.id, email: u.email, isDemo: u.is_demo }, scope))
        .map((u) => u.id),
    );
    const courseMap = new Map(coursesRows.map((c) => [c.id, c.title]));
    const lessonMap = new Map(lessonsRows.map((l) => [l.id, l.title]));

    const disciplineCounts = new Map<string, number>();
    for (const d of docsRows) {
      if (!scopedUserIds.has(d.owner_id)) continue;
      const label = (d.discipline || '').trim() || 'Sem disciplina';
      disciplineCounts.set(label, (disciplineCounts.get(label) ?? 0) + 1);
    }

    const topicCounts = new Map<string, number>();
    for (const c of coursesRows) {
      if (!scopedUserIds.has(c.owner_id)) continue;
      const label = (c.topic || '').trim() || c.title;
      topicCounts.set(label, (topicCounts.get(label) ?? 0) + 1);
    }

    const scopedProgress = progressRows.filter((lp) => scopedUserIds.has(lp.owner_id));
    const completedLessonsCount = scopedProgress.filter((lp) => lp.status === 'completed').length;
    const quizScores = scopedProgress
      .map((lp) => lp.best_quiz_score_percent)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const averageQuizScore =
      quizScores.length > 0
        ? Math.round((quizScores.reduce((a, b) => a + b, 0) / quizScores.length) * 10) / 10
        : null;

    const scopedEvents = telemetryRows.filter((ev) => scopedUserIds.has(ev.user_id));
    const eventCounts = new Map<string, number>();
    for (const ev of scopedEvents) {
      eventCounts.set(ev.event_type, (eventCounts.get(ev.event_type) ?? 0) + 1);
    }

    return {
      includeTestAccounts,
      scope,
      totalEvents: scopedEvents.length,
      totalLessonsTracked: scopedProgress.length,
      completedLessonsCount,
      averageQuizScore,
      topDisciplines: Array.from(disciplineCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 8)
        .map(([label, count]) => ({ label, category: 'discipline', count })),
      topTopics: Array.from(topicCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 8)
        .map(([label, count]) => ({ label, category: 'topic', count })),
      eventTypeBreakdown: Array.from(eventCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([eventType, count]) => ({ eventType, count })),
      recentEvents: scopedEvents.slice(0, 50).map((ev) => {
        const u = userMap.get(ev.user_id);
        return {
          id: ev.id,
          userId: ev.user_id,
          userName: u?.name || 'Estudante Kudula',
          userEmail: u?.email || '',
          eventType: ev.event_type,
          courseTitle: ev.course_id ? (courseMap.get(ev.course_id) ?? null) : null,
          lessonTitle: ev.lesson_id ? (lessonMap.get(ev.lesson_id) ?? null) : null,
          scorePercent: parseScoreFromTelemetryResult(ev.result),
          durationSeconds:
            ev.duration_ms !== null && ev.duration_ms !== undefined
              ? Math.max(0, Math.round(ev.duration_ms / 1000))
              : null,
          createdAt: toIso(ev.timestamp) ?? nowIso,
        };
      }),
      generatedAt: nowIso,
    };
  }

  return {
    includeTestAccounts,
    scope,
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
export async function buildAdminTelemetryCsv(
  scopeOrIncludeTest: AdminAccountScope | boolean,
): Promise<string> {
  const scope = resolveScopeFromInput(scopeOrIncludeTest);
  const [overview, telemetry] = await Promise.all([
    getAdminOverviewMetrics(scope),
    getAdminAcademicTelemetry(scope),
  ]);

  const lines: string[] = [];
  const pushRow = (cells: Array<string | number | boolean | null | undefined>) => {
    lines.push(cells.map((c) => escapeCsvCell(c)).join(','));
  };

  pushRow(['Kudula Learning Studio — Relatório Executivo & Telemetria Académica']);
  pushRow(['Gerado em (UTC)', overview.generatedAt]);
  pushRow([
    'Âmbito de Contas',
    scope === 'demo'
      ? 'Apenas contas Demo / Teste'
      : scope === 'all'
        ? 'Todas as contas (reais + demo/teste)'
        : 'Apenas contas reais (exclui demo/teste)',
  ]);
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
