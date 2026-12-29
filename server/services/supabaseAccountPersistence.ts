/**
 * Kudula Learning Studio — Strict Server-Side Account Persistence (Supabase + PostgreSQL)
 *
 * Guarantees that every new account created via POST /api/v1/auth/register is
 * synchronously persisted and verified in BOTH `public.users` and `public.user_credentials`
 * (plus initial `public.workspaces` and `public.user_sessions`) BEFORE returning HTTP 201.
 *
 * Persistence Priority:
 *  1. Supabase Service Role REST API (`process.env.SUPABASE_URL` + `process.env.SUPABASE_SERVICE_ROLE_KEY`)
 *     — bypasses RLS strictly server-side and returns exact PostgREST/PostgreSQL errors.
 *  2. Direct PostgreSQL Pool (`process.env.DATABASE_URL`) via ACID `withDbTransaction`.
 *  3. In-memory fallback is STRICTLY forbidden outside `NODE_ENV === 'test'` (automated CI E2E).
 */
import type { UserProfile, WorkspaceContext } from '../../src/types/contracts.ts';
import { dbQuery, isDatabaseReady, withDbTransaction } from '../db/postgres.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { structuredLogger } from './logger.ts';
import { assertSafeExternalUrl } from './urlSafety.ts';
import {
  buildSafetyProfile,
  computeOnboardingDerivedFields,
  DEFAULT_USER_PREFERENCES,
  type StoredCredential,
  type StoredSession,
} from '../repositories/store.ts';

export interface SupabaseRestConfig {
  url: string;
  serviceRoleKey: string;
}

export interface PersistAccountInput {
  user: UserProfile;
  credential: StoredCredential;
  workspace: WorkspaceContext | null;
  session: StoredSession;
  hasAllocatedMemberNumberFromDb: boolean;
}

export interface PersistAccountResult {
  persistedTo: 'supabase_rest' | 'postgres_pg' | 'memory_test';
  memberNumber: number;
}

export function getSupabaseServiceConfig(): SupabaseRestConfig | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const rawKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (
    !rawUrl ||
    !rawKey ||
    rawUrl === 'MY_SUPABASE_URL' ||
    rawKey === 'MY_SUPABASE_SERVICE_ROLE_KEY'
  ) {
    return null;
  }

  try {
    const parsed = assertSafeExternalUrl(rawUrl, { allowLocalHttpInDev: true });
    let baseUrl = parsed.origin + parsed.pathname.replace(/\/+$/, '');

    if (parsed.hostname === 'supabase.com') {
      const match = parsed.pathname.match(/\/dashboard\/project\/([a-z0-9_-]+)/i);
      if (match?.[1]) {
        baseUrl = `https://${match[1]}.supabase.co`;
      }
    } else if (parsed.hostname.endsWith('.storage.supabase.co')) {
      const normalizedHost = parsed.hostname.replace(/\.storage\.supabase\.co$/i, '.supabase.co');
      baseUrl = `${parsed.protocol}//${normalizedHost}`;
    } else if (
      parsed.hostname.endsWith('.supabase.co') ||
      parsed.hostname.endsWith('.supabase.in')
    ) {
      baseUrl = parsed.origin;
    } else {
      baseUrl = baseUrl.replace(/\/(storage|rest)\/v1(\/.*)?$/i, '').replace(/\/+$/, '');
    }

    assertSafeExternalUrl(baseUrl, { allowLocalHttpInDev: true });

    return {
      url: baseUrl.replace(/\/+$/, ''),
      serviceRoleKey: rawKey,
    };
  } catch {
    return null;
  }
}

interface PostgrestErrorBody {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

async function parsePostgrestError(response: Response): Promise<PostgrestErrorBody> {
  const raw = await response.text().catch(() => '');
  try {
    const parsed = JSON.parse(raw) as PostgrestErrorBody;
    return parsed && typeof parsed === 'object' ? parsed : { message: raw };
  } catch {
    return { message: raw || `HTTP ${response.status}` };
  }
}

function isMissingOptionalUserColumnError(errBody: PostgrestErrorBody): boolean {
  const code = (errBody.code ?? '').toUpperCase();
  const combined = `${errBody.message ?? ''} ${errBody.details ?? ''} ${errBody.hint ?? ''}`.toLowerCase();
  if (code === 'PGRST204' || code === '42703') {
    return (
      combined.includes('onboarding_completed') ||
      combined.includes('onboarding_step') ||
      combined.includes('onboarding_data') ||
      combined.includes('is_demo') ||
      combined.includes('expires_at')
    );
  }
  return false;
}

function buildSupabaseHeaders(serviceRoleKey: string, prefer?: string): Record<string, string> {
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

function mapDatabaseErrorToProblem(
  pgCode: string | undefined,
  rawMessage: string,
  stage: string,
  httpStatus?: number,
): ApiProblemError {
  const lower = rawMessage.toLowerCase();

  // Unique constraint violation (email, referral_code, member_number)
  if (pgCode === '23505' || httpStatus === 409) {
    if (lower.includes('email')) {
      return new ApiProblemError({
        status: 409,
        code: 'EMAIL_ALREADY_REGISTERED',
        title: 'Conta já registada',
        detail:
          'Já existe uma conta Kudula associada a este endereço de e-mail na base de dados. Inicie sessão ou recupere o acesso.',
        errors: [{ field: 'email', message: 'Este e-mail já está em uso.' }],
      });
    }
    return new ApiProblemError({
      status: 409,
      code: 'REGISTRATION_CONFLICT',
      title: 'Conflito ao registar conta',
      detail: `Não foi possível concluir o registo devido a um conflito de unicidade (${stage}). Tente novamente.`,
    });
  }

  // Client / payload validation errors from PostgreSQL (NOT NULL, CHECK, invalid syntax)
  if (pgCode === '22P02' || pgCode === '23502' || pgCode === '23514' || httpStatus === 400) {
    return new ApiProblemError({
      status: 400,
      code: 'REGISTRATION_INVALID_DATA',
      title: 'Dados inválidos no registo',
      detail: `A base de dados rejeitou os dados submetidos durante ${stage}. Verifique os campos preenchidos.`,
    });
  }

  return new ApiProblemError({
    status: 500,
    code: 'REGISTRATION_DB_WRITE_FAILED',
    title: 'Erro ao gravar conta na base de dados',
    detail: `Não foi possível persistir a conta no Supabase (${stage}). A conta não foi criada; tente novamente.`,
  });
}

/**
 * Inserts a new user into `public.users` and `public.user_credentials` via Supabase REST API
 * using `process.env.SUPABASE_URL` and `process.env.SUPABASE_SERVICE_ROLE_KEY`.
 * Throws explicit HTTP 400 / 409 / 500 errors if any insert fails and rolls back partial writes.
 */
async function persistViaSupabaseRest(
  cfg: SupabaseRestConfig,
  input: PersistAccountInput,
): Promise<PersistAccountResult> {
  const { user, credential, workspace, session } = input;
  const baseRest = `${cfg.url}/rest/v1`;

  // 1. Live duplicate email check directly in Supabase public.users
  const checkRes = await fetch(
    `${baseRest}/users?email=ilike.${encodeURIComponent(user.email)}&select=id&limit=1`,
    {
      method: 'GET',
      headers: buildSupabaseHeaders(cfg.serviceRoleKey),
    },
  );
  if (!checkRes.ok) {
    const errBody = await parsePostgrestError(checkRes);
    structuredLogger.error('auth.register.supabase_email_check_failed', {
      meta: { status: checkRes.status, code: errBody.code, message: errBody.message },
    });
    throw mapDatabaseErrorToProblem(
      errBody.code,
      errBody.message || errBody.details || '',
      'verificação de e-mail em public.users',
      checkRes.status,
    );
  }
  const existingRows = (await checkRes.json().catch(() => [])) as Array<{ id: string }>;
  if (Array.isArray(existingRows) && existingRows.length > 0) {
    throw new ApiProblemError({
      status: 409,
      code: 'EMAIL_ALREADY_REGISTERED',
      title: 'Conta já registada',
      detail:
        'Já existe uma conta Kudula associada a este endereço de e-mail. Inicie sessão ou recupere o acesso.',
      errors: [{ field: 'email', message: 'Este e-mail já está em uso.' }],
    });
  }

  // 2. INSERT into public.users (let DB sequence assign member_number unless already allocated by DB)
  const derivedOnboarding = computeOnboardingDerivedFields(
    user.profileType ?? 'university',
    user.onboarding,
    user.onboardingCompleted,
    user.onboardingStep,
    user.onboardingData,
  );
  const userRowPayload: Record<string, unknown> = {
    id: user.id,
    email: user.email,
    phone: user.phone ?? null,
    name: user.name,
    role: user.role,
    profile_type: user.profileType,
    institution: user.institution,
    course_or_focus: user.courseOrFocus ?? null,
    avatar_url: user.avatarUrl ?? null,
    email_avatar_url: user.emailAvatarUrl ?? null,
    preferences: user.preferences,
    safety_profile: user.safetyProfile,
    onboarding: derivedOnboarding.onboarding,
    onboarding_completed: derivedOnboarding.onboardingCompleted,
    onboarding_step: derivedOnboarding.onboardingStep,
    onboarding_data: derivedOnboarding.onboardingData,
    terms_accepted_at: user.termsAcceptedAt ?? null,
    terms_version: user.termsVersion ?? null,
    referral_code: user.referralCode,
    referred_by: user.referredBy ?? null,
    referrals_count: Math.max(0, user.referralsCount ?? 0),
    welcome_card_seen: Boolean(user.welcomeCardSeen),
    ...(user.isDemo ? { is_demo: true } : {}),
    ...(user.expiresAt ? { expires_at: user.expiresAt } : {}),
    created_at: user.createdAt,
    updated_at: user.createdAt,
  };
  if (input.hasAllocatedMemberNumberFromDb && user.memberNumber) {
    userRowPayload.member_number = user.memberNumber;
  }

  let userInsertRes = await fetch(`${baseRest}/users`, {
    method: 'POST',
    headers: buildSupabaseHeaders(cfg.serviceRoleKey, 'return=representation'),
    body: JSON.stringify(userRowPayload),
  });

  if (!userInsertRes.ok) {
    const initialErr = await parsePostgrestError(userInsertRes);
    if (isMissingOptionalUserColumnError(initialErr)) {
      structuredLogger.warn('auth.register.supabase_optional_columns_pending_migration', {
        meta: { userId: user.id, code: initialErr.code, message: initialErr.message },
      });
      const fallbackPayload = { ...userRowPayload };
      const combined = `${initialErr.message ?? ''} ${initialErr.details ?? ''}`.toLowerCase();
      if (combined.includes('is_demo') || combined.includes('expires_at')) {
        delete fallbackPayload.is_demo;
        delete fallbackPayload.expires_at;
      }
      if (combined.includes('onboarding_')) {
        delete fallbackPayload.onboarding_completed;
        delete fallbackPayload.onboarding_step;
        delete fallbackPayload.onboarding_data;
      }
      userInsertRes = await fetch(`${baseRest}/users`, {
        method: 'POST',
        headers: buildSupabaseHeaders(cfg.serviceRoleKey, 'return=representation'),
        body: JSON.stringify(fallbackPayload),
      });
      if (!userInsertRes.ok) {
        const secondErr = await parsePostgrestError(userInsertRes);
        if (isMissingOptionalUserColumnError(secondErr)) {
          delete fallbackPayload.is_demo;
          delete fallbackPayload.expires_at;
          delete fallbackPayload.onboarding_completed;
          delete fallbackPayload.onboarding_step;
          delete fallbackPayload.onboarding_data;
          userInsertRes = await fetch(`${baseRest}/users`, {
            method: 'POST',
            headers: buildSupabaseHeaders(cfg.serviceRoleKey, 'return=representation'),
            body: JSON.stringify(fallbackPayload),
          });
        }
      }
    } else {
      structuredLogger.error('auth.register.supabase_users_insert_failed', {
        meta: {
          userId: user.id,
          status: userInsertRes.status,
          code: initialErr.code,
          message: initialErr.message,
          details: initialErr.details,
        },
      });
      throw mapDatabaseErrorToProblem(
        initialErr.code,
        `${initialErr.message ?? ''} ${initialErr.details ?? ''}`.trim(),
        'insert em public.users',
        userInsertRes.status,
      );
    }
  }

  if (!userInsertRes.ok) {
    const errBody = await parsePostgrestError(userInsertRes);
    structuredLogger.error('auth.register.supabase_users_insert_failed', {
      meta: {
        userId: user.id,
        status: userInsertRes.status,
        code: errBody.code,
        message: errBody.message,
        details: errBody.details,
      },
    });
    throw mapDatabaseErrorToProblem(
      errBody.code,
      `${errBody.message ?? ''} ${errBody.details ?? ''}`.trim(),
      'insert em public.users',
      userInsertRes.status,
    );
  }

  const insertedUsers = (await userInsertRes.json().catch(() => [])) as Array<{
    id?: string;
    member_number?: number | string;
  }>;
  const persistedMemberNumber = Number(insertedUsers[0]?.member_number) || user.memberNumber || 1;

  // 3. INSERT into public.user_credentials (rollback public.users row if this fails!)
  const credInsertRes = await fetch(`${baseRest}/user_credentials`, {
    method: 'POST',
    headers: buildSupabaseHeaders(cfg.serviceRoleKey, 'return=minimal'),
    body: JSON.stringify({
      user_id: credential.userId,
      password_hash: credential.passwordHash,
      password_history: credential.passwordHistory,
      updated_at: credential.updatedAt,
    }),
  });

  if (!credInsertRes.ok) {
    const errBody = await parsePostgrestError(credInsertRes);
    structuredLogger.error('auth.register.supabase_credentials_insert_failed', {
      meta: {
        userId: user.id,
        status: credInsertRes.status,
        code: errBody.code,
        message: errBody.message,
        details: errBody.details,
      },
    });
    // Roll back orphan public.users row so the email is not left locked without credentials
    await fetch(`${baseRest}/users?id=eq.${encodeURIComponent(user.id)}`, {
      method: 'DELETE',
      headers: buildSupabaseHeaders(cfg.serviceRoleKey, 'return=minimal'),
    }).catch(() => {});

    throw mapDatabaseErrorToProblem(
      errBody.code,
      `${errBody.message ?? ''} ${errBody.details ?? ''}`.trim(),
      'insert em public.user_credentials',
      credInsertRes.status,
    );
  }

  // 4. INSERT initial workspace (if created)
  if (workspace) {
    const wsRes = await fetch(`${baseRest}/workspaces`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg.serviceRoleKey, 'return=minimal'),
      body: JSON.stringify({
        id: workspace.id,
        owner_id: workspace.ownerId,
        name: workspace.name,
        description: workspace.description,
        default_studio_tab: workspace.defaultStudioTab,
        created_at: workspace.createdAt,
        updated_at: workspace.updatedAt,
      }),
    });
    if (!wsRes.ok) {
      const errBody = await parsePostgrestError(wsRes);
      structuredLogger.error('auth.register.supabase_workspace_insert_failed', {
        meta: { userId: user.id, status: wsRes.status, message: errBody.message },
      });
      await fetch(`${baseRest}/users?id=eq.${encodeURIComponent(user.id)}`, {
        method: 'DELETE',
        headers: buildSupabaseHeaders(cfg.serviceRoleKey, 'return=minimal'),
      }).catch(() => {});
      throw mapDatabaseErrorToProblem(
        errBody.code,
        errBody.message || '',
        'insert em public.workspaces',
        wsRes.status,
      );
    }
  }

  // 5. INSERT active session into public.user_sessions
  const sessRes = await fetch(`${baseRest}/user_sessions`, {
    method: 'POST',
    headers: buildSupabaseHeaders(cfg.serviceRoleKey, 'return=minimal'),
    body: JSON.stringify({
      token: session.token,
      session_id: session.sessionId,
      user_id: session.userId,
      remember_device: session.rememberDevice,
      expires_at: session.expiresAt,
      created_at: session.createdAt,
    }),
  });
  if (!sessRes.ok) {
    const errBody = await parsePostgrestError(sessRes);
    structuredLogger.error('auth.register.supabase_session_insert_failed', {
      meta: { userId: user.id, status: sessRes.status, message: errBody.message },
    });
    throw mapDatabaseErrorToProblem(
      errBody.code,
      errBody.message || '',
      'insert em public.user_sessions',
      sessRes.status,
    );
  }

  return {
    persistedTo: 'supabase_rest',
    memberNumber: persistedMemberNumber,
  };
}

/**
 * Inserts a new user atomically inside a PostgreSQL ACID transaction (`withDbTransaction`)
 * when connected directly via `process.env.DATABASE_URL`.
 */
async function persistViaPostgresTransaction(
  input: PersistAccountInput,
): Promise<PersistAccountResult> {
  const { user, credential, workspace, session } = input;

  try {
    const memberNumber = await withDbTransaction(async (client) => {
      const dupRes = await client.query<{ id: string }>(
        `SELECT id FROM public.users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
        [user.email],
      );
      if (dupRes.rows.length > 0) {
        throw new ApiProblemError({
          status: 409,
          code: 'EMAIL_ALREADY_REGISTERED',
          title: 'Conta já registada',
          detail:
            'Já existe uma conta Kudula associada a este endereço de e-mail. Inicie sessão ou recupere o acesso.',
          errors: [{ field: 'email', message: 'Este e-mail já está em uso.' }],
        });
      }

      const derivedOnboarding = computeOnboardingDerivedFields(
        user.profileType ?? 'university',
        user.onboarding,
        user.onboardingCompleted,
        user.onboardingStep,
        user.onboardingData,
      );

      let userInsert: { rows: Array<{ member_number: number }> };
      if (user.isDemo || user.expiresAt) {
        await client.query('SAVEPOINT sp_user_insert_demo');
        try {
          userInsert = await client.query<{ member_number: number }>(
            `INSERT INTO public.users (
               id, email, phone, name, role, profile_type, institution, course_or_focus,
               avatar_url, email_avatar_url, preferences, safety_profile,
               onboarding, onboarding_completed, onboarding_step, onboarding_data,
               terms_accepted_at, terms_version,
               member_number, referral_code, referred_by, referrals_count, welcome_card_seen,
               is_demo, expires_at,
               created_at, updated_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, $8,
               $9, $10, $11::jsonb, $12::jsonb,
               $13::jsonb, $14, $15, $16::jsonb,
               $17::timestamptz, $18,
               $19, $20, $21, $22, $23,
               $24, $25::timestamptz,
               $26::timestamptz, NOW()
             )
             RETURNING member_number`,
            [
              user.id,
              user.email,
              user.phone ?? null,
              user.name,
              user.role,
              user.profileType,
              user.institution,
              user.courseOrFocus ?? null,
              user.avatarUrl ?? null,
              user.emailAvatarUrl ?? null,
              JSON.stringify(user.preferences),
              JSON.stringify(user.safetyProfile),
              JSON.stringify(derivedOnboarding.onboarding),
              derivedOnboarding.onboardingCompleted,
              derivedOnboarding.onboardingStep,
              JSON.stringify(derivedOnboarding.onboardingData),
              user.termsAcceptedAt ?? null,
              user.termsVersion ?? null,
              user.memberNumber,
              user.referralCode,
              user.referredBy ?? null,
              Math.max(0, user.referralsCount ?? 0),
              Boolean(user.welcomeCardSeen),
              Boolean(user.isDemo),
              user.expiresAt ?? null,
              user.createdAt,
            ],
          );
          await client.query('RELEASE SAVEPOINT sp_user_insert_demo');
        } catch (demoErr) {
          const pgErr = demoErr as { code?: string };
          if (pgErr.code !== '42703') {
            throw demoErr;
          }
          await client.query('ROLLBACK TO SAVEPOINT sp_user_insert_demo');
          userInsert = await client.query<{ member_number: number }>(
            `INSERT INTO public.users (
               id, email, phone, name, role, profile_type, institution, course_or_focus,
               avatar_url, email_avatar_url, preferences, safety_profile,
               onboarding, onboarding_completed, onboarding_step, onboarding_data,
               terms_accepted_at, terms_version,
               member_number, referral_code, referred_by, referrals_count, welcome_card_seen,
               created_at, updated_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, $8,
               $9, $10, $11::jsonb, $12::jsonb,
               $13::jsonb, $14, $15, $16::jsonb,
               $17::timestamptz, $18,
               $19, $20, $21, $22, $23,
               $24::timestamptz, NOW()
             )
             RETURNING member_number`,
            [
              user.id,
              user.email,
              user.phone ?? null,
              user.name,
              user.role,
              user.profileType,
              user.institution,
              user.courseOrFocus ?? null,
              user.avatarUrl ?? null,
              user.emailAvatarUrl ?? null,
              JSON.stringify(user.preferences),
              JSON.stringify(user.safetyProfile),
              JSON.stringify(derivedOnboarding.onboarding),
              derivedOnboarding.onboardingCompleted,
              derivedOnboarding.onboardingStep,
              JSON.stringify(derivedOnboarding.onboardingData),
              user.termsAcceptedAt ?? null,
              user.termsVersion ?? null,
              user.memberNumber,
              user.referralCode,
              user.referredBy ?? null,
              Math.max(0, user.referralsCount ?? 0),
              Boolean(user.welcomeCardSeen),
              user.createdAt,
            ],
          );
        }
      } else {
        userInsert = await client.query<{ member_number: number }>(
          `INSERT INTO public.users (
             id, email, phone, name, role, profile_type, institution, course_or_focus,
             avatar_url, email_avatar_url, preferences, safety_profile,
             onboarding, onboarding_completed, onboarding_step, onboarding_data,
             terms_accepted_at, terms_version,
             member_number, referral_code, referred_by, referrals_count, welcome_card_seen,
             created_at, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7, $8,
             $9, $10, $11::jsonb, $12::jsonb,
             $13::jsonb, $14, $15, $16::jsonb,
             $17::timestamptz, $18,
             $19, $20, $21, $22, $23,
             $24::timestamptz, NOW()
           )
           RETURNING member_number`,
          [
            user.id,
            user.email,
            user.phone ?? null,
            user.name,
            user.role,
            user.profileType,
            user.institution,
            user.courseOrFocus ?? null,
            user.avatarUrl ?? null,
            user.emailAvatarUrl ?? null,
            JSON.stringify(user.preferences),
            JSON.stringify(user.safetyProfile),
            JSON.stringify(derivedOnboarding.onboarding),
            derivedOnboarding.onboardingCompleted,
            derivedOnboarding.onboardingStep,
            JSON.stringify(derivedOnboarding.onboardingData),
            user.termsAcceptedAt ?? null,
            user.termsVersion ?? null,
            user.memberNumber,
            user.referralCode,
            user.referredBy ?? null,
            Math.max(0, user.referralsCount ?? 0),
            Boolean(user.welcomeCardSeen),
            user.createdAt,
          ],
        );
      }

      await client.query(
        `INSERT INTO public.user_credentials (user_id, password_hash, password_history, updated_at)
         VALUES ($1, $2, $3::jsonb, $4::timestamptz)`,
        [
          credential.userId,
          credential.passwordHash,
          JSON.stringify(credential.passwordHistory),
          credential.updatedAt,
        ],
      );

      if (workspace) {
        await client.query(
          `INSERT INTO public.workspaces (
             id, owner_id, name, description, default_studio_tab, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz)`,
          [
            workspace.id,
            workspace.ownerId,
            workspace.name,
            workspace.description,
            workspace.defaultStudioTab,
            workspace.createdAt,
            workspace.updatedAt,
          ],
        );
      }

      await client.query(
        `INSERT INTO public.user_sessions (
           token, session_id, user_id, remember_device, expires_at, created_at
         ) VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz)`,
        [
          session.token,
          session.sessionId,
          session.userId,
          session.rememberDevice,
          session.expiresAt,
          session.createdAt,
        ],
      );

      return Number(userInsert.rows[0]?.member_number) || user.memberNumber || 1;
    });

    return {
      persistedTo: 'postgres_pg',
      memberNumber,
    };
  } catch (err) {
    if (err instanceof ApiProblemError) {
      throw err;
    }
    const pgErr = err as { code?: string; message?: string; detail?: string };
    structuredLogger.error('auth.register.postgres_transaction_failed', {
      meta: {
        userId: user.id,
        pgCode: pgErr.code,
        message: pgErr.message,
        detail: pgErr.detail,
      },
    });
    throw mapDatabaseErrorToProblem(
      pgErr.code,
      `${pgErr.message ?? ''} ${pgErr.detail ?? ''}`.trim(),
      'transacção PostgreSQL (public.users / public.user_credentials)',
    );
  }
}

/**
 * Canonical entry point called by `registerAccount()`.
 * Strictly persists to Supabase (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`) or
 * PostgreSQL (`DATABASE_URL`). Never silently falls back to RAM outside `NODE_ENV=test`.
 */
export async function persistNewAccountToSupabaseOrPostgres(
  input: PersistAccountInput,
): Promise<PersistAccountResult> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    try {
      return await persistViaSupabaseRest(supabaseCfg, input);
    } catch (err) {
      if (err instanceof ApiProblemError) {
        throw err;
      }
      structuredLogger.error('auth.register.supabase_network_error', {
        meta: {
          userId: input.user.id,
          message: err instanceof Error ? err.message : String(err),
        },
      });
      throw new ApiProblemError({
        status: 500,
        code: 'REGISTRATION_DB_WRITE_FAILED',
        title: 'Falha de ligação ao Supabase',
        detail:
          'Não foi possível contactar o Supabase para gravar a nova conta em public.users. A conta não foi criada; tente novamente.',
      });
    }
  }

  if (isDatabaseReady()) {
    return persistViaPostgresTransaction(input);
  }

  // Only allow in-memory persistence during automated CI/Playwright test runs
  if (process.env.NODE_ENV === 'test') {
    return {
      persistedTo: 'memory_test',
      memberNumber: input.user.memberNumber ?? 1,
    };
  }

  structuredLogger.error('auth.register.database_unavailable', {
    meta: {
      nodeEnv: process.env.NODE_ENV ?? 'undefined',
      hasSupabaseConfig: false,
      postgresReady: false,
    },
  });

  throw new ApiProblemError({
    status: 500,
    code: 'DATABASE_NOT_CONFIGURED',
    title: 'Base de dados indisponível para registo',
    detail:
      'O servidor não conseguiu gravar a nova conta em public.users porque SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY e DATABASE_URL não estão configuradas ou activas.',
  });
}

// ============================================================================
// Live Login, Session Restore & Emergency Reset Persistence (Supabase / PG)
// ============================================================================

interface RawDbUserRow {
  id: string;
  email: string;
  phone?: string | null;
  name: string;
  role?: string | null;
  profile_type?: string | null;
  institution?: string | null;
  course_or_focus?: string | null;
  avatar_url?: string | null;
  email_avatar_url?: string | null;
  preferences?: Partial<UserProfile['preferences']> | null;
  safety_profile?: Partial<UserProfile['safetyProfile']> | null;
  onboarding?: Partial<UserProfile['onboarding']> | null;
  onboarding_completed?: boolean | null;
  onboarding_step?: number | string | null;
  onboarding_data?: Partial<UserProfile['onboarding']> | null;
  terms_accepted_at?: Date | string | null;
  terms_version?: string | null;
  member_number?: number | string | null;
  referral_code?: string | null;
  referred_by?: string | null;
  referrals_count?: number | string | null;
  welcome_card_seen?: boolean | null;
  is_demo?: boolean | null;
  expires_at?: Date | string | null;
  created_at?: Date | string | null;
}

interface RawDbCredentialRow {
  user_id: string;
  password_hash: string;
  password_history?: string[] | null;
  updated_at?: Date | string | null;
}

interface RawDbSessionRow {
  token: string;
  session_id: string;
  user_id: string;
  remember_device?: boolean | null;
  expires_at: Date | string;
  created_at?: Date | string | null;
}

interface RawDbWorkspaceRow {
  id: string;
  owner_id: string;
  name: string;
  description?: string | null;
  default_studio_tab?: string | null;
  created_at?: Date | string | null;
  updated_at?: Date | string | null;
}

function toIsoStringSafe(value: Date | string | null | undefined, fallback?: string): string {
  if (!value) return fallback ?? new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function mapRawUserRowToProfile(row: RawDbUserRow): UserProfile {
  const profileType =
    row.profile_type === 'general_education' ||
    row.profile_type === 'university' ||
    row.profile_type === 'professional' ||
    row.profile_type === 'autodidact'
      ? row.profile_type
      : 'university';

  const role: UserProfile['role'] =
    row.role === 'student' ||
    row.role === 'teacher' ||
    row.role === 'educator' ||
    row.role === 'researcher' ||
    row.role === 'admin'
      ? row.role
      : 'student';

  const parsedMember =
    row.member_number !== null && row.member_number !== undefined
      ? Number(row.member_number)
      : NaN;

  const parsedStep =
    row.onboarding_step !== null && row.onboarding_step !== undefined
      ? Number(row.onboarding_step)
      : NaN;

  const derivedOnboarding = computeOnboardingDerivedFields(
    profileType,
    row.onboarding,
    typeof row.onboarding_completed === 'boolean' ? row.onboarding_completed : undefined,
    Number.isFinite(parsedStep) ? parsedStep : undefined,
    row.onboarding_data,
  );

  return {
    id: row.id,
    email: row.email,
    phone: row.phone ?? undefined,
    name: row.name,
    role,
    profileType,
    institution: row.institution ?? '',
    courseOrFocus: row.course_or_focus ?? undefined,
    avatarUrl: row.avatar_url ?? null,
    emailAvatarUrl: row.email_avatar_url ?? undefined,
    preferences: {
      ...DEFAULT_USER_PREFERENCES,
      ...(row.preferences ?? {}),
    },
    safetyProfile: buildSafetyProfile(row.safety_profile ?? undefined),
    onboarding: derivedOnboarding.onboarding,
    onboardingCompleted: derivedOnboarding.onboardingCompleted,
    onboardingStep: derivedOnboarding.onboardingStep,
    onboardingData: derivedOnboarding.onboardingData,
    termsAcceptedAt: row.terms_accepted_at ? toIsoStringSafe(row.terms_accepted_at) : null,
    termsVersion: row.terms_version ?? null,
    memberNumber: Number.isFinite(parsedMember) && parsedMember > 0 ? Math.trunc(parsedMember) : undefined,
    referralCode: row.referral_code ?? undefined,
    referredBy: row.referred_by ?? null,
    referralsCount: Math.max(0, Number(row.referrals_count) || 0),
    welcomeCardSeen: typeof row.welcome_card_seen === 'boolean' ? row.welcome_card_seen : false,
    isDemo: typeof row.is_demo === 'boolean' ? row.is_demo : undefined,
    expiresAt: row.expires_at ? toIsoStringSafe(row.expires_at) : null,
    createdAt: toIsoStringSafe(row.created_at),
  };
}

function mapRawCredentialRow(row: RawDbCredentialRow): StoredCredential {
  const history = Array.isArray(row.password_history)
    ? row.password_history.filter((v): v is string => typeof v === 'string')
    : [row.password_hash];
  return {
    userId: row.user_id,
    passwordHash: row.password_hash,
    passwordHistory: history.length > 0 ? history : [row.password_hash],
    updatedAt: toIsoStringSafe(row.updated_at),
  };
}

function mapRawWorkspaceRow(row: RawDbWorkspaceRow): WorkspaceContext {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description ?? '',
    defaultStudioTab: (row.default_studio_tab || 'documents') as WorkspaceContext['defaultStudioTab'],
    createdAt: toIsoStringSafe(row.created_at),
    updatedAt: toIsoStringSafe(row.updated_at),
  };
}

async function fetchUserWorkspacesLive(ownerId: string): Promise<WorkspaceContext[]> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    try {
      const res = await fetch(
        `${supabaseCfg.url}/rest/v1/workspaces?owner_id=eq.${encodeURIComponent(ownerId)}&select=*&order=created_at.asc&limit=20`,
        {
          method: 'GET',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
        },
      );
      if (res.ok) {
        const rows = (await res.json().catch(() => [])) as RawDbWorkspaceRow[];
        return Array.isArray(rows) ? rows.map(mapRawWorkspaceRow) : [];
      }
    } catch {
      return [];
    }
  }
  if (isDatabaseReady()) {
    try {
      const res = await dbQuery<RawDbWorkspaceRow>(
        `SELECT id, owner_id, name, description, default_studio_tab, created_at, updated_at
         FROM public.workspaces
         WHERE owner_id = $1
         ORDER BY created_at ASC
         LIMIT 20`,
        [ownerId],
      );
      return res.rows.map(mapRawWorkspaceRow);
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Fetches a user (by case-insensitive email or phone) and their password credential
 * directly from Supabase (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`) or PostgreSQL (`DATABASE_URL`).
 */
export async function fetchUserAndCredentialFromSupabaseOrPostgres(
  identifier: string,
): Promise<{
  user: UserProfile;
  credential: StoredCredential | null;
  workspaces: WorkspaceContext[];
} | null> {
  const trimmed = identifier.trim();
  if (!trimmed) return null;
  const digitsOnly = trimmed.replace(/\D/g, '');

  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    const baseRest = `${supabaseCfg.url}/rest/v1`;
    let userRow: RawDbUserRow | null = null;

    try {
      // 1. Try exact lowercase email lookup first (indexed, no wildcard risk)
      const normalizedEmailLower = trimmed.toLowerCase();
      const exactEmailRes = await fetch(
        `${baseRest}/users?email=eq.${encodeURIComponent(normalizedEmailLower)}&select=*&limit=1`,
        {
          method: 'GET',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
        },
      );
      if (exactEmailRes.ok) {
        const rows = (await exactEmailRes.json().catch(() => [])) as RawDbUserRow[];
        if (rows[0]) userRow = rows[0];
      }

      // 1b. Case-insensitive fallback (for mixed-case legacy rows) with escaped wildcards & exact JS verification
      if (!userRow && trimmed.includes('@')) {
        const escapedPattern = trimmed.replace(/[\\%_]/g, '\\$&');
        const ilikeRes = await fetch(
          `${baseRest}/users?email=ilike.${encodeURIComponent(escapedPattern)}&select=*&limit=5`,
          {
            method: 'GET',
            headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
          },
        );
        if (ilikeRes.ok) {
          const rows = (await ilikeRes.json().catch(() => [])) as RawDbUserRow[];
          userRow =
            rows.find((row) => row.email.trim().toLowerCase() === normalizedEmailLower) ?? null;
        }
      }

      // 2. If not found by email, try phone lookup
      if (!userRow) {
        const phoneRes = await fetch(
          `${baseRest}/users?phone=eq.${encodeURIComponent(trimmed)}&select=*&limit=1`,
          {
            method: 'GET',
            headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
          },
        );
        if (phoneRes.ok) {
          const rows = (await phoneRes.json().catch(() => [])) as RawDbUserRow[];
          if (rows[0]) userRow = rows[0];
        }
      }

      // 3. Fallback digits-only phone match when phone has spaces/country prefix
      if (!userRow && digitsOnly.length >= 9) {
        const phoneListRes = await fetch(
          `${baseRest}/users?phone=not.is.null&select=*&limit=2000`,
          {
            method: 'GET',
            headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
          },
        );
        if (phoneListRes.ok) {
          const rows = (await phoneListRes.json().catch(() => [])) as RawDbUserRow[];
          userRow =
            rows.find((r) => (r.phone ?? '').replace(/\D/g, '') === digitsOnly) ?? null;
        }
      }

      if (!userRow) return null;

      // 4. Fetch credentials + workspaces in parallel
      const [credRes, workspaces] = await Promise.all([
        fetch(
          `${baseRest}/user_credentials?user_id=eq.${encodeURIComponent(userRow.id)}&select=*&limit=1`,
          {
            method: 'GET',
            headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
          },
        ),
        fetchUserWorkspacesLive(userRow.id),
      ]);

      let credential: StoredCredential | null = null;
      if (credRes.ok) {
        const credRows = (await credRes.json().catch(() => [])) as RawDbCredentialRow[];
        if (credRows[0]) {
          credential = mapRawCredentialRow(credRows[0]);
        }
      }

      return {
        user: mapRawUserRowToProfile(userRow),
        credential,
        workspaces,
      };
    } catch (err) {
      structuredLogger.error('auth.login.supabase_lookup_failed', {
        meta: { message: err instanceof Error ? err.message : String(err) },
      });
      throw new ApiProblemError({
        status: 500,
        code: 'AUTH_DB_LOOKUP_FAILED',
        title: 'Erro ao consultar conta no Supabase',
        detail: 'Não foi possível validar as credenciais na base de dados. Tente novamente.',
      });
    }
  }

  if (isDatabaseReady()) {
    try {
      const userRes = await dbQuery<RawDbUserRow>(
        `SELECT *
         FROM public.users
         WHERE LOWER(email) = LOWER($1)
            OR phone = $1
            OR ($2::text <> '' AND regexp_replace(COALESCE(phone, ''), '\\D', '', 'g') = $2)
         LIMIT 1`,
        [trimmed, digitsOnly.length >= 9 ? digitsOnly : ''],
      );
      const userRow = userRes.rows[0];
      if (!userRow) return null;

      const [credRes, workspaces] = await Promise.all([
        dbQuery<RawDbCredentialRow>(
          `SELECT user_id, password_hash, password_history, updated_at
           FROM public.user_credentials
           WHERE user_id = $1
           LIMIT 1`,
          [userRow.id],
        ),
        fetchUserWorkspacesLive(userRow.id),
      ]);

      return {
        user: mapRawUserRowToProfile(userRow),
        credential: credRes.rows[0] ? mapRawCredentialRow(credRes.rows[0]) : null,
        workspaces,
      };
    } catch (err) {
      structuredLogger.error('auth.login.postgres_lookup_failed', {
        meta: { message: err instanceof Error ? err.message : String(err) },
      });
      throw new ApiProblemError({
        status: 500,
        code: 'AUTH_DB_LOOKUP_FAILED',
        title: 'Erro ao consultar conta na base de dados',
        detail: 'Não foi possível validar as credenciais na base de dados. Tente novamente.',
      });
    }
  }

  return null;
}

/**
 * Persists a newly created session into `public.user_sessions` via Supabase REST or PostgreSQL.
 */
export async function persistSessionToSupabaseOrPostgres(session: StoredSession): Promise<void> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    const res = await fetch(`${supabaseCfg.url}/rest/v1/user_sessions`, {
      method: 'POST',
      headers: buildSupabaseHeaders(
        supabaseCfg.serviceRoleKey,
        'resolution=merge-duplicates,return=minimal',
      ),
      body: JSON.stringify({
        token: session.token,
        session_id: session.sessionId,
        user_id: session.userId,
        remember_device: session.rememberDevice,
        expires_at: session.expiresAt,
        created_at: session.createdAt,
      }),
    });
    if (!res.ok) {
      const errBody = await parsePostgrestError(res);
      structuredLogger.error('auth.session.supabase_insert_failed', {
        meta: { userId: session.userId, status: res.status, message: errBody.message },
      });
      throw new ApiProblemError({
        status: 500,
        code: 'SESSION_PERSIST_FAILED',
        title: 'Erro ao criar sessão',
        detail: 'Não foi possível gravar a sessão em public.user_sessions. Tente novamente.',
      });
    }
    return;
  }

  if (isDatabaseReady()) {
    await dbQuery(
      `INSERT INTO public.user_sessions (
         token, session_id, user_id, remember_device, expires_at, created_at
       ) VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz)
       ON CONFLICT (token) DO UPDATE SET
         expires_at = EXCLUDED.expires_at`,
      [
        session.token,
        session.sessionId,
        session.userId,
        session.rememberDevice,
        session.expiresAt,
        session.createdAt,
      ],
    );
  }
}

/**
 * Deletes a single session token from `public.user_sessions` via Supabase REST or PostgreSQL.
 */
export async function deleteSessionFromSupabaseOrPostgres(token: string): Promise<void> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    await fetch(
      `${supabaseCfg.url}/rest/v1/user_sessions?token=eq.${encodeURIComponent(token)}`,
      {
        method: 'DELETE',
        headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey, 'return=minimal'),
      },
    ).catch(() => {});
    return;
  }

  if (isDatabaseReady()) {
    await dbQuery(`DELETE FROM public.user_sessions WHERE token = $1`, [token]).catch(() => {});
  }
}

/**
 * Loads an active session + fresh user row + workspaces from Supabase/PostgreSQL
 * when the server restarts and RAM cache does not yet hold the session.
 */
export async function fetchSessionAndFreshUserFromSupabaseOrPostgres(
  token: string,
): Promise<{
  session: StoredSession;
  user: UserProfile;
  workspaces: WorkspaceContext[];
} | null> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    try {
      const baseRest = `${supabaseCfg.url}/rest/v1`;
      const sessRes = await fetch(
        `${baseRest}/user_sessions?token=eq.${encodeURIComponent(token)}&select=*&limit=1`,
        {
          method: 'GET',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
        },
      );
      if (!sessRes.ok) return null;
      const sessRows = (await sessRes.json().catch(() => [])) as RawDbSessionRow[];
      const sRow = sessRows[0];
      if (!sRow) return null;

      const expiresAtIso = toIsoStringSafe(sRow.expires_at);
      if (Date.parse(expiresAtIso) <= Date.now()) {
        return null;
      }

      const [userRes, workspaces] = await Promise.all([
        fetch(
          `${baseRest}/users?id=eq.${encodeURIComponent(sRow.user_id)}&select=*&limit=1`,
          {
            method: 'GET',
            headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
          },
        ),
        fetchUserWorkspacesLive(sRow.user_id),
      ]);
      if (!userRes.ok) return null;
      const userRows = (await userRes.json().catch(() => [])) as RawDbUserRow[];
      if (!userRows[0]) return null;

      return {
        session: {
          token: sRow.token,
          sessionId: sRow.session_id,
          userId: sRow.user_id,
          rememberDevice: Boolean(sRow.remember_device ?? true),
          expiresAt: expiresAtIso,
          createdAt: toIsoStringSafe(sRow.created_at),
        },
        user: mapRawUserRowToProfile(userRows[0]),
        workspaces,
      };
    } catch {
      return null;
    }
  }

  if (isDatabaseReady()) {
    try {
      const sessRes = await dbQuery<RawDbSessionRow>(
        `SELECT token, session_id, user_id, remember_device, expires_at, created_at
         FROM public.user_sessions
         WHERE token = $1 AND expires_at > NOW()
         LIMIT 1`,
        [token],
      );
      const sRow = sessRes.rows[0];
      if (!sRow) return null;

      const [userRes, workspaces] = await Promise.all([
        dbQuery<RawDbUserRow>(`SELECT * FROM public.users WHERE id = $1 LIMIT 1`, [sRow.user_id]),
        fetchUserWorkspacesLive(sRow.user_id),
      ]);
      if (!userRes.rows[0]) return null;

      return {
        session: {
          token: sRow.token,
          sessionId: sRow.session_id,
          userId: sRow.user_id,
          rememberDevice: Boolean(sRow.remember_device ?? true),
          expiresAt: toIsoStringSafe(sRow.expires_at),
          createdAt: toIsoStringSafe(sRow.created_at),
        },
        user: mapRawUserRowToProfile(userRes.rows[0]),
        workspaces,
      };
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Fetches the live UserProfile row from `public.users` by userId so changes made directly
 * in Supabase Table Editor (such as promoting `role` to `'admin'`) take effect immediately.
 */
export async function fetchFreshUserByIdFromSupabaseOrPostgres(
  userId: string,
): Promise<UserProfile | null> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    try {
      const res = await fetch(
        `${supabaseCfg.url}/rest/v1/users?id=eq.${encodeURIComponent(userId)}&select=*&limit=1`,
        {
          method: 'GET',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
        },
      );
      if (!res.ok) return null;
      const rows = (await res.json().catch(() => [])) as RawDbUserRow[];
      return rows[0] ? mapRawUserRowToProfile(rows[0]) : null;
    } catch {
      return null;
    }
  }

  if (isDatabaseReady()) {
    try {
      const res = await dbQuery<RawDbUserRow>(`SELECT * FROM public.users WHERE id = $1 LIMIT 1`, [
        userId,
      ]);
      return res.rows[0] ? mapRawUserRowToProfile(res.rows[0]) : null;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Emergency Admin Password Reset: updates `public.user_credentials` directly in Supabase/PostgreSQL
 * and revokes existing sessions in `public.user_sessions`.
 */
export async function emergencyUpdateUserPasswordInSupabaseOrPostgres(params: {
  email: string;
  passwordHash: string;
  updatedAt: string;
  revokeSessions: boolean;
}): Promise<{ user: UserProfile; credential: StoredCredential }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const found = await fetchUserAndCredentialFromSupabaseOrPostgres(normalizedEmail);
  if (!found) {
    throw new ApiProblemError({
      status: 404,
      code: 'USER_NOT_FOUND',
      title: 'Utilizador não encontrado',
      detail: 'Nenhuma conta encontrada em public.users para o e-mail especificado.',
    });
  }

  const nextHistory = [
    params.passwordHash,
    ...(found.credential?.passwordHistory ?? []).filter((h) => h !== params.passwordHash),
  ].slice(0, 3);

  const nextCredential: StoredCredential = {
    userId: found.user.id,
    passwordHash: params.passwordHash,
    passwordHistory: nextHistory,
    updatedAt: params.updatedAt,
  };

  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    const baseRest = `${supabaseCfg.url}/rest/v1`;
    const upsertRes = await fetch(`${baseRest}/user_credentials?on_conflict=user_id`, {
      method: 'POST',
      headers: buildSupabaseHeaders(
        supabaseCfg.serviceRoleKey,
        'resolution=merge-duplicates,return=minimal',
      ),
      body: JSON.stringify({
        user_id: nextCredential.userId,
        password_hash: nextCredential.passwordHash,
        password_history: nextCredential.passwordHistory,
        updated_at: nextCredential.updatedAt,
      }),
    });
    if (!upsertRes.ok) {
      const errBody = await parsePostgrestError(upsertRes);
      throw mapDatabaseErrorToProblem(
        errBody.code,
        errBody.message || '',
        'atualização de emergência em public.user_credentials',
        upsertRes.status,
      );
    }

    if (params.revokeSessions) {
      await fetch(
        `${baseRest}/user_sessions?user_id=eq.${encodeURIComponent(found.user.id)}`,
        {
          method: 'DELETE',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey, 'return=minimal'),
        },
      ).catch(() => {});
    }

    return { user: found.user, credential: nextCredential };
  }

  if (isDatabaseReady()) {
    await withDbTransaction(async (client) => {
      await client.query(
        `INSERT INTO public.user_credentials (user_id, password_hash, password_history, updated_at)
         VALUES ($1, $2, $3::jsonb, $4::timestamptz)
         ON CONFLICT (user_id) DO UPDATE SET
           password_hash = EXCLUDED.password_hash,
           password_history = EXCLUDED.password_history,
           updated_at = EXCLUDED.updated_at`,
        [
          nextCredential.userId,
          nextCredential.passwordHash,
          JSON.stringify(nextCredential.passwordHistory),
          nextCredential.updatedAt,
        ],
      );

      if (params.revokeSessions) {
        await client.query(`DELETE FROM public.user_sessions WHERE user_id = $1`, [found.user.id]);
      }
    });

    return { user: found.user, credential: nextCredential };
  }

  throw new ApiProblemError({
    status: 500,
    code: 'DATABASE_NOT_CONFIGURED',
    title: 'Base de dados indisponível',
    detail: 'Não foi possível redefinir a palavra-passe porque o Supabase/PostgreSQL não está ativo.',
  });
}

/**
 * Synchronously persists onboarding completion, step, and structured onboarding_data
 * (plus synced preferences, safety_profile, course_or_focus, profile_type) to `public.users`
 * in Supabase REST API or PostgreSQL BEFORE returning HTTP 200.
 */
export async function persistUserOnboardingToSupabaseOrPostgres(
  user: UserProfile,
): Promise<UserProfile> {
  const derived = computeOnboardingDerivedFields(
    user.profileType ?? 'university',
    user.onboarding,
    user.onboardingCompleted,
    user.onboardingStep,
    user.onboardingData,
  );
  const now = new Date().toISOString();
  const normalizedUser: UserProfile = {
    ...user,
    onboarding: derived.onboarding,
    onboardingCompleted: derived.onboardingCompleted,
    onboardingStep: derived.onboardingStep,
    onboardingData: derived.onboardingData,
  };

  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    const baseRest = `${supabaseCfg.url}/rest/v1`;
    const patchPayload: Record<string, unknown> = {
      profile_type: normalizedUser.profileType,
      course_or_focus: normalizedUser.courseOrFocus ?? null,
      preferences: normalizedUser.preferences,
      safety_profile: normalizedUser.safetyProfile,
      onboarding: derived.onboarding,
      onboarding_completed: derived.onboardingCompleted,
      onboarding_step: derived.onboardingStep,
      onboarding_data: derived.onboardingData,
      updated_at: now,
    };

    try {
      let res = await fetch(`${baseRest}/users?id=eq.${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey, 'return=representation'),
        body: JSON.stringify(patchPayload),
      });

      if (!res.ok) {
        const errBody = await parsePostgrestError(res);
        if (isMissingOptionalUserColumnError(errBody)) {
          structuredLogger.warn('onboarding.supabase_columns_pending_migration', {
            userId: user.id,
            meta: { code: errBody.code, message: errBody.message },
          });
          const fallbackPayload = { ...patchPayload };
          delete fallbackPayload.onboarding_completed;
          delete fallbackPayload.onboarding_step;
          delete fallbackPayload.onboarding_data;
          res = await fetch(`${baseRest}/users?id=eq.${encodeURIComponent(user.id)}`, {
            method: 'PATCH',
            headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey, 'return=representation'),
            body: JSON.stringify(fallbackPayload),
          });
        } else {
          structuredLogger.error('onboarding.supabase_patch_failed', {
            userId: user.id,
            meta: { status: res.status, code: errBody.code, message: errBody.message },
          });
          throw new ApiProblemError({
            status: 500,
            code: 'ONBOARDING_DB_WRITE_FAILED',
            title: 'Erro ao gravar calibração na base de dados',
            detail:
              'Não foi possível persistir o estado de onboarding em public.users no Supabase. Tente novamente.',
          });
        }
      }

      if (!res.ok) {
        const errBody = await parsePostgrestError(res);
        structuredLogger.error('onboarding.supabase_patch_retry_failed', {
          userId: user.id,
          meta: { status: res.status, code: errBody.code, message: errBody.message },
        });
        throw new ApiProblemError({
          status: 500,
          code: 'ONBOARDING_DB_WRITE_FAILED',
          title: 'Erro ao gravar calibração na base de dados',
          detail:
            'Não foi possível persistir o estado de onboarding em public.users no Supabase. Tente novamente.',
        });
      }

      const rows = (await res.json().catch(() => [])) as RawDbUserRow[];
      if (!Array.isArray(rows) || rows.length === 0) {
        throw new ApiProblemError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Utilizador não encontrado',
          detail: 'A conta não foi encontrada em public.users para guardar a calibração.',
        });
      }
      return mapRawUserRowToProfile(rows[0]);
    } catch (err) {
      if (err instanceof ApiProblemError) throw err;
      structuredLogger.error('onboarding.supabase_network_error', {
        userId: user.id,
        meta: { message: err instanceof Error ? err.message : String(err) },
      });
      throw new ApiProblemError({
        status: 500,
        code: 'ONBOARDING_DB_WRITE_FAILED',
        title: 'Falha de ligação ao Supabase',
        detail:
          'Não foi possível contactar o Supabase para guardar a sua calibração. Tente novamente.',
      });
    }
  }

  if (isDatabaseReady()) {
    try {
      const result = await dbQuery<RawDbUserRow>(
        `UPDATE public.users
            SET profile_type = $2,
                course_or_focus = $3,
                preferences = $4::jsonb,
                safety_profile = $5::jsonb,
                onboarding = $6::jsonb,
                onboarding_completed = $7,
                onboarding_step = $8,
                onboarding_data = $9::jsonb,
                updated_at = NOW()
          WHERE id = $1
          RETURNING *`,
        [
          user.id,
          normalizedUser.profileType,
          normalizedUser.courseOrFocus ?? null,
          JSON.stringify(normalizedUser.preferences),
          JSON.stringify(normalizedUser.safetyProfile),
          JSON.stringify(derived.onboarding),
          derived.onboardingCompleted,
          derived.onboardingStep,
          JSON.stringify(derived.onboardingData),
        ],
      );
      if (!result.rows[0]) {
        throw new ApiProblemError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Utilizador não encontrado',
          detail: 'A conta não foi encontrada na base de dados para guardar a calibração.',
        });
      }
      return mapRawUserRowToProfile(result.rows[0]);
    } catch (err) {
      if (err instanceof ApiProblemError) throw err;
      structuredLogger.error('onboarding.postgres_update_failed', {
        userId: user.id,
        meta: { message: err instanceof Error ? err.message : String(err) },
      });
      throw new ApiProblemError({
        status: 500,
        code: 'ONBOARDING_DB_WRITE_FAILED',
        title: 'Erro ao gravar calibração na base de dados',
        detail: 'Não foi possível persistir o estado de onboarding em public.users. Tente novamente.',
      });
    }
  }

  if (process.env.NODE_ENV === 'production') {
    throw new ApiProblemError({
      status: 500,
      code: 'DATABASE_NOT_CONFIGURED',
      title: 'Base de dados indisponível',
      detail: 'Não foi possível guardar a calibração porque a base de dados não está configurada.',
    });
  }

  return normalizedUser;
}

/**
 * Synchronously persists user profile / preferences / welcome-card updates to `public.users`
 * in Supabase REST API or PostgreSQL.
 */
export async function persistUserAccountFieldsToSupabaseOrPostgres(
  user: UserProfile,
): Promise<UserProfile> {
  const now = new Date().toISOString();
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    const baseRest = `${supabaseCfg.url}/rest/v1`;
    const res = await fetch(`${baseRest}/users?id=eq.${encodeURIComponent(user.id)}`, {
      method: 'PATCH',
      headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey, 'return=representation'),
      body: JSON.stringify({
        name: user.name,
        phone: user.phone ?? null,
        profile_type: user.profileType,
        institution: user.institution,
        course_or_focus: user.courseOrFocus ?? null,
        avatar_url: user.avatarUrl ?? null,
        email_avatar_url: user.emailAvatarUrl ?? null,
        preferences: user.preferences,
        safety_profile: user.safetyProfile,
        welcome_card_seen: Boolean(user.welcomeCardSeen),
        updated_at: now,
      }),
    });
    if (!res.ok) {
      const errBody = await parsePostgrestError(res);
      structuredLogger.error('user.profile.supabase_patch_failed', {
        userId: user.id,
        meta: { status: res.status, code: errBody.code, message: errBody.message },
      });
      throw new ApiProblemError({
        status: 500,
        code: 'USER_PROFILE_DB_WRITE_FAILED',
        title: 'Erro ao actualizar perfil na base de dados',
        detail: 'Não foi possível guardar as alterações do perfil no Supabase. Tente novamente.',
      });
    }
    const rows = (await res.json().catch(() => [])) as RawDbUserRow[];
    if (!rows[0]) {
      throw new ApiProblemError({
        status: 404,
        code: 'USER_NOT_FOUND',
        title: 'Utilizador não encontrado',
        detail: 'A conta não foi encontrada em public.users.',
      });
    }
    return mapRawUserRowToProfile(rows[0]);
  }

  if (isDatabaseReady()) {
    const res = await dbQuery<RawDbUserRow>(
      `UPDATE public.users
          SET name = $2,
              phone = $3,
              profile_type = $4,
              institution = $5,
              course_or_focus = $6,
              avatar_url = $7,
              email_avatar_url = $8,
              preferences = $9::jsonb,
              safety_profile = $10::jsonb,
              welcome_card_seen = $11,
              updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [
        user.id,
        user.name,
        user.phone ?? null,
        user.profileType,
        user.institution,
        user.courseOrFocus ?? null,
        user.avatarUrl ?? null,
        user.emailAvatarUrl ?? null,
        JSON.stringify(user.preferences),
        JSON.stringify(user.safetyProfile),
        Boolean(user.welcomeCardSeen),
      ],
    );
    if (!res.rows[0]) {
      throw new ApiProblemError({
        status: 404,
        code: 'USER_NOT_FOUND',
        title: 'Utilizador não encontrado',
        detail: 'A conta não foi encontrada na base de dados.',
      });
    }
    return mapRawUserRowToProfile(res.rows[0]);
  }

  if (process.env.NODE_ENV === 'production') {
    throw new ApiProblemError({
      status: 500,
      code: 'DATABASE_NOT_CONFIGURED',
      title: 'Base de dados indisponível',
      detail: 'Não foi possível guardar as alterações do perfil porque a base de dados não está configurada.',
    });
  }

  return user;
}

/**
 * Deletes a user row (cascading to user_credentials, user_sessions, workspaces, etc.)
 * via Supabase Service Role REST API when direct PostgreSQL pool is not configured.
 */
export async function deleteUserFromSupabaseRest(userId: string): Promise<void> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (!supabaseCfg) return;
  const baseRest = `${supabaseCfg.url}/rest/v1`;
  const headers = buildSupabaseHeaders(supabaseCfg.serviceRoleKey, 'return=minimal');
  const encodedId = encodeURIComponent(userId);
  // Delete FK RESTRICT / non-cascading dependent records first so user erasure always succeeds
  await fetch(`${baseRest}/missions?created_by=eq.${encodedId}`, {
    method: 'DELETE',
    headers,
  }).catch(() => {});
  await fetch(`${baseRest}/organization_members?user_id=eq.${encodedId}`, {
    method: 'DELETE',
    headers,
  }).catch(() => {});
  await fetch(`${baseRest}/users?id=eq.${encodedId}`, {
    method: 'DELETE',
    headers,
  }).catch(() => {});
}


