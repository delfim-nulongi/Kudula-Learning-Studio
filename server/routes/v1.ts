import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { SystemReadiness } from '../../src/types/contracts.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { sendEnvelope } from '../middleware/requestContext.ts';
import { foundationStore } from '../repositories/store.ts';
import { aiOrchestrator } from '../services/ai/modelRegistry.ts';
import {
  createFoundationSession,
  loginWithPassword,
  registerAccount,
  requestPasswordRecovery,
  requireAuth,
  resendRecoveryOtp,
  resetPasswordWithToken,
  revokeSession,
  verifyRecoveryOtp,
} from '../services/authService.ts';
import {
  getCareerHubOverviewForUser,
  getOrCreateCareerProfile,
  updateCareerProfileForUser,
} from '../services/careerService.ts';
import {
  createPastedTextDocument,
  deleteDocumentForUser,
  getDocumentDownloadInfo,
  getDocumentForUser,
  listDocumentsForUser,
  MAX_DOCUMENT_BYTES,
  reprocessDocumentForUser,
  updateDocumentForUser,
  uploadDocumentFile,
} from '../services/documentService.ts';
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
  decideApprovalProposal,
  deleteStudioArtifact,
  deleteStudioMarginNote,
  generateOverviewProposal,
  generateStudyProgramProposal,
  getDocumentChunksForUser,
  getOrCreateStudioSession,
  saveStudioArtifact,
  updateStudioProgramManual,
  updateStudioSources,
} from '../services/studioService.ts';
import { taskEngine } from '../services/taskService.ts';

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
    email: z.string().trim().email('Introduza um endereço de e-mail válido.').max(120).optional(),
    role: z.enum(['student', 'educator', 'researcher', 'admin']).optional(),
    institution: z.string().trim().min(2).max(120).optional(),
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
  password: z
    .string()
    .min(8, 'A palavra-passe deve ter pelo menos 8 caracteres.')
    .max(128)
    .refine((v) => /[A-Z]/.test(v), 'Inclua pelo menos uma letra maiúscula.')
    .refine(
      (v) => /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(v),
      'Inclua pelo menos um número ou símbolo.',
    ),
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

const updateRoleSchema = z.object({
  role: z.enum(['student', 'educator', 'researcher', 'admin']),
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
});

const updateOnboardingSchema = z.object({
  status: z.enum(['not_started', 'in_progress', 'deferred', 'completed']).optional(),
  currentStep: z.number().int().min(1).max(4).optional(),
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
  schoolContext: z
    .object({
      cycle: z.enum(['lower_secondary', 'upper_secondary']).optional(),
      gradeLevel: z.string().trim().min(1).max(40).optional(),
      studyTrack: z.string().trim().min(1).max(80).optional(),
      explanationStyle: z.enum(['step_by_step', 'balanced', 'exam_focused']).optional(),
      difficultyLevel: z.enum(['foundation', 'grade_level', 'challenge']).optional(),
      examGoal: z
        .enum(['term_tests', 'final_exams', 'university_entrance', 'general_mastery'])
        .optional(),
      vocationalInterests: z.array(z.string().trim().min(1).max(80)).max(8).optional(),
    })
    .optional(),
  executiveContext: z
    .object({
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
    })
    .optional(),
  safetyProfile: safetyProfilePatchSchema.optional(),
  dayOneChecklist: z.record(z.string().max(64), z.boolean()).optional(),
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

const updateDocumentSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  discipline: z.string().trim().min(1).max(64).optional(),
  readingProgress: z.number().min(0).max(100).optional(),
  markOpened: z.boolean().optional(),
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
});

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
  kind: z.enum(['summary', 'note', 'exercise', 'program_snapshot']).default('summary'),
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
  router.post('/auth/register', (req, res, next) => {
    try {
      const parsed = registerSchema.parse(req.body);
      const session = registerAccount(parsed);
      sendEnvelope(res, 201, session);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/login', (req, res, next) => {
    try {
      const parsed = loginSchema.parse(req.body);
      const session = loginWithPassword(parsed);
      sendEnvelope(res, 200, session);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/recovery/request', (req, res, next) => {
    try {
      const parsed = recoveryRequestSchema.parse(req.body);
      const challenge = requestPasswordRecovery(parsed);
      sendEnvelope(res, 201, challenge);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/recovery/resend', (req, res, next) => {
    try {
      const parsed = recoveryResendSchema.parse(req.body);
      const challenge = resendRecoveryOtp(parsed);
      sendEnvelope(res, 200, challenge);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/recovery/verify-otp', (req, res, next) => {
    try {
      const parsed = recoveryVerifySchema.parse(req.body);
      const verified = verifyRecoveryOtp(parsed);
      sendEnvelope(res, 200, verified);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/recovery/reset-password', (req, res, next) => {
    try {
      const parsed = resetPasswordSchema.parse(req.body);
      const session = resetPasswordWithToken(parsed);
      sendEnvelope(res, 200, session);
    } catch (err) {
      next(err);
    }
  });

  // Exploration / F0 session endpoint
  router.post('/auth/session', (req, res, next) => {
    try {
      const parsed = createSessionSchema.parse(req.body ?? {});
      const session = createFoundationSession(parsed);
      sendEnvelope(res, 201, session);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/logout', requireAuth, (req, res) => {
    if (req.authToken) {
      revokeSession(req.authToken);
    }
    sendEnvelope(res, 200, { signedOut: true });
  });

  router.patch('/auth/role', requireAuth, (req, res, next) => {
    try {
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

  router.patch('/users/me', requireAuth, (req, res, next) => {
    try {
      const patch = updateProfileSchema.parse(req.body);
      const updated = foundationStore.userRepo.updateProfile(req.authUser!.id, patch);
      if (!updated) {
        throw new ApiProblemError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Utilizador não encontrado',
          detail: 'Não foi possível actualizar os dados do perfil.',
        });
      }
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/users/me/preferences', requireAuth, (req, res, next) => {
    try {
      const patch = updatePreferencesSchema.parse(req.body);
      const updated = foundationStore.userRepo.updatePreferences(req.authUser!.id, patch);
      if (!updated) {
        throw new ApiProblemError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Utilizador não encontrado',
          detail: 'Não foi possível guardar as preferências.',
        });
      }
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/users/me/onboarding', requireAuth, (req, res, next) => {
    try {
      const patch = updateOnboardingSchema.parse(req.body);
      const updated = foundationStore.userRepo.updateOnboarding(req.authUser!.id, patch);
      if (!updated) {
        throw new ApiProblemError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Utilizador não encontrado',
          detail: 'Não foi possível guardar o progresso do onboarding.',
        });
      }
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.get('/users/me/export', requireAuth, (req, res) => {
    const workspaces = foundationStore.workspaceRepo.listByOwner(req.authUser!.id);
    const documents = listDocumentsForUser(req.authUser!.id).map((d) => ({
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
    sendEnvelope(res, 200, {
      exportedAt: new Date().toISOString(),
      schemaVersion: 'kudula-f2-export-v1',
      compliance: 'Lei n.º 22/11 (APD Angola)',
      user: req.authUser!,
      careerProfile,
      workspaces,
      documents,
    });
  });

  // --- Smart Library Documents (SCR-10 & SCR-11: PDF & TXT) ---
  router.get('/documents', requireAuth, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const discipline = typeof req.query.discipline === 'string' ? req.query.discipline : undefined;
    const format = typeof req.query.format === 'string' ? req.query.format : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : undefined;

    const docs = listDocumentsForUser(req.authUser!.id, {
      q,
      discipline,
      format,
      status,
      sort,
    });
    sendEnvelope(res, 200, docs);
  });

  router.post(
    '/documents/upload',
    requireAuth,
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

        const workspaces = foundationStore.workspaceRepo.listByOwner(req.authUser!.id);
        const requestedWs =
          typeof req.body?.workspaceId === 'string' ? req.body.workspaceId.trim() : '';
        const workspaceId =
          workspaces.find((w) => w.id === requestedWs)?.id ?? workspaces[0]?.id ?? 'ws_default';

        const discipline =
          typeof req.body?.discipline === 'string' && req.body.discipline.trim()
            ? req.body.discipline.trim().slice(0, 64)
            : 'Geral';

        const title =
          typeof req.body?.title === 'string' && req.body.title.trim()
            ? req.body.title.trim().slice(0, 120)
            : undefined;

        const simulateError = req.body?.simulateError === 'true' || req.body?.simulateError === true;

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

  router.post('/documents/text', requireAuth, async (req, res, next) => {
    try {
      const parsed = createTextDocumentSchema.parse(req.body);
      const workspaces = foundationStore.workspaceRepo.listByOwner(req.authUser!.id);
      const workspaceId =
        workspaces.find((w) => w.id === parsed.workspaceId)?.id ?? workspaces[0]?.id ?? 'ws_default';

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

  router.get('/documents/:id', requireAuth, (req, res, next) => {
    try {
      const doc = getDocumentForUser(req.params.id, req.authUser!.id);
      sendEnvelope(res, 200, doc);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/documents/:id', requireAuth, (req, res, next) => {
    try {
      const patch = updateDocumentSchema.parse(req.body);
      const updated = updateDocumentForUser(req.params.id, req.authUser!.id, patch);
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

  router.get('/documents/:id/download', requireAuth, (req, res, next) => {
    try {
      const info = getDocumentDownloadInfo(req.params.id, req.authUser!.id);
      res.setHeader('Content-Type', info.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${info.downloadName}"; filename*=UTF-8''${encodeURIComponent(info.utf8DownloadName)}`,
      );
      res.sendFile(info.filePath);
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id/chunks', requireAuth, (req, res, next) => {
    try {
      const chunks = getDocumentChunksForUser(req.params.id, req.authUser!.id);
      sendEnvelope(res, 200, chunks);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/documents/:id', requireAuth, (req, res, next) => {
    try {
      const result = deleteDocumentForUser(req.params.id, req.authUser!.id);
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  // --- Learning Studio 1.1 & Contextual Tutor Kudu (Phase F2) ---
  router.get('/studio/:workspaceId', requireAuth, (req, res, next) => {
    try {
      const session = getOrCreateStudioSession(req.params.workspaceId, req.authUser!.id);
      sendEnvelope(res, 200, session);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/studio/:workspaceId/sources', requireAuth, (req, res, next) => {
    try {
      const parsed = studioSourcesSchema.parse(req.body);
      const updated = updateStudioSources(req.params.workspaceId, req.authUser!.id, parsed);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/tutor/ask', requireAuth, async (req, res, next) => {
    try {
      const parsed = studioTutorAskSchema.parse(req.body);
      const result = await askTutorKudu(req.params.workspaceId, req.authUser!, parsed);
      sendEnvelope(res, 200, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/proposals/overview', requireAuth, async (req, res, next) => {
    try {
      const result = await generateOverviewProposal(req.params.workspaceId, req.authUser!);
      sendEnvelope(res, 201, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/proposals/program', requireAuth, async (req, res, next) => {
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
  router.post('/studio/:workspaceId/analysis/generate', requireAuth, async (req, res, next) => {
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

  router.post('/studio/:workspaceId/summary/generate', requireAuth, async (req, res, next) => {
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
      sendEnvelope(res, 200, updated);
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

  router.post('/studio/:workspaceId/mindmap/generate', requireAuth, async (req, res, next) => {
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

  router.post('/studio/:workspaceId/semantic-graph/generate', requireAuth, async (req, res, next) => {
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

  router.post('/studio/:workspaceId/ontology/generate', requireAuth, async (req, res, next) => {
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

  router.post('/studio/:workspaceId/examples/generate', requireAuth, async (req, res, next) => {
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

  router.post('/studio/:workspaceId/comparison/generate', requireAuth, async (req, res, next) => {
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

  router.post('/studio/:workspaceId/listen/prepare', requireAuth, async (req, res, next) => {
    try {
      const schema = z
        .object({
          documentId: z.string().trim().max(64).nullable().optional(),
          mode: z.enum(['full', 'essential']).optional(),
        })
        .optional();
      const parsed = schema.parse(req.body ?? {});
      const updated = await prepareListenScript(req.params.workspaceId, req.authUser!, parsed);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/studio/:workspaceId/listen/tts', requireAuth, async (req, res, next) => {
    try {
      const schema = z.object({
        text: z.string().trim().min(2).max(1200),
        voiceName: z.enum(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']).optional(),
      });
      const parsed = schema.parse(req.body);
      const audioRes = await synthesizeListenSegmentAudio(
        req.params.workspaceId,
        req.authUser!.id,
        parsed,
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
      const overview = getCareerHubOverviewForUser(req.authUser!);
      sendEnvelope(res, 200, overview);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/career/profile', requireAuth, (req, res, next) => {
    try {
      const parsed = careerProfileUpdateSchema.parse(req.body);
      updateCareerProfileForUser(req.authUser!, parsed);
      const overview = getCareerHubOverviewForUser(req.authUser!);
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
      taskEngine.subscribeSse(req.params.id, req.authUser!.id, res);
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

  router.post('/ai/health-check', requireAuth, async (req, res, next) => {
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

  router.get('/diagnostics/error-sample', requireAuth, (_req, _res, next) => {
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
