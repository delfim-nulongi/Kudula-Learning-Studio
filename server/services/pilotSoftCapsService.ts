/**
 * Kudula Learning Studio — Pilot Mode Soft Caps Service (`plan_tier = 'pilot'`)
 *
 * Enforces 4 lightweight soft caps EXCLUSIVELY for organizations with `plan_tier = 'pilot'`:
 *   1. Tutor Kudu daily per-user message limit (default: 25/day)
 *   2. AI Quiz / Simulado daily per-user generation limit (default: 3/day)
 *   3. Official PDF manuals cap (default: 15 active official PDFs, max 20 MB per file)
 *   4. Organization rolling 30-day AI soft cap (default: 500 AI questions OR 50 quizzes)
 *
 * Individual prepaid subscriptions and non-pilot organizations (`institutional`, `corporate`,
 * `enterprise`) are never affected by these caps.
 */
import crypto from 'node:crypto';
import type {
  PilotLimitsConfig,
  PilotUsageSnapshot,
  UserProfile,
} from '../../src/types/contracts.ts';
import { dbQuery, isDatabaseReady } from '../db/postgres.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import {
  resolveInstitutionalDatasetInternal,
  supabaseRestGetInternal,
  supabaseRestInsertInternal,
  type OrgRecord,
} from './institutionalService.ts';
import { resolveEffectiveSubscription } from './monetizationService.ts';
import { getSupabaseServiceConfig } from './supabaseAccountPersistence.ts';

export type PilotUsageEventKind = 'tutor_question' | 'quiz_generated';

export const DEFAULT_PILOT_LIMITS: PilotLimitsConfig = {
  tutor_messages_per_user_daily: 25,
  quizzes_per_user_daily: 3,
  max_official_pdfs: 15,
  max_pdf_size_mb: 20,
  org_ai_questions_monthly: 500,
  org_quizzes_monthly: 50,
};

function clampPositiveInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function normalizePilotLimits(raw: unknown): PilotLimitsConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PILOT_LIMITS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    tutor_messages_per_user_daily: clampPositiveInt(
      obj.tutor_messages_per_user_daily,
      DEFAULT_PILOT_LIMITS.tutor_messages_per_user_daily,
      1,
      5000,
    ),
    quizzes_per_user_daily: clampPositiveInt(
      obj.quizzes_per_user_daily,
      DEFAULT_PILOT_LIMITS.quizzes_per_user_daily,
      1,
      500,
    ),
    max_official_pdfs: clampPositiveInt(
      obj.max_official_pdfs,
      DEFAULT_PILOT_LIMITS.max_official_pdfs,
      1,
      500,
    ),
    max_pdf_size_mb: clampPositiveInt(
      obj.max_pdf_size_mb,
      DEFAULT_PILOT_LIMITS.max_pdf_size_mb,
      1,
      200,
    ),
    org_ai_questions_monthly: clampPositiveInt(
      obj.org_ai_questions_monthly,
      DEFAULT_PILOT_LIMITS.org_ai_questions_monthly,
      1,
      100000,
    ),
    org_quizzes_monthly: clampPositiveInt(
      obj.org_quizzes_monthly,
      DEFAULT_PILOT_LIMITS.org_quizzes_monthly,
      1,
      10000,
    ),
  };
}

export function mergePilotLimits(
  current: PilotLimitsConfig,
  patch: Partial<PilotLimitsConfig> | undefined,
): PilotLimitsConfig {
  if (!patch) return { ...current };
  return normalizePilotLimits({
    ...current,
    ...patch,
  });
}

// ----------------------------------------------------------------------------
// In-memory pilot usage log (preview fallback + immediate fallback when
// `public.pilot_usage_events` table is not yet migrated in Supabase)
// ----------------------------------------------------------------------------

interface MemoryPilotUsageEvent {
  id: string;
  organizationId: string;
  userId: string;
  eventKind: PilotUsageEventKind;
  createdAt: string;
}

const memoryPilotUsageEvents: MemoryPilotUsageEvent[] = [];

function startOfTodayUtcIso(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

function thirtyDaysAgoIso(): string {
  return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
}

async function persistUsageEvent(
  source: 'postgres' | 'supabase_rest' | 'memory',
  event: MemoryPilotUsageEvent,
): Promise<void> {
  if (source === 'postgres' && isDatabaseReady()) {
    try {
      await dbQuery(
        `INSERT INTO public.pilot_usage_events (id, organization_id, user_id, event_kind, created_at)
         VALUES ($1, $2, $3, $4, $5::timestamptz)`,
        [event.id, event.organizationId, event.userId, event.eventKind, event.createdAt],
      );
      return;
    } catch {
      // Table may not be migrated yet — fall back cleanly to memory counter
    }
  } else if (source === 'supabase_rest' && getSupabaseServiceConfig() !== null) {
    const inserted = await supabaseRestInsertInternal('pilot_usage_events', {
      id: event.id,
      organization_id: event.organizationId,
      user_id: event.userId,
      event_kind: event.eventKind,
      created_at: event.createdAt,
    });
    if (inserted) return;
  }

  memoryPilotUsageEvents.push(event);
  if (memoryPilotUsageEvents.length > 5000) {
    memoryPilotUsageEvents.splice(0, memoryPilotUsageEvents.length - 5000);
  }
}

async function countOrgAndUserUsage(params: {
  source: 'postgres' | 'supabase_rest' | 'memory';
  organizationId: string;
  userId?: string;
  fallbackQuestionEventsLast30d?: number;
}): Promise<{
  orgAiQuestionsLast30d: number;
  orgQuizzesLast30d: number;
  userTutorMessagesToday: number;
  userQuizzesToday: number;
}> {
  const todayIso = startOfTodayUtcIso();
  const todayMs = new Date(todayIso).getTime();
  const monthIso = thirtyDaysAgoIso();
  const monthMs = new Date(monthIso).getTime();

  let dbOrgQuestions = 0;
  let dbOrgQuizzes = 0;
  let dbUserTutorToday = 0;
  let dbUserQuizzesToday = 0;
  let readFromUsageTable = false;

  if (params.source === 'postgres' && isDatabaseReady()) {
    try {
      const [orgRes, userRes, deptQRes] = await Promise.all([
        dbQuery<{ event_kind: PilotUsageEventKind; cnt: string }>(
          `SELECT event_kind, COUNT(*)::text AS cnt
             FROM public.pilot_usage_events
            WHERE organization_id = $1 AND created_at >= $2::timestamptz
            GROUP BY event_kind`,
          [params.organizationId, monthIso],
        ),
        params.userId
          ? dbQuery<{ event_kind: PilotUsageEventKind; cnt: string }>(
              `SELECT event_kind, COUNT(*)::text AS cnt
                 FROM public.pilot_usage_events
                WHERE organization_id = $1 AND user_id = $2 AND created_at >= $3::timestamptz
                GROUP BY event_kind`,
              [params.organizationId, params.userId, todayIso],
            )
          : Promise.resolve({ rows: [] as Array<{ event_kind: PilotUsageEventKind; cnt: string }> }),
        dbQuery<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt
             FROM public.department_learning_events
            WHERE organization_id = $1 AND event_type = 'question' AND created_at >= $2::timestamptz`,
          [params.organizationId, monthIso],
        ).catch(() => ({ rows: [{ cnt: '0' }] })),
      ]);

      readFromUsageTable = true;
      for (const r of orgRes.rows) {
        if (r.event_kind === 'tutor_question') dbOrgQuestions += Number(r.cnt ?? 0);
        if (r.event_kind === 'quiz_generated') dbOrgQuizzes += Number(r.cnt ?? 0);
      }
      for (const r of userRes.rows) {
        if (r.event_kind === 'tutor_question') dbUserTutorToday += Number(r.cnt ?? 0);
        if (r.event_kind === 'quiz_generated') dbUserQuizzesToday += Number(r.cnt ?? 0);
      }
      // Include historical institutional Tutor Kudu questions recorded in department_learning_events
      const deptQuestions = Number(deptQRes.rows[0]?.cnt ?? 0);
      dbOrgQuestions = Math.max(dbOrgQuestions, deptQuestions);
    } catch {
      readFromUsageTable = false;
    }
  } else if (params.source === 'supabase_rest' && getSupabaseServiceConfig() !== null) {
    const encodedOrg = encodeURIComponent(params.organizationId);
    const encodedMonth = encodeURIComponent(monthIso);
    const [usageRows, deptQRows] = await Promise.all([
      supabaseRestGetInternal<Record<string, unknown>>(
        `pilot_usage_events?organization_id=eq.${encodedOrg}&created_at=gte.${encodedMonth}&select=user_id,event_kind,created_at&limit=5000`,
      ),
      supabaseRestGetInternal<Record<string, unknown>>(
        `department_learning_events?organization_id=eq.${encodedOrg}&event_type=eq.question&created_at=gte.${encodedMonth}&select=id&limit=5000`,
      ),
    ]);

    if (usageRows) {
      readFromUsageTable = true;
      for (const row of usageRows) {
        const kind = row.event_kind as PilotUsageEventKind;
        const ts = new Date(String(row.created_at ?? '')).getTime();
        const uid = String(row.user_id ?? '');
        if (kind === 'tutor_question') {
          dbOrgQuestions += 1;
          if (params.userId && uid === params.userId && ts >= todayMs) {
            dbUserTutorToday += 1;
          }
        } else if (kind === 'quiz_generated') {
          dbOrgQuizzes += 1;
          if (params.userId && uid === params.userId && ts >= todayMs) {
            dbUserQuizzesToday += 1;
          }
        }
      }
    }
    if (deptQRows) {
      dbOrgQuestions = Math.max(dbOrgQuestions, deptQRows.length);
    }
  }

  // Merge in-memory events (used in preview mode or when pilot_usage_events table isn't migrated yet)
  let memOrgQuestions = 0;
  let memOrgQuizzes = 0;
  let memUserTutorToday = 0;
  let memUserQuizzesToday = 0;

  if (!readFromUsageTable) {
    for (const ev of memoryPilotUsageEvents) {
      if (ev.organizationId !== params.organizationId) continue;
      const ts = new Date(ev.createdAt).getTime();
      if (ts < monthMs) continue;
      if (ev.eventKind === 'tutor_question') {
        memOrgQuestions += 1;
        if (params.userId && ev.userId === params.userId && ts >= todayMs) {
          memUserTutorToday += 1;
        }
      } else if (ev.eventKind === 'quiz_generated') {
        memOrgQuizzes += 1;
        if (params.userId && ev.userId === params.userId && ts >= todayMs) {
          memUserQuizzesToday += 1;
        }
      }
    }
  }

  const fallbackQ = params.fallbackQuestionEventsLast30d ?? 0;

  return {
    orgAiQuestionsLast30d: Math.max(dbOrgQuestions, fallbackQ) + memOrgQuestions,
    orgQuizzesLast30d: dbOrgQuizzes + memOrgQuizzes,
    userTutorMessagesToday: dbUserTutorToday + memUserTutorToday,
    userQuizzesToday: dbUserQuizzesToday + memUserQuizzesToday,
  };
}

export function buildPilotUsageSnapshot(params: {
  limits: PilotLimitsConfig;
  officialPdfsCount: number;
  orgAiQuestionsLast30d: number;
  orgQuizzesLast30d: number;
  userTutorMessagesToday?: number;
  userQuizzesToday?: number;
}): PilotUsageSnapshot {
  const orgQuestionsCapReached =
    params.orgAiQuestionsLast30d >= params.limits.org_ai_questions_monthly;
  const orgQuizzesCapReached = params.orgQuizzesLast30d >= params.limits.org_quizzes_monthly;
  const officialPdfsCapReached = params.officialPdfsCount >= params.limits.max_official_pdfs;

  return {
    officialPdfsCount: params.officialPdfsCount,
    orgAiQuestionsLast30d: params.orgAiQuestionsLast30d,
    orgQuizzesLast30d: params.orgQuizzesLast30d,
    userTutorMessagesToday: params.userTutorMessagesToday,
    userQuizzesToday: params.userQuizzesToday,
    orgQuestionsCapReached,
    orgQuizzesCapReached,
    orgAiCapReached: orgQuestionsCapReached || orgQuizzesCapReached,
    officialPdfsCapReached,
  };
}

export async function getPilotUsageForOrg(params: {
  source: 'postgres' | 'supabase_rest' | 'memory';
  org: OrgRecord;
  officialPdfsCount: number;
  userId?: string;
  fallbackQuestionEventsLast30d?: number;
}): Promise<PilotUsageSnapshot> {
  const counts = await countOrgAndUserUsage({
    source: params.source,
    organizationId: params.org.id,
    userId: params.userId,
    fallbackQuestionEventsLast30d: params.fallbackQuestionEventsLast30d,
  });

  return buildPilotUsageSnapshot({
    limits: params.org.pilotLimits,
    officialPdfsCount: params.officialPdfsCount,
    orgAiQuestionsLast30d: counts.orgAiQuestionsLast30d,
    orgQuizzesLast30d: counts.orgQuizzesLast30d,
    userTutorMessagesToday: params.userId ? counts.userTutorMessagesToday : undefined,
    userQuizzesToday: params.userId ? counts.userQuizzesToday : undefined,
  });
}

// ----------------------------------------------------------------------------
// Cap 3: Official PDF Uploads (Active Official Count + Max File Size in MB)
// ----------------------------------------------------------------------------

export function assertPilotOfficialPdfUploadAllowed(params: {
  org: OrgRecord;
  activeOfficialPdfsCount: number;
  fileSizeBytes?: number;
}): void {
  if (params.org.planTier !== 'pilot') return;

  const limits = params.org.pilotLimits;

  if (
    typeof params.fileSizeBytes === 'number' &&
    params.fileSizeBytes > limits.max_pdf_size_mb * 1024 * 1024
  ) {
    throw new ApiProblemError({
      status: 413,
      code: 'PILOT_PDF_SIZE_EXCEEDED',
      title: `Ficheiro excede o limite do Modo Piloto (${limits.max_pdf_size_mb} MB)`,
      detail: `No modo piloto, cada manual oficial em PDF pode ter até ${limits.max_pdf_size_mb} MB. Comprima o ficheiro ou contacte a equipa comercial da Kudula para aumentar a capacidade.`,
    });
  }

  if (params.activeOfficialPdfsCount >= limits.max_official_pdfs) {
    throw new ApiProblemError({
      status: 403,
      code: 'PILOT_PDF_LIMIT_REACHED',
      title: `Limite de manuais oficiais do piloto atingido (${params.activeOfficialPdfsCount}/${limits.max_official_pdfs})`,
      detail: `O modo piloto inclui até ${limits.max_official_pdfs} manuais oficiais activos (is_official = true). Arquive um manual antigo ou fale com a nossa equipa comercial para desbloquear mais capacidade.`,
    });
  }
}

// ----------------------------------------------------------------------------
// Resolve whether an authenticated user is subject to a Pilot Organization's
// AI soft caps (Tutor Kudu & Quiz generation).
// Never impacts pure individual users, users with an active paid individual
// subscription, or users belonging to a paid organization (`plan_tier !== 'pilot'`).
// ----------------------------------------------------------------------------

async function resolveGoverningPilotOrgForUser(user: UserProfile): Promise<{
  source: 'postgres' | 'supabase_rest' | 'memory';
  org: OrgRecord;
  fallbackQuestionEventsLast30d: number;
} | null> {
  // Never restrict global platform admins during personal work
  if (user.role === 'admin') return null;

  const { dataset, source } = await resolveInstitutionalDatasetInternal();
  const activeMemberships = dataset.members.filter((m) => m.isActive && m.userId === user.id);
  if (activeMemberships.length === 0) return null;

  const orgById = new Map(dataset.organizations.map((o) => [o.id, o]));
  const activeOrgs = activeMemberships
    .map((m) => orgById.get(m.organizationId))
    .filter((o): o is OrgRecord => Boolean(o && o.isActive));

  if (activeOrgs.length === 0) return null;

  // If the user belongs to ANY paid organization, do not apply pilot caps
  if (activeOrgs.some((o) => o.planTier !== 'pilot')) return null;

  // Never interfere with the user's paid individual prepaid cycle
  try {
    const individualSub = await resolveEffectiveSubscription(user.id);
    if (individualSub.planCode !== 'free') {
      return null;
    }
  } catch {
    // Ignore billing lookup failures and evaluate pilot org cap
  }

  const pilotOrg = activeOrgs[0];
  const monthMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const fallbackQuestionEventsLast30d = dataset.events.filter(
    (e) =>
      e.organizationId === pilotOrg.id &&
      e.eventType === 'question' &&
      new Date(e.createdAt).getTime() >= monthMs,
  ).length;

  return { source, org: pilotOrg, fallbackQuestionEventsLast30d };
}

// ----------------------------------------------------------------------------
// Cap 1 & Cap 4: Tutor Kudu Daily Per-User + Org 30-Day AI Soft Cap
// ----------------------------------------------------------------------------

export async function assertPilotTutorQuotaForUser(user: UserProfile): Promise<void> {
  const governing = await resolveGoverningPilotOrgForUser(user);
  if (!governing) return;

  const { source, org, fallbackQuestionEventsLast30d } = governing;
  const counts = await countOrgAndUserUsage({
    source,
    organizationId: org.id,
    userId: user.id,
    fallbackQuestionEventsLast30d,
  });

  if (counts.orgAiQuestionsLast30d >= org.pilotLimits.org_ai_questions_monthly) {
    throw new ApiProblemError({
      status: 429,
      code: 'PILOT_ORG_AI_CAP_REACHED',
      title: 'Volume de IA do piloto atingido',
      detail:
        'A tua equipa atingiu o volume de IA incluído no piloto — fala connosco para desbloquear mais capacidade.',
    });
  }

  if (counts.userTutorMessagesToday >= org.pilotLimits.tutor_messages_per_user_daily) {
    throw new ApiProblemError({
      status: 429,
      code: 'PILOT_TUTOR_DAILY_LIMIT_REACHED',
      title: 'Limite diário do Modo Piloto atingido',
      detail:
        'Atingiste o limite diário de perguntas do modo piloto. Volta amanhã ou fala com o teu administrador.',
    });
  }
}

// ----------------------------------------------------------------------------
// Cap 2 & Cap 4: Quizzes / Simulados Daily Per-User + Org 30-Day Soft Cap
// ----------------------------------------------------------------------------

export async function assertPilotQuizQuotaForUser(user: UserProfile): Promise<void> {
  const governing = await resolveGoverningPilotOrgForUser(user);
  if (!governing) return;

  const { source, org, fallbackQuestionEventsLast30d } = governing;
  const counts = await countOrgAndUserUsage({
    source,
    organizationId: org.id,
    userId: user.id,
    fallbackQuestionEventsLast30d,
  });

  if (counts.orgQuizzesLast30d >= org.pilotLimits.org_quizzes_monthly) {
    throw new ApiProblemError({
      status: 429,
      code: 'PILOT_ORG_QUIZ_CAP_REACHED',
      title: 'Volume de IA do piloto atingido',
      detail:
        'A tua equipa atingiu o volume de IA incluído no piloto — fala connosco para desbloquear mais capacidade.',
    });
  }

  if (counts.userQuizzesToday >= org.pilotLimits.quizzes_per_user_daily) {
    throw new ApiProblemError({
      status: 429,
      code: 'PILOT_QUIZ_DAILY_LIMIT_REACHED',
      title: 'Limite diário de simulados do Modo Piloto atingido',
      detail: `Atingiste o limite diário de ${org.pilotLimits.quizzes_per_user_daily} simulados no modo piloto. Volta amanhã para gerar novos simulados ou fala com o teu administrador.`,
    });
  }
}

// ----------------------------------------------------------------------------
// Usage Event Recording (called after successful Tutor Kudu or Quiz generation)
// ----------------------------------------------------------------------------

export async function recordPilotUsageEventForUser(
  user: UserProfile,
  eventKind: PilotUsageEventKind,
): Promise<void> {
  try {
    const governing = await resolveGoverningPilotOrgForUser(user);
    if (!governing) return;

    await persistUsageEvent(governing.source, {
      id: crypto.randomUUID(),
      organizationId: governing.org.id,
      userId: user.id,
      eventKind,
      createdAt: new Date().toISOString(),
    });
  } catch {
    // Non-blocking telemetry persistence
  }
}
