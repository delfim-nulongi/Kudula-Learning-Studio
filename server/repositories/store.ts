/**
 * Kudula F1 Persistence Abstraction Layer
 * Clean repository interfaces backed by a structured server-side JSON store
 * (storing ONLY salted scrypt password hashes, never plaintext credentials),
 * cleanly swappable to PostgreSQL (Cloud SQL) or Firestore without changing services.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AccountProfileType,
  AsyncTask,
  CareerFoundationProfile,
  CourseDetail,
  CourseLessonRecord,
  CourseModuleRecord,
  CourseRecord,
  CourseSummary,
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

export interface StoredDocument extends LibraryDocument {
  /** Safe server-generated filename inside .kudula-data/uploads/ */
  storageFilename: string;
}

export interface UserRepository {
  findById(id: string): UserProfile | undefined;
  findByEmail(email: string): UserProfile | undefined;
  findByIdentifier(identifier: string): UserProfile | undefined;
  upsert(user: UserProfile): UserProfile;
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
  create(userId: string, rememberDevice?: boolean): StoredSession;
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

interface PersistedSnapshot {
  users: UserProfile[];
  credentials: StoredCredential[];
  workspaces: WorkspaceContext[];
  documents: StoredDocument[];
  studioSessions?: StudioSession[];
  careerProfiles?: CareerFoundationProfile[];
  voiceSessions?: KuduVoiceSessionRecord[];
  kuiDeclaredPrefs?: StoredKuiDeclaredPreferences[];
  kuiAssessments?: KuiAssessmentRecord[];
  kuiEvents?: KuiBehavioralEvent[];
  kuiInferences?: KuiInferredHypothesis[];
  kuiConsents?: KuiConsentRecord[];
  kuiAuditLogs?: KuiProfileUpdateLogEntry[];
  // Sprint S9 normalized course tables
  courses?: CourseRecord[];
  course_modules?: CourseModuleRecord[];
  course_lessons?: CourseLessonRecord[];
  // Sprint S10 normalized active learning tables
  learning_exercises?: LearningExerciseRecord[];
  learning_exercise_attempts?: LearningExerciseAttemptRecord[];
  lesson_progress?: LessonProgressRecord[];
  learning_telemetry_events?: LearningTelemetryEventRecord[];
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
  return {
    ...user,
    avatarUrl: user.avatarUrl ?? null,
    emailAvatarUrl: computeEmailAvatarUrl(user.email),
    preferences: {
      ...DEFAULT_USER_PREFERENCES,
      ...(user.preferences ?? {}),
    },
    safetyProfile: buildSafetyProfile(existingSafety),
    onboarding: createDefaultOnboardingState(
      user.profileType ?? 'university',
      existingOnboarding ?? { status: 'completed', currentStep: 1 },
    ),
  };
}

class LocalFoundationStore {
  private users = new Map<string, UserProfile>();
  private credentials = new Map<string, StoredCredential>();
  private sessions = new Map<string, StoredSession>();
  private recoveryChallenges = new Map<string, StoredRecoveryChallenge>();
  private workspaces = new Map<string, WorkspaceContext>();
  private documents = new Map<string, StoredDocument>();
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

  private readonly dataDir = path.resolve(process.cwd(), '.kudula-data');
  private readonly snapshotPath = path.join(this.dataDir, 'store.json');

  constructor() {
    this.loadFromDisk();
    this.ensureFoundationDefaultUser();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.snapshotPath)) return;
      const raw = fs.readFileSync(this.snapshotPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedSnapshot>;
      for (const user of parsed.users ?? []) {
        this.users.set(user.id, normalizeUser(user));
      }
      for (const cred of parsed.credentials ?? []) {
        this.credentials.set(cred.userId, cred);
      }
      for (const ws of parsed.workspaces ?? []) {
        this.workspaces.set(ws.id, ws);
      }
      for (const doc of parsed.documents ?? []) {
        this.documents.set(doc.id, doc);
      }
      for (const session of parsed.studioSessions ?? []) {
        this.studioSessions.set(session.id, session);
      }
      for (const career of parsed.careerProfiles ?? []) {
        this.careerProfiles.set(career.ownerId, career);
      }
      for (const voiceSession of parsed.voiceSessions ?? []) {
        this.voiceSessions.set(voiceSession.id, voiceSession);
      }
      for (const pref of parsed.kuiDeclaredPrefs ?? []) {
        this.kuiDeclaredPrefs.set(pref.userId, pref);
      }
      for (const assessment of parsed.kuiAssessments ?? []) {
        this.kuiAssessments.set(assessment.id, assessment);
      }
      this.kuiEvents = Array.isArray(parsed.kuiEvents) ? parsed.kuiEvents : [];
      for (const inference of parsed.kuiInferences ?? []) {
        this.kuiInferences.set(inference.id, inference);
      }
      for (const consent of parsed.kuiConsents ?? []) {
        this.kuiConsents.set(consent.userId, consent);
      }
      this.kuiAuditLogs = Array.isArray(parsed.kuiAuditLogs) ? parsed.kuiAuditLogs : [];
      for (const course of parsed.courses ?? []) {
        this.courses.set(course.id, course);
      }
      for (const mod of parsed.course_modules ?? []) {
        if (this.courses.has(mod.courseId)) {
          this.courseModules.set(mod.id, mod);
        }
      }
      for (const lesson of parsed.course_lessons ?? []) {
        if (this.courses.has(lesson.courseId) && this.courseModules.has(lesson.moduleId)) {
          this.courseLessons.set(lesson.id, lesson);
        }
      }
      for (const ex of parsed.learning_exercises ?? []) {
        this.learningExercises.set(ex.id, ex);
      }
      for (const att of parsed.learning_exercise_attempts ?? []) {
        if (this.learningExercises.has(att.exerciseId)) {
          this.exerciseAttempts.set(att.id, att);
        }
      }
      for (const prog of parsed.lesson_progress ?? []) {
        if (this.courses.has(prog.courseId) && this.courseLessons.has(prog.lessonId)) {
          this.lessonProgress.set(`${prog.ownerId}:${prog.lessonId}`, prog);
        }
      }
      this.learningTelemetryEvents = Array.isArray(parsed.learning_telemetry_events)
        ? parsed.learning_telemetry_events
        : [];
    } catch {
      // Fall back to fresh store if snapshot file is unreadable
    }
  }

  private persistToDisk(): void {
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const snapshot: PersistedSnapshot = {
        users: Array.from(this.users.values()),
        credentials: Array.from(this.credentials.values()),
        workspaces: Array.from(this.workspaces.values()),
        documents: Array.from(this.documents.values()),
        studioSessions: Array.from(this.studioSessions.values()),
        careerProfiles: Array.from(this.careerProfiles.values()),
        voiceSessions: Array.from(this.voiceSessions.values()),
        kuiDeclaredPrefs: Array.from(this.kuiDeclaredPrefs.values()),
        kuiAssessments: Array.from(this.kuiAssessments.values()),
        kuiEvents: this.kuiEvents,
        kuiInferences: Array.from(this.kuiInferences.values()),
        kuiConsents: Array.from(this.kuiConsents.values()),
        kuiAuditLogs: this.kuiAuditLogs,
        courses: Array.from(this.courses.values()),
        course_modules: Array.from(this.courseModules.values()),
        course_lessons: Array.from(this.courseLessons.values()),
        learning_exercises: Array.from(this.learningExercises.values()),
        learning_exercise_attempts: Array.from(this.exerciseAttempts.values()),
        lesson_progress: Array.from(this.lessonProgress.values()),
        learning_telemetry_events: this.learningTelemetryEvents,
      };
      const tmpPath = `${this.snapshotPath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(snapshot), 'utf8');
      fs.renameSync(tmpPath, this.snapshotPath);
    } catch {
      // Non-fatal in read-only containers; in-memory state remains authoritative
    }
  }

  private ensureFoundationDefaultUser(): void {
    const defaultId = 'usr_kudula_f0_primary';
    if (this.users.has(defaultId)) return;

    const now = new Date().toISOString();
    const defaultUser: UserProfile = {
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
      createdAt: now,
    };
    this.users.set(defaultUser.id, defaultUser);

    if (this.workspaceRepo.listByOwner(defaultUser.id).length === 0) {
      const mainWorkspace: WorkspaceContext = {
        id: 'ws_kudula_core',
        name: 'Workspace Principal',
        description: 'Espaço de trabalho base para exploração da plataforma Kudula.',
        ownerId: defaultUser.id,
        defaultStudioTab: 'documents',
        createdAt: now,
        updatedAt: now,
      };
      const academicWorkspace: WorkspaceContext = {
        id: 'ws_estudo_superior',
        name: 'Estudo & Investigação',
        description: 'Espaço preparado para fontes académicas e síntese no Estúdio de Aprendizagem.',
        ownerId: defaultUser.id,
        defaultStudioTab: 'analysis',
        createdAt: now,
        updatedAt: now,
      };
      this.workspaces.set(mainWorkspace.id, mainWorkspace);
      this.workspaces.set(academicWorkspace.id, academicWorkspace);
    }
    this.persistToDisk();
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
    upsert: (user) => {
      const normalized = normalizeUser(user);
      this.users.set(normalized.id, normalized);
      this.persistToDisk();
      return normalized;
    },
    updateRole: (id, role) => {
      const existing = this.users.get(id);
      if (!existing) return undefined;
      const updated: UserProfile = { ...existing, role };
      this.users.set(id, updated);
      this.persistToDisk();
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
      this.persistToDisk();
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
      this.persistToDisk();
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
      this.persistToDisk();
      return updated;
    },
    updateOnboarding: (id, patch) => {
      const existing = this.users.get(id);
      if (!existing) return undefined;

      const now = new Date().toISOString();
      const prevOnboarding = existing.onboarding ?? createDefaultOnboardingState(existing.profileType);

      const nextStatus = patch.status ?? prevOnboarding.status;
      const nextSchoolContext: OnboardingSchoolContext = {
        ...DEFAULT_SCHOOL_CONTEXT,
        ...prevOnboarding.schoolContext,
        ...(patch.schoolContext ?? {}),
      };

      const nextOnboarding: OnboardingState = {
        ...prevOnboarding,
        status: nextStatus,
        currentStep: patch.currentStep ?? prevOnboarding.currentStep,
        archetype: patch.archetype ?? prevOnboarding.archetype,
        focusDomains: patch.focusDomains ?? prevOnboarding.focusDomains,
        weeklyRhythm: patch.weeklyRhythm ?? prevOnboarding.weeklyRhythm,
        goal30Days: patch.goal30Days !== undefined ? patch.goal30Days.trim() : prevOnboarding.goal30Days,
        tutorPosture: patch.tutorPosture ?? prevOnboarding.tutorPosture,
        studyWindowPreset: patch.studyWindowPreset ?? prevOnboarding.studyWindowPreset,
        fsrsAutoFlashcards: patch.fsrsAutoFlashcards ?? prevOnboarding.fsrsAutoFlashcards,
        fsrsSocraticChecks: patch.fsrsSocraticChecks ?? prevOnboarding.fsrsSocraticChecks,
        futureConnectorInterests:
          patch.futureConnectorInterests ?? prevOnboarding.futureConnectorInterests,
        universitySemester:
          patch.universitySemester !== undefined
            ? patch.universitySemester.trim() || undefined
            : prevOnboarding.universitySemester,
        universityCourse:
          patch.universityCourse !== undefined
            ? patch.universityCourse.trim() || undefined
            : prevOnboarding.universityCourse,
        schoolContext: nextSchoolContext,
        executiveContext: {
          ...DEFAULT_EXECUTIVE_CONTEXT,
          ...prevOnboarding.executiveContext,
          ...(patch.executiveContext ?? {}),
        },
        dayOneChecklist: {
          ...prevOnboarding.dayOneChecklist,
          ...(patch.dayOneChecklist ?? {}),
        },
        startedAt: prevOnboarding.startedAt ?? now,
        completedAt:
          nextStatus === 'completed'
            ? prevOnboarding.completedAt ?? now
            : prevOnboarding.completedAt,
        updatedAt: now,
      };

      const nextPreferences: UserPreferences = {
        ...DEFAULT_USER_PREFERENCES,
        ...existing.preferences,
        ...(patch.tutorPosture
          ? { tutorSocraticLevel: postureToSocraticLevel(patch.tutorPosture) }
          : {}),
        ...(patch.fsrsTargetRetention !== undefined
          ? { fsrsTargetRetention: patch.fsrsTargetRetention }
          : {}),
        ...(patch.focusWindowStart ? { focusWindowStart: patch.focusWindowStart } : {}),
        ...(patch.focusWindowEnd ? { focusWindowEnd: patch.focusWindowEnd } : {}),
      };

      let nextCourseOrFocus = existing.courseOrFocus;
      if (patch.universityCourse !== undefined && patch.universityCourse.trim()) {
        nextCourseOrFocus = patch.universityCourse.trim();
      } else if (existing.profileType === 'general_education' && patch.schoolContext) {
        nextCourseOrFocus = `${nextSchoolContext.gradeLevel} · ${nextSchoolContext.studyTrack}`;
      }

      const nextSafetyProfile = patch.safetyProfile
        ? buildSafetyProfile(existing.safetyProfile, patch.safetyProfile)
        : existing.safetyProfile;

      const updated: UserProfile = {
        ...existing,
        courseOrFocus: nextCourseOrFocus,
        preferences: nextPreferences,
        safetyProfile: nextSafetyProfile,
        onboarding: nextOnboarding,
      };

      this.users.set(id, updated);
      this.persistToDisk();
      return updated;
    },
  };

  public readonly credentialRepo: CredentialRepository = {
    findByUserId: (userId) => this.credentials.get(userId),
    save: (credential) => {
      this.credentials.set(credential.userId, credential);
      this.persistToDisk();
      return credential;
    },
  };

  public readonly sessionRepo: SessionRepository = {
    create: (userId, rememberDevice = true) => {
      const token = `kd_f1_${crypto.randomBytes(32).toString('hex')}`;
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
      return session;
    },
    findByToken: (token) => {
      const session = this.sessions.get(token);
      if (!session) return undefined;
      if (Date.parse(session.expiresAt) < Date.now()) {
        this.sessions.delete(token);
        return undefined;
      }
      return session;
    },
    deleteByToken: (token) => this.sessions.delete(token),
    deleteAllByUser: (userId, exceptToken) => {
      let removed = 0;
      for (const [token, session] of this.sessions.entries()) {
        if (session.userId === userId && token !== exceptToken) {
          this.sessions.delete(token);
          removed++;
        }
      }
      return removed;
    },
  };

  public readonly recoveryRepo: RecoveryRepository = {
    create: (challenge) => {
      this.recoveryChallenges.set(challenge.id, challenge);
      return challenge;
    },
    findById: (id) => this.recoveryChallenges.get(id),
    save: (challenge) => {
      this.recoveryChallenges.set(challenge.id, challenge);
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
      this.persistToDisk();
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
      this.persistToDisk();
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
      this.persistToDisk();
      return doc;
    },
    delete: (id, ownerId) => {
      const existing = this.documents.get(id);
      if (!existing || existing.ownerId !== ownerId) return undefined;
      this.documents.delete(id);
      this.persistToDisk();
      return existing;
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
      this.persistToDisk();
      return session;
    },
  };

  public readonly careerProfileRepo: CareerProfileRepository = {
    findByOwner: (ownerId) => this.careerProfiles.get(ownerId),
    save: (profile) => {
      this.careerProfiles.set(profile.ownerId, profile);
      this.persistToDisk();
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
      this.persistToDisk();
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
      this.persistToDisk();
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
      this.persistToDisk();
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
      // Bounded ring buffer: max 250 events per user to keep storage lightweight
      const userEvents = this.kuiEvents.filter((e) => e.userId === event.userId);
      if (userEvents.length > 250) {
        const overflow = userEvents.length - 250;
        const dropIds = new Set(userEvents.slice(0, overflow).map((e) => e.eventId));
        this.kuiEvents = this.kuiEvents.filter((e) => !dropIds.has(e.eventId));
      }
      this.persistToDisk();
      return event;
    },
    clearByUser: (userId) => {
      const before = this.kuiEvents.length;
      this.kuiEvents = this.kuiEvents.filter((e) => e.userId !== userId);
      const removed = before - this.kuiEvents.length;
      if (removed > 0) this.persistToDisk();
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
      this.persistToDisk();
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
      if (removed > 0) this.persistToDisk();
      return removed;
    },
  };

  public readonly kuiConsentRepo: KuiConsentRepository = {
    findByUser: (userId) => this.kuiConsents.get(userId),
    save: (record) => {
      this.kuiConsents.set(record.userId, record);
      this.persistToDisk();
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
      if (userLogs.length > 100) {
        const overflow = userLogs.length - 100;
        const dropIds = new Set(userLogs.slice(0, overflow).map((l) => l.id));
        this.kuiAuditLogs = this.kuiAuditLogs.filter((l) => !dropIds.has(l.id));
      }
      this.persistToDisk();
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
        // 3. Remove previous children so zero orphans remain, then write normalized records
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

        // 4. Atomic disk snapshot (tmp file + renameSync)
        this.persistToDisk();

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
      this.persistToDisk();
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
      this.persistToDisk();
      return exercise;
    },
    deleteCascade: (exerciseId, ownerId) => {
      const existing = this.learningExercises.get(exerciseId);
      if (!existing || existing.ownerId !== ownerId) return undefined;
      this.learningExercises.delete(exerciseId);
      for (const [id, att] of this.exerciseAttempts.entries()) {
        if (att.exerciseId === exerciseId) this.exerciseAttempts.delete(id);
      }
      this.persistToDisk();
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
      this.persistToDisk();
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
      this.persistToDisk();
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
      // Bounded ring buffer: max 1000 telemetry events per user to prevent unbounded growth
      const userEvents = this.learningTelemetryEvents.filter((e) => e.userId === event.userId);
      if (userEvents.length > 1000) {
        const overflow = userEvents.length - 1000;
        const dropIds = new Set(userEvents.slice(0, overflow).map((e) => e.id));
        this.learningTelemetryEvents = this.learningTelemetryEvents.filter((e) => !dropIds.has(e.id));
      }
      this.persistToDisk();
      return event;
    },
  };
}

export const foundationStore = new LocalFoundationStore();
