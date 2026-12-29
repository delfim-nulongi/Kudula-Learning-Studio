import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  CURRENT_TERMS_VERSION,
  type AccountDeletionResponse,
  type AccountProfileType,
  type AgeBand,
  type AppLocale,
  type AuthSession,
  type OnboardingUpdatePayload,
  type OrgType,
  type RecoveryChannel,
  type RecoveryRequestResponse,
  type RecoveryVerifyResponse,
  type SafetyProfile,
  type UserPreferences,
  type UserProfile,
  type UserRole,
} from '../../src/types/contracts.ts';
import { normalizeAppLocale } from './ai/localePrompt.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import {
  buildSafetyProfile,
  computeOnboardingDerivedFields,
  computeUpdatedUserOnboarding,
  createDefaultOnboardingState,
  DEFAULT_SAFETY_PROFILE,
  DEFAULT_SCHOOL_CONTEXT,
  DEFAULT_USER_PREFERENCES,
  foundationStore,
  type StoredCredential,
  type StoredRecoveryChallenge,
  type StoredSession,
} from '../repositories/store.ts';
import { isDatabaseReady } from '../db/postgres.ts';
import { deleteUserAvatarFileByUrl } from './avatarService.ts';
import { purgeAllUserDocumentFiles } from './documentService.ts';
import { sendPasswordRecoveryEmail, sendWelcomeMemberPassEmail } from './emailService.ts';
import { structuredLogger } from './logger.ts';
import { shouldAutoMarkRegistrationAsDemoTest } from './demoDataClassifier.ts';
import { createOrganizationForNewAdmin } from './institutionalService.ts';
import { ensurePrepaidPlanNotExpired } from './monetizationService.ts';
import {
  deleteSessionFromSupabaseOrPostgres,
  deleteUserFromSupabaseRest,
  emergencyUpdateUserPasswordInSupabaseOrPostgres,
  fetchFreshUserByIdFromSupabaseOrPostgres,
  fetchSessionAndFreshUserFromSupabaseOrPostgres,
  fetchUserAndCredentialFromSupabaseOrPostgres,
  getSupabaseServiceConfig,
  persistNewAccountToSupabaseOrPostgres,
  persistSessionToSupabaseOrPostgres,
  persistUserAccountFieldsToSupabaseOrPostgres,
  persistUserOnboardingToSupabaseOrPostgres,
} from './supabaseAccountPersistence.ts';

const REFERRAL_CODE_REGEX = /^[A-Z0-9-]{4,24}$/;

export function sanitizeReferralCode(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toUpperCase();
  if (!normalized || !REFERRAL_CODE_REGEX.test(normalized)) return null;
  return normalized;
}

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
const MIN_PRODUCTION_SESSION_SECRET_LENGTH = 32;

// Process-local fallback secret ONLY for non-production / preview mode (never persisted or hardcoded)
let ephemeralDevSessionSecret: string | null = null;

function resolveSessionSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  const isProd = process.env.NODE_ENV === 'production';

  if (configured && configured !== 'MY_SESSION_SECRET') {
    if (isProd && configured.length < MIN_PRODUCTION_SESSION_SECRET_LENGTH) {
      throw new Error(
        `SESSION_SECRET deve ter pelo menos ${MIN_PRODUCTION_SESSION_SECRET_LENGTH} caracteres em produção.`,
      );
    }
    return configured;
  }

  if (isProd) {
    throw new Error(
      'SESSION_SECRET forte (>= 32 caracteres) é obrigatória quando NODE_ENV=production.',
    );
  }

  if (!ephemeralDevSessionSecret) {
    ephemeralDevSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralDevSessionSecret;
}

/** Called at server boot to fail fast if production SESSION_SECRET is missing or weak. */
export function assertSessionSecretReady(): void {
  resolveSessionSigningSecret();
}

/** Generates a 256-bit random session token signed with HMAC-SHA256 using SESSION_SECRET. */
export function generateSignedSessionToken(): string {
  const rawId = `kd_s2_${crypto.randomBytes(32).toString('hex')}`;
  const sig = crypto
    .createHmac('sha256', resolveSessionSigningSecret())
    .update(rawId)
    .digest('hex')
    .slice(0, 32);
  return `${rawId}.${sig}`;
}

/** Verifies HMAC signature on signed `kd_s2_` tokens in constant time before store lookup. */
export function verifySessionTokenSignature(token: string): boolean {
  if (!token.startsWith('kd_s2_')) {
    // Allow legacy pre-migration opaque tokens already stored in PostgreSQL user_sessions
    return /^kd_f1_[a-f0-9]{64}$/.test(token);
  }
  const dotIdx = token.lastIndexOf('.');
  if (dotIdx <= 6) return false;
  const rawId = token.slice(0, dotIdx);
  const incomingSig = token.slice(dotIdx + 1);
  if (!/^[a-f0-9]{32}$/.test(incomingSig)) return false;

  const expectedSig = crypto
    .createHmac('sha256', resolveSessionSigningSecret())
    .update(rawId)
    .digest('hex')
    .slice(0, 32);

  const expectedBuf = Buffer.from(expectedSig, 'hex');
  const incomingBuf = Buffer.from(incomingSig, 'hex');
  if (expectedBuf.length !== incomingBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, incomingBuf);
}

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

function buildAuthSessionResponse(
  session: Pick<StoredSession, 'sessionId' | 'token' | 'expiresAt'>,
  user: UserProfile,
): AuthSession {
  const derived = computeOnboardingDerivedFields(
    user.profileType ?? 'university',
    user.onboarding,
    user.onboardingCompleted,
    user.onboardingStep,
    user.onboardingData,
  );
  const enrichedUser: UserProfile = {
    ...user,
    onboarding: derived.onboarding,
    onboardingCompleted: derived.onboardingCompleted,
    onboardingStep: derived.onboardingStep,
    onboardingData: derived.onboardingData,
  };
  return {
    sessionId: session.sessionId,
    token: session.token,
    expiresAt: session.expiresAt,
    user: enrichedUser,
    onboardingCompleted: derived.onboardingCompleted,
    onboardingStep: derived.onboardingStep,
    onboardingData: derived.onboardingData,
  };
}

// --- Exploration / Preview Session (strictly disabled in production, never hijacks existing accounts) ---
export async function createFoundationSession(input?: {
  name?: string;
  institution?: string;
  locale?: AppLocale;
}): Promise<AuthSession> {
  const isProd = process.env.NODE_ENV === 'production';
  const allowProdDemo = process.env.KUDULA_ENABLE_DEMO_SESSION === 'true';
  if (isProd && !allowProdDemo) {
    throw new ApiProblemError({
      status: 403,
      code: 'DEMO_SESSION_DISABLED',
      title: 'Sessão de exploração desactivada em produção',
      detail: 'Crie uma conta pessoal ou inicie sessão com as suas credenciais registadas.',
    });
  }

  const preferredLocale = input?.locale ? normalizeAppLocale(input.locale) : undefined;
  const guestSuffix = crypto.randomBytes(6).toString('hex');
  const ephemeralEmail = `guest_${guestSuffix}@preview.kudula.local`;
  const now = new Date().toISOString();
  const memberNumber = await foundationStore.userRepo.allocateMemberNumber();
  const referralCode = foundationStore.userRepo.generateUniqueReferralCode();

  const user = foundationStore.userRepo.upsert({
    id: `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    name: input?.name?.trim() || 'Visitante Kudula',
    email: ephemeralEmail,
    role: 'student',
    profileType: 'university',
    institution: input?.institution?.trim() || 'Exploração Kudula',
    preferences: {
      ...DEFAULT_USER_PREFERENCES,
      ...(preferredLocale ? { locale: preferredLocale } : {}),
    },
    safetyProfile: { ...DEFAULT_SAFETY_PROFILE },
    onboarding: createDefaultOnboardingState('university', { status: 'completed' }),
    memberNumber,
    referralCode,
    referredBy: null,
    referralsCount: 0,
    welcomeCardSeen: true,
    isDemo: true,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    createdAt: now,
  });

  foundationStore.workspaceRepo.create({
    ownerId: user.id,
    name: 'Workspace de Exploração',
    description: 'Espaço temporário isolado criado para pré-visualização.',
    defaultStudioTab: 'documents',
  });

  const session = foundationStore.sessionRepo.create(user.id, false, generateSignedSessionToken());
  return buildAuthSessionResponse(session, user);
}

// --- F1 SCR-03 & SCR-110: Multi-Institutional, General Education & Autodidact Registration ---
export async function registerAccount(input: {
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
  termsAccepted: boolean;
  termsVersion?: string;
  ref?: string;
  appBaseUrl?: string;
  createOrganization?: boolean;
  organizationName?: string;
  organizationType?: OrgType;
  e2eDemoHeader?: boolean;
}): Promise<AuthSession> {
  if (input.termsAccepted !== true) {
    throw new ApiProblemError({
      status: 422,
      code: 'TERMS_ACCEPTANCE_REQUIRED',
      title: 'Aceitação dos Termos obrigatória',
      detail:
        'Para criar uma conta na Kudula, é obrigatório ler e aceitar os Termos e Condições de Uso e a Política de Privacidade.',
      errors: [
        {
          field: 'termsAccepted',
          message: 'Deve aceitar os Termos de Uso e a Política de Privacidade.',
        },
      ],
    });
  }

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
  const isInstitutionalSignup =
    input.createOrganization === true && Boolean(input.organizationName?.trim());
  const defaultInstitution = isInstitutionalSignup
    ? input.organizationName!.trim()
    : input.profileType === 'general_education'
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

  const newUserId = existing?.id ?? `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const useSupabaseRest = getSupabaseServiceConfig() !== null;
  const hasAllocatedMemberNumberFromDb = !useSupabaseRest && isDatabaseReady();
  const memberNumber =
    existing?.memberNumber ??
    (useSupabaseRest ? 0 : await foundationStore.userRepo.allocateMemberNumber());
  const referralCode = existing?.referralCode ?? foundationStore.userRepo.generateUniqueReferralCode();

  // Validate optional viral referral code (?ref=) — strict alphanumeric/hyphen check, no self-referrals
  const sanitizedRef = sanitizeReferralCode(input.ref);
  const matchedReferrer = sanitizedRef
    ? foundationStore.userRepo.findByReferralCode(sanitizedRef)
    : undefined;
  const validReferrer =
    matchedReferrer &&
    matchedReferrer.id !== newUserId &&
    matchedReferrer.referralCode !== referralCode
      ? matchedReferrer
      : undefined;

  const initialOnboarding = createDefaultOnboardingState(input.profileType, {
    status: isInstitutionalSignup ? 'completed' : 'not_started',
    currentStep: isInstitutionalSignup ? 5 : 1,
    ...(isInstitutionalSignup ? { completedAt: now } : {}),
    profileType: input.profileType,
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
  });

  const demoMeta = shouldAutoMarkRegistrationAsDemoTest({
    email: normalizedEmail,
    e2eDemoHeader: input.e2eDemoHeader,
  });

  const user: UserProfile = {
    id: newUserId,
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
    onboarding: initialOnboarding,
    onboardingCompleted: isInstitutionalSignup,
    onboardingStep: isInstitutionalSignup ? 5 : 1,
    onboardingData: initialOnboarding,
    termsAcceptedAt: now,
    termsVersion: (input.termsVersion?.trim() || CURRENT_TERMS_VERSION).slice(0, 20),
    memberNumber: memberNumber > 0 ? memberNumber : undefined,
    referralCode,
    referredBy: validReferrer?.referralCode ?? null,
    referralsCount: existing?.referralsCount ?? 0,
    welcomeCardSeen: false,
    isDemo: demoMeta.isDemo,
    expiresAt: demoMeta.expiresAt,
    createdAt: existing?.createdAt ?? now,
  };

  const passwordHash = hashSecret(input.password);
  const credential: StoredCredential = {
    userId: user.id,
    passwordHash,
    passwordHistory: [passwordHash],
    updatedAt: now,
  };

  const initialWorkspace =
    foundationStore.workspaceRepo.listByOwner(user.id).length === 0
      ? {
          id: `ws_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          ownerId: user.id,
          name: 'Meu Workspace',
          description: `Espaço principal de ${user.name} (${defaultInstitution}).`,
          defaultStudioTab: 'documents' as const,
          createdAt: now,
          updatedAt: now,
        }
      : null;

  const sessionTtlMs = 1000 * 60 * 60 * 24 * 7;
  const sessionRecord: StoredSession = {
    sessionId: `ses_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
    token: generateSignedSessionToken(),
    userId: user.id,
    rememberDevice: true,
    createdAt: now,
    expiresAt: new Date(Date.now() + sessionTtlMs).toISOString(),
  };

  // STRICT AWAITED PERSISTENCE: Inserts into public.users, public.user_credentials,
  // public.workspaces & public.user_sessions BEFORE returning HTTP 201.
  // Throws explicit HTTP 400 / 409 / 500 on any database error or missing DB configuration.
  const persisted = await persistNewAccountToSupabaseOrPostgres({
    user,
    credential,
    workspace: initialWorkspace,
    session: sessionRecord,
    hasAllocatedMemberNumberFromDb,
  });

  const savedUser = foundationStore.cacheRegisteredAccount({
    user: {
      ...user,
      memberNumber: persisted.memberNumber,
    },
    credential,
    workspace: initialWorkspace,
    session: sessionRecord,
  });

  structuredLogger.info('auth.register.persisted', {
    userId: savedUser.id,
    meta: {
      persistedTo: persisted.persistedTo,
      memberNumber: savedUser.memberNumber,
    },
  });

  if (isInstitutionalSignup) {
    const createdOrg = await createOrganizationForNewAdmin({
      userId: savedUser.id,
      userName: savedUser.name,
      userEmail: savedUser.email,
      organizationName: input.organizationName!.trim(),
      orgType: input.organizationType ?? 'corporate',
    });
    structuredLogger.info('institutional.org.created_on_register', {
      userId: savedUser.id,
      meta: {
        organizationId: createdOrg.organizationId,
        orgType: createdOrg.orgType,
      },
    });
  }

  if (validReferrer) {
    foundationStore.userRepo.incrementReferralsCount(validReferrer.id);
    structuredLogger.info('referral.attributed', {
      userId: savedUser.id,
      meta: {
        referrerId: validReferrer.id,
        referralCode: validReferrer.referralCode,
      },
    });
  }

  // Non-blocking asynchronous welcome member pass email via Resend
  void sendWelcomeMemberPassEmail({
    userId: savedUser.id,
    toEmail: savedUser.email,
    maskedEmail: maskEmail(savedUser.email),
    recipientName: savedUser.name,
    institution: savedUser.institution,
    memberNumber: savedUser.memberNumber ?? persisted.memberNumber,
    referralCode: savedUser.referralCode ?? referralCode,
    appBaseUrl: input.appBaseUrl,
    locale: savedUser.preferences?.locale,
  }).catch(() => {
    // Errors are already logged inside emailService without blocking registration
  });

  return buildAuthSessionResponse(sessionRecord, savedUser);
}

/**
 * Synchronously persists onboarding progress/completion for the authenticated user
 * directly into `public.users` (Supabase REST API or PostgreSQL) before returning.
 */
export async function saveUserOnboarding(
  userId: string,
  patch: OnboardingUpdatePayload,
): Promise<UserProfile> {
  const hasRemoteDb = getSupabaseServiceConfig() !== null || isDatabaseReady();
  let currentUser = foundationStore.userRepo.findById(userId);
  if (hasRemoteDb) {
    const liveUser = await fetchFreshUserByIdFromSupabaseOrPostgres(userId);
    if (liveUser) {
      currentUser = liveUser;
    }
  }

  if (!currentUser) {
    throw new ApiProblemError({
      status: 404,
      code: 'USER_NOT_FOUND',
      title: 'Utilizador não encontrado',
      detail: 'Não foi possível guardar o progresso do onboarding.',
    });
  }

  const candidate = computeUpdatedUserOnboarding(currentUser, patch);

  let persistedUser: UserProfile;
  if (hasRemoteDb || process.env.NODE_ENV === 'production') {
    persistedUser = await persistUserOnboardingToSupabaseOrPostgres(candidate);
    foundationStore.cacheHydratedAuthState({ user: persistedUser });
  } else {
    persistedUser = foundationStore.userRepo.updateOnboarding(userId, patch) ?? candidate;
  }

  // Synchronize KUI declared preferences cache when saved alongside onboarding
  const kuiSnapshot = persistedUser.onboardingData?.kuiPreferences ?? persistedUser.onboarding?.kuiPreferences;
  if (kuiSnapshot && Array.isArray(kuiSnapshot.preferredFormats) && kuiSnapshot.preferredFormats.length > 0) {
    const existingKui = foundationStore.kuiPrefsRepo.findByUser(userId);
    foundationStore.kuiPrefsRepo.save({
      userId,
      preferredFormats: kuiSnapshot.preferredFormats,
      preferredDepth: kuiSnapshot.preferredDepth ?? existingKui?.preferredDepth ?? 'balanced',
      preferredPace: kuiSnapshot.preferredPace ?? existingKui?.preferredPace ?? 'steady',
      motivationFocus: persistedUser.onboarding?.goal30Days || existingKui?.motivationFocus || '',
      epistemicState: 'declared',
      origin: 'onboarding',
      updatedAt: new Date().toISOString(),
    });
  }

  structuredLogger.info('onboarding.persisted', {
    userId: persistedUser.id,
    meta: {
      onboardingCompleted: Boolean(persistedUser.onboardingCompleted),
      onboardingStep: persistedUser.onboardingStep ?? persistedUser.onboarding?.currentStep ?? 1,
      status: persistedUser.onboarding?.status,
      profileType: persistedUser.profileType,
      role: persistedUser.role,
    },
  });

  return persistedUser;
}

export async function saveUserProfilePatch(
  userId: string,
  patch: {
    name?: string;
    phone?: string;
    profileType?: AccountProfileType;
    institution?: string;
    courseOrFocus?: string;
    safetyProfile?: Partial<SafetyProfile>;
  },
): Promise<UserProfile> {
  const hasRemoteDb = getSupabaseServiceConfig() !== null || isDatabaseReady();
  let currentUser = foundationStore.userRepo.findById(userId);
  if (hasRemoteDb) {
    const liveUser = await fetchFreshUserByIdFromSupabaseOrPostgres(userId);
    if (liveUser) currentUser = liveUser;
  }
  if (!currentUser) {
    throw new ApiProblemError({
      status: 404,
      code: 'USER_NOT_FOUND',
      title: 'Utilizador não encontrado',
      detail: 'Não foi possível actualizar os dados do perfil.',
    });
  }

  const candidate: UserProfile = {
    ...currentUser,
    name: patch.name !== undefined ? patch.name.trim() : currentUser.name,
    phone: patch.phone !== undefined ? patch.phone.trim() || undefined : currentUser.phone,
    profileType: patch.profileType ?? currentUser.profileType,
    institution:
      patch.institution !== undefined ? patch.institution.trim() : currentUser.institution,
    courseOrFocus:
      patch.courseOrFocus !== undefined
        ? patch.courseOrFocus.trim() || undefined
        : currentUser.courseOrFocus,
    safetyProfile: patch.safetyProfile
      ? buildSafetyProfile(currentUser.safetyProfile, patch.safetyProfile)
      : currentUser.safetyProfile,
  };

  if (hasRemoteDb || process.env.NODE_ENV === 'production') {
    const persisted = await persistUserAccountFieldsToSupabaseOrPostgres(candidate);
    return foundationStore.cacheHydratedAuthState({ user: persisted }) ?? persisted;
  }

  return foundationStore.userRepo.updateProfile(userId, patch) ?? candidate;
}

export async function saveUserPreferencesPatch(
  userId: string,
  prefs: Partial<UserPreferences>,
): Promise<UserProfile> {
  const hasRemoteDb = getSupabaseServiceConfig() !== null || isDatabaseReady();
  let currentUser = foundationStore.userRepo.findById(userId);
  if (hasRemoteDb) {
    const liveUser = await fetchFreshUserByIdFromSupabaseOrPostgres(userId);
    if (liveUser) currentUser = liveUser;
  }
  if (!currentUser) {
    throw new ApiProblemError({
      status: 404,
      code: 'USER_NOT_FOUND',
      title: 'Utilizador não encontrado',
      detail: 'Não foi possível guardar as preferências.',
    });
  }

  const candidate: UserProfile = {
    ...currentUser,
    preferences: { ...DEFAULT_USER_PREFERENCES, ...currentUser.preferences, ...prefs },
  };

  if (hasRemoteDb || process.env.NODE_ENV === 'production') {
    const persisted = await persistUserAccountFieldsToSupabaseOrPostgres(candidate);
    return foundationStore.cacheHydratedAuthState({ user: persisted }) ?? persisted;
  }

  return foundationStore.userRepo.updatePreferences(userId, prefs) ?? candidate;
}

export async function markWelcomeCardSeenForUser(userId: string): Promise<UserProfile> {
  const hasRemoteDb = getSupabaseServiceConfig() !== null || isDatabaseReady();
  let currentUser = foundationStore.userRepo.findById(userId);
  if (hasRemoteDb) {
    const liveUser = await fetchFreshUserByIdFromSupabaseOrPostgres(userId);
    if (liveUser) currentUser = liveUser;
  }
  if (!currentUser) {
    throw new ApiProblemError({
      status: 404,
      code: 'USER_NOT_FOUND',
      title: 'Utilizador não encontrado',
      detail: 'Não foi possível actualizar o estado do Passe de Membro Kudula.',
    });
  }

  const candidate: UserProfile = {
    ...currentUser,
    welcomeCardSeen: true,
  };

  if (hasRemoteDb || process.env.NODE_ENV === 'production') {
    const persisted = await persistUserAccountFieldsToSupabaseOrPostgres(candidate);
    return foundationStore.cacheHydratedAuthState({ user: persisted }) ?? persisted;
  }

  const updated = foundationStore.userRepo.markWelcomeCardSeen(userId);
  if (!updated) {
    throw new ApiProblemError({
      status: 404,
      code: 'USER_NOT_FOUND',
      title: 'Utilizador não encontrado',
      detail: 'Não foi possível actualizar o estado do Passe de Membro Kudula.',
    });
  }
  return updated;
}

export async function resendWelcomeCardEmailForUser(
  userId: string,
  options?: { appBaseUrl?: string; locale?: AppLocale },
): Promise<{
  sent: boolean;
  mode: 'resend' | 'skipped';
  maskedEmail: string;
  memberNumber: number;
  referralCode: string;
  messageId?: string;
}> {
  let user = foundationStore.userRepo.findById(userId);
  if (!user) {
    throw new ApiProblemError({
      status: 404,
      code: 'USER_NOT_FOUND',
      title: 'Utilizador não encontrado',
      detail: 'Não foi possível localizar a conta associada ao Passe de Membro.',
    });
  }

  // Ensure legacy accounts always have memberNumber & referralCode populated
  if (!user.memberNumber || !user.referralCode) {
    const memberNumber =
      user.memberNumber ?? (await foundationStore.userRepo.allocateMemberNumber());
    const referralCode =
      user.referralCode ?? foundationStore.userRepo.generateUniqueReferralCode();
    user = foundationStore.userRepo.upsert({
      ...user,
      memberNumber,
      referralCode,
    });
  }

  const maskedEmail = maskEmail(user.email);
  const result = await sendWelcomeMemberPassEmail({
    userId: user.id,
    toEmail: user.email,
    maskedEmail,
    recipientName: user.name,
    institution: user.institution,
    memberNumber: user.memberNumber!,
    referralCode: user.referralCode!,
    appBaseUrl: options?.appBaseUrl,
    locale: options?.locale ?? user.preferences?.locale,
  });

  if (result.mode === 'resend' && !result.sent) {
    throw new ApiProblemError({
      status: 502,
      code: 'WELCOME_EMAIL_DELIVERY_FAILED',
      title: 'Não foi possível enviar a cópia por e-mail',
      detail:
        'O serviço de e-mail encontrou uma falha temporária ao entregar o teu Passe de Membro. Tenta novamente mais tarde.',
    });
  }

  return {
    sent: result.sent,
    mode: result.mode,
    maskedEmail,
    memberNumber: user.memberNumber!,
    referralCode: user.referralCode!,
    messageId: result.messageId,
  };
}

// --- F1 SCR-02: Email or Phone + Password Login (Live Supabase/PostgreSQL + Cache Hydration) ---
export async function loginWithPassword(input: {
  identifier: string;
  password: string;
  rememberDevice?: boolean;
}): Promise<AuthSession> {
  const hasRemoteDb = getSupabaseServiceConfig() !== null || isDatabaseReady();
  let user: UserProfile | undefined;
  let credential: StoredCredential | undefined;
  let hydratedWorkspaces: import('../../src/types/contracts.ts').WorkspaceContext[] | undefined;

  let isLocalPilotPreviewFallback = false;

  if (hasRemoteDb) {
    // Always query Supabase/PostgreSQL directly so Render restarts never lose accounts
    // and live role updates (e.g. promotion to 'admin') or password resets are reflected immediately.
    const live = await fetchUserAndCredentialFromSupabaseOrPostgres(input.identifier);
    if (live) {
      user = live.user;
      credential = live.credential ?? undefined;
      hydratedWorkspaces = live.workspaces;
    } else if (
      process.env.NODE_ENV !== 'production' ||
      process.env.KUDULA_ENABLE_INSTITUTIONAL_DEMO === 'true'
    ) {
      const localCandidate = foundationStore.userRepo.findByIdentifier(input.identifier);
      if (localCandidate && localCandidate.id.startsWith('usr_tw_')) {
        user = localCandidate;
        credential = foundationStore.credentialRepo.findByUserId(localCandidate.id);
        isLocalPilotPreviewFallback = true;
      }
    }
  } else {
    // Offline / CI test mode fallback when neither Supabase nor PostgreSQL is configured
    user = foundationStore.userRepo.findByIdentifier(input.identifier);
    credential = user ? foundationStore.credentialRepo.findByUserId(user.id) : undefined;
  }

  if (!user || !credential || !verifySecret(input.password, credential.passwordHash)) {
    throw new ApiProblemError({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      title: 'Credenciais inválidas',
      detail:
        'O e-mail/telemóvel ou a palavra-passe não correspondem a uma conta registada. Verifique os dados ou crie uma conta.',
    });
  }

  const rememberDevice = input.rememberDevice ?? true;
  const now = new Date().toISOString();
  const ttlMs = rememberDevice ? 1000 * 60 * 60 * 24 * 7 : 1000 * 60 * 60 * 24;
  const sessionRecord: StoredSession = {
    sessionId: `ses_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
    token: generateSignedSessionToken(),
    userId: user.id,
    rememberDevice,
    createdAt: now,
    expiresAt: new Date(Date.now() + ttlMs).toISOString(),
  };

  if (hasRemoteDb && !isLocalPilotPreviewFallback) {
    await persistSessionToSupabaseOrPostgres(sessionRecord);
    const cachedUser = foundationStore.cacheHydratedAuthState({
      user,
      credential,
      session: sessionRecord,
      workspaces: hydratedWorkspaces,
    });
    await ensurePrepaidPlanNotExpired(user.id).catch((err) => {
      structuredLogger.warn('billing.prepaid_expiry_check_failed', {
        userId: user?.id,
        meta: { stage: 'login', error: err instanceof Error ? err.message : 'unknown' },
      });
    });
    return buildAuthSessionResponse(sessionRecord, cachedUser ?? user);
  }

  const session = foundationStore.sessionRepo.create(
    user.id,
    rememberDevice,
    sessionRecord.token,
  );
  await ensurePrepaidPlanNotExpired(user.id).catch(() => {});
  return buildAuthSessionResponse(session, user);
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

  const session = foundationStore.sessionRepo.create(user.id, true, generateSignedSessionToken());
  return buildAuthSessionResponse(session, user);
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

function resolveCookieTransportFlags(req: Request): {
  isSecure: boolean;
  sameSite: 'Lax' | 'None';
  partitioned: boolean;
} {
  const isHttps =
    req.secure ||
    req.header('x-forwarded-proto')?.split(',')[0]?.trim() === 'https';
  const isProd = process.env.NODE_ENV === 'production';
  const host = (req.header('x-forwarded-host') || req.header('host') || '').toLowerCase();
  const isLocalHttp =
    !isHttps && (host.startsWith('localhost') || host.startsWith('127.0.0.1'));
  const isSecure = isHttps || (isProd && !isLocalHttp);

  const secFetchSite = req.header('sec-fetch-site')?.toLowerCase();
  const secFetchDest = req.header('sec-fetch-dest')?.toLowerCase();
  const isCrossSiteIframe =
    isSecure && (secFetchSite === 'cross-site' || secFetchDest === 'iframe');

  return {
    isSecure,
    sameSite: isCrossSiteIframe ? 'None' : 'Lax',
    partitioned: isCrossSiteIframe,
  };
}

export function setSessionCookie(req: Request, res: Response, session: AuthSession): void {
  const { isSecure, sameSite, partitioned } = resolveCookieTransportFlags(req);
  const expiresMs = Date.parse(session.expiresAt);
  const maxAgeSeconds = Number.isFinite(expiresMs)
    ? Math.max(60, Math.floor((expiresMs - Date.now()) / 1000))
    : 7 * 24 * 60 * 60;

  const directives = [
    `${AUTH_SESSION_COOKIE_NAME}=${encodeURIComponent(session.token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
    `SameSite=${sameSite}`,
  ];
  if (isSecure) {
    directives.push('Secure');
  }
  if (partitioned) {
    directives.push('Partitioned');
  }
  res.setHeader('Set-Cookie', directives.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const { isSecure, sameSite, partitioned } = resolveCookieTransportFlags(req);
  const directives = [
    `${AUTH_SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    `SameSite=${sameSite}`,
  ];
  if (isSecure) {
    directives.push('Secure');
  }
  if (partitioned) {
    directives.push('Partitioned');
  }
  res.setHeader('Set-Cookie', directives.join('; '));
}

export function getActiveSessionByToken(token: string): AuthSession | null {
  const session = foundationStore.sessionRepo.findByToken(token);
  if (!session) return null;
  const user = foundationStore.userRepo.findById(session.userId);
  if (!user) return null;
  return buildAuthSessionResponse(session, user);
}

/**
 * Resolves the active session and ALWAYS refreshes the user row (including live `role`
 * such as `'admin'` and live `onboarding_completed` / `onboarding_step` / `onboarding_data`)
 * from Supabase/PostgreSQL so database updates take effect immediately.
 */
export async function getActiveSessionWithFreshUser(token: string): Promise<AuthSession | null> {
  let session = foundationStore.sessionRepo.findByToken(token);
  let user = session ? foundationStore.userRepo.findById(session.userId) : undefined;

  const hasRemoteDb = getSupabaseServiceConfig() !== null || isDatabaseReady();

  if (!session || !user) {
    if (!hasRemoteDb) return null;
    const hydrated = await fetchSessionAndFreshUserFromSupabaseOrPostgres(token);
    if (!hydrated) return null;
    const cachedUser = foundationStore.cacheHydratedAuthState({
      user: hydrated.user,
      session: hydrated.session,
      workspaces: hydrated.workspaces,
    });
    await ensurePrepaidPlanNotExpired(hydrated.session.userId).catch(() => {});
    return buildAuthSessionResponse(hydrated.session, cachedUser ?? hydrated.user);
  }

  if (hasRemoteDb) {
    const freshUser = await fetchFreshUserByIdFromSupabaseOrPostgres(session.userId);
    if (freshUser) {
      user = foundationStore.cacheHydratedAuthState({ user: freshUser }) ?? freshUser;
    }
  }

  await ensurePrepaidPlanNotExpired(session.userId).catch(() => {});
  return buildAuthSessionResponse(session, user);
}

export function revokeSession(token: string): void {
  foundationStore.sessionRepo.deleteByToken(token);
  void deleteSessionFromSupabaseOrPostgres(token).catch(() => {});
}

function verifyServiceRoleKey(providedKey: string): boolean {
  const expectedKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!expectedKey || expectedKey === 'MY_SUPABASE_SERVICE_ROLE_KEY') return false;
  const trimmed = providedKey.trim();
  if (!trimmed) return false;
  const expectedDigest = crypto.createHash('sha256').update(expectedKey).digest();
  const providedDigest = crypto.createHash('sha256').update(trimmed).digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

/**
 * Emergency Admin Password Reset protected strictly by `process.env.SUPABASE_SERVICE_ROLE_KEY`
 * (constant-time SHA-256 comparison). Persists the new scrypt hash directly in
 * `public.user_credentials`, optionally revokes active sessions, and syncs RAM cache.
 */
export async function emergencyResetPasswordWithServiceKey(input: {
  serviceKey: string;
  email: string;
  newPassword: string;
  revokeSessions?: boolean;
}): Promise<{
  reset: true;
  userId: string;
  email: string;
  role: UserRole;
  sessionsRevoked: boolean;
  updatedAt: string;
}> {
  const configuredKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!configuredKey || configuredKey === 'MY_SUPABASE_SERVICE_ROLE_KEY') {
    throw new ApiProblemError({
      status: 503,
      code: 'SERVICE_KEY_NOT_CONFIGURED',
      title: 'Serviço administrativo não configurado',
      detail: 'SUPABASE_SERVICE_ROLE_KEY não está configurada neste ambiente.',
    });
  }

  if (!verifyServiceRoleKey(input.serviceKey)) {
    structuredLogger.warn('auth.emergency_reset.forbidden', {
      meta: { emailMasked: maskEmail(input.email) },
    });
    throw new ApiProblemError({
      status: 403,
      code: 'ADMIN_SERVICE_KEY_INVALID',
      title: 'Chave de serviço inválida',
      detail: 'A chave administrativa fornecida não é válida.',
    });
  }

  const passwordHash = hashSecret(input.newPassword);
  const updatedAt = new Date().toISOString();
  const revokeSessions = input.revokeSessions !== false;
  const hasRemoteDb = getSupabaseServiceConfig() !== null || isDatabaseReady();

  let updatedUser: UserProfile;
  let updatedCredential: StoredCredential;

  if (hasRemoteDb) {
    const res = await emergencyUpdateUserPasswordInSupabaseOrPostgres({
      email: input.email,
      passwordHash,
      updatedAt,
      revokeSessions,
    });
    updatedUser = res.user;
    updatedCredential = res.credential;
  } else {
    const existing = foundationStore.userRepo.findByEmail(input.email);
    if (!existing) {
      throw new ApiProblemError({
        status: 404,
        code: 'USER_NOT_FOUND',
        title: 'Utilizador não encontrado',
        detail: 'Nenhuma conta encontrada para o e-mail especificado.',
      });
    }
    const prevCred = foundationStore.credentialRepo.findByUserId(existing.id);
    updatedUser = existing;
    updatedCredential = {
      userId: existing.id,
      passwordHash,
      passwordHistory: [passwordHash, ...(prevCred?.passwordHistory ?? [])].slice(0, 3),
      updatedAt,
    };
  }

  if (revokeSessions) {
    foundationStore.evictUserSessionsFromCache(updatedUser.id);
  }
  foundationStore.cacheHydratedAuthState({
    user: updatedUser,
    credential: updatedCredential,
  });

  structuredLogger.info('auth.emergency_reset.succeeded', {
    userId: updatedUser.id,
    meta: {
      emailMasked: maskEmail(updatedUser.email),
      sessionsRevoked: revokeSessions,
    },
  });

  return {
    reset: true,
    userId: updatedUser.id,
    email: updatedUser.email,
    role: updatedUser.role,
    sessionsRevoked: revokeSessions,
    updatedAt,
  };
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

  if (!verifySessionTokenSignature(token)) {
    next(
      new ApiProblemError({
        status: 401,
        code: 'SESSION_INVALID',
        title: 'Sessão inválida ou expirada',
        detail: 'A sessão actual expirou ou não pôde ser validada. Inicie sessão novamente.',
      }),
    );
    return;
  }

  const cachedSession = foundationStore.sessionRepo.findByToken(token);
  const cachedUser = cachedSession ? foundationStore.userRepo.findById(cachedSession.userId) : undefined;
  if (cachedSession && cachedUser) {
    req.authUser = cachedUser;
    req.authToken = token;
    next();
    return;
  }

  const hasRemoteDb = getSupabaseServiceConfig() !== null || isDatabaseReady();
  if (!hasRemoteDb) {
    next(
      new ApiProblemError({
        status: 401,
        code: cachedSession ? 'USER_NOT_FOUND' : 'SESSION_INVALID',
        title: cachedSession ? 'Utilizador não encontrado' : 'Sessão inválida ou expirada',
        detail: cachedSession
          ? 'Não foi possível associar a sessão a um perfil de utilizador activo.'
          : 'A sessão actual expirou ou foi terminada. Inicie sessão novamente.',
      }),
    );
    return;
  }

  const activeToken = token;
  void fetchSessionAndFreshUserFromSupabaseOrPostgres(activeToken)
    .then((hydrated) => {
      if (!hydrated) {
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

      const freshCachedUser =
        foundationStore.cacheHydratedAuthState({
          user: hydrated.user,
          session: hydrated.session,
          workspaces: hydrated.workspaces,
        }) ?? hydrated.user;

      req.authUser = freshCachedUser;
      req.authToken = activeToken;
      next();
    })
    .catch((err) => {
      next(err);
    });
}

/**
 * Right to Erasure (Lei n.º 22/11 APD Angola / RGPD Art. 17 / LGPD Art. 18):
 * Verifies the user's current password, deletes all uploaded documents & avatar files from
 * Supabase Storage, and atomically purges every database record associated with the user.
 */
export async function deleteUserAccount(
  userId: string,
  password: string,
): Promise<AccountDeletionResponse> {
  const user = foundationStore.userRepo.findById(userId);
  if (!user) {
    throw new ApiProblemError({
      status: 404,
      code: 'USER_NOT_FOUND',
      title: 'Conta não encontrada',
      detail: 'A conta solicitada já não existe.',
    });
  }

  const credential = foundationStore.credentialRepo.findByUserId(userId);
  if (credential) {
    if (!password || !verifySecret(password, credential.passwordHash)) {
      throw new ApiProblemError({
        status: 401,
        code: 'INVALID_PASSWORD',
        title: 'Palavra-passe incorrecta',
        detail: 'A palavra-passe introduzida não corresponde à desta conta. A eliminação foi cancelada.',
        errors: [{ field: 'password', message: 'Palavra-passe incorrecta.' }],
      });
    }
  } else if (process.env.NODE_ENV === 'production') {
    throw new ApiProblemError({
      status: 403,
      code: 'CREDENTIAL_VERIFICATION_REQUIRED',
      title: 'Verificação necessária',
      detail: 'Não foi possível verificar as credenciais desta conta para eliminação definitiva.',
    });
  }

  // 1. Delete physical document files & custom avatar from Supabase Storage (and local fallback)
  const { deletedStorageFiles } = await purgeAllUserDocumentFiles(userId);
  let avatarDeleted = 0;
  if (user.avatarUrl) {
    try {
      await deleteUserAvatarFileByUrl(user.avatarUrl);
      avatarDeleted = 1;
    } catch {
      // Proceed with account erasure even if avatar was already missing
    }
  }

  // 2. Atomically purge PostgreSQL / Supabase & server read cache
  if (!isDatabaseReady()) {
    await deleteUserFromSupabaseRest(userId);
  }
  const { deletedDocuments } = await foundationStore.purgeUserAccount(userId);
  const deletedAt = new Date().toISOString();

  structuredLogger.info('account.erasure.completed', {
    userId,
    meta: {
      deletedDocuments,
      deletedStorageFiles: deletedStorageFiles + avatarDeleted,
    },
  });

  return {
    deleted: true,
    deletedDocuments,
    deletedStorageFiles: deletedStorageFiles + avatarDeleted,
    deletedAt,
  };
}
