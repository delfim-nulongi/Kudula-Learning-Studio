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
  | 'theme-validator'; // SCR-210 Validação Light/Dark

export type AuthScreenId =
  | 'login' // SCR-02
  | 'register' // SCR-03 & SCR-110
  | 'recovery-request' // SCR-04 / SCR-144
  | 'recovery-otp' // SCR-05 & SCR-152
  | 'recovery-reset'; // SCR-06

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
  startedAt?: string;
  completedAt?: string;
  updatedAt: string;
}

export interface OnboardingUpdatePayload {
  status?: OnboardingStatus;
  currentStep?: number;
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
  | 'citations'
  | 'approvals';

export type TutorDockState = 'expanded' | 'compact' | 'collapsed';

export type UserRole = 'student' | 'educator' | 'researcher' | 'admin';

export type TaskExecutionState =
  | 'idle'
  | 'planning'
  | 'running'
  | 'awaiting_approval'
  | 'validating'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type DocumentFormat = 'pdf' | 'txt';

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
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  profileType: AccountProfileType;
  institution: string;
  courseOrFocus?: string;
  preferences: UserPreferences;
  safetyProfile: SafetyProfile;
  onboarding: OnboardingState;
  createdAt: string;
}

export interface AuthSession {
  sessionId: string;
  token: string;
  expiresAt: string;
  user: UserProfile;
}

export interface RecoveryRequestResponse {
  challengeId: string;
  maskedEmail: string;
  maskedPhone: string | null;
  channel: RecoveryChannel;
  expiresAt: string;
  ttlSeconds: number;
  maxAttempts: number;
  deliveryPreviewCode: string;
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
  kind: 'summary' | 'note' | 'exercise' | 'program_snapshot';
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
  createdAt: string;
  updatedAt: string;
}

export interface TutorAskResponse {
  session: StudioSession;
  userMessage: StudioChatMessage;
  tutorMessage: StudioChatMessage;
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


