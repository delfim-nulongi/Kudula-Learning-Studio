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

interface PersistedSnapshot {
  users: UserProfile[];
  credentials: StoredCredential[];
  workspaces: WorkspaceContext[];
  documents: StoredDocument[];
  studioSessions?: StudioSession[];
  careerProfiles?: CareerFoundationProfile[];
}

function normalizePhone(raw: string): string {
  return raw.replace(/[^\d+]/g, '');
}

function normalizeUser(user: UserProfile): UserProfile {
  const existingOnboarding = (user as Partial<UserProfile>).onboarding;
  const existingSafety = (user as Partial<UserProfile>).safetyProfile;
  return {
    ...user,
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
      };
      fs.writeFileSync(this.snapshotPath, JSON.stringify(snapshot, null, 2), 'utf8');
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
}

export const foundationStore = new LocalFoundationStore();
