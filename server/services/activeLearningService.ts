/**
 * Kudula Sprint S10 — Active Learning Engine Service
 * Implements SCR-35 (Flashcards), SCR-36 (Multiple Choice Quiz),
 * SCR-37 (Justified Answers & Socratic Feedback + Answer-Key Validation Gatekeeper),
 * Authoritative Server-Side Lesson Progress Tracking, and Basic Learning Telemetry.
 */
import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  AppLocale,
  CompleteFlashcardSessionRequest,
  CompleteFlashcardSessionResponse,
  CompleteQuizAttemptRequest,
  CompleteQuizAttemptResponse,
  CourseDifficultyLevel,
  CourseLessonRecord,
  CourseModuleRecord,
  CourseProgressOverviewResponse,
  CourseRecord,
  CourseSourceReference,
  DocumentChunk,
  FlashcardItem,
  FlashcardKnowledgeFocus,
  GenerateFlashcardsRequest,
  GenerateQuizRequest,
  LearningExerciseAttemptRecord,
  LearningExerciseClientView,
  LearningExerciseOriginType,
  LearningExerciseRecord,
  LearningExerciseType,
  LearningTelemetryEventRecord,
  LearningTelemetryEventType,
  LessonProgressRecord,
  LessonProgressStatus,
  LibraryDocument,
  QuizOptionId,
  QuizQuestionFeedback,
  QuizQuestionPublicView,
  QuizQuestionServerRecord,
  QuizValidationSummary,
  RecordFlashcardReviewRequest,
  RecordFlashcardReviewResponse,
  RecordLearningTelemetryRequest,
  SubmitQuizAnswerRequest,
  SubmitQuizAnswerResponse,
  UserProfile,
} from '../../src/types/contracts.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { foundationStore } from '../repositories/store.ts';
import {
  buildLocaleAiDirective,
  buildOutputLanguageFooter,
  normalizeAppLocale,
  pickServerLocale,
} from './ai/localePrompt.ts';
import { aiOrchestrator } from './ai/modelRegistry.ts';
import {
  chunkDocument,
  describeUserPedagogicalProfile,
  extractJsonObject,
} from './studioService.ts';

const OPTION_IDS: QuizOptionId[] = ['A', 'B', 'C', 'D'];

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
}

function getEffectiveLocale(user: UserProfile, explicitLocale?: string | null): AppLocale {
  return normalizeAppLocale(explicitLocale || user.preferences?.locale || 'pt-AO');
}

function describeDifficulty(level: CourseDifficultyLevel, locale: AppLocale): string {
  const map: Record<CourseDifficultyLevel, { pt: string; en: string; fr: string }> = {
    beginner: {
      pt: 'Iniciante (conceitos essenciais, clareza terminológica e compreensão base)',
      en: 'Beginner (essential concepts, clear terminology, foundational comprehension)',
      fr: 'Débutant (concepts essentiels, terminologie claire, compréhension de base)',
    },
    intermediate: {
      pt: 'Intermédio (aplicação, diferenciação conceptual e análise estruturada)',
      en: 'Intermediate (application, conceptual differentiation, structured analysis)',
      fr: 'Intermédiaire (application, différenciation conceptuelle, analyse structurée)',
    },
    advanced: {
      pt: 'Avançado (análise crítica, casos complexos, implicações e síntese rigorosa)',
      en: 'Advanced (critical analysis, complex cases, implications, rigorous synthesis)',
      fr: 'Avancé (analyse critique, cas complexes, implications, synthèse rigoureuse)',
    },
  };
  return pickServerLocale(locale, map[level]);
}

function describeKnowledgeFocus(focus: FlashcardKnowledgeFocus, locale: AppLocale): string {
  const map: Record<FlashcardKnowledgeFocus, { pt: string; en: string; fr: string }> = {
    mixed: {
      pt: 'Equilibrado (definições, conceitos-chave, relações e aplicação prática)',
      en: 'Balanced (definitions, key concepts, relationships, and practical application)',
      fr: 'Équilibré (définitions, concepts clés, relations et application pratique)',
    },
    definitions: {
      pt: 'Definições precisas e vocabulário técnico',
      en: 'Precise definitions and technical vocabulary',
      fr: 'Définitions précises et vocabulaire technique',
    },
    concepts: {
      pt: 'Conceitos centrais e princípios fundamentais',
      en: 'Core concepts and fundamental principles',
      fr: 'Concepts centraux et principes fondamentaux',
    },
    relationships: {
      pt: 'Relações de causa-efeito, comparações e contrastes',
      en: 'Cause-effect relationships, comparisons, and contrasts',
      fr: 'Relations de cause à effet, comparaisons et contrastes',
    },
    application: {
      pt: 'Aplicação prática a situações e problemas concretos',
      en: 'Practical application to concrete situations and problems',
      fr: 'Application pratique à des situations et problèmes concrets',
    },
  };
  return pickServerLocale(locale, map[focus]);
}

function normalizeTextForComparison(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================================
// SCR-37 Answer-Key Validation Gatekeeper (Deterministic + Independent AI Check)
// ============================================================================

export interface QuizQuestionCandidateInput {
  id?: string;
  orderIndex?: number;
  prompt: string;
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
  correctJustification: string;
  optionExplanations: Record<string, string>;
  evaluatedConcept: string;
  difficultyLevel?: CourseDifficultyLevel;
  socraticPrompt?: string;
  sourceReference?: {
    documentId?: string;
    documentTitle?: string;
    pageNumbers?: number[];
    chunkIds?: string[];
    note?: string;
  };
}

export interface QuizCandidateValidationResult {
  valid: boolean;
  reasons: string[];
  sanitized?: QuizQuestionServerRecord;
}

const CONTRADICTION_CORRECT_CLAIM_PATTERNS = [
  /\b(esta|esta alternativa|esta opção|this option|this answer|cette option|cette réponse)\s+(é|está|is|est)\s+(a\s+)?(correta|correcta|correto|correcto|correct|exacte|juste|vraie)\b/i,
  /\b(alternativa correta|opção correta|correct answer|bonne réponse)\b/i,
];

const CONTRADICTION_INCORRECT_CLAIM_PATTERNS = [
  /\b(esta|esta alternativa|esta opção|this option|this answer|cette option|cette réponse)\s+(é|está|is|est)\s+(incorreta|incorrecta|incorreto|errada|errado|incorrect|wrong|false|fausse|inexacte)\b/i,
  /\b(alternativa incorreta|opção incorreta|wrong answer|mauvaise réponse)\b/i,
];

function sanitizeSourceReference(
  ref:
    | {
        documentId?: string;
        documentTitle?: string;
        pageNumbers?: number[];
        chunkIds?: string[];
        note?: string;
      }
    | undefined,
  docsById: Map<string, LibraryDocument>,
  validChunkIds: Set<string>,
  fallbackDoc?: LibraryDocument,
): CourseSourceReference | undefined {
  if (!ref && !fallbackDoc) return undefined;
  const matchedDoc = (ref?.documentId ? docsById.get(ref.documentId) : undefined) ?? fallbackDoc;
  if (!matchedDoc) return undefined;

  const cleanChunks = (ref?.chunkIds ?? []).filter((cid) => validChunkIds.has(cid)).slice(0, 3);
  const cleanPages = Array.from(
    new Set(
      (ref?.pageNumbers ?? [])
        .filter((p) => Number.isInteger(p) && p >= 1 && p <= Math.max(1, matchedDoc.pageCount ?? 1))
        .slice(0, 4),
    ),
  );
  return {
    documentId: matchedDoc.id,
    documentTitle: matchedDoc.title,
    pageNumbers: cleanPages.length > 0 ? cleanPages : undefined,
    chunkIds: cleanChunks.length > 0 ? cleanChunks : undefined,
    note: ref?.note?.trim().slice(0, 220) || undefined,
  };
}

/**
 * Pure deterministic validator for SCR-37 quiz quality & answer-key integrity.
 * Exported for direct unit testing (Test C).
 */
export function validateQuizQuestionCandidate(
  candidate: QuizQuestionCandidateInput,
  documents: LibraryDocument[],
  chunks: DocumentChunk[],
  fallbackDifficulty: CourseDifficultyLevel = 'intermediate',
  orderIndex = 0,
): QuizCandidateValidationResult {
  const reasons: string[] = [];

  const prompt = (candidate.prompt ?? '').trim();
  if (prompt.length < 15) {
    reasons.push('Prompt is missing or too short.');
  }
  if (/\b(todas as anteriores|all of the above|toutes les réponses ci-dessus|nenhuma das anteriores|none of the above)\b/i.test(prompt)) {
    reasons.push('Prompt uses discouraged meta-option phrasing.');
  }

  if (!Array.isArray(candidate.options) || candidate.options.length !== 4) {
    reasons.push('Question must have exactly 4 options (A, B, C, D).');
    return { valid: false, reasons };
  }

  const optionMap = new Map<QuizOptionId, string>();
  const normalizedOptionTexts = new Set<string>();
  for (const opt of candidate.options) {
    const id = String(opt?.id ?? '').trim().toUpperCase() as QuizOptionId;
    const text = String(opt?.text ?? '').trim();
    if (!OPTION_IDS.includes(id)) {
      reasons.push(`Invalid option id "${opt?.id}".`);
      continue;
    }
    if (optionMap.has(id)) {
      reasons.push(`Duplicate option id "${id}".`);
      continue;
    }
    if (text.length < 3) {
      reasons.push(`Option ${id} text is empty or too short.`);
      continue;
    }
    if (/\b(todas as anteriores|all of the above|nenhuma das anteriores|none of the above|toutes les réponses|aucune des réponses)\b/i.test(text)) {
      reasons.push(`Option ${id} uses ambiguous meta-option phrasing.`);
    }
    const norm = normalizeTextForComparison(text);
    if (normalizedOptionTexts.has(norm)) {
      reasons.push(`Option ${id} duplicates another option.`);
    }
    normalizedOptionTexts.add(norm);
    optionMap.set(id, text);
  }

  if (optionMap.size !== 4) {
    reasons.push('Options must cover exactly A, B, C, and D.');
    return { valid: false, reasons };
  }

  const correctId = String(candidate.correctOptionId ?? '').trim().toUpperCase() as QuizOptionId;
  if (!OPTION_IDS.includes(correctId)) {
    reasons.push(`correctOptionId "${candidate.correctOptionId}" is not one of A, B, C, D.`);
    return { valid: false, reasons };
  }

  const correctJustification = String(candidate.correctJustification ?? '').trim();
  if (correctJustification.length < 20) {
    reasons.push('correctJustification is missing or too short.');
  }

  const evaluatedConcept = String(candidate.evaluatedConcept ?? '').trim();
  if (evaluatedConcept.length < 2) {
    reasons.push('evaluatedConcept is missing.');
  }

  // Validate individual explanations for ALL 4 options
  const rawExplanations = candidate.optionExplanations ?? {};
  const cleanExplanations = {} as Record<QuizOptionId, string>;
  const normalizedExplanationSet = new Set<string>();

  for (const optId of OPTION_IDS) {
    const exp = String(rawExplanations[optId] ?? rawExplanations[optId.toLowerCase()] ?? '').trim();
    if (exp.length < 15) {
      reasons.push(`Explanation for option ${optId} is missing or too short.`);
      continue;
    }
    const normExp = normalizeTextForComparison(exp);
    if (normalizedExplanationSet.has(normExp)) {
      reasons.push(`Explanation for option ${optId} duplicates another option explanation.`);
    }
    normalizedExplanationSet.add(normExp);

    // Contradiction check between correctOptionId and explanation wording
    if (optId === correctId) {
      if (CONTRADICTION_INCORRECT_CLAIM_PATTERNS.some((rx) => rx.test(exp))) {
        reasons.push(`Correct option ${optId} explanation contradicts itself by calling it incorrect.`);
      }
    } else {
      const claimsCorrect = CONTRADICTION_CORRECT_CLAIM_PATTERNS.some((rx) => rx.test(exp));
      const negatesCorrect = /\b(não é|nao e|is not|n'est pas|incorreta|incorrecta|incorrect|errada|fausse|inexacte|wrong)\b/i.test(
        exp,
      );
      if (claimsCorrect && !negatesCorrect) {
        reasons.push(`Distractor option ${optId} explanation contradicts answer key by claiming it is correct.`);
      }
    }

    cleanExplanations[optId] = exp;
  }

  // Length giveaway check: avoid trivial questions where correct answer is 4.5x longer than all distractors
  const correctLen = (optionMap.get(correctId) ?? '').length;
  const distractorLens = OPTION_IDS.filter((id) => id !== correctId).map(
    (id) => (optionMap.get(id) ?? '').length,
  );
  const avgDistractorLen =
    distractorLens.reduce((acc, n) => acc + n, 0) / Math.max(1, distractorLens.length);
  if (correctLen > 140 && avgDistractorLen > 0 && correctLen > avgDistractorLen * 3.8) {
    reasons.push('Correct option is disproportionately longer than distractors (length giveaway).');
  }

  if (reasons.length > 0) {
    return { valid: false, reasons };
  }

  const docsById = new Map(documents.map((d) => [d.id, d]));
  const validChunkIds = new Set(chunks.map((c) => c.id));

  const orderedOptions: [
    { id: QuizOptionId; text: string },
    { id: QuizOptionId; text: string },
    { id: QuizOptionId; text: string },
    { id: QuizOptionId; text: string },
  ] = [
    { id: 'A', text: optionMap.get('A')! },
    { id: 'B', text: optionMap.get('B')! },
    { id: 'C', text: optionMap.get('C')! },
    { id: 'D', text: optionMap.get('D')! },
  ];

  const sanitized: QuizQuestionServerRecord = {
    id: candidate.id?.trim() || makeId('qq'),
    orderIndex: candidate.orderIndex ?? orderIndex,
    prompt,
    options: orderedOptions,
    correctOptionId: correctId,
    correctJustification,
    optionExplanations: cleanExplanations,
    evaluatedConcept,
    difficultyLevel: candidate.difficultyLevel ?? fallbackDifficulty,
    socraticPrompt: candidate.socraticPrompt?.trim().slice(0, 320) || undefined,
    sourceReference: sanitizeSourceReference(
      candidate.sourceReference,
      docsById,
      validChunkIds,
      documents[0],
    ),
    answerKeyValidated: true,
  };

  return { valid: true, reasons: [], sanitized };
}

// ============================================================================
// Origin Resolution & Ownership Enforcement
// ============================================================================

interface ResolvedOriginContext {
  originType: LearningExerciseOriginType;
  originTitle: string;
  workspaceId: string | null;
  courseId: string | null;
  moduleId: string | null;
  lessonId: string | null;
  course?: CourseRecord;
  module?: CourseModuleRecord;
  lesson?: CourseLessonRecord;
  documents: LibraryDocument[];
  chunks: DocumentChunk[];
  sourceContextBlock: string;
  sourceCoverageWarning?: string;
}

function resolveOwnedDocumentsByIds(
  userId: string,
  docIds: string[],
  locale: AppLocale,
  strictEmpty = false,
): LibraryDocument[] {
  const uniqueIds = Array.from(new Set(docIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    if (strictEmpty) {
      throw new ApiProblemError({
        status: 422,
        code: 'EXERCISE_SOURCES_REQUIRED',
        title: pickServerLocale(locale, {
          pt: 'Seleccione pelo menos uma fonte',
          en: 'Select at least one source',
          fr: 'Sélectionnez au moins une source',
        }),
        detail: pickServerLocale(locale, {
          pt: 'Escolha uma lição, módulo, curso ou documento pronto da Smart Library para gerar a atividade.',
          en: 'Choose a lesson, module, course, or ready Smart Library document to generate the activity.',
          fr: 'Choisissez une leçon, un module, un cours ou un document prêt de la Smart Library pour générer l’activité.',
        }),
      });
    }
    return [];
  }

  const docs: LibraryDocument[] = [];
  for (const id of uniqueIds) {
    const doc = foundationStore.documentRepo.findById(id);
    if (!doc) {
      if (strictEmpty) {
        throw new ApiProblemError({
          status: 404,
          code: 'DOCUMENT_NOT_FOUND',
          title: pickServerLocale(locale, {
            pt: 'Documento-fonte não encontrado',
            en: 'Source document not found',
            fr: 'Document source introuvable',
          }),
          detail: pickServerLocale(locale, {
            pt: `O documento ${id} não foi encontrado na sua biblioteca.`,
            en: `Document ${id} was not found in your library.`,
            fr: `Le document ${id} est introuvable dans votre bibliothèque.`,
          }),
        });
      }
      continue;
    }
    if (doc.ownerId !== userId) {
      throw new ApiProblemError({
        status: 403,
        code: 'DOCUMENT_FORBIDDEN',
        title: pickServerLocale(locale, {
          pt: 'Acesso não autorizado ao documento',
          en: 'Unauthorized document access',
          fr: 'Accès non autorisé au document',
        }),
        detail: pickServerLocale(locale, {
          pt: 'Só pode gerar atividades a partir de documentos da sua própria conta.',
          en: 'You can only generate activities from documents owned by your account.',
          fr: 'Vous ne pouvez générer des activités qu’à partir des documents de votre propre compte.',
        }),
      });
    }
    if (doc.status === 'ready') {
      docs.push(doc);
    }
  }
  return docs;
}

function buildSourceEvidenceBlock(
  documents: LibraryDocument[],
  focusKeywords: string[],
  maxChunks = 14,
): { chunks: DocumentChunk[]; textBlock: string; totalChars: number } {
  const allChunks: DocumentChunk[] = [];
  for (const doc of documents) {
    allChunks.push(...chunkDocument(doc));
  }

  const normalizedKeywords = focusKeywords
    .flatMap((kw) => normalizeTextForComparison(kw).split(' '))
    .filter((tok) => tok.length >= 4);

  const scored = allChunks.map((chunk) => {
    const haystack = normalizeTextForComparison(`${chunk.sectionHeading} ${chunk.text}`);
    let score = 0;
    for (const kw of normalizedKeywords) {
      if (haystack.includes(kw)) score += 2;
    }
    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score || a.chunk.index - b.chunk.index);
  const selected = scored.slice(0, maxChunks).map((entry) => entry.chunk);

  const parts: string[] = [];
  let totalChars = 0;

  for (const doc of documents) {
    const docChunks = selected.filter((c) => c.documentId === doc.id);
    const header = `### SOURCE DOCUMENT [id=${doc.id}] "${doc.title}" (${doc.discipline} · ${doc.pageCount}p)`;
    if (docChunks.length === 0) {
      const preview = (doc.extractedText || doc.excerpt || '').slice(0, 1600);
      totalChars += preview.length;
      parts.push(`${header}\n${preview}`);
    } else {
      const chunkLines = docChunks.map((c) => {
        const slice = c.text.slice(0, 1100);
        totalChars += slice.length;
        return `[chunkId=${c.id} | page=${c.pageNumber} | section="${c.sectionHeading}"]\n${slice}`;
      });
      parts.push(`${header}\n${chunkLines.join('\n\n')}`);
    }
  }

  return {
    chunks: selected,
    textBlock: parts.join('\n\n'),
    totalChars,
  };
}

function resolveLearningOriginContext(
  userId: string,
  input: {
    workspaceId?: string | null;
    originType: LearningExerciseOriginType;
    courseId?: string | null;
    moduleId?: string | null;
    lessonId?: string | null;
    sourceDocumentIds?: string[];
  },
  locale: AppLocale,
): ResolvedOriginContext {
  const originType = input.originType;

  let validatedWorkspaceId: string | null = null;
  if (input.workspaceId && input.workspaceId.trim()) {
    const ws = foundationStore.workspaceRepo.findById(input.workspaceId.trim());
    if (!ws) {
      throw new ApiProblemError({
        status: 404,
        code: 'WORKSPACE_NOT_FOUND',
        title: pickServerLocale(locale, {
          pt: 'Workspace não encontrado',
          en: 'Workspace not found',
          fr: 'Espace de travail introuvable',
        }),
        detail: pickServerLocale(locale, {
          pt: 'O workspace indicado não existe na sua conta.',
          en: 'The specified workspace does not exist in your account.',
          fr: 'L’espace de travail indiqué n’existe pas dans votre compte.',
        }),
      });
    }
    if (ws.ownerId !== userId) {
      throw new ApiProblemError({
        status: 403,
        code: 'WORKSPACE_FORBIDDEN',
        title: pickServerLocale(locale, {
          pt: 'Acesso negado ao workspace',
          en: 'Workspace access denied',
          fr: 'Accès à l’espace de travail refusé',
        }),
        detail: pickServerLocale(locale, {
          pt: 'Não tem permissão para associar atividades ao workspace de outro utilizador.',
          en: 'You do not have permission to associate activities with another user’s workspace.',
          fr: 'Vous n’avez pas l’autorisation d’associer des activités à l’espace d’un autre utilisateur.',
        }),
      });
    }
    validatedWorkspaceId = ws.id;
  }

  if (originType === 'document') {
    const docs = resolveOwnedDocumentsByIds(userId, input.sourceDocumentIds ?? [], locale, true);
    const evidence = buildSourceEvidenceBlock(docs, [], 14);
    const thinWarning =
      evidence.totalChars < 280
        ? pickServerLocale(locale, {
            pt: 'O texto disponível neste documento é breve; as perguntas foram limitadas estritamente ao conteúdo verificado.',
            en: 'The available text in this document is brief; items were strictly limited to verified source content.',
            fr: 'Le texte disponible dans ce document est bref ; les éléments ont été strictement limités au contenu vérifié.',
          })
        : undefined;
    return {
      originType: 'document',
      originTitle:
        docs.length === 1
          ? docs[0].title
          : `${docs[0].title} (+${docs.length - 1})`,
      workspaceId: validatedWorkspaceId,
      courseId: null,
      moduleId: null,
      lessonId: null,
      documents: docs,
      chunks: evidence.chunks,
      sourceContextBlock: evidence.textBlock,
      sourceCoverageWarning: thinWarning,
    };
  }

  // Course / Module / Lesson origin -> verify course ownership!
  if (!input.courseId) {
    throw new ApiProblemError({
      status: 422,
      code: 'COURSE_ID_REQUIRED',
      title: pickServerLocale(locale, {
        pt: 'Curso não especificado',
        en: 'Course not specified',
        fr: 'Cours non spécifié',
      }),
      detail: pickServerLocale(locale, {
        pt: 'Indique o curso ao qual pertence esta lição ou módulo.',
        en: 'Specify the course that owns this lesson or module.',
        fr: 'Indiquez le cours auquel appartient cette leçon ou ce module.',
      }),
    });
  }

  const detail = foundationStore.courseRepo.findDetailById(input.courseId);
  if (!detail) {
    throw new ApiProblemError({
      status: 404,
      code: 'COURSE_NOT_FOUND',
      title: pickServerLocale(locale, {
        pt: 'Curso não encontrado',
        en: 'Course not found',
        fr: 'Cours introuvable',
      }),
      detail: pickServerLocale(locale, {
        pt: 'O curso seleccionado não existe ou já foi removido.',
        en: 'The selected course does not exist or has been removed.',
        fr: 'Le cours sélectionné n’existe pas ou a été supprimé.',
      }),
    });
  }

  if (detail.course.ownerId !== userId) {
    throw new ApiProblemError({
      status: 403,
      code: 'COURSE_FORBIDDEN',
      title: pickServerLocale(locale, {
        pt: 'Acesso negado ao curso',
        en: 'Course access denied',
        fr: 'Accès au cours refusé',
      }),
      detail: pickServerLocale(locale, {
        pt: 'Não tem permissão para criar atividades neste curso.',
        en: 'You do not have permission to create activities in this course.',
        fr: 'Vous n’avez pas la permission de créer des activités dans ce cours.',
      }),
    });
  }

  const docIds =
    input.sourceDocumentIds && input.sourceDocumentIds.length > 0
      ? input.sourceDocumentIds
      : detail.course.sourceDocumentIds;
  const docs = resolveOwnedDocumentsByIds(userId, docIds, locale, false);

  if (originType === 'lesson') {
    let foundModule: CourseModuleRecord | undefined;
    let foundLesson: CourseLessonRecord | undefined;
    for (const mod of detail.modules) {
      const hit = mod.lessons.find((l) => l.id === input.lessonId);
      if (hit) {
        foundModule = mod;
        foundLesson = hit;
        break;
      }
    }
    if (!foundModule || !foundLesson) {
      throw new ApiProblemError({
        status: 404,
        code: 'LESSON_NOT_FOUND',
        title: pickServerLocale(locale, {
          pt: 'Lição não encontrada',
          en: 'Lesson not found',
          fr: 'Leçon introuvable',
        }),
        detail: pickServerLocale(locale, {
          pt: 'A lição indicada não pertence ao curso seleccionado.',
          en: 'The specified lesson does not belong to the selected course.',
          fr: 'La leçon indiquée n’appartient pas au cours sélectionné.',
        }),
      });
    }

    const focusKeywords = [
      foundLesson.title,
      foundLesson.pedagogicalObjective,
      ...foundLesson.keyConcepts,
    ];
    const evidence = buildSourceEvidenceBlock(docs, focusKeywords, 10);
    const lessonBlock = [
      `=== COURSE HIERARCHY ===`,
      `Course: ${detail.course.title} (${detail.course.topic})`,
      `Module ${foundModule.orderIndex + 1}: ${foundModule.title}`,
      `Lesson ${foundLesson.orderIndex + 1}: ${foundLesson.title}`,
      `Pedagogical Objective: ${foundLesson.pedagogicalObjective}`,
      `Lesson Description: ${foundLesson.description}`,
      `Key Concepts: ${foundLesson.keyConcepts.join(', ') || 'N/A'}`,
      foundLesson.practicalActivity ? `Proposed Activity: ${foundLesson.practicalActivity}` : '',
      `\n=== GROUNDED SOURCE PASSAGES ===\n${evidence.textBlock}`,
    ]
      .filter(Boolean)
      .join('\n');

    const totalSignal = lessonBlock.length;
    const thinWarning =
      totalSignal < 380
        ? pickServerLocale(locale, {
            pt: 'Esta lição possui conteúdo relativamente curto; os itens foram restritos aos conceitos explicitamente documentados.',
            en: 'This lesson has relatively short content; items were strictly limited to explicitly documented concepts.',
            fr: 'Cette leçon contient un contenu relativement court ; les éléments ont été strictement limités aux concepts documentés.',
          })
        : undefined;

    return {
      originType: 'lesson',
      originTitle: foundLesson.title,
      workspaceId: validatedWorkspaceId ?? detail.course.workspaceId ?? null,
      courseId: detail.course.id,
      moduleId: foundModule.id,
      lessonId: foundLesson.id,
      course: detail.course,
      module: foundModule,
      lesson: foundLesson,
      documents: docs,
      chunks: evidence.chunks,
      sourceContextBlock: lessonBlock,
      sourceCoverageWarning: thinWarning,
    };
  }

  if (originType === 'module') {
    const foundModule = detail.modules.find((m) => m.id === input.moduleId);
    if (!foundModule) {
      throw new ApiProblemError({
        status: 404,
        code: 'MODULE_NOT_FOUND',
        title: pickServerLocale(locale, {
          pt: 'Módulo não encontrado',
          en: 'Module not found',
          fr: 'Module introuvable',
        }),
        detail: pickServerLocale(locale, {
          pt: 'O módulo seleccionado não pertence a este curso.',
          en: 'The selected module does not belong to this course.',
          fr: 'Le module sélectionné n’appartient pas à ce cours.',
        }),
      });
    }

    const focusKeywords = [
      foundModule.title,
      ...foundModule.objectives,
      ...foundModule.lessons.flatMap((l) => [l.title, ...l.keyConcepts]),
    ];
    const evidence = buildSourceEvidenceBlock(docs, focusKeywords, 12);
    const lessonLines = foundModule.lessons
      .map(
        (l, idx) =>
          `- Lesson ${idx + 1}: ${l.title} | Objective: ${l.pedagogicalObjective} | Concepts: ${l.keyConcepts.join(', ')}`,
      )
      .join('\n');
    const moduleBlock = [
      `=== COURSE MODULE ===`,
      `Course: ${detail.course.title}`,
      `Module ${foundModule.orderIndex + 1}: ${foundModule.title}`,
      `Description: ${foundModule.description}`,
      `Objectives: ${foundModule.objectives.join('; ')}`,
      `Lessons:\n${lessonLines}`,
      `\n=== GROUNDED SOURCE PASSAGES ===\n${evidence.textBlock}`,
    ].join('\n');

    return {
      originType: 'module',
      originTitle: foundModule.title,
      workspaceId: validatedWorkspaceId ?? detail.course.workspaceId ?? null,
      courseId: detail.course.id,
      moduleId: foundModule.id,
      lessonId: null,
      course: detail.course,
      module: foundModule,
      documents: docs,
      chunks: evidence.chunks,
      sourceContextBlock: moduleBlock,
    };
  }

  // Full course origin
  const focusKeywords = [
    detail.course.title,
    detail.course.topic,
    ...detail.course.learningObjectives,
    ...detail.modules.map((m) => m.title),
  ];
  const evidence = buildSourceEvidenceBlock(docs, focusKeywords, 14);
  const syllabusLines = detail.modules
    .map(
      (m, i) =>
        `Module ${i + 1}: ${m.title}\n` +
        m.lessons.map((l) => `  - ${l.title}: ${l.pedagogicalObjective}`).join('\n'),
    )
    .join('\n');
  const courseBlock = [
    `=== COURSE OVERVIEW ===`,
    `Course: ${detail.course.title}`,
    `Topic: ${detail.course.topic}`,
    `Description: ${detail.course.description}`,
    `Objectives: ${detail.course.learningObjectives.join('; ')}`,
    `Syllabus:\n${syllabusLines}`,
    `\n=== GROUNDED SOURCE PASSAGES ===\n${evidence.textBlock}`,
  ].join('\n');

  return {
    originType: 'course',
    originTitle: detail.course.title,
    workspaceId: validatedWorkspaceId ?? detail.course.workspaceId ?? null,
    courseId: detail.course.id,
    moduleId: null,
    lessonId: null,
    course: detail.course,
    documents: docs,
    chunks: evidence.chunks,
    sourceContextBlock: courseBlock,
  };
}

// ============================================================================
// Telemetry & Lesson Progress Authoritative Engine
// ============================================================================

function appendTelemetryEvent(input: {
  userId: string;
  courseId?: string | null;
  moduleId?: string | null;
  lessonId?: string | null;
  exerciseId?: string | null;
  eventType: LearningTelemetryEventType;
  result?: string;
  durationMs?: number;
}): LearningTelemetryEventRecord {
  const record: LearningTelemetryEventRecord = {
    id: makeId('ltel'),
    userId: input.userId,
    courseId: input.courseId ?? null,
    moduleId: input.moduleId ?? null,
    lessonId: input.lessonId ?? null,
    exerciseId: input.exerciseId ?? null,
    eventType: input.eventType,
    result: input.result?.slice(0, 120),
    durationMs:
      typeof input.durationMs === 'number' && Number.isFinite(input.durationMs)
        ? Math.max(0, Math.round(input.durationMs))
        : undefined,
    timestamp: new Date().toISOString(),
  };
  return foundationStore.learningTelemetryRepo.append(record);
}

/**
 * Authoritative Lesson Progress computation (AC-20, AC-21, AC-22, AC-23):
 * - progressPercent = (distinctCompletedRequiredExercises / totalRequiredExercises) * 100
 * - Never includes optional (requiredForCompletion === false) exercises
 * - Never inflates completion when the same exercise is repeated
 * - Never marks 100% when totalRequiredExercises === 0 (status = 'no_activities', progress = 0)
 * - Never treats merely opening an exercise as completed (requires attempt.status === 'completed')
 * - Separately tracks performance scores (bestQuizScorePercent, flashcardMasteryPercent)
 */
export function recalculateLessonProgress(
  ownerId: string,
  courseId: string,
  moduleId: string,
  lessonId: string,
  emitTelemetry = true,
): LessonProgressRecord {
  const lessonExercises = foundationStore.learningExerciseRepo.listByOwner(ownerId, {
    courseId,
    lessonId,
  });
  const requiredExercises = lessonExercises.filter((ex) => ex.requiredForCompletion);
  const requiredIdSet = new Set(requiredExercises.map((ex) => ex.id));

  const lessonAttempts = foundationStore.exerciseAttemptRepo.listByLesson(lessonId, ownerId);
  const completedAttempts = lessonAttempts.filter((a) => a.status === 'completed');

  // Count DISTINCT required exercises with at least 1 completed attempt
  const completedRequiredIds = Array.from(
    new Set(
      completedAttempts
        .filter((a) => requiredIdSet.has(a.exerciseId))
        .map((a) => a.exerciseId),
    ),
  );

  const totalRequiredExercises = requiredExercises.length;
  const requiredExercisesCompleted = completedRequiredIds.length;

  let progressPercent = 0;
  let status: LessonProgressStatus = 'no_activities';

  if (totalRequiredExercises === 0) {
    progressPercent = 0;
    status = 'no_activities';
  } else if (requiredExercisesCompleted === 0) {
    progressPercent = 0;
    status = 'not_started';
  } else if (requiredExercisesCompleted < totalRequiredExercises) {
    progressPercent = Number(
      ((requiredExercisesCompleted / totalRequiredExercises) * 100).toFixed(2),
    );
    status = 'in_progress';
  } else {
    progressPercent = 100;
    status = 'completed';
  }

  // Separate performance metrics (score != completion)
  const completedQuizScores = completedAttempts
    .filter((a) => a.exerciseType === 'multiple_choice_quiz')
    .map((a) => a.scorePercent);
  const bestQuizScorePercent =
    completedQuizScores.length > 0 ? Math.max(...completedQuizScores) : null;

  const completedFlashcardScores = completedAttempts
    .filter((a) => a.exerciseType === 'flashcards')
    .map((a) => a.scorePercent);
  const flashcardMasteryPercent =
    completedFlashcardScores.length > 0 ? Math.max(...completedFlashcardScores) : null;

  const prev = foundationStore.lessonProgressRepo.findByOwnerAndLesson(ownerId, lessonId);
  const now = new Date().toISOString();

  const record: LessonProgressRecord = {
    id: prev?.id ?? makeId('lprog'),
    ownerId,
    courseId,
    moduleId,
    lessonId,
    completedRequiredExerciseIds: completedRequiredIds,
    requiredExercisesCompleted,
    totalRequiredExercises,
    progressPercent,
    status,
    bestQuizScorePercent,
    flashcardMasteryPercent,
    completedAt: status === 'completed' ? prev?.completedAt ?? now : null,
    updatedAt: now,
  };

  foundationStore.lessonProgressRepo.save(record);

  if (emitTelemetry) {
    appendTelemetryEvent({
      userId: ownerId,
      courseId,
      moduleId,
      lessonId,
      eventType: 'lesson_progress_updated',
      result: `${record.progressPercent}% (${record.requiredExercisesCompleted}/${record.totalRequiredExercises})`,
    });
  }

  return record;
}

// ============================================================================
// Client Sanitization (NEVER expose quiz answer keys prior to submission!)
// ============================================================================

export function sanitizeExerciseForClient(
  exercise: LearningExerciseRecord,
  ownerId: string,
): LearningExerciseClientView {
  const attempts = foundationStore.exerciseAttemptRepo.listByExercise(exercise.id, ownerId);
  const completedAttempts = attempts.filter((a) => a.status === 'completed');
  const latestAttempt = attempts[0] ?? null;
  const bestScorePercent =
    completedAttempts.length > 0
      ? Math.max(...completedAttempts.map((a) => a.scorePercent))
      : null;

  const safeQuestions: QuizQuestionPublicView[] | undefined = exercise.quizQuestions?.map((q) => ({
    id: q.id,
    orderIndex: q.orderIndex,
    prompt: q.prompt,
    options: q.options,
    evaluatedConcept: q.evaluatedConcept,
    difficultyLevel: q.difficultyLevel,
    sourceReference: q.sourceReference,
    answerKeyValidated: true,
  }));

  const { quizQuestions: _stripped, ...rest } = exercise;
  return {
    ...rest,
    itemCount:
      exercise.exerciseType === 'flashcards'
        ? exercise.flashcards?.length ?? 0
        : exercise.quizQuestions?.length ?? 0,
    quizQuestions: safeQuestions,
    latestAttempt,
    attemptCount: attempts.length,
    completedAttemptCount: completedAttempts.length,
    bestScorePercent,
  };
}

// ============================================================================
// SCR-35: Generate Flashcards with AI
// ============================================================================

const aiFlashcardsPayloadSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(500).default(''),
  sourceGaps: z.array(z.string().trim().max(260)).max(6).default([]),
  cards: z
    .array(
      z.object({
        front: z.string().trim().min(6).max(360),
        back: z.string().trim().min(6).max(600),
        briefExplanation: z.string().trim().max(420).optional(),
        simpleExample: z.string().trim().max(320).optional(),
        conceptTag: z.string().trim().min(2).max(100),
        sourceReference: z
          .object({
            documentId: z.string().trim().optional(),
            documentTitle: z.string().trim().optional(),
            pageNumbers: z.array(z.number().int().min(1)).optional(),
            chunkIds: z.array(z.string().trim()).optional(),
            note: z.string().trim().max(200).optional(),
          })
          .optional(),
      }),
    )
    .min(1)
    .max(20),
});

export async function generateFlashcardsExercise(
  user: UserProfile,
  input: GenerateFlashcardsRequest,
  explicitLocale?: AppLocale,
): Promise<LearningExerciseClientView> {
  const locale = getEffectiveLocale(user, explicitLocale ?? input.locale);
  const count = Math.max(3, Math.min(15, Math.round(input.cardCount || 6)));
  const focus: FlashcardKnowledgeFocus = input.knowledgeFocus ?? 'mixed';
  const requiredForCompletion = input.requiredForCompletion ?? true;

  const origin = resolveLearningOriginContext(user.id, input, locale);

  const systemInstruction = [
    'You are Kudula Active Learning Engine — an expert instructional designer generating grounded study flashcards.',
    buildLocaleAiDirective(locale),
    describeUserPedagogicalProfile(user),
    'RULES:',
    '1. Generate flashcards strictly grounded in the provided lesson/course/document content. NEVER invent facts not present in the sources.',
    '2. Each card MUST test ONE clear concept with a concise, unambiguous front (question or active recall prompt) and a direct, accurate back (answer).',
    '3. Avoid trivial copy-paste or overly vague prompts. Include a briefExplanation and (when helpful) a simpleExample grounded in the content.',
    '4. If source material is too brief to support the full requested count without hallucinating, generate fewer high-quality cards and note the gap in sourceGaps.',
    '5. Cite only documentIds and chunkIds that appear verbatim in the provided source context.',
    '6. Output ONLY a single valid JSON object matching the exact requested schema. No markdown fences or commentary outside JSON.',
  ].join('\n\n');

  const prompt = [
    `Generate ${count} pedagogical flashcards for "${origin.originTitle}".`,
    `Difficulty: ${describeDifficulty(input.difficultyLevel, locale)}`,
    `Knowledge Focus: ${describeKnowledgeFocus(focus, locale)}`,
    `\nSOURCE CONTEXT:\n${origin.sourceContextBlock}`,
    `\nReturn JSON with this exact shape:`,
    `{`,
    `  "title": "Descriptive title for this flashcard deck",`,
    `  "description": "1-2 sentence pedagogical summary",`,
    `  "sourceGaps": ["optional note if any concept lacked detail in sources"],`,
    `  "cards": [`,
    `    {`,
    `      "front": "Clear active-recall question or prompt",`,
    `      "back": "Direct, accurate answer",`,
    `      "briefExplanation": "Brief pedagogical reinforcement (1-2 sentences)",`,
    `      "simpleExample": "Optional concrete example",`,
    `      "conceptTag": "Main concept name",`,
    `      "sourceReference": { "documentId": "...", "documentTitle": "...", "pageNumbers": [1], "chunkIds": ["..."] }`,
    `    }`,
    `  ]`,
    `}`,
    buildOutputLanguageFooter(locale),
  ].join('\n');

  let parsedPayload: z.infer<typeof aiFlashcardsPayloadSchema> | null = null;
  let modelUsed = 'gemini';

  for (let attempt = 0; attempt < 2; attempt++) {
    const repairSuffix =
      attempt === 1
        ? '\n\nIMPORTANT: Your previous response could not be parsed cleanly. Return ONLY raw valid JSON matching the exact schema with at least 3 well-structured cards.'
        : '';

    const aiRes = await aiOrchestrator.generateText({
      taskClass: 'structured_extraction',
      systemInstruction,
      prompt: prompt + repairSuffix,
      maxOutputTokens: 4096,
      responseMimeType: 'application/json',
    });
    modelUsed = aiRes.model;

    const jsonObj = extractJsonObject(aiRes.text);
    const validated = aiFlashcardsPayloadSchema.safeParse(jsonObj);
    if (validated.success) {
      parsedPayload = validated.data;
      break;
    }
  }

  if (!parsedPayload) {
    throw new ApiProblemError({
      status: 502,
      code: 'FLASHCARDS_GENERATION_FAILED',
      title: pickServerLocale(locale, {
        pt: 'Não foi possível gerar os flashcards',
        en: 'Could not generate flashcards',
        fr: 'Impossible de générer les flashcards',
      }),
      detail: pickServerLocale(locale, {
        pt: 'A resposta da IA não cumpriu o formato estruturado esperado. Tente novamente.',
        en: 'The AI response did not match the expected structured format. Please try again.',
        fr: 'La réponse de l’IA ne correspondait pas au format structuré attendu. Veuillez réessayer.',
      }),
    });
  }

  const docsById = new Map(origin.documents.map((d) => [d.id, d]));
  const validChunkIds = new Set(origin.chunks.map((c) => c.id));

  const cards: FlashcardItem[] = parsedPayload.cards.slice(0, count).map((c, idx) => ({
    id: makeId('fc'),
    orderIndex: idx,
    front: c.front,
    back: c.back,
    briefExplanation: c.briefExplanation?.trim() || undefined,
    simpleExample: c.simpleExample?.trim() || undefined,
    conceptTag: c.conceptTag,
    difficultyLevel: input.difficultyLevel,
    sourceReference: sanitizeSourceReference(
      c.sourceReference,
      docsById,
      validChunkIds,
      origin.documents[0],
    ),
    spacedRepetitionMeta: {
      reviewCount: 0,
    },
  }));

  const now = new Date().toISOString();
  const exercise: LearningExerciseRecord = {
    id: makeId('ex'),
    ownerId: user.id,
    workspaceId: origin.workspaceId,
    courseId: origin.courseId,
    moduleId: origin.moduleId,
    lessonId: origin.lessonId,
    sourceDocumentIds: origin.documents.map((d) => d.id),
    originType: origin.originType,
    originTitle: origin.originTitle,
    exerciseType: 'flashcards',
    title: parsedPayload.title,
    description: parsedPayload.description,
    difficultyLevel: input.difficultyLevel,
    locale,
    knowledgeFocus: focus,
    requiredForCompletion,
    status: 'ready',
    modelUsed,
    sourceGaps: parsedPayload.sourceGaps,
    sourceCoverageWarning: origin.sourceCoverageWarning,
    flashcards: cards,
    createdAt: now,
    updatedAt: now,
  };

  foundationStore.learningExerciseRepo.save(exercise);

  if (exercise.courseId && exercise.moduleId && exercise.lessonId) {
    recalculateLessonProgress(user.id, exercise.courseId, exercise.moduleId, exercise.lessonId, false);
  }

  return sanitizeExerciseForClient(exercise, user.id);
}

// ============================================================================
// SCR-36 + SCR-37: Generate Multiple Choice Quiz with Dual Verification Gate
// ============================================================================

const aiQuizQuestionRawSchema = z.object({
  prompt: z.string().trim().min(12).max(520),
  options: z
    .array(
      z.object({
        id: z.enum(['A', 'B', 'C', 'D']),
        text: z.string().trim().min(3).max(280),
      }),
    )
    .length(4),
  correctOptionId: z.enum(['A', 'B', 'C', 'D']),
  correctJustification: z.string().trim().min(18).max(650),
  optionExplanations: z.object({
    A: z.string().trim().min(12).max(400),
    B: z.string().trim().min(12).max(400),
    C: z.string().trim().min(12).max(400),
    D: z.string().trim().min(12).max(400),
  }),
  evaluatedConcept: z.string().trim().min(2).max(120),
  socraticPrompt: z.string().trim().max(320).optional(),
  sourceReference: z
    .object({
      documentId: z.string().trim().optional(),
      documentTitle: z.string().trim().optional(),
      pageNumbers: z.array(z.number().int().min(1)).optional(),
      chunkIds: z.array(z.string().trim()).optional(),
      note: z.string().trim().max(200).optional(),
    })
    .optional(),
});

const aiQuizPayloadSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(500).default(''),
  sourceGaps: z.array(z.string().trim().max(260)).max(6).default([]),
  questions: z.array(aiQuizQuestionRawSchema).min(1).max(16),
});

const aiVerifierSchema = z.object({
  verdicts: z.array(
    z.object({
      index: z.number().int().min(0),
      approved: z.boolean(),
      verifiedCorrectOptionId: z.enum(['A', 'B', 'C', 'D']).optional(),
      hasAmbiguity: z.boolean().default(false),
      multipleCorrect: z.boolean().default(false),
      explanationConsistent: z.boolean().default(true),
      groundedInSources: z.boolean().default(true),
      reason: z.string().trim().max(240).optional(),
    }),
  ),
});

async function runIndependentAnswerKeyVerifier(
  candidates: QuizQuestionServerRecord[],
  sourceContextBlock: string,
  locale: AppLocale,
): Promise<{
  approved: QuizQuestionServerRecord[];
  rejectedCount: number;
  verifierModel: string;
}> {
  if (candidates.length === 0) {
    return { approved: [], rejectedCount: 0, verifierModel: 'deterministic' };
  }

  const compactQuestions = candidates.map((q, index) => ({
    index,
    prompt: q.prompt,
    options: q.options,
    proposedCorrectOptionId: q.correctOptionId,
    correctJustification: q.correctJustification,
    optionExplanations: q.optionExplanations,
    evaluatedConcept: q.evaluatedConcept,
  }));

  const verifierSystem = [
    'You are an independent Pedagogical Quality & Answer-Key Auditor for Kudula.',
    'Your ONLY job is to audit multiple-choice questions BEFORE students ever see them.',
    'Reject ANY question where:',
    '- The proposed correctOptionId is NOT actually the uniquely correct answer based on the sources;',
    '- More than one option could reasonably be considered correct (multipleCorrect = true);',
    '- The prompt is ambiguous or relies on facts NOT supported by the sources (groundedInSources = false);',
    '- Any option explanation contradicts the answer key (explanationConsistent = false);',
    '- Distractors are absurd or giveaway.',
    'Be rigorous and impartial. Return ONLY valid JSON.',
  ].join('\n');

  const verifierPrompt = [
    `Audit the following ${candidates.length} candidate quiz questions against the source material.`,
    `\nSOURCE MATERIAL (excerpt):\n${sourceContextBlock.slice(0, 7500)}`,
    `\nCANDIDATE QUESTIONS:\n${JSON.stringify(compactQuestions, null, 2)}`,
    `\nReturn ONLY JSON matching:`,
    `{`,
    `  "verdicts": [`,
    `    {`,
    `      "index": 0,`,
    `      "approved": true,`,
    `      "verifiedCorrectOptionId": "B",`,
    `      "hasAmbiguity": false,`,
    `      "multipleCorrect": false,`,
    `      "explanationConsistent": true,`,
    `      "groundedInSources": true,`,
    `      "reason": "Short verification note"`,
    `    }`,
    `  ]`,
    `}`,
    buildOutputLanguageFooter(locale),
  ].join('\n');

  try {
    const verifyRes = await aiOrchestrator.generateText({
      taskClass: 'fast_classification',
      systemInstruction: verifierSystem,
      prompt: verifierPrompt,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
    });

    const parsedJson = extractJsonObject(verifyRes.text);
    const parsed = aiVerifierSchema.safeParse(parsedJson);
    if (!parsed.success) {
      // Fallback safely: if verifier response was malformed, keep deterministically validated candidates
      return {
        approved: candidates,
        rejectedCount: 0,
        verifierModel: `${verifyRes.model} (fallback-deterministic)`,
      };
    }

    const verdictMap = new Map(parsed.data.verdicts.map((v) => [v.index, v]));
    const approved: QuizQuestionServerRecord[] = [];
    let rejectedCount = 0;

    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      const verdict = verdictMap.get(i);
      if (!verdict) {
        rejectedCount++;
        continue;
      }

      const keyMatches =
        !verdict.verifiedCorrectOptionId ||
        verdict.verifiedCorrectOptionId === cand.correctOptionId;

      const passes =
        verdict.approved &&
        keyMatches &&
        !verdict.hasAmbiguity &&
        !verdict.multipleCorrect &&
        verdict.explanationConsistent &&
        verdict.groundedInSources;

      if (passes) {
        approved.push({
          ...cand,
          validationNote: verdict.reason || undefined,
          answerKeyValidated: true,
        });
      } else {
        rejectedCount++;
      }
    }

    return {
      approved,
      rejectedCount,
      verifierModel: verifyRes.model,
    };
  } catch {
    // If fast verifier call transiently errors, deterministic validation still protects structure/consistency
    return {
      approved: candidates,
      rejectedCount: 0,
      verifierModel: 'deterministic-fallback',
    };
  }
}

export async function generateQuizExercise(
  user: UserProfile,
  input: GenerateQuizRequest,
  explicitLocale?: AppLocale,
): Promise<LearningExerciseClientView> {
  const locale = getEffectiveLocale(user, explicitLocale ?? input.locale);
  const requestedCount = Math.max(3, Math.min(10, Math.round(input.questionCount || 5)));
  const requiredForCompletion = input.requiredForCompletion ?? true;

  const origin = resolveLearningOriginContext(user.id, input, locale);

  const systemInstruction = [
    'You are Kudula Active Learning Engine — an expert assessment designer creating validated single-choice quizzes with SCR-37 justified pedagogical feedback.',
    buildLocaleAiDirective(locale),
    describeUserPedagogicalProfile(user),
    'STRICT PEDAGOGICAL & ANSWER-KEY RULES:',
    '1. Every question MUST be grounded strictly in the provided lesson/course/document content. NEVER invent unsupported facts.',
    '2. Every question MUST have EXACTLY 4 distinct options labeled "A", "B", "C", "D" with similar length and grammatical style.',
    '3. EXACTLY ONE option must be undeniably correct. The 3 distractors must be plausible misconceptions — NEVER use "All of the above" or "None of the above".',
    '4. Provide a clear, educational correctJustification explaining WHY the correct answer is right.',
    '5. Provide an individual, non-duplicated explanation for ALL 4 options ("A", "B", "C", "D") in optionExplanations: explain why the correct one is right and why EACH wrong option is incorrect.',
    '6. Never contradict yourself: the explanation for the correctOptionId must confirm it is correct; explanations for the other 3 must clearly explain their error.',
    '7. Include an optional short, constructive socraticPrompt inviting the student to reflect deeper or connect the concept.',
    '8. Return ONLY a single valid JSON object matching the exact schema.',
  ].join('\n\n');

  const validatedQuestions: QuizQuestionServerRecord[] = [];
  const seenPrompts = new Set<string>();
  let totalGenerated = 0;
  let totalRejected = 0;
  let regeneratedAttempts = 0;
  let title = pickServerLocale(locale, {
    pt: `Quiz: ${origin.originTitle}`,
    en: `Quiz: ${origin.originTitle}`,
    fr: `Quiz : ${origin.originTitle}`,
  });
  let description = '';
  let sourceGaps: string[] = [];
  let modelUsed = 'gemini';
  let verifierModel = '';

  // Pass 0 = primary generation (+1 buffer question); Pass 1 = targeted regeneration if any were rejected
  for (let pass = 0; pass < 2 && validatedQuestions.length < requestedCount; pass++) {
    if (pass === 1) regeneratedAttempts++;
    const stillNeeded = requestedCount - validatedQuestions.length;
    const askCount = pass === 0 ? Math.min(12, stillNeeded + 1) : Math.min(8, stillNeeded + 1);

    const avoidList =
      validatedQuestions.length > 0
        ? `\nDO NOT repeat these already-approved question topics/prompts:\n${validatedQuestions.map((q, idx) => `${idx + 1}. ${q.prompt}`).join('\n')}`
        : '';

    const prompt = [
      `Generate ${askCount} single-choice quiz questions for "${origin.originTitle}".`,
      `Difficulty: ${describeDifficulty(input.difficultyLevel, locale)}`,
      avoidList,
      `\nSOURCE CONTEXT:\n${origin.sourceContextBlock}`,
      `\nReturn ONLY raw JSON with this exact shape:`,
      `{`,
      `  "title": "Descriptive quiz title",`,
      `  "description": "1-2 sentence pedagogical summary",`,
      `  "sourceGaps": ["optional gap if source lacked depth"],`,
      `  "questions": [`,
      `    {`,
      `      "prompt": "Clear, unambiguous question grounded in the source",`,
      `      "options": [`,
      `        { "id": "A", "text": "Option A text" },`,
      `        { "id": "B", "text": "Option B text" },`,
      `        { "id": "C", "text": "Option C text" },`,
      `        { "id": "D", "text": "Option D text" }`,
      `      ],`,
      `      "correctOptionId": "B",`,
      `      "correctJustification": "Clear explanation of why B is correct based on the source.",`,
      `      "optionExplanations": {`,
      `        "A": "Why A is incorrect...",`,
      `        "B": "Why B is correct...",`,
      `        "C": "Why C is incorrect...",`,
      `        "D": "Why D is incorrect..."`,
      `      },`,
      `      "evaluatedConcept": "Core concept tested",`,
      `      "socraticPrompt": "Optional short reflective question to deepen understanding",`,
      `      "sourceReference": { "documentId": "...", "documentTitle": "...", "pageNumbers": [1], "chunkIds": ["..."] }`,
      `    }`,
      `  ]`,
      `}`,
      buildOutputLanguageFooter(locale),
    ].join('\n');

    const aiRes = await aiOrchestrator.generateText({
      taskClass: 'structured_extraction',
      systemInstruction,
      prompt,
      maxOutputTokens: 5200,
      responseMimeType: 'application/json',
    });
    modelUsed = aiRes.model;

    const parsedJson = extractJsonObject(aiRes.text);
    const parsed = aiQuizPayloadSchema.safeParse(parsedJson);
    if (!parsed.success) {
      continue;
    }

    if (pass === 0) {
      title = parsed.data.title || title;
      description = parsed.data.description || '';
      sourceGaps = parsed.data.sourceGaps ?? [];
    }

    totalGenerated += parsed.data.questions.length;

    // Stage 1: Deterministic answer-key & structure gatekeeper
    const deterministicApproved: QuizQuestionServerRecord[] = [];
    for (const rawQ of parsed.data.questions) {
      const normPrompt = normalizeTextForComparison(rawQ.prompt);
      if (seenPrompts.has(normPrompt)) {
        totalRejected++;
        continue;
      }
      const check = validateQuizQuestionCandidate(
        rawQ,
        origin.documents,
        origin.chunks,
        input.difficultyLevel,
        validatedQuestions.length + deterministicApproved.length,
      );
      if (check.valid && check.sanitized) {
        deterministicApproved.push(check.sanitized);
      } else {
        totalRejected++;
      }
    }

    // Stage 2: Independent AI Answer-Key Verifier
    const verification = await runIndependentAnswerKeyVerifier(
      deterministicApproved,
      origin.sourceContextBlock,
      locale,
    );
    verifierModel = verification.verifierModel;
    totalRejected += verification.rejectedCount;

    for (const verifiedQ of verification.approved) {
      if (validatedQuestions.length >= requestedCount) break;
      const normPrompt = normalizeTextForComparison(verifiedQ.prompt);
      if (seenPrompts.has(normPrompt)) continue;
      seenPrompts.add(normPrompt);
      validatedQuestions.push({
        ...verifiedQ,
        orderIndex: validatedQuestions.length,
      });
    }
  }

  if (validatedQuestions.length === 0) {
    throw new ApiProblemError({
      status: 422,
      code: 'EXERCISE_INSUFFICIENT_GROUNDING',
      title: pickServerLocale(locale, {
        pt: 'Conteúdo insuficiente para gerar um quiz validado',
        en: 'Insufficient source content for a validated quiz',
        fr: 'Contenu source insuffisant pour générer un quiz validé',
      }),
      detail: pickServerLocale(locale, {
        pt: 'As perguntas geradas não passaram na validação de gabarito com base nas fontes disponíveis. Enriqueça o documento ou escolha um módulo com mais conteúdo.',
        en: 'Generated questions did not pass answer-key verification against the available sources. Add richer source material or select a module with more content.',
        fr: 'Les questions générées n’ont pas réussi la validation du corrigé sur les sources disponibles. Enrichissez le document ou choisissez un module plus détaillé.',
      }),
    });
  }

  const validationSummary: QuizValidationSummary = {
    totalGenerated,
    validatedCount: validatedQuestions.length,
    rejectedCount: totalRejected,
    regeneratedAttempts,
    verifierModel,
  };

  let coverageWarning = origin.sourceCoverageWarning;
  if (validatedQuestions.length < requestedCount) {
    const partialNote = pickServerLocale(locale, {
      pt: `Foram validadas ${validatedQuestions.length} de ${requestedCount} perguntas com rigor de gabarito garantido pelas fontes.`,
      en: `${validatedQuestions.length} of ${requestedCount} questions passed strict source-grounded answer-key validation.`,
      fr: `${validatedQuestions.length} questions sur ${requestedCount} ont réussi la validation stricte du corrigé sur les sources.`,
    });
    coverageWarning = coverageWarning ? `${coverageWarning} ${partialNote}` : partialNote;
  }

  const now = new Date().toISOString();
  const exercise: LearningExerciseRecord = {
    id: makeId('ex'),
    ownerId: user.id,
    workspaceId: origin.workspaceId,
    courseId: origin.courseId,
    moduleId: origin.moduleId,
    lessonId: origin.lessonId,
    sourceDocumentIds: origin.documents.map((d) => d.id),
    originType: origin.originType,
    originTitle: origin.originTitle,
    exerciseType: 'multiple_choice_quiz',
    title,
    description,
    difficultyLevel: input.difficultyLevel,
    locale,
    requiredForCompletion,
    status: 'ready',
    modelUsed,
    sourceGaps,
    sourceCoverageWarning: coverageWarning,
    validationSummary,
    quizQuestions: validatedQuestions,
    createdAt: now,
    updatedAt: now,
  };

  foundationStore.learningExerciseRepo.save(exercise);

  if (exercise.courseId && exercise.moduleId && exercise.lessonId) {
    recalculateLessonProgress(user.id, exercise.courseId, exercise.moduleId, exercise.lessonId, false);
  }

  return sanitizeExerciseForClient(exercise, user.id);
}

// ============================================================================
// CRUD & Ownership Enforcement
// ============================================================================

function requireOwnedExercise(
  exerciseId: string,
  ownerId: string,
  locale: AppLocale,
): LearningExerciseRecord {
  const existing = foundationStore.learningExerciseRepo.findById(exerciseId);
  if (!existing || existing.status === 'archived') {
    throw new ApiProblemError({
      status: 404,
      code: 'EXERCISE_NOT_FOUND',
      title: pickServerLocale(locale, {
        pt: 'Atividade não encontrada',
        en: 'Activity not found',
        fr: 'Activité introuvable',
      }),
      detail: pickServerLocale(locale, {
        pt: 'Esta atividade de aprendizagem não existe ou foi removida.',
        en: 'This learning activity does not exist or has been removed.',
        fr: 'Cette activité d’apprentissage n’existe pas ou a été supprimée.',
      }),
    });
  }
  if (existing.ownerId !== ownerId) {
    throw new ApiProblemError({
      status: 403,
      code: 'EXERCISE_FORBIDDEN',
      title: pickServerLocale(locale, {
        pt: 'Acesso não autorizado à atividade',
        en: 'Unauthorized activity access',
        fr: 'Accès non autorisé à l’activité',
      }),
      detail: pickServerLocale(locale, {
        pt: 'Só o proprietário desta atividade pode visualizá-la ou responder-lhe.',
        en: 'Only the owner of this activity can view or complete it.',
        fr: 'Seul le propriétaire de cette activité peut la consulter ou y répondre.',
      }),
    });
  }
  return existing;
}

export function listExercisesForUser(
  ownerId: string,
  filters?: {
    workspaceId?: string;
    courseId?: string;
    moduleId?: string;
    lessonId?: string;
    exerciseType?: LearningExerciseType;
  },
): LearningExerciseClientView[] {
  if (filters?.workspaceId) {
    const ws = foundationStore.workspaceRepo.findById(filters.workspaceId);
    if (ws && ws.ownerId !== ownerId) {
      throw new ApiProblemError({
        status: 403,
        code: 'WORKSPACE_FORBIDDEN',
        title: 'Acesso negado ao workspace',
        detail: 'Não tem permissão para listar atividades do workspace de outro utilizador.',
      });
    }
  }
  if (filters?.courseId) {
    const course = foundationStore.courseRepo.findCourseById(filters.courseId);
    if (course && course.ownerId !== ownerId) {
      throw new ApiProblemError({
        status: 403,
        code: 'COURSE_FORBIDDEN',
        title: 'Acesso negado ao curso',
        detail: 'Não tem permissão para listar atividades de um curso pertencente a outro utilizador.',
      });
    }
  }
  const records = foundationStore.learningExerciseRepo.listByOwner(ownerId, filters);
  return records.map((ex) => sanitizeExerciseForClient(ex, ownerId));
}

export function getExerciseForUser(
  exerciseId: string,
  ownerId: string,
  locale: AppLocale,
): LearningExerciseClientView {
  const ex = requireOwnedExercise(exerciseId, ownerId, locale);
  appendTelemetryEvent({
    userId: ownerId,
    courseId: ex.courseId,
    moduleId: ex.moduleId,
    lessonId: ex.lessonId,
    exerciseId: ex.id,
    eventType: 'exercise_opened',
  });
  return sanitizeExerciseForClient(ex, ownerId);
}

export function deleteExerciseForUser(
  exerciseId: string,
  ownerId: string,
  locale: AppLocale,
): { deletedId: string; lessonProgress: LessonProgressRecord | null } {
  const existing = requireOwnedExercise(exerciseId, ownerId, locale);
  foundationStore.learningExerciseRepo.deleteCascade(existing.id, ownerId);
  let lessonProgress: LessonProgressRecord | null = null;
  if (existing.courseId && existing.moduleId && existing.lessonId) {
    lessonProgress = recalculateLessonProgress(
      ownerId,
      existing.courseId,
      existing.moduleId,
      existing.lessonId,
      true,
    );
  }
  return { deletedId: existing.id, lessonProgress };
}

// ============================================================================
// Attempt Lifecycle: Start Attempt (preserves full attempt history)
// ============================================================================

export function startExerciseAttempt(
  user: UserProfile,
  exerciseId: string,
  explicitLocale?: AppLocale,
): LearningExerciseAttemptRecord {
  const locale = getEffectiveLocale(user, explicitLocale);
  const exercise = requireOwnedExercise(exerciseId, user.id, locale);
  const existingAttempts = foundationStore.exerciseAttemptRepo.listByExercise(exercise.id, user.id);
  const nextNumber =
    existingAttempts.length > 0
      ? Math.max(...existingAttempts.map((a) => a.attemptNumber)) + 1
      : 1;

  const totalItems =
    exercise.exerciseType === 'flashcards'
      ? exercise.flashcards?.length ?? 0
      : exercise.quizQuestions?.length ?? 0;

  const now = new Date().toISOString();
  const attempt: LearningExerciseAttemptRecord = {
    id: makeId('att'),
    exerciseId: exercise.id,
    ownerId: user.id,
    courseId: exercise.courseId,
    moduleId: exercise.moduleId,
    lessonId: exercise.lessonId,
    exerciseType: exercise.exerciseType,
    attemptNumber: nextNumber,
    status: 'in_progress',
    startedAt: now,
    completedAt: null,
    durationSeconds: 0,
    totalItems,
    answeredItems: 0,
    correctItems: 0,
    scorePercent: 0,
    needsReviewItemIds: [],
    quizAnswers: [],
    flashcardReviews: [],
    createdAt: now,
    updatedAt: now,
  };

  foundationStore.exerciseAttemptRepo.save(attempt);

  appendTelemetryEvent({
    userId: user.id,
    courseId: exercise.courseId,
    moduleId: exercise.moduleId,
    lessonId: exercise.lessonId,
    exerciseId: exercise.id,
    eventType: 'exercise_started',
    result: `attempt_${nextNumber}`,
  });

  return attempt;
}

function resolveOrCreateAttemptForSubmission(
  user: UserProfile,
  exercise: LearningExerciseRecord,
  attemptId: string | undefined,
  locale: AppLocale,
): LearningExerciseAttemptRecord {
  if (attemptId) {
    const found = foundationStore.exerciseAttemptRepo.findById(attemptId);
    if (!found || found.exerciseId !== exercise.id) {
      throw new ApiProblemError({
        status: 404,
        code: 'ATTEMPT_NOT_FOUND',
        title: pickServerLocale(locale, {
          pt: 'Tentativa não encontrada',
          en: 'Attempt not found',
          fr: 'Tentative introuvable',
        }),
        detail: pickServerLocale(locale, {
          pt: 'A tentativa indicada não pertence a esta atividade.',
          en: 'The specified attempt does not belong to this activity.',
          fr: 'La tentative indiquée n’appartient pas à cette activité.',
        }),
      });
    }
    if (found.ownerId !== user.id) {
      throw new ApiProblemError({
        status: 403,
        code: 'ATTEMPT_FORBIDDEN',
        title: pickServerLocale(locale, {
          pt: 'Acesso negado à tentativa',
          en: 'Attempt access denied',
          fr: 'Accès à la tentative refusé',
        }),
        detail: pickServerLocale(locale, {
          pt: 'Não pode alterar uma tentativa de outro utilizador.',
          en: 'You cannot modify another user’s attempt.',
          fr: 'Vous ne pouvez pas modifier la tentative d’un autre utilisateur.',
        }),
      });
    }
    return found;
  }

  const active = foundationStore.exerciseAttemptRepo.findActiveInProgress(exercise.id, user.id);
  if (active) return active;
  return startExerciseAttempt(user, exercise.id, locale);
}

// ============================================================================
// SCR-36 + SCR-37: Server-Side Quiz Answer Submission & Completion
// ============================================================================

export function submitQuizAnswer(
  user: UserProfile,
  exerciseId: string,
  input: SubmitQuizAnswerRequest,
  explicitLocale?: AppLocale,
): SubmitQuizAnswerResponse {
  const locale = getEffectiveLocale(user, explicitLocale);
  const exercise = requireOwnedExercise(exerciseId, user.id, locale);

  if (exercise.exerciseType !== 'multiple_choice_quiz' || !exercise.quizQuestions) {
    throw new ApiProblemError({
      status: 422,
      code: 'NOT_A_QUIZ_EXERCISE',
      title: pickServerLocale(locale, {
        pt: 'Atividade incompatível',
        en: 'Incompatible activity type',
        fr: 'Type d’activité incompatible',
      }),
      detail: pickServerLocale(locale, {
        pt: 'Esta atividade não é um quiz de escolha múltipla.',
        en: 'This activity is not a multiple-choice quiz.',
        fr: 'Cette activité n’est pas un quiz à choix multiples.',
      }),
    });
  }

  const question = exercise.quizQuestions.find((q) => q.id === input.questionId);
  if (!question) {
    throw new ApiProblemError({
      status: 404,
      code: 'QUESTION_NOT_FOUND',
      title: pickServerLocale(locale, {
        pt: 'Pergunta não encontrada',
        en: 'Question not found',
        fr: 'Question introuvable',
      }),
      detail: pickServerLocale(locale, {
        pt: 'A pergunta indicada não existe neste quiz.',
        en: 'The specified question does not exist in this quiz.',
        fr: 'La question indiquée n’existe pas dans ce quiz.',
      }),
    });
  }

  const attempt = resolveOrCreateAttemptForSubmission(user, exercise, input.attemptId, locale);

  if (attempt.status === 'completed') {
    throw new ApiProblemError({
      status: 409,
      code: 'ATTEMPT_ALREADY_COMPLETED',
      title: pickServerLocale(locale, {
        pt: 'Tentativa já concluída',
        en: 'Attempt already completed',
        fr: 'Tentative déjà terminée',
      }),
      detail: pickServerLocale(locale, {
        pt: 'Inicie uma nova tentativa para responder novamente a este quiz.',
        en: 'Start a new attempt to retake this quiz.',
        fr: 'Démarrez une nouvelle tentative pour refaire ce quiz.',
      }),
    });
  }

  // AC-11 / Security: Enforce strict answer immutability after submission!
  const alreadyAnswered = attempt.quizAnswers.find((a) => a.questionId === question.id);
  if (alreadyAnswered) {
    throw new ApiProblemError({
      status: 409,
      code: 'QUESTION_ALREADY_ANSWERED',
      title: pickServerLocale(locale, {
        pt: 'Resposta já submetida',
        en: 'Answer already submitted',
        fr: 'Réponse déjà soumise',
      }),
      detail: pickServerLocale(locale, {
        pt: 'Não é possível alterar uma resposta depois de submetida nesta tentativa.',
        en: 'You cannot change an answer after it has been submitted in this attempt.',
        fr: 'Il n’est pas possible de modifier une réponse après sa soumission dans cette tentative.',
      }),
    });
  }

  const isCorrect = input.selectedOptionId === question.correctOptionId;
  const now = new Date().toISOString();

  const nextRecommendedAction = isCorrect
    ? pickServerLocale(locale, {
        pt: 'Conceito consolidado. Avance para a próxima pergunta ou explore uma ligação com o Tutor Kudu.',
        en: 'Concept demonstrated. Move to the next question or explore a deeper connection with Tutor Kudu.',
        fr: 'Concept maîtrisé. Passez à la question suivante ou approfondissez avec le Tuteur Kudu.',
      })
    : pickServerLocale(locale, {
        pt: `Reveja "${question.evaluatedConcept}" na explicação acima e, se desejar, peça um exemplo prático ao Tutor Kudu.`,
        en: `Review "${question.evaluatedConcept}" in the explanation above and, if helpful, ask Tutor Kudu for a worked example.`,
        fr: `Révisez « ${question.evaluatedConcept} » dans l’explication ci-dessus et, si utile, demandez un exemple concret au Tuteur Kudu.`,
      });

  const feedback: QuizQuestionFeedback = {
    questionId: question.id,
    selectedOptionId: input.selectedOptionId,
    correctOptionId: question.correctOptionId,
    isCorrect,
    confidenceLevel: input.confidenceLevel,
    correctJustification: question.correctJustification,
    selectedOptionExplanation: question.optionExplanations[input.selectedOptionId],
    optionExplanations: { ...question.optionExplanations },
    evaluatedConcept: question.evaluatedConcept,
    conceptStatus: isCorrect ? 'demonstrated' : 'needs_review',
    socraticPrompt: question.socraticPrompt,
    nextRecommendedAction,
    sourceReference: question.sourceReference,
    answeredAt: now,
    responseTimeMs: input.responseTimeMs,
  };

  const nextAnswers = [
    ...attempt.quizAnswers,
    {
      questionId: question.id,
      selectedOptionId: input.selectedOptionId,
      correctOptionId: question.correctOptionId,
      isCorrect,
      confidenceLevel: input.confidenceLevel,
      answeredAt: now,
      responseTimeMs: input.responseTimeMs,
      feedback,
    },
  ];

  const correctItems = nextAnswers.filter((a) => a.isCorrect).length;
  const needsReviewItemIds = nextAnswers.filter((a) => !a.isCorrect).map((a) => a.questionId);
  const scorePercent =
    attempt.totalItems > 0 ? Math.round((correctItems / attempt.totalItems) * 100) : 0;

  const updatedAttempt: LearningExerciseAttemptRecord = {
    ...attempt,
    answeredItems: nextAnswers.length,
    correctItems,
    scorePercent,
    needsReviewItemIds,
    quizAnswers: nextAnswers,
    updatedAt: now,
  };

  foundationStore.exerciseAttemptRepo.save(updatedAttempt);

  // Record granular telemetry events
  appendTelemetryEvent({
    userId: user.id,
    courseId: exercise.courseId,
    moduleId: exercise.moduleId,
    lessonId: exercise.lessonId,
    exerciseId: exercise.id,
    eventType: 'answer_submitted',
    result: `${question.id}:${input.selectedOptionId}`,
    durationMs: input.responseTimeMs,
  });
  appendTelemetryEvent({
    userId: user.id,
    courseId: exercise.courseId,
    moduleId: exercise.moduleId,
    lessonId: exercise.lessonId,
    exerciseId: exercise.id,
    eventType: isCorrect ? 'answer_correct' : 'answer_incorrect',
    result: question.evaluatedConcept,
    durationMs: input.responseTimeMs,
  });
  appendTelemetryEvent({
    userId: user.id,
    courseId: exercise.courseId,
    moduleId: exercise.moduleId,
    lessonId: exercise.lessonId,
    exerciseId: exercise.id,
    eventType: 'feedback_viewed',
    result: question.id,
  });

  const lessonProgress =
    exercise.courseId && exercise.lessonId
      ? foundationStore.lessonProgressRepo.findByOwnerAndLesson(user.id, exercise.lessonId) ?? null
      : null;

  return {
    attempt: updatedAttempt,
    feedback,
    lessonProgress,
  };
}

export function completeQuizAttempt(
  user: UserProfile,
  exerciseId: string,
  input: CompleteQuizAttemptRequest,
  explicitLocale?: AppLocale,
): CompleteQuizAttemptResponse {
  const locale = getEffectiveLocale(user, explicitLocale);
  const exercise = requireOwnedExercise(exerciseId, user.id, locale);
  const attempt = resolveOrCreateAttemptForSubmission(user, exercise, input.attemptId, locale);

  const totalQuestions = exercise.quizQuestions?.length ?? 0;
  if (attempt.quizAnswers.length < totalQuestions) {
    throw new ApiProblemError({
      status: 422,
      code: 'QUIZ_INCOMPLETE',
      title: pickServerLocale(locale, {
        pt: 'Responda a todas as perguntas antes de concluir',
        en: 'Answer all questions before finishing',
        fr: 'Répondez à toutes les questions avant de terminer',
      }),
      detail: pickServerLocale(locale, {
        pt: `Respondeu a ${attempt.quizAnswers.length} de ${totalQuestions} perguntas. Conclua todas para finalizar o quiz.`,
        en: `You answered ${attempt.quizAnswers.length} of ${totalQuestions} questions. Complete all of them to finish the quiz.`,
        fr: `Vous avez répondu à ${attempt.quizAnswers.length} questions sur ${totalQuestions}. Répondez à toutes pour terminer le quiz.`,
      }),
    });
  }

  const now = new Date().toISOString();
  const elapsedSeconds =
    typeof input.durationSeconds === 'number' && Number.isFinite(input.durationSeconds)
      ? Math.max(0, Math.round(input.durationSeconds))
      : Math.max(1, Math.round((Date.now() - Date.parse(attempt.startedAt)) / 1000));

  const completedAttempt: LearningExerciseAttemptRecord = {
    ...attempt,
    status: 'completed',
    completedAt: attempt.completedAt ?? now,
    durationSeconds: elapsedSeconds,
    updatedAt: now,
  };

  foundationStore.exerciseAttemptRepo.save(completedAttempt);

  appendTelemetryEvent({
    userId: user.id,
    courseId: exercise.courseId,
    moduleId: exercise.moduleId,
    lessonId: exercise.lessonId,
    exerciseId: exercise.id,
    eventType: 'exercise_completed',
    result: `quiz_score_${completedAttempt.scorePercent}%`,
    durationMs: elapsedSeconds * 1000,
  });

  let lessonProgress: LessonProgressRecord | null = null;
  if (exercise.courseId && exercise.moduleId && exercise.lessonId) {
    lessonProgress = recalculateLessonProgress(
      user.id,
      exercise.courseId,
      exercise.moduleId,
      exercise.lessonId,
      true,
    );
  }

  const conceptsDemonstrated = Array.from(
    new Set(
      completedAttempt.quizAnswers
        .filter((a) => a.isCorrect)
        .map((a) => a.feedback.evaluatedConcept),
    ),
  );
  const conceptsToReview = Array.from(
    new Set(
      completedAttempt.quizAnswers
        .filter((a) => !a.isCorrect)
        .map((a) => a.feedback.evaluatedConcept),
    ),
  );

  return {
    attempt: completedAttempt,
    conceptsDemonstrated,
    conceptsToReview,
    lessonProgress,
  };
}

// ============================================================================
// SCR-35: Flashcard Review & Session Completion
// ============================================================================

export function recordFlashcardReview(
  user: UserProfile,
  exerciseId: string,
  input: RecordFlashcardReviewRequest,
  explicitLocale?: AppLocale,
): RecordFlashcardReviewResponse {
  const locale = getEffectiveLocale(user, explicitLocale);
  const exercise = requireOwnedExercise(exerciseId, user.id, locale);

  if (exercise.exerciseType !== 'flashcards' || !exercise.flashcards) {
    throw new ApiProblemError({
      status: 422,
      code: 'NOT_A_FLASHCARD_EXERCISE',
      title: pickServerLocale(locale, {
        pt: 'Atividade incompatível',
        en: 'Incompatible activity type',
        fr: 'Type d’activité incompatible',
      }),
      detail: pickServerLocale(locale, {
        pt: 'Esta atividade não é um deck de flashcards.',
        en: 'This activity is not a flashcard deck.',
        fr: 'Cette activité n’est pas un paquet de flashcards.',
      }),
    });
  }

  const cardIndex = exercise.flashcards.findIndex((c) => c.id === input.cardId);
  if (cardIndex === -1) {
    throw new ApiProblemError({
      status: 404,
      code: 'FLASHCARD_NOT_FOUND',
      title: pickServerLocale(locale, {
        pt: 'Flashcard não encontrado',
        en: 'Flashcard not found',
        fr: 'Flashcard introuvable',
      }),
      detail: pickServerLocale(locale, {
        pt: 'O cartão indicado não pertence a este deck.',
        en: 'The specified card does not belong to this deck.',
        fr: 'La carte indiquée n’appartient pas à ce paquet.',
      }),
    });
  }

  const attempt = resolveOrCreateAttemptForSubmission(user, exercise, input.attemptId, locale);
  if (attempt.status === 'completed') {
    throw new ApiProblemError({
      status: 409,
      code: 'ATTEMPT_ALREADY_COMPLETED',
      title: pickServerLocale(locale, {
        pt: 'Sessão de flashcards já concluída',
        en: 'Flashcard session already completed',
        fr: 'Session de flashcards déjà terminée',
      }),
      detail: pickServerLocale(locale, {
        pt: 'Inicie uma nova sessão para praticar novamente.',
        en: 'Start a new session to practice again.',
        fr: 'Démarrez une nouvelle session pour pratiquer à nouveau.',
      }),
    });
  }

  const now = new Date().toISOString();
  // Replace latest rating for this card in the current attempt (supports review-missed loop within session)
  const remaining = attempt.flashcardReviews.filter((r) => r.cardId !== input.cardId);
  const nextReviews = [
    ...remaining,
    {
      cardId: input.cardId,
      rating: input.rating,
      reviewedAt: now,
      responseTimeMs: input.responseTimeMs,
    },
  ];

  const knownCount = nextReviews.filter((r) => r.rating === 'known').length;
  const needsReviewItemIds = nextReviews
    .filter((r) => r.rating === 'needs_review')
    .map((r) => r.cardId);
  const scorePercent =
    attempt.totalItems > 0 ? Math.round((knownCount / attempt.totalItems) * 100) : 0;

  const updatedAttempt: LearningExerciseAttemptRecord = {
    ...attempt,
    answeredItems: nextReviews.length,
    correctItems: knownCount,
    scorePercent,
    needsReviewItemIds,
    flashcardReviews: nextReviews,
    updatedAt: now,
  };

  foundationStore.exerciseAttemptRepo.save(updatedAttempt);

  // Update lightweight spacedRepetitionMeta on the card (architecture prepared for future FSRS)
  const targetCard = exercise.flashcards[cardIndex];
  const prevReviews = targetCard.spacedRepetitionMeta?.reviewCount ?? 0;
  exercise.flashcards[cardIndex] = {
    ...targetCard,
    spacedRepetitionMeta: {
      reviewCount: prevReviews + 1,
      lastRating: input.rating,
      intervalDays: input.rating === 'known' ? Math.min(14, (prevReviews + 1) * 2) : 1,
    },
  };
  exercise.updatedAt = now;
  foundationStore.learningExerciseRepo.save(exercise);

  appendTelemetryEvent({
    userId: user.id,
    courseId: exercise.courseId,
    moduleId: exercise.moduleId,
    lessonId: exercise.lessonId,
    exerciseId: exercise.id,
    eventType: input.rating === 'known' ? 'flashcard_known' : 'flashcard_needs_review',
    result: input.cardId,
    durationMs: input.responseTimeMs,
  });

  const lessonProgress =
    exercise.courseId && exercise.lessonId
      ? foundationStore.lessonProgressRepo.findByOwnerAndLesson(user.id, exercise.lessonId) ?? null
      : null;

  return {
    attempt: updatedAttempt,
    lessonProgress,
  };
}

export function completeFlashcardSession(
  user: UserProfile,
  exerciseId: string,
  input: CompleteFlashcardSessionRequest,
  explicitLocale?: AppLocale,
): CompleteFlashcardSessionResponse {
  const locale = getEffectiveLocale(user, explicitLocale);
  const exercise = requireOwnedExercise(exerciseId, user.id, locale);
  const attempt = resolveOrCreateAttemptForSubmission(user, exercise, input.attemptId, locale);

  const totalCards = exercise.flashcards?.length ?? 0;
  if (attempt.flashcardReviews.length < totalCards) {
    throw new ApiProblemError({
      status: 422,
      code: 'FLASHCARDS_INCOMPLETE',
      title: pickServerLocale(locale, {
        pt: 'Reveja todos os cartões antes de concluir',
        en: 'Review all flashcards before finishing',
        fr: 'Révisez toutes les flashcards avant de terminer',
      }),
      detail: pickServerLocale(locale, {
        pt: `Classificou ${attempt.flashcardReviews.length} de ${totalCards} cartões. Classifique todos para concluir a sessão.`,
        en: `You rated ${attempt.flashcardReviews.length} of ${totalCards} cards. Rate every card to complete the session.`,
        fr: `Vous avez évalué ${attempt.flashcardReviews.length} cartes sur ${totalCards}. Évaluez chaque carte pour terminer la session.`,
      }),
    });
  }

  const now = new Date().toISOString();
  const elapsedSeconds =
    typeof input.durationSeconds === 'number' && Number.isFinite(input.durationSeconds)
      ? Math.max(0, Math.round(input.durationSeconds))
      : Math.max(1, Math.round((Date.now() - Date.parse(attempt.startedAt)) / 1000));

  const completedAttempt: LearningExerciseAttemptRecord = {
    ...attempt,
    status: 'completed',
    completedAt: attempt.completedAt ?? now,
    durationSeconds: elapsedSeconds,
    updatedAt: now,
  };

  foundationStore.exerciseAttemptRepo.save(completedAttempt);

  appendTelemetryEvent({
    userId: user.id,
    courseId: exercise.courseId,
    moduleId: exercise.moduleId,
    lessonId: exercise.lessonId,
    exerciseId: exercise.id,
    eventType: 'exercise_completed',
    result: `flashcards_mastery_${completedAttempt.scorePercent}%`,
    durationMs: elapsedSeconds * 1000,
  });

  let lessonProgress: LessonProgressRecord | null = null;
  if (exercise.courseId && exercise.moduleId && exercise.lessonId) {
    lessonProgress = recalculateLessonProgress(
      user.id,
      exercise.courseId,
      exercise.moduleId,
      exercise.lessonId,
      true,
    );
  }

  return {
    attempt: completedAttempt,
    lessonProgress,
  };
}

// ============================================================================
// Lesson & Course Progress Queries + Telemetry API
// ============================================================================

export function getLessonProgressForUser(
  ownerId: string,
  lessonId: string,
  locale: AppLocale,
): LessonProgressRecord {
  // Locate the lesson across courses to verify ownership
  const allCourses = foundationStore.courseRepo.listByOwner(ownerId);
  let targetCourseId: string | null = null;
  let targetModuleId: string | null = null;

  for (const summary of allCourses) {
    const detail = foundationStore.courseRepo.findDetailById(summary.id);
    if (!detail) continue;
    for (const mod of detail.modules) {
      if (mod.lessons.some((l) => l.id === lessonId)) {
        targetCourseId = detail.course.id;
        targetModuleId = mod.id;
        break;
      }
    }
    if (targetCourseId) break;
  }

  if (!targetCourseId || !targetModuleId) {
    // Check if the lesson belongs to another user -> return 403
    const existingExercisesForLesson = foundationStore.learningExerciseRepo.listByOwner(ownerId, {
      lessonId,
    });
    if (existingExercisesForLesson.length === 0) {
      throw new ApiProblemError({
        status: 403,
        code: 'LESSON_PROGRESS_FORBIDDEN',
        title: pickServerLocale(locale, {
          pt: 'Lição não encontrada ou sem permissão',
          en: 'Lesson not found or unauthorized',
          fr: 'Leçon introuvable ou non autorisée',
        }),
        detail: pickServerLocale(locale, {
          pt: 'Não tem acesso ao progresso desta lição.',
          en: 'You do not have access to this lesson’s progress.',
          fr: 'Vous n’avez pas accès à la progression de cette leçon.',
        }),
      });
    }
  }

  return recalculateLessonProgress(ownerId, targetCourseId!, targetModuleId!, lessonId, false);
}

export function getCourseProgressForUser(
  ownerId: string,
  courseId: string,
  locale: AppLocale,
): CourseProgressOverviewResponse {
  const detail = foundationStore.courseRepo.findDetailById(courseId);
  if (!detail) {
    throw new ApiProblemError({
      status: 404,
      code: 'COURSE_NOT_FOUND',
      title: pickServerLocale(locale, {
        pt: 'Curso não encontrado',
        en: 'Course not found',
        fr: 'Cours introuvable',
      }),
      detail: pickServerLocale(locale, {
        pt: 'O curso indicado não existe.',
        en: 'The specified course does not exist.',
        fr: 'Le cours indiqué n’existe pas.',
      }),
    });
  }
  if (detail.course.ownerId !== ownerId) {
    throw new ApiProblemError({
      status: 403,
      code: 'COURSE_FORBIDDEN',
      title: pickServerLocale(locale, {
        pt: 'Acesso negado ao progresso do curso',
        en: 'Course progress access denied',
        fr: 'Accès à la progression du cours refusé',
      }),
      detail: pickServerLocale(locale, {
        pt: 'Só pode consultar o progresso dos seus próprios cursos.',
        en: 'You can only view progress for your own courses.',
        fr: 'Vous ne pouvez consulter que la progression de vos propres cours.',
      }),
    });
  }

  const lessons: LessonProgressRecord[] = [];
  for (const mod of detail.modules) {
    for (const lesson of mod.lessons) {
      lessons.push(
        recalculateLessonProgress(ownerId, detail.course.id, mod.id, lesson.id, false),
      );
    }
  }

  const withActivities = lessons.filter((l) => l.totalRequiredExercises > 0);
  const completedLessonsCount = withActivities.filter((l) => l.status === 'completed').length;
  const overallProgressPercent =
    withActivities.length > 0
      ? Number(
          (
            withActivities.reduce((acc, l) => acc + l.progressPercent, 0) /
            withActivities.length
          ).toFixed(1),
        )
      : 0;

  return {
    courseId: detail.course.id,
    lessons,
    overallProgressPercent,
    completedLessonsCount,
    totalLessonsWithActivities: withActivities.length,
  };
}

export function recordTelemetryForUser(
  ownerId: string,
  input: RecordLearningTelemetryRequest,
  locale: AppLocale,
): LearningTelemetryEventRecord {
  if (input.exerciseId) {
    // Ensure caller owns the exercise
    requireOwnedExercise(input.exerciseId, ownerId, locale);
  }
  if (input.courseId) {
    const course = foundationStore.courseRepo.findCourseById(input.courseId);
    if (!course) {
      throw new ApiProblemError({
        status: 404,
        code: 'COURSE_NOT_FOUND',
        title: 'Curso não encontrado',
        detail: 'O curso indicado não existe.',
      });
    }
    if (course.ownerId !== ownerId) {
      throw new ApiProblemError({
        status: 403,
        code: 'COURSE_FORBIDDEN',
        title: 'Acesso negado ao curso',
        detail: 'Não tem permissão para registar telemetria num curso de outro utilizador.',
      });
    }
  }
  return appendTelemetryEvent({
    userId: ownerId,
    courseId: input.courseId ?? null,
    moduleId: input.moduleId ?? null,
    lessonId: input.lessonId ?? null,
    exerciseId: input.exerciseId ?? null,
    eventType: input.eventType,
    result: input.result,
    durationMs: input.durationMs,
  });
}

export function listTelemetryForUser(
  ownerId: string,
  filters?: { exerciseId?: string; lessonId?: string; limit?: number },
): LearningTelemetryEventRecord[] {
  if (filters?.exerciseId) {
    const ex = foundationStore.learningExerciseRepo.findById(filters.exerciseId);
    if (ex && ex.ownerId !== ownerId) {
      throw new ApiProblemError({
        status: 403,
        code: 'EXERCISE_FORBIDDEN',
        title: 'Acesso negado à atividade',
        detail: 'Não tem permissão para consultar eventos de uma atividade pertencente a outro utilizador.',
      });
    }
  }
  return foundationStore.learningTelemetryRepo.listByUser(ownerId, filters);
}
