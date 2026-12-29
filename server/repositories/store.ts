/**
 * Kudula Production Persistence Abstraction Layer (PostgreSQL + pgvector)
 *
 * Replaces local JSON file storage with a real PostgreSQL connection via
 * process.env.DATABASE_URL (Supabase / Cloud SQL compatible), while keeping
 * every existing repository method signature 100% intact for services & routes.
 *
 * Architecture:
 * - On server startup (`await foundationStore.initialize()`), activates `pgvector`,
 *   executes the unified idempotent schema (`000_unified_schema.sql`), and hydrates
 *   the server-side read cache directly from PostgreSQL.
 * - Every mutation updates the read cache synchronously and executes serialized,
 *   strictly parameterized SQL writes (`INSERT ... ON CONFLICT DO UPDATE`, `DELETE`,
 *   or ACID transactions via `withDbTransaction`) against PostgreSQL.
 * - `documentChunkRepo` provides atomic `pgvector` chunk/embedding persistence and
 *   native PostgreSQL hybrid search (cosine similarity + full-text/lexical ranking).
 */
import crypto from 'node:crypto';
import type {
  AccountProfileType,
  AsyncTask,
  CareerFoundationProfile,
  CourseDetail,
  CourseLessonRecord,
  CourseModuleRecord,
  CourseRecord,
  CourseSummary,
  DocumentChunk,
  KuduVoiceMode,
  KuduVoiceSessionRecord,
  KuduVoiceUsageSummary,
  KuiAssessmentKind,
  KuiAssessmentRecord,
  KuiBehavioralEvent,
  KuiConsentRecord,
  KuiDeclaredPreferences,
  KuiInferredHypothesis,
  KuiProfileUpdateLogEntry,
  LearningExerciseAttemptRecord,
  LearningExerciseRecord,
  LearningExerciseType,
  LearningTelemetryEventRecord,
  LessonProgressRecord,
  LibraryDocument,
  OnboardingExecutiveContext,
  OnboardingSchoolContext,
  OnboardingState,
  OnboardingUpdatePayload,
  RecoveryChannel,
  SafetyProfile,
  StudioSession,
  StudioTabId,
  TutorPosture,
  UserPreferences,
  UserProfile,
  UserRole,
  WorkspaceContext,
} from '../../src/types/contracts.ts';
import {
  dbQuery,
  formatPgVector,
  initializeDatabaseSchema,
  isDatabaseReady,
  withDbTransaction,
} from '../db/postgres.ts';

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: 'light',
  locale: 'pt-AO',
  compactDensity: false,
  latexCrisp: true,
  pomodoroAudio: false,
  tutorSocraticLevel: 2,
  focusWindowStart: '09:00',
  focusWindowEnd: '11:30',
  maxInterruptionsPerDoc: 3,
  fsrsTargetRetention: 90,
  dailyNewCards: 12,
};

export const DEFAULT_SAFETY_PROFILE: SafetyProfile = {
  ageBand: 'unspecified',
  minorSafeMode: false,
  guardianSupervisionStatus: 'not_applicable',
};

export const DEFAULT_SCHOOL_CONTEXT: OnboardingSchoolContext = {
  cycle: 'upper_secondary',
  gradeLevel: '10.ª Classe',
  studyTrack: 'Ciências Físicas e Biológicas',
  explanationStyle: 'step_by_step',
  difficultyLevel: 'grade_level',
  examGoal: 'term_tests',
  vocationalInterests: ['Ainda estou a descobrir'],
};

export const DEFAULT_EXECUTIVE_CONTEXT: OnboardingExecutiveContext = {
  seniority: 'manager',
  competencyTracks: ['Análise de Risco & Compliance', 'Gestão Estratégica'],
  regulatoryFrameworks: ['Lei n.º 22/11 (APD Angola)', 'Normas IFRS / Relato Financeiro'],
  tutorRigorThreshold: 88,
  stressScenarios: ['Auditoria de Conformidade', 'Gestão de Liquidez & Risco'],
  teamDraftMembers: [],
  sandboxMentoring: true,
  socraticChallenges: true,
};

export function buildSafetyProfile(
  prev?: Partial<SafetyProfile>,
  patch?: Partial<SafetyProfile>,
): SafetyProfile {
  const merged = {
    ...DEFAULT_SAFETY_PROFILE,
    ...(prev ?? {}),
    ...(patch ?? {}),
  };
  const isMinorBand = merged.ageBand === 'under_16' || merged.ageBand === '16_to_17';
  const cleanedGuardian =
    patch && 'guardianContactEmail' in patch
      ? patch.guardianContactEmail?.trim() || undefined
      : merged.guardianContactEmail?.trim() || undefined;

  return {
    ageBand: merged.ageBand,
    minorSafeMode: isMinorBand ? true : Boolean(merged.minorSafeMode),
    guardianContactEmail: cleanedGuardian,
    guardianSupervisionStatus: cleanedGuardian
      ? merged.guardianSupervisionStatus === 'verified'
        ? 'verified'
        : 'optional_recorded'
      : 'not_applicable',
  };
}

export function createDefaultOnboardingState(
  profileType: AccountProfileType,
  overrides?: Partial<OnboardingState>,
): OnboardingState {
  const now = new Date().toISOString();
  const defaultDomains =
    profileType === 'general_education'
      ? ['Matemática', 'Língua Portuguesa', 'Física']
      : profileType === 'autodidact'
        ? ['Inteligência Artificial & LLMs', 'Economia & Estratégia']
        : profileType === 'professional'
          ? ['Análise Financeira & Risco', 'Governação & Processos']
          : ['Metodologia de Investigação', 'Matemática Aplicada'];

  const base: OnboardingState = {
    status: 'completed',
    currentStep: 1,
    profileType,
    archetype: 'polymath',
    focusDomains: defaultDomains,
    weeklyRhythm: 'moderate',
    goal30Days: '',
    tutorPosture: 'balanced',
    studyWindowPreset: 'morning',
    fsrsAutoFlashcards: true,
    fsrsSocraticChecks: true,
    futureConnectorInterests: [],
    universitySemester: profileType === 'university' ? '1.º Semestre' : undefined,
    universityCourse: undefined,
    schoolContext: { ...DEFAULT_SCHOOL_CONTEXT },
    executiveContext: { ...DEFAULT_EXECUTIVE_CONTEXT },
    dayOneChecklist: {
      calibrate_profile: true,
      upload_first_source: false,
      review_tutor_settings: false,
    },
    updatedAt: now,
  };

  return {
    ...base,
    ...overrides,
    profileType: overrides?.profileType ?? profileType,
    schoolContext: {
      ...base.schoolContext,
      ...(overrides?.schoolContext ?? {}),
    },
    executiveContext: {
      ...base.executiveContext,
      ...(overrides?.executiveContext ?? {}),
    },
    dayOneChecklist: {
      ...base.dayOneChecklist,
      ...(overrides?.dayOneChecklist ?? {}),
    },
  };
}

function parseIsoTimestampMs(value: unknown): number {
  if (typeof value !== 'string' || !value.trim()) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function computeOnboardingDerivedFields(
  profileType: AccountProfileType,
  rawOnboarding?: Partial<OnboardingState> | null,
  rawCompleted?: boolean | null,
  rawStep?: number | null,
  rawData?: Partial<OnboardingState> | null,
): {
  onboarding: OnboardingState;
  onboardingCompleted: boolean;
  onboardingStep: number;
  onboardingData: OnboardingState;
} {
  const onboardingObj = isPlainRecord(rawOnboarding) ? (rawOnboarding as Partial<OnboardingState>) : undefined;
  const dataObj =
    isPlainRecord(rawData) && Object.keys(rawData).length > 0
      ? (rawData as Partial<OnboardingState>)
      : undefined;

  const onboardingUpdatedMs = parseIsoTimestampMs(onboardingObj?.updatedAt);
  const dataUpdatedMs = parseIsoTimestampMs(dataObj?.updatedAt);
  const preferOnboardingOverData = Boolean(onboardingObj && dataObj && onboardingUpdatedMs > dataUpdatedMs);

  const primary = preferOnboardingOverData ? onboardingObj : (dataObj ?? onboardingObj);
  const secondary = preferOnboardingOverData ? dataObj : onboardingObj;

  const mergedOverrides: Partial<OnboardingState> = {
    ...(secondary ?? {}),
    ...(primary ?? {}),
    schoolContext: {
      ...DEFAULT_SCHOOL_CONTEXT,
      ...(secondary?.schoolContext ?? {}),
      ...(primary?.schoolContext ?? {}),
    },
    executiveContext: {
      ...DEFAULT_EXECUTIVE_CONTEXT,
      ...(secondary?.executiveContext ?? {}),
      ...(primary?.executiveContext ?? {}),
    },
    dayOneChecklist: {
      ...(secondary?.dayOneChecklist ?? {}),
      ...(primary?.dayOneChecklist ?? {}),
    },
    kuiPreferences: primary?.kuiPreferences ?? secondary?.kuiPreferences,
    workspaceId: primary?.workspaceId ?? secondary?.workspaceId,
    profileType: primary?.profileType ?? secondary?.profileType ?? profileType,
  };

  const baseState = createDefaultOnboardingState(
    profileType,
    Object.keys(mergedOverrides).length > 0 ? mergedOverrides : { status: 'not_started', currentStep: 1 },
  );

  const onboardingCompleted =
    rawCompleted === true ||
    baseState.status === 'completed' ||
    primary?.status === 'completed' ||
    secondary?.status === 'completed';

  const normalizedStepCandidate =
    !preferOnboardingOverData && typeof rawStep === 'number' && Number.isFinite(rawStep) && rawStep >= 1
      ? Math.trunc(rawStep)
      : typeof baseState.currentStep === 'number' && Number.isFinite(baseState.currentStep)
        ? Math.trunc(baseState.currentStep)
        : 1;
  const onboardingStep = Math.max(1, Math.min(5, normalizedStepCandidate));

  const finalOnboarding: OnboardingState = {
    ...baseState,
    status: onboardingCompleted ? 'completed' : baseState.status,
    currentStep: onboardingStep,
    profileType: baseState.profileType ?? profileType,
  };

  return {
    onboarding: finalOnboarding,
    onboardingCompleted,
    onboardingStep,
    onboardingData: finalOnboarding,
  };
}

export function computeUpdatedUserOnboarding(
  existing: UserProfile,
  patch: OnboardingUpdatePayload,
): UserProfile {
  const now = new Date().toISOString();
  const existingDerived = computeOnboardingDerivedFields(
    existing.profileType ?? 'university',
    existing.onboarding,
    existing.onboardingCompleted,
    existing.onboardingStep,
    existing.onboardingData,
  );
  const prevOnboarding = existingDerived.onboarding;
  const patchData = isPlainRecord(patch.onboardingData)
    ? (patch.onboardingData as Partial<OnboardingState>)
    : undefined;

  const wasAlreadyCompleted = existingDerived.onboardingCompleted;

  const requestedCompleted =
    patch.onboardingCompleted === true ||
    patch.status === 'completed' ||
    patchData?.status === 'completed';

  let nextCompleted: boolean;
  if (requestedCompleted) {
    nextCompleted = true;
  } else if (patch.onboardingCompleted === false) {
    nextCompleted = false;
  } else if (wasAlreadyCompleted) {
    // Never downgrade an already-completed user during manual reconfiguration steps
    nextCompleted = true;
  } else {
    nextCompleted = false;
  }

  const nextStatus: OnboardingState['status'] = nextCompleted
    ? 'completed'
    : (patch.status ??
      patchData?.status ??
      (prevOnboarding.status === 'completed' ? 'in_progress' : prevOnboarding.status));

  const rawStep =
    patch.onboardingStep ??
    patch.currentStep ??
    patchData?.currentStep ??
    existingDerived.onboardingStep;
  const nextStep = Math.max(
    1,
    Math.min(5, typeof rawStep === 'number' && Number.isFinite(rawStep) ? Math.trunc(rawStep) : 1),
  );

  const nextProfileType = patch.profileType ?? patchData?.profileType ?? existing.profileType;

  const nextSchoolContext: OnboardingSchoolContext = {
    ...DEFAULT_SCHOOL_CONTEXT,
    ...prevOnboarding.schoolContext,
    ...(patchData?.schoolContext ?? {}),
    ...(patch.schoolContext ?? {}),
  };

  const nextExecutiveContext: OnboardingExecutiveContext = {
    ...DEFAULT_EXECUTIVE_CONTEXT,
    ...prevOnboarding.executiveContext,
    ...(patchData?.executiveContext ?? {}),
    ...(patch.executiveContext ?? {}),
  };

  const nextGoal30Days =
    patch.goal30Days !== undefined
      ? patch.goal30Days.trim()
      : patchData?.goal30Days !== undefined
        ? patchData.goal30Days.trim()
        : prevOnboarding.goal30Days;

  const nextUniversitySemester =
    patch.universitySemester !== undefined
      ? patch.universitySemester.trim() || undefined
      : patchData?.universitySemester !== undefined
        ? patchData.universitySemester.trim() || undefined
        : prevOnboarding.universitySemester;

  const nextUniversityCourse =
    patch.universityCourse !== undefined
      ? patch.universityCourse.trim() || undefined
      : patchData?.universityCourse !== undefined
        ? patchData.universityCourse.trim() || undefined
        : prevOnboarding.universityCourse;

  const nextKuiPreferences =
    patch.kuiPreferences ?? patchData?.kuiPreferences ?? prevOnboarding.kuiPreferences;

  const nextOnboarding: OnboardingState = {
    ...prevOnboarding,
    status: nextStatus,
    currentStep: nextStep,
    profileType: nextProfileType,
    workspaceId: patch.workspaceId ?? patchData?.workspaceId ?? prevOnboarding.workspaceId,
    archetype: patch.archetype ?? patchData?.archetype ?? prevOnboarding.archetype,
    focusDomains: patch.focusDomains ?? patchData?.focusDomains ?? prevOnboarding.focusDomains,
    weeklyRhythm: patch.weeklyRhythm ?? patchData?.weeklyRhythm ?? prevOnboarding.weeklyRhythm,
    goal30Days: nextGoal30Days,
    tutorPosture: patch.tutorPosture ?? patchData?.tutorPosture ?? prevOnboarding.tutorPosture,
    studyWindowPreset:
      patch.studyWindowPreset ?? patchData?.studyWindowPreset ?? prevOnboarding.studyWindowPreset,
    fsrsAutoFlashcards:
      patch.fsrsAutoFlashcards ?? patchData?.fsrsAutoFlashcards ?? prevOnboarding.fsrsAutoFlashcards,
    fsrsSocraticChecks:
      patch.fsrsSocraticChecks ?? patchData?.fsrsSocraticChecks ?? prevOnboarding.fsrsSocraticChecks,
    futureConnectorInterests:
      patch.futureConnectorInterests ??
      patchData?.futureConnectorInterests ??
      prevOnboarding.futureConnectorInterests,
    universitySemester: nextUniversitySemester,
    universityCourse: nextUniversityCourse,
    schoolContext: nextSchoolContext,
    executiveContext: nextExecutiveContext,
    kuiPreferences: nextKuiPreferences,
    dayOneChecklist: {
      ...prevOnboarding.dayOneChecklist,
      ...(patchData?.dayOneChecklist ?? {}),
      ...(patch.dayOneChecklist ?? {}),
      ...(nextCompleted ? { calibrate_profile: true } : {}),
    },
    startedAt: prevOnboarding.startedAt ?? now,
    completedAt: nextCompleted ? (prevOnboarding.completedAt ?? now) : prevOnboarding.completedAt,
    updatedAt: now,
  };

  const effectiveTutorPosture = patch.tutorPosture ?? patchData?.tutorPosture;
  const nextPreferences: UserPreferences = {
    ...DEFAULT_USER_PREFERENCES,
    ...existing.preferences,
    ...(effectiveTutorPosture
      ? { tutorSocraticLevel: postureToSocraticLevel(effectiveTutorPosture) }
      : {}),
    ...(patch.fsrsTargetRetention !== undefined
      ? { fsrsTargetRetention: patch.fsrsTargetRetention }
      : {}),
    ...(patch.focusWindowStart ? { focusWindowStart: patch.focusWindowStart } : {}),
    ...(patch.focusWindowEnd ? { focusWindowEnd: patch.focusWindowEnd } : {}),
  };

  let nextCourseOrFocus = existing.courseOrFocus;
  if (nextUniversityCourse && (patch.universityCourse !== undefined || patchData?.universityCourse !== undefined)) {
    nextCourseOrFocus = nextUniversityCourse;
  } else if (nextProfileType === 'general_education' && (patch.schoolContext || patchData?.schoolContext)) {
    nextCourseOrFocus = `${nextSchoolContext.gradeLevel} · ${nextSchoolContext.studyTrack}`;
  }

  const nextSafetyProfile = patch.safetyProfile
    ? buildSafetyProfile(existing.safetyProfile, patch.safetyProfile)
    : existing.safetyProfile;

  return {
    ...existing,
    profileType: nextProfileType,
    courseOrFocus: nextCourseOrFocus,
    preferences: nextPreferences,
    safetyProfile: nextSafetyProfile,
    onboarding: nextOnboarding,
    onboardingCompleted: nextCompleted,
    onboardingStep: nextStep,
    onboardingData: nextOnboarding,
  };
}

function postureToSocraticLevel(posture: TutorPosture): 1 | 2 | 3 {
  if (posture === 'proactive') return 3;
  if (posture === 'passive') return 1;
  return 2;
}

export interface StoredCredential {
  userId: string;
  passwordHash: string;
  /** Up to last 3 salted scrypt hashes to enforce password non-reuse (SCR-06) */
  passwordHistory: string[];
  updatedAt: string;
}

export interface StoredSession {
  sessionId: string;
  token: string;
  userId: string;
  rememberDevice: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface StoredRecoveryChallenge {
  id: string;
  userId: string;
  maskedEmail: string;
  maskedPhone: string | null;
  channel: RecoveryChannel;
  otpHash: string;
  expiresAt: number;
  attemptsUsed: number;
  maxAttempts: number;
  consumedAt?: number;
  resetTokenHash?: string;
  resetTokenExpiresAt?: number;
  resetConsumedAt?: number;
  createdAt: string;
}

export interface StoredTask extends AsyncTask {
  ownerId: string;
}

export interface StoredDocumentPageText {
  pageNumber: number;
  text: string;
}

export interface StoredDocument extends LibraryDocument {
  /** Safe server-generated filename inside .kudula-data/uploads/ */
  storageFilename: string;
  /** Real page-by-page extracted texts preserved for accurate PDF/slide page citations */
  pageTexts?: StoredDocumentPageText[];
}

export interface PersistableDocumentChunk extends DocumentChunk {
  embedding?: number[] | null;
  embeddingModel?: string | null;
}

export interface HybridChunkSearchResult {
  chunk: DocumentChunk;
  score: number;
  vectorScore: number;
  lexicalScore: number;
}

export interface UserRepository {
  findById(id: string): UserProfile | undefined;
  findByEmail(email: string): UserProfile | undefined;
  findByIdentifier(identifier: string): UserProfile | undefined;
  findByReferralCode(code: string): UserProfile | undefined;
  listAll(): UserProfile[];
  allocateMemberNumber(): Promise<number>;
  generateUniqueReferralCode(): string;
  upsert(user: UserProfile): UserProfile;
  incrementReferralsCount(id: string): UserProfile | undefined;
  markWelcomeCardSeen(id: string): UserProfile | undefined;
  updateRole(id: string, role: UserRole): UserProfile | undefined;
  updateProfile(
    id: string,
    patch: Partial<{
      name: string;
      phone: string;
      profileType: AccountProfileType;
      institution: string;
      courseOrFocus: string;
      safetyProfile: Partial<SafetyProfile>;
    }>,
  ): UserProfile | undefined;
  updatePreferences(id: string, prefs: Partial<UserPreferences>): UserProfile | undefined;
  updateAvatar(id: string, avatarUrl: string | null): UserProfile | undefined;
  updateOnboarding(id: string, patch: OnboardingUpdatePayload): UserProfile | undefined;
}

export interface CredentialRepository {
  findByUserId(userId: string): StoredCredential | undefined;
  save(credential: StoredCredential): StoredCredential;
}

export interface SessionRepository {
  create(userId: string, rememberDevice?: boolean, signedToken?: string): StoredSession;
  findByToken(token: string): StoredSession | undefined;
  deleteByToken(token: string): boolean;
  deleteAllByUser(userId: string, exceptToken?: string): number;
}

export interface RecoveryRepository {
  create(challenge: StoredRecoveryChallenge): StoredRecoveryChallenge;
  findById(id: string): StoredRecoveryChallenge | undefined;
  save(challenge: StoredRecoveryChallenge): StoredRecoveryChallenge;
}

export interface WorkspaceRepository {
  listByOwner(ownerId: string): WorkspaceContext[];
  findById(id: string): WorkspaceContext | undefined;
  create(input: {
    ownerId: string;
    name: string;
    description: string;
    defaultStudioTab?: StudioTabId;
  }): WorkspaceContext;
  update(
    id: string,
    ownerId: string,
    patch: Partial<Pick<WorkspaceContext, 'name' | 'description' | 'defaultStudioTab'>>,
  ): WorkspaceContext | undefined;
}

export interface DocumentRepository {
  listByOwner(ownerId: string): StoredDocument[];
  findById(id: string): StoredDocument | undefined;
  save(doc: StoredDocument): StoredDocument;
  delete(id: string, ownerId: string): StoredDocument | undefined;
}

export interface DocumentChunkRepository {
  listByDocument(documentId: string): DocumentChunk[];
  replaceChunksForDocument(
    documentId: string,
    ownerId: string,
    chunks: PersistableDocumentChunk[],
  ): Promise<void>;
  deleteByDocument(documentId: string, ownerId: string): void;
  hybridSearchChunks(params: {
    ownerId: string;
    documentIds: string[];
    queryText: string;
    queryEmbedding: number[] | null;
    activeDocumentId?: string | null;
    focusedChunkId?: string | null;
    limit: number;
  }): Promise<HybridChunkSearchResult[]>;
}

export interface TaskRepository {
  listByOwner(ownerId: string): StoredTask[];
  findById(id: string): StoredTask | undefined;
  save(task: StoredTask): StoredTask;
}

export interface StudioSessionRepository {
  findByWorkspace(workspaceId: string, ownerId: string): StudioSession | undefined;
  listByOwner(ownerId: string): StudioSession[];
  save(session: StudioSession): StudioSession;
}

export interface CareerProfileRepository {
  findByOwner(ownerId: string): CareerFoundationProfile | undefined;
  save(profile: CareerFoundationProfile): CareerFoundationProfile;
}

export interface VoiceSessionRepository {
  findById(id: string): KuduVoiceSessionRecord | undefined;
  listByOwner(ownerId: string): KuduVoiceSessionRecord[];
  listByWorkspace(workspaceId: string, ownerId: string): KuduVoiceSessionRecord[];
  save(record: KuduVoiceSessionRecord): KuduVoiceSessionRecord;
  getUsageSummaryByOwner(ownerId: string): KuduVoiceUsageSummary;
}

export interface StoredKuiDeclaredPreferences extends KuiDeclaredPreferences {
  userId: string;
}

export interface KuiDeclaredPrefsRepository {
  findByUser(userId: string): StoredKuiDeclaredPreferences | undefined;
  save(record: StoredKuiDeclaredPreferences): StoredKuiDeclaredPreferences;
}

export interface KuiAssessmentRepository {
  listByUser(userId: string): KuiAssessmentRecord[];
  findLatestByUserAndKind(userId: string, kind: KuiAssessmentKind): KuiAssessmentRecord | undefined;
  save(record: KuiAssessmentRecord): KuiAssessmentRecord;
}

export interface KuiBehavioralEventRepository {
  listByUser(userId: string): KuiBehavioralEvent[];
  append(event: KuiBehavioralEvent): KuiBehavioralEvent;
  clearByUser(userId: string): number;
}

export interface KuiInferenceRepository {
  listByUser(userId: string): KuiInferredHypothesis[];
  findById(id: string): KuiInferredHypothesis | undefined;
  save(record: KuiInferredHypothesis): KuiInferredHypothesis;
  clearByUser(userId: string): number;
}

export interface KuiConsentRepository {
  findByUser(userId: string): KuiConsentRecord | undefined;
  save(record: KuiConsentRecord): KuiConsentRecord;
}

export interface KuiAuditLogRepository {
  listByUser(userId: string, limit?: number): KuiProfileUpdateLogEntry[];
  append(entry: KuiProfileUpdateLogEntry): KuiProfileUpdateLogEntry;
}

export interface CourseRepository {
  listByOwner(ownerId: string, workspaceId?: string | null): CourseSummary[];
  findCourseById(courseId: string): CourseRecord | undefined;
  findDetailById(courseId: string): CourseDetail | undefined;
  listModulesByCourse(courseId: string): CourseModuleRecord[];
  listLessonsByCourse(courseId: string): CourseLessonRecord[];
  saveHierarchyTransactional(
    course: CourseRecord,
    modules: CourseModuleRecord[],
    lessons: CourseLessonRecord[],
  ): CourseDetail;
  deleteCourseCascade(courseId: string, ownerId: string): CourseRecord | undefined;
}

export interface LearningExerciseRepository {
  listByOwner(
    ownerId: string,
    filters?: {
      workspaceId?: string | null;
      courseId?: string | null;
      moduleId?: string | null;
      lessonId?: string | null;
      exerciseType?: LearningExerciseType;
    },
  ): LearningExerciseRecord[];
  findById(exerciseId: string): LearningExerciseRecord | undefined;
  save(exercise: LearningExerciseRecord): LearningExerciseRecord;
  deleteCascade(exerciseId: string, ownerId: string): LearningExerciseRecord | undefined;
}

export interface ExerciseAttemptRepository {
  listByExercise(exerciseId: string, ownerId: string): LearningExerciseAttemptRecord[];
  listByLesson(lessonId: string, ownerId: string): LearningExerciseAttemptRecord[];
  findById(attemptId: string): LearningExerciseAttemptRecord | undefined;
  findActiveInProgress(exerciseId: string, ownerId: string): LearningExerciseAttemptRecord | undefined;
  save(attempt: LearningExerciseAttemptRecord): LearningExerciseAttemptRecord;
}

export interface LessonProgressRepository {
  findByOwnerAndLesson(ownerId: string, lessonId: string): LessonProgressRecord | undefined;
  listByOwnerAndCourse(ownerId: string, courseId: string): LessonProgressRecord[];
  save(record: LessonProgressRecord): LessonProgressRecord;
}

export interface LearningTelemetryRepository {
  listByUser(
    userId: string,
    filters?: { exerciseId?: string; lessonId?: string; limit?: number },
  ): LearningTelemetryEventRecord[];
  append(event: LearningTelemetryEventRecord): LearningTelemetryEventRecord;
}

function normalizePhone(raw: string): string {
  return raw.replace(/[^\d+]/g, '');
}

function computeEmailAvatarUrl(email: string | undefined): string | undefined {
  const normalized = (email ?? '').trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) return undefined;
  const hash = crypto.createHash('md5').update(normalized).digest('hex');
  return `https://www.gravatar.com/avatar/${hash}?s=160&d=404`;
}

function normalizeUser(user: UserProfile): UserProfile {
  const existingOnboarding = (user as Partial<UserProfile>).onboarding;
  const existingSafety = (user as Partial<UserProfile>).safetyProfile;
  const derivedOnboarding = computeOnboardingDerivedFields(
    user.profileType ?? 'university',
    existingOnboarding ?? { status: 'completed', currentStep: 1 },
    user.onboardingCompleted,
    user.onboardingStep,
    user.onboardingData,
  );
  return {
    ...user,
    avatarUrl: user.avatarUrl ?? null,
    emailAvatarUrl: computeEmailAvatarUrl(user.email),
    preferences: {
      ...DEFAULT_USER_PREFERENCES,
      ...(user.preferences ?? {}),
    },
    safetyProfile: buildSafetyProfile(existingSafety),
    onboarding: derivedOnboarding.onboarding,
    onboardingCompleted: derivedOnboarding.onboardingCompleted,
    onboardingStep: derivedOnboarding.onboardingStep,
    onboardingData: derivedOnboarding.onboardingData,
    memberNumber:
      typeof user.memberNumber === 'number' && Number.isFinite(user.memberNumber) && user.memberNumber > 0
        ? Math.floor(user.memberNumber)
        : undefined,
    referralCode: user.referralCode?.trim() ? user.referralCode.trim().toUpperCase() : undefined,
    referredBy: user.referredBy?.trim() ? user.referredBy.trim().toUpperCase() : null,
    referralsCount: Math.max(0, Math.floor(user.referralsCount ?? 0)),
    welcomeCardSeen: typeof user.welcomeCardSeen === 'boolean' ? user.welcomeCardSeen : false,
  };
}

function toIsoString(value: unknown, fallback?: string): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
    return value;
  }
  return fallback ?? new Date().toISOString();
}

function toOptionalIsoString(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? value : new Date(parsed).toISOString();
  }
  return undefined;
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = toNumber(value, Number.NaN);
  return Number.isFinite(n) ? n : null;
}

function toArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

class PostgresFoundationStore {
  private users = new Map<string, UserProfile>();
  private credentials = new Map<string, StoredCredential>();
  private sessions = new Map<string, StoredSession>();
  private recoveryChallenges = new Map<string, StoredRecoveryChallenge>();
  private workspaces = new Map<string, WorkspaceContext>();
  private documents = new Map<string, StoredDocument>();
  private documentChunks = new Map<string, DocumentChunk[]>();
  private tasks = new Map<string, StoredTask>();
  private studioSessions = new Map<string, StudioSession>();
  private careerProfiles = new Map<string, CareerFoundationProfile>();
  private voiceSessions = new Map<string, KuduVoiceSessionRecord>();
  // KUI strictly separated data layers (KUDULA-STR-005 §6.1-6.3)
  private kuiDeclaredPrefs = new Map<string, StoredKuiDeclaredPreferences>();
  private kuiAssessments = new Map<string, KuiAssessmentRecord>();
  private kuiEvents: KuiBehavioralEvent[] = [];
  private kuiInferences = new Map<string, KuiInferredHypothesis>();
  private kuiConsents = new Map<string, KuiConsentRecord>();
  private kuiAuditLogs: KuiProfileUpdateLogEntry[] = [];
  // Sprint S9: Normalized 3-table course storage (courses, course_modules, course_lessons)
  private courses = new Map<string, CourseRecord>();
  private courseModules = new Map<string, CourseModuleRecord>();
  private courseLessons = new Map<string, CourseLessonRecord>();
  // Sprint S10: Normalized active learning storage
  private learningExercises = new Map<string, LearningExerciseRecord>();
  private exerciseAttempts = new Map<string, LearningExerciseAttemptRecord>();
  private lessonProgress = new Map<string, LessonProgressRecord>();
  private learningTelemetryEvents: LearningTelemetryEventRecord[] = [];

  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private nextMemberNumber = 1;

  constructor() {
    // Ensure default user is immediately available even before async initialize() runs (e.g. unit tests)
    this.ensureFoundationDefaultUser(false);
  }

  /**
   * Serializes asynchronous write-through SQL operations in strict mutation order
   * while preserving synchronous repository method signatures for all existing services.
   */
  private enqueueDbWrite(label: string, task: () => Promise<void>): void {
    if (!isDatabaseReady()) return;
    this.writeQueue = this.writeQueue
      .then(async () => {
        if (!isDatabaseReady()) return;
        await task();
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[Kudula PostgreSQL Write] Falha em ${label}:`, msg);
      });
  }

  public async waitForPendingWrites(): Promise<void> {
    await this.writeQueue;
  }

  /**
   * Hydrates the in-memory read cache AFTER an account has already been committed
   * synchronously to Supabase/PostgreSQL (avoids duplicate background enqueueDbWrite calls).
   */
  public cacheRegisteredAccount(params: {
    user: UserProfile;
    credential: StoredCredential;
    workspace: WorkspaceContext | null;
    session: StoredSession;
  }): UserProfile {
    const normalized = normalizeUser(params.user);
    if (normalized.memberNumber && normalized.memberNumber >= this.nextMemberNumber) {
      this.nextMemberNumber = normalized.memberNumber + 1;
    }
    this.users.set(normalized.id, normalized);
    this.credentials.set(params.credential.userId, params.credential);
    if (params.workspace) {
      this.workspaces.set(params.workspace.id, params.workspace);
    }
    this.sessions.set(params.session.token, params.session);
    return normalized;
  }

  /**
   * Hydrates user, credential, session, and workspaces loaded live from Supabase/PostgreSQL
   * into the in-memory read cache without queuing duplicate background DB writes.
   */
  public cacheHydratedAuthState(params: {
    user: UserProfile;
    credential?: StoredCredential | null;
    session?: StoredSession | null;
    workspaces?: WorkspaceContext[];
  }): UserProfile {
    const normalized = normalizeUser(params.user);
    if (normalized.memberNumber && normalized.memberNumber >= this.nextMemberNumber) {
      this.nextMemberNumber = normalized.memberNumber + 1;
    }
    this.users.set(normalized.id, normalized);
    if (params.credential) {
      this.credentials.set(params.credential.userId, params.credential);
    }
    if (params.session) {
      this.sessions.set(params.session.token, params.session);
    }
    if (params.workspaces && params.workspaces.length > 0) {
      for (const ws of params.workspaces) {
        this.workspaces.set(ws.id, ws);
      }
    }
    return normalized;
  }

  /**
   * Evicts all cached in-memory sessions for a user (used after emergency password reset).
   */
  public evictUserSessionsFromCache(userId: string): number {
    let removed = 0;
    for (const [tok, sess] of this.sessions.entries()) {
      if (sess.userId === userId) {
        this.sessions.delete(tok);
        removed += 1;
      }
    }
    return removed;
  }

  /**
   * Updates the in-memory read cache for a single document AFTER it has been
   * synchronously committed to Supabase/PostgreSQL (never triggers enqueueDbWrite).
   */
  public cacheDocument(doc: StoredDocument): StoredDocument {
    this.documents.set(doc.id, doc);
    return doc;
  }

  /**
   * Updates the in-memory read cache for a document's chunks AFTER they have been
   * synchronously persisted or fetched from Supabase/PostgreSQL.
   */
  public cacheDocumentChunks(documentId: string, chunks: DocumentChunk[]): void {
    this.documentChunks.set(documentId, [...chunks]);
  }

  /**
   * Reconciles the in-memory read cache for all documents belonging to `ownerId`
   * with the authoritative list fetched live from Supabase/PostgreSQL.
   */
  public syncOwnerDocumentsCache(ownerId: string, liveDocs: StoredDocument[]): void {
    const liveIds = new Set(liveDocs.map((d) => d.id));
    for (const [docId, existing] of this.documents.entries()) {
      if (existing.ownerId === ownerId && !liveIds.has(docId)) {
        this.documents.delete(docId);
        this.documentChunks.delete(docId);
      }
    }
    for (const doc of liveDocs) {
      this.documents.set(doc.id, doc);
    }
  }

  /**
   * Removes a document and its cached chunks from RAM after a synchronous DB delete or rollback.
   */
  public evictDocumentFromCache(documentId: string): void {
    this.documents.delete(documentId);
    this.documentChunks.delete(documentId);
  }

  /**
   * Connects to PostgreSQL (via process.env.DATABASE_URL), activates pgvector,
   * runs 000_unified_schema.sql, hydrates all repositories from PostgreSQL,
   * and ensures the default workspace/user exists in PostgreSQL.
   */
  public async initialize(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const schemaStatus = await initializeDatabaseSchema();
      if (schemaStatus.connected && schemaStatus.tablesReady) {
        await this.hydrateFromPostgres();
        this.ensureFoundationDefaultUser(true);
        await this.waitForPendingWrites();
      } else {
        this.ensureFoundationDefaultUser(false);
      }
      this.initialized = true;
    })();

    return this.initPromise;
  }

  private async hydrateFromPostgres(): Promise<void> {
    this.users.clear();
    this.credentials.clear();
    this.sessions.clear();
    this.recoveryChallenges.clear();
    this.workspaces.clear();
    this.documents.clear();
    this.documentChunks.clear();
    this.tasks.clear();
    this.studioSessions.clear();
    this.careerProfiles.clear();
    this.voiceSessions.clear();
    this.kuiDeclaredPrefs.clear();
    this.kuiAssessments.clear();
    this.kuiEvents = [];
    this.kuiInferences.clear();
    this.kuiConsents.clear();
    this.kuiAuditLogs = [];
    this.courses.clear();
    this.courseModules.clear();
    this.courseLessons.clear();
    this.learningExercises.clear();
    this.exerciseAttempts.clear();
    this.lessonProgress.clear();
    this.learningTelemetryEvents = [];

    // 1. Users
    const usersRes = await dbQuery<{
      id: string;
      email: string;
      phone: string | null;
      name: string;
      role: UserRole;
      profile_type: AccountProfileType;
      institution: string;
      course_or_focus: string | null;
      avatar_url: string | null;
      email_avatar_url: string | null;
      preferences: Partial<UserPreferences> | null;
      safety_profile: Partial<SafetyProfile> | null;
      onboarding: Partial<OnboardingState> | null;
      onboarding_completed: boolean | null;
      onboarding_step: number | string | null;
      onboarding_data: Partial<OnboardingState> | null;
      terms_accepted_at: Date | string | null;
      terms_version: string | null;
      member_number: number | string | null;
      referral_code: string | null;
      referred_by: string | null;
      referrals_count: number | string | null;
      welcome_card_seen: boolean | null;
      created_at: Date | string;
    }>(`SELECT id, email, phone, name, role, profile_type, institution, course_or_focus,
               avatar_url, email_avatar_url, preferences, safety_profile,
               onboarding, onboarding_completed, onboarding_step, onboarding_data,
               terms_accepted_at, terms_version,
               member_number, referral_code, referred_by, referrals_count, welcome_card_seen,
               created_at
        FROM users`);
    let maxMemberNumber = 0;
    for (const row of usersRes.rows) {
      const parsedMemberNumber = toNullableNumber(row.member_number) ?? undefined;
      if (parsedMemberNumber && parsedMemberNumber > maxMemberNumber) {
        maxMemberNumber = parsedMemberNumber;
      }
      const derivedOnboarding = computeOnboardingDerivedFields(
        row.profile_type ?? 'university',
        row.onboarding,
        typeof row.onboarding_completed === 'boolean' ? row.onboarding_completed : undefined,
        toNullableNumber(row.onboarding_step),
        row.onboarding_data,
      );
      const user = normalizeUser({
        id: row.id,
        email: row.email,
        phone: row.phone ?? undefined,
        name: row.name,
        role: row.role,
        profileType: row.profile_type,
        institution: row.institution,
        courseOrFocus: row.course_or_focus ?? undefined,
        avatarUrl: row.avatar_url ?? null,
        emailAvatarUrl: row.email_avatar_url ?? undefined,
        preferences: { ...DEFAULT_USER_PREFERENCES, ...(row.preferences ?? {}) },
        safetyProfile: buildSafetyProfile(row.safety_profile ?? undefined),
        onboarding: derivedOnboarding.onboarding,
        onboardingCompleted: derivedOnboarding.onboardingCompleted,
        onboardingStep: derivedOnboarding.onboardingStep,
        onboardingData: derivedOnboarding.onboardingData,
        termsAcceptedAt: toOptionalIsoString(row.terms_accepted_at) ?? null,
        termsVersion: row.terms_version ?? null,
        memberNumber: parsedMemberNumber,
        referralCode: row.referral_code ?? undefined,
        referredBy: row.referred_by ?? null,
        referralsCount: toNumber(row.referrals_count, 0),
        welcomeCardSeen: typeof row.welcome_card_seen === 'boolean' ? row.welcome_card_seen : false,
        createdAt: toIsoString(row.created_at),
      });
      this.users.set(user.id, user);
    }
    this.nextMemberNumber = Math.max(this.nextMemberNumber, maxMemberNumber + 1);

    // 2. Credentials
    const credsRes = await dbQuery<{
      user_id: string;
      password_hash: string;
      password_history: string[] | null;
      updated_at: Date | string;
    }>(`SELECT user_id, password_hash, password_history, updated_at FROM user_credentials`);
    for (const row of credsRes.rows) {
      this.credentials.set(row.user_id, {
        userId: row.user_id,
        passwordHash: row.password_hash,
        passwordHistory: toArray<string>(row.password_history),
        updatedAt: toIsoString(row.updated_at),
      });
    }

    // 3. Active (non-expired) sessions
    await dbQuery(`DELETE FROM user_sessions WHERE expires_at < NOW()`);
    const sessionsRes = await dbQuery<{
      token: string;
      session_id: string;
      user_id: string;
      remember_device: boolean;
      expires_at: Date | string;
      created_at: Date | string;
    }>(
      `SELECT token, session_id, user_id, remember_device, expires_at, created_at
       FROM user_sessions
       WHERE expires_at >= NOW()`,
    );
    for (const row of sessionsRes.rows) {
      this.sessions.set(row.token, {
        token: row.token,
        sessionId: row.session_id,
        userId: row.user_id,
        rememberDevice: Boolean(row.remember_device),
        expiresAt: toIsoString(row.expires_at),
        createdAt: toIsoString(row.created_at),
      });
    }

    // 4. Recovery challenges (non-expired)
    const nowMs = Date.now();
    const recRes = await dbQuery<{ payload: StoredRecoveryChallenge }>(
      `SELECT payload FROM recovery_challenges WHERE expires_at >= $1`,
      [nowMs],
    );
    for (const row of recRes.rows) {
      if (row.payload?.id) {
        this.recoveryChallenges.set(row.payload.id, row.payload);
      }
    }

    // 5. Workspaces
    const wsRes = await dbQuery<{
      id: string;
      owner_id: string;
      name: string;
      description: string;
      default_studio_tab: StudioTabId;
      created_at: Date | string;
      updated_at: Date | string;
    }>(
      `SELECT id, owner_id, name, description, default_studio_tab, created_at, updated_at
       FROM workspaces`,
    );
    for (const row of wsRes.rows) {
      this.workspaces.set(row.id, {
        id: row.id,
        ownerId: row.owner_id,
        name: row.name,
        description: row.description,
        defaultStudioTab: row.default_studio_tab,
        createdAt: toIsoString(row.created_at),
        updatedAt: toIsoString(row.updated_at),
      });
    }

    // 6. Documents
    const docsRes = await dbQuery<{
      id: string;
      owner_id: string;
      workspace_id: string;
      title: string;
      original_filename: string;
      format: LibraryDocument['format'];
      mime_type: string;
      size_bytes: number;
      discipline: string;
      status: LibraryDocument['status'];
      progress: number;
      page_count: number | null;
      word_count: number;
      char_count: number;
      excerpt: string;
      extracted_text: string;
      page_texts: StoredDocumentPageText[] | null;
      reading_progress: number;
      sha256_prefix: string;
      error_message: string | null;
      pipeline: LibraryDocument['pipeline'] | null;
      storage_filename: string;
      last_opened_at: Date | string | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>(
      `SELECT id, owner_id, workspace_id, title, original_filename, format, mime_type,
              size_bytes, discipline, status, progress, page_count, word_count, char_count,
              excerpt, extracted_text, page_texts, reading_progress, sha256_prefix,
              error_message, pipeline, storage_filename, last_opened_at, created_at, updated_at
       FROM documents`,
    );
    for (const row of docsRes.rows) {
      this.documents.set(row.id, {
        id: row.id,
        ownerId: row.owner_id,
        workspaceId: row.workspace_id,
        title: row.title,
        originalFilename: row.original_filename,
        format: row.format,
        mimeType: row.mime_type,
        sizeBytes: toNumber(row.size_bytes),
        discipline: row.discipline,
        status: row.status,
        progress: toNumber(row.progress),
        pageCount: toNullableNumber(row.page_count),
        wordCount: toNumber(row.word_count),
        charCount: toNumber(row.char_count),
        excerpt: row.excerpt,
        extractedText: row.extracted_text,
        pageTexts: Array.isArray(row.page_texts) ? row.page_texts : undefined,
        readingProgress: toNumber(row.reading_progress),
        sha256Prefix: row.sha256_prefix,
        errorMessage: row.error_message ?? undefined,
        pipeline: toArray(row.pipeline),
        storageFilename: row.storage_filename,
        lastOpenedAt: toOptionalIsoString(row.last_opened_at),
        createdAt: toIsoString(row.created_at),
        updatedAt: toIsoString(row.updated_at),
      });
    }

    // 7. Document chunks (ordered by chunk_index; embeddings remain in PostgreSQL for pgvector HNSW search)
    const chunksRes = await dbQuery<{
      id: string;
      document_id: string;
      document_title: string;
      chunk_index: number;
      page_number: number;
      section_heading: string;
      content: string;
      start_offset: number;
      end_offset: number;
    }>(
      `SELECT id, document_id, document_title, chunk_index, page_number,
              section_heading, content, start_offset, end_offset
       FROM document_chunks
       ORDER BY document_id ASC, chunk_index ASC`,
    );
    for (const row of chunksRes.rows) {
      const bucket = this.documentChunks.get(row.document_id) ?? [];
      bucket.push({
        id: row.id,
        documentId: row.document_id,
        documentTitle: row.document_title,
        index: toNumber(row.chunk_index, 1),
        pageNumber: toNumber(row.page_number, 1),
        sectionHeading: row.section_heading,
        text: row.content,
        startOffset: toNumber(row.start_offset, 0),
        endOffset: toNumber(row.end_offset, 0),
      });
      this.documentChunks.set(row.document_id, bucket);
    }

    // 8. Async tasks
    const tasksRes = await dbQuery<{ payload: StoredTask }>(
      `SELECT payload FROM async_tasks ORDER BY created_at DESC LIMIT 200`,
    );
    for (const row of tasksRes.rows) {
      if (row.payload?.id) this.tasks.set(row.payload.id, row.payload);
    }

    // 9. Studio sessions
    const studioRes = await dbQuery<{ payload: StudioSession }>(`SELECT payload FROM studio_sessions`);
    for (const row of studioRes.rows) {
      if (row.payload?.id) this.studioSessions.set(row.payload.id, row.payload);
    }

    // 10. Career profiles
    const careerRes = await dbQuery<{ owner_id: string; payload: CareerFoundationProfile }>(
      `SELECT owner_id, payload FROM career_profiles`,
    );
    for (const row of careerRes.rows) {
      if (row.payload) this.careerProfiles.set(row.owner_id, row.payload);
    }

    // 11. Voice sessions
    const voiceRes = await dbQuery<{ payload: KuduVoiceSessionRecord }>(
      `SELECT payload FROM voice_sessions`,
    );
    for (const row of voiceRes.rows) {
      if (row.payload?.id) this.voiceSessions.set(row.payload.id, row.payload);
    }

    // 12. KUI tables
    const kuiPrefsRes = await dbQuery<{ user_id: string; payload: StoredKuiDeclaredPreferences }>(
      `SELECT user_id, payload FROM kui_declared_prefs`,
    );
    for (const row of kuiPrefsRes.rows) {
      if (row.payload) this.kuiDeclaredPrefs.set(row.user_id, row.payload);
    }

    const kuiAssRes = await dbQuery<{ payload: KuiAssessmentRecord }>(
      `SELECT payload FROM kui_assessments`,
    );
    for (const row of kuiAssRes.rows) {
      if (row.payload?.id) this.kuiAssessments.set(row.payload.id, row.payload);
    }

    const kuiEventsRes = await dbQuery<{ payload: KuiBehavioralEvent }>(
      `SELECT payload FROM kui_behavioral_events ORDER BY timestamp ASC`,
    );
    this.kuiEvents = kuiEventsRes.rows.map((r) => r.payload).filter(Boolean);

    const kuiInfRes = await dbQuery<{ payload: KuiInferredHypothesis }>(
      `SELECT payload FROM kui_inferences`,
    );
    for (const row of kuiInfRes.rows) {
      if (row.payload?.id) this.kuiInferences.set(row.payload.id, row.payload);
    }

    const kuiConsRes = await dbQuery<{ user_id: string; payload: KuiConsentRecord }>(
      `SELECT user_id, payload FROM kui_consents`,
    );
    for (const row of kuiConsRes.rows) {
      if (row.payload) this.kuiConsents.set(row.user_id, row.payload);
    }

    const kuiAuditRes = await dbQuery<{ payload: KuiProfileUpdateLogEntry }>(
      `SELECT payload FROM kui_audit_logs ORDER BY timestamp ASC`,
    );
    this.kuiAuditLogs = kuiAuditRes.rows.map((r) => r.payload).filter(Boolean);

    // 13. Courses, modules, lessons (001_courses_schema)
    const coursesRes = await dbQuery<{
      id: string;
      owner_id: string;
      workspace_id: string | null;
      title: string;
      description: string;
      topic: string;
      target_audience: CourseRecord['targetAudience'];
      difficulty_level: CourseRecord['difficultyLevel'];
      learning_objectives: string[] | null;
      source_document_ids: string[] | null;
      source_gaps: string[] | null;
      status: CourseRecord['status'];
      locale: CourseRecord['locale'];
      model_used: string | null;
      approved_at: Date | string | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>(`SELECT * FROM courses`);
    for (const row of coursesRes.rows) {
      this.courses.set(row.id, {
        id: row.id,
        ownerId: row.owner_id,
        workspaceId: row.workspace_id,
        title: row.title,
        description: row.description,
        topic: row.topic,
        targetAudience: row.target_audience,
        difficultyLevel: row.difficulty_level,
        learningObjectives: toArray<string>(row.learning_objectives),
        sourceDocumentIds: toArray<string>(row.source_document_ids),
        sourceGaps: toArray<string>(row.source_gaps),
        status: row.status,
        locale: row.locale,
        modelUsed: row.model_used ?? undefined,
        approvedAt: row.approved_at ? toIsoString(row.approved_at) : null,
        createdAt: toIsoString(row.created_at),
        updatedAt: toIsoString(row.updated_at),
      });
    }

    const modsRes = await dbQuery<{
      id: string;
      course_id: string;
      title: string;
      description: string;
      objectives: string[] | null;
      bloom_focus: string | null;
      estimated_minutes: number | null;
      order_index: number;
      created_at: Date | string;
      updated_at: Date | string;
    }>(`SELECT * FROM course_modules ORDER BY order_index ASC`);
    for (const row of modsRes.rows) {
      if (this.courses.has(row.course_id)) {
        this.courseModules.set(row.id, {
          id: row.id,
          courseId: row.course_id,
          title: row.title,
          description: row.description,
          objectives: toArray<string>(row.objectives),
          bloomFocus: row.bloom_focus ?? undefined,
          estimatedMinutes: row.estimated_minutes ?? undefined,
          orderIndex: toNumber(row.order_index),
          createdAt: toIsoString(row.created_at),
          updatedAt: toIsoString(row.updated_at),
        });
      }
    }

    const lessonsRes = await dbQuery<{
      id: string;
      module_id: string;
      course_id: string;
      title: string;
      description: string;
      pedagogical_objective: string;
      key_concepts: string[] | null;
      source_references: CourseLessonRecord['sourceReferences'] | null;
      practical_activity: string | null;
      estimated_minutes: number | null;
      order_index: number;
      created_at: Date | string;
      updated_at: Date | string;
    }>(`SELECT * FROM course_lessons ORDER BY order_index ASC`);
    for (const row of lessonsRes.rows) {
      if (this.courses.has(row.course_id) && this.courseModules.has(row.module_id)) {
        this.courseLessons.set(row.id, {
          id: row.id,
          moduleId: row.module_id,
          courseId: row.course_id,
          title: row.title,
          description: row.description,
          pedagogicalObjective: row.pedagogical_objective,
          keyConcepts: toArray<string>(row.key_concepts),
          sourceReferences: toArray(row.source_references),
          practicalActivity: row.practical_activity ?? undefined,
          estimatedMinutes: row.estimated_minutes ?? undefined,
          orderIndex: toNumber(row.order_index),
          createdAt: toIsoString(row.created_at),
          updatedAt: toIsoString(row.updated_at),
        });
      }
    }

    // 14. Active Learning tables (002_active_learning_schema)
    const exRes = await dbQuery<{
      id: string;
      owner_id: string;
      workspace_id: string | null;
      course_id: string | null;
      module_id: string | null;
      lesson_id: string | null;
      source_document_ids: string[] | null;
      origin_type: LearningExerciseRecord['originType'];
      origin_title: string;
      exercise_type: LearningExerciseType;
      title: string;
      description: string;
      difficulty_level: LearningExerciseRecord['difficultyLevel'];
      locale: LearningExerciseRecord['locale'];
      knowledge_focus: LearningExerciseRecord['knowledgeFocus'] | null;
      required_for_completion: boolean;
      status: LearningExerciseRecord['status'];
      model_used: string | null;
      source_gaps: string[] | null;
      source_coverage_warning: string | null;
      validation_summary: LearningExerciseRecord['validationSummary'] | null;
      content_payload: {
        flashcards?: LearningExerciseRecord['flashcards'];
        quizQuestions?: LearningExerciseRecord['quizQuestions'];
      } | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>(`SELECT * FROM learning_exercises`);
    for (const row of exRes.rows) {
      this.learningExercises.set(row.id, {
        id: row.id,
        ownerId: row.owner_id,
        workspaceId: row.workspace_id,
        courseId: row.course_id,
        moduleId: row.module_id,
        lessonId: row.lesson_id,
        sourceDocumentIds: toArray<string>(row.source_document_ids),
        originType: row.origin_type,
        originTitle: row.origin_title,
        exerciseType: row.exercise_type,
        title: row.title,
        description: row.description,
        difficultyLevel: row.difficulty_level,
        locale: row.locale,
        knowledgeFocus: row.knowledge_focus ?? undefined,
        requiredForCompletion: Boolean(row.required_for_completion),
        status: row.status,
        modelUsed: row.model_used ?? undefined,
        sourceGaps: toArray<string>(row.source_gaps),
        sourceCoverageWarning: row.source_coverage_warning ?? undefined,
        validationSummary: row.validation_summary ?? undefined,
        flashcards: row.content_payload?.flashcards,
        quizQuestions: row.content_payload?.quizQuestions,
        createdAt: toIsoString(row.created_at),
        updatedAt: toIsoString(row.updated_at),
      });
    }

    const attRes = await dbQuery<{
      id: string;
      exercise_id: string;
      owner_id: string;
      course_id: string | null;
      module_id: string | null;
      lesson_id: string | null;
      exercise_type: LearningExerciseType;
      attempt_number: number;
      status: LearningExerciseAttemptRecord['status'];
      started_at: Date | string;
      completed_at: Date | string | null;
      duration_seconds: number;
      total_items: number;
      answered_items: number;
      correct_items: number;
      score_percent: number | string;
      needs_review_item_ids: string[] | null;
      quiz_answers: LearningExerciseAttemptRecord['quizAnswers'] | null;
      flashcard_reviews: LearningExerciseAttemptRecord['flashcardReviews'] | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>(`SELECT * FROM learning_exercise_attempts`);
    for (const row of attRes.rows) {
      if (this.learningExercises.has(row.exercise_id)) {
        this.exerciseAttempts.set(row.id, {
          id: row.id,
          exerciseId: row.exercise_id,
          ownerId: row.owner_id,
          courseId: row.course_id,
          moduleId: row.module_id,
          lessonId: row.lesson_id,
          exerciseType: row.exercise_type,
          attemptNumber: toNumber(row.attempt_number, 1),
          status: row.status,
          startedAt: toIsoString(row.started_at),
          completedAt: row.completed_at ? toIsoString(row.completed_at) : null,
          durationSeconds: toNumber(row.duration_seconds, 0),
          totalItems: toNumber(row.total_items, 0),
          answeredItems: toNumber(row.answered_items, 0),
          correctItems: toNumber(row.correct_items, 0),
          scorePercent: toNumber(row.score_percent, 0),
          needsReviewItemIds: toArray<string>(row.needs_review_item_ids),
          quizAnswers: toArray(row.quiz_answers),
          flashcardReviews: toArray(row.flashcard_reviews),
          createdAt: toIsoString(row.created_at),
          updatedAt: toIsoString(row.updated_at),
        });
      }
    }

    const progRes = await dbQuery<{
      id: string;
      owner_id: string;
      course_id: string;
      module_id: string;
      lesson_id: string;
      completed_required_exercise_ids: string[] | null;
      required_exercises_completed: number;
      total_required_exercises: number;
      progress_percent: number | string;
      status: LessonProgressRecord['status'];
      best_quiz_score_percent: number | string | null;
      flashcard_mastery_percent: number | string | null;
      completed_at: Date | string | null;
      updated_at: Date | string;
    }>(`SELECT * FROM lesson_progress`);
    for (const row of progRes.rows) {
      if (this.courses.has(row.course_id) && this.courseLessons.has(row.lesson_id)) {
        this.lessonProgress.set(`${row.owner_id}:${row.lesson_id}`, {
          id: row.id,
          ownerId: row.owner_id,
          courseId: row.course_id,
          moduleId: row.module_id,
          lessonId: row.lesson_id,
          completedRequiredExerciseIds: toArray<string>(row.completed_required_exercise_ids),
          requiredExercisesCompleted: toNumber(row.required_exercises_completed, 0),
          totalRequiredExercises: toNumber(row.total_required_exercises, 0),
          progressPercent: toNumber(row.progress_percent, 0),
          status: row.status,
          bestQuizScorePercent: toNullableNumber(row.best_quiz_score_percent),
          flashcardMasteryPercent: toNullableNumber(row.flashcard_mastery_percent),
          completedAt: row.completed_at ? toIsoString(row.completed_at) : null,
          updatedAt: toIsoString(row.updated_at),
        });
      }
    }

    const telRes = await dbQuery<{
      id: string;
      user_id: string;
      course_id: string | null;
      module_id: string | null;
      lesson_id: string | null;
      exercise_id: string | null;
      event_type: LearningTelemetryEventRecord['eventType'];
      result: string | null;
      duration_ms: number | null;
      timestamp: Date | string;
    }>(`SELECT * FROM learning_telemetry_events ORDER BY timestamp ASC`);
    this.learningTelemetryEvents = telRes.rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      courseId: row.course_id,
      moduleId: row.module_id,
      lessonId: row.lesson_id,
      exerciseId: row.exercise_id,
      eventType: row.event_type,
      result: row.result ?? undefined,
      durationMs: row.duration_ms ?? undefined,
      timestamp: toIsoString(row.timestamp),
    }));

    console.log(
      `[Kudula PostgreSQL] Hidratação concluída: ${this.users.size} utilizadores, ${this.documents.size} documentos, ${chunksRes.rows.length} chunks, ${this.courses.size} cursos.`,
    );
  }

  private persistUser(user: UserProfile): void {
    const resolvedMemberNumber =
      user.memberNumber && user.memberNumber > 0 ? user.memberNumber : this.nextMemberNumber++;
    const resolvedReferralCode = user.referralCode || this.userRepo.generateUniqueReferralCode();
    if (!user.memberNumber || !user.referralCode) {
      const patched: UserProfile = {
        ...user,
        memberNumber: resolvedMemberNumber,
        referralCode: resolvedReferralCode,
      };
      this.users.set(user.id, patched);
      user = patched;
    }

    const derivedOnboarding = computeOnboardingDerivedFields(
      user.profileType ?? 'university',
      user.onboarding,
      user.onboardingCompleted,
      user.onboardingStep,
      user.onboardingData,
    );

    this.enqueueDbWrite(`upsert user ${user.id}`, async () => {
      await dbQuery(
        `INSERT INTO users (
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
         ON CONFLICT (id) DO UPDATE SET
           email = EXCLUDED.email,
           phone = EXCLUDED.phone,
           name = EXCLUDED.name,
           role = EXCLUDED.role,
           profile_type = EXCLUDED.profile_type,
           institution = EXCLUDED.institution,
           course_or_focus = EXCLUDED.course_or_focus,
           avatar_url = EXCLUDED.avatar_url,
           email_avatar_url = EXCLUDED.email_avatar_url,
           preferences = EXCLUDED.preferences,
           safety_profile = EXCLUDED.safety_profile,
           onboarding = EXCLUDED.onboarding,
           onboarding_completed = EXCLUDED.onboarding_completed,
           onboarding_step = EXCLUDED.onboarding_step,
           onboarding_data = EXCLUDED.onboarding_data,
           terms_accepted_at = COALESCE(EXCLUDED.terms_accepted_at, users.terms_accepted_at),
           terms_version = COALESCE(EXCLUDED.terms_version, users.terms_version),
           member_number = COALESCE(users.member_number, EXCLUDED.member_number),
           referral_code = COALESCE(users.referral_code, EXCLUDED.referral_code),
           referred_by = COALESCE(users.referred_by, EXCLUDED.referred_by),
           referrals_count = GREATEST(users.referrals_count, EXCLUDED.referrals_count),
           welcome_card_seen = (users.welcome_card_seen OR EXCLUDED.welcome_card_seen),
           updated_at = NOW()`,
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
          JSON.stringify(user.preferences ?? DEFAULT_USER_PREFERENCES),
          JSON.stringify(user.safetyProfile ?? DEFAULT_SAFETY_PROFILE),
          JSON.stringify(derivedOnboarding.onboarding),
          derivedOnboarding.onboardingCompleted,
          derivedOnboarding.onboardingStep,
          JSON.stringify(derivedOnboarding.onboardingData),
          user.termsAcceptedAt ?? null,
          user.termsVersion ?? null,
          resolvedMemberNumber,
          resolvedReferralCode,
          user.referredBy ?? null,
          Math.max(0, user.referralsCount ?? 0),
          Boolean(user.welcomeCardSeen),
          user.createdAt,
        ],
      );
    });
  }

  private persistWorkspace(ws: WorkspaceContext): void {
    this.enqueueDbWrite(`upsert workspace ${ws.id}`, async () => {
      await dbQuery(
        `INSERT INTO workspaces (
           id, owner_id, name, description, default_studio_tab, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           description = EXCLUDED.description,
           default_studio_tab = EXCLUDED.default_studio_tab,
           updated_at = EXCLUDED.updated_at`,
        [
          ws.id,
          ws.ownerId,
          ws.name,
          ws.description,
          ws.defaultStudioTab,
          ws.createdAt,
          ws.updatedAt,
        ],
      );
    });
  }

  private persistDocument(doc: StoredDocument): void {
    this.enqueueDbWrite(`upsert document ${doc.id}`, async () => {
      await dbQuery(
        `INSERT INTO documents (
           id, owner_id, workspace_id, title, original_filename, format, mime_type,
           size_bytes, discipline, status, progress, page_count, word_count, char_count,
           excerpt, extracted_text, page_texts, reading_progress, sha256_prefix,
           error_message, pipeline, storage_filename, last_opened_at, created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11, $12, $13, $14,
           $15, $16, $17::jsonb, $18, $19,
           $20, $21::jsonb, $22, $23::timestamptz, $24::timestamptz, $25::timestamptz
         )
         ON CONFLICT (id) DO UPDATE SET
           workspace_id = EXCLUDED.workspace_id,
           title = EXCLUDED.title,
           original_filename = EXCLUDED.original_filename,
           format = EXCLUDED.format,
           mime_type = EXCLUDED.mime_type,
           size_bytes = EXCLUDED.size_bytes,
           discipline = EXCLUDED.discipline,
           status = EXCLUDED.status,
           progress = EXCLUDED.progress,
           page_count = EXCLUDED.page_count,
           word_count = EXCLUDED.word_count,
           char_count = EXCLUDED.char_count,
           excerpt = EXCLUDED.excerpt,
           extracted_text = EXCLUDED.extracted_text,
           page_texts = EXCLUDED.page_texts,
           reading_progress = EXCLUDED.reading_progress,
           sha256_prefix = EXCLUDED.sha256_prefix,
           error_message = EXCLUDED.error_message,
           pipeline = EXCLUDED.pipeline,
           storage_filename = EXCLUDED.storage_filename,
           last_opened_at = EXCLUDED.last_opened_at,
           updated_at = EXCLUDED.updated_at`,
        [
          doc.id,
          doc.ownerId,
          doc.workspaceId,
          doc.title,
          doc.originalFilename,
          doc.format,
          doc.mimeType,
          doc.sizeBytes,
          doc.discipline,
          doc.status,
          doc.progress,
          doc.pageCount ?? null,
          doc.wordCount,
          doc.charCount,
          doc.excerpt,
          doc.extractedText,
          doc.pageTexts ? JSON.stringify(doc.pageTexts) : null,
          doc.readingProgress,
          doc.sha256Prefix,
          doc.errorMessage ?? null,
          JSON.stringify(doc.pipeline ?? []),
          doc.storageFilename,
          doc.lastOpenedAt ?? null,
          doc.createdAt,
          doc.updatedAt,
        ],
      );
    });
  }

  private ensureFoundationDefaultUser(persistToDb: boolean): void {
    const defaultId = 'usr_kudula_f0_primary';
    if (!this.users.has(defaultId)) {
      const now = new Date().toISOString();
      const defaultUser = normalizeUser({
        id: defaultId,
        name: 'Visitante Kudula',
        email: 'equipa@nulongi.ao',
        phone: '+244 923 000 000',
        role: 'researcher',
        profileType: 'university',
        institution: 'ISPTEC Luanda · Kudula Core',
        courseOrFocus: 'Engenharia Informática & Economia Quantitativa',
        preferences: { ...DEFAULT_USER_PREFERENCES },
        safetyProfile: { ...DEFAULT_SAFETY_PROFILE },
        onboarding: createDefaultOnboardingState('university', {
          status: 'completed',
          universityCourse: 'Engenharia Informática & Economia Quantitativa',
        }),
        memberNumber: 1,
        referralCode: 'KUDU-0001',
        referredBy: null,
        referralsCount: 0,
        welcomeCardSeen: true,
        createdAt: now,
      });
      this.nextMemberNumber = Math.max(this.nextMemberNumber, 2);
      this.users.set(defaultUser.id, defaultUser);
      if (persistToDb) {
        this.persistUser(defaultUser);
      }
    }

    if (this.workspaceRepo.listByOwner(defaultId).length === 0) {
      const now = new Date().toISOString();
      const mainWorkspace: WorkspaceContext = {
        id: 'ws_kudula_core',
        name: 'Workspace Principal',
        description: 'Espaço de trabalho base para exploração da plataforma Kudula.',
        ownerId: defaultId,
        defaultStudioTab: 'documents',
        createdAt: now,
        updatedAt: now,
      };
      const academicWorkspace: WorkspaceContext = {
        id: 'ws_estudo_superior',
        name: 'Estudo & Investigação',
        description: 'Espaço preparado para fontes académicas e síntese no Estúdio de Aprendizagem.',
        ownerId: defaultId,
        defaultStudioTab: 'analysis',
        createdAt: now,
        updatedAt: now,
      };
      this.workspaces.set(mainWorkspace.id, mainWorkspace);
      this.workspaces.set(academicWorkspace.id, academicWorkspace);
      if (persistToDb) {
        this.persistWorkspace(mainWorkspace);
        this.persistWorkspace(academicWorkspace);
      }
    }
  }

  public readonly userRepo: UserRepository = {
    findById: (id) => this.users.get(id),
    findByEmail: (email) => {
      const normalized = email.trim().toLowerCase();
      for (const user of this.users.values()) {
        if (user.email.toLowerCase() === normalized) return user;
      }
      return undefined;
    },
    findByIdentifier: (identifier) => {
      const trimmed = identifier.trim();
      if (!trimmed) return undefined;
      const byEmail = this.userRepo.findByEmail(trimmed);
      if (byEmail) return byEmail;

      const normalizedInput = normalizePhone(trimmed);
      if (normalizedInput.length < 7) return undefined;
      for (const user of this.users.values()) {
        if (!user.phone) continue;
        const userPhone = normalizePhone(user.phone);
        if (
          userPhone === normalizedInput ||
          userPhone.endsWith(normalizedInput) ||
          normalizedInput.endsWith(userPhone)
        ) {
          return user;
        }
      }
      return undefined;
    },
    findByReferralCode: (code) => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) return undefined;
      for (const user of this.users.values()) {
        if (user.referralCode && user.referralCode.toUpperCase() === normalized) {
          return user;
        }
      }
      return undefined;
    },
    allocateMemberNumber: async () => {
      if (isDatabaseReady()) {
        try {
          const res = await dbQuery<{ num: number | string }>(
            `SELECT nextval('public.kudula_member_number_seq')::int AS num`,
          );
          const seqNum = toNumber(res.rows[0]?.num, 0);
          if (seqNum > 0) {
            this.nextMemberNumber = Math.max(this.nextMemberNumber, seqNum + 1);
            return seqNum;
          }
        } catch (err) {
          console.error(
            '[Kudula PostgreSQL] Falha ao obter nextval(kudula_member_number_seq):',
            err instanceof Error ? err.message : String(err),
          );
        }
      }
      const allocated = this.nextMemberNumber++;
      return allocated;
    },
    generateUniqueReferralCode: () => {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const buildCode = (len: number) => {
        const bytes = crypto.randomBytes(len);
        let suffix = '';
        for (let i = 0; i < len; i += 1) {
          suffix += alphabet[bytes[i] % alphabet.length];
        }
        return `KUDU-${suffix}`;
      };
      for (let attempt = 0; attempt < 16; attempt += 1) {
        const candidate = buildCode(attempt < 10 ? 4 : 6);
        if (!this.userRepo.findByReferralCode(candidate)) {
          return candidate;
        }
      }
      return `KUDU-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    },
    listAll: () => Array.from(this.users.values()),
    upsert: (user) => {
      const normalized = normalizeUser(user);
      if (normalized.memberNumber && normalized.memberNumber >= this.nextMemberNumber) {
        this.nextMemberNumber = normalized.memberNumber + 1;
      }
      this.users.set(normalized.id, normalized);
      this.persistUser(normalized);
      return normalized;
    },
    incrementReferralsCount: (id) => {
      const existing = this.users.get(id);
      if (!existing) return undefined;
      const updated: UserProfile = {
        ...existing,
        referralsCount: Math.max(0, existing.referralsCount ?? 0) + 1,
      };
      this.users.set(id, updated);
      this.enqueueDbWrite(`increment referrals_count ${id}`, async () => {
        await dbQuery(
          `UPDATE users
              SET referrals_count = referrals_count + 1,
                  updated_at = NOW()
            WHERE id = $1`,
          [id],
        );
      });
      return updated;
    },
    markWelcomeCardSeen: (id) => {
      const existing = this.users.get(id);
      if (!existing) return undefined;
      const updated: UserProfile = {
        ...existing,
        welcomeCardSeen: true,
      };
      this.users.set(id, updated);
      this.enqueueDbWrite(`mark welcome_card_seen ${id}`, async () => {
        await dbQuery(
          `UPDATE users
              SET welcome_card_seen = TRUE,
                  updated_at = NOW()
            WHERE id = $1`,
          [id],
        );
      });
      return updated;
    },
    updateRole: (id, role) => {
      const existing = this.users.get(id);
      if (!existing) return undefined;
      const updated: UserProfile = { ...existing, role };
      this.users.set(id, updated);
      this.persistUser(updated);
      return updated;
    },
    updateProfile: (id, patch) => {
      const existing = this.users.get(id);
      if (!existing) return undefined;
      const updated: UserProfile = {
        ...existing,
        name: patch.name !== undefined ? patch.name.trim() : existing.name,
        phone: patch.phone !== undefined ? patch.phone.trim() || undefined : existing.phone,
        profileType: patch.profileType ?? existing.profileType,
        institution:
          patch.institution !== undefined ? patch.institution.trim() : existing.institution,
        courseOrFocus:
          patch.courseOrFocus !== undefined
            ? patch.courseOrFocus.trim() || undefined
            : existing.courseOrFocus,
        safetyProfile: patch.safetyProfile
          ? buildSafetyProfile(existing.safetyProfile, patch.safetyProfile)
          : existing.safetyProfile,
      };
      this.users.set(id, updated);
      this.persistUser(updated);
      return updated;
    },
    updatePreferences: (id, prefs) => {
      const existing = this.users.get(id);
      if (!existing) return undefined;
      const updated: UserProfile = {
        ...existing,
        preferences: { ...DEFAULT_USER_PREFERENCES, ...existing.preferences, ...prefs },
      };
      this.users.set(id, updated);
      this.persistUser(updated);
      return updated;
    },
    updateAvatar: (id, avatarUrl) => {
      const existing = this.users.get(id);
      if (!existing) return undefined;
      const updated: UserProfile = {
        ...existing,
        avatarUrl,
        emailAvatarUrl: computeEmailAvatarUrl(existing.email),
      };
      this.users.set(id, updated);
      this.persistUser(updated);
      return updated;
    },
    updateOnboarding: (id, patch) => {
      const existing = this.users.get(id);
      if (!existing) return undefined;
      const updated = computeUpdatedUserOnboarding(existing, patch);
      this.users.set(id, updated);
      this.persistUser(updated);
      return updated;
    },
  };

  public readonly credentialRepo: CredentialRepository = {
    findByUserId: (userId) => this.credentials.get(userId),
    save: (credential) => {
      this.credentials.set(credential.userId, credential);
      this.enqueueDbWrite(`upsert credential ${credential.userId}`, async () => {
        await dbQuery(
          `INSERT INTO user_credentials (user_id, password_hash, password_history, updated_at)
           VALUES ($1, $2, $3::jsonb, $4::timestamptz)
           ON CONFLICT (user_id) DO UPDATE SET
             password_hash = EXCLUDED.password_hash,
             password_history = EXCLUDED.password_history,
             updated_at = EXCLUDED.updated_at`,
          [
            credential.userId,
            credential.passwordHash,
            JSON.stringify(credential.passwordHistory ?? []),
            credential.updatedAt,
          ],
        );
      });
      return credential;
    },
  };

  public readonly sessionRepo: SessionRepository = {
    create: (userId, rememberDevice = true, signedToken) => {
      const token = signedToken ?? `kd_f1_${crypto.randomBytes(32).toString('hex')}`;
      const sessionId = `ses_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      const now = Date.now();
      const ttlMs = rememberDevice ? 1000 * 60 * 60 * 24 * 7 : 1000 * 60 * 60 * 8;
      const session: StoredSession = {
        sessionId,
        token,
        userId,
        rememberDevice,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + ttlMs).toISOString(),
      };
      this.sessions.set(token, session);
      this.enqueueDbWrite(`insert session ${sessionId}`, async () => {
        await dbQuery(
          `INSERT INTO user_sessions (token, session_id, user_id, remember_device, expires_at, created_at)
           VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz)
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
      });
      return session;
    },
    findByToken: (token) => {
      const session = this.sessions.get(token);
      if (!session) return undefined;
      if (Date.parse(session.expiresAt) < Date.now()) {
        this.sessions.delete(token);
        this.enqueueDbWrite(`delete expired session`, async () => {
          await dbQuery(`DELETE FROM user_sessions WHERE token = $1`, [token]);
        });
        return undefined;
      }
      return session;
    },
    deleteByToken: (token) => {
      const existed = this.sessions.delete(token);
      this.enqueueDbWrite(`delete session`, async () => {
        await dbQuery(`DELETE FROM user_sessions WHERE token = $1`, [token]);
      });
      return existed;
    },
    deleteAllByUser: (userId, exceptToken) => {
      let removed = 0;
      for (const [token, session] of this.sessions.entries()) {
        if (session.userId === userId && token !== exceptToken) {
          this.sessions.delete(token);
          removed++;
        }
      }
      this.enqueueDbWrite(`delete user sessions ${userId}`, async () => {
        if (exceptToken) {
          await dbQuery(`DELETE FROM user_sessions WHERE user_id = $1 AND token <> $2`, [
            userId,
            exceptToken,
          ]);
        } else {
          await dbQuery(`DELETE FROM user_sessions WHERE user_id = $1`, [userId]);
        }
      });
      return removed;
    },
  };

  public readonly recoveryRepo: RecoveryRepository = {
    create: (challenge) => {
      this.recoveryChallenges.set(challenge.id, challenge);
      this.enqueueDbWrite(`upsert recovery ${challenge.id}`, async () => {
        await dbQuery(
          `INSERT INTO recovery_challenges (id, user_id, payload, expires_at, created_at)
           VALUES ($1, $2, $3::jsonb, $4, $5::timestamptz)
           ON CONFLICT (id) DO UPDATE SET
             payload = EXCLUDED.payload,
             expires_at = EXCLUDED.expires_at`,
          [
            challenge.id,
            challenge.userId,
            JSON.stringify(challenge),
            challenge.expiresAt,
            challenge.createdAt,
          ],
        );
      });
      return challenge;
    },
    findById: (id) => this.recoveryChallenges.get(id),
    save: (challenge) => {
      this.recoveryChallenges.set(challenge.id, challenge);
      this.enqueueDbWrite(`save recovery ${challenge.id}`, async () => {
        await dbQuery(
          `INSERT INTO recovery_challenges (id, user_id, payload, expires_at, created_at)
           VALUES ($1, $2, $3::jsonb, $4, $5::timestamptz)
           ON CONFLICT (id) DO UPDATE SET
             payload = EXCLUDED.payload,
             expires_at = EXCLUDED.expires_at`,
          [
            challenge.id,
            challenge.userId,
            JSON.stringify(challenge),
            challenge.expiresAt,
            challenge.createdAt,
          ],
        );
      });
      return challenge;
    },
  };

  public readonly workspaceRepo: WorkspaceRepository = {
    listByOwner: (ownerId) =>
      Array.from(this.workspaces.values())
        .filter((w) => w.ownerId === ownerId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    findById: (id) => this.workspaces.get(id),
    create: ({ ownerId, name, description, defaultStudioTab = 'documents' }) => {
      const now = new Date().toISOString();
      const ws: WorkspaceContext = {
        id: `ws_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
        name: name.trim(),
        description: description.trim(),
        ownerId,
        defaultStudioTab,
        createdAt: now,
        updatedAt: now,
      };
      this.workspaces.set(ws.id, ws);
      this.persistWorkspace(ws);
      return ws;
    },
    update: (id, ownerId, patch) => {
      const existing = this.workspaces.get(id);
      if (!existing || existing.ownerId !== ownerId) return undefined;
      const updated: WorkspaceContext = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      this.workspaces.set(id, updated);
      this.persistWorkspace(updated);
      return updated;
    },
  };

  public readonly documentRepo: DocumentRepository = {
    listByOwner: (ownerId) =>
      Array.from(this.documents.values())
        .filter((d) => d.ownerId === ownerId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    findById: (id) => this.documents.get(id),
    save: (doc) => {
      this.documents.set(doc.id, doc);
      this.persistDocument(doc);
      return doc;
    },
    delete: (id, ownerId) => {
      const existing = this.documents.get(id);
      if (!existing || existing.ownerId !== ownerId) return undefined;
      this.documents.delete(id);
      this.documentChunks.delete(id);
      this.enqueueDbWrite(`delete document ${id}`, async () => {
        await dbQuery(`DELETE FROM documents WHERE id = $1 AND owner_id = $2`, [id, ownerId]);
      });
      return existing;
    },
  };

  public readonly documentChunkRepo: DocumentChunkRepository = {
    listByDocument: (documentId) => {
      const list = this.documentChunks.get(documentId);
      return list ? [...list] : [];
    },

    replaceChunksForDocument: async (documentId, ownerId, chunks) => {
      const publicChunks: DocumentChunk[] = chunks.map(
        ({ embedding: _emb, embeddingModel: _model, ...chunk }) => chunk,
      );
      this.documentChunks.set(documentId, publicChunks);

      if (!isDatabaseReady()) return;

      // Ensure parent document write has flushed before inserting child chunks (FK constraint)
      await this.waitForPendingWrites();

      await withDbTransaction(async (client) => {
        await client.query(
          `DELETE FROM document_chunks WHERE document_id = $1 AND owner_id = $2`,
          [documentId, ownerId],
        );

        for (const chunk of chunks) {
          const vectorLiteral = formatPgVector(chunk.embedding);
          await client.query(
            `INSERT INTO document_chunks (
               id, document_id, owner_id, document_title, chunk_index, page_number,
               section_heading, content, start_offset, end_offset, embedding, embedding_model
             ) VALUES (
               $1, $2, $3, $4, $5, $6,
               $7, $8, $9, $10, $11::vector, $12
             )`,
            [
              chunk.id,
              documentId,
              ownerId,
              chunk.documentTitle,
              chunk.index,
              chunk.pageNumber,
              chunk.sectionHeading,
              chunk.text,
              chunk.startOffset,
              chunk.endOffset,
              vectorLiteral,
              vectorLiteral ? chunk.embeddingModel ?? 'gemini-embedding-2' : null,
            ],
          );
        }
      });
    },

    deleteByDocument: (documentId, ownerId) => {
      this.documentChunks.delete(documentId);
      this.enqueueDbWrite(`delete chunks for ${documentId}`, async () => {
        await dbQuery(
          `DELETE FROM document_chunks WHERE document_id = $1 AND owner_id = $2`,
          [documentId, ownerId],
        );
      });
    },

    hybridSearchChunks: async ({
      ownerId,
      documentIds,
      queryText,
      queryEmbedding,
      activeDocumentId,
      focusedChunkId,
      limit,
    }) => {
      if (!isDatabaseReady() || documentIds.length === 0) return [];

      const safeLimit = Math.min(24, Math.max(1, limit));
      const vectorLiteral = formatPgVector(queryEmbedding);
      const trimmedQuery = queryText.trim().slice(0, 500);
      const ilikeNeedle =
        trimmedQuery.length >= 4
          ? `%${trimmedQuery.slice(0, 90).replace(/[%_\\]/g, '\\$&')}%`
          : '';

      const res = await dbQuery<{
        id: string;
        document_id: string;
        document_title: string;
        chunk_index: number;
        page_number: number;
        section_heading: string;
        content: string;
        start_offset: number;
        end_offset: number;
        vector_score: number;
        lexical_score: number;
        hybrid_score: number;
      }>(
        `WITH scored AS (
           SELECT
             dc.id,
             dc.document_id,
             dc.document_title,
             dc.chunk_index,
             dc.page_number,
             dc.section_heading,
             dc.content,
             dc.start_offset,
             dc.end_offset,
             CASE
               WHEN $3::vector IS NOT NULL AND dc.embedding IS NOT NULL
                 THEN GREATEST(0.0, 1.0 - (dc.embedding <=> $3::vector))
               ELSE 0.0
             END::double precision AS vector_score,
             (
               CASE
                 WHEN length($4::text) > 0 AND websearch_to_tsquery('simple', $4::text) @@ dc.search_vector
                   THEN LEAST(1.0, ts_rank_cd(dc.search_vector, websearch_to_tsquery('simple', $4::text)) * 2.5)
                 ELSE 0.0
               END
               + CASE
                   WHEN length($5::text) > 0 AND (dc.content ILIKE $5::text ESCAPE '\\' OR dc.section_heading ILIKE $5::text ESCAPE '\\')
                     THEN 0.35
                   ELSE 0.0
                 END
             )::double precision AS lexical_score,
             (
               CASE WHEN $6::text IS NOT NULL AND dc.id = $6::text THEN 1.25 ELSE 0.0 END
               + CASE WHEN $7::text IS NOT NULL AND dc.document_id = $7::text THEN 0.05 ELSE 0.0 END
             )::double precision AS context_boost
           FROM document_chunks dc
           WHERE dc.owner_id = $1
             AND dc.document_id = ANY($2::text[])
         )
         SELECT
           id,
           document_id,
           document_title,
           chunk_index,
           page_number,
           section_heading,
           content,
           start_offset,
           end_offset,
           vector_score,
           lexical_score,
           (
             CASE
               WHEN vector_score > 0 AND lexical_score > 0 THEN (vector_score * 0.65) + (LEAST(1.0, lexical_score) * 0.35)
               WHEN vector_score > 0 THEN vector_score * 0.85
               ELSE LEAST(1.0, lexical_score) * 0.80
             END
             + context_boost
           )::double precision AS hybrid_score
         FROM scored
         WHERE vector_score >= 0.28 OR lexical_score > 0.02 OR context_boost >= 1.0
         ORDER BY hybrid_score DESC, chunk_index ASC
         LIMIT $8`,
        [
          ownerId,
          documentIds,
          vectorLiteral,
          trimmedQuery,
          ilikeNeedle,
          focusedChunkId ?? null,
          activeDocumentId ?? null,
          safeLimit,
        ],
      );

      return res.rows.map((row) => ({
        chunk: {
          id: row.id,
          documentId: row.document_id,
          documentTitle: row.document_title,
          index: toNumber(row.chunk_index, 1),
          pageNumber: toNumber(row.page_number, 1),
          sectionHeading: row.section_heading,
          text: row.content,
          startOffset: toNumber(row.start_offset, 0),
          endOffset: toNumber(row.end_offset, 0),
        },
        score: Number(Math.min(0.99, Math.max(0.35, toNumber(row.hybrid_score, 0.35))).toFixed(2)),
        vectorScore: Number(toNumber(row.vector_score, 0).toFixed(4)),
        lexicalScore: Number(toNumber(row.lexical_score, 0).toFixed(4)),
      }));
    },
  };

  public readonly taskRepo: TaskRepository = {
    listByOwner: (ownerId) =>
      Array.from(this.tasks.values())
        .filter((t) => t.ownerId === ownerId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    findById: (id) => this.tasks.get(id),
    save: (task) => {
      this.tasks.set(task.id, task);
      this.enqueueDbWrite(`upsert task ${task.id}`, async () => {
        await dbQuery(
          `INSERT INTO async_tasks (id, owner_id, payload, created_at, updated_at)
           VALUES ($1, $2, $3::jsonb, $4::timestamptz, $5::timestamptz)
           ON CONFLICT (id) DO UPDATE SET
             payload = EXCLUDED.payload,
             updated_at = EXCLUDED.updated_at`,
          [task.id, task.ownerId, JSON.stringify(task), task.createdAt, task.updatedAt],
        );
      });
      return task;
    },
  };

  public readonly studioSessionRepo: StudioSessionRepository = {
    findByWorkspace: (workspaceId, ownerId) => {
      for (const session of this.studioSessions.values()) {
        if (session.workspaceId === workspaceId && session.ownerId === ownerId) {
          return session;
        }
      }
      return undefined;
    },
    listByOwner: (ownerId) =>
      Array.from(this.studioSessions.values())
        .filter((s) => s.ownerId === ownerId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    save: (session) => {
      this.studioSessions.set(session.id, session);
      this.enqueueDbWrite(`upsert studio session ${session.id}`, async () => {
        await dbQuery(
          `INSERT INTO studio_sessions (id, workspace_id, owner_id, payload, created_at, updated_at)
           VALUES ($1, $2, $3, $4::jsonb, $5::timestamptz, $6::timestamptz)
           ON CONFLICT (id) DO UPDATE SET
             payload = EXCLUDED.payload,
             updated_at = EXCLUDED.updated_at`,
          [
            session.id,
            session.workspaceId,
            session.ownerId,
            JSON.stringify(session),
            session.createdAt,
            session.updatedAt,
          ],
        );
      });
      return session;
    },
  };

  public readonly careerProfileRepo: CareerProfileRepository = {
    findByOwner: (ownerId) => this.careerProfiles.get(ownerId),
    save: (profile) => {
      this.careerProfiles.set(profile.ownerId, profile);
      this.enqueueDbWrite(`upsert career profile ${profile.ownerId}`, async () => {
        await dbQuery(
          `INSERT INTO career_profiles (owner_id, payload, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (owner_id) DO UPDATE SET
             payload = EXCLUDED.payload,
             updated_at = NOW()`,
          [profile.ownerId, JSON.stringify(profile)],
        );
      });
      return profile;
    },
  };

  public readonly voiceSessionRepo: VoiceSessionRepository = {
    findById: (id) => this.voiceSessions.get(id),
    listByOwner: (ownerId) =>
      Array.from(this.voiceSessions.values())
        .filter((s) => s.ownerId === ownerId)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    listByWorkspace: (workspaceId, ownerId) =>
      Array.from(this.voiceSessions.values())
        .filter((s) => s.workspaceId === workspaceId && s.ownerId === ownerId)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    save: (record) => {
      this.voiceSessions.set(record.id, record);
      this.enqueueDbWrite(`upsert voice session ${record.id}`, async () => {
        await dbQuery(
          `INSERT INTO voice_sessions (id, owner_id, workspace_id, started_at, payload)
           VALUES ($1, $2, $3, $4::timestamptz, $5::jsonb)
           ON CONFLICT (id) DO UPDATE SET
             payload = EXCLUDED.payload`,
          [
            record.id,
            record.ownerId,
            record.workspaceId,
            record.startedAt,
            JSON.stringify(record),
          ],
        );
      });
      return record;
    },
    getUsageSummaryByOwner: (ownerId) => {
      const records = Array.from(this.voiceSessions.values()).filter((s) => s.ownerId === ownerId);
      const now = new Date();
      const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
      const byMode: Record<KuduVoiceMode, number> = {
        tutor_contextual: 0,
        document_study: 0,
        oral_assessment: 0,
        career_coaching: 0,
        corporate_training: 0,
      };
      let totalSeconds = 0;
      let activeMonthSeconds = 0;
      let lastSessionAt: string | undefined;

      for (const rec of records) {
        const secs = Math.max(0, Math.round(rec.durationSeconds || 0));
        totalSeconds += secs;
        byMode[rec.mode] = (byMode[rec.mode] ?? 0) + secs;
        if (rec.startedAt.startsWith(monthPrefix)) {
          activeMonthSeconds += secs;
        }
        if (!lastSessionAt || rec.startedAt > lastSessionAt) {
          lastSessionAt = rec.startedAt;
        }
      }

      return {
        totalSeconds,
        totalMinutes: Number((totalSeconds / 60).toFixed(1)),
        sessionsCount: records.length,
        activeMonthSeconds,
        activeMonthMinutes: Number((activeMonthSeconds / 60).toFixed(1)),
        lastSessionAt,
        byMode,
      };
    },
  };

  public readonly kuiPrefsRepo: KuiDeclaredPrefsRepository = {
    findByUser: (userId) => this.kuiDeclaredPrefs.get(userId),
    save: (record) => {
      this.kuiDeclaredPrefs.set(record.userId, record);
      this.enqueueDbWrite(`upsert kui_declared_prefs ${record.userId}`, async () => {
        await dbQuery(
          `INSERT INTO kui_declared_prefs (user_id, payload, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             payload = EXCLUDED.payload,
             updated_at = NOW()`,
          [record.userId, JSON.stringify(record)],
        );
      });
      return record;
    },
  };

  public readonly kuiAssessmentRepo: KuiAssessmentRepository = {
    listByUser: (userId) =>
      Array.from(this.kuiAssessments.values())
        .filter((a) => a.userId === userId)
        .sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
    findLatestByUserAndKind: (userId, kind) =>
      Array.from(this.kuiAssessments.values())
        .filter((a) => a.userId === userId && a.kind === kind)
        .sort((a, b) => b.completedAt.localeCompare(a.completedAt))[0],
    save: (record) => {
      this.kuiAssessments.set(record.id, record);
      this.enqueueDbWrite(`upsert kui_assessment ${record.id}`, async () => {
        await dbQuery(
          `INSERT INTO kui_assessments (id, user_id, kind, completed_at, payload)
           VALUES ($1, $2, $3, $4::timestamptz, $5::jsonb)
           ON CONFLICT (id) DO UPDATE SET
             payload = EXCLUDED.payload`,
          [record.id, record.userId, record.kind, record.completedAt, JSON.stringify(record)],
        );
      });
      return record;
    },
  };

  public readonly kuiEventRepo: KuiBehavioralEventRepository = {
    listByUser: (userId) =>
      this.kuiEvents
        .filter((e) => e.userId === userId)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    append: (event) => {
      this.kuiEvents.push(event);
      const userEvents = this.kuiEvents.filter((e) => e.userId === event.userId);
      const dropIds: string[] = [];
      if (userEvents.length > 250) {
        const overflow = userEvents.length - 250;
        const dropSet = new Set(userEvents.slice(0, overflow).map((e) => e.eventId));
        dropIds.push(...dropSet);
        this.kuiEvents = this.kuiEvents.filter((e) => !dropSet.has(e.eventId));
      }
      this.enqueueDbWrite(`append kui_event ${event.eventId}`, async () => {
        await dbQuery(
          `INSERT INTO kui_behavioral_events (event_id, user_id, timestamp, payload)
           VALUES ($1, $2, $3::timestamptz, $4::jsonb)
           ON CONFLICT (event_id) DO NOTHING`,
          [event.eventId, event.userId, event.timestamp, JSON.stringify(event)],
        );
        if (dropIds.length > 0) {
          await dbQuery(
            `DELETE FROM kui_behavioral_events WHERE user_id = $1 AND event_id = ANY($2::text[])`,
            [event.userId, dropIds],
          );
        }
      });
      return event;
    },
    clearByUser: (userId) => {
      const before = this.kuiEvents.length;
      this.kuiEvents = this.kuiEvents.filter((e) => e.userId !== userId);
      const removed = before - this.kuiEvents.length;
      if (removed > 0) {
        this.enqueueDbWrite(`clear kui_events ${userId}`, async () => {
          await dbQuery(`DELETE FROM kui_behavioral_events WHERE user_id = $1`, [userId]);
        });
      }
      return removed;
    },
  };

  public readonly kuiInferenceRepo: KuiInferenceRepository = {
    listByUser: (userId) =>
      Array.from(this.kuiInferences.values())
        .filter((i) => i.userId === userId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    findById: (id) => this.kuiInferences.get(id),
    save: (record) => {
      this.kuiInferences.set(record.id, record);
      this.enqueueDbWrite(`upsert kui_inference ${record.id}`, async () => {
        await dbQuery(
          `INSERT INTO kui_inferences (id, user_id, updated_at, payload)
           VALUES ($1, $2, $3::timestamptz, $4::jsonb)
           ON CONFLICT (id) DO UPDATE SET
             updated_at = EXCLUDED.updated_at,
             payload = EXCLUDED.payload`,
          [record.id, record.userId, record.updatedAt, JSON.stringify(record)],
        );
      });
      return record;
    },
    clearByUser: (userId) => {
      let removed = 0;
      for (const [id, item] of this.kuiInferences.entries()) {
        if (item.userId === userId) {
          this.kuiInferences.delete(id);
          removed++;
        }
      }
      if (removed > 0) {
        this.enqueueDbWrite(`clear kui_inferences ${userId}`, async () => {
          await dbQuery(`DELETE FROM kui_inferences WHERE user_id = $1`, [userId]);
        });
      }
      return removed;
    },
  };

  public readonly kuiConsentRepo: KuiConsentRepository = {
    findByUser: (userId) => this.kuiConsents.get(userId),
    save: (record) => {
      this.kuiConsents.set(record.userId, record);
      this.enqueueDbWrite(`upsert kui_consent ${record.userId}`, async () => {
        await dbQuery(
          `INSERT INTO kui_consents (user_id, payload, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             payload = EXCLUDED.payload,
             updated_at = NOW()`,
          [record.userId, JSON.stringify(record)],
        );
      });
      return record;
    },
  };

  public readonly kuiAuditRepo: KuiAuditLogRepository = {
    listByUser: (userId, limit = 25) =>
      this.kuiAuditLogs
        .filter((l) => l.userId === userId)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, limit),
    append: (entry) => {
      this.kuiAuditLogs.push(entry);
      const userLogs = this.kuiAuditLogs.filter((l) => l.userId === entry.userId);
      const dropIds: string[] = [];
      if (userLogs.length > 100) {
        const overflow = userLogs.length - 100;
        const dropSet = new Set(userLogs.slice(0, overflow).map((l) => l.id));
        dropIds.push(...dropSet);
        this.kuiAuditLogs = this.kuiAuditLogs.filter((l) => !dropSet.has(l.id));
      }
      this.enqueueDbWrite(`append kui_audit ${entry.id}`, async () => {
        await dbQuery(
          `INSERT INTO kui_audit_logs (id, user_id, timestamp, payload)
           VALUES ($1, $2, $3::timestamptz, $4::jsonb)
           ON CONFLICT (id) DO NOTHING`,
          [entry.id, entry.userId, entry.timestamp, JSON.stringify(entry)],
        );
        if (dropIds.length > 0) {
          await dbQuery(
            `DELETE FROM kui_audit_logs WHERE user_id = $1 AND id = ANY($2::text[])`,
            [entry.userId, dropIds],
          );
        }
      });
      return entry;
    },
  };

  public readonly courseRepo: CourseRepository = {
    listByOwner: (ownerId, workspaceId) => {
      const owned = Array.from(this.courses.values())
        .filter((c) => c.ownerId === ownerId)
        .filter((c) => (workspaceId ? c.workspaceId === workspaceId || c.workspaceId === null : true))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

      return owned.map((course) => {
        const modCount = Array.from(this.courseModules.values()).filter(
          (m) => m.courseId === course.id,
        ).length;
        const lessonCount = Array.from(this.courseLessons.values()).filter(
          (l) => l.courseId === course.id,
        ).length;
        return {
          id: course.id,
          ownerId: course.ownerId,
          workspaceId: course.workspaceId,
          title: course.title,
          description: course.description,
          topic: course.topic,
          targetAudience: course.targetAudience,
          difficultyLevel: course.difficultyLevel,
          status: course.status,
          locale: course.locale,
          sourceCount: course.sourceDocumentIds.length,
          moduleCount: modCount,
          lessonCount,
          approvedAt: course.approvedAt ?? null,
          createdAt: course.createdAt,
          updatedAt: course.updatedAt,
        };
      });
    },

    findCourseById: (courseId) => this.courses.get(courseId),

    listModulesByCourse: (courseId) =>
      Array.from(this.courseModules.values())
        .filter((m) => m.courseId === courseId)
        .sort((a, b) => a.orderIndex - b.orderIndex),

    listLessonsByCourse: (courseId) =>
      Array.from(this.courseLessons.values())
        .filter((l) => l.courseId === courseId)
        .sort((a, b) => a.orderIndex - b.orderIndex),

    findDetailById: (courseId) => {
      const course = this.courses.get(courseId);
      if (!course) return undefined;
      const modules = Array.from(this.courseModules.values())
        .filter((m) => m.courseId === courseId)
        .sort((a, b) => a.orderIndex - b.orderIndex);
      const lessons = Array.from(this.courseLessons.values()).filter(
        (l) => l.courseId === courseId,
      );
      const lessonsByModule = new Map<string, CourseLessonRecord[]>();
      for (const lesson of lessons) {
        const bucket = lessonsByModule.get(lesson.moduleId) ?? [];
        bucket.push(lesson);
        lessonsByModule.set(lesson.moduleId, bucket);
      }
      return {
        course,
        modules: modules.map((mod) => ({
          ...mod,
          lessons: (lessonsByModule.get(mod.id) ?? []).sort(
            (a, b) => a.orderIndex - b.orderIndex,
          ),
        })),
      };
    },

    saveHierarchyTransactional: (course, modules, lessons) => {
      // 1. Validate referential integrity before mutating any state (prevents partial/orphan writes)
      const moduleIds = new Set<string>();
      for (const mod of modules) {
        if (mod.courseId !== course.id) {
          throw new Error(
            `Course module "${mod.id}" references wrong courseId "${mod.courseId}" (expected "${course.id}").`,
          );
        }
        if (moduleIds.has(mod.id)) {
          throw new Error(`Duplicate course module id "${mod.id}".`);
        }
        moduleIds.add(mod.id);
      }
      const lessonIds = new Set<string>();
      for (const lesson of lessons) {
        if (lesson.courseId !== course.id) {
          throw new Error(
            `Course lesson "${lesson.id}" references wrong courseId "${lesson.courseId}" (expected "${course.id}").`,
          );
        }
        if (!moduleIds.has(lesson.moduleId)) {
          throw new Error(
            `Orphan course lesson "${lesson.id}" references missing moduleId "${lesson.moduleId}".`,
          );
        }
        if (lessonIds.has(lesson.id)) {
          throw new Error(`Duplicate course lesson id "${lesson.id}".`);
        }
        lessonIds.add(lesson.id);
      }

      // 2. Capture rollback snapshot of existing records for this course
      const prevCourse = this.courses.get(course.id);
      const prevModules = Array.from(this.courseModules.values()).filter(
        (m) => m.courseId === course.id,
      );
      const prevLessons = Array.from(this.courseLessons.values()).filter(
        (l) => l.courseId === course.id,
      );

      try {
        // 3. Replace in-memory normalized hierarchy cleanly
        for (const oldMod of prevModules) {
          this.courseModules.delete(oldMod.id);
        }
        for (const oldLesson of prevLessons) {
          this.courseLessons.delete(oldLesson.id);
        }

        this.courses.set(course.id, course);
        for (const mod of modules) {
          this.courseModules.set(mod.id, mod);
        }
        for (const lesson of lessons) {
          this.courseLessons.set(lesson.id, lesson);
        }

        // 4. Atomic PostgreSQL transaction preserving existing exercises/progress for unchanged IDs
        const keepModuleIds = modules.map((m) => m.id);
        const keepLessonIds = lessons.map((l) => l.id);
        this.enqueueDbWrite(`saveHierarchyTransactional course ${course.id}`, async () => {
          await withDbTransaction(async (client) => {
            await client.query(
              `INSERT INTO courses (
                 id, owner_id, workspace_id, title, description, topic, target_audience,
                 difficulty_level, learning_objectives, source_document_ids, source_gaps,
                 status, locale, model_used, approved_at, created_at, updated_at
               ) VALUES (
                 $1, $2, $3, $4, $5, $6, $7,
                 $8, $9::jsonb, $10::jsonb, $11::jsonb,
                 $12, $13, $14, $15::timestamptz, $16::timestamptz, $17::timestamptz
               )
               ON CONFLICT (id) DO UPDATE SET
                 workspace_id = EXCLUDED.workspace_id,
                 title = EXCLUDED.title,
                 description = EXCLUDED.description,
                 topic = EXCLUDED.topic,
                 target_audience = EXCLUDED.target_audience,
                 difficulty_level = EXCLUDED.difficulty_level,
                 learning_objectives = EXCLUDED.learning_objectives,
                 source_document_ids = EXCLUDED.source_document_ids,
                 source_gaps = EXCLUDED.source_gaps,
                 status = EXCLUDED.status,
                 locale = EXCLUDED.locale,
                 model_used = EXCLUDED.model_used,
                 approved_at = EXCLUDED.approved_at,
                 updated_at = EXCLUDED.updated_at`,
              [
                course.id,
                course.ownerId,
                course.workspaceId ?? null,
                course.title,
                course.description,
                course.topic,
                course.targetAudience,
                course.difficultyLevel,
                JSON.stringify(course.learningObjectives ?? []),
                JSON.stringify(course.sourceDocumentIds ?? []),
                JSON.stringify(course.sourceGaps ?? []),
                course.status,
                course.locale,
                course.modelUsed ?? null,
                course.approvedAt ?? null,
                course.createdAt,
                course.updatedAt,
              ],
            );

            // Delete removed lessons/modules first (avoids UNIQUE(order_index) collisions during reorders)
            if (keepLessonIds.length > 0) {
              await client.query(
                `DELETE FROM course_lessons WHERE course_id = $1 AND NOT (id = ANY($2::text[]))`,
                [course.id, keepLessonIds],
              );
            } else {
              await client.query(`DELETE FROM course_lessons WHERE course_id = $1`, [course.id]);
            }

            if (keepModuleIds.length > 0) {
              await client.query(
                `DELETE FROM course_modules WHERE course_id = $1 AND NOT (id = ANY($2::text[]))`,
                [course.id, keepModuleIds],
              );
            } else {
              await client.query(`DELETE FROM course_modules WHERE course_id = $1`, [course.id]);
            }

            // Shift existing order_index temporarily to avoid UNIQUE conflicts during reordering
            await client.query(
              `UPDATE course_modules SET order_index = order_index + 10000 WHERE course_id = $1`,
              [course.id],
            );
            await client.query(
              `UPDATE course_lessons SET order_index = order_index + 10000 WHERE course_id = $1`,
              [course.id],
            );

            for (const mod of modules) {
              await client.query(
                `INSERT INTO course_modules (
                   id, course_id, title, description, objectives, bloom_focus,
                   estimated_minutes, order_index, created_at, updated_at
                 ) VALUES (
                   $1, $2, $3, $4, $5::jsonb, $6,
                   $7, $8, $9::timestamptz, $10::timestamptz
                 )
                 ON CONFLICT (id) DO UPDATE SET
                   title = EXCLUDED.title,
                   description = EXCLUDED.description,
                   objectives = EXCLUDED.objectives,
                   bloom_focus = EXCLUDED.bloom_focus,
                   estimated_minutes = EXCLUDED.estimated_minutes,
                   order_index = EXCLUDED.order_index,
                   updated_at = EXCLUDED.updated_at`,
                [
                  mod.id,
                  mod.courseId,
                  mod.title,
                  mod.description,
                  JSON.stringify(mod.objectives ?? []),
                  mod.bloomFocus ?? null,
                  mod.estimatedMinutes ?? null,
                  mod.orderIndex,
                  mod.createdAt,
                  mod.updatedAt,
                ],
              );
            }

            for (const lesson of lessons) {
              await client.query(
                `INSERT INTO course_lessons (
                   id, module_id, course_id, title, description, pedagogical_objective,
                   key_concepts, source_references, practical_activity, estimated_minutes,
                   order_index, created_at, updated_at
                 ) VALUES (
                   $1, $2, $3, $4, $5, $6,
                   $7::jsonb, $8::jsonb, $9, $10,
                   $11, $12::timestamptz, $13::timestamptz
                 )
                 ON CONFLICT (id) DO UPDATE SET
                   module_id = EXCLUDED.module_id,
                   title = EXCLUDED.title,
                   description = EXCLUDED.description,
                   pedagogical_objective = EXCLUDED.pedagogical_objective,
                   key_concepts = EXCLUDED.key_concepts,
                   source_references = EXCLUDED.source_references,
                   practical_activity = EXCLUDED.practical_activity,
                   estimated_minutes = EXCLUDED.estimated_minutes,
                   order_index = EXCLUDED.order_index,
                   updated_at = EXCLUDED.updated_at`,
                [
                  lesson.id,
                  lesson.moduleId,
                  lesson.courseId,
                  lesson.title,
                  lesson.description,
                  lesson.pedagogicalObjective,
                  JSON.stringify(lesson.keyConcepts ?? []),
                  JSON.stringify(lesson.sourceReferences ?? []),
                  lesson.practicalActivity ?? null,
                  lesson.estimatedMinutes ?? null,
                  lesson.orderIndex,
                  lesson.createdAt,
                  lesson.updatedAt,
                ],
              );
            }
          });
        });

        const detail = this.courseRepo.findDetailById(course.id);
        if (!detail) {
          throw new Error('Failed to reload persisted course hierarchy.');
        }
        return detail;
      } catch (err) {
        // 5. Rollback memory state cleanly on any failure
        for (const mod of modules) this.courseModules.delete(mod.id);
        for (const lesson of lessons) this.courseLessons.delete(lesson.id);
        if (prevCourse) {
          this.courses.set(prevCourse.id, prevCourse);
        } else {
          this.courses.delete(course.id);
        }
        for (const oldMod of prevModules) this.courseModules.set(oldMod.id, oldMod);
        for (const oldLesson of prevLessons) this.courseLessons.set(oldLesson.id, oldLesson);
        throw err;
      }
    },

    deleteCourseCascade: (courseId, ownerId) => {
      const existing = this.courses.get(courseId);
      if (!existing || existing.ownerId !== ownerId) return undefined;
      this.courses.delete(courseId);
      for (const [id, mod] of this.courseModules.entries()) {
        if (mod.courseId === courseId) this.courseModules.delete(id);
      }
      for (const [id, lesson] of this.courseLessons.entries()) {
        if (lesson.courseId === courseId) this.courseLessons.delete(id);
      }
      for (const [id, ex] of this.learningExercises.entries()) {
        if (ex.courseId === courseId) this.learningExercises.delete(id);
      }
      for (const [id, att] of this.exerciseAttempts.entries()) {
        if (att.courseId === courseId) this.exerciseAttempts.delete(id);
      }
      for (const [key, prog] of this.lessonProgress.entries()) {
        if (prog.courseId === courseId) this.lessonProgress.delete(key);
      }
      this.enqueueDbWrite(`delete course cascade ${courseId}`, async () => {
        await dbQuery(`DELETE FROM courses WHERE id = $1 AND owner_id = $2`, [courseId, ownerId]);
      });
      return existing;
    },
  };

  public readonly learningExerciseRepo: LearningExerciseRepository = {
    listByOwner: (ownerId, filters) =>
      Array.from(this.learningExercises.values())
        .filter((ex) => ex.ownerId === ownerId && ex.status !== 'archived')
        .filter((ex) =>
          filters?.workspaceId ? ex.workspaceId === filters.workspaceId || ex.workspaceId === null : true,
        )
        .filter((ex) => (filters?.courseId ? ex.courseId === filters.courseId : true))
        .filter((ex) => (filters?.moduleId ? ex.moduleId === filters.moduleId : true))
        .filter((ex) => (filters?.lessonId ? ex.lessonId === filters.lessonId : true))
        .filter((ex) => (filters?.exerciseType ? ex.exerciseType === filters.exerciseType : true))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    findById: (exerciseId) => this.learningExercises.get(exerciseId),
    save: (exercise) => {
      this.learningExercises.set(exercise.id, exercise);
      this.enqueueDbWrite(`upsert learning_exercise ${exercise.id}`, async () => {
        await dbQuery(
          `INSERT INTO learning_exercises (
             id, owner_id, workspace_id, course_id, module_id, lesson_id,
             source_document_ids, origin_type, origin_title, exercise_type,
             title, description, difficulty_level, locale, knowledge_focus,
             required_for_completion, status, model_used, source_gaps,
             source_coverage_warning, validation_summary, content_payload,
             created_at, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7::jsonb, $8, $9, $10,
             $11, $12, $13, $14, $15,
             $16, $17, $18, $19::jsonb,
             $20, $21::jsonb, $22::jsonb,
             $23::timestamptz, $24::timestamptz
           )
           ON CONFLICT (id) DO UPDATE SET
             title = EXCLUDED.title,
             description = EXCLUDED.description,
             difficulty_level = EXCLUDED.difficulty_level,
             knowledge_focus = EXCLUDED.knowledge_focus,
             required_for_completion = EXCLUDED.required_for_completion,
             status = EXCLUDED.status,
             model_used = EXCLUDED.model_used,
             source_gaps = EXCLUDED.source_gaps,
             source_coverage_warning = EXCLUDED.source_coverage_warning,
             validation_summary = EXCLUDED.validation_summary,
             content_payload = EXCLUDED.content_payload,
             updated_at = EXCLUDED.updated_at`,
          [
            exercise.id,
            exercise.ownerId,
            exercise.workspaceId ?? null,
            exercise.courseId ?? null,
            exercise.moduleId ?? null,
            exercise.lessonId ?? null,
            JSON.stringify(exercise.sourceDocumentIds ?? []),
            exercise.originType,
            exercise.originTitle,
            exercise.exerciseType,
            exercise.title,
            exercise.description,
            exercise.difficultyLevel,
            exercise.locale,
            exercise.knowledgeFocus ?? null,
            Boolean(exercise.requiredForCompletion),
            exercise.status,
            exercise.modelUsed ?? null,
            JSON.stringify(exercise.sourceGaps ?? []),
            exercise.sourceCoverageWarning ?? null,
            exercise.validationSummary ? JSON.stringify(exercise.validationSummary) : null,
            JSON.stringify({
              flashcards: exercise.flashcards,
              quizQuestions: exercise.quizQuestions,
            }),
            exercise.createdAt,
            exercise.updatedAt,
          ],
        );
      });
      return exercise;
    },
    deleteCascade: (exerciseId, ownerId) => {
      const existing = this.learningExercises.get(exerciseId);
      if (!existing || existing.ownerId !== ownerId) return undefined;
      this.learningExercises.delete(exerciseId);
      for (const [id, att] of this.exerciseAttempts.entries()) {
        if (att.exerciseId === exerciseId) this.exerciseAttempts.delete(id);
      }
      this.enqueueDbWrite(`delete learning_exercise ${exerciseId}`, async () => {
        await dbQuery(`DELETE FROM learning_exercises WHERE id = $1 AND owner_id = $2`, [
          exerciseId,
          ownerId,
        ]);
      });
      return existing;
    },
  };

  public readonly exerciseAttemptRepo: ExerciseAttemptRepository = {
    listByExercise: (exerciseId, ownerId) =>
      Array.from(this.exerciseAttempts.values())
        .filter((a) => a.exerciseId === exerciseId && a.ownerId === ownerId)
        .sort((a, b) => b.attemptNumber - a.attemptNumber),
    listByLesson: (lessonId, ownerId) =>
      Array.from(this.exerciseAttempts.values())
        .filter((a) => a.lessonId === lessonId && a.ownerId === ownerId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    findById: (attemptId) => this.exerciseAttempts.get(attemptId),
    findActiveInProgress: (exerciseId, ownerId) =>
      Array.from(this.exerciseAttempts.values())
        .filter((a) => a.exerciseId === exerciseId && a.ownerId === ownerId && a.status === 'in_progress')
        .sort((a, b) => b.attemptNumber - a.attemptNumber)[0],
    save: (attempt) => {
      this.exerciseAttempts.set(attempt.id, attempt);
      this.enqueueDbWrite(`upsert exercise_attempt ${attempt.id}`, async () => {
        await dbQuery(
          `INSERT INTO learning_exercise_attempts (
             id, exercise_id, owner_id, course_id, module_id, lesson_id,
             exercise_type, attempt_number, status, started_at, completed_at,
             duration_seconds, total_items, answered_items, correct_items,
             score_percent, needs_review_item_ids, quiz_answers, flashcard_reviews,
             created_at, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10::timestamptz, $11::timestamptz,
             $12, $13, $14, $15,
             $16, $17::jsonb, $18::jsonb, $19::jsonb,
             $20::timestamptz, $21::timestamptz
           )
           ON CONFLICT (id) DO UPDATE SET
             status = EXCLUDED.status,
             completed_at = EXCLUDED.completed_at,
             duration_seconds = EXCLUDED.duration_seconds,
             total_items = EXCLUDED.total_items,
             answered_items = EXCLUDED.answered_items,
             correct_items = EXCLUDED.correct_items,
             score_percent = EXCLUDED.score_percent,
             needs_review_item_ids = EXCLUDED.needs_review_item_ids,
             quiz_answers = EXCLUDED.quiz_answers,
             flashcard_reviews = EXCLUDED.flashcard_reviews,
             updated_at = EXCLUDED.updated_at`,
          [
            attempt.id,
            attempt.exerciseId,
            attempt.ownerId,
            attempt.courseId ?? null,
            attempt.moduleId ?? null,
            attempt.lessonId ?? null,
            attempt.exerciseType,
            attempt.attemptNumber,
            attempt.status,
            attempt.startedAt,
            attempt.completedAt ?? null,
            attempt.durationSeconds,
            attempt.totalItems,
            attempt.answeredItems,
            attempt.correctItems,
            attempt.scorePercent,
            JSON.stringify(attempt.needsReviewItemIds ?? []),
            JSON.stringify(attempt.quizAnswers ?? []),
            JSON.stringify(attempt.flashcardReviews ?? []),
            attempt.createdAt,
            attempt.updatedAt,
          ],
        );
      });
      return attempt;
    },
  };

  public readonly lessonProgressRepo: LessonProgressRepository = {
    findByOwnerAndLesson: (ownerId, lessonId) =>
      this.lessonProgress.get(`${ownerId}:${lessonId}`),
    listByOwnerAndCourse: (ownerId, courseId) =>
      Array.from(this.lessonProgress.values())
        .filter((p) => p.ownerId === ownerId && p.courseId === courseId)
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)),
    save: (record) => {
      this.lessonProgress.set(`${record.ownerId}:${record.lessonId}`, record);
      this.enqueueDbWrite(`upsert lesson_progress ${record.id}`, async () => {
        await dbQuery(
          `INSERT INTO lesson_progress (
             id, owner_id, course_id, module_id, lesson_id,
             completed_required_exercise_ids, required_exercises_completed,
             total_required_exercises, progress_percent, status,
             best_quiz_score_percent, flashcard_mastery_percent, completed_at, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6::jsonb, $7,
             $8, $9, $10,
             $11, $12, $13::timestamptz, $14::timestamptz
           )
           ON CONFLICT (owner_id, lesson_id) DO UPDATE SET
             completed_required_exercise_ids = EXCLUDED.completed_required_exercise_ids,
             required_exercises_completed = EXCLUDED.required_exercises_completed,
             total_required_exercises = EXCLUDED.total_required_exercises,
             progress_percent = EXCLUDED.progress_percent,
             status = EXCLUDED.status,
             best_quiz_score_percent = EXCLUDED.best_quiz_score_percent,
             flashcard_mastery_percent = EXCLUDED.flashcard_mastery_percent,
             completed_at = EXCLUDED.completed_at,
             updated_at = EXCLUDED.updated_at`,
          [
            record.id,
            record.ownerId,
            record.courseId,
            record.moduleId,
            record.lessonId,
            JSON.stringify(record.completedRequiredExerciseIds ?? []),
            record.requiredExercisesCompleted,
            record.totalRequiredExercises,
            record.progressPercent,
            record.status,
            record.bestQuizScorePercent ?? null,
            record.flashcardMasteryPercent ?? null,
            record.completedAt ?? null,
            record.updatedAt,
          ],
        );
      });
      return record;
    },
  };

  public readonly learningTelemetryRepo: LearningTelemetryRepository = {
    listByUser: (userId, filters) => {
      const limit = filters?.limit ?? 100;
      return this.learningTelemetryEvents
        .filter((e) => e.userId === userId)
        .filter((e) => (filters?.exerciseId ? e.exerciseId === filters.exerciseId : true))
        .filter((e) => (filters?.lessonId ? e.lessonId === filters.lessonId : true))
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, limit);
    },
    append: (event) => {
      this.learningTelemetryEvents.push(event);
      const userEvents = this.learningTelemetryEvents.filter((e) => e.userId === event.userId);
      const dropIds: string[] = [];
      if (userEvents.length > 1000) {
        const overflow = userEvents.length - 1000;
        const dropSet = new Set(userEvents.slice(0, overflow).map((e) => e.id));
        dropIds.push(...dropSet);
        this.learningTelemetryEvents = this.learningTelemetryEvents.filter((e) => !dropSet.has(e.id));
      }
      this.enqueueDbWrite(`append learning_telemetry ${event.id}`, async () => {
        await dbQuery(
          `INSERT INTO learning_telemetry_events (
             id, user_id, course_id, module_id, lesson_id, exercise_id,
             event_type, result, duration_ms, timestamp
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10::timestamptz
           )
           ON CONFLICT (id) DO NOTHING`,
          [
            event.id,
            event.userId,
            event.courseId ?? null,
            event.moduleId ?? null,
            event.lessonId ?? null,
            event.exerciseId ?? null,
            event.eventType,
            event.result ?? null,
            event.durationMs ?? null,
            event.timestamp,
          ],
        );
        if (dropIds.length > 0) {
          await dbQuery(
            `DELETE FROM learning_telemetry_events WHERE user_id = $1 AND id = ANY($2::text[])`,
            [event.userId, dropIds],
          );
        }
      });
      return event;
    },
  };

  /**
   * Right to Erasure (Lei n.º 22/11 APD Angola / RGPD Art. 17 / LGPD Art. 18):
   * Atomically removes all user-owned data from PostgreSQL and the server read cache.
   */
  public async purgeUserAccount(userId: string): Promise<{ deletedDocuments: number }> {
    // Wait for any queued async writes so we don't race against an earlier upsert
    await this.waitForPendingWrites();

    const userDocIds: string[] = [];
    for (const [docId, doc] of this.documents.entries()) {
      if (doc.ownerId === userId) {
        userDocIds.push(docId);
      }
    }

    const userCourseIds = new Set<string>();
    for (const [courseId, course] of this.courses.entries()) {
      if (course.ownerId === userId) {
        userCourseIds.add(courseId);
      }
    }

    // 1. Purge PostgreSQL atomically first (if connected)
    if (isDatabaseReady()) {
      await withDbTransaction(async (client) => {
        // Guard optional institutional tables (`missions.created_by` has ON DELETE RESTRICT)
        await client.query('SAVEPOINT sp_purge_institutional');
        try {
          await client.query(`DELETE FROM missions WHERE created_by = $1`, [userId]);
          await client.query(`DELETE FROM organization_members WHERE user_id = $1`, [userId]);
          await client.query('RELEASE SAVEPOINT sp_purge_institutional');
        } catch {
          await client.query('ROLLBACK TO SAVEPOINT sp_purge_institutional');
        }
        // Tables without FK ON DELETE CASCADE to users(id)
        await client.query(`DELETE FROM learning_telemetry_events WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM lesson_progress WHERE owner_id = $1`, [userId]);
        await client.query(`DELETE FROM learning_exercise_attempts WHERE owner_id = $1`, [userId]);
        await client.query(`DELETE FROM learning_exercises WHERE owner_id = $1`, [userId]);
        await client.query(`DELETE FROM courses WHERE owner_id = $1`, [userId]);
        // Deleting the user row cascades to user_credentials, user_sessions, recovery_challenges,
        // workspaces, documents, document_chunks, async_tasks, studio_sessions, career_profiles,
        // voice_sessions, and all kui_* tables.
        await client.query(`DELETE FROM users WHERE id = $1`, [userId]);
      });
    }

    // 2. Purge all in-memory read-cache structures for this userId
    this.users.delete(userId);
    this.credentials.delete(userId);
    for (const [token, session] of this.sessions.entries()) {
      if (session.userId === userId) this.sessions.delete(token);
    }
    for (const [id, challenge] of this.recoveryChallenges.entries()) {
      if (challenge.userId === userId) this.recoveryChallenges.delete(id);
    }
    for (const [id, ws] of this.workspaces.entries()) {
      if (ws.ownerId === userId) this.workspaces.delete(id);
    }
    for (const docId of userDocIds) {
      this.documents.delete(docId);
      this.documentChunks.delete(docId);
    }
    for (const [id, task] of this.tasks.entries()) {
      if (task.ownerId === userId) this.tasks.delete(id);
    }
    for (const [id, studio] of this.studioSessions.entries()) {
      if (studio.ownerId === userId) this.studioSessions.delete(id);
    }
    this.careerProfiles.delete(userId);
    for (const [id, voice] of this.voiceSessions.entries()) {
      if (voice.ownerId === userId) this.voiceSessions.delete(id);
    }
    this.kuiDeclaredPrefs.delete(userId);
    for (const [id, assessment] of this.kuiAssessments.entries()) {
      if (assessment.userId === userId) this.kuiAssessments.delete(id);
    }
    this.kuiEvents = this.kuiEvents.filter((e) => e.userId !== userId);
    for (const [id, inf] of this.kuiInferences.entries()) {
      if (inf.userId === userId) this.kuiInferences.delete(id);
    }
    this.kuiConsents.delete(userId);
    this.kuiAuditLogs = this.kuiAuditLogs.filter((entry) => entry.userId !== userId);

    for (const courseId of userCourseIds) {
      this.courses.delete(courseId);
    }
    for (const [id, mod] of this.courseModules.entries()) {
      if (userCourseIds.has(mod.courseId)) this.courseModules.delete(id);
    }
    for (const [id, lesson] of this.courseLessons.entries()) {
      if (userCourseIds.has(lesson.courseId)) this.courseLessons.delete(id);
    }
    for (const [id, ex] of this.learningExercises.entries()) {
      if (ex.ownerId === userId) this.learningExercises.delete(id);
    }
    for (const [id, att] of this.exerciseAttempts.entries()) {
      if (att.ownerId === userId) this.exerciseAttempts.delete(id);
    }
    for (const [key, lp] of this.lessonProgress.entries()) {
      if (lp.ownerId === userId) this.lessonProgress.delete(key);
    }
    this.learningTelemetryEvents = this.learningTelemetryEvents.filter((e) => e.userId !== userId);

    return { deletedDocuments: userDocIds.length };
  }
}

export const foundationStore = new PostgresFoundationStore();
