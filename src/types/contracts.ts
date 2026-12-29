/**
 * Kudula Web — Canonical Domain & API Contracts (F0 Foundation + F1 Core 1.0)
 * Shared between Express API responses and React SPA client.
 */

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export type RouteId =
  | 'onboarding' // SCR-196 Onboarding Pós-Registo Multi-Perfil
  | 'home' // SCR-07 Dashboard
  | 'library' // SCR-10 Smart Library
  | 'import' // SCR-11 Importação PDF/TXT
  | 'studio' // Learning Studio (F2)
  | 'career' // Career Hub — Base Arquitectural (Lançamento integral F7)
  | 'settings' // SCR-94 Configurações
  | 'admin' // Console de Administração (/admin)
  | 'institutional' // Painel Institucional / Corporativo (/institucional)
  | 'theme-validator'; // SCR-210 Validação Light/Dark

export type AuthScreenId =
  | 'landing' // Public Marketing Landing Page
  | 'login' // SCR-02
  | 'register' // SCR-03 & SCR-110
  | 'recovery-request' // SCR-04 / SCR-144
  | 'recovery-otp' // SCR-05 & SCR-152
  | 'recovery-reset'; // SCR-06

export type WaitlistProfileId = 'estudante' | 'universitario' | 'profissional' | 'autodidata';

export interface WaitlistEntry {
  id: string;
  queueNumber: number;
  profile: WaitlistProfileId;
  name: string;
  initials: string;
  affiliationLabel: string;
  createdAt: string;
}

export interface WaitlistSummaryResponse {
  entries: WaitlistEntry[];
  nextQueueNumber: number;
}

export type AccountProfileType =
  | 'general_education'
  | 'university'
  | 'professional'
  | 'autodidact';

/** Contrato preparado para expansão multi-tenant (Fase F2/F3) */
export type FutureAccountProfileType = AccountProfileType | 'corporate';

export type AgeBand = 'under_16' | '16_to_17' | '18_plus' | 'unspecified';

export type GuardianSupervisionStatus = 'not_applicable' | 'optional_recorded' | 'verified';

export interface SafetyProfile {
  ageBand: AgeBand;
  minorSafeMode: boolean;
  guardianContactEmail?: string;
  guardianSupervisionStatus: GuardianSupervisionStatus;
}

export type SchoolCycle = 'lower_secondary' | 'upper_secondary';

export type SchoolExplanationStyle = 'step_by_step' | 'balanced' | 'exam_focused';

export type SchoolDifficultyLevel = 'foundation' | 'grade_level' | 'challenge';

export type SchoolExamGoal =
  | 'term_tests'
  | 'final_exams'
  | 'university_entrance'
  | 'general_mastery';

export interface OnboardingSchoolContext {
  cycle: SchoolCycle;
  gradeLevel: string;
  studyTrack: string;
  explanationStyle: SchoolExplanationStyle;
  difficultyLevel: SchoolDifficultyLevel;
  examGoal: SchoolExamGoal;
  vocationalInterests: string[];
}

export type OnboardingStatus = 'not_started' | 'in_progress' | 'deferred' | 'completed';

export type CognitiveArchetype = 'polymath' | 'deep_diver' | 'pragmatic';

export type WeeklyRhythm = 'fluid' | 'moderate' | 'immersion';

export type TutorPosture = 'proactive' | 'balanced' | 'passive';

export type StudyWindowPreset = 'morning' | 'afternoon' | 'evening' | 'custom';

export type ExecutiveSeniority = 'analyst' | 'manager' | 'executive';

export interface OnboardingTeamDraftMember {
  name: string;
  role: string;
}

export interface OnboardingExecutiveContext {
  seniority: ExecutiveSeniority;
  competencyTracks: string[];
  regulatoryFrameworks: string[];
  tutorRigorThreshold: number;
  stressScenarios: string[];
  teamDraftMembers: OnboardingTeamDraftMember[];
  sandboxMentoring: boolean;
  socraticChallenges: boolean;
  /** Campo reservado para migração sem ruptura ao perfil Corporativo/Institucional (Fase F2/F3) */
  organizationReadinessNote?: string;
}

export interface OnboardingKuiSnapshot {
  preferredFormats?: KuiLearningFormatPreference[];
  preferredDepth?: KuiPreferredDepth;
  preferredPace?: KuiPreferredPace;
}

export interface OnboardingState {
  status: OnboardingStatus;
  currentStep: number;
  archetype: CognitiveArchetype;
  focusDomains: string[];
  weeklyRhythm: WeeklyRhythm;
  goal30Days: string;
  tutorPosture: TutorPosture;
  studyWindowPreset: StudyWindowPreset;
  fsrsAutoFlashcards: boolean;
  fsrsSocraticChecks: boolean;
  futureConnectorInterests: string[];
  universitySemester?: string;
  universityCourse?: string;
  schoolContext: OnboardingSchoolContext;
  executiveContext: OnboardingExecutiveContext;
  dayOneChecklist: Record<string, boolean>;
  profileType?: AccountProfileType;
  workspaceId?: string;
  kuiPreferences?: OnboardingKuiSnapshot;
  startedAt?: string;
  completedAt?: string;
  updatedAt: string;
}

export type OnboardingData = OnboardingState;

export interface OnboardingUpdatePayload {
  status?: OnboardingStatus;
  currentStep?: number;
  onboardingCompleted?: boolean;
  onboardingStep?: number;
  onboardingData?: Partial<Omit<OnboardingData, 'schoolContext' | 'executiveContext'>> & {
    schoolContext?: Partial<OnboardingSchoolContext>;
    executiveContext?: Partial<OnboardingExecutiveContext>;
  };
  profileType?: AccountProfileType;
  workspaceId?: string;
  kuiPreferences?: OnboardingKuiSnapshot;
  archetype?: CognitiveArchetype;
  focusDomains?: string[];
  weeklyRhythm?: WeeklyRhythm;
  goal30Days?: string;
  tutorPosture?: TutorPosture;
  studyWindowPreset?: StudyWindowPreset;
  fsrsAutoFlashcards?: boolean;
  fsrsSocraticChecks?: boolean;
  futureConnectorInterests?: string[];
  universitySemester?: string;
  universityCourse?: string;
  schoolContext?: Partial<OnboardingSchoolContext>;
  executiveContext?: Partial<OnboardingExecutiveContext>;
  safetyProfile?: Partial<SafetyProfile>;
  dayOneChecklist?: Record<string, boolean>;
  /** Campos sincronizados automaticamente com user.preferences */
  fsrsTargetRetention?: number;
  focusWindowStart?: string;
  focusWindowEnd?: string;
}

export type RecoveryChannel = 'email' | 'sms' | 'whatsapp';

export type StudioTabId =
  | 'overview'
  | 'reading'
  | 'summary'
  | 'listen'
  | 'analysis'
  | 'comparison'
  | 'examples'
  | 'mindmap'
  | 'semantic'
  | 'ontology'
  | 'program'
  | 'courses'
  | 'flashcards'
  | 'quiz'
  | 'citations'
  | 'approvals'
  // Legacy F0/F1 tab IDs retained for backward compatibility with persisted workspaces
  | 'documents'
  | 'sources';

export type CanonicalStudioTabId =
  | 'overview'
  | 'reading'
  | 'summary'
  | 'listen'
  | 'analysis'
  | 'comparison'
  | 'examples'
  | 'mindmap'
  | 'semantic'
  | 'ontology'
  | 'program'
  | 'courses'
  | 'flashcards'
  | 'quiz'
  | 'citations'
  | 'approvals';

export type TutorDockState = 'expanded' | 'compact' | 'collapsed';

export type UserRole = 'student' | 'teacher' | 'educator' | 'researcher' | 'admin';

export type TaskExecutionState =
  | 'idle'
  | 'planning'
  | 'running'
  | 'awaiting_approval'
  | 'validating'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type AppLocale = 'pt-AO' | 'pt-PT' | 'en-US' | 'fr-FR';

export type ListenVoiceProfileId =
  | 'nadia_pt_ao'
  | 'ines_pt_pt'
  | 'sofia_pt_br'
  | 'clara_pt_br'
  | 'mateus_pt_ao'
  | 'lucas_pt_br';

export type DocumentFormat = 'pdf' | 'txt' | 'xlsx' | 'pptx';

export type DocumentProcessingStatus =
  | 'queued'
  | 'validating'
  | 'extracting'
  | 'indexing'
  | 'ready'
  | 'failed';

export interface DocumentPipelineStage {
  step: number;
  id: string;
  title: string;
  description: string;
  status: 'pending' | 'active' | 'completed' | 'failed';
  detail?: string;
}

export interface LibraryDocument {
  id: string;
  ownerId: string;
  workspaceId: string;
  title: string;
  originalFilename: string;
  format: DocumentFormat;
  mimeType: string;
  sizeBytes: number;
  discipline: string;
  status: DocumentProcessingStatus;
  progress: number;
  pageCount: number | null;
  wordCount: number;
  charCount: number;
  excerpt: string;
  extractedText: string;
  readingProgress: number;
  sha256Prefix: string;
  errorMessage?: string;
  pipeline: DocumentPipelineStage[];
  createdAt: string;
  updatedAt: string;
  lastOpenedAt?: string;
}

export interface ApiMeta {
  requestId: string;
  timestamp: string;
  apiVersion: string;
}

export interface ApiEnvelope<T> {
  data: T;
  meta: ApiMeta;
}

/** RFC 9457 Problem Details for HTTP APIs */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: string;
  requestId: string;
  errors?: Array<{
    field: string;
    message: string;
  }>;
  meta?: Record<string, unknown>;
}

export interface UserPreferences {
  theme: ThemeMode;
  locale: 'pt-AO' | 'pt-PT' | 'en-US' | 'fr-FR';
  compactDensity: boolean;
  latexCrisp: boolean;
  pomodoroAudio: boolean;
  tutorSocraticLevel: 1 | 2 | 3;
  focusWindowStart: string;
  focusWindowEnd: string;
  maxInterruptionsPerDoc: number;
  fsrsTargetRetention: number;
  dailyNewCards: number;
  kuduMascotVisible?: boolean;
  kuduAnimationMode?: 'full' | 'reduced' | 'static';
  kuduSoundEffects?: boolean;
}

export type LegalDocumentId = 'terms' | 'privacy' | 'copyright' | 'cookies' | 'minors';

export const CURRENT_TERMS_VERSION = '1.0' as const;

export interface AccountDeletionResponse {
  deleted: true;
  deletedDocuments: number;
  deletedStorageFiles: number;
  deletedAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatarUrl?: string | null;
  emailAvatarUrl?: string;
  role: UserRole;
  profileType: AccountProfileType;
  institution: string;
  courseOrFocus?: string;
  preferences: UserPreferences;
  safetyProfile: SafetyProfile;
  onboarding: OnboardingState;
  onboardingCompleted?: boolean;
  onboardingStep?: number;
  onboardingData?: OnboardingData;
  termsAcceptedAt?: string | null;
  termsVersion?: string | null;
  memberNumber?: number;
  referralCode?: string;
  referredBy?: string | null;
  referralsCount?: number;
  welcomeCardSeen?: boolean;
  isDemo?: boolean;
  expiresAt?: string | null;
  createdAt: string;
}

export interface KuduVideoAssetItem {
  stateId: string;
  status: 'ready' | 'missing';
  videoUrl: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  updatedAt: string | null;
}

export interface KuduVideoCatalogResponse {
  items: KuduVideoAssetItem[];
  readyCount: number;
  totalStates: number;
}

export interface AuthSession {
  sessionId: string;
  token: string;
  expiresAt: string;
  user: UserProfile;
  onboardingCompleted?: boolean;
  onboardingStep?: number;
  onboardingData?: OnboardingData;
}

export interface RecoveryRequestResponse {
  challengeId: string;
  maskedEmail: string;
  maskedPhone: string | null;
  channel: RecoveryChannel;
  expiresAt: string;
  ttlSeconds: number;
  maxAttempts: number;
  deliveryPreviewCode?: string;
  deliveryMethod?: 'resend_email' | 'preview_fallback';
}

export interface RecoveryVerifyResponse {
  resetToken: string;
  challengeId: string;
  maskedEmail: string;
  maskedPhone: string | null;
  verifiedAt: string;
}

export interface WorkspaceContext {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  defaultStudioTab: StudioTabId;
  createdAt: string;
  updatedAt: string;
}

export interface TaskStep {
  id: string;
  label: string;
  status: 'pending' | 'active' | 'done' | 'error';
  detail?: string;
}

export interface AsyncTask {
  id: string;
  workspaceId: string;
  title: string;
  kind: 'workspace_init' | 'document_check' | 'ai_diagnostics';
  state: TaskExecutionState;
  progress: number;
  requiresApproval: boolean;
  approvalPrompt?: string;
  steps: TaskStep[];
  resultSummary?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskSseEvent {
  type: 'task.snapshot' | 'task.updated' | 'task.completed' | 'task.failed' | 'task.cancelled';
  task: AsyncTask;
  timestamp: string;
}

export type AIProviderId = 'gemini' | 'openai' | 'anthropic';

export type AITaskClass =
  | 'tutor_reasoning'
  | 'document_synthesis'
  | 'structured_extraction'
  | 'fast_classification';

export interface AIModelSpec {
  id: string;
  provider: AIProviderId;
  displayName: string;
  taskClasses: AITaskClass[];
  contextWindowLabel: string;
  defaultForTasks: AITaskClass[];
  activeInFoundation: boolean;
}

export interface AIProviderDescriptor {
  id: AIProviderId;
  name: string;
  status: 'configured' | 'missing_key' | 'planned';
  isDefault: boolean;
  capabilities: string[];
  models: AIModelSpec[];
}

export interface AIHealthCheckResult {
  provider: AIProviderId;
  model: string;
  reachable: boolean;
  configured: boolean;
  latencyMs: number | null;
  checkedAt: string;
  summary: string;
  sampleResponse?: string;
}

export interface SystemReadiness {
  status: 'ready' | 'degraded';
  service: string;
  version: string;
  phase: string;
  timestamp: string;
  checks: {
    api: 'ok';
    persistence: 'ok';
    aiService: 'configured' | 'unconfigured';
  };
}

// --- Phase F2: Learning Studio 1.1 & Tutor Kudu Contextual ---

export interface DocumentChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  index: number;
  pageNumber: number;
  sectionHeading: string;
  text: string;
  startOffset: number;
  endOffset: number;
}

export interface StudioCitation {
  id: string;
  documentId: string;
  documentTitle: string;
  chunkId: string;
  chunkIndex: number;
  pageNumber: number;
  sectionHeading: string;
  excerpt: string;
  relevanceScore: number;
  referencedByMessageId?: string;
  createdAt: string;
}

export interface TutorExecutionStep {
  id: string;
  label: string;
  status: 'done' | 'active' | 'error';
  detail?: string;
}

export type TutorActionKind =
  | 'chat'
  | 'simplify'
  | 'example'
  | 'summarize'
  | 'exercise'
  | 'compare';

export type TutorPedagogicalMode = 'normal' | 'socratic';

export type SocraticIntent =
  | 'standard'
  | 'request_hint'
  | 'request_direct_answer'
  | 'formulate_conclusion';

export type SocraticHintLevel = 0 | 1 | 2 | 3 | 4;

export type SocraticPedagogicalMove =
  | 'diagnose_and_question'
  | 'deepen'
  | 'request_justification'
  | 'request_example'
  | 'practical_scenario'
  | 'challenge_assumption'
  | 'correct_misconception'
  | 'progressive_hint'
  | 'direct_explanation'
  | 'reflection_prompt'
  | 'synthesis';

export type SocraticAssessmentSignal =
  | 'correct'
  | 'partially_correct'
  | 'incomplete'
  | 'misconception'
  | 'blocked'
  | 'question'
  | 'direct_request';

export interface SocraticEngineConfig {
  questionFirst: boolean;
  directAnswerPolicy: 'on_request_or_block_or_pedagogical_need';
  challengeIntensity: number; // 1-5 (initial MVP calibration: 3)
  guidanceLevel: number; // 1-5 (initial MVP calibration: 3)
  hintProgression: 'gradual';
  counterargumentStyle: 'moderate_contextual';
  reflectionPromptOnClose: boolean;
  maxConsecutiveQuestions: number;
  groundingRequiredWhenSourcesAvailable: boolean;
}

export interface SocraticMessageMeta {
  mode: TutorPedagogicalMode;
  oneOffSocratic?: boolean;
  socraticSessionId?: string;
  pedagogicalMove?: SocraticPedagogicalMove;
  hintLevel?: SocraticHintLevel;
  assessmentSignal?: SocraticAssessmentSignal;
  isDirectExplanation?: boolean;
  summaryId?: string;
}

export interface SocraticObservedEvidence {
  concept: string;
  /** Strictly distinguishes exposure and demonstrated understanding; never assigns consolidated mastery from a single session */
  status: 'exposed' | 'demonstrated_understanding' | 'difficulty_observed';
  evidenceExcerpt: string;
  observedAt: string;
}

export interface SocraticLearningSynthesis {
  id: string;
  socraticSessionId: string;
  workspaceId: string;
  mainConcept: string;
  demonstratedUnderstanding: string[];
  observedEvidence: SocraticObservedEvidence[];
  identifiedDifficulties: string[];
  reasoningEvolution: string;
  recommendedNextStep: string;
  masteryNote: string;
  turnCount: number;
  hintsUsed: number;
  directAnswersUsed: number;
  linkedDocumentTitles: string[];
  createdAt: string;
}

export interface SocraticSessionState {
  mode: TutorPedagogicalMode;
  activeSocraticSessionId: string | null;
  startedAt: string | null;
  topicHint: string | null;
  turnCount: number;
  consecutiveQuestionsCount: number;
  currentHintLevel: SocraticHintLevel;
  blockageSignals: number;
  directAnswersCount: number;
  awaitingConclusion: boolean;
  lastAssessmentSignal?: SocraticAssessmentSignal;
  updatedAt: string;
}

export interface StudioChatMessage {
  id: string;
  role: 'user' | 'tutor';
  content: string;
  groundingMode: 'grounded' | 'hybrid' | 'general';
  citations: StudioCitation[];
  executionSteps?: TutorExecutionStep[];
  modelUsed?: string;
  latencyMs?: number;
  profileContextLabel?: string;
  minorSafeModeApplied?: boolean;
  proposalId?: string;
  savedArtifactId?: string;
  socraticMeta?: SocraticMessageMeta;
  createdAt: string;
}

export interface StudioMarginNote {
  id: string;
  documentId: string;
  chunkId?: string;
  pageNumber: number;
  excerpt: string;
  note: string;
  author: 'user' | 'tutor';
  createdAt: string;
}

export interface StudyProgramLesson {
  id: string;
  title: string;
  objectives: string[];
  summary: string;
  practiceActivity: string;
  citationIds: string[];
  status: 'draft' | 'approved' | 'completed';
}

export interface StudyProgramModule {
  id: string;
  index: number;
  title: string;
  durationLabel: string;
  bloomLevel: string;
  lessons: StudyProgramLesson[];
}

export interface StudioArtifact {
  id: string;
  kind: 'summary' | 'note' | 'exercise' | 'program_snapshot' | 'voice_summary' | 'socratic_summary';
  title: string;
  content: string;
  sourceDocumentIds: string[];
  citationIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StudioApprovalProposal {
  id: string;
  target: 'program' | 'overview';
  title: string;
  rationale: string;
  status: 'pending' | 'approved' | 'rejected';
  beforeSummary: string;
  afterSummary: string;
  proposedOverview?: {
    summary: string;
    keyTakeaways: string[];
    nextSteps: string[];
  };
  proposedModules?: StudyProgramModule[];
  citations: StudioCitation[];
  createdAt: string;
  decidedAt?: string;
  refinementNote?: string;
}

// --- Phase F3: Learning Studio 1.2 — Document Intelligence & Knowledge Manipulation ---

export type EpistemicStatus =
  | 'direct_source'
  | 'ai_interpretation'
  | 'inference'
  | 'unconfirmed';

export type ArtifactValidationStatus = 'ai_draft' | 'user_edited' | 'user_validated';

export interface AnalysisSectionItem {
  id: string;
  axisLabel: string;
  title: string;
  body: string;
  calloutType: 'convergence' | 'alert' | 'note';
  calloutTitle: string;
  calloutText: string;
  epistemicStatus: EpistemicStatus;
  citationIds: string[];
}

export interface AnalysisConvergenceRow {
  id: string;
  dimension: string;
  perspectiveA: string;
  perspectiveB: string;
  synthesis: string;
  tensionLevel: 'low' | 'medium' | 'high';
  epistemicStatus: EpistemicStatus;
  citationIds: string[];
}

export interface AnalysisImplication {
  id: string;
  title: string;
  description: string;
  epistemicStatus: EpistemicStatus;
}

export interface StudioAnalysisSynthesis {
  title: string;
  subtitle: string;
  executiveSummary: string;
  perspectiveALabel: string;
  perspectiveBLabel: string;
  sections: AnalysisSectionItem[];
  convergenceRows: AnalysisConvergenceRow[];
  implications: AnalysisImplication[];
  validationStatus: ArtifactValidationStatus;
  modelUsed: string;
  generatedAt: string;
  updatedAt: string;
}

export type SummaryDepthLevel = 'one_minute' | 'essential' | 'detailed';

export interface LayeredSummaryCard {
  id: string;
  index: number;
  title: string;
  body: string;
  takeaway: string;
  sectionRef: string;
  epistemicStatus: EpistemicStatus;
  citationIds: string[];
}

export interface LayeredSummaryKeyTerm {
  id: string;
  term: string;
  definition: string;
  epistemicStatus: EpistemicStatus;
  citationIds: string[];
}

export interface SummaryLevelData {
  headline: string;
  estimatedReadLabel: string;
  cards: LayeredSummaryCard[];
  keyTerms: LayeredSummaryKeyTerm[];
}

export interface StudioLayeredSummary {
  documentId: string | null;
  documentTitle: string;
  levels: Record<SummaryDepthLevel, SummaryLevelData>;
  validationStatus: ArtifactValidationStatus;
  modelUsed: string;
  generatedAt: string;
  updatedAt: string;
}

export interface MindMapNode {
  id: string;
  parentId: string | null;
  label: string;
  summary: string;
  formulaOrKeyFact?: string;
  recallQuestion?: string;
  epistemicStatus: EpistemicStatus;
  citationIds: string[];
  validatedByUser: boolean;
}

export interface StudioMindMap {
  documentId: string | null;
  rootTitle: string;
  rootSubtitle: string;
  nodes: MindMapNode[];
  recallStats: {
    attempted: number;
    remembered: number;
    revealedNodeIds: string[];
  };
  validationStatus: ArtifactValidationStatus;
  modelUsed: string;
  generatedAt: string;
  updatedAt: string;
}

export interface SemanticGraphNode {
  id: string;
  chunkId: string;
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  sectionHeading: string;
  label: string;
  excerpt: string;
  clusterIndex: number;
  x: number;
  y: number;
  epistemicStatus: EpistemicStatus;
  userNote?: string;
}

export interface SemanticGraphEdge {
  id: string;
  sourceId: string;
  targetId: string;
  cosineSimilarity: number;
  alignment: 'synergy' | 'tension' | 'divergence';
  synthesis: string;
  epistemicStatus: EpistemicStatus;
  validatedByUser: boolean;
}

export interface StudioSemanticGraph {
  engine: 'gemini-embedding-2' | 'lexical-tfidf-cosine';
  dimensions: number;
  nodes: SemanticGraphNode[];
  edges: SemanticGraphEdge[];
  validationStatus: ArtifactValidationStatus;
  generatedAt: string;
  updatedAt: string;
}

export type OntologyRelationType =
  | 'cause_effect'
  | 'mediation'
  | 'epistemic_contradiction'
  | 'scaffolding';

export type OntologyNodeCategory =
  | 'concept'
  | 'actor'
  | 'mechanism'
  | 'tension'
  | 'principle';

export interface OntologyNode {
  id: string;
  label: string;
  category: OntologyNodeCategory;
  description: string;
  sourceLabel?: string;
  depth: 1 | 2 | 3;
  x: number;
  y: number;
  epistemicStatus: EpistemicStatus;
  citationIds: string[];
}

export interface OntologyTriple {
  id: string;
  subjectId: string;
  objectId: string;
  relationType: OntologyRelationType;
  relationLabel: string;
  justification: string;
  epistemicStatus: EpistemicStatus;
  citationIds: string[];
  validatedByUser: boolean;
  createdBy: 'ai' | 'user';
}

export interface StudioOntologyGraph {
  title: string;
  nodes: OntologyNode[];
  triples: OntologyTriple[];
  validationStatus: ArtifactValidationStatus;
  modelUsed: string;
  generatedAt: string;
  updatedAt: string;
}

export type PracticalCaseDomain = 'presencial' | 'hibrido' | 'tecnico';
export type PracticalCaseDifficulty = 'basico' | 'intermedio' | 'avancado';

export interface PracticalCaseStudy {
  id: string;
  index: number;
  title: string;
  domain: PracticalCaseDomain;
  difficulty: PracticalCaseDifficulty;
  locationContext: string;
  challenge: string;
  theoryApplication: string;
  steps: Array<{
    stepNumber: number;
    title: string;
    description: string;
  }>;
  provocativeQuestion: string;
  reflectionNote: string;
  epistemicStatus: EpistemicStatus;
  citationIds: string[];
  validatedByUser: boolean;
}

export interface DidacticAnalogy {
  id: string;
  tag: string;
  title: string;
  explanation: string;
  epistemicStatus: EpistemicStatus;
  citationIds: string[];
}

export interface StudioPracticalExamples {
  cases: PracticalCaseStudy[];
  analogies: DidacticAnalogy[];
  validationStatus: ArtifactValidationStatus;
  modelUsed: string;
  generatedAt: string;
  updatedAt: string;
}

export interface ComparisonMatrixColumn {
  id: string;
  label: string;
  subtitle: string;
  documentId?: string;
}

export interface ComparisonMatrixCell {
  text: string;
  epistemicStatus: EpistemicStatus;
  citationIds: string[];
}

export interface ComparisonMatrixRow {
  id: string;
  index: number;
  dimension: string;
  dimensionSubtitle: string;
  cells: Record<string, ComparisonMatrixCell>;
  alignment: 'convergence' | 'tension' | 'neutral';
  validatedByUser: boolean;
}

export interface StudioComparisonMatrix {
  title: string;
  columns: ComparisonMatrixColumn[];
  rows: ComparisonMatrixRow[];
  version: number;
  syncedFromAnalysisAt?: string;
  validationStatus: ArtifactValidationStatus;
  modelUsed: string;
  generatedAt: string;
  updatedAt: string;
}

export interface ListenSocraticOption {
  id: string;
  label: string;
  isCorrect: boolean;
  feedback: string;
}

export interface ListenSegment {
  id: string;
  index: number;
  chunkId: string;
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  sectionHeading: string;
  text: string;
  keyConcept: string;
  estimatedSeconds: number;
  epistemicStatus: EpistemicStatus;
  socraticPause?: {
    question: string;
    options: ListenSocraticOption[];
  };
}

export interface StudioListenScript {
  documentId: string;
  documentTitle: string;
  mode: 'full' | 'essential';
  segments: ListenSegment[];
  fullEstimatedSeconds?: number;
  generatedAt: string;
}

export interface StudioIntelligenceState {
  analysis?: StudioAnalysisSynthesis;
  layeredSummary?: StudioLayeredSummary;
  mindMap?: StudioMindMap;
  semanticGraph?: StudioSemanticGraph;
  ontologyGraph?: StudioOntologyGraph;
  practicalExamples?: StudioPracticalExamples;
  comparisonMatrix?: StudioComparisonMatrix;
  listenScript?: StudioListenScript;
}

export interface StudioSession {
  id: string;
  workspaceId: string;
  ownerId: string;
  title: string;
  linkedDocumentIds: string[];
  activeDocumentId: string | null;
  overviewSummary: string;
  keyTakeaways: string[];
  nextSteps: string[];
  programModules: StudyProgramModule[];
  messages: StudioChatMessage[];
  citations: StudioCitation[];
  notes: StudioMarginNote[];
  artifacts: StudioArtifact[];
  approvals: StudioApprovalProposal[];
  intelligence?: StudioIntelligenceState;
  voiceSessions?: KuduVoiceSessionRecord[];
  socraticState?: SocraticSessionState;
  socraticSummaries?: SocraticLearningSynthesis[];
  createdAt: string;
  updatedAt: string;
}

export interface TutorAskResponse {
  session: StudioSession;
  userMessage: StudioChatMessage;
  tutorMessage: StudioChatMessage;
}

export interface CompleteSocraticSessionResponse {
  session: StudioSession;
  summary: SocraticLearningSynthesis;
  summaryMessage: StudioChatMessage;
}

export interface StudioProposalResponse {
  session: StudioSession;
  proposal: StudioApprovalProposal;
}

export interface ListenTtsResponse {
  engine: 'gemini-tts' | 'browser-fallback';
  model?: string;
  mimeType?: 'audio/wav';
  audioBase64?: string;
  fallbackReason?: string;
}

// ============================================================================
// Career Hub Architectural Foundation (Prepared in F1/F2 -> Full Launch F7)
// Strategic chain: Learning Studio -> Aprendizagem -> Evidências ->
//                  Competências -> Career Hub -> Oportunidades profissionais
// ============================================================================

export type CareerHorizon = 'exploring' | '12_months' | '3_years' | 'career_transition';

export type CompetencyCategory =
  | 'domain'
  | 'technical'
  | 'analytical'
  | 'communication'
  | 'leadership';

export interface CareerCompetencySeed {
  id: string;
  name: string;
  category: CompetencyCategory;
  linkedDisciplines: string[];
  originPhase: 'F1' | 'F2' | 'F4' | 'F5';
  notes?: string;
  createdAt: string;
}

export interface CareerFoundationProfile {
  ownerId: string;
  currentRoleOrStage: string;
  targetRoleOrDirection: string;
  horizon: CareerHorizon;
  careerInterests: string[];
  priorityCompetencies: CareerCompetencySeed[];
  futureSelfNote: string;
  updatedAt: string;
}

export interface CareerProfileUpdatePayload {
  currentRoleOrStage?: string;
  targetRoleOrDirection?: string;
  horizon?: CareerHorizon;
  careerInterests?: string[];
  priorityCompetencies?: Array<{
    id?: string;
    name: string;
    category: CompetencyCategory;
    linkedDisciplines: string[];
    notes?: string;
  }>;
  futureSelfNote?: string;
}

export interface CareerEvidenceSignal {
  id: string;
  kind: 'document' | 'studio_artifact' | 'program_lesson' | 'rag_citation' | 'margin_note';
  title: string;
  discipline: string;
  sourcePhase: 'F1' | 'F2';
  sourceRefId: string;
  timestamp: string;
  matchedCompetencies: string[];
}

export interface CareerCompetencyReadiness {
  competency: CareerCompetencySeed;
  realEvidenceCount: number;
  matchedSourceTitles: string[];
  nextPhaseUnlock: string;
}

export interface CareerChainStage {
  id: 'studio' | 'learning' | 'evidence' | 'competencies' | 'career_hub' | 'opportunities';
  step: number;
  phaseRange: string;
  title: string;
  status: 'active' | 'building' | 'planned';
  realMetricLabel: string;
  description: string;
}

export interface CareerRoadmapScreenSpec {
  code: string;
  title: string;
  wave: 'wave_1_orientation' | 'wave_2_credentials' | 'wave_3_interviews';
  waveLabel: string;
  targetPhase: 'F7';
  status: 'architecture_seeded' | 'planned_f7';
  summary: string;
  prerequisitePhases: string[];
}

export interface CareerHubOverview {
  profile: CareerFoundationProfile;
  minorSafeFraming: boolean;
  evidenceSummary: {
    readyDocuments: number;
    studioSessions: number;
    savedArtifacts: number;
    verifiedCitations: number;
    completedLessons: number;
    marginNotes: number;
    mappedDisciplines: string[];
  };
  evidenceSignals: CareerEvidenceSignal[];
  competencyReadiness: CareerCompetencyReadiness[];
  chainStages: CareerChainStage[];
  f7Screens: CareerRoadmapScreenSpec[];
}

// ============================================================================
// Kudu Voice — Real-Time Conversational Voice Learning (V0, V1, V2 + V3–V5 Base)
// ============================================================================

/**
 * Active modes in V0–V2:
 * - tutor_contextual (V1): Pedagogical Tutor Kudu adapted to user profile, locale & safety rules
 * - document_study (V2): Smart Library Voice grounded in linked workspace documents & visual aids
 *
 * Extensible contracts prepared for future phases (architecture ready, UI gated):
 * - oral_assessment (V3 — Learning Voice)
 * - career_coaching (V4 — Career Voice)
 * - corporate_training (V5 — Corporate Voice)
 */
export type KuduVoiceMode =
  | 'tutor_contextual'
  | 'document_study'
  | 'oral_assessment'
  | 'career_coaching'
  | 'corporate_training';

export type KuduVoiceName = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';

export type KuduVoiceConnectionState =
  | 'idle'
  | 'consent'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'paused'
  | 'reconnecting'
  | 'error'
  | 'ended';

export interface KuduVoiceTranscriptTurn {
  id: string;
  role: 'user' | 'tutor';
  text: string;
  timestamp: string;
  citations?: StudioCitation[];
}

export interface KuduVoiceVisualAid {
  id: string;
  kind: 'citation' | 'concept' | 'formula' | 'example';
  title: string;
  body: string;
  subtitle?: string;
  documentId?: string;
  documentTitle?: string;
  chunkId?: string;
  pageNumber?: number;
  sectionHeading?: string;
  createdAt: string;
}

export interface KuduVoiceSessionSummary {
  headline: string;
  keyPoints: string[];
  recommendations: string[];
  nextSteps: string[];
  generatedAt: string;
}

export type LearningVoiceActivityType =
  | 'oral_practice'
  | 'guided_exercise'
  | 'oral_knowledge_check';

/**
 * Learning State integrity model:
 * - exposure: student encountered or lightly touched the concept
 * - demonstrated_understanding: student articulated/applied the concept with observable evidence in-session
 * - consolidated_mastery: requires multi-moment, multi-context evidence (NEVER assigned from 1 isolated session)
 */
export type LearningVoiceMasteryState =
  | 'exposure'
  | 'demonstrated_understanding'
  | 'consolidated_mastery';

export type LearningVoiceSingleSessionState = 'exposure' | 'demonstrated_understanding';

export type LearningVoiceCriterionStatus =
  | 'demonstrated'
  | 'partial'
  | 'missing'
  | 'misconception'
  | 'insufficient_evidence';

export interface LearningVoiceContextInput {
  activityType: LearningVoiceActivityType;
  topic?: string;
  socraticEnabled?: boolean;
  documentId?: string | null;
  courseId?: string | null;
  moduleId?: string | null;
  lessonId?: string | null;
  exerciseId?: string | null;
}

export interface LearningVoiceExercisePromptSeed {
  id: string;
  prompt: string;
  concept?: string;
}

export interface LearningVoiceResolvedContext {
  sourceKind: 'topic' | 'document' | 'course' | 'lesson' | 'exercise';
  label: string;
  topic: string;
  subjectHint?: string;
  documentId?: string | null;
  documentTitle?: string | null;
  courseId?: string | null;
  courseTitle?: string | null;
  moduleId?: string | null;
  moduleTitle?: string | null;
  lessonId?: string | null;
  lessonTitle?: string | null;
  exerciseId?: string | null;
  exerciseTitle?: string | null;
  exerciseType?: LearningExerciseType | null;
  keyConcepts: string[];
  learningObjectives: string[];
  exercisePrompts: LearningVoiceExercisePromptSeed[];
}

export interface LearningVoiceRubricCriterion {
  id: string;
  label: string;
  description: string;
}

export interface LearningVoiceCriterionAssessment {
  criterionId: string;
  label: string;
  status: LearningVoiceCriterionStatus;
  observation: string;
}

export interface LearningVoiceEvaluation {
  conceptualUnderstanding: string;
  correctElements: string[];
  missingElements: string[];
  misconceptions: string[];
  recommendedNextStep: string;
  criteriaAssessments: LearningVoiceCriterionAssessment[];
  /** Strictly capped to exposure or demonstrated_understanding for a single session */
  learningState: LearningVoiceSingleSessionState;
  masteryBoundaryNote: string;
  insufficientEvidence: boolean;
}

export interface LearningVoiceEvidenceExcerpt {
  concept: string;
  excerpt: string;
  state: 'exposure' | 'demonstrated_understanding' | 'difficulty_observed';
}

export interface LearningVoiceSessionSummary {
  activityType: LearningVoiceActivityType;
  topic: string;
  sourceLabel: string;
  conceptsDiscussed: string[];
  demonstratedKnowledge: string[];
  studentEvidence: LearningVoiceEvidenceExcerpt[];
  difficultiesIdentified: string[];
  hintsUsed: number;
  directExplanationsUsed: number;
  recommendedNextActivity: string;
  learningState: LearningVoiceSingleSessionState;
  masteryBoundaryNote: string;
  completionStatus: 'completed' | 'partial' | 'insufficient_evidence';
  generatedAt: string;
}

export interface LearningVoiceSessionData {
  activityType: LearningVoiceActivityType;
  socraticEnabled: boolean;
  context: LearningVoiceResolvedContext;
  rubricCriteria: LearningVoiceRubricCriterion[];
  hintsUsed: number;
  directExplanationsUsed: number;
  retryCount: number;
  studentResponseCount: number;
  questionsAskedCount: number;
  activityCompleted: boolean;
  evaluation?: LearningVoiceEvaluation;
  summary?: LearningVoiceSessionSummary;
}

export interface LearningVoiceAvailableContextsResponse {
  documents: Array<{
    id: string;
    title: string;
    format: string;
    pageCount?: number;
  }>;
  courses: Array<{
    id: string;
    title: string;
    topic: string;
    difficultyLevel: CourseDifficultyLevel;
    modules: Array<{
      id: string;
      title: string;
      lessons: Array<{
        id: string;
        title: string;
        pedagogicalObjective: string;
        keyConcepts: string[];
      }>;
    }>;
  }>;
  exercises: Array<{
    id: string;
    title: string;
    exerciseType: LearningExerciseType;
    originTitle: string;
    itemCount: number;
    courseId: string | null;
    lessonId: string | null;
    difficultyLevel: CourseDifficultyLevel;
  }>;
}

export interface KuduVoiceSessionRecord {
  id: string;
  workspaceId: string;
  ownerId: string;
  mode: KuduVoiceMode;
  locale: AppLocale;
  voiceName: KuduVoiceName;
  provider: AIProviderId;
  model: string;
  linkedDocumentIds: string[];
  activeDocumentId: string | null;
  startedAt: string;
  endedAt?: string;
  durationSeconds: number;
  turnCount: number;
  transcript: KuduVoiceTranscriptTurn[];
  visualAids: KuduVoiceVisualAid[];
  citations: StudioCitation[];
  summary?: KuduVoiceSessionSummary;
  learningVoice?: LearningVoiceSessionData;
  savedArtifactId?: string;
  status: 'active' | 'completed' | 'fallback_text' | 'error';
}

export interface KuduVoiceUsageSummary {
  totalSeconds: number;
  totalMinutes: number;
  sessionsCount: number;
  activeMonthSeconds: number;
  activeMonthMinutes: number;
  lastSessionAt?: string;
  byMode: Record<KuduVoiceMode, number>;
}

export interface KuduVoiceModeInfo {
  id: KuduVoiceMode;
  versionTag: 'V1' | 'V2' | 'V3' | 'V4' | 'V5';
  title: string;
  description: string;
  status: 'active' | 'planned_future';
  requiresDocuments: boolean;
}

export interface KuduVoiceVoicePreset {
  id: KuduVoiceName;
  label: string;
  persona: string;
  tone: string;
}

export interface KuduVoiceCapabilities {
  provider: AIProviderId;
  model: string;
  configured: boolean;
  voices: KuduVoiceVoicePreset[];
  modes: KuduVoiceModeInfo[];
  usage: KuduVoiceUsageSummary;
}

export interface KuduVoiceTicketResponse {
  ticket: string;
  voiceSessionId: string;
  wsPath: string;
  expiresAt: string;
  provider: AIProviderId;
  model: string;
  configured: boolean;
  mode: KuduVoiceMode;
  voiceName: KuduVoiceName;
  locale: AppLocale;
  learningVoice?: LearningVoiceSessionData;
}

export interface KuduVoiceCompleteResponse {
  voiceSession: KuduVoiceSessionRecord;
  studioSession: StudioSession;
  usage: KuduVoiceUsageSummary;
}

export interface KuduVoiceArtifactResponse {
  voiceSession: KuduVoiceSessionRecord;
  studioSession: StudioSession;
  artifact: StudioArtifact;
}

// ============================================================================
// Kudula User Intelligence (KUI — KUDULA-STR-005)
// Active Scope: Phases 0, 1, and 2
// Architecture Prepared: Phases 3, 4, 5, and 6 (Extensible Contracts Only)
// ============================================================================

/** Strict 4-state epistemic separation (KUDULA-STR-005 §6.3) */
export type KuiEpistemicState = 'declared' | 'observed' | 'inferred' | 'validated';

/** Canonical 10 learning preference dimensions (KUDULA-STR-005 §4.3) */
export type KuiLearningFormatPreference =
  | 'text'
  | 'visual_diagrams'
  | 'audio_voice'
  | 'video'
  | 'practical_examples'
  | 'interactive_exercises'
  | 'step_by_step'
  | 'ai_conversation'
  | 'projects'
  | 'autonomous_exploration';

export type KuiPreferredDepth = 'concise' | 'balanced' | 'deep';
export type KuiPreferredPace = 'guided' | 'steady' | 'accelerated';

/** Howard Gardner's 9 Multiple Intelligences dimensions (exploratory only, §4.4) */
export type MultipleIntelligenceKey =
  | 'linguistic'
  | 'logical_mathematical'
  | 'visual_spatial'
  | 'musical'
  | 'bodily_kinesthetic'
  | 'interpersonal'
  | 'intrapersonal'
  | 'naturalistic'
  | 'existential';

/** John Holland's 6 RIASEC interest dimensions (exploratory only, §4.5) */
export type RiasecKey = 'R' | 'I' | 'A' | 'S' | 'E' | 'C';

export type KuiAssessmentKind = 'multiple_intelligences' | 'riasec';

export interface KuiAssessmentItemOption {
  value: number;
  label: string;
}

export interface KuiAssessmentItemSpec {
  id: string;
  dimensionKey: MultipleIntelligenceKey | RiasecKey;
  dimensionLabel: string;
  prompt: string;
  exampleHint: string;
  colorToken?: string;
}

export interface KuiAssessmentDefinition {
  kind: KuiAssessmentKind;
  version: string;
  title: string;
  subtitle: string;
  estimatedSeconds: number;
  exploratoryDisclaimer: string;
  items: KuiAssessmentItemSpec[];
}

export interface KuiDimensionScore {
  key: string;
  label: string;
  score: number; // 0..100 normalized exploratory affinity
  insight: string;
}

/** Stored in dedicated assessment repository (separated from account & telemetry) */
export interface KuiAssessmentRecord {
  id: string;
  userId: string;
  kind: KuiAssessmentKind;
  assessmentVersion: string;
  answers: Record<string, number>;
  scores: KuiDimensionScore[];
  topDimensions: KuiDimensionScore[];
  /** Present for RIASEC (e.g. "I-A-E") */
  riasecCode?: string;
  summaryInsight: string;
  epistemicState: 'declared';
  completedAt: string;
}

/** Canonical behavioral telemetry event schema (KUDULA-STR-005 §6.4) */
export type KuiBehavioralEventType =
  | 'tutor_question'
  | 'tutor_simplify'
  | 'tutor_example'
  | 'tutor_deepen'
  | 'tutor_exercise'
  | 'tutor_compare'
  | 'format_selected'
  | 'voice_session_completed'
  | 'document_opened'
  | 'artifact_saved'
  | 'summary_generated'
  | 'mindmap_generated'
  | 'lesson_completed';

export type KuiModuleName =
  | 'onboarding'
  | 'dashboard'
  | 'library'
  | 'studio'
  | 'tutor_kudu'
  | 'kudu_voice'
  | 'career'
  | 'settings';

export interface KuiBehavioralEvent {
  eventId: string;
  userId: string;
  eventType: KuiBehavioralEventType;
  timestamp: string;
  module: KuiModuleName;
  activityId?: string;
  contextId?: string;
  sessionId?: string;
  properties: Record<string, string | number | boolean>;
  source: 'frontend' | 'backend';
  consentContext: {
    behavioralPersonalization: boolean;
    minorEnhancedProtection: boolean;
  };
  schemaVersion: 'kui-event-v1';
}

export interface KuiDeclaredPreferences {
  preferredFormats: KuiLearningFormatPreference[];
  preferredDepth: KuiPreferredDepth;
  preferredPace: KuiPreferredPace;
  motivationFocus: string;
  epistemicState: 'declared';
  origin: 'onboarding' | 'settings' | 'default';
  updatedAt: string;
}

export interface KuiObservedSummary {
  epistemicState: 'observed';
  totalSignals: number;
  windowDays: number;
  topUsedFormats: Array<{
    format: string;
    label: string;
    count: number;
  }>;
  supportCounts: {
    simplify: number;
    example: number;
    exercise: number;
    compare: number;
    voiceSessions: number;
    summaries: number;
    mindmaps: number;
    artifacts: number;
  };
  lastEventAt?: string;
}

export type KuiInferenceKind =
  | 'declared_vs_observed_format'
  | 'recurring_support_style'
  | 'voice_modality_affinity'
  | 'structured_synthesis_affinity';

/** Multi-signal hypothesis — NEVER generated from isolated single events (§5.3) */
export interface KuiInferredHypothesis {
  id: string;
  userId: string;
  kind: KuiInferenceKind;
  title: string;
  description: string;
  epistemicState: 'inferred';
  confidence: number; // 0.5..0.95
  signalCount: number;
  minSignalsRequired: number;
  windowDays: number;
  originSignals: string[];
  declaredValue?: string;
  observedValue?: string;
  tutorAdaptationHint: string;
  status: 'active' | 'accepted' | 'dismissed';
  createdAt: string;
  updatedAt: string;
}

/** Explicit consent & privacy record (KUDULA-STR-005 §7) */
export interface KuiConsentRecord {
  userId: string;
  essentialLearningProfile: true;
  behavioralPersonalization: boolean;
  exploratoryAssessmentsConsent: boolean;
  minorEnhancedProtection: boolean;
  updatedAt: string;
}

/** Audit trail entry for transparency & governance (Fase 0) */
export interface KuiProfileUpdateLogEntry {
  id: string;
  userId: string;
  timestamp: string;
  action:
    | 'profile_initialized'
    | 'preferences_updated'
    | 'assessment_completed'
    | 'inference_generated'
    | 'inference_reviewed'
    | 'consent_updated'
    | 'behavioral_data_cleared';
  actor: 'user' | 'system';
  affectedLayer: 'declared' | 'observed' | 'inferred' | 'consent';
  summary: string;
}

/** Immediate productive insight shown to the user during onboarding & dashboard */
export interface KuiImmediateInsight {
  headline: string;
  summary: string;
  tutorCalibrationBullets: string[];
  exploratoryNote: string;
  completionScore: number; // 0..100 for gentle progress indication
  pendingExplorations: KuiAssessmentKind[];
}

// --- Phases 3, 4, 5 & 6 Extensible Architecture Contracts (Prepared, No Premature UI) ---

/** Fase 3 — Learning Intelligence Integration (Mastery, Baseline, Gaps, Smart Revision) */
export interface KuiKnowledgeBaselineRecord {
  id: string;
  userId: string;
  domain: string;
  levelLabel: string;
  epistemicState: 'validated';
  assessedAt: string;
}

export interface KuiDomainMasteryEvidence {
  domain: string;
  masteryScore: number; // 0..100 backed by validated assessments
  evidenceCount: number;
  lastValidatedAt: string;
  epistemicState: 'validated';
}

export interface KuiLearningGapSignal {
  id: string;
  domain: string;
  concept: string;
  severity: 'low' | 'medium' | 'high';
  recommendedRevisionAction: string;
  detectedAt: string;
}

/** Fase 4 — Adaptive Learning & Course Personalization */
export interface KuiAdaptiveInterventionPolicy {
  policyVersion: string;
  preferredExplanationOrder: ('example_first' | 'concept_first' | 'visual_first' | 'step_by_step')[];
  difficultyAdjustmentMode: 'conservative' | 'balanced' | 'progressive';
  minorSafeGuardrails: boolean;
}

export interface KuiInterventionEffectivenessRecord {
  interventionId: string;
  strategy: string;
  outcome: 'improved' | 'neutral' | 'needs_retry';
  recordedAt: string;
}

/** Fase 5 — Career Intelligence & Voice Integration */
export interface KuiCareerCompetencyBridgeContract {
  riasecCode?: string;
  suggestedCareerTracks: string[];
  ikcReady: boolean;
  mickReady: boolean;
  voiceOralSignalsReady: boolean;
}

/** Fase 6 — Institutional & Corporate Intelligence with Strict Privacy Firewall */
export interface KuiOrganizationTenantScope {
  organizationId: string;
  cohortId?: string;
  anonymityKThreshold: number; // minimum cohort size before any aggregate metric can be exposed
}

export interface KuiAggregatedInstitutionalMetricContract {
  organizationId: string;
  cohortSize: number;
  privacyFirewallApplied: true;
  individualProfilesExposed: false;
  privateConversationsExposed: false;
  aggregatedFormatDistribution: Record<string, number>;
  generatedAt: string;
}

export interface KuiFuturePhaseReadiness {
  phase3LearningIntelligence: {
    status: 'architecture_ready';
    validatedEvidenceCount: number;
    baselineCount: number;
    gapSignalsCount: number;
  };
  phase4AdaptiveLearning: {
    status: 'architecture_ready';
    activePolicyPreview: KuiAdaptiveInterventionPolicy;
  };
  phase5CareerAndVoice: {
    status: 'architecture_ready';
    bridge: KuiCareerCompetencyBridgeContract;
  };
  phase6InstitutionalFirewall: {
    status: 'architecture_ready';
    privacyFirewallEnforced: true;
    minAnonymityCohortSize: number;
  };
}

/** Complete KUI API Payload */
export interface UserIntelligenceProfile {
  userId: string;
  schemaVersion: 'kui-v1';
  declared: {
    preferences: KuiDeclaredPreferences;
    multipleIntelligences: KuiAssessmentRecord | null;
    riasec: KuiAssessmentRecord | null;
  };
  observed: KuiObservedSummary;
  inferred: KuiInferredHypothesis[];
  /** Reserved for Phase 3 validated mastery & diagnostic evidence */
  validated: KuiDomainMasteryEvidence[];
  consent: KuiConsentRecord;
  immediateInsight: KuiImmediateInsight;
  silentTutorAdaptationActive: boolean;
  recentAuditLog: KuiProfileUpdateLogEntry[];
  futurePhaseReadiness: KuiFuturePhaseReadiness;
  updatedAt: string;
}

export interface KuiOverviewResponse {
  profile: UserIntelligenceProfile;
  catalog: {
    learningFormats: Array<{
      id: KuiLearningFormatPreference;
      label: string;
      shortDesc: string;
      tutorEffect: string;
    }>;
    assessments: Record<KuiAssessmentKind, KuiAssessmentDefinition>;
  };
}

// --- Sprint S9: SCR-24 Courses / AI Course Builder Básico ---

export type CourseStatus = 'draft' | 'generating' | 'ready_for_review' | 'approved';

export type CourseDifficultyLevel = 'beginner' | 'intermediate' | 'advanced';

export type CourseAudienceProfile =
  | 'general_education'
  | 'university'
  | 'professional'
  | 'autodidact';

export interface CourseSourceReference {
  documentId: string;
  documentTitle: string;
  pageNumbers?: number[];
  chunkIds?: string[];
  note?: string;
}

/** Table: courses */
export interface CourseRecord {
  id: string;
  ownerId: string;
  workspaceId: string | null;
  title: string;
  description: string;
  topic: string;
  targetAudience: CourseAudienceProfile;
  difficultyLevel: CourseDifficultyLevel;
  learningObjectives: string[];
  sourceDocumentIds: string[];
  sourceGaps: string[];
  status: CourseStatus;
  locale: AppLocale;
  modelUsed?: string;
  approvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Table: course_modules */
export interface CourseModuleRecord {
  id: string;
  courseId: string;
  title: string;
  description: string;
  objectives: string[];
  bloomFocus?: string;
  estimatedMinutes?: number;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
}

/** Table: course_lessons */
export interface CourseLessonRecord {
  id: string;
  moduleId: string;
  courseId: string;
  title: string;
  description: string;
  pedagogicalObjective: string;
  keyConcepts: string[];
  sourceReferences: CourseSourceReference[];
  practicalActivity?: string;
  estimatedMinutes?: number;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface CourseModuleWithLessons extends CourseModuleRecord {
  lessons: CourseLessonRecord[];
}

export interface CourseDetail {
  course: CourseRecord;
  modules: CourseModuleWithLessons[];
}

export interface CourseSummary {
  id: string;
  ownerId: string;
  workspaceId: string | null;
  title: string;
  description: string;
  topic: string;
  targetAudience: CourseAudienceProfile;
  difficultyLevel: CourseDifficultyLevel;
  status: CourseStatus;
  locale: AppLocale;
  sourceCount: number;
  moduleCount: number;
  lessonCount: number;
  approvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SuggestCourseObjectivesRequest {
  sourceDocumentIds: string[];
  title?: string;
  description?: string;
  topic?: string;
  targetAudience?: CourseAudienceProfile;
  difficultyLevel?: CourseDifficultyLevel;
}

export interface SuggestCourseObjectivesResponse {
  suggestedTitle: string;
  suggestedDescription: string;
  suggestedTopic: string;
  learningObjectives: string[];
  detectedConcepts: string[];
  sourceGaps: string[];
  sourceCoverageWarning?: string;
  locale: AppLocale;
  modelUsed: string;
}

export interface GenerateCourseRequest {
  workspaceId?: string | null;
  sourceDocumentIds: string[];
  title?: string;
  description?: string;
  topic?: string;
  targetAudience: CourseAudienceProfile;
  difficultyLevel: CourseDifficultyLevel;
  learningObjectives: string[];
}

export interface GenerateCourseResponse {
  proposal: CourseDetail;
  sourceCoverageWarning?: string;
  modelUsed: string;
  latencyMs: number;
}

export interface SaveCourseModuleInput {
  id?: string;
  title: string;
  description: string;
  objectives: string[];
  bloomFocus?: string;
  estimatedMinutes?: number;
  lessons: Array<{
    id?: string;
    title: string;
    description: string;
    pedagogicalObjective: string;
    keyConcepts: string[];
    sourceReferences: CourseSourceReference[];
    practicalActivity?: string;
    estimatedMinutes?: number;
  }>;
}

export interface SaveCoursePayload {
  workspaceId?: string | null;
  title: string;
  description: string;
  topic: string;
  targetAudience: CourseAudienceProfile;
  difficultyLevel: CourseDifficultyLevel;
  learningObjectives: string[];
  sourceDocumentIds: string[];
  sourceGaps?: string[];
  status?: Exclude<CourseStatus, 'generating'>;
  locale?: AppLocale;
  modelUsed?: string;
  modules: SaveCourseModuleInput[];
}

// ============================================================================
// Sprint S10: SCR-35 Flashcards, SCR-36 Multiple Choice Quiz,
// SCR-37 Justified Answers & Socratic Feedback, Lesson Progress & Telemetry
// ============================================================================

export type LearningExerciseType = 'flashcards' | 'multiple_choice_quiz';

export type LearningExerciseOriginType = 'lesson' | 'module' | 'course' | 'document';

export type LearningExerciseStatus = 'ready' | 'archived';

export type FlashcardKnowledgeFocus =
  | 'mixed'
  | 'definitions'
  | 'concepts'
  | 'relationships'
  | 'application';

export type FlashcardRecallRating = 'known' | 'needs_review';

export type QuizOptionId = 'A' | 'B' | 'C' | 'D';

export type QuizConfidenceLevel = 'certain' | 'fairly_sure' | 'guessing';

export type LessonProgressStatus = 'no_activities' | 'not_started' | 'in_progress' | 'completed';

export type LearningTelemetryEventType =
  | 'exercise_opened'
  | 'exercise_started'
  | 'question_presented'
  | 'answer_selected'
  | 'answer_submitted'
  | 'answer_correct'
  | 'answer_incorrect'
  | 'feedback_viewed'
  | 'flashcard_revealed'
  | 'flashcard_known'
  | 'flashcard_needs_review'
  | 'exercise_completed'
  | 'lesson_progress_updated'
  | 'socratic_mode_enabled'
  | 'socratic_mode_disabled'
  | 'socratic_session_started'
  | 'socratic_question_asked'
  | 'socratic_answer_submitted'
  | 'socratic_hint_requested'
  | 'socratic_direct_answer_requested'
  | 'socratic_feedback_generated'
  | 'socratic_session_completed'
  | 'socratic_summary_generated'
  | 'learning_voice_session_started'
  | 'learning_voice_activity_selected'
  | 'learning_voice_student_response'
  | 'learning_voice_hint_requested'
  | 'learning_voice_direct_explanation_requested'
  | 'learning_voice_feedback_generated'
  | 'learning_voice_activity_completed'
  | 'learning_voice_session_ended';

export interface FlashcardItem {
  id: string;
  orderIndex: number;
  front: string;
  back: string;
  briefExplanation?: string;
  simpleExample?: string;
  conceptTag: string;
  difficultyLevel: CourseDifficultyLevel;
  sourceReference?: CourseSourceReference;
  /** Prepared for future spaced repetition integration without implementing FSRS in S10 */
  spacedRepetitionMeta?: {
    intervalDays?: number;
    reviewCount: number;
    lastRating?: FlashcardRecallRating;
  };
}

export interface QuizOptionItem {
  id: QuizOptionId;
  text: string;
}

/**
 * Full server-side quiz question with private answer key & SCR-37 validation proof.
 * NEVER sent directly to the browser for unanswered questions.
 */
export interface QuizQuestionServerRecord {
  id: string;
  orderIndex: number;
  prompt: string;
  options: [QuizOptionItem, QuizOptionItem, QuizOptionItem, QuizOptionItem];
  correctOptionId: QuizOptionId;
  correctJustification: string;
  optionExplanations: Record<QuizOptionId, string>;
  evaluatedConcept: string;
  difficultyLevel: CourseDifficultyLevel;
  socraticPrompt?: string;
  sourceReference?: CourseSourceReference;
  answerKeyValidated: true;
  validationNote?: string;
}

/**
 * Safe client-side representation of a quiz question BEFORE submission.
 * Intentionally omits correctOptionId, correctJustification, and optionExplanations.
 */
export interface QuizQuestionPublicView {
  id: string;
  orderIndex: number;
  prompt: string;
  options: [QuizOptionItem, QuizOptionItem, QuizOptionItem, QuizOptionItem];
  evaluatedConcept: string;
  difficultyLevel: CourseDifficultyLevel;
  sourceReference?: CourseSourceReference;
  answerKeyValidated: true;
}

/**
 * SCR-37 Pedagogical Feedback returned by server AFTER a question is submitted.
 */
export interface QuizQuestionFeedback {
  questionId: string;
  selectedOptionId: QuizOptionId;
  correctOptionId: QuizOptionId;
  isCorrect: boolean;
  confidenceLevel?: QuizConfidenceLevel;
  correctJustification: string;
  selectedOptionExplanation: string;
  optionExplanations: Record<QuizOptionId, string>;
  evaluatedConcept: string;
  conceptStatus: 'demonstrated' | 'needs_review';
  socraticPrompt?: string;
  nextRecommendedAction: string;
  sourceReference?: CourseSourceReference;
  answeredAt: string;
  responseTimeMs?: number;
}

export interface QuizValidationSummary {
  totalGenerated: number;
  validatedCount: number;
  rejectedCount: number;
  regeneratedAttempts: number;
  verifierModel?: string;
}

/** Table: learning_exercises (server-side authoritative record) */
export interface LearningExerciseRecord {
  id: string;
  ownerId: string;
  workspaceId: string | null;
  courseId: string | null;
  moduleId: string | null;
  lessonId: string | null;
  sourceDocumentIds: string[];
  originType: LearningExerciseOriginType;
  originTitle: string;
  exerciseType: LearningExerciseType;
  title: string;
  description: string;
  difficultyLevel: CourseDifficultyLevel;
  locale: AppLocale;
  knowledgeFocus?: FlashcardKnowledgeFocus;
  requiredForCompletion: boolean;
  status: LearningExerciseStatus;
  modelUsed?: string;
  sourceGaps: string[];
  sourceCoverageWarning?: string;
  validationSummary?: QuizValidationSummary;
  flashcards?: FlashcardItem[];
  quizQuestions?: QuizQuestionServerRecord[];
  createdAt: string;
  updatedAt: string;
}

/** Client-safe view of a learning exercise (never leaks unsubmitted quiz answer keys) */
export interface LearningExerciseClientView
  extends Omit<LearningExerciseRecord, 'quizQuestions'> {
  itemCount: number;
  quizQuestions?: QuizQuestionPublicView[];
  /** Previously submitted feedback for the active/latest attempt of this user */
  latestAttempt?: LearningExerciseAttemptRecord | null;
  attemptCount: number;
  completedAttemptCount: number;
  bestScorePercent: number | null;
}

export interface QuizAnswerSubmissionRecord {
  questionId: string;
  selectedOptionId: QuizOptionId;
  correctOptionId: QuizOptionId;
  isCorrect: boolean;
  confidenceLevel?: QuizConfidenceLevel;
  answeredAt: string;
  responseTimeMs?: number;
  feedback: QuizQuestionFeedback;
}

export interface FlashcardReviewRecord {
  cardId: string;
  rating: FlashcardRecallRating;
  reviewedAt: string;
  responseTimeMs?: number;
}

/** Table: learning_exercise_attempts (separated from exercise definition to preserve attempt history) */
export interface LearningExerciseAttemptRecord {
  id: string;
  exerciseId: string;
  ownerId: string;
  courseId: string | null;
  moduleId: string | null;
  lessonId: string | null;
  exerciseType: LearningExerciseType;
  attemptNumber: number;
  status: 'in_progress' | 'completed';
  startedAt: string;
  completedAt: string | null;
  durationSeconds: number;
  totalItems: number;
  answeredItems: number;
  correctItems: number;
  scorePercent: number;
  needsReviewItemIds: string[];
  quizAnswers: QuizAnswerSubmissionRecord[];
  flashcardReviews: FlashcardReviewRecord[];
  createdAt: string;
  updatedAt: string;
}

/** Table: lesson_progress (computed authoritatively on the server) */
export interface LessonProgressRecord {
  id: string;
  ownerId: string;
  courseId: string;
  moduleId: string;
  lessonId: string;
  completedRequiredExerciseIds: string[];
  requiredExercisesCompleted: number;
  totalRequiredExercises: number;
  progressPercent: number;
  status: LessonProgressStatus;
  bestQuizScorePercent: number | null;
  flashcardMasteryPercent: number | null;
  completedAt: string | null;
  updatedAt: string;
}

/** Table: learning_telemetry_events (basic Sprint S10 learning telemetry) */
export interface LearningTelemetryEventRecord {
  id: string;
  userId: string;
  courseId: string | null;
  moduleId: string | null;
  lessonId: string | null;
  exerciseId: string | null;
  eventType: LearningTelemetryEventType;
  result?: string;
  durationMs?: number;
  timestamp: string;
}

// --- Sprint S10 API Request / Response Contracts ---

export interface GenerateFlashcardsRequest {
  workspaceId?: string | null;
  originType: LearningExerciseOriginType;
  courseId?: string | null;
  moduleId?: string | null;
  lessonId?: string | null;
  sourceDocumentIds?: string[];
  cardCount: number;
  difficultyLevel: CourseDifficultyLevel;
  locale?: AppLocale;
  knowledgeFocus?: FlashcardKnowledgeFocus;
  requiredForCompletion?: boolean;
}

export interface GenerateQuizRequest {
  workspaceId?: string | null;
  originType: LearningExerciseOriginType;
  courseId?: string | null;
  moduleId?: string | null;
  lessonId?: string | null;
  sourceDocumentIds?: string[];
  questionCount: number;
  difficultyLevel: CourseDifficultyLevel;
  locale?: AppLocale;
  requiredForCompletion?: boolean;
}

export interface SubmitQuizAnswerRequest {
  attemptId?: string;
  questionId: string;
  selectedOptionId: QuizOptionId;
  confidenceLevel?: QuizConfidenceLevel;
  responseTimeMs?: number;
}

export interface SubmitQuizAnswerResponse {
  attempt: LearningExerciseAttemptRecord;
  feedback: QuizQuestionFeedback;
  lessonProgress: LessonProgressRecord | null;
}

export interface CompleteQuizAttemptRequest {
  attemptId: string;
  durationSeconds?: number;
}

export interface CompleteQuizAttemptResponse {
  attempt: LearningExerciseAttemptRecord;
  conceptsDemonstrated: string[];
  conceptsToReview: string[];
  lessonProgress: LessonProgressRecord | null;
}

export interface RecordFlashcardReviewRequest {
  attemptId?: string;
  cardId: string;
  rating: FlashcardRecallRating;
  responseTimeMs?: number;
}

export interface RecordFlashcardReviewResponse {
  attempt: LearningExerciseAttemptRecord;
  lessonProgress: LessonProgressRecord | null;
}

export interface CompleteFlashcardSessionRequest {
  attemptId: string;
  durationSeconds?: number;
}

export interface CompleteFlashcardSessionResponse {
  attempt: LearningExerciseAttemptRecord;
  lessonProgress: LessonProgressRecord | null;
}

export interface RecordLearningTelemetryRequest {
  courseId?: string | null;
  moduleId?: string | null;
  lessonId?: string | null;
  exerciseId?: string | null;
  eventType: LearningTelemetryEventType;
  result?: string;
  durationMs?: number;
}

export interface CourseProgressOverviewResponse {
  courseId: string;
  lessons: LessonProgressRecord[];
  overallProgressPercent: number;
  completedLessonsCount: number;
  totalLessonsWithActivities: number;
}

// ============================================================================
// Bloco 1 — Motor de Estudo Rápido (Modo Exame)
// ============================================================================

export type ExamModeKind = 'solve_exam' | 'qa_20' | 'revision_sheet';

export interface ExamModeLaunchPayload {
  mode: ExamModeKind;
  documentId: string;
  examDocumentId?: string;
  examQuestionsText?: string;
  autoRun?: boolean;
}

export interface ExamModeGenerateRequest {
  mode: ExamModeKind;
  documentId: string;
  examDocumentId?: string;
  examQuestionsText?: string;
  locale?: AppLocale;
}

export interface ExamModeGeneratedMaterial {
  id: string;
  mode: ExamModeKind;
  title: string;
  documentId: string;
  documentTitle: string;
  examDocumentId?: string;
  examDocumentTitle?: string;
  contentMarkdown: string;
  citations: StudioCitation[];
  modelUsed: string;
  latencyMs: number;
  generatedAt: string;
  isFreePreview?: boolean;
  previewNote?: string;
}

// ============================================================================
// Bloco 2 — Monetização Local (Passe de 7 Dias + Checkout Multicaixa Express)
// ============================================================================

export type MonetizationPlanId = 'free' | 'exam_pass_7d' | 'essential' | 'pro' | 'premium';
export type PaidMonetizationPlanId = 'exam_pass_7d' | 'essential' | 'pro' | 'premium';
export type PrepaidPlanTier = 'free' | 'exam_mode' | 'academic' | 'pro' | 'premium';
export type PaymentProofStatus = 'pending_verification' | 'approved' | 'rejected';
export type UserBillingStatus =
  | 'free'
  | 'pending_verification'
  | 'active'
  | 'expired'
  | 'rejected';

export interface BillingPlanLimits {
  maxDocuments: number;
  maxPagesPerDocument: number;
  maxExamSolves: number;
  maxExamMaterials: number;
  maxVoiceSeconds: number;
  maxTutorMessagesPerDay: number;
  examModePreviewOnly: boolean;
  pdfExportAllowed: boolean;
  qaQuestionCount: number;
  examSolveMaxQuestions: number | null;
}

export interface BillingUsageSummary {
  documentsCount: number;
  examSolvesUsed: number;
  examMaterialsUsed: number;
  voiceSecondsUsed: number;
  tutorMessagesToday: number;
}

export interface PaymentProofRecord {
  id: string;
  userId: string;
  planId: PaidMonetizationPlanId;
  planName: string;
  amountKz: number;
  referenceCode: string;
  proofUrl: string;
  proofMimeType: string;
  proofFilename: string;
  payerPhone: string | null;
  status: PaymentProofStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  expiresAt: string;
}

export interface AdminPaymentProofRecord extends PaymentProofRecord {
  userName: string;
  userEmail: string;
  userInstitution: string | null;
}

export interface BillingStatusSnapshot {
  planCode: MonetizationPlanId;
  planTier: PrepaidPlanTier;
  planName: string;
  status: UserBillingStatus;
  startedAt: string | null;
  expiresAt: string | null;
  autoRenew: false;
  remainingHours: number | null;
  remainingDays: number | null;
  isUnlimited?: boolean;
  wasPreviouslyPaid?: boolean;
  lastPaidPlanTier?: PrepaidPlanTier | null;
  lastExpiredAt?: string | null;
  downgradedToFreeNow?: boolean;
  isAdmin: boolean;
  limits: BillingPlanLimits;
  usage: BillingUsageSummary;
  latestProof: PaymentProofRecord | null;
  paymentProofs: PaymentProofRecord[];
  paymentInstructions?: {
    phone: string;
    iban: string;
    holder: string;
  };
}

// ============================================================================
// Admin Console (/admin) — Métricas, Gestão de Utilizadores & Telemetria
// ============================================================================

export interface AdminPlanBreakdownItem {
  planCode: MonetizationPlanId;
  planName: string;
  activeCount: number;
  revenueKz: number;
}

export interface AdminDailySignupPoint {
  date: string;
  count: number;
}

export type AdminAccountScope = 'real' | 'demo' | 'all';

export interface AdminOverviewMetrics {
  includeTestAccounts: boolean;
  scope?: AdminAccountScope;
  totalUsers: number;
  realUsersCount: number;
  testUsersCount: number;
  newUsersLast7Days: number;
  totalDocuments: number;
  examModeGenerations: number;
  studioSessionsCount: number;
  telemetryEventsCount: number;
  confirmedRevenueKz: number;
  activeSubscriptionsCount: number;
  pendingProofsCount: number;
  planBreakdown: AdminPlanBreakdownItem[];
  dailySignups7d: AdminDailySignupPoint[];
  generatedAt: string;
}

export type AdminSubscriptionPlanInput =
  | 'free'
  | 'pass_7d'
  | 'exam_pass_7d'
  | 'essential'
  | 'pro'
  | 'premium';

export type AdminSubscriptionDuration = '7d' | '30d' | '90d' | '365d' | 'unlimited' | 'revoke';

export interface AdminManageSubscriptionInput {
  planCode?: AdminSubscriptionPlanInput;
  plan_code?: AdminSubscriptionPlanInput;
  duration?: AdminSubscriptionDuration;
  days?: 7 | 30 | 90 | 365;
  reason?: string;
  note?: string;
  confirmed?: boolean;
}

export interface AdminUserRecord {
  id: string;
  memberNumber: number | null;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  institution: string;
  createdAt: string;
  planCode: MonetizationPlanId;
  planName: string;
  planStatus: UserBillingStatus;
  planStartedAt: string | null;
  planExpiresAt: string | null;
  isUnlimited: boolean;
  subscriptionSource: string | null;
  documentsCount: number;
  isTestAccount: boolean;
  isDemo?: boolean;
  expiresAt?: string | null;
}

export interface AdminUsersListResponse {
  items: AdminUserRecord[];
  total: number;
  includeTestAccounts: boolean;
  scope?: AdminAccountScope;
}

export interface AdminDisciplineStat {
  label: string;
  category: 'discipline' | 'topic';
  count: number;
}

export interface AdminTelemetryEventRow {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  eventType: string;
  courseTitle: string | null;
  lessonTitle: string | null;
  scorePercent: number | null;
  durationSeconds: number | null;
  createdAt: string;
}

export interface AdminTelemetryOverview {
  includeTestAccounts: boolean;
  scope?: AdminAccountScope;
  totalEvents: number;
  totalLessonsTracked: number;
  completedLessonsCount: number;
  averageQuizScore: number | null;
  topDisciplines: AdminDisciplineStat[];
  topTopics: AdminDisciplineStat[];
  eventTypeBreakdown: Array<{ eventType: string; count: number }>;
  recentEvents: AdminTelemetryEventRow[];
  generatedAt: string;
}

// ============================================================================
// Painel Institucional / Corporativo — FASE 1 (MVP Piloto, Multi-Org Nativo)
// ============================================================================

export type OrgType = 'corporate' | 'university' | 'academy';

export type OrgPlanTier = 'pilot' | 'institutional' | 'corporate' | 'enterprise';

/**
 * 4 níveis hierárquicos da Fase 1 + extensível na base para 'owner' e 'analyst'.
 */
export type OrgMemberRole =
  | 'org_admin'
  | 'dept_manager'
  | 'dept_supervisor'
  | 'member'
  | 'owner'
  | 'analyst';

export type MissionProgressStatus = 'pending' | 'in_progress' | 'completed' | 'overdue';

export type ReadinessStatus = 'apto' | 'at_risk' | 'in_progress';

export type DepartmentLearningEventType = 'question' | 'quiz_error';

export interface OrgEnabledModules {
  join_code: boolean;
  vouchers: boolean;
  thesis_audit: boolean;
}

export interface InstitutionalMembership {
  membershipId: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  orgType: OrgType;
  planTier: OrgPlanTier;
  maxSeats: number;
  activeSeatsCount: number;
  pilotExpiresAt: string | null;
  pilotDaysRemaining: number | null;
  isPilotExpired: boolean;
  enabledModules: OrgEnabledModules;
  pilotLimits: PilotLimitsConfig;
  pilotUsage?: PilotUsageSnapshot;
  departmentId: string | null;
  departmentName: string | null;
  role: OrgMemberRole;
  supervisorId: string | null;
  isActive: boolean;
  joinedAt: string;
}

export interface PilotLimitsConfig {
  tutor_messages_per_user_daily: number;
  quizzes_per_user_daily: number;
  max_official_pdfs: number;
  max_pdf_size_mb: number;
  org_ai_questions_monthly: number;
  org_quizzes_monthly: number;
}

export interface PilotUsageSnapshot {
  officialPdfsCount: number;
  orgAiQuestionsLast30d: number;
  orgQuizzesLast30d: number;
  userTutorMessagesToday?: number;
  userQuizzesToday?: number;
  orgAiCapReached: boolean;
  orgQuestionsCapReached: boolean;
  orgQuizzesCapReached: boolean;
  officialPdfsCapReached: boolean;
}

export interface InstitutionalDepartmentOption {
  id: string;
  name: string;
  slug: string;
}

export interface InstitutionalContextResponse {
  memberships: InstitutionalMembership[];
  activeMembership: InstitutionalMembership | null;
  accessibleDepartments: InstitutionalDepartmentOption[];
  canViewExecutive: boolean;
  canManageMissions: boolean;
  canViewAlerts: boolean;
  canManageTeam: boolean;
  canCreateDepartments: boolean;
  canManageLibrary: boolean;
  canViewHeatmap: boolean;
  canUseUniversityModule: boolean;
  canManageJoinCodes: boolean;
  canManageVouchers: boolean;
  canViewThesisAudits: boolean;
  isPilotReadOnly: boolean;
}

export interface DepartmentComparativeRow {
  departmentId: string;
  departmentName: string;
  leadName: string;
  leadRoleLabel: string;
  activeMembersCount: number;
  completionRatePercent: number;
  averageScore: number | null;
  atRiskCount: number;
}

export interface InstitutionalExecutiveOverview {
  organizationId: string;
  organizationName: string;
  orgType: OrgType;
  planTier: OrgPlanTier;
  maxSeats: number;
  kpis: {
    totalDepartments: number;
    activeMembers: number;
    globalOnTimeCompletionPercent: number;
    overallAverageScore: number | null;
  };
  departments: DepartmentComparativeRow[];
  generatedAt: string;
}

export interface InstitutionalMissionSummary {
  id: string;
  organizationId: string;
  departmentId: string;
  documentId: string;
  documentTitle: string;
  documentVersionLabel: string;
  title: string;
  description?: string | null;
  minScore: number;
  dueAt: string;
  createdBy: string;
  createdAt: string;
  isActive: boolean;
}

export interface DepartmentMemberProgressRow {
  userId: string;
  memberName: string;
  memberEmail: string;
  role: OrgMemberRole;
  supervisorId: string | null;
  supervisorName: string | null;
  missionId: string | null;
  missionTitle: string | null;
  minScore: number;
  status: MissionProgressStatus | null;
  bestScore: number;
  attempts: number;
  readiness: ReadinessStatus;
  lastAccessAt: string | null;
  daysInactive: number | null;
  completedAt: string | null;
}

export interface DepartmentDetailResponse {
  organizationId: string;
  organizationName: string;
  orgType: OrgType;
  departmentId: string;
  departmentName: string;
  viewerRole: OrgMemberRole;
  scopedToSupervisorTeam: boolean;
  kpis: {
    activeMembers: number;
    currentMissionCompletionPercent: number;
    averageScore: number | null;
  };
  activeMission: InstitutionalMissionSummary | null;
  missions: InstitutionalMissionSummary[];
  members: DepartmentMemberProgressRow[];
  generatedAt: string;
}

export interface CriticalTopicStat {
  topic: string;
  errorCount: number;
  affectedMembers: number;
  departmentName: string | null;
}

export interface RiskAlertItem {
  userId: string;
  memberName: string;
  memberEmail: string;
  departmentId: string;
  departmentName: string;
  missionTitle: string | null;
  reasons: Array<'inactive_5d' | 'low_score_attempts'>;
  daysInactive: number | null;
  bestScore: number;
  minScore: number;
  attempts: number;
  lastAccessAt: string | null;
}

export interface InstitutionalAlertsResponse {
  organizationId: string;
  organizationName: string;
  orgType: OrgType;
  departmentId: string | null;
  departmentName: string | null;
  topErrorTopics: CriticalTopicStat[];
  riskAlerts: RiskAlertItem[];
  tutorKuduQuestionsCount: number;
  generatedAt: string;
}

export interface OfficialDocumentOption {
  id: string;
  title: string;
  originalFilename: string;
  versionLabel: string;
  discipline: string;
  organizationId?: string | null;
  departmentId: string | null;
  isOfficial: boolean;
  createdAt?: string;
  updatedAt: string;
}

export interface InstitutionalAssignableMemberOption {
  userId: string;
  name: string;
  email: string;
  departmentId: string;
}

export interface CreateMissionInput {
  title: string;
  description?: string;
  documentId: string;
  minScore: number;
  dueAt: string;
  assigneeUserId?: string;
}

export interface CreateMissionResponse {
  mission: InstitutionalMissionSummary;
  assignedMembersCount: number;
  assignedMemberName?: string | null;
}

export interface MemberMissionItem {
  missionId: string;
  title: string;
  description?: string | null;
  departmentName: string;
  documentId: string;
  documentTitle: string;
  documentVersionLabel: string;
  minScore: number;
  dueAt: string;
  status: MissionProgressStatus;
  bestScore: number;
  attempts: number;
  readiness: ReadinessStatus;
  lastAccessAt: string | null;
  completedAt: string | null;
}

export interface MemberMissionsResponse {
  organizationId: string;
  organizationName: string;
  orgType: OrgType;
  departmentName: string | null;
  missions: MemberMissionItem[];
  officialDocuments: OfficialDocumentOption[];
  generatedAt: string;
}

// --- Phase 2: Governance, Team & Departments, Official Library ---

export interface InstitutionalDepartmentSummary {
  id: string;
  name: string;
  slug: string;
  managerUserId: string | null;
  managerName: string | null;
  activeMembersCount: number;
  revokedMembersCount: number;
  joinCode: string | null;
  joinCodeActive: boolean;
}

export interface InstitutionalTeamMemberRow {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  role: OrgMemberRole;
  departmentId: string | null;
  departmentName: string | null;
  supervisorId: string | null;
  supervisorName: string | null;
  isActive: boolean;
  joinedAt: string;
  canToggleStatus: boolean;
}

export interface InstitutionalSupervisorOption {
  userId: string;
  name: string;
  email: string;
  role: OrgMemberRole;
  departmentId: string | null;
}

export interface InstitutionalTeamManagementResponse {
  organizationId: string;
  organizationName: string;
  orgType: OrgType;
  planTier: OrgPlanTier;
  viewerRole: OrgMemberRole;
  viewerDepartmentId: string | null;
  canCreateDepartments: boolean;
  assignableRoles: OrgMemberRole[];
  seats: {
    activeCount: number;
    revokedCount: number;
    maxSeats: number;
    availableSeats: number;
  };
  departments: InstitutionalDepartmentSummary[];
  supervisors: InstitutionalSupervisorOption[];
  members: InstitutionalTeamMemberRow[];
  generatedAt: string;
}

export interface CreateDepartmentInput {
  name: string;
}

export interface CreateDepartmentResponse {
  department: InstitutionalDepartmentSummary;
}

export interface AddOrganizationMemberInput {
  name: string;
  email: string;
  role: 'org_admin' | 'dept_manager' | 'dept_supervisor' | 'member';
  departmentId?: string | null;
  supervisorId?: string | null;
}

export interface AddOrganizationMemberResponse {
  member: InstitutionalTeamMemberRow;
  createdNewUserAccount: boolean;
  activeSeatsCount: number;
  maxSeats: number;
}

export interface UpdateMemberStatusResponse {
  member: InstitutionalTeamMemberRow;
  activeSeatsCount: number;
  maxSeats: number;
}

export interface InstitutionalLibraryDocumentRow {
  id: string;
  title: string;
  originalFilename: string;
  departmentId: string | null;
  departmentName: string;
  versionLabel: string;
  isOfficial: boolean;
  associatedMissionsCount: number;
  uploadedAt: string;
  updatedAt: string;
}

export interface InstitutionalLibraryResponse {
  organizationId: string;
  organizationName: string;
  orgType: OrgType;
  viewerRole: OrgMemberRole;
  accessibleDepartments: InstitutionalDepartmentOption[];
  documents: InstitutionalLibraryDocumentRow[];
  counts: {
    total: number;
    official: number;
    archived: number;
  };
  generatedAt: string;
}

export interface UploadOfficialManualInput {
  title: string;
  departmentId: string;
  versionLabel: string;
  file?: File | null;
  summaryText?: string;
}

export interface UploadOfficialManualResponse {
  document: InstitutionalLibraryDocumentRow;
}

export interface ArchiveOfficialManualInput {
  replacementTitle?: string;
  replacementVersionLabel?: string;
  replacementFile?: File | null;
}

export interface ArchiveOfficialManualResponse {
  archivedDocument: InstitutionalLibraryDocumentRow;
  replacementDocument: InstitutionalLibraryDocumentRow | null;
}

// --- Phase 3: Corporate Scale — Competency Heatmap & Executive Reports ---

export type HeatmapPeriodFilter = '30d' | '90d' | 'all';

export type HeatmapMasteryStatus = 'mastered' | 'developing' | 'critical' | 'not_evaluated';

export interface InstitutionalHeatmapMissionOption {
  id: string;
  title: string;
  departmentId: string;
  departmentName: string;
  documentTitle: string;
  documentVersionLabel: string;
  minScore: number;
}

export interface InstitutionalHeatmapTopicColumn {
  id: string;
  topic: string;
  departmentId: string;
  departmentName: string;
  averageMasteryPct: number | null;
  errorCount: number;
  questionCount: number;
  evaluatedCount: number;
}

export interface InstitutionalHeatmapCell {
  topicId: string;
  topic: string;
  scorePercent: number | null;
  status: HeatmapMasteryStatus;
  attempts: number;
  errorCount: number;
  questionCount: number;
  lastEvaluatedAt: string | null;
  missionTitle: string | null;
}

export interface InstitutionalHeatmapMemberRow {
  userId: string;
  memberName: string;
  memberEmail: string;
  departmentId: string | null;
  departmentName: string;
  supervisorName: string | null;
  overallBestScore: number | null;
  totalAttempts: number;
  readiness: ReadinessStatus;
  lastAccessAt: string | null;
  cells: Record<string, InstitutionalHeatmapCell>;
}

export interface InstitutionalReportExportRow {
  userId: string;
  memberName: string;
  memberEmail: string;
  departmentName: string;
  supervisorName: string;
  missionTitle: string;
  status: MissionProgressStatus | null;
  bestScore: number;
  minScore: number;
  attempts: number;
  readiness: ReadinessStatus;
  lastAccessAt: string | null;
}

export interface InstitutionalHeatmapTopCriticalTopic {
  topic: string;
  departmentName: string;
  errorCount: number;
  questionCount: number;
  affectedMembersCount: number;
  averageMasteryPct: number | null;
}

export interface InstitutionalHeatmapResponse {
  organizationId: string;
  organizationName: string;
  orgType: OrgType;
  viewerRole: OrgMemberRole;
  scopedToSupervisorTeam: boolean;
  filters: {
    departmentId: string | null;
    departmentName: string | null;
    missionId: string | null;
    missionTitle: string | null;
    period: HeatmapPeriodFilter;
  };
  accessibleDepartments: InstitutionalDepartmentOption[];
  availableMissions: InstitutionalHeatmapMissionOption[];
  kpis: {
    activeMembersCount: number;
    evaluatedMembersCount: number;
    readyMembersCount: number;
    readinessRatePct: number;
    averageScorePct: number | null;
    criticalGapsCount: number;
    totalTopicsCount: number;
  };
  topics: InstitutionalHeatmapTopicColumn[];
  rows: InstitutionalHeatmapMemberRow[];
  topCriticalTopics: InstitutionalHeatmapTopCriticalTopic[];
  exportRows: InstitutionalReportExportRow[];
  generatedAt: string;
}

// --- University / B2B2C Extensions (Join Codes, Vouchers & CSV Batch, TCC Audit & Pre-Defense) ---

export type PlanTier = 'free' | 'exam_mode' | 'academic' | 'pro' | 'premium';
export type InstitutionalVoucherPlanTier = 'exam_mode' | 'academic' | 'pro' | 'premium';
export type VoucherDurationDays = 7 | 30 | 90 | 180;
export type InstitutionalVoucherDurationDays = VoucherDurationDays;

export interface UpdateDepartmentJoinCodeInput {
  action: 'generate' | 'regenerate' | 'toggle' | 'custom';
  customCode?: string;
  isActive?: boolean;
}

export interface UpdateDepartmentJoinCodeResponse {
  departmentId: string;
  departmentName: string;
  joinCode: string | null;
  joinCodeActive: boolean;
  invitePath: string | null;
}

export interface JoinClassByCodeInput {
  code: string;
}

export interface JoinClassByCodeResponse {
  membershipId: string;
  organizationId: string;
  organizationName: string;
  orgType: OrgType;
  departmentId: string;
  departmentName: string;
  role: OrgMemberRole;
  alreadyMember: boolean;
  message: string;
}

export interface LicenseVoucherRecord {
  id: string;
  organizationId: string;
  departmentId: string | null;
  departmentName: string | null;
  code: string;
  planTier: PlanTier;
  durationDays: VoucherDurationDays;
  maxUses: number;
  usedCount: number;
  remainingUses: number;
  expiresAt: string;
  isActive: boolean;
  isExpired: boolean;
  createdAt: string;
}

export interface InstitutionalVouchersListResponse {
  organizationId: string;
  organizationName: string;
  canManageVouchers: boolean;
  canBulkImportCsv: boolean;
  vouchers: LicenseVoucherRecord[];
  summary: {
    totalVouchers: number;
    activeVouchers: number;
    totalRedemptions: number;
    totalCapacity: number;
  };
  generatedAt: string;
}

export interface CreateVouchersInput {
  mode: 'group' | 'individual';
  departmentId?: string | null;
  planTier: InstitutionalVoucherPlanTier;
  durationDays: VoucherDurationDays;
  quantity?: number;
  maxUses?: number;
  codePrefix?: string;
  customCode?: string;
  expiresAt: string;
}

export interface CreateVouchersResponse {
  vouchers: LicenseVoucherRecord[];
}

export interface BulkCsvActivateRowResult {
  rowNumber: number;
  email: string;
  name: string;
  departmentName: string | null;
  status: 'activated' | 'skipped';
  reason: string;
  planExpiresAt: string | null;
}

export interface BulkCsvActivateInput {
  csvContent: string;
  planTier: InstitutionalVoucherPlanTier;
  durationDays: 30 | 90 | 180;
  defaultDepartmentId?: string | null;
}

export interface BulkCsvActivateResponse {
  totalRows: number;
  activatedCount: number;
  skippedCount: number;
  planTier: InstitutionalVoucherPlanTier;
  durationDays: 30 | 90 | 180;
  autoRenew: false;
  results: BulkCsvActivateRowResult[];
}

export interface RedeemVoucherInput {
  code: string;
}

export interface RedeemVoucherResponse {
  voucherCode: string;
  organizationId: string;
  organizationName: string;
  departmentName: string | null;
  planTier: PlanTier;
  durationDays: VoucherDurationDays;
  planStartedAt: string;
  planExpiresAt: string;
  autoRenew: false;
  message: string;
}

export type ThesisAuditStatus = 'pending' | 'reviewed' | 'ready_for_defense' | 'needs_revision';

export interface ThesisCitationFinding {
  id: string;
  pageNumber: number | null;
  excerpt: string;
  reason: string;
  severity: 'critical' | 'warning';
  suggestedFix: string;
}

export interface ThesisPreDefenseQuestion {
  id: string;
  index: number;
  category:
    | 'Metodologia'
    | 'Fundamentação Teórica'
    | 'Evidência Empírica'
    | 'Regulação & Contexto'
    | 'Limitações';
  question: string;
  studentAnswer: string | null;
  score: number | null;
  feedback: string | null;
}

export interface ThesisAuditRecord {
  id: string;
  organizationId: string;
  departmentId: string;
  departmentName: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  advisorId: string | null;
  advisorName: string | null;
  title: string;
  thesisDocumentId: string | null;
  referenceDocumentIds: string[];
  citationAuditScore: number;
  flaggedCitationsCount: number;
  auditSummary: {
    totalClaimsAnalyzed: number;
    validatedCitationsCount: number;
    findings: ThesisCitationFinding[];
    tutorNotes: string;
  };
  preDefenseQuestions: ThesisPreDefenseQuestion[];
  preDefenseScore: number | null;
  status: ThesisAuditStatus;
  defenseSeal: 'ready_for_defense' | 'needs_revision';
  createdAt: string;
  updatedAt: string;
}

export interface ThesisAuditsListResponse {
  organizationId: string;
  organizationName: string;
  orgType: OrgType;
  viewerRole: OrgMemberRole;
  canSubmitThesis: boolean;
  audits: ThesisAuditRecord[];
  kpis: {
    totalAudits: number;
    readyForDefenseCount: number;
    needsRevisionCount: number;
    averageCitationScore: number | null;
    averagePreDefenseScore: number | null;
  };
  generatedAt: string;
}

export interface SubmitThesisAuditInput {
  title: string;
  departmentId?: string;
  thesisExcerpt?: string;
  thesisFile?: File | null;
  referenceFiles?: File[];
}

export interface SubmitPreDefenseAnswersInput {
  answers: Array<{
    questionId: string;
    answer: string;
  }>;
}

// ============================================================================
// Admin Console — Gestão Manual de Organizações & Pilotos
// ============================================================================

export interface AdminOrganizationRecord {
  id: string;
  name: string;
  slug: string;
  orgType: OrgType;
  planTier: OrgPlanTier;
  maxSeats: number;
  activeSeatsCount: number;
  departmentsCount: number;
  missionsCount: number;
  pilotExpiresAt: string | null;
  pilotDaysRemaining: number | null;
  isPilotExpired: boolean;
  enabledModules: OrgEnabledModules;
  pilotLimits: PilotLimitsConfig;
  pilotUsage?: PilotUsageSnapshot;
  isActive: boolean;
  isDemo?: boolean;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOrganizationsListResponse {
  organizations: AdminOrganizationRecord[];
  realCount?: number;
  demoCount?: number;
  scope?: AdminAccountScope;
  generatedAt: string;
}

export interface UpdateAdminOrganizationInput {
  maxSeats?: number;
  planTier?: OrgPlanTier;
  pilotExpiresAt?: string | null;
  enabledModules?: Partial<OrgEnabledModules>;
  pilotLimits?: Partial<PilotLimitsConfig>;
  isActive?: boolean;
}

export interface CreateAdminOrganizationInput {
  name: string;
  orgType: OrgType;
  planTier: OrgPlanTier;
  maxSeats: number;
  pilotExpiresAt?: string | null;
  adminEmail: string;
  adminName?: string;
}

export interface CreateAdminOrganizationResponse {
  organization: AdminOrganizationRecord;
  adminMember: {
    membershipId: string;
    userId: string;
    name: string;
    email: string;
    createdNewUserAccount: boolean;
  };
}

export interface AdminOrgStructureDepartment {
  id: string;
  name: string;
  slug: string;
  joinCode: string | null;
  joinCodeActive: boolean;
  activeMembersCount: number;
  revokedMembersCount: number;
}

export interface AdminOrgStructureMember {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  role: OrgMemberRole;
  departmentId: string | null;
  departmentName: string | null;
  isActive: boolean;
  joinedAt: string;
}

export interface AdminOrgStructureResponse {
  organization: AdminOrganizationRecord;
  departments: AdminOrgStructureDepartment[];
  orgAdmins: AdminOrgStructureMember[];
  members: AdminOrgStructureMember[];
  generatedAt: string;
}

export interface AdminOrgMemberOverrideInput {
  email: string;
  name?: string;
  role?: OrgMemberRole;
  departmentId?: string | null;
}

export interface AdminGlobalVoucherRecord {
  id: string;
  code: string;
  organizationId: string;
  organizationName: string;
  departmentId: string | null;
  departmentName: string | null;
  planTier: PlanTier;
  durationDays: VoucherDurationDays;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  isActive: boolean;
  isExpired: boolean;
  createdAt: string;
}

export interface AdminGlobalVouchersResponse {
  vouchers: AdminGlobalVoucherRecord[];
  summary: {
    totalVouchers: number;
    activeVouchers: number;
    totalRedemptions: number;
    totalCapacity: number;
  };
  generatedAt: string;
}

export interface AdminAuditLogRecord {
  id: string;
  actorUserId: string;
  actorEmail: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  organizationId: string | null;
  organizationName: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminB2bHealthResponse {
  kpis: {
    totalActiveOrganizations: number;
    totalOrganizations: number;
    pilotOrganizationsCount: number;
    pilotExpiringSoonCount: number;
    pilotExpiredCount: number;
    pausedOrganizationsCount: number;
    totalActiveB2bUsers: number;
    missionsCreatedLast30d: number;
    tutorQuestionsLast30d: number;
    thesisAuditsLast30d: number;
  };
  auditLogs: AdminAuditLogRecord[];
  generatedAt: string;
}







