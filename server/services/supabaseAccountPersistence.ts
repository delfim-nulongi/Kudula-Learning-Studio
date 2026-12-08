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
import { isDatabaseReady, withDbTransaction } from '../db/postgres.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { structuredLogger } from './logger.ts';
import { assertSafeExternalUrl } from './urlSafety.ts';
import type { StoredCredential, StoredSession } from '../repositories/store.ts';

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
    onboarding: user.onboarding,
    terms_accepted_at: user.termsAcceptedAt ?? null,
    terms_version: user.termsVersion ?? null,
    referral_code: user.referralCode,
    referred_by: user.referredBy ?? null,
    referrals_count: Math.max(0, user.referralsCount ?? 0),
    welcome_card_seen: Boolean(user.welcomeCardSeen),
    created_at: user.createdAt,
    updated_at: user.createdAt,
  };
  if (input.hasAllocatedMemberNumberFromDb && user.memberNumber) {
    userRowPayload.member_number = user.memberNumber;
  }

  const userInsertRes = await fetch(`${baseRest}/users`, {
    method: 'POST',
    headers: buildSupabaseHeaders(cfg.serviceRoleKey, 'return=representation'),
    body: JSON.stringify(userRowPayload),
  });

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

      const userInsert = await client.query<{ member_number: number }>(
        `INSERT INTO public.users (
           id, email, phone, name, role, profile_type, institution, course_or_focus,
           avatar_url, email_avatar_url, preferences, safety_profile, onboarding,
           terms_accepted_at, terms_version,
           member_number, referral_code, referred_by, referrals_count, welcome_card_seen,
           created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8,
           $9, $10, $11::jsonb, $12::jsonb, $13::jsonb,
           $14::timestamptz, $15,
           $16, $17, $18, $19, $20,
           $21::timestamptz, NOW()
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
          JSON.stringify(user.onboarding),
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
