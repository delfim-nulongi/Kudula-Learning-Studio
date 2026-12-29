import fs from 'node:fs';
import path from 'node:path';
import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  CURRENT_TERMS_VERSION,
  type SystemReadiness,
  type WaitlistEntry,
  type WaitlistProfileId,
} from '../../src/types/contracts.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import {
  aiGenerationRateLimit,
  authLoginRateLimit,
  authOtpRateLimit,
  authRegisterRateLimit,
  uploadRateLimit,
  welcomeCardResendRateLimit,
} from '../middleware/rateLimit.ts';
import { sendEnvelope } from '../middleware/requestContext.ts';
import { isDatabaseReady } from '../db/postgres.ts';
import { foundationStore } from '../repositories/store.ts';
import { structuredLogger } from '../services/logger.ts';
import { parseLastEventId, sseStreamRegistry } from '../services/sseStreamBuffer.ts';
import { aiOrchestrator } from '../services/ai/modelRegistry.ts';
import {
  normalizeAppLocale,
  pickServerLocale,
  resolveRequestLocale,
} from '../services/ai/localePrompt.ts';
import {
  clearSessionCookie,
  createFoundationSession,
  deleteUserAccount,
  emergencyResetPasswordWithServiceKey,
  getActiveSessionWithFreshUser,
  loginWithPassword,
  markWelcomeCardSeenForUser,
  registerAccount,
  requestPasswordRecovery,
  requireAuth,
  resendRecoveryOtp,
  resendWelcomeCardEmailForUser,
  resetPasswordWithToken,
  revokeSession,
  saveUserOnboarding,
  saveUserPreferencesPatch,
  saveUserProfilePatch,
  setSessionCookie,
  verifyRecoveryOtp,
} from '../services/authService.ts';
import {
  deleteUserAvatarFileByUrl,
  MAX_AVATAR_BYTES,
  resolveUserAvatarFile,
  saveUserAvatarFile,
} from '../services/avatarService.ts';
import {
  deleteKuduStateVideo,
  listKuduVideoCatalog,
  MAX_KUDU_VIDEO_BYTES,
  resolveKuduStateVideoFile,
  saveKuduStateVideo,
} from '../services/kuduVideoService.ts';
import {
  getCareerHubOverviewForUser,
  getOrCreateCareerProfile,
  updateCareerProfileForUser,
} from '../services/careerService.ts';
import {
  approveCourseForUser,
  createCourseForUser,
  deleteCourseForUser,
  generateCourseCurriculum,
  getCourseDetailForUser,
  listCoursesForUser,
  suggestCourseObjectives,
  updateCourseForUser,
} from '../services/courseService.ts';
import {
  completeFlashcardSession,
  completeQuizAttempt,
  deleteExerciseForUser,
  generateFlashcardsExercise,
  generateQuizExercise,
  getCourseProgressForUser,
  getExerciseForUser,
  getLessonProgressForUser,
  listExercisesForUser,
  listTelemetryForUser,
  recordFlashcardReview,
  recordTelemetryForUser,
  startExerciseAttempt,
  submitQuizAnswer,
} from '../services/activeLearningService.ts';
import {
  createPastedTextDocument,
  deleteDocumentForUser,
  getDocumentDownloadInfo,
  getDocumentForUserAsync,
  listDocumentsForUserAsync,
  MAX_DOCUMENT_BYTES,
  reprocessDocumentForUser,
  updateDocumentForUser,
  uploadDocumentFile,
} from '../services/documentService.ts';
import { generateExamModeMaterial } from '../services/examModeService.ts';
import {
  approvePaymentProof,
  getPaymentProofFileForCaller,
  getUserBillingStatus,
  isAdminUser,
  listAdminPaymentProofs,
  MAX_PROOF_FILE_BYTES,
  rejectPaymentProof,
  submitMulticaixaPaymentProof,
} from '../services/monetizationService.ts';
import {
  normalizeAdminScope,
} from '../services/demoDataClassifier.ts';
import {
  buildAdminTelemetryCsv,
  getAdminAcademicTelemetry,
  getAdminOverviewMetrics,
  grantAdminUserSubscription,
  listAdminUsers,
  updateAdminUserRole,
} from '../services/adminService.ts';
import {
  addInstitutionalMember,
  archiveOfficialManual,
  createDepartmentMission,
  createInstitutionalDepartment,
  getDepartmentDetailForUser,
  getInstitutionalAlertsForUser,
  getInstitutionalContextForUser,
  getInstitutionalExecutiveOverview,
  getInstitutionalHeatmap,
  getInstitutionalLibrary,
  getInstitutionalTeamManagement,
  getMemberOwnMissions,
  listAdminOrganizations,
  listAssignableMembersForDepartment,
  listOfficialDocumentsForOrg,
  updateInstitutionalMemberStatus,
  uploadOfficialManual,
} from '../services/institutionalService.ts';
import {
  addOrPromoteAdminOrgMember,
  createAdminOrganization,
  deactivateGlobalAdminVoucher,
  getAdminB2bHealth,
  getAdminOrganizationStructure,
  listGlobalAdminVouchers,
  toggleAdminOrgMemberStatus,
  updateAdminOrganizationAudited,
} from '../services/adminB2bCommandService.ts';
import {
  assertPilotQuizQuotaForUser,
  assertPilotTutorQuotaForUser,
  recordPilotUsageEventForUser,
} from '../services/pilotSoftCapsService.ts';
import {
  bulkActivateCsvLicenses,
  createInstitutionalVouchers,
  joinClassByCode,
  listInstitutionalVouchers,
  listThesisAudits,
  redeemInstitutionalVoucher,
  submitPreDefenseAnswers,
  submitThesisAudit,
  updateDepartmentJoinCode,
} from '../services/universityExtensionsService.ts';
import {
  generateAnalysisSynthesis,
  generateComparisonMatrix,
  generateLayeredSummary,
  generateMindMap,
  generateOntologyGraph,
  generatePracticalExamples,
  generateSemanticGraph,
  prepareListenScript,
  saveAnalysisSynthesis,
  saveComparisonMatrix,
  saveExportedReportToLibrary,
  saveLayeredSummary,
  saveMindMap,
  saveOntologyGraph,
  savePracticalExamples,
  saveSemanticGraph,
  synthesizeListenSegmentAudio,
} from '../services/studioIntelligenceService.ts';
import {
  addStudioMarginNote,
  askTutorKudu,
  askTutorKuduStream,
  completeSocraticSession,
  decideApprovalProposal,
  deleteStudioArtifact,
  deleteStudioMarginNote,
  ensureOwnerDocumentsHydratedForStudio,
  generateOverviewProposal,
  generateStudyProgramProposal,
  getDocumentChunksForUser,
  getOrCreateStudioSession,
  saveStudioArtifact,
  updateStudioChatMessage,
  updateStudioProgramManual,
  updateStudioSources,
  updateTutorPedagogicalMode,
} from '../services/studioService.ts';
import { taskEngine } from '../services/taskService.ts';
import {
  abortChunkedUploadSession,
  appendChunkToUploadSession,
  completeChunkedUploadSession,
  initChunkedUploadSession,
} from '../services/uploadSessionService.ts';
import {
  clearKuiBehavioralDataForUser,
  getKuiOverviewForUser,
  getKuiProfileForUser,
  recordBehavioralEventForUser,
  reviewKuiInferenceForUser,
  submitAssessmentForUser,
  updateDeclaredPreferencesForUser,
  updateKuiConsentForUser,
} from '../services/kui/kuiService.ts';
import {
  completeKuduVoiceSession,
  getKuduVoiceCapabilitiesForUser,
  issueVoiceSessionTicket,
  listVoiceSessionsForWorkspace,
  saveVoiceSessionAsStudioArtifact,
} from '../services/voice/kuduVoiceService.ts';
import {
  listLearningVoiceContextsForUser,
  recordLearningVoiceSessionAction,
} from '../services/voice/learningVoiceOrchestrator.ts';

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_BYTES,
    files: 1,
  },
});

const createSessionSchema = z
  .object({
    name: z.string().trim().min(2, 'O nome deve ter pelo menos 2 caracteres.').max(80).optional(),
    institution: z.string().trim().min(2).max(120).optional(),
    locale: z.enum(['pt-AO', 'pt-PT', 'en-US', 'fr-FR']).optional(),
  })
  .optional();

const optionalGuardianEmailSchema = z
  .union([
    z.literal(''),
    z.string().trim().email('Introduza um e-mail válido para o encarregado.').max(120),
  ])
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const safetyProfilePatchSchema = z.object({
  ageBand: z.enum(['under_16', '16_to_17', '18_plus', 'unspecified']).optional(),
  minorSafeMode: z.boolean().optional(),
  guardianContactEmail: optionalGuardianEmailSchema,
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Indique o seu nome completo (mínimo 2 caracteres).').max(100),
  email: z.string().trim().email('Introduza um endereço de e-mail válido.').max(120),
  phone: z.string().trim().max(32).optional(),
  profileType: z.enum(['general_education', 'university', 'professional', 'autodidact']),
  institution: z.string().trim().max(120).optional(),
  gradeLevel: z.string().trim().max(40).optional(),
  ageBand: z.enum(['under_16', '16_to_17', '18_plus', 'unspecified']).optional(),
  guardianContactEmail: optionalGuardianEmailSchema,
  locale: z.enum(['pt-AO', 'pt-PT', 'en-US', 'fr-FR']).optional(),
  password: z
    .string()
    .min(8, 'A palavra-passe deve ter pelo menos 8 caracteres.')
    .max(128)
    .refine((v) => /[A-Z]/.test(v), 'Inclua pelo menos uma letra maiúscula.')
    .refine(
      (v) => /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(v),
      'Inclua pelo menos um número ou símbolo.',
    ),
  termsAccepted: z
    .boolean({
      message: 'É obrigatório aceitar os Termos de Uso e a Política de Privacidade para criar conta.',
    })
    .refine(
      (v) => v === true,
      'É obrigatório aceitar os Termos de Uso e a Política de Privacidade para criar conta.',
    ),
  termsVersion: z.string().trim().min(1).max(20).optional().default(CURRENT_TERMS_VERSION),
  ref: z.string().trim().max(24).optional(),
  createOrganization: z.boolean().optional(),
  organizationName: z.string().trim().max(120).optional(),
  organizationType: z.enum(['corporate', 'university', 'academy']).optional(),
}).superRefine((data, ctx) => {
  if (data.createOrganization) {
    const orgName = data.organizationName?.trim() ?? '';
    if (orgName.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['organizationName'],
        message: 'Indique o nome da organização (mínimo 2 caracteres).',
      });
    }
  }
});

const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Introduza a sua palavra-passe actual para confirmar.').max(128),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Indique o seu e-mail ou telemóvel.').max(120),
  password: z.string().min(1, 'Introduza a sua palavra-passe.').max(128),
  rememberDevice: z.boolean().optional(),
});

const recoveryRequestSchema = z.object({
  identifier: z.string().trim().min(3, 'Indique o e-mail ou telemóvel da conta.').max(120),
  channel: z.enum(['email', 'sms', 'whatsapp']).default('email'),
});

const recoveryResendSchema = z.object({
  challengeId: z.string().trim().min(4),
  channel: z.enum(['email', 'sms', 'whatsapp']).optional(),
});

const recoveryVerifySchema = z.object({
  challengeId: z.string().trim().min(4),
  code: z.string().trim().regex(/^\d{6}$/, 'O código OTP deve conter exactamente 6 dígitos.'),
  simulateExpired: z.boolean().optional(),
});

const resetPasswordSchema = z.object({
  challengeId: z.string().trim().min(4),
  resetToken: z.string().trim().min(10),
  newPassword: z
    .string()
    .min(10, 'A nova palavra-passe deve ter pelo menos 10 caracteres.')
    .max(128)
    .refine((v) => /[A-Z]/.test(v) && /[a-z]/.test(v), 'Combine letras maiúsculas e minúsculas.')
    .refine(
      (v) => /[0-9]/.test(v) && /[^A-Za-z0-9]/.test(v),
      'Inclua pelo menos um número e um símbolo especial.',
    ),
  revokeOtherSessions: z.boolean().default(true),
});

const emergencyPasswordResetSchema = z.object({
  email: z.string().trim().email('Introduza um endereço de e-mail válido.').max(160),
  newPassword: z
    .string()
    .min(8, 'A nova palavra-passe deve ter pelo menos 8 caracteres.')
    .max(128, 'A palavra-passe é demasiado longa.'),
  revokeSessions: z.boolean().optional().default(true),
});

const updateRoleSchema = z.object({
  // Self-service role switching is strictly limited to non-privileged learner roles (never admin)
  role: z.enum(['student', 'teacher', 'educator', 'researcher']),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'O nome deve ter pelo menos 2 caracteres.').max(100).optional(),
  phone: z.string().trim().max(32).optional(),
  profileType: z.enum(['general_education', 'university', 'professional', 'autodidact']).optional(),
  institution: z.string().trim().min(2).max(120).optional(),
  courseOrFocus: z.string().trim().max(140).optional(),
  safetyProfile: safetyProfilePatchSchema.optional(),
});

const updatePreferencesSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).optional(),
  locale: z.enum(['pt-AO', 'pt-PT', 'en-US', 'fr-FR']).optional(),
  compactDensity: z.boolean().optional(),
  latexCrisp: z.boolean().optional(),
  pomodoroAudio: z.boolean().optional(),
  tutorSocraticLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  focusWindowStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  focusWindowEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  maxInterruptionsPerDoc: z.number().int().min(0).max(10).optional(),
  fsrsTargetRetention: z.number().int().min(70).max(99).optional(),
  dailyNewCards: z.number().int().min(1).max(100).optional(),
  kuduMascotVisible: z.boolean().optional(),
  kuduAnimationMode: z.enum(['full', 'reduced', 'static']).optional(),
  kuduSoundEffects: z.boolean().optional(),
});

const onboardingKuiSnapshotSchema = z.object({
  preferredFormats: z
    .array(
      z.enum([
        'text',
        'visual_diagrams',
        'audio_voice',
        'video',
        'practical_examples',
        'interactive_exercises',
        'step_by_step',
        'ai_conversation',
        'projects',
        'autonomous_exploration',
      ]),
    )
    .min(1)
    .max(5)
    .optional(),
  preferredDepth: z.enum(['concise', 'balanced', 'deep']).optional(),
  preferredPace: z.enum(['guided', 'steady', 'accelerated']).optional(),
});

const onboardingSchoolContextSchema = z.object({
  cycle: z.enum(['lower_secondary', 'upper_secondary']).optional(),
  gradeLevel: z.string().trim().min(1).max(40).optional(),
  studyTrack: z.string().trim().min(1).max(80).optional(),
  explanationStyle: z.enum(['step_by_step', 'balanced', 'exam_focused']).optional(),
  difficultyLevel: z.enum(['foundation', 'grade_level', 'challenge']).optional(),
  examGoal: z
    .enum(['term_tests', 'final_exams', 'university_entrance', 'general_mastery'])
    .optional(),
  vocationalInterests: z.array(z.string().trim().min(1).max(80)).max(8).optional(),
});

const onboardingExecutiveContextSchema = z.object({
  seniority: z.enum(['analyst', 'manager', 'executive']).optional(),
  competencyTracks: z.array(z.string().trim().min(1).max(80)).max(10).optional(),
  regulatoryFrameworks: z.array(z.string().trim().min(1).max(100)).max(12).optional(),
  tutorRigorThreshold: z.number().int().min(50).max(99).optional(),
  stressScenarios: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
  teamDraftMembers: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        role: z.string().trim().min(1).max(80),
      }),
    )
    .max(12)
    .optional(),
  sandboxMentoring: z.boolean().optional(),
  socraticChallenges: z.boolean().optional(),
  organizationReadinessNote: z.string().trim().max(240).optional(),
});

const onboardingDataFieldsShape = {
  status: z.enum(['not_started', 'in_progress', 'deferred', 'completed']).optional(),
  currentStep: z.number().int().min(1).max(5).optional(),
  profileType: z.enum(['general_education', 'university', 'professional', 'autodidact']).optional(),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  archetype: z.enum(['polymath', 'deep_diver', 'pragmatic']).optional(),
  focusDomains: z.array(z.string().trim().min(1).max(80)).max(12).optional(),
  weeklyRhythm: z.enum(['fluid', 'moderate', 'immersion']).optional(),
  goal30Days: z.string().trim().max(400).optional(),
  tutorPosture: z.enum(['proactive', 'balanced', 'passive']).optional(),
  studyWindowPreset: z.enum(['morning', 'afternoon', 'evening', 'custom']).optional(),
  fsrsAutoFlashcards: z.boolean().optional(),
  fsrsSocraticChecks: z.boolean().optional(),
  futureConnectorInterests: z.array(z.string().trim().min(1).max(48)).max(10).optional(),
  universitySemester: z.string().trim().max(60).optional(),
  universityCourse: z.string().trim().max(140).optional(),
  schoolContext: onboardingSchoolContextSchema.optional(),
  executiveContext: onboardingExecutiveContextSchema.optional(),
  kuiPreferences: onboardingKuiSnapshotSchema.optional(),
  dayOneChecklist: z.record(z.string().max(64), z.boolean()).optional(),
};

const updateOnboardingSchema = z.object({
  ...onboardingDataFieldsShape,
  onboardingCompleted: z.boolean().optional(),
  onboardingStep: z.number().int().min(1).max(5).optional(),
  onboardingData: z.object(onboardingDataFieldsShape).optional(),
  safetyProfile: safetyProfilePatchSchema.optional(),
  fsrsTargetRetention: z.number().int().min(75).max(99).optional(),
  focusWindowStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  focusWindowEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
});

const studioTabEnum = z.enum([
  'overview',
  'reading',
  'summary',
  'listen',
  'analysis',
  'comparison',
  'examples',
  'mindmap',
  'semantic',
  'ontology',
  'program',
  'citations',
  'approvals',
  'documents',
  'sources',
]);

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2, 'Indique um nome com pelo menos 2 caracteres.').max(64),
  description: z.string().trim().max(240).default(''),
  defaultStudioTab: studioTabEnum.default('overview'),
});

const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(64).optional(),
  description: z.string().trim().max(240).optional(),
  defaultStudioTab: studioTabEnum.optional(),
});

const careerProfileUpdateSchema = z.object({
  currentRoleOrStage: z.string().trim().max(160).optional(),
  targetRoleOrDirection: z.string().trim().max(160).optional(),
  horizon: z.enum(['exploring', '12_months', '3_years', 'career_transition']).optional(),
  careerInterests: z.array(z.string().trim().min(1).max(80)).max(12).optional(),
  priorityCompetencies: z
    .array(
      z.object({
        id: z.string().trim().max(64).optional(),
        name: z.string().trim().min(2).max(100),
        category: z.enum(['domain', 'technical', 'analytical', 'communication', 'leadership']),
        linkedDisciplines: z.array(z.string().trim().min(1).max(64)).max(6).default([]),
        notes: z.string().trim().max(240).optional(),
      }),
    )
    .max(12)
    .optional(),
  futureSelfNote: z.string().trim().max(1000).optional(),
});

const createTextDocumentSchema = z.object({
  workspaceId: z.string().trim().min(2).optional(),
  title: z.string().trim().min(2, 'Indique um título para o apontamento.').max(120),
  discipline: z.string().trim().max(64).optional(),
  content: z.string().trim().min(10, 'Introduza pelo menos 10 caracteres de conteúdo.').max(250000),
});

const initChunkedUploadSchema = z.object({
  workspaceId: z.string().trim().min(2).max(64).optional(),
  originalFilename: z.string().trim().min(1).max(260),
  mimeType: z.string().trim().max(160).default('application/octet-stream'),
  totalBytes: z.number().int().min(1).max(MAX_DOCUMENT_BYTES),
  totalChunks: z.number().int().min(1).max(420),
  discipline: z.string().trim().max(64).optional(),
  title: z.string().trim().max(120).optional(),
  simulateError: z.boolean().optional(),
});

const appendUploadChunkSchema = z.object({
  chunkIndex: z.number().int().min(0).max(420),
  dataBase64: z.string().min(1).max(1_200_000),
});

const updateDocumentSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  discipline: z.string().trim().min(1).max(64).optional(),
  readingProgress: z.number().min(0).max(100).optional(),
  markOpened: z.boolean().optional(),
  extractedText: z.string().max(400_000).optional(),
});

const createTaskSchema = z.object({
  workspaceId: z.string().trim().min(3),
  title: z.string().trim().min(3).max(120),
  kind: z.enum(['workspace_init', 'document_check', 'ai_diagnostics']).default('workspace_init'),
  requiresApproval: z.boolean().default(true),
});

const aiHealthCheckSchema = z
  .object({
    provider: z.enum(['gemini', 'openai', 'anthropic']).default('gemini'),
    model: z.string().trim().min(2).max(80).optional(),
  })
  .optional();

const studioSourcesSchema = z.object({
  linkedDocumentIds: z.array(z.string().trim().min(3).max(64)).max(20),
  activeDocumentId: z.string().trim().min(3).max(64).nullable().optional(),
});

const studioTutorAskSchema = z.object({
  message: z.string().trim().min(2, 'Escreva uma pergunta para o Tutor Kudu.').max(4000),
  activeDocumentId: z.string().trim().min(3).max(64).nullable().optional(),
  focusedChunkId: z.string().trim().min(3).max(96).nullable().optional(),
  actionKind: z
    .enum(['chat', 'simplify', 'example', 'summarize', 'exercise', 'compare'])
    .optional(),
  pedagogicalMode: z.enum(['normal', 'socratic']).optional(),
  oneOffSocratic: z.boolean().optional(),
  socraticIntent: z
    .enum(['standard', 'request_hint', 'request_direct_answer', 'formulate_conclusion'])
    .optional(),
});

const studioTutorModeSchema = z.object({
  mode: z.enum(['normal', 'socratic']),
});

const studioSocraticCompleteSchema = z
  .object({
    studentConclusion: z.string().trim().max(2000).optional(),
    switchToNormal: z.boolean().optional(),
  })
  .optional();

const studioProgramProposalSchema = z
  .object({
    focusPrompt: z.string().trim().max(600).optional(),
  })
  .optional();

const studioApprovalDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  refinementNote: z.string().trim().max(500).optional(),
});

const studioArtifactSchema = z.object({
  title: z.string().trim().min(2, 'Indique um título para o artefacto.').max(140),
  content: z.string().trim().min(5, 'O conteúdo do artefacto não pode estar vazio.').max(40000),
  kind: z
    .enum(['summary', 'note', 'exercise', 'program_snapshot', 'voice_summary', 'socratic_summary'])
    .default('summary'),
  messageId: z.string().trim().max(64).optional(),
  citationIds: z.array(z.string().trim().max(64)).max(20).optional(),
});

const studioMarginNoteSchema = z.object({
  documentId: z.string().trim().min(3).max(64),
  chunkId: z.string().trim().max(96).optional(),
  pageNumber: z.number().int().min(1).max(5000).default(1),
  excerpt: z.string().trim().max(300).default(''),
  note: z.string().trim().min(2, 'Escreva o texto da anotação.').max(1200),
});

const studioProgramManualSchema = z.object({
  programModules: z
    .array(
      z.object({
        id: z.string().trim().min(2).max(64),
        index: z.number().int().min(1).max(50),
        title: z.string().trim().min(2).max(160),
        durationLabel: z.string().trim().max(40),
        bloomLevel: z.string().trim().max(80),
        lessons: z
          .array(
            z.object({
              id: z.string().trim().min(2).max(64),
              title: z.string().trim().min(2).max(160),
              objectives: z.array(z.string().trim().max(200)).max(8),
              summary: z.string().trim().max(2000),
              practiceActivity: z.string().trim().max(1000),
              citationIds: z.array(z.string().trim().max(64)).max(10),
              status: z.enum(['draft', 'approved', 'completed']),
            }),
          )
          .max(15),
      }),
    )
    .max(15),
});

export function createV1Router(): Router {
  const router = Router();

  // --- Health & Readiness (Public) ---
  router.get('/health/live', (_req, res) => {
    sendEnvelope(res, 200, { status: 'alive', service: 'kudula-web-api' });
  });

  router.get('/health/ready', (_req, res) => {
    const aiConfigured = aiOrchestrator.isPrimaryConfigured();
    const readiness: SystemReadiness = {
      status: 'ready',
      service: 'kudula-web-api',
      version: '1.2.0-f3',
      phase: 'F3 — Learning Studio 1.2 (Inteligência Documental e Conhecimento)',
      timestamp: new Date().toISOString(),
      checks: {
        api: 'ok',
        persistence: 'ok',
        aiService: aiConfigured ? 'configured' : 'unconfigured',
      },
    };
    sendEnvelope(res, 200, readiness);
  });

  // --- Auth & Account Lifecycle (SCR-02..SCR-06) ---
  router.post('/auth/register', authRegisterRateLimit, async (req, res, next) => {
    try {
      const parsed = registerSchema.parse(req.body);
      const headerLoc = req.header('X-Kudula-Locale');
      const locale =
        parsed.locale ??
        (headerLoc === 'pt-AO' || headerLoc === 'pt-PT' || headerLoc === 'en-US' || headerLoc === 'fr-FR'
          ? headerLoc
          : undefined);
      const originHeader = req.header('origin');
      const forwardedProto = req.header('x-forwarded-proto')?.split(',')[0]?.trim();
      const hostHeader = req.header('x-forwarded-host') || req.header('host');
      const derivedBaseUrl =
        originHeader && /^https?:\/\//i.test(originHeader)
          ? originHeader
          : hostHeader
            ? `${forwardedProto || req.protocol}://${hostHeader}`
            : undefined;

      // Explicitly pick allowed fields (prevents mass assignment of role/ownerId/memberNumber/referralsCount)
      const e2eDemoHeader = String(req.header('X-Kudula-E2E-Demo') || '').toLowerCase() === 'true';
      const session = await registerAccount({
        name: parsed.name,
        email: parsed.email,
        phone: parsed.phone,
        password: parsed.password,
        profileType: parsed.profileType,
        institution: parsed.institution,
        gradeLevel: parsed.gradeLevel,
        ageBand: parsed.ageBand,
        guardianContactEmail: parsed.guardianContactEmail,
        locale,
        termsAccepted: parsed.termsAccepted,
        termsVersion: parsed.termsVersion,
        ref: parsed.ref,
        appBaseUrl: derivedBaseUrl,
        createOrganization: parsed.createOrganization,
        organizationName: parsed.organizationName,
        organizationType: parsed.organizationType,
        e2eDemoHeader,
      });
      setSessionCookie(req, res, session);
      sendEnvelope(res, 201, session);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/login', authLoginRateLimit, async (req, res, next) => {
    try {
      const parsed = loginSchema.parse(req.body);
      const session = await loginWithPassword({
        identifier: parsed.identifier,
        password: parsed.password,
        rememberDevice: parsed.rememberDevice,
      });
      setSessionCookie(req, res, session);
      sendEnvelope(res, 200, session);
    } catch (err) {
      next(err);
    }
  });

  // Emergency Administrative Password Reset (strictly protected by SUPABASE_SERVICE_ROLE_KEY)
  router.post('/auth/admin-emergency-reset', authLoginRateLimit, async (req, res, next) => {
    try {
      const headerKey = req.header('X-Admin-Service-Key')?.trim();
      const authHeader = req.header('Authorization')?.trim();
      const bearerKey =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.slice('Bearer '.length).trim()
          : '';
      const serviceKey = headerKey || bearerKey;

      if (!serviceKey) {
        throw new ApiProblemError({
          status: 403,
          code: 'ADMIN_SERVICE_KEY_REQUIRED',
          title: 'Autorização administrativa necessária',
          detail:
            'Forneça a chave SUPABASE_SERVICE_ROLE_KEY no cabeçalho X-Admin-Service-Key ou Authorization: Bearer.',
        });
      }

      const parsed = emergencyPasswordResetSchema.parse(req.body);
      const result = await emergencyResetPasswordWithServiceKey({
        serviceKey,
        email: parsed.email,
        newPassword: parsed.newPassword,
        revokeSessions: parsed.revokeSessions,
      });
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/recovery/request', authOtpRateLimit, async (req, res, next) => {
    try {
      const parsed = recoveryRequestSchema.parse(req.body);
      const locale = resolveRequestLocale(undefined, req.header('X-Kudula-Locale'));
      const challenge = await requestPasswordRecovery({
        identifier: parsed.identifier,
        channel: parsed.channel,
        locale,
      });
      sendEnvelope(res, 201, challenge);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/recovery/resend', authOtpRateLimit, async (req, res, next) => {
    try {
      const parsed = recoveryResendSchema.parse(req.body);
      const locale = resolveRequestLocale(undefined, req.header('X-Kudula-Locale'));
      const challenge = await resendRecoveryOtp({
        challengeId: parsed.challengeId,
        channel: parsed.channel,
        locale,
      });
      sendEnvelope(res, 200, challenge);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/recovery/verify-otp', authOtpRateLimit, (req, res, next) => {
    try {
      const parsed = recoveryVerifySchema.parse(req.body);
      const verified = verifyRecoveryOtp({
        challengeId: parsed.challengeId,
        code: parsed.code,
        simulateExpired: process.env.NODE_ENV === 'production' ? false : parsed.simulateExpired,
      });
      sendEnvelope(res, 200, verified);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/recovery/reset-password', authLoginRateLimit, (req, res, next) => {
    try {
      const parsed = resetPasswordSchema.parse(req.body);
      const session = resetPasswordWithToken({
        challengeId: parsed.challengeId,
        resetToken: parsed.resetToken,
        newPassword: parsed.newPassword,
        revokeOtherSessions: parsed.revokeOtherSessions,
      });
      setSessionCookie(req, res, session);
      sendEnvelope(res, 200, session);
    } catch (err) {
      next(err);
    }
  });

  // Restore active session from HttpOnly cookie or Bearer token (survives browser reloads & server restarts)
  router.get('/auth/session', requireAuth, async (req, res, next) => {
    try {
      const active = req.authToken ? await getActiveSessionWithFreshUser(req.authToken) : null;
      if (!active) {
        throw new ApiProblemError({
          status: 401,
          code: 'SESSION_INVALID',
          title: 'Sessão inválida ou expirada',
          detail: 'Inicie sessão novamente para continuar.',
        });
      }
      sendEnvelope(res, 200, active);
    } catch (err) {
      next(err);
    }
  });

  // Exploration / Preview session endpoint (disabled in production; isolated ephemeral guest in preview)
  router.post('/auth/session', authRegisterRateLimit, async (req, res, next) => {
    try {
      const parsed = createSessionSchema.parse(req.body ?? {});
      const headerLoc = req.header('X-Kudula-Locale');
      const locale =
        parsed?.locale ??
        (headerLoc === 'pt-AO' || headerLoc === 'pt-PT' || headerLoc === 'en-US' || headerLoc === 'fr-FR'
          ? headerLoc
          : undefined);
      const session = await createFoundationSession({
        name: parsed?.name,
        institution: parsed?.institution,
        locale,
      });
      setSessionCookie(req, res, session);
      sendEnvelope(res, 201, session);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/logout', requireAuth, (req, res) => {
    if (req.authToken) {
      revokeSession(req.authToken);
    }
    clearSessionCookie(req, res);
    sendEnvelope(res, 200, { signedOut: true });
  });

  router.patch('/auth/role', requireAuth, (req, res, next) => {
    try {
      if (req.body && typeof req.body === 'object' && (req.body as { role?: unknown }).role === 'admin') {
        throw new ApiProblemError({
          status: 403,
          code: 'FORBIDDEN_ROLE_ESCALATION',
          title: 'Alteração de papel não permitida',
          detail: 'Não é permitido atribuir privilégios de administrador por esta rota.',
        });
      }
      const { role } = updateRoleSchema.parse(req.body);
      const updated = foundationStore.userRepo.updateRole(req.authUser!.id, role);
      if (!updated) {
        throw new ApiProblemError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Utilizador não encontrado',
          detail: 'Não foi possível actualizar o papel do utilizador.',
        });
      }
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  // --- User Profile, Preferences & Portability (SCR-94) ---
  router.get('/users/me', requireAuth, (req, res) => {
    sendEnvelope(res, 200, req.authUser!);
  });

  router.patch('/users/me', requireAuth, async (req, res, next) => {
    try {
      const patch = updateProfileSchema.parse(req.body);
      const updated = await saveUserProfilePatch(req.authUser!.id, patch);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/users/me/welcome-card-seen', requireAuth, async (req, res, next) => {
    try {
      const updated = await markWelcomeCardSeenForUser(req.authUser!.id);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/users/me/resend-welcome-card',
    requireAuth,
    welcomeCardResendRateLimit,
    async (req, res, next) => {
      try {
        const originHeader = req.header('origin');
        const forwardedProto = req.header('x-forwarded-proto')?.split(',')[0]?.trim();
        const hostHeader = req.header('x-forwarded-host') || req.header('host');
        const derivedBaseUrl =
          originHeader && /^https?:\/\//i.test(originHeader)
            ? originHeader
            : hostHeader
              ? `${forwardedProto || req.protocol}://${hostHeader}`
              : undefined;
        const headerLoc = req.header('X-Kudula-Locale');
        const locale =
          headerLoc === 'pt-AO' || headerLoc === 'pt-PT' || headerLoc === 'en-US' || headerLoc === 'fr-FR'
            ? headerLoc
            : undefined;
        const result = await resendWelcomeCardEmailForUser(req.authUser!.id, {
          appBaseUrl: derivedBaseUrl,
          locale,
        });
        sendEnvelope(res, 200, result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch('/users/me/preferences', requireAuth, async (req, res, next) => {
    try {
      const patch = updatePreferencesSchema.parse(req.body);
      const updated = await saveUserPreferencesPatch(req.authUser!.id, patch);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  // --- User Profile Avatar Upload, Reset & Confinement-Safe Serving ---
  const avatarUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_AVATAR_BYTES },
  });

  router.post(
    '/users/me/avatar',
    requireAuth,
    uploadRateLimit,
    avatarUpload.single('file'),
    async (req, res, next) => {
      try {
        if (!req.file?.buffer) {
          throw new ApiProblemError({
            status: 400,
            code: 'AVATAR_FILE_REQUIRED',
            title: 'Ficheiro de imagem em falta',
            detail: 'Seleccione uma imagem PNG, JPG ou WebP até 2 MB.',
          });
        }
        const saved = await saveUserAvatarFile(
          req.authUser!.id,
          req.file.buffer,
          req.authUser!.avatarUrl,
        );
        const updated = foundationStore.userRepo.updateAvatar(
          req.authUser!.id,
          saved.avatarUrl,
        );
        if (!updated) {
          throw new ApiProblemError({
            status: 404,
            code: 'USER_NOT_FOUND',
            title: 'Utilizador não encontrado',
            detail: 'Não foi possível actualizar o avatar do utilizador.',
          });
        }
        sendEnvelope(res, 200, updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete('/users/me/avatar', requireAuth, async (req, res, next) => {
    try {
      await deleteUserAvatarFileByUrl(req.authUser!.avatarUrl);
      const updated = foundationStore.userRepo.updateAvatar(req.authUser!.id, null);
      if (!updated) {
        throw new ApiProblemError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Utilizador não encontrado',
          detail: 'Não foi possível repor o avatar do utilizador.',
        });
      }
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.get('/avatars/:filename', async (req, res, next) => {
    try {
      const resolved = await resolveUserAvatarFile(req.params.filename);
      if (!resolved) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', resolved.mimeType);
      res.setHeader('Content-Length', String(resolved.buffer.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(resolved.buffer);
    } catch (err) {
      next(err);
    }
  });

  // --- KUDU Mascot Short State Videos (Server-Cached MP4/WebM Clips) ---
  const kuduVideoUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_KUDU_VIDEO_BYTES },
  });

  router.get('/kudu/videos', (_req, res, next) => {
    try {
      sendEnvelope(res, 200, listKuduVideoCatalog());
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/kudu/videos/:stateId',
    requireAuth,
    uploadRateLimit,
    kuduVideoUpload.single('file'),
    (req, res, next) => {
      try {
        if (!req.file?.buffer) {
          throw new ApiProblemError({
            status: 400,
            code: 'VIDEO_FILE_REQUIRED',
            title: 'Ficheiro de vídeo em falta',
            detail: 'Envie um clipe MP4 ou WebM até 8 MB para este estado do KUDU.',
          });
        }
        const saved = saveKuduStateVideo(req.params.stateId, req.file.buffer);
        sendEnvelope(res, 200, {
          item: saved,
          catalog: listKuduVideoCatalog(),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete('/kudu/videos/:stateId', requireAuth, (req, res, next) => {
    try {
      const result = deleteKuduStateVideo(req.params.stateId);
      sendEnvelope(res, 200, {
        ...result,
        catalog: listKuduVideoCatalog(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/kudu/videos/:stateId/media', (req, res, next) => {
    try {
      const found = resolveKuduStateVideoFile(req.params.stateId);
      if (!found) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', found.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.sendFile(found.filePath);
    } catch (err) {
      next(err);
    }
  });

  const handleSaveOnboarding: RequestHandler = async (req, res, next) => {
    try {
      const patch = updateOnboardingSchema.parse(req.body ?? {});
      const updated = await saveUserOnboarding(req.authUser!.id, patch);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  };

  router.patch('/users/me/onboarding', requireAuth, handleSaveOnboarding);
  router.post('/auth/onboarding', requireAuth, handleSaveOnboarding);

  router.get('/users/me/export', requireAuth, async (req, res, next) => {
    try {
      const workspaces = foundationStore.workspaceRepo.listByOwner(req.authUser!.id);
      const documents = (await listDocumentsForUserAsync(req.authUser!.id)).map((d) => ({
        id: d.id,
        title: d.title,
        originalFilename: d.originalFilename,
        format: d.format,
        discipline: d.discipline,
        status: d.status,
        pageCount: d.pageCount,
        wordCount: d.wordCount,
        readingProgress: d.readingProgress,
        sha256Prefix: d.sha256Prefix,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      }));
      const careerProfile = getOrCreateCareerProfile(req.authUser!);
      const userIntelligence = getKuiProfileForUser(req.authUser!);
      sendEnvelope(res, 200, {
      exportedAt: new Date().toISOString(),
      schemaVersion: 'kudula-f2-export-v1',
      compliance: 'Lei n.º 22/11 (APD Angola) · RGPD · LGPD',
      legalConsent: {
        termsAcceptedAt: req.authUser!.termsAcceptedAt ?? null,
        termsVersion: req.authUser!.termsVersion ?? null,
      },
      user: req.authUser!,
      careerProfile,
      userIntelligence,
        workspaces,
        documents,
      });
    } catch (err) {
      next(err);
    }
  });

  // --- Right to Erasure (Lei n.º 22/11 APD Angola / RGPD Art. 17 / LGPD Art. 18) ---
  router.delete('/users/me', requireAuth, authLoginRateLimit, async (req, res, next) => {
    try {
      const parsed = deleteAccountSchema.parse(req.body ?? {});
      const result = await deleteUserAccount(req.authUser!.id, parsed.password);
      clearSessionCookie(req, res);
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  // --- Smart Library Documents (SCR-10 & SCR-11: PDF & TXT) ---
  router.get('/documents', requireAuth, async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const discipline = typeof req.query.discipline === 'string' ? req.query.discipline : undefined;
      const format = typeof req.query.format === 'string' ? req.query.format : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const sort = typeof req.query.sort === 'string' ? req.query.sort : undefined;

      const docs = await listDocumentsForUserAsync(req.authUser!.id, {
        q,
        discipline,
        format,
        status,
        sort,
      });
      sendEnvelope(res, 200, docs);
    } catch (err) {
      next(err);
    }
  });

  // Canonical POST /api/v1/documents (supports both multipart file upload and JSON text creation)
  router.post(
    '/documents',
    requireAuth,
    uploadRateLimit,
    (req, res, next) => {
      const contentType = req.headers['content-type'] ?? '';
      if (!contentType.toLowerCase().includes('multipart/form-data')) {
        next();
        return;
      }
      uploadMiddleware.single('file')(req, res, (err) => {
        if (!err) {
          next();
          return;
        }
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          const maxMb = Math.round(MAX_DOCUMENT_BYTES / (1024 * 1024));
          next(
            new ApiProblemError({
              status: 413,
              code: 'FILE_TOO_LARGE',
              title: `Ficheiro excede ${maxMb} MB`,
              detail: `O ficheiro enviado ultrapassa o limite máximo de ${maxMb} MB por documento.`,
            }),
          );
          return;
        }
        next(
          new ApiProblemError({
            status: 400,
            code: 'UPLOAD_FAILED',
            title: 'Falha ao receber o ficheiro',
            detail: err instanceof Error ? err.message : 'Pedido multipart inválido.',
          }),
        );
      });
    },
    async (req, res, next) => {
      try {
        const resolveWorkspace = (rawWs?: string): string => {
          const requestedWs = (rawWs ?? '').trim();
          if (requestedWs) {
            const foundWs = foundationStore.workspaceRepo.findById(requestedWs);
            if (!foundWs) {
              throw new ApiProblemError({
                status: 404,
                code: 'WORKSPACE_NOT_FOUND',
                title: 'Workspace não encontrado',
                detail: 'O workspace indicado não existe na sua conta.',
              });
            }
            if (foundWs.ownerId !== req.authUser!.id) {
              throw new ApiProblemError({
                status: 403,
                code: 'WORKSPACE_FORBIDDEN',
                title: 'Acesso negado ao workspace',
                detail: 'Não tem permissão para carregar documentos num workspace de outro utilizador.',
              });
            }
            return foundWs.id;
          }
          const workspaces = foundationStore.workspaceRepo.listByOwner(req.authUser!.id);
          return workspaces[0]?.id ?? 'ws_default';
        };

        if (req.file) {
          const workspaceId = resolveWorkspace(
            typeof req.body?.workspaceId === 'string' ? req.body.workspaceId : undefined,
          );
          const discipline =
            typeof req.body?.discipline === 'string' && req.body.discipline.trim()
              ? req.body.discipline.trim().slice(0, 64)
              : 'Geral';
          const title =
            typeof req.body?.title === 'string' && req.body.title.trim()
              ? req.body.title.trim().slice(0, 120)
              : undefined;
          const simulateError =
            process.env.NODE_ENV !== 'production' &&
            (req.body?.simulateError === 'true' || req.body?.simulateError === true);

          const created = await uploadDocumentFile({
            ownerId: req.authUser!.id,
            workspaceId,
            buffer: req.file.buffer,
            originalFilename: req.file.originalname,
            mimeType: req.file.mimetype,
            discipline,
            title,
            simulateError,
          });
          sendEnvelope(res, 201, created);
          return;
        }

        const parsed = createTextDocumentSchema.parse(req.body);
        const workspaceId = resolveWorkspace(parsed.workspaceId);
        const created = await createPastedTextDocument({
          ownerId: req.authUser!.id,
          workspaceId,
          title: parsed.title,
          content: parsed.content,
          discipline: parsed.discipline,
        });
        sendEnvelope(res, 201, created);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/documents/upload',
    requireAuth,
    uploadRateLimit,
    (req, res, next) => {
      uploadMiddleware.single('file')(req, res, (err) => {
        if (!err) {
          next();
          return;
        }
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          const maxMb = Math.round(MAX_DOCUMENT_BYTES / (1024 * 1024));
          next(
            new ApiProblemError({
              status: 413,
              code: 'FILE_TOO_LARGE',
              title: `Ficheiro excede ${maxMb} MB`,
              detail: `O ficheiro enviado ultrapassa o limite máximo de ${maxMb} MB por documento.`,
            }),
          );
          return;
        }
        next(
          new ApiProblemError({
            status: 400,
            code: 'UPLOAD_FAILED',
            title: 'Falha ao receber o ficheiro',
            detail: err instanceof Error ? err.message : 'Pedido multipart inválido.',
          }),
        );
      });
    },
    async (req, res, next) => {
      try {
        if (!req.file) {
          throw new ApiProblemError({
            status: 400,
            code: 'FILE_REQUIRED',
            title: 'Ficheiro em falta',
            detail: 'Seleccione um ficheiro PDF ou TXT para importar.',
          });
        }

        const requestedWs =
          typeof req.body?.workspaceId === 'string' ? req.body.workspaceId.trim() : '';
        let workspaceId: string;
        if (requestedWs) {
          const foundWs = foundationStore.workspaceRepo.findById(requestedWs);
          if (!foundWs) {
            throw new ApiProblemError({
              status: 404,
              code: 'WORKSPACE_NOT_FOUND',
              title: 'Workspace não encontrado',
              detail: 'O workspace indicado não existe na sua conta.',
            });
          }
          if (foundWs.ownerId !== req.authUser!.id) {
            throw new ApiProblemError({
              status: 403,
              code: 'WORKSPACE_FORBIDDEN',
              title: 'Acesso negado ao workspace',
              detail: 'Não tem permissão para carregar documentos num workspace de outro utilizador.',
            });
          }
          workspaceId = foundWs.id;
        } else {
          const workspaces = foundationStore.workspaceRepo.listByOwner(req.authUser!.id);
          workspaceId = workspaces[0]?.id ?? 'ws_default';
        }

        const discipline =
          typeof req.body?.discipline === 'string' && req.body.discipline.trim()
            ? req.body.discipline.trim().slice(0, 64)
            : 'Geral';

        const title =
          typeof req.body?.title === 'string' && req.body.title.trim()
            ? req.body.title.trim().slice(0, 120)
            : undefined;

        const simulateError =
          process.env.NODE_ENV !== 'production' &&
          (req.body?.simulateError === 'true' || req.body?.simulateError === true);

        const created = await uploadDocumentFile({
          ownerId: req.authUser!.id,
          workspaceId,
          buffer: req.file.buffer,
          originalFilename: req.file.originalname,
          mimeType: req.file.mimetype,
          discipline,
          title,
          simulateError,
        });

        sendEnvelope(res, 201, created);
      } catch (err) {
        next(err);
      }
    },
  );

  // Resumable chunked JSON upload pipeline (proxy-safe for PDF, Excel, PowerPoint, TXT up to 25 MB)
  router.post('/documents/uploads/init', requireAuth, uploadRateLimit, (req, res, next) => {
    try {
      const parsed = initChunkedUploadSchema.parse(req.body);
      let workspaceId: string;
      if (parsed.workspaceId && parsed.workspaceId.trim()) {
        const foundWs = foundationStore.workspaceRepo.findById(parsed.workspaceId.trim());
        if (!foundWs) {
          throw new ApiProblemError({
            status: 404,
            code: 'WORKSPACE_NOT_FOUND',
            title: 'Workspace não encontrado',
            detail: 'O workspace indicado não existe na sua conta.',
          });
        }
        if (foundWs.ownerId !== req.authUser!.id) {
          throw new ApiProblemError({
            status: 403,
            code: 'WORKSPACE_FORBIDDEN',
            title: 'Acesso negado ao workspace',
            detail: 'Não tem permissão para iniciar carregamentos num workspace de outro utilizador.',
          });
        }
        workspaceId = foundWs.id;
      } else {
        const workspaces = foundationStore.workspaceRepo.listByOwner(req.authUser!.id);
        workspaceId = workspaces[0]?.id ?? 'ws_default';
      }

      const session = initChunkedUploadSession({
        ownerId: req.authUser!.id,
        workspaceId,
        originalFilename: parsed.originalFilename,
        mimeType: parsed.mimeType,
        totalBytes: parsed.totalBytes,
        totalChunks: parsed.totalChunks,
        discipline: parsed.discipline,
        title: parsed.title,
        simulateError: process.env.NODE_ENV === 'production' ? false : parsed.simulateError,
      });
      sendEnvelope(res, 201, session);
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/uploads/:uploadId/chunk', requireAuth, (req, res, next) => {
    try {
      const parsed = appendUploadChunkSchema.parse(req.body);
      const ack = appendChunkToUploadSession({
        uploadId: req.params.uploadId,
        ownerId: req.authUser!.id,
        chunkIndex: parsed.chunkIndex,
        dataBase64: parsed.dataBase64,
      });
      sendEnvelope(res, 200, ack);
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/uploads/:uploadId/complete', requireAuth, async (req, res, next) => {
    try {
      const created = await completeChunkedUploadSession({
        uploadId: req.params.uploadId,
        ownerId: req.authUser!.id,
      });
      sendEnvelope(res, 201, created);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/documents/uploads/:uploadId', requireAuth, (req, res, next) => {
    try {
      const result = abortChunkedUploadSession(req.params.uploadId, req.authUser!.id);
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/text', requireAuth, uploadRateLimit, async (req, res, next) => {
    try {
      const parsed = createTextDocumentSchema.parse(req.body);
      let workspaceId: string;
      if (parsed.workspaceId && parsed.workspaceId.trim()) {
        const foundWs = foundationStore.workspaceRepo.findById(parsed.workspaceId.trim());
        if (!foundWs) {
          throw new ApiProblemError({
            status: 404,
            code: 'WORKSPACE_NOT_FOUND',
            title: 'Workspace não encontrado',
            detail: 'O workspace indicado não existe na sua conta.',
          });
        }
        if (foundWs.ownerId !== req.authUser!.id) {
          throw new ApiProblemError({
            status: 403,
            code: 'WORKSPACE_FORBIDDEN',
            title: 'Acesso negado ao workspace',
            detail: 'Não tem permissão para criar documentos num workspace de outro utilizador.',
          });
        }
        workspaceId = foundWs.id;
      } else {
        const workspaces = foundationStore.workspaceRepo.listByOwner(req.authUser!.id);
        workspaceId = workspaces[0]?.id ?? 'ws_default';
      }

      const created = await createPastedTextDocument({
        ownerId: req.authUser!.id,
        workspaceId,
        title: parsed.title,
        content: parsed.content,
        discipline: parsed.discipline,
      });
      sendEnvelope(res, 201, created);
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id', requireAuth, async (req, res, next) => {
    try {
      const doc = await getDocumentForUserAsync(req.params.id, req.authUser!.id);
      sendEnvelope(res, 200, doc);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/documents/:id', requireAuth, async (req, res, next) => {
    try {
      const patch = updateDocumentSchema.parse(req.body);
      const updated = await updateDocumentForUser(req.params.id, req.authUser!.id, patch);
      if (patch.markOpened) {
        recordBehavioralEventForUser(req.authUser!, {
          eventType: 'document_opened',
          module: 'library',
          activityId: updated.id,
          properties: { format: updated.format, discipline: updated.discipline },
          source: 'backend',
        });
      }
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/reprocess', requireAuth, async (req, res, next) => {
    try {
      const updated = await reprocessDocumentForUser(req.params.id, req.authUser!.id);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id/download', requireAuth, async (req, res, next) => {
    try {
      const info = await getDocumentDownloadInfo(req.params.id, req.authUser!.id);
      res.setHeader('Content-Type', info.mimeType);
      res.setHeader('Content-Length', String(info.buffer.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${info.downloadName}"; filename*=UTF-8''${encodeURIComponent(info.utf8DownloadName)}`,
      );
      res.send(info.buffer);
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id/chunks', requireAuth, async (req, res, next) => {
    try {
      const chunks = await getDocumentChunksForUser(req.params.id, req.authUser!.id);
      sendEnvelope(res, 200, chunks);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/documents/:id', requireAuth, async (req, res, next) => {
    try {
      const result = await deleteDocumentForUser(req.params.id, req.authUser!.id);
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  // --- Learning Studio 1.1 & Contextual Tutor Kudu (Phase F2) ---
  router.get('/studio/:workspaceId', requireAuth, async (req, res, next) => {
    try {
      await ensureOwnerDocumentsHydratedForStudio(req.authUser!.id);
      const session = getOrCreateStudioSession(req.params.workspaceId, req.authUser!.id);
      sendEnvelope(res, 200, session);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/studio/:workspaceId/sources', requireAuth, async (req, res, next) => {
    try {
      const parsed = studioSourcesSchema.parse(req.body);
      await ensureOwnerDocumentsHydratedForStudio(req.authUser!.id, parsed.linkedDocumentIds);
      const updated = updateStudioSources(req.params.workspaceId, req.authUser!.id, parsed);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/tutor/ask', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const parsed = studioTutorAskSchema.parse(req.body);
      await ensureOwnerDocumentsHydratedForStudio(req.authUser!.id);
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const userWithLocale = {
        ...req.authUser!,
        preferences: { ...req.authUser!.preferences, locale: effectiveLocale },
      };
      await assertPilotTutorQuotaForUser(req.authUser!);
      const result = await askTutorKudu(req.params.workspaceId, userWithLocale, parsed);
      void recordPilotUsageEventForUser(req.authUser!, 'tutor_question');
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  // Real-time SSE streaming Tutor Kudu endpoint with sequential IDs + Last-Event-ID replay buffer
  router.post('/studio/:workspaceId/tutor/ask-stream', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    const reqLocale = resolveRequestLocale(
      undefined,
      req.header('x-kudula-locale'),
      req.authUser?.preferences?.locale,
    );

    // Anti-IDOR check BEFORE flushing SSE headers so unauthorized access returns HTTP 403/404 JSON
    try {
      await ensureOwnerDocumentsHydratedForStudio(req.authUser!.id);
      getOrCreateStudioSession(req.params.workspaceId, req.authUser!.id);
    } catch (err) {
      next(err);
      return;
    }

    // Optional inline resume when client sends X-Stream-Id + Last-Event-ID on POST
    const resumeStreamId = req.header('x-stream-id')?.trim();
    const lastEventId = parseLastEventId(req);
    if (resumeStreamId) {
      try {
        const existing = sseStreamRegistry.getOwnedStream({
          streamId: resumeStreamId,
          ownerId: req.authUser!.id,
          workspaceId: req.params.workspaceId,
          kind: 'tutor_ask',
        });
        existing.attachResponse(res, lastEventId);
        return;
      } catch (err) {
        next(err);
        return;
      }
    }

    let parsed: z.infer<typeof studioTutorAskSchema>;
    try {
      parsed = studioTutorAskSchema.parse(req.body);
    } catch (err) {
      res.status(400).json({
        type: 'https://kudula.ao/problems/validation_error',
        title: pickServerLocale(reqLocale, {
          pt: 'Pedido inválido',
          en: 'Invalid request',
          fr: 'Requête invalide',
        }),
        status: 400,
        detail:
          err instanceof Error
            ? err.message
            : pickServerLocale(reqLocale, {
                pt: 'Dados inválidos para o Tutor Kudu.',
                en: 'Invalid payload for Tutor Kudu.',
                fr: 'Données invalides pour le Tuteur Kudu.',
              }),
        instance: req.originalUrl,
        code: 'VALIDATION_ERROR',
        requestId: res.locals.requestId ?? 'req_stream',
      });
      return;
    }

    // Soft cap check BEFORE flushing SSE headers so pilot quota exhaustion returns HTTP 429 JSON cleanly
    try {
      await assertPilotTutorQuotaForUser(req.authUser!);
    } catch (err) {
      next(err);
      return;
    }

    const stream = sseStreamRegistry.create({
      ownerId: req.authUser!.id,
      workspaceId: req.params.workspaceId,
      kind: 'tutor_ask',
    });
    stream.attachResponse(res, 0);

    const userWithLocale = {
      ...req.authUser!,
      preferences: { ...req.authUser!.preferences, locale: reqLocale },
    };

    const streamStartedAt = Date.now();
    // Run producer decoupled from a single socket so transient network drops can resume via Last-Event-ID
    void (async () => {
      try {
        const result = await askTutorKuduStream(
          req.params.workspaceId,
          userWithLocale,
          parsed,
          {
            onStatus: (stage, detail) => stream.emit('status', { stage, detail }),
            onDelta: (text) => stream.emit('delta', { text }),
          },
        );
        void recordPilotUsageEventForUser(req.authUser!, 'tutor_question');
        stream.emit('done', result);
        structuredLogger.info('sse.stream.completed', {
          requestId: req.requestId,
          userId: req.authUser!.id,
          latencyMs: Date.now() - streamStartedAt,
          meta: { kind: 'tutor_ask', streamId: stream.id, workspaceId: req.params.workspaceId },
        });
      } catch (err) {
        const detail =
          err instanceof ApiProblemError
            ? err.message
            : err instanceof Error
              ? err.message
              : pickServerLocale(reqLocale, {
                  pt: 'Não foi possível concluir a resposta em tempo real.',
                  en: 'Could not complete the real-time response.',
                  fr: 'Impossible de terminer la réponse en temps réel.',
                });
        const code = err instanceof ApiProblemError ? err.code : 'AI_STREAM_ERROR';
        const title =
          err instanceof ApiProblemError
            ? err.title
            : pickServerLocale(reqLocale, {
                pt: 'Falha temporária no Tutor Kudu',
                en: 'Temporary Tutor Kudu failure',
                fr: 'Défaillance temporaire du Tuteur Kudu',
              });
        const isTimeout = code === 'AI_TIMEOUT' || /timeout|timed out/i.test(detail);
        structuredLogger.error(isTimeout ? 'sse.stream.timeout' : 'sse.stream.error', {
          requestId: req.requestId,
          userId: req.authUser!.id,
          latencyMs: Date.now() - streamStartedAt,
          errorCode: code,
          meta: { kind: 'tutor_ask', streamId: stream.id, workspaceId: req.params.workspaceId },
        });
        stream.emit('error', { code, title, detail });
      }
    })();
  });

  // Resume an active or recently completed Tutor Kudu SSE stream using Last-Event-ID
  router.get('/studio/:workspaceId/tutor/ask-stream/:streamId', requireAuth, (req, res, next) => {
    try {
      getOrCreateStudioSession(req.params.workspaceId, req.authUser!.id);
      const stream = sseStreamRegistry.getOwnedStream({
        streamId: req.params.streamId,
        ownerId: req.authUser!.id,
        workspaceId: req.params.workspaceId,
        kind: 'tutor_ask',
      });
      stream.attachResponse(res, parseLastEventId(req));
    } catch (err) {
      next(err);
    }
  });

  // Switch Tutor Kudu pedagogical mode (Normal <-> Socratic) preserving conversation history
  router.patch('/studio/:workspaceId/tutor/mode', requireAuth, (req, res, next) => {
    try {
      const parsed = studioTutorModeSchema.parse(req.body ?? {});
      const updated = updateTutorPedagogicalMode(
        req.params.workspaceId,
        req.authUser!.id,
        parsed.mode,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  // Complete active Socratic exploration and generate structured 6-section synthesis + evidence
  router.post(
    '/studio/:workspaceId/tutor/socratic/complete',
    requireAuth,
    async (req, res, next) => {
      try {
        const parsed = studioSocraticCompleteSchema.parse(req.body ?? {});
        const effectiveLocale = resolveRequestLocale(
          undefined,
          req.header('x-kudula-locale'),
          req.authUser?.preferences?.locale,
        );
        const userWithLocale = {
          ...req.authUser!,
          preferences: { ...req.authUser!.preferences, locale: effectiveLocale },
        };
        const result = await completeSocraticSession(
          req.params.workspaceId,
          userWithLocale,
          parsed ?? undefined,
        );
        sendEnvelope(res, 200, result);
      } catch (err) {
        next(err);
      }
    },
  );

  // Live inline editing of persisted Tutor Kudu responses
  router.patch('/studio/:workspaceId/messages/:messageId', requireAuth, (req, res, next) => {
    try {
      const schema = z.object({
        content: z.string().trim().min(1, 'O texto não pode ficar vazio.').max(20_000),
      });
      const parsed = schema.parse(req.body);
      const updated = updateStudioChatMessage(
        req.params.workspaceId,
        req.authUser!.id,
        req.params.messageId,
        parsed.content,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/proposals/overview', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const result = await generateOverviewProposal(req.params.workspaceId, req.authUser!);
      sendEnvelope(res, 201, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/proposals/program', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const parsed = studioProgramProposalSchema.parse(req.body ?? {});
      const result = await generateStudyProgramProposal(
        req.params.workspaceId,
        req.authUser!,
        parsed?.focusPrompt,
      );
      sendEnvelope(res, 201, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/approvals/:proposalId/decide', requireAuth, (req, res, next) => {
    try {
      const parsed = studioApprovalDecisionSchema.parse(req.body);
      const updated = decideApprovalProposal(
        req.params.workspaceId,
        req.authUser!.id,
        req.params.proposalId,
        parsed,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/artifacts', requireAuth, (req, res, next) => {
    try {
      const parsed = studioArtifactSchema.parse(req.body);
      const updated = saveStudioArtifact(req.params.workspaceId, req.authUser!.id, parsed);
      sendEnvelope(res, 201, updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/studio/:workspaceId/artifacts/:artifactId', requireAuth, (req, res, next) => {
    try {
      const updated = deleteStudioArtifact(
        req.params.workspaceId,
        req.authUser!.id,
        req.params.artifactId,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/notes', requireAuth, (req, res, next) => {
    try {
      const parsed = studioMarginNoteSchema.parse(req.body);
      const updated = addStudioMarginNote(req.params.workspaceId, req.authUser!.id, parsed);
      sendEnvelope(res, 201, updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/studio/:workspaceId/notes/:noteId', requireAuth, (req, res, next) => {
    try {
      const updated = deleteStudioMarginNote(
        req.params.workspaceId,
        req.authUser!.id,
        req.params.noteId,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/studio/:workspaceId/program', requireAuth, (req, res, next) => {
    try {
      const parsed = studioProgramManualSchema.parse(req.body);
      const updated = updateStudioProgramManual(
        req.params.workspaceId,
        req.authUser!.id,
        parsed.programModules,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  // --- Phase F3: Learning Studio 1.2 — Document Intelligence & Knowledge Manipulation ---
  router.post('/studio/:workspaceId/analysis/generate', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const schema = z.object({ focusPrompt: z.string().trim().max(500).optional() }).optional();
      const parsed = schema.parse(req.body ?? {});
      const updated = await generateAnalysisSynthesis(
        req.params.workspaceId,
        req.authUser!,
        parsed?.focusPrompt,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/studio/:workspaceId/analysis', requireAuth, (req, res, next) => {
    try {
      const body = req.body as { analysis?: Parameters<typeof saveAnalysisSynthesis>[2] };
      if (!body?.analysis || typeof body.analysis !== 'object') {
        throw new ApiProblemError({
          status: 400,
          code: 'INVALID_ANALYSIS_PAYLOAD',
          title: 'Dados de síntese inválidos',
          detail: 'Forneça o objecto de síntese actualizado para guardar.',
        });
      }
      const updated = saveAnalysisSynthesis(
        req.params.workspaceId,
        req.authUser!.id,
        body.analysis,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  // --- Bloco 1: Motor de Estudo Rápido (Modo Exame) ---
  router.post('/studio/:workspaceId/exam-mode/generate', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const examModeSchema = z.object({
        mode: z.enum(['solve_exam', 'qa_20', 'revision_sheet']),
        documentId: z.string().trim().min(1, 'Selecione o documento base.').max(80),
        examDocumentId: z.string().trim().min(1).max(80).optional(),
        examQuestionsText: z.string().trim().max(15000).optional(),
        locale: z.enum(['pt-AO', 'pt-PT', 'en-US', 'fr-FR']).optional(),
      });
      const parsed = examModeSchema.parse(req.body ?? {});
      const requestLocale = resolveRequestLocale(
        parsed.locale ?? req.authUser?.preferences?.locale,
        req.header('X-Kudula-Locale'),
      );
      await assertPilotQuizQuotaForUser(req.authUser!);
      const result = await generateExamModeMaterial(req.params.workspaceId, req.authUser!, {
        mode: parsed.mode,
        documentId: parsed.documentId,
        examDocumentId: parsed.examDocumentId,
        examQuestionsText: parsed.examQuestionsText,
        locale: requestLocale,
      });
      void recordPilotUsageEventForUser(req.authUser!, 'quiz_generated');
      recordBehavioralEventForUser(req.authUser!, {
        eventType: 'summary_generated',
        module: 'studio',
        contextId: req.params.workspaceId,
        activityId: parsed.documentId,
        properties: { format: `exam_mode_${parsed.mode}` },
        source: 'backend',
      });
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/summary/generate', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const schema = z
        .object({ documentId: z.string().trim().max(64).nullable().optional() })
        .optional();
      const parsed = schema.parse(req.body ?? {});
      const updated = await generateLayeredSummary(
        req.params.workspaceId,
        req.authUser!,
        parsed?.documentId,
      );
      recordBehavioralEventForUser(req.authUser!, {
        eventType: 'summary_generated',
        module: 'studio',
        contextId: req.params.workspaceId,
        activityId: parsed?.documentId ?? undefined,
        properties: { format: 'summary' },
        source: 'backend',
      });
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  // SSE streaming endpoint for SCR-17 Layered Summary with sequential IDs + Last-Event-ID replay buffer
  router.post('/studio/:workspaceId/summary/generate-stream', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    // Anti-IDOR check BEFORE flushing SSE headers so unauthorized access returns HTTP 403/404 JSON
    try {
      getOrCreateStudioSession(req.params.workspaceId, req.authUser!.id);
    } catch (err) {
      next(err);
      return;
    }

    const resumeStreamId = req.header('x-stream-id')?.trim();
    const lastEventId = parseLastEventId(req);
    if (resumeStreamId) {
      try {
        const existing = sseStreamRegistry.getOwnedStream({
          streamId: resumeStreamId,
          ownerId: req.authUser!.id,
          workspaceId: req.params.workspaceId,
          kind: 'summary_generate',
        });
        existing.attachResponse(res, lastEventId);
        return;
      } catch (err) {
        next(err);
        return;
      }
    }

    const schema = z
      .object({ documentId: z.string().trim().max(64).nullable().optional() })
      .optional();
    let parsed: z.infer<typeof schema>;
    try {
      parsed = schema.parse(req.body ?? {});
    } catch (err) {
      res.status(400).json({
        type: 'https://kudula.ao/problems/validation_error',
        title: 'Pedido inválido',
        status: 400,
        detail: err instanceof Error ? err.message : 'Parâmetros inválidos para o resumo.',
        instance: req.originalUrl,
        code: 'VALIDATION_ERROR',
        requestId: res.locals.requestId ?? 'req_sum',
      });
      return;
    }

    const stream = sseStreamRegistry.create({
      ownerId: req.authUser!.id,
      workspaceId: req.params.workspaceId,
      kind: 'summary_generate',
    });
    stream.attachResponse(res, 0);

    const authUser = req.authUser!;
    const workspaceId = req.params.workspaceId;

    const summaryStreamStartedAt = Date.now();
    void (async () => {
      try {
        const updated = await generateLayeredSummary(
          workspaceId,
          authUser,
          parsed?.documentId,
          (stage) => stream.emit('status', { stage }),
        );
        recordBehavioralEventForUser(authUser, {
          eventType: 'summary_generated',
          module: 'studio',
          contextId: workspaceId,
          activityId: parsed?.documentId ?? undefined,
          properties: { format: 'summary', streamed: true },
          source: 'backend',
        });
        stream.emit('done', updated);
        structuredLogger.info('sse.stream.completed', {
          requestId: req.requestId,
          userId: authUser.id,
          latencyMs: Date.now() - summaryStreamStartedAt,
          meta: { kind: 'summary_generate', streamId: stream.id, workspaceId },
        });
      } catch (err) {
        const detail =
          err instanceof ApiProblemError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Não foi possível gerar o resumo em 3 níveis.';
        const code = err instanceof ApiProblemError ? err.code : 'SUMMARY_STREAM_ERROR';
        const title =
          err instanceof ApiProblemError ? err.title : 'Erro ao gerar Resumo em 3 Níveis';
        const isTimeout = code === 'AI_TIMEOUT' || /timeout|timed out/i.test(detail);
        structuredLogger.error(isTimeout ? 'sse.stream.timeout' : 'sse.stream.error', {
          requestId: req.requestId,
          userId: authUser.id,
          latencyMs: Date.now() - summaryStreamStartedAt,
          errorCode: code,
          meta: { kind: 'summary_generate', streamId: stream.id, workspaceId },
        });
        stream.emit('error', { code, title, detail });
      }
    })();
  });

  // Resume an active or recently completed Layered Summary SSE stream using Last-Event-ID
  router.get('/studio/:workspaceId/summary/generate-stream/:streamId', requireAuth, (req, res, next) => {
    try {
      getOrCreateStudioSession(req.params.workspaceId, req.authUser!.id);
      const stream = sseStreamRegistry.getOwnedStream({
        streamId: req.params.streamId,
        ownerId: req.authUser!.id,
        workspaceId: req.params.workspaceId,
        kind: 'summary_generate',
      });
      stream.attachResponse(res, parseLastEventId(req));
    } catch (err) {
      next(err);
    }
  });

  router.patch('/studio/:workspaceId/summary', requireAuth, (req, res, next) => {
    try {
      const body = req.body as { layeredSummary?: Parameters<typeof saveLayeredSummary>[2] };
      if (!body?.layeredSummary || typeof body.layeredSummary !== 'object') {
        throw new ApiProblemError({
          status: 400,
          code: 'INVALID_SUMMARY_PAYLOAD',
          title: 'Dados de resumo inválidos',
          detail: 'Forneça o objecto de resumo multinível para guardar.',
        });
      }
      const updated = saveLayeredSummary(
        req.params.workspaceId,
        req.authUser!.id,
        body.layeredSummary,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/mindmap/generate', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const schema = z
        .object({ documentId: z.string().trim().max(64).nullable().optional() })
        .optional();
      const parsed = schema.parse(req.body ?? {});
      const updated = await generateMindMap(
        req.params.workspaceId,
        req.authUser!,
        parsed?.documentId,
      );
      recordBehavioralEventForUser(req.authUser!, {
        eventType: 'mindmap_generated',
        module: 'studio',
        contextId: req.params.workspaceId,
        activityId: parsed?.documentId ?? undefined,
        properties: { format: 'mindmap' },
        source: 'backend',
      });
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/studio/:workspaceId/mindmap', requireAuth, (req, res, next) => {
    try {
      const body = req.body as { mindMap?: Parameters<typeof saveMindMap>[2] };
      if (!body?.mindMap || typeof body.mindMap !== 'object') {
        throw new ApiProblemError({
          status: 400,
          code: 'INVALID_MINDMAP_PAYLOAD',
          title: 'Dados do mapa mental inválidos',
          detail: 'Forneça o mapa mental actualizado para guardar.',
        });
      }
      const updated = saveMindMap(req.params.workspaceId, req.authUser!.id, body.mindMap);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/semantic-graph/generate', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const updated = await generateSemanticGraph(req.params.workspaceId, req.authUser!);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/studio/:workspaceId/semantic-graph', requireAuth, (req, res, next) => {
    try {
      const body = req.body as { semanticGraph?: Parameters<typeof saveSemanticGraph>[2] };
      if (!body?.semanticGraph || typeof body.semanticGraph !== 'object') {
        throw new ApiProblemError({
          status: 400,
          code: 'INVALID_SEMANTIC_GRAPH_PAYLOAD',
          title: 'Dados do grafo semântico inválidos',
          detail: 'Forneça o grafo semântico actualizado para guardar.',
        });
      }
      const updated = saveSemanticGraph(
        req.params.workspaceId,
        req.authUser!.id,
        body.semanticGraph,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/ontology/generate', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const updated = await generateOntologyGraph(req.params.workspaceId, req.authUser!);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/studio/:workspaceId/ontology', requireAuth, (req, res, next) => {
    try {
      const body = req.body as { ontologyGraph?: Parameters<typeof saveOntologyGraph>[2] };
      if (!body?.ontologyGraph || typeof body.ontologyGraph !== 'object') {
        throw new ApiProblemError({
          status: 400,
          code: 'INVALID_ONTOLOGY_PAYLOAD',
          title: 'Dados do grafo ontológico inválidos',
          detail: 'Forneça o grafo ontológico actualizado para guardar.',
        });
      }
      const updated = saveOntologyGraph(
        req.params.workspaceId,
        req.authUser!.id,
        body.ontologyGraph,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/examples/generate', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const schema = z
        .object({
          domain: z.enum(['all', 'presencial', 'hibrido', 'tecnico']).optional(),
          difficulty: z.enum(['basico', 'intermedio', 'avancado']).optional(),
          focusPrompt: z.string().trim().max(400).optional(),
        })
        .optional();
      const parsed = schema.parse(req.body ?? {});
      const updated = await generatePracticalExamples(
        req.params.workspaceId,
        req.authUser!,
        parsed,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/studio/:workspaceId/examples', requireAuth, (req, res, next) => {
    try {
      const body = req.body as { practicalExamples?: Parameters<typeof savePracticalExamples>[2] };
      if (!body?.practicalExamples || typeof body.practicalExamples !== 'object') {
        throw new ApiProblemError({
          status: 400,
          code: 'INVALID_EXAMPLES_PAYLOAD',
          title: 'Dados de casos práticos inválidos',
          detail: 'Forneça os casos práticos actualizados para guardar.',
        });
      }
      const updated = savePracticalExamples(
        req.params.workspaceId,
        req.authUser!.id,
        body.practicalExamples,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/comparison/generate', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const schema = z.object({ syncFromAnalysis: z.boolean().optional() }).optional();
      const parsed = schema.parse(req.body ?? {});
      const updated = await generateComparisonMatrix(
        req.params.workspaceId,
        req.authUser!,
        parsed,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/studio/:workspaceId/comparison', requireAuth, (req, res, next) => {
    try {
      const body = req.body as { comparisonMatrix?: Parameters<typeof saveComparisonMatrix>[2] };
      if (!body?.comparisonMatrix || typeof body.comparisonMatrix !== 'object') {
        throw new ApiProblemError({
          status: 400,
          code: 'INVALID_COMPARISON_PAYLOAD',
          title: 'Dados da matriz comparativa inválidos',
          detail: 'Forneça a matriz comparativa actualizada para guardar.',
        });
      }
      const updated = saveComparisonMatrix(
        req.params.workspaceId,
        req.authUser!.id,
        body.comparisonMatrix,
      );
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/listen/prepare', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const schema = z
        .object({
          documentId: z.string().trim().max(64).nullable().optional(),
          mode: z.enum(['full', 'essential']).optional(),
        })
        .optional();
      const parsed = schema.parse(req.body ?? {});
      const updated = await prepareListenScript(req.params.workspaceId, req.authUser!, parsed);
      recordBehavioralEventForUser(req.authUser!, {
        eventType: 'format_selected',
        module: 'studio',
        contextId: req.params.workspaceId,
        activityId: parsed?.documentId ?? undefined,
        properties: { format: 'audio_voice', mode: parsed?.mode ?? 'full' },
        source: 'backend',
      });
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/listen/tts', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const schema = z.object({
        text: z.string().trim().min(2).max(1200),
        voiceName: z.enum(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']).optional(),
        voiceProfileId: z
          .enum([
            'nadia_pt_ao',
            'ines_pt_pt',
            'sofia_pt_br',
            'clara_pt_br',
            'mateus_pt_ao',
            'lucas_pt_br',
          ])
          .optional(),
      });
      const parsed = schema.parse(req.body);
      const audioRes = await synthesizeListenSegmentAudio(
        req.params.workspaceId,
        req.authUser!.id,
        {
          ...parsed,
          userLocale: normalizeAppLocale(
            req.header('x-kudula-locale') || req.authUser?.preferences?.locale,
          ),
        },
      );
      sendEnvelope(res, 200, audioRes);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/studio/:workspaceId/export/save-to-library',
    requireAuth,
    async (req, res, next) => {
      try {
        const schema = z.object({
          title: z.string().trim().min(2).max(120),
          markdownContent: z.string().trim().min(10).max(240000),
          discipline: z.string().trim().max(64).optional(),
        });
        const parsed = schema.parse(req.body);
        const doc = await saveExportedReportToLibrary(
          req.params.workspaceId,
          req.authUser!.id,
          parsed,
        );
        sendEnvelope(res, 201, doc);
      } catch (err) {
        next(err);
      }
    },
  );

  // --- Career Hub Architectural Foundation (Prepared F1/F2 -> Full Launch F7) ---
  router.get('/career/overview', requireAuth, (req, res, next) => {
    try {
      const requestLocale = req.header('x-kudula-locale') || req.authUser?.preferences?.locale;
      const overview = getCareerHubOverviewForUser(req.authUser!, requestLocale);
      sendEnvelope(res, 200, overview);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/career/profile', requireAuth, (req, res, next) => {
    try {
      const requestLocale = req.header('x-kudula-locale') || req.authUser?.preferences?.locale;
      const parsed = careerProfileUpdateSchema.parse(req.body);
      updateCareerProfileForUser(req.authUser!, parsed, requestLocale);
      const overview = getCareerHubOverviewForUser(req.authUser!, requestLocale);
      sendEnvelope(res, 200, overview);
    } catch (err) {
      next(err);
    }
  });

  // --- Workspaces ---
  router.get('/workspaces', requireAuth, (req, res) => {
    const items = foundationStore.workspaceRepo.listByOwner(req.authUser!.id);
    sendEnvelope(res, 200, items);
  });

  router.post('/workspaces', requireAuth, (req, res, next) => {
    try {
      const input = createWorkspaceSchema.parse(req.body);
      const created = foundationStore.workspaceRepo.create({
        ownerId: req.authUser!.id,
        name: input.name,
        description: input.description,
        defaultStudioTab: input.defaultStudioTab,
      });
      sendEnvelope(res, 201, created);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/workspaces/:id', requireAuth, (req, res, next) => {
    try {
      const patch = updateWorkspaceSchema.parse(req.body);
      const updated = foundationStore.workspaceRepo.update(req.params.id, req.authUser!.id, patch);
      if (!updated) {
        throw new ApiProblemError({
          status: 404,
          code: 'WORKSPACE_NOT_FOUND',
          title: 'Workspace não encontrado',
          detail: 'O workspace indicado não existe ou não pertence ao utilizador autenticado.',
        });
      }
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  // --- Async Tasks & SSE ---
  router.get('/tasks', requireAuth, (req, res) => {
    const tasks = taskEngine.listForUser(req.authUser!.id);
    sendEnvelope(res, 200, tasks);
  });

  router.post('/tasks', requireAuth, (req, res, next) => {
    try {
      const input = createTaskSchema.parse(req.body);
      const workspace = foundationStore.workspaceRepo.findById(input.workspaceId);
      if (!workspace || workspace.ownerId !== req.authUser!.id) {
        throw new ApiProblemError({
          status: 404,
          code: 'WORKSPACE_NOT_FOUND',
          title: 'Workspace inválido',
          detail: 'Não foi possível associar a tarefa ao workspace indicado.',
        });
      }

      const task = taskEngine.createAndRun({
        ownerId: req.authUser!.id,
        workspaceId: workspace.id,
        title: input.title,
        kind: input.kind,
        requiresApproval: input.requiresApproval,
      });
      sendEnvelope(res, 202, task);
    } catch (err) {
      next(err);
    }
  });

  router.get('/tasks/:id', requireAuth, (req, res, next) => {
    try {
      const task = taskEngine.getForUser(req.params.id, req.authUser!.id);
      sendEnvelope(res, 200, task);
    } catch (err) {
      next(err);
    }
  });

  router.post('/tasks/:id/approve', requireAuth, (req, res, next) => {
    try {
      const task = taskEngine.approve(req.params.id, req.authUser!.id);
      sendEnvelope(res, 200, task);
    } catch (err) {
      next(err);
    }
  });

  router.post('/tasks/:id/cancel', requireAuth, (req, res, next) => {
    try {
      const task = taskEngine.cancel(req.params.id, req.authUser!.id);
      sendEnvelope(res, 200, task);
    } catch (err) {
      next(err);
    }
  });

  router.get('/tasks/:id/events', requireAuth, (req, res, next) => {
    try {
      taskEngine.subscribeSse(req.params.id, req.authUser!.id, res, parseLastEventId(req));
    } catch (err) {
      next(err);
    }
  });

  // --- Kudu Voice (V0, V1, V2, V3 Learning Voice + V4–V5 Foundation) ---
  const learningVoiceInputSchema = z
    .object({
      activityType: z.enum(['oral_practice', 'guided_exercise', 'oral_knowledge_check']),
      topic: z.string().trim().max(180).optional(),
      socraticEnabled: z.boolean().optional(),
      documentId: z.string().trim().min(1).max(120).nullable().optional(),
      courseId: z.string().trim().min(1).max(120).nullable().optional(),
      moduleId: z.string().trim().min(1).max(120).nullable().optional(),
      lessonId: z.string().trim().min(1).max(120).nullable().optional(),
      exerciseId: z.string().trim().min(1).max(120).nullable().optional(),
    })
    .optional();

  const voiceTicketSchema = z.object({
    mode: z
      .enum([
        'tutor_contextual',
        'document_study',
        'oral_assessment',
        'career_coaching',
        'corporate_training',
      ])
      .optional(),
    voiceName: z.enum(['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir']).optional(),
    activeDocumentId: z.string().trim().min(1).max(120).nullable().optional(),
    activeTab: z.string().trim().max(48).optional(),
    learningVoice: learningVoiceInputSchema,
  });

  const learningVoiceEventSchema = z.object({
    event: z.enum([
      'hint_requested',
      'direct_explanation_requested',
      'retry_requested',
      'socratic_toggled',
      'next_question',
      'activity_completed',
    ]),
    socraticEnabled: z.boolean().optional(),
  });

  const voiceCompleteSchema = z.object({
    durationSeconds: z.number().min(0).max(14_400).optional(),
    status: z.enum(['completed', 'fallback_text', 'error']).optional(),
    syncToChat: z.boolean().optional(),
    transcript: z
      .array(
        z.object({
          id: z.string().min(1).max(80),
          role: z.enum(['user', 'tutor']),
          text: z.string().max(4000),
          timestamp: z.string().max(64),
          citations: z.array(z.any()).max(12).optional(),
        }),
      )
      .max(100)
      .optional(),
    visualAids: z.array(z.any()).max(40).optional(),
    citations: z.array(z.any()).max(40).optional(),
  });

  const voiceArtifactSchema = z.object({
    title: z.string().trim().min(2).max(140).optional(),
  });

  router.get('/voice/capabilities', requireAuth, (req, res) => {
    sendEnvelope(res, 200, getKuduVoiceCapabilitiesForUser(req.authUser!));
  });

  router.get('/studio/:workspaceId/voice/learning-contexts', requireAuth, (req, res, next) => {
    try {
      const data = listLearningVoiceContextsForUser(req.params.workspaceId, req.authUser!);
      sendEnvelope(res, 200, data);
    } catch (err) {
      next(err);
    }
  });

  router.get('/studio/:workspaceId/voice/sessions', requireAuth, (req, res, next) => {
    try {
      const data = listVoiceSessionsForWorkspace(req.params.workspaceId, req.authUser!);
      sendEnvelope(res, 200, data);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/studio/:workspaceId/voice/ticket',
    requireAuth,
    aiGenerationRateLimit,
    async (req, res, next) => {
      try {
        const input = voiceTicketSchema.parse(req.body ?? {});
        const effectiveLocale = resolveRequestLocale(
          undefined,
          req.header('x-kudula-locale'),
          req.authUser?.preferences?.locale,
        );
        const ticket = await issueVoiceSessionTicket({
          workspaceId: req.params.workspaceId,
          user: req.authUser!,
          mode: input.mode,
          voiceName: input.voiceName,
          activeDocumentId: input.activeDocumentId,
          activeTab: input.activeTab,
          locale: effectiveLocale,
          learningVoice: input.learningVoice,
        });
        sendEnvelope(res, 201, ticket);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/studio/:workspaceId/voice/:voiceSessionId/event', requireAuth, (req, res, next) => {
    try {
      const input = learningVoiceEventSchema.parse(req.body ?? {});
      const voiceSession = recordLearningVoiceSessionAction({
        workspaceId: req.params.workspaceId,
        voiceSessionId: req.params.voiceSessionId,
        user: req.authUser!,
        event: input.event,
        socraticEnabled: input.socraticEnabled,
      });
      sendEnvelope(res, 200, { voiceSession });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/studio/:workspaceId/voice/:voiceSessionId/complete',
    requireAuth,
    async (req, res, next) => {
      try {
        const input = voiceCompleteSchema.parse(req.body ?? {});
        const effectiveLocale = resolveRequestLocale(
          undefined,
          req.header('x-kudula-locale'),
          req.authUser?.preferences?.locale,
        );
        const result = await completeKuduVoiceSession({
          workspaceId: req.params.workspaceId,
          voiceSessionId: req.params.voiceSessionId,
          user: req.authUser!,
          locale: effectiveLocale,
          durationSeconds: input.durationSeconds,
          status: input.status,
          syncToChat: input.syncToChat,
          transcript: input.transcript,
          visualAids: input.visualAids,
          citations: input.citations,
        });
        sendEnvelope(res, 200, result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/studio/:workspaceId/voice/:voiceSessionId/artifact', requireAuth, (req, res, next) => {
    try {
      const input = voiceArtifactSchema.parse(req.body ?? {});
      const result = saveVoiceSessionAsStudioArtifact({
        workspaceId: req.params.workspaceId,
        voiceSessionId: req.params.voiceSessionId,
        user: req.authUser!,
        customTitle: input.title,
      });
      sendEnvelope(res, 201, result);
    } catch (err) {
      next(err);
    }
  });

  // --- Kudula User Intelligence (KUI — KUDULA-STR-005: Phases 0, 1 & 2 + Phases 3-6 Architecture) ---
  const kuiFormatEnum = z.enum([
    'text',
    'visual_diagrams',
    'audio_voice',
    'video',
    'practical_examples',
    'interactive_exercises',
    'step_by_step',
    'ai_conversation',
    'projects',
    'autonomous_exploration',
  ]);

  const kuiPreferencesPatchSchema = z.object({
    preferredFormats: z.array(kuiFormatEnum).min(1).max(5).optional(),
    preferredDepth: z.enum(['concise', 'balanced', 'deep']).optional(),
    preferredPace: z.enum(['guided', 'steady', 'accelerated']).optional(),
    motivationFocus: z.string().trim().max(240).optional(),
    origin: z.enum(['onboarding', 'settings']).optional(),
  });

  const kuiAssessmentSubmitSchema = z.object({
    kind: z.enum(['multiple_intelligences', 'riasec']),
    answers: z.record(z.string().min(1).max(40), z.number().int().min(1).max(3)),
  });

  const kuiEventSchema = z.object({
    eventType: z.enum([
      'tutor_question',
      'tutor_simplify',
      'tutor_example',
      'tutor_deepen',
      'tutor_exercise',
      'tutor_compare',
      'format_selected',
      'voice_session_completed',
      'document_opened',
      'artifact_saved',
      'summary_generated',
      'mindmap_generated',
      'lesson_completed',
    ]),
    module: z.enum([
      'onboarding',
      'dashboard',
      'library',
      'studio',
      'tutor_kudu',
      'kudu_voice',
      'career',
      'settings',
    ]),
    activityId: z.string().trim().max(80).optional(),
    contextId: z.string().trim().max(80).optional(),
    sessionId: z.string().trim().max(80).optional(),
    properties: z
      .record(z.string().max(40), z.union([z.string().max(120), z.number(), z.boolean()]))
      .optional(),
  });

  const kuiConsentPatchSchema = z.object({
    behavioralPersonalization: z.boolean().optional(),
    exploratoryAssessmentsConsent: z.boolean().optional(),
  });

  const kuiInferenceReviewSchema = z.object({
    decision: z.enum(['accepted', 'dismissed']),
  });

  router.get('/kui/profile', requireAuth, (req, res, next) => {
    try {
      const requestLocale = req.header('x-kudula-locale') || req.authUser?.preferences?.locale;
      const overview = getKuiOverviewForUser(req.authUser!, requestLocale);
      sendEnvelope(res, 200, overview);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/kui/preferences', requireAuth, (req, res, next) => {
    try {
      const requestLocale = req.header('x-kudula-locale') || req.authUser?.preferences?.locale;
      const parsed = kuiPreferencesPatchSchema.parse(req.body ?? {});
      const overview = updateDeclaredPreferencesForUser(req.authUser!, parsed, requestLocale);
      sendEnvelope(res, 200, overview);
    } catch (err) {
      next(err);
    }
  });

  router.post('/kui/assessments', requireAuth, (req, res, next) => {
    try {
      const requestLocale = req.header('x-kudula-locale') || req.authUser?.preferences?.locale;
      const parsed = kuiAssessmentSubmitSchema.parse(req.body);
      const overview = submitAssessmentForUser(req.authUser!, parsed, requestLocale);
      sendEnvelope(res, 201, overview);
    } catch (err) {
      next(err);
    }
  });

  router.post('/kui/events', requireAuth, (req, res, next) => {
    try {
      const parsed = kuiEventSchema.parse(req.body);
      const result = recordBehavioralEventForUser(req.authUser!, {
        ...parsed,
        source: 'frontend',
      });
      sendEnvelope(res, 202, {
        recorded: result.recorded,
        eventId: result.event?.eventId ?? null,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/kui/consent', requireAuth, (req, res, next) => {
    try {
      const requestLocale = req.header('x-kudula-locale') || req.authUser?.preferences?.locale;
      const parsed = kuiConsentPatchSchema.parse(req.body ?? {});
      const overview = updateKuiConsentForUser(req.authUser!, parsed, requestLocale);
      sendEnvelope(res, 200, overview);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/kui/inferences/:inferenceId', requireAuth, (req, res, next) => {
    try {
      const requestLocale = req.header('x-kudula-locale') || req.authUser?.preferences?.locale;
      const parsed = kuiInferenceReviewSchema.parse(req.body);
      const overview = reviewKuiInferenceForUser(
        req.authUser!,
        req.params.inferenceId,
        parsed.decision,
        requestLocale,
      );
      if (!overview) {
        throw new ApiProblemError({
          status: 404,
          code: 'KUI_INFERENCE_NOT_FOUND',
          title: 'Hypothesis not found',
          detail: 'The specified behavioral hypothesis does not exist or does not belong to this account.',
        });
      }
      sendEnvelope(res, 200, overview);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/kui/behavioral-data', requireAuth, (req, res, next) => {
    try {
      const requestLocale = req.header('x-kudula-locale') || req.authUser?.preferences?.locale;
      const result = clearKuiBehavioralDataForUser(req.authUser!, requestLocale);
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  // --- AI Multi-Provider Orchestration Foundation ---
  router.get('/ai/providers', requireAuth, (_req, res) => {
    sendEnvelope(res, 200, aiOrchestrator.listProviders());
  });

  router.get('/ai/capabilities', requireAuth, (_req, res) => {
    sendEnvelope(res, 200, {
      defaultProvider: 'gemini',
      routingTable: aiOrchestrator.getRoutingTable(),
      models: aiOrchestrator.getAllModels(),
      foundationNote:
        'Serviço de IA estruturado na camada multi-provider. Operações cognitivas completas evoluirão com a Smart Library.',
    });
  });

  router.post('/ai/health-check', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const parsed = aiHealthCheckSchema.parse(req.body ?? {});
      const result = await aiOrchestrator.runHealthCheck(
        parsed?.provider ?? 'gemini',
        parsed?.model,
      );
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  const waitlistSubmitSchema = z.object({
    profile: z.enum(['estudante', 'universitario', 'profissional', 'autodidata']),
    name: z
      .string()
      .trim()
      .min(2, 'Introduza o seu nome completo (mínimo 2 caracteres).')
      .max(120, 'O nome é demasiado longo.'),
    email: z
      .string()
      .trim()
      .email('Introduza um endereço de e-mail válido.')
      .max(160),
    phone: z
      .string()
      .trim()
      .min(9, 'Introduza um número de telemóvel/WhatsApp válido (ex: +244 923 000 000).')
      .max(32),
  });

  const WAITLIST_DATA_PATH = path.resolve(process.cwd(), 'data', 'waitlist-entries.json');
  const DEFAULT_WAITLIST_ENTRIES: WaitlistEntry[] = [
    {
      id: 'wl_seed_139',
      queueNumber: 139,
      profile: 'universitario',
      name: 'Mateus K. (UAN)',
      initials: 'MK',
      affiliationLabel: 'Ensino Superior · Faculdade de Economia',
      createdAt: new Date(Date.now() - 2 * 60_000).toISOString(),
    },
    {
      id: 'wl_seed_140',
      queueNumber: 140,
      profile: 'profissional',
      name: 'Ana Francisca (Seguros & Risco)',
      initials: 'AF',
      affiliationLabel: 'Profissional · Compliance & Finanças',
      createdAt: new Date(Date.now() - 6 * 60_000).toISOString(),
    },
    {
      id: 'wl_seed_141',
      queueNumber: 141,
      profile: 'universitario',
      name: 'José Maria (ISPTEC)',
      initials: 'JM',
      affiliationLabel: 'Ensino Superior · Engenharia',
      createdAt: new Date(Date.now() - 11 * 60_000).toISOString(),
    },
  ];

  const PROFILE_AFFILIATION_LABEL: Record<WaitlistProfileId, string> = {
    estudante: 'Estudante · Ensino Secundário & Preparatório',
    universitario: 'Universitário · Licenciatura & Investigação',
    profissional: 'Profissional · Finanças, Seguros, RH & Gestão',
    autodidata: 'Autodidata · Aprendizagem Independente',
  };

  function normalizeWaitlistProfile(raw: string): WaitlistProfileId {
    if (raw === 'estudante' || raw === 'universitario' || raw === 'profissional' || raw === 'autodidata') {
      return raw;
    }
    if (raw === 'docente') return 'universitario';
    if (raw === 'mercado') return 'profissional';
    return 'estudante';
  }

  function readWaitlistEntries(): WaitlistEntry[] {
    try {
      if (fs.existsSync(WAITLIST_DATA_PATH)) {
        const raw = fs.readFileSync(WAITLIST_DATA_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return (parsed as Array<WaitlistEntry & { profile: string }>).map((item) => ({
            ...item,
            profile: normalizeWaitlistProfile(item.profile),
          }));
        }
      }
    } catch {
      // Fall back to default seed list if unreadable
    }
    return [...DEFAULT_WAITLIST_ENTRIES];
  }

  function writeWaitlistEntries(entries: WaitlistEntry[]): void {
    try {
      fs.mkdirSync(path.dirname(WAITLIST_DATA_PATH), { recursive: true });
      fs.writeFileSync(WAITLIST_DATA_PATH, JSON.stringify(entries.slice(-50), null, 2), 'utf8');
    } catch {
      // Best-effort persistence on read-only filesystems
    }
  }

  function computeInitials(fullName: string): string {
    const parts = fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'KD';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  router.get('/waitlist/recent', (_req, res) => {
    const entries = readWaitlistEntries();
    const maxQueue = entries.reduce((acc, item) => Math.max(acc, item.queueNumber), 141);
    sendEnvelope(res, 200, {
      entries: [...entries].sort((a, b) => b.queueNumber - a.queueNumber).slice(0, 5),
      nextQueueNumber: maxQueue + 1,
    });
  });

  router.post('/waitlist', authRegisterRateLimit, (req, res, next) => {
    try {
      const parsed = waitlistSubmitSchema.parse(req.body ?? {});
      const entries = readWaitlistEntries();
      const nextQueueNumber =
        entries.reduce((acc, item) => Math.max(acc, item.queueNumber), 141) + 1;

      const created: WaitlistEntry = {
        id: `wl_${Date.now().toString(36)}`,
        queueNumber: nextQueueNumber,
        profile: parsed.profile,
        name: parsed.name,
        initials: computeInitials(parsed.name),
        affiliationLabel: PROFILE_AFFILIATION_LABEL[parsed.profile],
        createdAt: new Date().toISOString(),
      };

      const updated = [...entries, created];
      writeWaitlistEntries(updated);

      sendEnvelope(res, 201, {
        entry: created,
        recentEntries: [...updated].sort((a, b) => b.queueNumber - a.queueNumber).slice(0, 5),
        nextQueueNumber: nextQueueNumber + 1,
      });
    } catch (err) {
      next(err);
    }
  });

  // --- Sprint S9: SCR-24 Courses / AI Course Builder Básico ---
  const courseSourceRefSchema = z.object({
    documentId: z.string().trim().min(2).max(80),
    documentTitle: z.string().trim().min(1).max(200),
    pageNumbers: z.array(z.number().int().min(1)).optional(),
    chunkIds: z.array(z.string().trim().min(1)).optional(),
    note: z.string().trim().max(240).optional(),
  });

  const courseSuggestObjectivesSchema = z.object({
    sourceDocumentIds: z.array(z.string().trim().min(2).max(80)).min(1).max(20),
    title: z.string().trim().max(160).optional(),
    description: z.string().trim().max(900).optional(),
    topic: z.string().trim().max(140).optional(),
    targetAudience: z
      .enum(['general_education', 'university', 'professional', 'autodidact'])
      .optional(),
    difficultyLevel: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  });

  const courseGenerateSchema = z.object({
    workspaceId: z.string().trim().min(2).max(80).nullable().optional(),
    sourceDocumentIds: z.array(z.string().trim().min(2).max(80)).min(1).max(20),
    title: z.string().trim().max(160).optional(),
    description: z.string().trim().max(900).optional(),
    topic: z.string().trim().max(140).optional(),
    targetAudience: z.enum(['general_education', 'university', 'professional', 'autodidact']),
    difficultyLevel: z.enum(['beginner', 'intermediate', 'advanced']),
    learningObjectives: z.array(z.string().trim().min(2).max(260)).max(12).default([]),
  });

  const courseSaveSchema = z.object({
    workspaceId: z.string().trim().min(2).max(80).nullable().optional(),
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(1200).default(''),
    topic: z.string().trim().max(140).default(''),
    targetAudience: z.enum(['general_education', 'university', 'professional', 'autodidact']),
    difficultyLevel: z.enum(['beginner', 'intermediate', 'advanced']),
    learningObjectives: z.array(z.string().trim().min(1).max(260)).max(15).default([]),
    sourceDocumentIds: z.array(z.string().trim().min(2).max(80)).min(1).max(20),
    sourceGaps: z.array(z.string().trim().max(300)).max(12).optional(),
    status: z.enum(['draft', 'ready_for_review', 'approved']).optional(),
    locale: z.enum(['pt-AO', 'pt-PT', 'en-US', 'fr-FR']).optional(),
    modelUsed: z.string().trim().max(80).optional(),
    modules: z
      .array(
        z.object({
          id: z.string().trim().min(2).max(80).optional(),
          title: z.string().trim().min(1).max(180),
          description: z.string().trim().max(800).default(''),
          objectives: z.array(z.string().trim().max(260)).max(10).default([]),
          bloomFocus: z.string().trim().max(100).optional(),
          estimatedMinutes: z.number().int().min(5).max(1200).optional(),
          lessons: z
            .array(
              z.object({
                id: z.string().trim().min(2).max(80).optional(),
                title: z.string().trim().min(1).max(180),
                description: z.string().trim().max(900).default(''),
                pedagogicalObjective: z.string().trim().max(360).default(''),
                keyConcepts: z.array(z.string().trim().max(100)).max(12).default([]),
                sourceReferences: z.array(courseSourceRefSchema).max(12).default([]),
                practicalActivity: z.string().trim().max(500).optional(),
                estimatedMinutes: z.number().int().min(5).max(360).optional(),
              }),
            )
            .max(20)
            .default([]),
        }),
      )
      .max(15)
      .default([]),
  });

  router.get('/courses', requireAuth, (req, res, next) => {
    try {
      const workspaceId =
        typeof req.query.workspaceId === 'string' && req.query.workspaceId.trim().length > 0
          ? req.query.workspaceId.trim()
          : undefined;
      const items = listCoursesForUser(req.authUser!.id, workspaceId);
      sendEnvelope(res, 200, items);
    } catch (err) {
      next(err);
    }
  });

  router.post('/courses/suggest-objectives', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const parsed = courseSuggestObjectivesSchema.parse(req.body ?? {});
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const result = await suggestCourseObjectives(req.authUser!, parsed, effectiveLocale);
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/courses/generate', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const parsed = courseGenerateSchema.parse(req.body ?? {});
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const result = await generateCourseCurriculum(req.authUser!, parsed, effectiveLocale);
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/courses/:courseId', requireAuth, (req, res, next) => {
    try {
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const detail = getCourseDetailForUser(
        req.params.courseId,
        req.authUser!.id,
        effectiveLocale,
      );
      sendEnvelope(res, 200, detail);
    } catch (err) {
      next(err);
    }
  });

  router.post('/courses', requireAuth, (req, res, next) => {
    try {
      const parsed = courseSaveSchema.parse(req.body ?? {});
      const effectiveLocale = resolveRequestLocale(
        parsed.locale,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const saved = createCourseForUser(req.authUser!, parsed, effectiveLocale);
      sendEnvelope(res, 201, saved);
    } catch (err) {
      next(err);
    }
  });

  router.put('/courses/:courseId', requireAuth, (req, res, next) => {
    try {
      const parsed = courseSaveSchema.parse(req.body ?? {});
      const effectiveLocale = resolveRequestLocale(
        parsed.locale,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const saved = updateCourseForUser(
        req.params.courseId,
        req.authUser!,
        parsed,
        effectiveLocale,
      );
      sendEnvelope(res, 200, saved);
    } catch (err) {
      next(err);
    }
  });

  router.post('/courses/:courseId/approve', requireAuth, (req, res, next) => {
    try {
      const hasBody =
        req.body && typeof req.body === 'object' && Object.keys(req.body as Record<string, unknown>).length > 0;
      const parsed = hasBody ? courseSaveSchema.parse(req.body) : undefined;
      const effectiveLocale = resolveRequestLocale(
        parsed?.locale,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const approved = approveCourseForUser(
        req.params.courseId,
        req.authUser!,
        parsed,
        effectiveLocale,
      );
      sendEnvelope(res, 200, approved);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/courses/:courseId', requireAuth, (req, res, next) => {
    try {
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const result = deleteCourseForUser(req.params.courseId, req.authUser!.id, effectiveLocale);
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  // --- Sprint S10: Active Learning Engine (SCR-35 Flashcards, SCR-36 Quiz, SCR-37 Feedback, Lesson Progress, Telemetry) ---
  const generateFlashcardsSchema = z.object({
    workspaceId: z.string().trim().min(2).max(80).nullable().optional(),
    originType: z.enum(['lesson', 'module', 'course', 'document']),
    courseId: z.string().trim().min(2).max(80).nullable().optional(),
    moduleId: z.string().trim().min(2).max(80).nullable().optional(),
    lessonId: z.string().trim().min(2).max(80).nullable().optional(),
    sourceDocumentIds: z.array(z.string().trim().min(2).max(80)).max(20).optional(),
    cardCount: z.number().int().min(3).max(15).default(6),
    difficultyLevel: z.enum(['beginner', 'intermediate', 'advanced']).default('intermediate'),
    locale: z.enum(['pt-AO', 'pt-PT', 'en-US', 'fr-FR']).optional(),
    knowledgeFocus: z
      .enum(['mixed', 'definitions', 'concepts', 'relationships', 'application'])
      .optional(),
    requiredForCompletion: z.boolean().optional(),
  });

  const generateQuizSchema = z.object({
    workspaceId: z.string().trim().min(2).max(80).nullable().optional(),
    originType: z.enum(['lesson', 'module', 'course', 'document']),
    courseId: z.string().trim().min(2).max(80).nullable().optional(),
    moduleId: z.string().trim().min(2).max(80).nullable().optional(),
    lessonId: z.string().trim().min(2).max(80).nullable().optional(),
    sourceDocumentIds: z.array(z.string().trim().min(2).max(80)).max(20).optional(),
    questionCount: z.number().int().min(3).max(10).default(5),
    difficultyLevel: z.enum(['beginner', 'intermediate', 'advanced']).default('intermediate'),
    locale: z.enum(['pt-AO', 'pt-PT', 'en-US', 'fr-FR']).optional(),
    requiredForCompletion: z.boolean().optional(),
  });

  const submitQuizAnswerSchema = z.object({
    attemptId: z.string().trim().min(2).max(80).optional(),
    questionId: z.string().trim().min(2).max(80),
    selectedOptionId: z.enum(['A', 'B', 'C', 'D']),
    confidenceLevel: z.enum(['certain', 'fairly_sure', 'guessing']).optional(),
    responseTimeMs: z.number().int().min(0).max(3_600_000).optional(),
  });

  const completeAttemptSchema = z.object({
    attemptId: z.string().trim().min(2).max(80),
    durationSeconds: z.number().int().min(0).max(86_400).optional(),
  });

  const recordFlashcardReviewSchema = z.object({
    attemptId: z.string().trim().min(2).max(80).optional(),
    cardId: z.string().trim().min(2).max(80),
    rating: z.enum(['known', 'needs_review']),
    responseTimeMs: z.number().int().min(0).max(3_600_000).optional(),
  });

  const recordLearningTelemetrySchema = z.object({
    courseId: z.string().trim().min(2).max(80).nullable().optional(),
    moduleId: z.string().trim().min(2).max(80).nullable().optional(),
    lessonId: z.string().trim().min(2).max(80).nullable().optional(),
    exerciseId: z.string().trim().min(2).max(80).nullable().optional(),
    eventType: z.enum([
      'exercise_opened',
      'exercise_started',
      'question_presented',
      'answer_selected',
      'answer_submitted',
      'answer_correct',
      'answer_incorrect',
      'feedback_viewed',
      'flashcard_revealed',
      'flashcard_known',
      'flashcard_needs_review',
      'exercise_completed',
      'lesson_progress_updated',
      'socratic_mode_enabled',
      'socratic_mode_disabled',
      'socratic_session_started',
      'socratic_question_asked',
      'socratic_answer_submitted',
      'socratic_hint_requested',
      'socratic_direct_answer_requested',
      'socratic_feedback_generated',
      'socratic_session_completed',
      'socratic_summary_generated',
    ]),
    result: z.string().trim().max(120).optional(),
    durationMs: z.number().int().min(0).max(3_600_000).optional(),
  });

  router.get('/exercises', requireAuth, (req, res, next) => {
    try {
      const strQuery = (val: unknown): string | undefined =>
        typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
      const rawType = strQuery(req.query.exerciseType);
      const exerciseType =
        rawType === 'flashcards' || rawType === 'multiple_choice_quiz' ? rawType : undefined;
      const items = listExercisesForUser(req.authUser!.id, {
        workspaceId: strQuery(req.query.workspaceId),
        courseId: strQuery(req.query.courseId),
        moduleId: strQuery(req.query.moduleId),
        lessonId: strQuery(req.query.lessonId),
        exerciseType,
      });
      sendEnvelope(res, 200, items);
    } catch (err) {
      next(err);
    }
  });

  router.post('/exercises/flashcards/generate', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const parsed = generateFlashcardsSchema.parse(req.body ?? {});
      const effectiveLocale = resolveRequestLocale(
        parsed.locale,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const created = await generateFlashcardsExercise(req.authUser!, parsed, effectiveLocale);
      sendEnvelope(res, 201, created);
    } catch (err) {
      next(err);
    }
  });

  router.post('/exercises/quiz/generate', requireAuth, aiGenerationRateLimit, async (req, res, next) => {
    try {
      const parsed = generateQuizSchema.parse(req.body ?? {});
      const effectiveLocale = resolveRequestLocale(
        parsed.locale,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      await assertPilotQuizQuotaForUser(req.authUser!);
      const created = await generateQuizExercise(req.authUser!, parsed, effectiveLocale);
      void recordPilotUsageEventForUser(req.authUser!, 'quiz_generated');
      sendEnvelope(res, 201, created);
    } catch (err) {
      next(err);
    }
  });

  router.get('/exercises/:exerciseId', requireAuth, (req, res, next) => {
    try {
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const item = getExerciseForUser(req.params.exerciseId, req.authUser!.id, effectiveLocale);
      sendEnvelope(res, 200, item);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/exercises/:exerciseId', requireAuth, (req, res, next) => {
    try {
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const result = deleteExerciseForUser(
        req.params.exerciseId,
        req.authUser!.id,
        effectiveLocale,
      );
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/exercises/:exerciseId/attempts', requireAuth, (req, res, next) => {
    try {
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const attempt = startExerciseAttempt(req.authUser!, req.params.exerciseId, effectiveLocale);
      sendEnvelope(res, 201, attempt);
    } catch (err) {
      next(err);
    }
  });

  router.post('/exercises/:exerciseId/quiz/answer', requireAuth, (req, res, next) => {
    try {
      const parsed = submitQuizAnswerSchema.parse(req.body ?? {});
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const result = submitQuizAnswer(
        req.authUser!,
        req.params.exerciseId,
        parsed,
        effectiveLocale,
      );
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/exercises/:exerciseId/quiz/complete', requireAuth, (req, res, next) => {
    try {
      const parsed = completeAttemptSchema.parse(req.body ?? {});
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const result = completeQuizAttempt(
        req.authUser!,
        req.params.exerciseId,
        parsed,
        effectiveLocale,
      );
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/exercises/:exerciseId/flashcards/review', requireAuth, (req, res, next) => {
    try {
      const parsed = recordFlashcardReviewSchema.parse(req.body ?? {});
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const result = recordFlashcardReview(
        req.authUser!,
        req.params.exerciseId,
        parsed,
        effectiveLocale,
      );
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/exercises/:exerciseId/flashcards/complete', requireAuth, (req, res, next) => {
    try {
      const parsed = completeAttemptSchema.parse(req.body ?? {});
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const result = completeFlashcardSession(
        req.authUser!,
        req.params.exerciseId,
        parsed,
        effectiveLocale,
      );
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/lessons/:lessonId/progress', requireAuth, (req, res, next) => {
    try {
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const progress = getLessonProgressForUser(
        req.authUser!.id,
        req.params.lessonId,
        effectiveLocale,
      );
      sendEnvelope(res, 200, progress);
    } catch (err) {
      next(err);
    }
  });

  router.get('/courses/:courseId/progress', requireAuth, (req, res, next) => {
    try {
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const overview = getCourseProgressForUser(
        req.authUser!.id,
        req.params.courseId,
        effectiveLocale,
      );
      sendEnvelope(res, 200, overview);
    } catch (err) {
      next(err);
    }
  });

  router.post('/telemetry/learning', requireAuth, (req, res, next) => {
    try {
      const parsed = recordLearningTelemetrySchema.parse(req.body ?? {});
      const effectiveLocale = resolveRequestLocale(
        undefined,
        req.header('x-kudula-locale'),
        req.authUser?.preferences?.locale,
      );
      const event = recordTelemetryForUser(req.authUser!.id, parsed, effectiveLocale);
      sendEnvelope(res, 201, event);
    } catch (err) {
      next(err);
    }
  });

  router.get('/telemetry/learning', requireAuth, (req, res, next) => {
    try {
      const strQuery = (val: unknown): string | undefined =>
        typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
      const limitRaw = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 100;
      const events = listTelemetryForUser(req.authUser!.id, {
        exerciseId: strQuery(req.query.exerciseId),
        lessonId: strQuery(req.query.lessonId),
        limit: Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, limitRaw)) : 100,
      });
      sendEnvelope(res, 200, events);
    } catch (err) {
      next(err);
    }
  });

  // --- Bloco 2: Monetização Local (Passe de 7 Dias + Checkout Multicaixa Express) ---
  const paymentProofUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PROOF_FILE_BYTES, files: 1 },
  });

  const requireAdmin: RequestHandler = async (req, _res, next) => {
    try {
      if (!req.authUser) {
        next(
          new ApiProblemError({
            status: 401,
            code: 'AUTH_REQUIRED',
            title: 'Autenticação necessária',
            detail: 'Inicie sessão para continuar.',
          }),
        );
        return;
      }
      const allowed = await isAdminUser(req.authUser);
      if (!allowed) {
        next(
          new ApiProblemError({
            status: 403,
            code: 'ADMIN_ACCESS_REQUIRED',
            title: 'Acesso restrito a administradores',
            detail: 'Esta área de validação de comprovativos é exclusiva da administração Kudula.',
          }),
        );
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };

  router.get('/billing/status', requireAuth, async (req, res, next) => {
    try {
      const status = await getUserBillingStatus(req.authUser!);
      sendEnvelope(res, 200, status);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/billing/payment-proofs',
    requireAuth,
    uploadRateLimit,
    (req, res, next) => {
      paymentProofUpload.single('file')(req, res, (err) => {
        if (!err) {
          next();
          return;
        }
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          next(
            new ApiProblemError({
              status: 413,
              code: 'PROOF_FILE_TOO_LARGE',
              title: 'Comprovativo demasiado grande',
              detail: 'O comprovativo Multicaixa Express deve ter no máximo 10 MB.',
            }),
          );
          return;
        }
        next(err);
      });
    },
    async (req, res, next) => {
      try {
        const schema = z.object({
          planId: z.enum(['exam_pass_7d', 'essential', 'pro', 'premium']),
          referenceCode: z.string().trim().min(4).max(24),
          payerPhone: z.string().trim().max(32).optional(),
        });
        const parsed = schema.parse(req.body ?? {});
        if (!req.file || !req.file.buffer) {
          throw new ApiProblemError({
            status: 400,
            code: 'PROOF_FILE_REQUIRED',
            title: 'Comprovativo obrigatório',
            detail: 'Carregue o talão do Multicaixa Express em formato PDF, JPG ou PNG.',
          });
        }
        const submitted = await submitMulticaixaPaymentProof({
          user: req.authUser!,
          planId: parsed.planId,
          referenceCode: parsed.referenceCode,
          payerPhone: parsed.payerPhone,
          buffer: req.file.buffer,
          originalFilename: req.file.originalname || 'comprovativo.pdf',
        });
        sendEnvelope(res, 201, submitted);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/billing/payment-proofs/:proofId/file', requireAuth, async (req, res, next) => {
    try {
      const proofId = String(req.params.proofId || '').trim();
      const { buffer, mimeType, filename } = await getPaymentProofFileForCaller(
        proofId,
        req.authUser!,
      );
      const safeName = filename.replace(/["\\\r\n]/g, '_');
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.status(200).send(buffer);
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/payment-proofs', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const rawStatus = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
      const allowedStatus =
        rawStatus === 'pending_verification' ||
        rawStatus === 'approved' ||
        rawStatus === 'rejected' ||
        rawStatus === 'all'
          ? rawStatus
          : 'all';
      const items = await listAdminPaymentProofs(allowedStatus);
      sendEnvelope(res, 200, items);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/admin/payment-proofs/:proofId/approve',
    requireAuth,
    requireAdmin,
    async (req, res, next) => {
      try {
        const proofId = String(req.params.proofId || '').trim();
        const updated = await approvePaymentProof(proofId, req.authUser!);
        sendEnvelope(res, 200, updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/admin/payment-proofs/:proofId/reject',
    requireAuth,
    requireAdmin,
    async (req, res, next) => {
      try {
        const schema = z.object({ reason: z.string().trim().max(280).optional() }).optional();
        const parsed = schema.parse(req.body ?? {});
        const proofId = String(req.params.proofId || '').trim();
        const updated = await rejectPaymentProof(proofId, req.authUser!, parsed?.reason);
        sendEnvelope(res, 200, updated);
      } catch (err) {
        next(err);
      }
    },
  );

  // --- Admin Console (/admin): Overview, Users & Roles, Grants, Academic Telemetry ---
  router.get('/admin/overview', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const scope = normalizeAdminScope(
        typeof req.query.scope === 'string' ? req.query.scope : undefined,
        typeof req.query.includeTest === 'string' ? req.query.includeTest : undefined,
      );
      const metrics = await getAdminOverviewMetrics(scope);
      sendEnvelope(res, 200, metrics);
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/users', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 120) : '';
      const role = typeof req.query.role === 'string' ? req.query.role.trim() : 'all';
      const scope = normalizeAdminScope(
        typeof req.query.scope === 'string' ? req.query.scope : undefined,
        typeof req.query.includeTest === 'string' ? req.query.includeTest : undefined,
      );
      const parsedLimit = Number.parseInt(String(req.query.limit || '100'), 10);
      const parsedOffset = Number.parseInt(String(req.query.offset || '0'), 10);
      const list = await listAdminUsers({
        search,
        role,
        scope,
        includeTestAccounts: scope !== 'real',
        limit: Number.isFinite(parsedLimit) ? parsedLimit : 100,
        offset: Number.isFinite(parsedOffset) ? parsedOffset : 0,
      });
      sendEnvelope(res, 200, list);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/admin/users/:userId/role', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const schema = z.object({
        role: z.enum(['student', 'teacher', 'researcher', 'admin']),
      });
      const parsed = schema.parse(req.body ?? {});
      const targetUserId = String(req.params.userId || '').trim();
      const updated = await updateAdminUserRole({
        targetUserId,
        nextRole: parsed.role,
        adminUser: req.authUser!,
      });
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/admin/users/:userId/subscription',
    requireAuth,
    requireAdmin,
    async (req, res, next) => {
      try {
        const planEnum = z.enum([
          'free',
          'pass_7d',
          'exam_pass_7d',
          'essential',
          'pro',
          'premium',
        ]);
        const schema = z
          .object({
            planCode: planEnum.optional(),
            plan_code: planEnum.optional(),
            duration: z.enum(['7d', '30d', '90d', '365d', 'unlimited', 'revoke']).optional(),
            days: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(365)]).optional(),
            reason: z.string().trim().max(300).optional(),
            note: z.string().trim().max(300).optional(),
            confirmed: z.boolean().optional(),
          })
          .superRefine((data, ctx) => {
            const resolvedPlan = data.planCode ?? data.plan_code;
            const isRevoke = data.duration === 'revoke' || resolvedPlan === 'free';
            const isUnlimited = data.duration === 'unlimited';

            if (!isRevoke && !isUnlimited && !data.duration && !data.days) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['duration'],
                message: 'Indique a duração da subscrição ou selecione revogação.',
              });
            }

            if (isUnlimited && resolvedPlan === 'free') {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['planCode'],
                message: 'Não é possível atribuir modalidade ilimitada ao plano gratuito.',
              });
            }

            const effectiveReason = (data.reason ?? data.note ?? '').trim();
            if ((isUnlimited || resolvedPlan === 'premium') && effectiveReason.length < 5) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['reason'],
                message:
                  'É obrigatório indicar um motivo (mínimo 5 caracteres) para atribuir o plano Premium ou acesso Ilimitado.',
              });
            }
          });

        const parsed = schema.parse(req.body ?? {});
        const targetUserId = String(req.params.userId || '').trim();
        if (!targetUserId || targetUserId.length > 120) {
          throw new ApiProblemError({
            status: 400,
            code: 'INVALID_USER_ID',
            title: 'Identificador de utilizador inválido',
            detail: 'O identificador do utilizador alvo é inválido.',
          });
        }

        const updated = await grantAdminUserSubscription({
          targetUserId,
          planCode: parsed.planCode ?? parsed.plan_code,
          duration: parsed.duration,
          days: parsed.days,
          reason: parsed.reason,
          note: parsed.note,
          adminUser: req.authUser!,
        });
        sendEnvelope(res, 200, updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/admin/telemetry', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const scope = normalizeAdminScope(
        typeof req.query.scope === 'string' ? req.query.scope : undefined,
        typeof req.query.includeTest === 'string' ? req.query.includeTest : undefined,
      );
      const telemetry = await getAdminAcademicTelemetry(scope);
      sendEnvelope(res, 200, telemetry);
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/telemetry/export.csv', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const scope = normalizeAdminScope(
        typeof req.query.scope === 'string' ? req.query.scope : undefined,
        typeof req.query.includeTest === 'string' ? req.query.includeTest : undefined,
      );
      const csv = await buildAdminTelemetryCsv(scope);
      const dateStamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="kudula-relatorio-academico-${dateStamp}.csv"`,
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.status(200).send(csv);
    } catch (err) {
      next(err);
    }
  });

  // --- Platform Admin: Centro de Comando B2B / Multi-Tenant (5 Blocos) ---
  const adminCreateOrganizationSchema = z.object({
    name: z.string().trim().min(2).max(120),
    orgType: z.enum(['corporate', 'university', 'academy']),
    planTier: z.enum(['pilot', 'institutional', 'corporate', 'enterprise']),
    maxSeats: z.number().int().min(1).max(100000).default(30),
    pilotExpiresAt: z.string().nullable().optional(),
    adminEmail: z.string().trim().email('Email do administrador inválido.'),
    adminName: z.string().trim().max(120).optional(),
  });

  const adminUpdateOrganizationSchema = z.object({
    maxSeats: z.number().int().min(1).max(100000).optional(),
    planTier: z.enum(['pilot', 'institutional', 'corporate', 'enterprise']).optional(),
    pilotExpiresAt: z.string().nullable().optional(),
    enabledModules: z
      .object({
        join_code: z.boolean().optional(),
        vouchers: z.boolean().optional(),
        thesis_audit: z.boolean().optional(),
      })
      .optional(),
    pilotLimits: z
      .object({
        tutor_messages_per_user_daily: z.coerce.number().int().min(1).max(10000).optional(),
        quizzes_per_user_daily: z.coerce.number().int().min(1).max(1000).optional(),
        max_official_pdfs: z.coerce.number().int().min(1).max(1000).optional(),
        max_pdf_size_mb: z.coerce.number().int().min(1).max(200).optional(),
        org_ai_questions_monthly: z.coerce.number().int().min(1).max(1000000).optional(),
        org_quizzes_monthly: z.coerce.number().int().min(1).max(100000).optional(),
      })
      .optional(),
    isActive: z.boolean().optional(),
  });

  const adminOrgMemberOverrideSchema = z.object({
    email: z.string().trim().email('Email inválido.'),
    name: z.string().trim().max(120).optional(),
    role: z
      .enum(['org_admin', 'owner', 'analyst', 'dept_manager', 'dept_supervisor', 'member'])
      .optional(),
    departmentId: z.string().uuid().nullable().optional(),
  });

  const adminOrgMemberStatusSchema = z.object({
    isActive: z.boolean(),
  });

  router.get('/admin/organizations', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const scope =
        typeof req.query.scope === 'string' || typeof req.query.includeTest === 'string'
          ? normalizeAdminScope(
              typeof req.query.scope === 'string' ? req.query.scope : undefined,
              typeof req.query.includeTest === 'string' ? req.query.includeTest : undefined,
            )
          : 'all';
      const data = await listAdminOrganizations(scope);
      sendEnvelope(res, 200, data);
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/organizations', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const parsed = adminCreateOrganizationSchema.parse(req.body ?? {});
      const created = await createAdminOrganization(req.authUser!, parsed);
      sendEnvelope(res, 201, created);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/admin/organizations/:orgId', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const orgId = z.string().uuid('Identificador de organização inválido.').parse(req.params.orgId);
      const parsed = adminUpdateOrganizationSchema.parse(req.body ?? {});
      const updated = await updateAdminOrganizationAudited(req.authUser!, orgId, parsed);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/admin/organizations/:orgId/structure',
    requireAuth,
    requireAdmin,
    async (req, res, next) => {
      try {
        const orgId = z
          .string()
          .uuid('Identificador de organização inválido.')
          .parse(req.params.orgId);
        const structure = await getAdminOrganizationStructure(req.authUser!, orgId);
        sendEnvelope(res, 200, structure);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/admin/organizations/:orgId/members',
    requireAuth,
    requireAdmin,
    async (req, res, next) => {
      try {
        const orgId = z
          .string()
          .uuid('Identificador de organização inválido.')
          .parse(req.params.orgId);
        const parsed = adminOrgMemberOverrideSchema.parse(req.body ?? {});
        const structure = await addOrPromoteAdminOrgMember(req.authUser!, orgId, parsed);
        sendEnvelope(res, 200, structure);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/admin/organizations/:orgId/members/:membershipId',
    requireAuth,
    requireAdmin,
    async (req, res, next) => {
      try {
        const orgId = z
          .string()
          .uuid('Identificador de organização inválido.')
          .parse(req.params.orgId);
        const membershipId = z
          .string()
          .uuid('Identificador de vínculo inválido.')
          .parse(req.params.membershipId);
        const parsed = adminOrgMemberStatusSchema.parse(req.body ?? {});
        const structure = await toggleAdminOrgMemberStatus(
          req.authUser!,
          orgId,
          membershipId,
          parsed.isActive,
        );
        sendEnvelope(res, 200, structure);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/admin/vouchers', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const data = await listGlobalAdminVouchers(req.authUser!);
      sendEnvelope(res, 200, data);
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/admin/vouchers/:voucherId/deactivate',
    requireAuth,
    requireAdmin,
    async (req, res, next) => {
      try {
        const voucherId = z
          .string()
          .uuid('Identificador de voucher inválido.')
          .parse(req.params.voucherId);
        const updated = await deactivateGlobalAdminVoucher(req.authUser!, voucherId);
        sendEnvelope(res, 200, updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/admin/b2b-health', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const scope = normalizeAdminScope(
        typeof req.query.scope === 'string' ? req.query.scope : undefined,
        typeof req.query.includeTest === 'string' ? req.query.includeTest : undefined,
      );
      const health = await getAdminB2bHealth(req.authUser!, scope);
      sendEnvelope(res, 200, health);
    } catch (err) {
      next(err);
    }
  });

  // --------------------------------------------------------------------------
  // Painel Institucional / Corporativo — Multi-Org Nativo (exclusivamente Supabase/PG)
  // --------------------------------------------------------------------------
  router.use('/institutional', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  const uuidParamSchema = z.string().uuid('Identificador institucional inválido.');

  router.get('/institutional/context', requireAuth, async (req, res, next) => {
    try {
      const requestedOrgId =
        typeof req.query.organizationId === 'string' && req.query.organizationId.trim()
          ? uuidParamSchema.parse(req.query.organizationId.trim())
          : undefined;
      const context = await getInstitutionalContextForUser(req.authUser!, requestedOrgId);
      sendEnvelope(res, 200, context);
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/institutional/organizations/:orgId/executive',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const overview = await getInstitutionalExecutiveOverview(req.authUser!, orgId);
        sendEnvelope(res, 200, overview);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/institutional/organizations/:orgId/departments/:deptId',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const deptId = uuidParamSchema.parse(String(req.params.deptId || '').trim());
        const missionId =
          typeof req.query.missionId === 'string' && req.query.missionId.trim()
            ? uuidParamSchema.parse(req.query.missionId.trim())
            : undefined;
        const detail = await getDepartmentDetailForUser(req.authUser!, orgId, deptId, missionId);
        sendEnvelope(res, 200, detail);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/institutional/organizations/:orgId/alerts',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const deptId =
          typeof req.query.departmentId === 'string' && req.query.departmentId.trim()
            ? uuidParamSchema.parse(req.query.departmentId.trim())
            : undefined;
        const alerts = await getInstitutionalAlertsForUser(req.authUser!, orgId, deptId);
        sendEnvelope(res, 200, alerts);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/institutional/organizations/:orgId/official-documents',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const deptId =
          typeof req.query.departmentId === 'string' && req.query.departmentId.trim()
            ? uuidParamSchema.parse(req.query.departmentId.trim())
            : undefined;
        const docs = await listOfficialDocumentsForOrg(req.authUser!, orgId, deptId);
        sendEnvelope(res, 200, docs);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/institutional/organizations/:orgId/departments/:deptId/assignable-members',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const deptId = uuidParamSchema.parse(String(req.params.deptId || '').trim());
        const members = await listAssignableMembersForDepartment(req.authUser!, orgId, deptId);
        sendEnvelope(res, 200, members);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/institutional/organizations/:orgId/departments/:deptId/missions',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const deptId = uuidParamSchema.parse(String(req.params.deptId || '').trim());
        const bodySchema = z.object({
          title: z.string().trim().min(3, 'Indique um título com pelo menos 3 caracteres.').max(180),
          description: z.string().trim().max(1200).optional(),
          documentId: z.string().trim().min(2, 'Seleccione um documento PDF oficial.').max(160),
          minScore: z.coerce.number().int().min(0).max(100).default(75),
          dueAt: z.string().trim().min(8, 'Indique um prazo válido.'),
          assigneeUserId: z.string().trim().min(1).max(160).optional(),
        });
        const parsed = bodySchema.parse(req.body ?? {});
        const created = await createDepartmentMission(req.authUser!, orgId, deptId, {
          title: parsed.title,
          description: parsed.description,
          documentId: parsed.documentId,
          minScore: parsed.minScore,
          dueAt: parsed.dueAt,
          assigneeUserId: parsed.assigneeUserId,
        });
        sendEnvelope(res, 201, created);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/institutional/organizations/:orgId/my-missions',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const own = await getMemberOwnMissions(req.authUser!, orgId);
        sendEnvelope(res, 200, own);
      } catch (err) {
        next(err);
      }
    },
  );

  // --- Painel Institucional — FASE 2 (Equipa, Departamentos & Biblioteca Oficial) ---

  router.get(
    '/institutional/organizations/:orgId/team',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const team = await getInstitutionalTeamManagement(req.authUser!, orgId);
        sendEnvelope(res, 200, team);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/institutional/organizations/:orgId/departments',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const bodySchema = z.object({
          name: z
            .string()
            .trim()
            .min(2, 'Indique o nome do departamento (mínimo 2 caracteres).')
            .max(100),
        });
        const parsed = bodySchema.parse(req.body ?? {});
        const created = await createInstitutionalDepartment(req.authUser!, orgId, {
          name: parsed.name,
        });
        sendEnvelope(res, 201, created);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/institutional/organizations/:orgId/members',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const bodySchema = z.object({
          name: z.string().trim().min(2, 'Indique o nome completo do membro.').max(120),
          email: z
            .string()
            .trim()
            .email('Introduza um endereço de e-mail válido.')
            .regex(
              /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/,
              'Introduza um e-mail completo com domínio válido (ex.: nome@gmail.com).',
            )
            .max(160),
          role: z.enum(['org_admin', 'dept_manager', 'dept_supervisor', 'member']),
          departmentId: z.string().uuid().nullable().optional(),
          supervisorId: z.string().trim().max(120).nullable().optional(),
        });
        const parsed = bodySchema.parse(req.body ?? {});
        const created = await addInstitutionalMember(req.authUser!, orgId, {
          name: parsed.name,
          email: parsed.email,
          role: parsed.role,
          departmentId: parsed.departmentId ?? null,
          supervisorId: parsed.supervisorId?.trim() || null,
        });
        sendEnvelope(res, 201, created);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/institutional/organizations/:orgId/members/:membershipId/status',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const membershipId = uuidParamSchema.parse(String(req.params.membershipId || '').trim());
        const bodySchema = z.object({
          isActive: z.boolean(),
        });
        const parsed = bodySchema.parse(req.body ?? {});
        const updated = await updateInstitutionalMemberStatus(
          req.authUser!,
          orgId,
          membershipId,
          parsed.isActive,
        );
        sendEnvelope(res, 200, updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/institutional/organizations/:orgId/library',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const deptId =
          typeof req.query.departmentId === 'string' && req.query.departmentId.trim()
            ? uuidParamSchema.parse(req.query.departmentId.trim())
            : undefined;
        const library = await getInstitutionalLibrary(req.authUser!, orgId, deptId);
        sendEnvelope(res, 200, library);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/institutional/organizations/:orgId/library',
    requireAuth,
    uploadRateLimit,
    (req, res, next) => {
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      if (!contentType.includes('multipart/form-data')) {
        next();
        return;
      }
      uploadMiddleware.single('file')(req, res, (err) => {
        if (!err) {
          next();
          return;
        }
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          next(
            new ApiProblemError({
              status: 413,
              code: 'MANUAL_FILE_TOO_LARGE',
              title: 'Ficheiro demasiado grande',
              detail: 'O manual oficial em PDF excede o limite máximo permitido.',
            }),
          );
          return;
        }
        next(err);
      });
    },
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const bodySchema = z.object({
          title: z.string().trim().min(3, 'Indique o título do manual oficial.').max(180),
          departmentId: uuidParamSchema,
          versionLabel: z
            .string()
            .trim()
            .min(1, 'Indique a versão (ex.: v1.0, v2.0).')
            .max(32),
          summaryText: z.string().trim().max(600).optional(),
        });
        const parsed = bodySchema.parse(req.body ?? {});
        const uploadedFile = req.file;
        const created = await uploadOfficialManual(req.authUser!, orgId, {
          title: parsed.title,
          departmentId: parsed.departmentId,
          versionLabel: parsed.versionLabel,
          summaryText: parsed.summaryText,
          originalFilename: uploadedFile?.originalname,
          fileBuffer: uploadedFile?.buffer,
          mimeType: uploadedFile?.mimetype,
        });
        sendEnvelope(res, 201, created);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/institutional/organizations/:orgId/library/:docId/archive',
    requireAuth,
    uploadRateLimit,
    (req, res, next) => {
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      if (!contentType.includes('multipart/form-data')) {
        next();
        return;
      }
      uploadMiddleware.single('file')(req, res, (err) => {
        if (!err) {
          next();
          return;
        }
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          next(
            new ApiProblemError({
              status: 413,
              code: 'MANUAL_FILE_TOO_LARGE',
              title: 'Ficheiro demasiado grande',
              detail: 'O novo manual em PDF excede o limite máximo permitido.',
            }),
          );
          return;
        }
        next(err);
      });
    },
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const docId = z.string().trim().min(2).max(160).parse(String(req.params.docId || '').trim());
        const bodySchema = z.object({
          replacementTitle: z.string().trim().max(180).optional(),
          replacementVersionLabel: z.string().trim().max(32).optional(),
        });
        const parsed = bodySchema.parse(req.body ?? {});
        const uploadedFile = req.file;
        const result = await archiveOfficialManual(
          req.authUser!,
          orgId,
          docId,
          parsed.replacementVersionLabel
            ? {
                title: parsed.replacementTitle,
                versionLabel: parsed.replacementVersionLabel,
                originalFilename: uploadedFile?.originalname,
                fileBuffer: uploadedFile?.buffer,
                mimeType: uploadedFile?.mimetype,
              }
            : undefined,
        );
        sendEnvelope(res, 200, result);
      } catch (err) {
        next(err);
      }
    },
  );

  // --- Phase 3: Competency Heatmap & Executive Reports ---
  router.get(
    '/institutional/organizations/:orgId/heatmap',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const departmentId =
          typeof req.query.departmentId === 'string' && req.query.departmentId.trim()
            ? uuidParamSchema.parse(req.query.departmentId.trim())
            : undefined;
        const missionId =
          typeof req.query.missionId === 'string' && req.query.missionId.trim()
            ? uuidParamSchema.parse(req.query.missionId.trim())
            : undefined;
        const periodRaw = typeof req.query.period === 'string' ? req.query.period.trim() : '30d';
        const period = z.enum(['30d', '90d', 'all']).parse(periodRaw);

        const data = await getInstitutionalHeatmap(req.authUser!, orgId, {
          departmentId,
          missionId,
          period,
        });
        sendEnvelope(res, 200, data);
      } catch (err) {
        next(err);
      }
    },
  );

  // --- University / B2B2C Extensions (Join Codes, Vouchers/CSV, TCC Audit & Pre-Defense) ---

  router.patch(
    '/institutional/organizations/:orgId/departments/:deptId/join-code',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const deptId = uuidParamSchema.parse(String(req.params.deptId || '').trim());
        const bodySchema = z.object({
          action: z.enum(['generate', 'regenerate', 'toggle', 'custom']),
          customCode: z.string().trim().max(40).optional(),
          isActive: z.boolean().optional(),
        });
        const parsed = bodySchema.parse(req.body ?? {});
        const data = await updateDepartmentJoinCode(req.authUser!, orgId, deptId, parsed);
        sendEnvelope(res, 200, data);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/institutional/join-by-code', requireAuth, async (req, res, next) => {
    try {
      const bodySchema = z.object({
        code: z.string().trim().min(3).max(40),
      });
      const parsed = bodySchema.parse(req.body ?? {});
      const data = await joinClassByCode(req.authUser!, parsed.code);
      sendEnvelope(res, 200, data);
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/institutional/organizations/:orgId/vouchers',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const data = await listInstitutionalVouchers(req.authUser!, orgId);
        sendEnvelope(res, 200, data);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/institutional/organizations/:orgId/vouchers',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const bodySchema = z.object({
          mode: z.enum(['individual', 'group']),
          departmentId: uuidParamSchema.nullable().optional(),
          planTier: z.enum(['exam_mode', 'academic', 'pro', 'premium']),
          durationDays: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(180)]),
          quantity: z.number().int().min(1).max(100).optional(),
          maxUses: z.number().int().min(1).max(2000).optional(),
          codePrefix: z.string().trim().max(16).optional(),
          customCode: z.string().trim().max(40).optional(),
          expiresAt: z.string().trim().min(8).max(64),
        });
        const parsed = bodySchema.parse(req.body ?? {});
        const data = await createInstitutionalVouchers(req.authUser!, orgId, parsed);
        sendEnvelope(res, 201, data);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/institutional/organizations/:orgId/licenses/bulk-csv',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const bodySchema = z.object({
          csvContent: z.string().min(5).max(500_000),
          planTier: z.enum(['exam_mode', 'academic', 'pro', 'premium']),
          durationDays: z.union([z.literal(30), z.literal(90), z.literal(180)]),
          defaultDepartmentId: uuidParamSchema.nullable().optional(),
        });
        const parsed = bodySchema.parse(req.body ?? {});
        const data = await bulkActivateCsvLicenses(req.authUser!, orgId, parsed);
        sendEnvelope(res, 200, data);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/institutional/vouchers/redeem', requireAuth, async (req, res, next) => {
    try {
      const bodySchema = z.object({
        code: z.string().trim().min(3).max(40),
      });
      const parsed = bodySchema.parse(req.body ?? {});
      const data = await redeemInstitutionalVoucher(req.authUser!, parsed.code);
      sendEnvelope(res, 200, data);
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/institutional/organizations/:orgId/thesis-audits',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const data = await listThesisAudits(req.authUser!, orgId);
        sendEnvelope(res, 200, data);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/institutional/organizations/:orgId/thesis-audits',
    requireAuth,
    uploadRateLimit,
    (req, res, next) => {
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      if (!contentType.includes('multipart/form-data')) {
        next();
        return;
      }
      uploadMiddleware.fields([
        { name: 'thesisFile', maxCount: 1 },
        { name: 'referenceFiles', maxCount: 6 },
      ])(req, res, (err) => {
        if (!err) {
          next();
          return;
        }
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          next(
            new ApiProblemError({
              status: 413,
              code: 'THESIS_FILE_TOO_LARGE',
              title: 'Ficheiro PDF demasiado grande',
              detail: 'O PDF da monografia ou referência excede o limite máximo permitido.',
            }),
          );
          return;
        }
        next(err);
      });
    },
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const bodySchema = z.object({
          title: z.string().trim().min(5).max(220),
          departmentId: uuidParamSchema.optional(),
          thesisExcerpt: z.string().trim().max(30_000).optional(),
        });
        const parsed = bodySchema.parse(req.body ?? {});
        const filesMap = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
        const thesisFile = filesMap.thesisFile?.[0];
        const referenceFiles = filesMap.referenceFiles ?? [];

        const data = await submitThesisAudit(req.authUser!, orgId, {
          title: parsed.title,
          departmentId: parsed.departmentId,
          thesisExcerpt: parsed.thesisExcerpt,
          thesisFile: thesisFile
            ? {
                originalname: thesisFile.originalname,
                buffer: thesisFile.buffer,
                mimetype: thesisFile.mimetype,
              }
            : undefined,
          referenceFiles: referenceFiles.map((f) => ({
            originalname: f.originalname,
            buffer: f.buffer,
            mimetype: f.mimetype,
          })),
        });
        sendEnvelope(res, 201, data);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/institutional/organizations/:orgId/thesis-audits/:auditId/pre-defense',
    requireAuth,
    async (req, res, next) => {
      try {
        const orgId = uuidParamSchema.parse(String(req.params.orgId || '').trim());
        const auditId = uuidParamSchema.parse(String(req.params.auditId || '').trim());
        const bodySchema = z.object({
          answers: z
            .array(
              z.object({
                questionId: z.string().trim().min(1).max(60),
                answer: z.string().trim().min(1).max(3000),
              }),
            )
            .min(1)
            .max(20),
        });
        const parsed = bodySchema.parse(req.body ?? {});
        const data = await submitPreDefenseAnswers(req.authUser!, orgId, auditId, parsed);
        sendEnvelope(res, 200, data);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/diagnostics/error-sample', requireAuth, (_req, _res, next) => {
    if (process.env.NODE_ENV === 'production') {
      next(
        new ApiProblemError({
          status: 404,
          code: 'ENDPOINT_NOT_FOUND',
          title: 'Recurso não encontrado',
          detail: 'Este endpoint de diagnóstico não está disponível em produção.',
        }),
      );
      return;
    }
    next(
      new ApiProblemError({
        status: 422,
        code: 'CONTRACT_DEMO_ERROR',
        title: 'Exemplo de erro padronizado (RFC 9457)',
        detail:
          'Este erro controlado demonstra o tratamento uniforme de falhas da API Kudula com identificador de rastreio.',
        errors: [
          {
            field: 'sourceId',
            message: 'O identificador de fonte não cumpre o formato esperado.',
          },
        ],
      }),
    );
  });

  return router;
}
