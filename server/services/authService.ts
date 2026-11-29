import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type {
  AccountProfileType,
  AgeBand,
  AppLocale,
  AuthSession,
  RecoveryChannel,
  RecoveryRequestResponse,
  RecoveryVerifyResponse,
  UserProfile,
  UserRole,
} from '../../src/types/contracts.ts';
import { normalizeAppLocale } from './ai/localePrompt.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import {
  buildSafetyProfile,
  createDefaultOnboardingState,
  DEFAULT_SAFETY_PROFILE,
  DEFAULT_SCHOOL_CONTEXT,
  DEFAULT_USER_PREFERENCES,
  foundationStore,
  type StoredRecoveryChallenge,
} from '../repositories/store.ts';
import { sendPasswordRecoveryEmail } from './emailService.ts';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: UserProfile;
      authToken?: string;
    }
  }
}

const OTP_TTL_SECONDS = 300; // 5 minutes
const OTP_MAX_ATTEMPTS = 3;
const RESET_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes

// --- Cryptographic helpers (Node crypto scrypt + timingSafeEqual) ---

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(secret, salt, expected.length);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function hashTokenSha256(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateSixDigitOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function maskPhone(phone?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\s+/g, ' ').trim();
  if (digits.length < 6) return '***';
  return `${digits.slice(0, 7)} *** ${digits.slice(-3)}`;
}

function mapProfileTypeToRole(profileType: AccountProfileType): UserRole {
  if (profileType === 'professional') return 'researcher';
  return 'student';
}

// --- F0 Exploration / Demo Session ---
export function createFoundationSession(input?: {
  name?: string;
  email?: string;
  role?: UserRole;
  institution?: string;
  locale?: AppLocale;
}): AuthSession {
  const email = (input?.email?.trim() || 'equipa@nulongi.ao').toLowerCase();
  const preferredLocale = input?.locale ? normalizeAppLocale(input.locale) : undefined;
  let user = foundationStore.userRepo.findByEmail(email);

  if (!user) {
    const now = new Date().toISOString();
    user = foundationStore.userRepo.upsert({
      id: `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      name: input?.name?.trim() || 'Utilizador Kudula',
      email,
      role: input?.role ?? 'student',
      profileType: 'university',
      institution: input?.institution?.trim() || 'Kudula Web Foundation',
      preferences: {
        ...DEFAULT_USER_PREFERENCES,
        ...(preferredLocale ? { locale: preferredLocale } : {}),
      },
      safetyProfile: { ...DEFAULT_SAFETY_PROFILE },
      onboarding: createDefaultOnboardingState('university', { status: 'completed' }),
      createdAt: now,
    });
    foundationStore.workspaceRepo.create({
      ownerId: user.id,
      name: 'Workspace Principal',
      description: 'Espaço pessoal criado automaticamente na sessão.',
      defaultStudioTab: 'documents',
    });
  } else if (input?.name || input?.role || input?.institution || preferredLocale) {
    user = foundationStore.userRepo.upsert({
      ...user,
      name: input?.name?.trim() || user.name,
      role: input?.role ?? user.role,
      institution: input?.institution?.trim() || user.institution,
      preferences: {
        ...DEFAULT_USER_PREFERENCES,
        ...user.preferences,
        ...(preferredLocale ? { locale: preferredLocale } : {}),
      },
    });
  }

  const session = foundationStore.sessionRepo.create(user.id, true);
  return {
    sessionId: session.sessionId,
    token: session.token,
    expiresAt: session.expiresAt,
    user,
  };
}

// --- F1 SCR-03 & SCR-110: Multi-Institutional, General Education & Autodidact Registration ---
export function registerAccount(input: {
  name: string;
  email: string;
  phone?: string;
  password: string;
  profileType: AccountProfileType;
  institution?: string;
  gradeLevel?: string;
  ageBand?: AgeBand;
  guardianContactEmail?: string;
  locale?: AppLocale;
}): AuthSession {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = foundationStore.userRepo.findByEmail(normalizedEmail);
  if (existing && foundationStore.credentialRepo.findByUserId(existing.id)) {
    throw new ApiProblemError({
      status: 409,
      code: 'EMAIL_ALREADY_REGISTERED',
      title: 'Conta já registada',
      detail: 'Já existe uma conta Kudula associada a este endereço de e-mail. Inicie sessão ou recupere o acesso.',
      errors: [{ field: 'email', message: 'Este e-mail já está em uso.' }],
    });
  }

  const now = new Date().toISOString();
  const defaultInstitution =
    input.profileType === 'general_education'
      ? input.institution?.trim() || 'Ensino Secundário / Médio'
      : input.profileType === 'autodidact'
        ? 'Percurso Autodidata'
        : input.profileType === 'professional'
          ? input.institution?.trim() || 'Formação Profissional'
          : input.institution?.trim() || 'Ensino Superior';

  const extractedFocus =
    input.profileType === 'autodidact' && input.institution?.startsWith('Autodidata · ')
      ? input.institution
          .replace('Autodidata · ', '')
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : undefined;

  const resolvedGrade = input.gradeLevel?.trim() || DEFAULT_SCHOOL_CONTEXT.gradeLevel;
  const isLowerSecondary = /^(7|8|9)\./.test(resolvedGrade);
  const resolvedTrack = isLowerSecondary ? 'Tronco Comum' : DEFAULT_SCHOOL_CONTEXT.studyTrack;

  const safetyProfile = buildSafetyProfile(undefined, {
    ageBand: input.ageBand ?? 'unspecified',
    minorSafeMode: input.ageBand === 'under_16' || input.ageBand === '16_to_17',
    guardianContactEmail: input.guardianContactEmail?.trim() || undefined,
  });

  const user: UserProfile = {
    id: existing?.id ?? `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    name: input.name.trim(),
    email: normalizedEmail,
    phone: input.phone?.trim() || undefined,
    role: mapProfileTypeToRole(input.profileType),
    profileType: input.profileType,
    institution: defaultInstitution,
    courseOrFocus:
      input.profileType === 'general_education'
        ? `${resolvedGrade} · ${resolvedTrack}`
        : existing?.courseOrFocus,
    preferences: {
      ...DEFAULT_USER_PREFERENCES,
      ...(existing?.preferences ?? {}),
      ...(input.locale ? { locale: normalizeAppLocale(input.locale) } : {}),
    },
    safetyProfile,
    onboarding: createDefaultOnboardingState(input.profileType, {
      status: 'not_started',
      currentStep: 1,
      ...(extractedFocus && extractedFocus.length > 0 ? { focusDomains: extractedFocus } : {}),
      ...(input.profileType === 'general_education'
        ? {
            schoolContext: {
              ...DEFAULT_SCHOOL_CONTEXT,
              cycle: isLowerSecondary ? 'lower_secondary' : 'upper_secondary',
              gradeLevel: resolvedGrade,
              studyTrack: resolvedTrack,
            },
          }
        : {}),
    }),
    createdAt: existing?.createdAt ?? now,
  };

  foundationStore.userRepo.upsert(user);

  const passwordHash = hashSecret(input.password);
  foundationStore.credentialRepo.save({
    userId: user.id,
    passwordHash,
    passwordHistory: [passwordHash],
    updatedAt: now,
  });

  if (foundationStore.workspaceRepo.listByOwner(user.id).length === 0) {
    foundationStore.workspaceRepo.create({
      ownerId: user.id,
      name: 'Meu Workspace',
      description: `Espaço principal de ${user.name} (${defaultInstitution}).`,
      defaultStudioTab: 'documents',
    });
  }

  const session = foundationStore.sessionRepo.create(user.id, true);
  return {
    sessionId: session.sessionId,
    token: session.token,
    expiresAt: session.expiresAt,
    user,
  };
}

// --- F1 SCR-02: Email or Phone + Password Login ---
export function loginWithPassword(input: {
  identifier: string;
  password: string;
  rememberDevice?: boolean;
}): AuthSession {
  const user = foundationStore.userRepo.findByIdentifier(input.identifier);
  const credential = user ? foundationStore.credentialRepo.findByUserId(user.id) : undefined;

  if (!user || !credential || !verifySecret(input.password, credential.passwordHash)) {
    throw new ApiProblemError({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      title: 'Credenciais inválidas',
      detail:
        'O e-mail/telemóvel ou a palavra-passe não correspondem a uma conta registada. Verifique os dados ou crie uma conta.',
    });
  }

  const session = foundationStore.sessionRepo.create(user.id, input.rememberDevice ?? true);
  return {
    sessionId: session.sessionId,
    token: session.token,
    expiresAt: session.expiresAt,
    user,
  };
}

// --- F1 SCR-04: Password Recovery Request (Issues 6-digit OTP + Real Resend E-mail) ---
export async function requestPasswordRecovery(input: {
  identifier: string;
  channel: RecoveryChannel;
  locale?: AppLocale;
}): Promise<RecoveryRequestResponse> {
  const user = foundationStore.userRepo.findByIdentifier(input.identifier);
  if (!user) {
    throw new ApiProblemError({
      status: 404,
      code: 'ACCOUNT_NOT_FOUND',
      title: 'Conta não encontrada',
      detail:
        'Não encontrámos nenhuma conta associada a este e-mail ou telemóvel. Confirme o identificador ou crie uma nova conta.',
      errors: [{ field: 'identifier', message: 'Nenhuma conta corresponde a este identificador.' }],
    });
  }

  const otpCode = generateSixDigitOtp();
  const expiresAtMs = Date.now() + OTP_TTL_SECONDS * 1000;
  const challenge: StoredRecoveryChallenge = {
    id: `rec_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
    userId: user.id,
    maskedEmail: maskEmail(user.email),
    maskedPhone: maskPhone(user.phone),
    channel: input.channel,
    otpHash: hashSecret(otpCode),
    expiresAt: expiresAtMs,
    attemptsUsed: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    createdAt: new Date().toISOString(),
  };

  foundationStore.recoveryRepo.create(challenge);

  const dispatch = await sendPasswordRecoveryEmail({
    toEmail: user.email,
    maskedEmail: challenge.maskedEmail,
    recipientName: user.name,
    otpCode,
    ttlSeconds: OTP_TTL_SECONDS,
    locale: input.locale ?? user.preferences?.locale,
    challengeId: challenge.id,
  });

  return {
    challengeId: challenge.id,
    maskedEmail: challenge.maskedEmail,
    maskedPhone: challenge.maskedPhone,
    channel: challenge.channel,
    expiresAt: new Date(expiresAtMs).toISOString(),
    ttlSeconds: OTP_TTL_SECONDS,
    maxAttempts: OTP_MAX_ATTEMPTS,
    deliveryMethod: dispatch.mode === 'resend' ? 'resend_email' : 'preview_fallback',
    ...(dispatch.mode === 'preview_fallback' ? { deliveryPreviewCode: otpCode } : {}),
  };
}

// --- F1 SCR-05 / SCR-152: Resend Fresh OTP ---
export async function resendRecoveryOtp(input: {
  challengeId: string;
  channel?: RecoveryChannel;
  locale?: AppLocale;
}): Promise<RecoveryRequestResponse> {
  const existing = foundationStore.recoveryRepo.findById(input.challengeId);
  if (!existing) {
    throw new ApiProblemError({
      status: 404,
      code: 'RECOVERY_CHALLENGE_NOT_FOUND',
      title: 'Pedido de recuperação não encontrado',
      detail: 'Inicie um novo pedido de recuperação de acesso.',
    });
  }

  const user = foundationStore.userRepo.findById(existing.userId);
  if (!user) {
    throw new ApiProblemError({
      status: 404,
      code: 'USER_NOT_FOUND',
      title: 'Utilizador não encontrado',
      detail: 'Não foi possível localizar a conta associada ao pedido de recuperação.',
    });
  }

  const otpCode = generateSixDigitOtp();
  const expiresAtMs = Date.now() + OTP_TTL_SECONDS * 1000;
  const updated: StoredRecoveryChallenge = {
    ...existing,
    channel: input.channel ?? existing.channel,
    otpHash: hashSecret(otpCode),
    expiresAt: expiresAtMs,
    attemptsUsed: 0,
    consumedAt: undefined,
    resetTokenHash: undefined,
    resetTokenExpiresAt: undefined,
  };

  foundationStore.recoveryRepo.save(updated);

  const dispatch = await sendPasswordRecoveryEmail({
    toEmail: user.email,
    maskedEmail: updated.maskedEmail,
    recipientName: user.name,
    otpCode,
    ttlSeconds: OTP_TTL_SECONDS,
    locale: input.locale ?? user.preferences?.locale,
    challengeId: updated.id,
  });

  return {
    challengeId: updated.id,
    maskedEmail: updated.maskedEmail,
    maskedPhone: updated.maskedPhone,
    channel: updated.channel,
    expiresAt: new Date(expiresAtMs).toISOString(),
    ttlSeconds: OTP_TTL_SECONDS,
    maxAttempts: updated.maxAttempts,
    deliveryMethod: dispatch.mode === 'resend' ? 'resend_email' : 'preview_fallback',
    ...(dispatch.mode === 'preview_fallback' ? { deliveryPreviewCode: otpCode } : {}),
  };
}

// --- F1 SCR-05 & SCR-152: Verify 6-Digit OTP ---
export function verifyRecoveryOtp(input: {
  challengeId: string;
  code: string;
  simulateExpired?: boolean;
}): RecoveryVerifyResponse {
  const challenge = foundationStore.recoveryRepo.findById(input.challengeId);
  if (!challenge) {
    throw new ApiProblemError({
      status: 404,
      code: 'RECOVERY_CHALLENGE_NOT_FOUND',
      title: 'Sessão de recuperação inválida',
      detail: 'O pedido de recuperação não foi encontrado. Solicite um novo código OTP.',
    });
  }

  if (challenge.consumedAt) {
    throw new ApiProblemError({
      status: 410,
      code: 'OTP_EXPIRED',
      title: 'Código OTP já utilizado',
      detail: 'Este código de utilização única já foi consumido. Solicite um novo código se necessário.',
      meta: {
        reason: 'expired',
        attemptsUsed: challenge.attemptsUsed,
        maxAttempts: challenge.maxAttempts,
      },
    });
  }

  if (input.simulateExpired || Date.now() > challenge.expiresAt) {
    foundationStore.recoveryRepo.save({
      ...challenge,
      expiresAt: Date.now() - 12000,
    });
    throw new ApiProblemError({
      status: 410,
      code: 'OTP_EXPIRED',
      title: 'Código OTP expirado',
      detail:
        'A janela de validade de 5 minutos expirou. Reenvie um novo código OTP para concluir a verificação.',
      meta: {
        reason: 'expired',
        attemptsUsed: Math.max(1, challenge.attemptsUsed),
        maxAttempts: challenge.maxAttempts,
        expiredAt: new Date(challenge.expiresAt).toISOString(),
      },
    });
  }

  if (challenge.attemptsUsed >= challenge.maxAttempts) {
    throw new ApiProblemError({
      status: 429,
      code: 'OTP_MAX_ATTEMPTS',
      title: 'Limite de tentativas excedido',
      detail:
        'Atingiu o limite máximo de 3 tentativas inválidas para este código. Solicite um novo código OTP.',
      meta: {
        reason: 'locked',
        attemptsUsed: challenge.attemptsUsed,
        maxAttempts: challenge.maxAttempts,
      },
    });
  }

  const isMatch = verifySecret(input.code.trim(), challenge.otpHash);
  if (!isMatch) {
    const nextAttempts = challenge.attemptsUsed + 1;
    foundationStore.recoveryRepo.save({
      ...challenge,
      attemptsUsed: nextAttempts,
    });
    const isLocked = nextAttempts >= challenge.maxAttempts;
    throw new ApiProblemError({
      status: isLocked ? 429 : 422,
      code: isLocked ? 'OTP_MAX_ATTEMPTS' : 'OTP_INVALID',
      title: `Código OTP inválido (Tentativa ${nextAttempts} de ${challenge.maxAttempts})`,
      detail: isLocked
        ? 'O código foi bloqueado após 3 tentativas incorretas. Reenvie um novo código OTP.'
        : 'O código de 6 dígitos introduzido não corresponde ao token enviado. Verifique os dígitos ou peça um novo código.',
      meta: {
        reason: isLocked ? 'locked' : 'invalid',
        attemptsUsed: nextAttempts,
        maxAttempts: challenge.maxAttempts,
      },
    });
  }

  const resetToken = `kd_rst_${crypto.randomBytes(24).toString('hex')}`;
  const now = Date.now();
  foundationStore.recoveryRepo.save({
    ...challenge,
    consumedAt: now,
    resetTokenHash: hashTokenSha256(resetToken),
    resetTokenExpiresAt: now + RESET_TOKEN_TTL_MS,
  });

  return {
    resetToken,
    challengeId: challenge.id,
    maskedEmail: challenge.maskedEmail,
    maskedPhone: challenge.maskedPhone,
    verifiedAt: new Date(now).toISOString(),
  };
}

// --- F1 SCR-06: Reset New Password + Revoke Other Sessions ---
export function resetPasswordWithToken(input: {
  challengeId: string;
  resetToken: string;
  newPassword: string;
  revokeOtherSessions: boolean;
}): AuthSession {
  const challenge = foundationStore.recoveryRepo.findById(input.challengeId);
  if (
    !challenge ||
    !challenge.resetTokenHash ||
    challenge.resetConsumedAt ||
    !challenge.resetTokenExpiresAt ||
    Date.now() > challenge.resetTokenExpiresAt
  ) {
    throw new ApiProblemError({
      status: 401,
      code: 'RESET_TOKEN_INVALID',
      title: 'Autorização de redefinição expirada',
      detail: 'A sessão OTP validada expirou ou já foi utilizada. Inicie a recuperação novamente.',
    });
  }

  const incomingHash = hashTokenSha256(input.resetToken);
  const expectedBuf = Buffer.from(challenge.resetTokenHash, 'hex');
  const incomingBuf = Buffer.from(incomingHash, 'hex');
  if (expectedBuf.length !== incomingBuf.length || !crypto.timingSafeEqual(expectedBuf, incomingBuf)) {
    throw new ApiProblemError({
      status: 401,
      code: 'RESET_TOKEN_INVALID',
      title: 'Token de redefinição inválido',
      detail: 'Não foi possível confirmar a autorização OTP para alterar a palavra-passe.',
    });
  }

  const user = foundationStore.userRepo.findById(challenge.userId);
  if (!user) {
    throw new ApiProblemError({
      status: 404,
      code: 'USER_NOT_FOUND',
      title: 'Utilizador não encontrado',
      detail: 'Não foi possível localizar a conta associada.',
    });
  }

  const existingCred = foundationStore.credentialRepo.findByUserId(user.id);
  const history = existingCred?.passwordHistory ?? [];
  for (const oldHash of history.slice(-3)) {
    if (verifySecret(input.newPassword, oldHash)) {
      throw new ApiProblemError({
        status: 422,
        code: 'PASSWORD_REUSED',
        title: 'Palavra-passe já utilizada recentemente',
        detail: 'Por segurança, escolha uma palavra-passe inédita face às suas últimas 3 palavras-passe.',
        errors: [{ field: 'newPassword', message: 'Não reutilize palavras-passe recentes.' }],
      });
    }
  }

  const newHash = hashSecret(input.newPassword);
  const nextHistory = [...history, newHash].slice(-3);
  foundationStore.credentialRepo.save({
    userId: user.id,
    passwordHash: newHash,
    passwordHistory: nextHistory,
    updatedAt: new Date().toISOString(),
  });

  foundationStore.recoveryRepo.save({
    ...challenge,
    resetConsumedAt: Date.now(),
  });

  if (input.revokeOtherSessions) {
    foundationStore.sessionRepo.deleteAllByUser(user.id);
  }

  const session = foundationStore.sessionRepo.create(user.id, true);
  return {
    sessionId: session.sessionId,
    token: session.token,
    expiresAt: session.expiresAt,
    user,
  };
}

export const AUTH_SESSION_COOKIE_NAME = 'kudula_session';

export function parseSessionCookie(req: Request): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key !== AUTH_SESSION_COOKIE_NAME) continue;
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!rawVal) return null;
    try {
      return decodeURIComponent(rawVal);
    } catch {
      return rawVal;
    }
  }
  return null;
}

export function setSessionCookie(req: Request, res: Response, session: AuthSession): void {
  const isSecure = req.secure || req.header('x-forwarded-proto') === 'https';
  const expiresMs = Date.parse(session.expiresAt);
  const maxAgeSeconds = Number.isFinite(expiresMs)
    ? Math.max(60, Math.floor((expiresMs - Date.now()) / 1000))
    : 7 * 24 * 60 * 60;

  const directives = [
    `${AUTH_SESSION_COOKIE_NAME}=${encodeURIComponent(session.token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
    isSecure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isSecure) {
    directives.push('Secure');
  }
  res.setHeader('Set-Cookie', directives.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isSecure = req.secure || req.header('x-forwarded-proto') === 'https';
  const directives = [
    `${AUTH_SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    isSecure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isSecure) {
    directives.push('Secure');
  }
  res.setHeader('Set-Cookie', directives.join('; '));
}

export function getActiveSessionByToken(token: string): AuthSession | null {
  const session = foundationStore.sessionRepo.findByToken(token);
  if (!session) return null;
  const user = foundationStore.userRepo.findById(session.userId);
  if (!user) return null;
  return {
    sessionId: session.sessionId,
    token: session.token,
    expiresAt: session.expiresAt,
    user,
  };
}

export function revokeSession(token: string): void {
  foundationStore.sessionRepo.deleteByToken(token);
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.header('Authorization');
  let token: string | null = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  } else if (!authHeader) {
    token = parseSessionCookie(req);
  }

  if (!token) {
    next(
      new ApiProblemError({
        status: 401,
        code: 'AUTH_REQUIRED',
        title: 'Autenticação necessária',
        detail: 'Forneça um token de sessão válido no cabeçalho Authorization (Bearer).',
      }),
    );
    return;
  }

  const session = foundationStore.sessionRepo.findByToken(token);
  if (!session) {
    next(
      new ApiProblemError({
        status: 401,
        code: 'SESSION_INVALID',
        title: 'Sessão inválida ou expirada',
        detail: 'A sessão actual expirou ou foi terminada. Inicie sessão novamente.',
      }),
    );
    return;
  }

  const user = foundationStore.userRepo.findById(session.userId);
  if (!user) {
    next(
      new ApiProblemError({
        status: 401,
        code: 'USER_NOT_FOUND',
        title: 'Utilizador não encontrado',
        detail: 'Não foi possível associar a sessão a um perfil de utilizador activo.',
      }),
    );
    return;
  }

  req.authUser = user;
  req.authToken = token;
  next();
}
