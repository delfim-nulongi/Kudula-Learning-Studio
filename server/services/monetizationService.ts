/**
 * Kudula Local Monetization Service (Prepaid Zero-Debt Architecture)
 *
 * Implements:
 * - Official Prepaid Pricing Table (Kwanzas — Kz, zero recurring debt):
 *     * Free (`free` / `plan_tier = 'free'`): 0 Kz
 *     * Passe Modo Exame (`exam_pass_7d` / `plan_tier = 'exam_mode'`): 5.000 Kz / 7 dias (168h)
 *     * Base / Académico (`essential` / `plan_tier = 'academic'`): 15.000 Kz / 30 dias (720h)
 *     * Pro / Avançado (`pro` / `plan_tier = 'pro'`): 20.000 Kz / 30 dias (720h)
 *     * Premium / Profissional (`premium` / `plan_tier = 'premium'`): 30.000 Kz / 30 dias (720h)
 * - Automatic Silent Zero-Debt Expiration: whenever NOW() > plan_expires_at (and not unlimited),
 *   automatically reverts the account to `free` without creating invoices, debt, or deleting user data.
 * - Multicaixa Express payment proof upload (PDF/JPG/PNG magic-byte validated -> private `payment-proofs` bucket)
 * - Immediate 24h Trust Liberation (`pending_verification`) + 1-click Admin Approve/Reject
 */
import crypto from 'node:crypto';
import path from 'node:path';
import type {
  AdminPaymentProofRecord,
  BillingPlanLimits,
  BillingStatusSnapshot,
  BillingUsageSummary,
  ExamModeKind,
  MonetizationPlanId,
  PaidMonetizationPlanId,
  PaymentProofRecord,
  PaymentProofStatus,
  PrepaidPlanTier,
  UserBillingStatus,
  UserProfile,
} from '../../src/types/contracts.ts';
import { dbQuery, isDatabaseReady, withDbTransaction } from '../db/postgres.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { foundationStore } from '../repositories/store.ts';
import { structuredLogger } from './logger.ts';
import { getStorageObject, putStorageObject } from './storageService.ts';
import { getSupabaseServiceConfig } from './supabaseAccountPersistence.ts';
import { countActiveDocumentsForOwnerFromSupabaseOrPostgres } from './supabaseDocumentPersistence.ts';

export const MAX_PROOF_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const TRUST_LIBERATION_HOURS = 24;
const EXAM_PASS_DURATION_HOURS = 7 * 24; // 168 hours (7 dias)
const PREPAID_30D_DURATION_HOURS = 30 * 24; // 720 hours (30 dias)

// Founder / admin email allowlist (augmented by process.env.ADMIN_EMAILS)
const DEFAULT_FOUNDER_EMAILS = ['startupnulongi@gmail.com'];

export interface CanonicalPlanRule {
  planId: MonetizationPlanId;
  planTier: PrepaidPlanTier;
  name: string;
  priceKz: number;
  durationHours: number | null;
  limits: BillingPlanLimits;
}

export function planCodeToTier(code: MonetizationPlanId | string | null | undefined): PrepaidPlanTier {
  if (code === 'exam_pass_7d' || code === 'pass_7d' || code === 'exam_mode') return 'exam_mode';
  if (code === 'essential' || code === 'academic') return 'academic';
  if (code === 'pro') return 'pro';
  if (code === 'premium') return 'premium';
  return 'free';
}

export function planTierToCode(tier: PrepaidPlanTier | string | null | undefined): MonetizationPlanId {
  if (tier === 'exam_mode' || tier === 'exam_pass_7d' || tier === 'pass_7d') return 'exam_pass_7d';
  if (tier === 'academic' || tier === 'essential') return 'essential';
  if (tier === 'pro') return 'pro';
  if (tier === 'premium') return 'premium';
  return 'free';
}

export const PLAN_RULES: Record<MonetizationPlanId, CanonicalPlanRule> = {
  free: {
    planId: 'free',
    planTier: 'free',
    name: 'Plano Grátis (Free)',
    priceKz: 0,
    durationHours: null,
    limits: {
      maxDocuments: 3,
      maxPagesPerDocument: 50,
      maxExamSolves: 3, // Preview mode (up to 3 questions per solve)
      maxExamMaterials: 6, // Preview mode (first 5 questions on Q&A, screen-only)
      maxVoiceSeconds: 2 * 60, // 2 minutes trial
      maxTutorMessagesPerDay: 25,
      examModePreviewOnly: true,
      pdfExportAllowed: false,
      qaQuestionCount: 5,
      examSolveMaxQuestions: 3,
    },
  },
  exam_pass_7d: {
    planId: 'exam_pass_7d',
    planTier: 'exam_mode',
    name: 'Passe Modo Exame (7 Dias)',
    priceKz: 5000,
    durationHours: EXAM_PASS_DURATION_HOURS,
    limits: {
      maxDocuments: 15,
      maxPagesPerDocument: 150,
      maxExamSolves: 10,
      maxExamMaterials: 20, // Combined 20 P&R + Folha de Revisão de Véspera over 7 days
      maxVoiceSeconds: 20 * 60, // 20 minutes over 7 days
      maxTutorMessagesPerDay: 100,
      examModePreviewOnly: false,
      pdfExportAllowed: true,
      qaQuestionCount: 20,
      examSolveMaxQuestions: null,
    },
  },
  essential: {
    planId: 'essential',
    planTier: 'academic',
    name: 'Base / Académico',
    priceKz: 15000,
    durationHours: PREPAID_30D_DURATION_HOURS,
    limits: {
      maxDocuments: 20,
      maxPagesPerDocument: 300,
      maxExamSolves: 30,
      maxExamMaterials: 60,
      maxVoiceSeconds: 60 * 60, // 60 min / 30 days
      maxTutorMessagesPerDay: 250,
      examModePreviewOnly: false,
      pdfExportAllowed: true,
      qaQuestionCount: 20,
      examSolveMaxQuestions: null,
    },
  },
  pro: {
    planId: 'pro',
    planTier: 'pro',
    name: 'Pro / Avançado',
    priceKz: 20000,
    durationHours: PREPAID_30D_DURATION_HOURS,
    limits: {
      maxDocuments: 50,
      maxPagesPerDocument: 500,
      maxExamSolves: 80,
      maxExamMaterials: 150,
      maxVoiceSeconds: 180 * 60, // 180 min / 30 days
      maxTutorMessagesPerDay: 500,
      examModePreviewOnly: false,
      pdfExportAllowed: true,
      qaQuestionCount: 20,
      examSolveMaxQuestions: null,
    },
  },
  premium: {
    planId: 'premium',
    planTier: 'premium',
    name: 'Premium / Profissional',
    priceKz: 30000,
    durationHours: PREPAID_30D_DURATION_HOURS,
    limits: {
      maxDocuments: 100,
      maxPagesPerDocument: 1000,
      maxExamSolves: 200,
      maxExamMaterials: 400,
      maxVoiceSeconds: 360 * 60, // 360 min / 30 days
      maxTutorMessagesPerDay: 1000,
      examModePreviewOnly: false,
      pdfExportAllowed: true,
      qaQuestionCount: 20,
      examSolveMaxQuestions: null,
    },
  },
};

export type BillingUsageEventType =
  | 'document_upload'
  | 'exam_solve'
  | 'exam_material'
  | 'voice_seconds'
  | 'tutor_message';

interface StoredUserSubscriptionState {
  userId: string;
  planCode: MonetizationPlanId;
  planTier: PrepaidPlanTier;
  planStatus: UserBillingStatus;
  planStartedAt: string | null;
  planExpiresAt: string | null;
  autoRenew: false;
  isUnlimited: boolean;
  lastPaidPlanTier: PrepaidPlanTier | null;
  lastExpiredAt: string | null;
  downgradedToFreeNow?: boolean;
  isAdmin: boolean;
}

interface StoredProofInternal extends PaymentProofRecord {
  storageObjectKey: string;
}

interface StoredUsageEvent {
  id: string;
  userId: string;
  eventType: BillingUsageEventType;
  quantity: number;
  planCode: MonetizationPlanId;
  referenceId: string | null;
  createdAt: string;
}

// In-memory fallback stores (used seamlessly if PostgreSQL is temporarily unavailable in dev)
const memorySubscriptions = new Map<string, StoredUserSubscriptionState>();
const memoryProofs = new Map<string, StoredProofInternal>();
const memoryUsageEvents: StoredUsageEvent[] = [];

function getConfiguredAdminEmails(): Set<string> {
  const emails = new Set<string>(DEFAULT_FOUNDER_EMAILS.map((e) => e.toLowerCase()));
  const raw = process.env.ADMIN_EMAILS?.trim();
  if (raw) {
    for (const part of raw.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) emails.add(cleaned);
    }
  }
  return emails;
}

/**
 * Strict Admin Verification: confirms directly against public.users that role === 'admin'
 * (falling back to foundationStore.userRepo only when PostgreSQL is unavailable in local/CI tests).
 */
export async function isAdminUser(user: Pick<UserProfile, 'id' | 'email' | 'role'>): Promise<boolean> {
  if (isDatabaseReady()) {
    try {
      const res = await dbQuery<{ role: string | null }>(
        `SELECT role FROM public.users WHERE id = $1 LIMIT 1`,
        [user.id],
      );
      const row = res.rows[0];
      return row?.role === 'admin';
    } catch {
      return false;
    }
  }
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    try {
      const isJwt = supabaseCfg.serviceRoleKey.split('.').length === 3;
      const headers: Record<string, string> = {
        apikey: supabaseCfg.serviceRoleKey,
        Accept: 'application/json',
      };
      if (isJwt) {
        headers.Authorization = `Bearer ${supabaseCfg.serviceRoleKey}`;
      }
      const res = await fetch(
        `${supabaseCfg.url}/rest/v1/users?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`,
        { method: 'GET', headers },
      );
      if (res.ok) {
        const rows = (await res.json().catch(() => [])) as Array<{ role?: string | null }>;
        return rows[0]?.role === 'admin';
      }
    } catch {
      return false;
    }
  }
  const stored = foundationStore.userRepo.findById(user.id);
  return (stored?.role ?? user.role) === 'admin';
}

export function syncMemorySubscription(params: {
  userId: string;
  planCode: MonetizationPlanId;
  planStatus: UserBillingStatus;
  planStartedAt: string | null;
  planExpiresAt: string | null;
  isUnlimited?: boolean;
  lastPaidPlanTier?: PrepaidPlanTier | null;
  lastExpiredAt?: string | null;
}): void {
  const prev = memorySubscriptions.get(params.userId);
  const derivedUnlimited =
    typeof params.isUnlimited === 'boolean'
      ? params.isUnlimited
      : params.planStatus === 'active' &&
        params.planCode !== 'free' &&
        params.planExpiresAt === null;
  const planTier = planCodeToTier(params.planCode);
  memorySubscriptions.set(params.userId, {
    userId: params.userId,
    planCode: params.planCode,
    planTier,
    planStatus: params.planStatus,
    planStartedAt: params.planStartedAt,
    planExpiresAt: derivedUnlimited ? null : params.planExpiresAt,
    autoRenew: false,
    isUnlimited: derivedUnlimited,
    lastPaidPlanTier:
      params.lastPaidPlanTier !== undefined
        ? params.lastPaidPlanTier
        : prev?.lastPaidPlanTier ?? null,
    lastExpiredAt:
      params.lastExpiredAt !== undefined ? params.lastExpiredAt : prev?.lastExpiredAt ?? null,
    isAdmin: prev?.isAdmin ?? false,
  });
}

export function getMemorySubscription(userId: string): StoredUserSubscriptionState | undefined {
  return memorySubscriptions.get(userId);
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

function buildProofProxyUrl(proofId: string): string {
  return `/api/v1/billing/payment-proofs/${encodeURIComponent(proofId)}/file`;
}

function mapProofRow(row: {
  id: string;
  user_id: string;
  plan_id: string;
  amount_kz: number;
  reference_code: string;
  proof_url: string;
  proof_mime_type: string;
  proof_filename: string;
  payer_phone: string | null;
  status: string;
  reviewed_by: string | null;
  reviewed_at: Date | string | null;
  rejection_reason: string | null;
  created_at: Date | string;
  expires_at: Date | string;
}): StoredProofInternal {
  const planId = normalizePlanCode(row.plan_id) as PaidMonetizationPlanId;
  const createdIso =
    row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at);
  const expiresIso =
    row.expires_at instanceof Date ? row.expires_at.toISOString() : String(row.expires_at);
  const reviewedIso = row.reviewed_at
    ? row.reviewed_at instanceof Date
      ? row.reviewed_at.toISOString()
      : String(row.reviewed_at)
    : null;

  return {
    id: row.id,
    userId: row.user_id,
    planId,
    planName: PLAN_RULES[planId]?.name ?? planId,
    amountKz: Number(row.amount_kz),
    referenceCode: row.reference_code,
    proofUrl: buildProofProxyUrl(row.id),
    storageObjectKey: row.proof_url,
    proofMimeType: row.proof_mime_type || 'application/pdf',
    proofFilename: row.proof_filename || 'comprovativo.pdf',
    payerPhone: row.payer_phone ?? null,
    status: (row.status as PaymentProofStatus) || 'pending_verification',
    reviewedBy: row.reviewed_by ?? null,
    reviewedAt: reviewedIso,
    rejectionReason: row.rejection_reason ?? null,
    createdAt: createdIso,
    expiresAt: expiresIso,
  };
}

function toPublicProof(proof: StoredProofInternal): PaymentProofRecord {
  const { storageObjectKey: _hidden, ...publicRecord } = proof;
  return publicRecord;
}

/**
 * Validates binary magic bytes of uploaded Multicaixa Express receipt (PDF, JPEG, or PNG).
 */
export function validatePaymentProofBinary(
  buffer: Buffer,
  originalFilename: string,
): { mimeType: 'application/pdf' | 'image/jpeg' | 'image/png'; ext: 'pdf' | 'jpg' | 'png' } {
  if (!buffer || buffer.length < 16) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_PROOF_FILE',
      title: 'Comprovativo inválido ou vazio',
      detail: 'Envie um talão válido em formato PDF, JPG ou PNG.',
    });
  }

  if (buffer.length > MAX_PROOF_FILE_BYTES) {
    throw new ApiProblemError({
      status: 413,
      code: 'PROOF_FILE_TOO_LARGE',
      title: 'Comprovativo demasiado grande',
      detail: 'O ficheiro do comprovativo deve ter no máximo 10 MB.',
    });
  }

  // %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return { mimeType: 'application/pdf', ext: 'pdf' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }

  const extHint = path.extname(originalFilename || '').toLowerCase();
  throw new ApiProblemError({
    status: 400,
    code: 'UNSUPPORTED_PROOF_FORMAT',
    title: 'Formato de comprovativo não suportado',
    detail: `Apenas são aceites comprovativos reais em PDF, JPG ou PNG (recebido: ${extHint || 'desconhecido'}).`,
  });
}

async function loadRawUserSubscriptionState(userId: string): Promise<StoredUserSubscriptionState> {
  if (isDatabaseReady()) {
    try {
      const res = await dbQuery<{
        plan_code: string | null;
        plan_tier: string | null;
        plan_status: string | null;
        plan_started_at: Date | string | null;
        plan_expires_at: Date | string | null;
        is_unlimited: boolean | null;
        last_paid_plan_tier: string | null;
        last_plan_expired_at: Date | string | null;
        is_admin: boolean | null;
      }>(
        `SELECT
           COALESCE(s.plan_code, u.plan_code, 'free') AS plan_code,
           COALESCE(s.plan_tier, u.plan_tier, 'free') AS plan_tier,
           COALESCE(s.status, u.plan_status, 'free') AS plan_status,
           COALESCE(s.plan_started_at, s.started_at, u.plan_started_at) AS plan_started_at,
           CASE
             WHEN s.user_id IS NOT NULL THEN COALESCE(s.plan_expires_at, s.expires_at)
             ELSE u.plan_expires_at
           END AS plan_expires_at,
           COALESCE(s.is_unlimited, FALSE) AS is_unlimited,
           COALESCE(s.last_paid_plan_tier, u.last_paid_plan_tier) AS last_paid_plan_tier,
           COALESCE(s.last_plan_expired_at, u.last_plan_expired_at) AS last_plan_expired_at,
           u.is_admin
         FROM public.users u
         LEFT JOIN public.user_subscriptions s ON s.user_id = u.id
         WHERE u.id = $1
         LIMIT 1`,
        [userId],
      );
      const row = res.rows[0];
      if (row) {
        const planCode =
          row.plan_code && row.plan_code !== 'free'
            ? normalizePlanCode(row.plan_code)
            : planTierToCode(row.plan_tier);
        const planTier = planCodeToTier(planCode);
        const planStatus = normalizePlanStatus(row.plan_status);
        const planExpiresAt = row.plan_expires_at
          ? row.plan_expires_at instanceof Date
            ? row.plan_expires_at.toISOString()
            : String(row.plan_expires_at)
          : null;
        const isUnlimited =
          planStatus === 'active' &&
          planCode !== 'free' &&
          (Boolean(row.is_unlimited) || planExpiresAt === null);
        const lastPaidPlanTier =
          row.last_paid_plan_tier && row.last_paid_plan_tier !== 'free'
            ? planCodeToTier(row.last_paid_plan_tier)
            : null;
        const lastExpiredAt = row.last_plan_expired_at
          ? row.last_plan_expired_at instanceof Date
            ? row.last_plan_expired_at.toISOString()
            : String(row.last_plan_expired_at)
          : null;

        return {
          userId,
          planCode,
          planTier,
          planStatus,
          planStartedAt: row.plan_started_at
            ? row.plan_started_at instanceof Date
              ? row.plan_started_at.toISOString()
              : String(row.plan_started_at)
            : null,
          planExpiresAt: isUnlimited ? null : planExpiresAt,
          autoRenew: false,
          isUnlimited,
          lastPaidPlanTier,
          lastExpiredAt,
          isAdmin: Boolean(row.is_admin),
        };
      }
    } catch (err) {
      structuredLogger.warn('billing.load_subscription_fallback', {
        userId,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    const supabaseCfg = getSupabaseServiceConfig();
    if (supabaseCfg) {
      try {
        const isJwt = supabaseCfg.serviceRoleKey.split('.').length === 3;
        const headers: Record<string, string> = {
          apikey: supabaseCfg.serviceRoleKey,
          Accept: 'application/json',
        };
        if (isJwt) {
          headers.Authorization = `Bearer ${supabaseCfg.serviceRoleKey}`;
        }

        const [userResRaw, subResRaw] = await Promise.all([
          fetch(
            `${supabaseCfg.url}/rest/v1/users?id=eq.${encodeURIComponent(userId)}&select=plan_code,plan_tier,plan_status,plan_started_at,plan_expires_at,auto_renew,last_paid_plan_tier,last_plan_expired_at,is_admin,role&limit=1`,
            { method: 'GET', headers },
          ),
          fetch(
            `${supabaseCfg.url}/rest/v1/user_subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=plan_code,plan_tier,status,started_at,expires_at,plan_started_at,plan_expires_at,auto_renew,is_unlimited,last_paid_plan_tier,last_plan_expired_at&limit=1`,
            { method: 'GET', headers },
          ),
        ]);

        type RawRestUserRow = {
          plan_code?: string | null;
          plan_tier?: string | null;
          plan_status?: string | null;
          plan_started_at?: string | null;
          plan_expires_at?: string | null;
          last_paid_plan_tier?: string | null;
          last_plan_expired_at?: string | null;
          is_admin?: boolean | null;
          role?: string | null;
        };
        type RawRestSubRow = {
          plan_code?: string | null;
          plan_tier?: string | null;
          status?: string | null;
          started_at?: string | null;
          expires_at?: string | null;
          plan_started_at?: string | null;
          plan_expires_at?: string | null;
          is_unlimited?: boolean | null;
          last_paid_plan_tier?: string | null;
          last_plan_expired_at?: string | null;
        };

        let uRow: RawRestUserRow | null = null;
        if (userResRaw.ok) {
          const rows = (await userResRaw.json().catch(() => [])) as RawRestUserRow[];
          uRow = rows[0] ?? null;
        } else if (userResRaw.status === 400) {
          // Graceful fallback if migration 008 columns haven't been applied in Supabase SQL Editor yet
          const fallbackUserRes = await fetch(
            `${supabaseCfg.url}/rest/v1/users?id=eq.${encodeURIComponent(userId)}&select=plan_code,plan_status,plan_started_at,plan_expires_at,is_admin,role&limit=1`,
            { method: 'GET', headers },
          );
          if (fallbackUserRes.ok) {
            const rows = (await fallbackUserRes.json().catch(() => [])) as RawRestUserRow[];
            uRow = rows[0] ?? null;
          }
        }

        let subRow: RawRestSubRow | null = null;
        if (subResRaw.ok) {
          const rows = (await subResRaw.json().catch(() => [])) as RawRestSubRow[];
          subRow = rows[0] ?? null;
        } else if (subResRaw.status === 400) {
          const fallbackSubRes = await fetch(
            `${supabaseCfg.url}/rest/v1/user_subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=plan_code,status,started_at,expires_at&limit=1`,
            { method: 'GET', headers },
          );
          if (fallbackSubRes.ok) {
            const rows = (await fallbackSubRes.json().catch(() => [])) as RawRestSubRow[];
            subRow = rows[0] ?? null;
          }
        }

        if (uRow) {
          const rawCode = subRow?.plan_code ?? uRow.plan_code;
          const rawTier = subRow?.plan_tier ?? uRow.plan_tier;
          const planCode =
            rawCode && rawCode !== 'free'
              ? normalizePlanCode(rawCode)
              : rawTier
                ? planTierToCode(rawTier)
                : 'free';
          const planTier = planCodeToTier(planCode);
          const planStatus = normalizePlanStatus(subRow?.status ?? uRow.plan_status);
          const planExpiresAt = subRow
            ? (subRow.plan_expires_at ?? subRow.expires_at ?? null)
            : (uRow.plan_expires_at ?? null);
          const isUnlimited =
            planStatus === 'active' &&
            planCode !== 'free' &&
            (Boolean(subRow?.is_unlimited) || planExpiresAt === null);
          const rawLastPaid = subRow?.last_paid_plan_tier ?? uRow.last_paid_plan_tier ?? null;
          const lastPaidPlanTier =
            rawLastPaid && rawLastPaid !== 'free' ? planCodeToTier(rawLastPaid) : null;

          return {
            userId,
            planCode,
            planTier,
            planStatus,
            planStartedAt:
              subRow?.plan_started_at ?? subRow?.started_at ?? uRow.plan_started_at ?? null,
            planExpiresAt: isUnlimited ? null : planExpiresAt,
            autoRenew: false,
            isUnlimited,
            lastPaidPlanTier,
            lastExpiredAt:
              subRow?.last_plan_expired_at ?? uRow.last_plan_expired_at ?? null,
            isAdmin: Boolean(uRow.is_admin || uRow.role === 'admin'),
          };
        }
      } catch {
        // Fallback to memory cache below
      }
    }
  }

  return (
    memorySubscriptions.get(userId) ?? {
      userId,
      planCode: 'free',
      planTier: 'free',
      planStatus: 'free',
      planStartedAt: null,
      planExpiresAt: null,
      autoRenew: false,
      isUnlimited: false,
      lastPaidPlanTier: null,
      lastExpiredAt: null,
      isAdmin: false,
    }
  );
}

async function persistUserSubscriptionState(state: StoredUserSubscriptionState): Promise<void> {
  memorySubscriptions.set(state.userId, state);
  const nowIso = new Date().toISOString();

  if (isDatabaseReady()) {
    try {
      await dbQuery(
        `UPDATE public.users
         SET plan_code = $2,
             plan_tier = $3,
             plan_status = $4,
             plan_started_at = $5,
             plan_expires_at = $6,
             auto_renew = FALSE,
             last_paid_plan_tier = COALESCE($7, last_paid_plan_tier),
             last_plan_expired_at = COALESCE($8, last_plan_expired_at),
             updated_at = NOW()
         WHERE id = $1`,
        [
          state.userId,
          state.planCode,
          state.planTier,
          state.planStatus,
          state.planStartedAt,
          state.planExpiresAt,
          state.lastPaidPlanTier,
          state.lastExpiredAt,
        ],
      );
      await dbQuery(
        `UPDATE public.user_subscriptions
         SET plan_code = $2,
             plan_tier = $3,
             status = $4,
             plan_started_at = $5,
             plan_expires_at = $6,
             expires_at = $6,
             auto_renew = FALSE,
             last_paid_plan_tier = COALESCE($7, last_paid_plan_tier),
             last_plan_expired_at = COALESCE($8, last_plan_expired_at),
             updated_at = NOW()
         WHERE user_id = $1`,
        [
          state.userId,
          state.planCode,
          state.planTier,
          state.planStatus,
          state.planStartedAt,
          state.planExpiresAt,
          state.lastPaidPlanTier,
          state.lastExpiredAt,
        ],
      );
    } catch {
      // Fallback if 008 columns don't exist yet on an older DB instance
      await dbQuery(
        `UPDATE public.users
         SET plan_code = $2,
             plan_status = $3,
             plan_started_at = $4,
             plan_expires_at = $5,
             updated_at = NOW()
         WHERE id = $1`,
        [state.userId, state.planCode, state.planStatus, state.planStartedAt, state.planExpiresAt],
      );
      await dbQuery(
        `UPDATE public.user_subscriptions
         SET plan_code = $2,
             status = $3,
             expires_at = $4,
             updated_at = NOW()
         WHERE user_id = $1`,
        [state.userId, state.planCode, state.planStatus, state.planExpiresAt],
      ).catch(() => {});
    }
    return;
  }

  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    const isJwt = supabaseCfg.serviceRoleKey.split('.').length === 3;
    const headers: Record<string, string> = {
      apikey: supabaseCfg.serviceRoleKey,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    };
    if (isJwt) {
      headers.Authorization = `Bearer ${supabaseCfg.serviceRoleKey}`;
    }

    const userFullPatch: Record<string, unknown> = {
      plan_code: state.planCode,
      plan_tier: state.planTier,
      plan_status: state.planStatus,
      plan_started_at: state.planStartedAt,
      plan_expires_at: state.planExpiresAt,
      auto_renew: false,
      updated_at: nowIso,
    };
    if (state.lastPaidPlanTier) userFullPatch.last_paid_plan_tier = state.lastPaidPlanTier;
    if (state.lastExpiredAt) userFullPatch.last_plan_expired_at = state.lastExpiredAt;

    const uRes = await fetch(
      `${supabaseCfg.url}/rest/v1/users?id=eq.${encodeURIComponent(state.userId)}`,
      { method: 'PATCH', headers, body: JSON.stringify(userFullPatch) },
    );
    if (!uRes.ok && uRes.status === 400) {
      await fetch(
        `${supabaseCfg.url}/rest/v1/users?id=eq.${encodeURIComponent(state.userId)}`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            plan_code: state.planCode,
            plan_status: state.planStatus,
            plan_started_at: state.planStartedAt,
            plan_expires_at: state.planExpiresAt,
            updated_at: nowIso,
          }),
        },
      ).catch(() => {});
    }

    const subFullPatch: Record<string, unknown> = {
      plan_code: state.planCode,
      plan_tier: state.planTier,
      status: state.planStatus,
      plan_started_at: state.planStartedAt,
      plan_expires_at: state.planExpiresAt,
      expires_at: state.planExpiresAt,
      auto_renew: false,
      updated_at: nowIso,
    };
    if (state.lastPaidPlanTier) subFullPatch.last_paid_plan_tier = state.lastPaidPlanTier;
    if (state.lastExpiredAt) subFullPatch.last_plan_expired_at = state.lastExpiredAt;

    const sRes = await fetch(
      `${supabaseCfg.url}/rest/v1/user_subscriptions?user_id=eq.${encodeURIComponent(state.userId)}`,
      { method: 'PATCH', headers, body: JSON.stringify(subFullPatch) },
    );
    if (!sRes.ok && sRes.status === 400) {
      await fetch(
        `${supabaseCfg.url}/rest/v1/user_subscriptions?user_id=eq.${encodeURIComponent(state.userId)}`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            plan_code: state.planCode,
            status: state.planStatus,
            expires_at: state.planExpiresAt,
            updated_at: nowIso,
          }),
        },
      ).catch(() => {});
    }
  }
}

/**
 * Activates a finite prepaid plan (7 / 30 / 90 / 180 days, `auto_renew = false`)
 * via Institutional Voucher Redemption or CSV Bulk License Activation.
 * Preserves full compatibility with the individual prepaid model (no debt, automatic revert to 'free').
 */
export async function activateInstitutionalPrepaidPlan(params: {
  userId: string;
  planTier: 'exam_mode' | 'academic' | 'pro' | 'premium';
  durationDays: 7 | 30 | 90 | 180;
}): Promise<{
  planCode: MonetizationPlanId;
  planTier: PrepaidPlanTier;
  planStartedAt: string;
  planExpiresAt: string;
  autoRenew: false;
}> {
  const existing = await loadRawUserSubscriptionState(params.userId);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const planCode = planTierToCode(params.planTier);

  // Stack remaining active days if user already has an active finite window on the same tier
  let baseMs = nowMs;
  if (
    existing.planStatus === 'active' &&
    existing.planTier === params.planTier &&
    !existing.isUnlimited &&
    existing.planExpiresAt
  ) {
    const existingExp = Date.parse(existing.planExpiresAt);
    if (Number.isFinite(existingExp) && existingExp > nowMs) {
      baseMs = existingExp;
    }
  }

  const expiresIso = new Date(baseMs + params.durationDays * 24 * 60 * 60 * 1000).toISOString();

  await persistUserSubscriptionState({
    userId: params.userId,
    planCode,
    planTier: params.planTier,
    planStatus: 'active',
    planStartedAt: nowIso,
    planExpiresAt: expiresIso,
    autoRenew: false,
    isUnlimited: false,
    lastPaidPlanTier: params.planTier,
    lastExpiredAt: existing.lastExpiredAt,
    isAdmin: existing.isAdmin,
  });

  return {
    planCode,
    planTier: params.planTier,
    planStartedAt: nowIso,
    planExpiresAt: expiresIso,
    autoRenew: false,
  };
}

/**
 * Evaluates effective prepaid subscription state, silently and automatically reverting
 * any expired finite prepaid cycle (`NOW() > plan_expires_at`) back to `'free'` with ZERO debt,
 * ZERO overdue invoices, and ZERO loss of uploaded PDFs, Tutor Kudu chats, or exam history.
 *
 * Unlimited / lifetime admin grants (`isUnlimited === true`) NEVER expire.
 */
export async function resolveEffectiveSubscription(
  userId: string,
): Promise<StoredUserSubscriptionState> {
  const state = await loadRawUserSubscriptionState(userId);
  if (state.isUnlimited && state.planStatus === 'active' && state.planCode !== 'free') {
    return { ...state, autoRenew: false, downgradedToFreeNow: false };
  }
  if (
    state.planCode !== 'free' &&
    (state.planStatus === 'active' || state.planStatus === 'pending_verification') &&
    state.planExpiresAt
  ) {
    const expMs = Date.parse(state.planExpiresAt);
    if (Number.isFinite(expMs) && expMs <= Date.now()) {
      const expiredState: StoredUserSubscriptionState = {
        ...state,
        planCode: 'free',
        planTier: 'free',
        planStatus: 'free',
        planStartedAt: null,
        planExpiresAt: null,
        autoRenew: false,
        isUnlimited: false,
        lastPaidPlanTier: state.planTier !== 'free' ? state.planTier : state.lastPaidPlanTier,
        lastExpiredAt: state.planExpiresAt,
        downgradedToFreeNow: true,
      };
      await persistUserSubscriptionState(expiredState).catch(() => {});
      structuredLogger.info('billing.prepaid_plan.auto_downgraded_to_free', {
        userId,
        meta: {
          previousPlanCode: state.planCode,
          previousPlanTier: state.planTier,
          expiredAt: state.planExpiresAt,
        },
      });
      return expiredState;
    }
  }
  return { ...state, autoRenew: false, downgradedToFreeNow: false };
}

/**
 * Lightweight hook called on login (`POST /api/v1/auth/login`), session validation
 * (`GET /api/v1/auth/session`), and paid-feature guards to ensure expired prepaid passes
 * revert silently to `'free'` in Supabase/PostgreSQL before serving any request.
 */
export async function ensurePrepaidPlanNotExpired(userId: string): Promise<void> {
  try {
    await resolveEffectiveSubscription(userId);
  } catch {
    // Non-blocking safeguard: never breaks login/session if billing tables are temporarily unreachable
  }
}

export async function recordBillingUsageEvent(params: {
  userId: string;
  eventType: BillingUsageEventType;
  quantity?: number;
  planCode?: MonetizationPlanId;
  referenceId?: string | null;
}): Promise<void> {
  const quantity = Math.max(0, Math.round(params.quantity ?? 1));
  if (quantity === 0) return;

  const id = `bue_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  const now = new Date().toISOString();
  const effectivePlan =
    params.planCode ?? (await resolveEffectiveSubscription(params.userId)).planCode;

  memoryUsageEvents.push({
    id,
    userId: params.userId,
    eventType: params.eventType,
    quantity,
    planCode: effectivePlan,
    referenceId: params.referenceId ?? null,
    createdAt: now,
  });

  // Cap in-memory buffer cleanly
  if (memoryUsageEvents.length > 5000) {
    memoryUsageEvents.splice(0, memoryUsageEvents.length - 4000);
  }

  if (isDatabaseReady()) {
    try {
      await dbQuery(
        `INSERT INTO public.billing_usage_events (id, user_id, event_type, quantity, plan_code, reference_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, params.userId, params.eventType, quantity, effectivePlan, params.referenceId ?? null, now],
      );
    } catch (err) {
      structuredLogger.warn('billing.usage_event_persist_failed', {
        userId: params.userId,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

async function computeUsageSummary(
  userId: string,
  sub: StoredUserSubscriptionState,
): Promise<BillingUsageSummary> {
  // Active documents in Smart Library (live authoritative count)
  const liveDocsCount = await countActiveDocumentsForOwnerFromSupabaseOrPostgres(userId);
  const activeDocsCount =
    liveDocsCount !== null
      ? liveDocsCount
      : foundationStore.documentRepo
          .listByOwner(userId)
          .filter((d) => d.status !== 'failed').length;

  // Determine rolling metering window based on active plan
  const now = Date.now();
  const windowStartIso =
    sub.planCode !== 'free' && sub.planStartedAt
      ? sub.planStartedAt
      : new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const todayStartIso = todayStart.toISOString();

  let examSolvesUsed = 0;
  let examMaterialsUsed = 0;
  let voiceSecondsUsed = 0;
  let tutorMessagesToday = 0;

  if (isDatabaseReady()) {
    try {
      const [windowRes, todayRes] = await Promise.all([
        dbQuery<{ event_type: string; total: string }>(
          `SELECT event_type, COALESCE(SUM(quantity), 0)::text AS total
           FROM public.billing_usage_events
           WHERE user_id = $1 AND created_at >= $2
           GROUP BY event_type`,
          [userId, windowStartIso],
        ),
        dbQuery<{ total: string }>(
          `SELECT COALESCE(SUM(quantity), 0)::text AS total
           FROM public.billing_usage_events
           WHERE user_id = $1 AND event_type = 'tutor_message' AND created_at >= $2`,
          [userId, todayStartIso],
        ),
      ]);

      for (const row of windowRes.rows) {
        const total = Number.parseInt(row.total, 10) || 0;
        if (row.event_type === 'exam_solve') examSolvesUsed = total;
        else if (row.event_type === 'exam_material') examMaterialsUsed = total;
        else if (row.event_type === 'voice_seconds') voiceSecondsUsed = total;
      }
      tutorMessagesToday = Number.parseInt(todayRes.rows[0]?.total ?? '0', 10) || 0;

      return {
        documentsCount: activeDocsCount,
        examSolvesUsed,
        examMaterialsUsed,
        voiceSecondsUsed,
        tutorMessagesToday,
      };
    } catch {
      // Fallback to in-memory metering below
    }
  }

  const windowStartMs = Date.parse(windowStartIso);
  const todayStartMs = Date.parse(todayStartIso);
  for (const ev of memoryUsageEvents) {
    if (ev.userId !== userId) continue;
    const evMs = Date.parse(ev.createdAt);
    if (evMs >= windowStartMs) {
      if (ev.eventType === 'exam_solve') examSolvesUsed += ev.quantity;
      else if (ev.eventType === 'exam_material') examMaterialsUsed += ev.quantity;
      else if (ev.eventType === 'voice_seconds') voiceSecondsUsed += ev.quantity;
    }
    if (ev.eventType === 'tutor_message' && evMs >= todayStartMs) {
      tutorMessagesToday += ev.quantity;
    }
  }

  return {
    documentsCount: activeDocsCount,
    examSolvesUsed,
    examMaterialsUsed,
    voiceSecondsUsed,
    tutorMessagesToday,
  };
}

async function listUserPaymentProofsInternal(userId: string): Promise<StoredProofInternal[]> {
  if (isDatabaseReady()) {
    try {
      const res = await dbQuery<{
        id: string;
        user_id: string;
        plan_id: string;
        amount_kz: number;
        reference_code: string;
        proof_url: string;
        proof_mime_type: string;
        proof_filename: string;
        payer_phone: string | null;
        status: string;
        reviewed_by: string | null;
        reviewed_at: Date | string | null;
        rejection_reason: string | null;
        created_at: Date | string;
        expires_at: Date | string;
      }>(
        `SELECT id, user_id, plan_id, amount_kz, reference_code, proof_url, proof_mime_type,
                proof_filename, payer_phone, status, reviewed_by, reviewed_at, rejection_reason,
                created_at, expires_at
         FROM public.payment_proofs
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 25`,
        [userId],
      );
      return res.rows.map(mapProofRow);
    } catch {
      // Fallback to memory proofs
    }
  }

  return Array.from(memoryProofs.values())
    .filter((p) => p.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getUserBillingStatus(user: UserProfile): Promise<BillingStatusSnapshot> {
  const [sub, admin, proofs] = await Promise.all([
    resolveEffectiveSubscription(user.id),
    isAdminUser(user),
    listUserPaymentProofsInternal(user.id),
  ]);

  const rule = PLAN_RULES[sub.planCode] ?? PLAN_RULES.free;
  const usage = await computeUsageSummary(user.id, sub);

  let remainingHours: number | null = null;
  let remainingDays: number | null = null;
  if (!sub.isUnlimited && sub.planExpiresAt && sub.planCode !== 'free') {
    const diffMs = Math.max(0, Date.parse(sub.planExpiresAt) - Date.now());
    remainingHours = Math.ceil(diffMs / (60 * 60 * 1000));
    remainingDays = Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
  }

  const pickNonPlaceholder = (candidates: Array<string | undefined>, fallback: string): string => {
    for (const raw of candidates) {
      const cleaned = raw?.trim();
      if (
        cleaned &&
        cleaned !== 'AO06.0000.0000.0000.0000.0000.0' &&
        cleaned !== '923 000 000'
      ) {
        return cleaned;
      }
    }
    return fallback;
  };

  const paymentInstructions = {
    phone: pickNonPlaceholder(
      [process.env.VITE_EXPRESS_PHONE, process.env.EXPRESS_PHONE, process.env.MULTICAIXA_PHONE],
      '923 000 000',
    ),
    iban: pickNonPlaceholder(
      [
        process.env.VITE_EXPRESS_IBAN,
        process.env.EXPRESS_IBAN,
        process.env.VITE_IBAN,
        process.env.BANK_IBAN,
        process.env.MULTICAIXA_IBAN,
      ],
      '0040 0000 5626 4261 101 69',
    ),
    holder: pickNonPlaceholder(
      [process.env.VITE_EXPRESS_HOLDER, process.env.EXPRESS_HOLDER, process.env.BANK_HOLDER],
      'Kudula Learning Studio, Lda.',
    ),
  };

  const publicProofs = proofs.map(toPublicProof);
  const hadPreviousApprovedProof = publicProofs.some((p) => p.status === 'approved');
  const wasPreviouslyPaid = Boolean(
    sub.planCode === 'free' &&
      (sub.lastPaidPlanTier || sub.lastExpiredAt || hadPreviousApprovedProof),
  );

  return {
    planCode: sub.planCode,
    planTier: sub.planTier,
    planName: rule.name,
    status: sub.planStatus,
    startedAt: sub.planStartedAt,
    expiresAt: sub.isUnlimited ? null : sub.planExpiresAt,
    autoRenew: false,
    remainingHours,
    remainingDays,
    isUnlimited: sub.isUnlimited,
    wasPreviouslyPaid,
    lastPaidPlanTier: sub.lastPaidPlanTier,
    lastExpiredAt: sub.lastExpiredAt,
    downgradedToFreeNow: Boolean(sub.downgradedToFreeNow),
    isAdmin: admin,
    limits: rule.limits,
    usage,
    latestProof: publicProofs[0] ?? null,
    paymentProofs: publicProofs,
    paymentInstructions,
  };
}

function isE2eQuotaBypassActive(): boolean {
  return process.env.NODE_ENV === 'test' || process.env.E2E_BYPASS_PLAN_LIMITS === 'true';
}

/**
 * Authoritative quota assertions (protect API margins & enforce Free / Exam Pass / Monthly rules).
 * Users with an active `isUnlimited` grant bypass usage caps without interruption.
 */
export async function assertDocumentUploadQuota(userId: string): Promise<void> {
  if (isE2eQuotaBypassActive()) return;
  const sub = await resolveEffectiveSubscription(userId);
  if (sub.isUnlimited && sub.planStatus === 'active' && sub.planCode !== 'free') return;
  const rule = PLAN_RULES[sub.planCode] ?? PLAN_RULES.free;
  const liveDocsCount = await countActiveDocumentsForOwnerFromSupabaseOrPostgres(userId);
  const activeCount =
    liveDocsCount !== null
      ? liveDocsCount
      : foundationStore.documentRepo
          .listByOwner(userId)
          .filter((d) => d.status !== 'failed').length;

  if (activeCount >= rule.limits.maxDocuments) {
    throw new ApiProblemError({
      status: 402,
      code: 'PLAN_LIMIT_DOCUMENTS_REACHED',
      title:
        sub.planCode === 'free'
          ? 'Limite de 3 documentos atingido no Plano Grátis'
          : `Limite de ${rule.limits.maxDocuments} documentos atingido no plano ${rule.name}`,
      detail:
        sub.planCode === 'free'
          ? 'Ativa o Passe Modo Exame — 7 Dias (5.000 Kz) para carregar até 15 sebentas (150 págs. cada) ou escolhe um plano pré-pago de 30 dias.'
          : `Já carregaste ${activeCount} de ${rule.limits.maxDocuments} documentos permitidos no teu plano atual.`,
    });
  }
}

export async function assertDocumentPageQuota(
  userId: string,
  pageCount: number | null,
): Promise<void> {
  if (isE2eQuotaBypassActive()) return;
  if (!pageCount || pageCount <= 0) return;
  const sub = await resolveEffectiveSubscription(userId);
  if (sub.isUnlimited && sub.planStatus === 'active' && sub.planCode !== 'free') return;
  const rule = PLAN_RULES[sub.planCode] ?? PLAN_RULES.free;
  if (pageCount > rule.limits.maxPagesPerDocument) {
    throw new ApiProblemError({
      status: 402,
      code: 'PLAN_LIMIT_PAGES_EXCEEDED',
      title: `Documento excede o limite de ${rule.limits.maxPagesPerDocument} páginas`,
      detail:
        sub.planCode === 'free'
          ? `Este ficheiro tem ${pageCount} páginas. O Plano Grátis aceita até 50 páginas por ficheiro — ativa o Passe Modo Exame — 7 Dias (5.000 Kz) para estudar sebentas até 150 páginas.`
          : `Este ficheiro tem ${pageCount} páginas, acima do limite de ${rule.limits.maxPagesPerDocument} páginas do plano ${rule.name}.`,
    });
  }
}

export async function evaluateExamModeAccess(
  userId: string,
  mode: ExamModeKind,
): Promise<{
  planCode: MonetizationPlanId;
  isFreePreview: boolean;
  qaQuestionCount: number;
  examSolveMaxQuestions: number | null;
}> {
  const sub = await resolveEffectiveSubscription(userId);
  const rule = PLAN_RULES[sub.planCode] ?? PLAN_RULES.free;
  if (
    isE2eQuotaBypassActive() ||
    (sub.isUnlimited && sub.planStatus === 'active' && sub.planCode !== 'free')
  ) {
    return {
      planCode: sub.planCode,
      isFreePreview: false,
      qaQuestionCount: 20,
      examSolveMaxQuestions: null,
    };
  }
  const usage = await computeUsageSummary(userId, sub);

  if (sub.planCode === 'free') {
    return {
      planCode: 'free',
      isFreePreview: true,
      qaQuestionCount: rule.limits.qaQuestionCount, // 5 questions sample
      examSolveMaxQuestions: rule.limits.examSolveMaxQuestions, // up to 3 questions sample
    };
  }

  if (mode === 'solve_exam' && usage.examSolvesUsed >= rule.limits.maxExamSolves) {
    throw new ApiProblemError({
      status: 402,
      code: 'PLAN_LIMIT_EXAM_SOLVES_REACHED',
      title: 'Limite de resolução de enunciados atingido',
      detail: `Atingiste o limite de ${rule.limits.maxExamSolves} enunciados resolvidos incluídos no plano ${rule.name}. Faz upgrade para continuar sem interrupções.`,
    });
  }

  if (
    (mode === 'qa_20' || mode === 'revision_sheet') &&
    usage.examMaterialsUsed >= rule.limits.maxExamMaterials
  ) {
    throw new ApiProblemError({
      status: 402,
      code: 'PLAN_LIMIT_EXAM_MATERIALS_REACHED',
      title: 'Limite de gerações do Modo Exame atingido',
      detail: `Atingiste o limite de ${rule.limits.maxExamMaterials} gerações de Questionário P&R e Folha de Véspera incluídas no plano ${rule.name}.`,
    });
  }

  return {
    planCode: sub.planCode,
    isFreePreview: false,
    qaQuestionCount: rule.limits.qaQuestionCount,
    examSolveMaxQuestions: rule.limits.examSolveMaxQuestions,
  };
}

export async function assertTutorMessageQuota(userId: string): Promise<void> {
  if (isE2eQuotaBypassActive()) return;
  const sub = await resolveEffectiveSubscription(userId);
  if (sub.isUnlimited && sub.planStatus === 'active' && sub.planCode !== 'free') return;
  const rule = PLAN_RULES[sub.planCode] ?? PLAN_RULES.free;
  const usage = await computeUsageSummary(userId, sub);

  if (usage.tutorMessagesToday >= rule.limits.maxTutorMessagesPerDay) {
    throw new ApiProblemError({
      status: 402,
      code: 'PLAN_LIMIT_TUTOR_MESSAGES_REACHED',
      title: `Limite diário de ${rule.limits.maxTutorMessagesPerDay} mensagens no Tutor Kudu atingido`,
      detail:
        sub.planCode === 'free'
          ? 'Ativa o Passe Modo Exame — 7 Dias (5.000 Kz) para ter até 100 mensagens por dia ou escolhe um plano pré-pago de 30 dias.'
          : 'O teu limite diário renova automaticamente à meia-noite UTC.',
    });
  }
}

export async function getVoiceRemainingSeconds(userId: string): Promise<{
  planCode: MonetizationPlanId;
  allowedSeconds: number;
  usedSeconds: number;
  remainingSeconds: number;
}> {
  const sub = await resolveEffectiveSubscription(userId);
  const rule = PLAN_RULES[sub.planCode] ?? PLAN_RULES.free;
  if (
    isE2eQuotaBypassActive() ||
    (sub.isUnlimited && sub.planStatus === 'active' && sub.planCode !== 'free')
  ) {
    return {
      planCode: sub.planCode,
      allowedSeconds: 36000,
      usedSeconds: 0,
      remainingSeconds: 36000,
    };
  }
  const usage = await computeUsageSummary(userId, sub);
  const remaining = Math.max(0, rule.limits.maxVoiceSeconds - usage.voiceSecondsUsed);
  return {
    planCode: sub.planCode,
    allowedSeconds: rule.limits.maxVoiceSeconds,
    usedSeconds: usage.voiceSecondsUsed,
    remainingSeconds: remaining,
  };
}

/**
 * Submits a Multicaixa Express payment proof, stores the file in the private `payment-proofs` bucket,
 * and IMMEDIATELY activates provisional 24-hour trust access (`pending_verification`, `auto_renew = false`).
 */
export async function submitMulticaixaPaymentProof(params: {
  user: UserProfile;
  planId: PaidMonetizationPlanId;
  referenceCode: string;
  payerPhone?: string | null;
  buffer: Buffer;
  originalFilename: string;
}): Promise<{ proof: PaymentProofRecord; billing: BillingStatusSnapshot }> {
  const planRule = PLAN_RULES[params.planId];
  if (!planRule || (params.planId as string) === 'free') {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_PLAN_ID',
      title: 'Plano selecionado inválido',
      detail: 'Escolha o Passe Modo Exame (7 Dias) ou um dos planos pré-pagos de 30 dias.',
    });
  }

  // Validate real binary header (PDF, JPG, or PNG)
  const { mimeType, ext } = validatePaymentProofBinary(params.buffer, params.originalFilename);

  // Normalize & validate reference code (e.g. KUD-4829)
  const cleanedRef = params.referenceCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
  const finalRef = /^KUD-[A-Z0-9]{4,10}$/.test(cleanedRef)
    ? cleanedRef
    : `KUD-${crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5)}`;

  const cleanedPhone = params.payerPhone
    ? params.payerPhone
        .trim()
        .replace(/[^0-9+\s()-]/g, '')
        .slice(0, 28) || null
    : null;

  // Guard against abusive rapid re-submissions while a proof is already pending verification
  const existingProofs = await listUserPaymentProofsInternal(params.user.id);
  const activePending = existingProofs.find(
    (p) => p.status === 'pending_verification' && Date.parse(p.expiresAt) > Date.now(),
  );
  if (activePending) {
    throw new ApiProblemError({
      status: 409,
      code: 'PAYMENT_PROOF_ALREADY_PENDING',
      title: 'Já existe um comprovativo em verificação',
      detail: `O teu acesso provisório (${activePending.referenceCode}) já está ativo enquanto validamos o comprovativo anterior.`,
    });
  }

  const proofId = `prf_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  const safeUserSeg = params.user.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'usr';
  const storageObjectKey = `${safeUserSeg}/${proofId}.${ext}`;
  const safeOriginalFilename =
    path
      .basename(params.originalFilename || `comprovativo.${ext}`)
      .replace(/[^\w.\- ()]+/g, '_')
      .slice(0, 120) || `comprovativo.${ext}`;

  // Store receipt in private `payment-proofs` bucket (Supabase Storage or local fallback)
  await putStorageObject({
    bucket: 'payment-proofs',
    objectKey: storageObjectKey,
    buffer: params.buffer,
    contentType: mimeType,
  });

  const now = new Date();
  const createdAt = now.toISOString();
  const trustExpiresAt = new Date(
    now.getTime() + TRUST_LIBERATION_HOURS * 60 * 60 * 1000,
  ).toISOString();

  // Persist payment_proof + IMMEDIATELY unlock provisional 24h access on user profile
  if (isDatabaseReady()) {
    await withDbTransaction(async (client) => {
      await client.query(
        `INSERT INTO public.payment_proofs (
           id, user_id, plan_id, amount_kz, reference_code, proof_url,
           proof_mime_type, proof_filename, payer_phone, status, created_at, expires_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending_verification', $10, $11)`,
        [
          proofId,
          params.user.id,
          params.planId,
          planRule.priceKz,
          finalRef,
          storageObjectKey,
          mimeType,
          safeOriginalFilename,
          cleanedPhone,
          createdAt,
          trustExpiresAt,
        ],
      );

      await client.query(
        `UPDATE public.users
         SET plan_code = $2,
             plan_tier = $3,
             plan_status = 'pending_verification',
             plan_started_at = $4,
             plan_expires_at = $5,
             auto_renew = FALSE,
             updated_at = NOW()
         WHERE id = $1`,
        [params.user.id, params.planId, planRule.planTier, createdAt, trustExpiresAt],
      );

      await client.query(
        `INSERT INTO public.user_subscriptions (
           id, user_id, plan_code, plan_tier, status, source, amount_kz,
           payment_proof_id, started_at, expires_at, plan_started_at, plan_expires_at,
           auto_renew, is_unlimited, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, 'pending_verification', 'multicaixa_express', $5, $6, $7, $8, $7, $8, FALSE, FALSE, $7, NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           plan_code = EXCLUDED.plan_code,
           plan_tier = EXCLUDED.plan_tier,
           status = 'pending_verification',
           source = 'multicaixa_express',
           amount_kz = EXCLUDED.amount_kz,
           payment_proof_id = EXCLUDED.payment_proof_id,
           started_at = EXCLUDED.started_at,
           expires_at = EXCLUDED.expires_at,
           plan_started_at = EXCLUDED.plan_started_at,
           plan_expires_at = EXCLUDED.plan_expires_at,
           auto_renew = FALSE,
           is_unlimited = FALSE,
           updated_at = NOW()`,
        [
          `sub_${params.user.id}`,
          params.user.id,
          params.planId,
          planRule.planTier,
          planRule.priceKz,
          proofId,
          createdAt,
          trustExpiresAt,
        ],
      );
    });
  }

  const storedProof: StoredProofInternal = {
    id: proofId,
    userId: params.user.id,
    planId: params.planId,
    planName: planRule.name,
    amountKz: planRule.priceKz,
    referenceCode: finalRef,
    proofUrl: buildProofProxyUrl(proofId),
    storageObjectKey,
    proofMimeType: mimeType,
    proofFilename: safeOriginalFilename,
    payerPhone: cleanedPhone,
    status: 'pending_verification',
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
    createdAt,
    expiresAt: trustExpiresAt,
  };
  memoryProofs.set(proofId, storedProof);
  const prevSub = memorySubscriptions.get(params.user.id);
  memorySubscriptions.set(params.user.id, {
    userId: params.user.id,
    planCode: params.planId,
    planTier: planRule.planTier,
    planStatus: 'pending_verification',
    planStartedAt: createdAt,
    planExpiresAt: trustExpiresAt,
    autoRenew: false,
    isUnlimited: false,
    lastPaidPlanTier: prevSub?.lastPaidPlanTier ?? null,
    lastExpiredAt: prevSub?.lastExpiredAt ?? null,
    isAdmin: prevSub?.isAdmin ?? false,
  });

  structuredLogger.info('billing.payment_proof.submitted', {
    userId: params.user.id,
    meta: {
      proofId,
      planId: params.planId,
      amountKz: planRule.priceKz,
      referenceCode: finalRef,
      trustExpiresAt,
    },
  });

  const billing = await getUserBillingStatus(params.user);
  return { proof: toPublicProof(storedProof), billing };
}

/**
 * Loads a proof receipt binary with strict Anti-IDOR enforcement (owner OR verified admin only).
 */
export async function getPaymentProofFileForCaller(
  proofId: string,
  caller: UserProfile,
): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
  let proof: StoredProofInternal | null = null;

  if (isDatabaseReady()) {
    const res = await dbQuery<{
      id: string;
      user_id: string;
      plan_id: string;
      amount_kz: number;
      reference_code: string;
      proof_url: string;
      proof_mime_type: string;
      proof_filename: string;
      payer_phone: string | null;
      status: string;
      reviewed_by: string | null;
      reviewed_at: Date | string | null;
      rejection_reason: string | null;
      created_at: Date | string;
      expires_at: Date | string;
    }>(
      `SELECT id, user_id, plan_id, amount_kz, reference_code, proof_url, proof_mime_type,
              proof_filename, payer_phone, status, reviewed_by, reviewed_at, rejection_reason,
              created_at, expires_at
       FROM public.payment_proofs WHERE id = $1 LIMIT 1`,
      [proofId],
    );
    if (res.rows[0]) {
      proof = mapProofRow(res.rows[0]);
    }
  } else {
    proof = memoryProofs.get(proofId) ?? null;
  }

  if (!proof) {
    throw new ApiProblemError({
      status: 404,
      code: 'PAYMENT_PROOF_NOT_FOUND',
      title: 'Comprovativo não encontrado',
      detail: 'O comprovativo solicitado não existe.',
    });
  }

  const callerIsAdmin = await isAdminUser(caller);
  if (proof.userId !== caller.id && !callerIsAdmin) {
    throw new ApiProblemError({
      status: 403,
      code: 'FORBIDDEN_PAYMENT_PROOF',
      title: 'Acesso negado',
      detail: 'Não tens permissão para consultar este comprovativo.',
    });
  }

  const buffer = await getStorageObject({
    bucket: 'payment-proofs',
    objectKey: proof.storageObjectKey,
  });

  if (!buffer) {
    throw new ApiProblemError({
      status: 404,
      code: 'PAYMENT_PROOF_FILE_MISSING',
      title: 'Ficheiro do comprovativo indisponível',
      detail: 'Não foi possível localizar o ficheiro original no armazenamento privado.',
    });
  }

  return {
    buffer,
    mimeType: proof.proofMimeType,
    filename: proof.proofFilename,
  };
}

/**
 * Admin: Lists payment proofs (defaults to all recent, filterable by status).
 */
export async function listAdminPaymentProofs(
  statusFilter?: PaymentProofStatus | 'all',
): Promise<AdminPaymentProofRecord[]> {
  if (isDatabaseReady()) {
    const hasFilter = statusFilter && statusFilter !== 'all';
    const res = await dbQuery<{
      id: string;
      user_id: string;
      plan_id: string;
      amount_kz: number;
      reference_code: string;
      proof_url: string;
      proof_mime_type: string;
      proof_filename: string;
      payer_phone: string | null;
      status: string;
      reviewed_by: string | null;
      reviewed_at: Date | string | null;
      rejection_reason: string | null;
      created_at: Date | string;
      expires_at: Date | string;
      user_name: string | null;
      user_email: string | null;
      user_institution: string | null;
    }>(
      hasFilter
        ? `SELECT p.id, p.user_id, p.plan_id, p.amount_kz, p.reference_code, p.proof_url,
                  p.proof_mime_type, p.proof_filename, p.payer_phone, p.status,
                  p.reviewed_by, p.reviewed_at, p.rejection_reason, p.created_at, p.expires_at,
                  u.name AS user_name, u.email AS user_email, u.institution AS user_institution
           FROM public.payment_proofs p
           JOIN public.users u ON u.id = p.user_id
           WHERE p.status = $1
           ORDER BY p.created_at DESC
           LIMIT 100`
        : `SELECT p.id, p.user_id, p.plan_id, p.amount_kz, p.reference_code, p.proof_url,
                  p.proof_mime_type, p.proof_filename, p.payer_phone, p.status,
                  p.reviewed_by, p.reviewed_at, p.rejection_reason, p.created_at, p.expires_at,
                  u.name AS user_name, u.email AS user_email, u.institution AS user_institution
           FROM public.payment_proofs p
           JOIN public.users u ON u.id = p.user_id
           ORDER BY CASE WHEN p.status = 'pending_verification' THEN 0 ELSE 1 END, p.created_at DESC
           LIMIT 100`,
      hasFilter ? [statusFilter] : [],
    );

    return res.rows.map((row) => ({
      ...toPublicProof(mapProofRow(row)),
      userName: row.user_name || 'Estudante Kudula',
      userEmail: row.user_email || '',
      userInstitution: row.user_institution ?? null,
    }));
  }

  return Array.from(memoryProofs.values())
    .filter((p) => !statusFilter || statusFilter === 'all' || p.status === statusFilter)
    .sort((a, b) => {
      if (a.status === 'pending_verification' && b.status !== 'pending_verification') return -1;
      if (b.status === 'pending_verification' && a.status !== 'pending_verification') return 1;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .map((p) => {
      const owner = foundationStore.userRepo.findById(p.userId);
      return {
        ...toPublicProof(p),
        userName: owner?.name || 'Estudante Kudula',
        userEmail: owner?.email || '',
        userInstitution: owner?.institution ?? null,
      };
    });
}

/**
 * Admin: Approves a Multicaixa Express payment proof with 1 click, extending validity
 * to the full plan duration (7 days / 168h for `exam_pass_7d`, 30 days / 720h for monthly plans).
 */
export async function approvePaymentProof(
  proofId: string,
  adminUser: UserProfile,
): Promise<AdminPaymentProofRecord> {
  const now = new Date();
  const reviewedAt = now.toISOString();

  if (isDatabaseReady()) {
    const updatedRow = await withDbTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        user_id: string;
        plan_id: string;
        created_at: Date | string;
      }>(
        `SELECT id, user_id, plan_id, created_at FROM public.payment_proofs WHERE id = $1 FOR UPDATE`,
        [proofId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new ApiProblemError({
          status: 404,
          code: 'PAYMENT_PROOF_NOT_FOUND',
          title: 'Comprovativo não encontrado',
          detail: 'Não foi possível localizar o comprovativo para aprovação.',
        });
      }

      const planId = normalizePlanCode(existing.plan_id) as PaidMonetizationPlanId;
      const planTier = planCodeToTier(planId);
      const durationHours =
        PLAN_RULES[planId]?.durationHours ??
        (planId === 'exam_pass_7d' ? EXAM_PASS_DURATION_HOURS : PREPAID_30D_DURATION_HOURS);

      // Clean prepaid cycle: starts at approval/payment time, expires strictly at +7d or +30d, auto_renew = false
      const startedAtIso = now.toISOString();
      const fullExpiresAt = new Date(now.getTime() + durationHours * 60 * 60 * 1000).toISOString();

      await client.query(
        `UPDATE public.payment_proofs
         SET status = 'approved',
             reviewed_by = $2,
             reviewed_at = $3,
             rejection_reason = NULL,
             expires_at = $4
         WHERE id = $1`,
        [proofId, adminUser.id, reviewedAt, fullExpiresAt],
      );

      await client.query(
        `UPDATE public.users
         SET plan_code = $2,
             plan_tier = $3,
             plan_status = 'active',
             plan_started_at = $4,
             plan_expires_at = $5,
             auto_renew = FALSE,
             updated_at = NOW()
         WHERE id = $1`,
        [existing.user_id, planId, planTier, startedAtIso, fullExpiresAt],
      );

      const approvedAmountKz = PLAN_RULES[planId]?.priceKz ?? 0;
      await client.query(
        `INSERT INTO public.user_subscriptions (
           id, user_id, plan_code, plan_tier, status, source, amount_kz,
           payment_proof_id, granted_by, grant_note, started_at, expires_at,
           plan_started_at, plan_expires_at, auto_renew, is_unlimited, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, 'active', 'multicaixa_express', $5, $6, $7, NULL, $8, $9, $8, $9, FALSE, FALSE, NOW(), NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           plan_code = EXCLUDED.plan_code,
           plan_tier = EXCLUDED.plan_tier,
           status = 'active',
           source = 'multicaixa_express',
           amount_kz = EXCLUDED.amount_kz,
           payment_proof_id = EXCLUDED.payment_proof_id,
           granted_by = EXCLUDED.granted_by,
           grant_note = NULL,
           started_at = EXCLUDED.started_at,
           expires_at = EXCLUDED.expires_at,
           plan_started_at = EXCLUDED.plan_started_at,
           plan_expires_at = EXCLUDED.plan_expires_at,
           auto_renew = FALSE,
           is_unlimited = FALSE,
           updated_at = NOW()`,
        [
          `sub_${existing.user_id}`,
          existing.user_id,
          planId,
          planTier,
          approvedAmountKz,
          proofId,
          adminUser.id,
          startedAtIso,
          fullExpiresAt,
        ],
      );

      const joined = await client.query<{
        id: string;
        user_id: string;
        plan_id: string;
        amount_kz: number;
        reference_code: string;
        proof_url: string;
        proof_mime_type: string;
        proof_filename: string;
        payer_phone: string | null;
        status: string;
        reviewed_by: string | null;
        reviewed_at: Date | string | null;
        rejection_reason: string | null;
        created_at: Date | string;
        expires_at: Date | string;
        user_name: string | null;
        user_email: string | null;
        user_institution: string | null;
      }>(
        `SELECT p.*, u.name AS user_name, u.email AS user_email, u.institution AS user_institution
         FROM public.payment_proofs p
         JOIN public.users u ON u.id = p.user_id
         WHERE p.id = $1`,
        [proofId],
      );

      return joined.rows[0];
    });

    const mapped = mapProofRow(updatedRow);
    memoryProofs.set(proofId, mapped);
    const prevSub = memorySubscriptions.get(mapped.userId);
    memorySubscriptions.set(mapped.userId, {
      userId: mapped.userId,
      planCode: mapped.planId,
      planTier: planCodeToTier(mapped.planId),
      planStatus: 'active',
      planStartedAt: reviewedAt,
      planExpiresAt: mapped.expiresAt,
      autoRenew: false,
      isUnlimited: false,
      lastPaidPlanTier: prevSub?.lastPaidPlanTier ?? null,
      lastExpiredAt: prevSub?.lastExpiredAt ?? null,
      isAdmin: prevSub?.isAdmin ?? false,
    });

    structuredLogger.info('billing.payment_proof.approved', {
      userId: adminUser.id,
      meta: { proofId, targetUserId: mapped.userId, planId: mapped.planId, expiresAt: mapped.expiresAt },
    });

    return {
      ...toPublicProof(mapped),
      userName: updatedRow.user_name || 'Estudante Kudula',
      userEmail: updatedRow.user_email || '',
      userInstitution: updatedRow.user_institution ?? null,
    };
  }

  // Memory fallback path
  const memProof = memoryProofs.get(proofId);
  if (!memProof) {
    throw new ApiProblemError({
      status: 404,
      code: 'PAYMENT_PROOF_NOT_FOUND',
      title: 'Comprovativo não encontrado',
      detail: 'Não foi possível localizar o comprovativo para aprovação.',
    });
  }
  const durationHours =
    PLAN_RULES[memProof.planId]?.durationHours ??
    (memProof.planId === 'exam_pass_7d' ? EXAM_PASS_DURATION_HOURS : PREPAID_30D_DURATION_HOURS);
  const fullExpiresAt = new Date(
    now.getTime() + durationHours * 60 * 60 * 1000,
  ).toISOString();
  const updated: StoredProofInternal = {
    ...memProof,
    status: 'approved',
    reviewedBy: adminUser.id,
    reviewedAt,
    rejectionReason: null,
    expiresAt: fullExpiresAt,
  };
  memoryProofs.set(proofId, updated);
  const prevSub = memorySubscriptions.get(updated.userId);
  memorySubscriptions.set(updated.userId, {
    userId: updated.userId,
    planCode: updated.planId,
    planTier: planCodeToTier(updated.planId),
    planStatus: 'active',
    planStartedAt: reviewedAt,
    planExpiresAt: fullExpiresAt,
    autoRenew: false,
    isUnlimited: false,
    lastPaidPlanTier: prevSub?.lastPaidPlanTier ?? null,
    lastExpiredAt: prevSub?.lastExpiredAt ?? null,
    isAdmin: prevSub?.isAdmin ?? false,
  });
  const owner = foundationStore.userRepo.findById(updated.userId);
  return {
    ...toPublicProof(updated),
    userName: owner?.name || 'Estudante Kudula',
    userEmail: owner?.email || '',
    userInstitution: owner?.institution ?? null,
  };
}

/**
 * Admin: Rejects a Multicaixa Express payment proof with 1 click and IMMEDIATELY revokes provisional access.
 */
export async function rejectPaymentProof(
  proofId: string,
  adminUser: UserProfile,
  reason?: string,
): Promise<AdminPaymentProofRecord> {
  const reviewedAt = new Date().toISOString();
  const cleanReason =
    reason?.trim().slice(0, 280) || 'Transferência não confirmada no extrato Multicaixa Express.';

  if (isDatabaseReady()) {
    const updatedRow = await withDbTransaction(async (client) => {
      const existingRes = await client.query<{ id: string; user_id: string }>(
        `SELECT id, user_id FROM public.payment_proofs WHERE id = $1 FOR UPDATE`,
        [proofId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new ApiProblemError({
          status: 404,
          code: 'PAYMENT_PROOF_NOT_FOUND',
          title: 'Comprovativo não encontrado',
          detail: 'Não foi possível localizar o comprovativo para rejeição.',
        });
      }

      await client.query(
        `UPDATE public.payment_proofs
         SET status = 'rejected',
             reviewed_by = $2,
             reviewed_at = $3,
             rejection_reason = $4,
             expires_at = $3
         WHERE id = $1`,
        [proofId, adminUser.id, reviewedAt, cleanReason],
      );

      // Immediately revoke provisional access back to Free
      await client.query(
        `UPDATE public.users
         SET plan_code = 'free',
             plan_tier = 'free',
             plan_status = 'free',
             plan_started_at = NULL,
             plan_expires_at = NULL,
             auto_renew = FALSE,
             updated_at = NOW()
         WHERE id = $1`,
        [existing.user_id],
      );

      await client.query(
        `UPDATE public.user_subscriptions
         SET plan_code = 'free',
             plan_tier = 'free',
             status = 'rejected',
             expires_at = $2,
             plan_expires_at = $2,
             auto_renew = FALSE,
             granted_by = $3,
             grant_note = $4,
             updated_at = NOW()
         WHERE user_id = $1`,
        [existing.user_id, reviewedAt, adminUser.id, cleanReason],
      );

      const joined = await client.query<{
        id: string;
        user_id: string;
        plan_id: string;
        amount_kz: number;
        reference_code: string;
        proof_url: string;
        proof_mime_type: string;
        proof_filename: string;
        payer_phone: string | null;
        status: string;
        reviewed_by: string | null;
        reviewed_at: Date | string | null;
        rejection_reason: string | null;
        created_at: Date | string;
        expires_at: Date | string;
        user_name: string | null;
        user_email: string | null;
        user_institution: string | null;
      }>(
        `SELECT p.*, u.name AS user_name, u.email AS user_email, u.institution AS user_institution
         FROM public.payment_proofs p
         JOIN public.users u ON u.id = p.user_id
         WHERE p.id = $1`,
        [proofId],
      );

      return joined.rows[0];
    });

    const mapped = mapProofRow(updatedRow);
    memoryProofs.set(proofId, mapped);
    const prevSub = memorySubscriptions.get(mapped.userId);
    memorySubscriptions.set(mapped.userId, {
      userId: mapped.userId,
      planCode: 'free',
      planTier: 'free',
      planStatus: 'free',
      planStartedAt: null,
      planExpiresAt: null,
      autoRenew: false,
      isUnlimited: false,
      lastPaidPlanTier: prevSub?.lastPaidPlanTier ?? null,
      lastExpiredAt: prevSub?.lastExpiredAt ?? null,
      isAdmin: prevSub?.isAdmin ?? false,
    });

    structuredLogger.info('billing.payment_proof.rejected', {
      userId: adminUser.id,
      meta: { proofId, targetUserId: mapped.userId },
    });

    return {
      ...toPublicProof(mapped),
      userName: updatedRow.user_name || 'Estudante Kudula',
      userEmail: updatedRow.user_email || '',
      userInstitution: updatedRow.user_institution ?? null,
    };
  }

  const memProof = memoryProofs.get(proofId);
  if (!memProof) {
    throw new ApiProblemError({
      status: 404,
      code: 'PAYMENT_PROOF_NOT_FOUND',
      title: 'Comprovativo não encontrado',
      detail: 'Não foi possível localizar o comprovativo para rejeição.',
    });
  }
  const updated: StoredProofInternal = {
    ...memProof,
    status: 'rejected',
    reviewedBy: adminUser.id,
    reviewedAt,
    rejectionReason: cleanReason,
    expiresAt: reviewedAt,
  };
  memoryProofs.set(proofId, updated);
  const prevSub = memorySubscriptions.get(updated.userId);
  memorySubscriptions.set(updated.userId, {
    userId: updated.userId,
    planCode: 'free',
    planTier: 'free',
    planStatus: 'free',
    planStartedAt: null,
    planExpiresAt: null,
    autoRenew: false,
    isUnlimited: false,
    lastPaidPlanTier: prevSub?.lastPaidPlanTier ?? null,
    lastExpiredAt: prevSub?.lastExpiredAt ?? null,
    isAdmin: prevSub?.isAdmin ?? false,
  });
  const owner = foundationStore.userRepo.findById(updated.userId);
  return {
    ...toPublicProof(updated),
    userName: owner?.name || 'Estudante Kudula',
    userEmail: owner?.email || '',
    userInstitution: owner?.institution ?? null,
  };
}
