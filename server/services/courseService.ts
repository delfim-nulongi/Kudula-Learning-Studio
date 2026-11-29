/**
 * Kudula Sprint S9 — SCR-24 Courses / AI Course Builder Service
 *
 * Reuses Kudula's existing AI orchestration layer (aiOrchestrator + localePrompt.ts),
 * Smart Library chunking/grounding pipeline (chunkDocument + extractJsonObject),
 * and normalized 3-table transactional persistence (courses, course_modules, course_lessons).
 */
import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  AppLocale,
  CourseAudienceProfile,
  CourseDetail,
  CourseDifficultyLevel,
  CourseLessonRecord,
  CourseModuleRecord,
  CourseRecord,
  CourseSourceReference,
  CourseStatus,
  CourseSummary,
  DocumentChunk,
  GenerateCourseRequest,
  GenerateCourseResponse,
  LibraryDocument,
  SaveCoursePayload,
  SuggestCourseObjectivesRequest,
  SuggestCourseObjectivesResponse,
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

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
}

function getEffectiveLocale(user: UserProfile, explicitLocale?: string | null): AppLocale {
  return normalizeAppLocale(explicitLocale || user.preferences?.locale || 'pt-AO');
}

function describeAudience(audience: CourseAudienceProfile, locale: AppLocale): string {
  const map: Record<CourseAudienceProfile, { pt: string; en: string; fr: string }> = {
    general_education: {
      pt: 'Estudante do Ensino Geral (linguagem clara, progressiva e estruturada)',
      en: 'General Education student (clear, progressive, scaffolded language)',
      fr: 'Élève de l’enseignement général (langage clair, progressif et structuré)',
    },
    university: {
      pt: 'Estudante Universitário (rigor académico, terminologia precisa e análise crítica)',
      en: 'University student (academic rigor, precise terminology, critical analysis)',
      fr: 'Étudiant universitaire (rigueur académique, terminologie précise et analyse critique)',
    },
    professional: {
      pt: 'Profissional / Executivo (aplicação prática, normas, decisão e casos reais)',
      en: 'Professional / Executive (practical application, compliance, decision-making, real cases)',
      fr: 'Professionnel / Cadre (application pratique, conformité, prise de décision et cas réels)',
    },
    autodidact: {
      pt: 'Autodidata (progressão autónoma, síntese clara e exercícios aplicáveis)',
      en: 'Self-learner (autonomous progression, clear synthesis, practical exercises)',
      fr: 'Autodidacte (progression autonome, synthèse claire et exercices applicables)',
    },
  };
  return pickServerLocale(locale, map[audience]);
}

function describeDifficulty(level: CourseDifficultyLevel, locale: AppLocale): string {
  const map: Record<CourseDifficultyLevel, { pt: string; en: string; fr: string }> = {
    beginner: {
      pt: 'Iniciante (fundamentos, compreensão e vocabulário essencial)',
      en: 'Beginner (fundamentals, comprehension, essential vocabulary)',
      fr: 'Débutant (fondamentaux, compréhension et vocabulaire essentiel)',
    },
    intermediate: {
      pt: 'Intermédio (aplicação, comparação e resolução estruturada de problemas)',
      en: 'Intermediate (application, comparison, structured problem-solving)',
      fr: 'Intermédiaire (application, comparaison et résolution structurée de problèmes)',
    },
    advanced: {
      pt: 'Avançado (análise crítica, avaliação, síntese complexa e casos exigentes)',
      en: 'Advanced (critical analysis, evaluation, complex synthesis, demanding cases)',
      fr: 'Avancé (analyse critique, évaluation, synthèse complexe et cas exigeants)',
    },
  };
  return pickServerLocale(locale, map[level]);
}

/**
 * Validates an optional workspaceId when supplied so a caller can never bind or
 * query a course against another user's workspace (Anti-IDOR).
 */
function assertOwnedOptionalWorkspace(
  userId: string,
  workspaceId: string | null | undefined,
  locale: AppLocale,
): string | null {
  const trimmed = typeof workspaceId === 'string' ? workspaceId.trim() : '';
  if (!trimmed) return null;
  const ws = foundationStore.workspaceRepo.findById(trimmed);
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
        pt: 'Não tem permissão para aceder ou associar recursos a um workspace de outro utilizador.',
        en: 'You do not have permission to access or bind resources to another user’s workspace.',
        fr: 'Vous n’avez pas l’autorisation d’accéder ou d’associer des ressources à l’espace d’un autre utilisateur.',
      }),
    });
  }
  return ws.id;
}

/**
 * Validates that every sourceDocumentId exists, belongs to the requesting user, and is ready.
 * Never allows cross-user document access (AC-12).
 */
function resolveOwnedReadyDocuments(
  userId: string,
  sourceDocumentIds: string[],
  locale: AppLocale,
): LibraryDocument[] {
  const uniqueIds = Array.from(new Set(sourceDocumentIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    throw new ApiProblemError({
      status: 422,
      code: 'COURSE_SOURCES_REQUIRED',
      title: pickServerLocale(locale, {
        pt: 'Seleccione pelo menos um documento-fonte',
        en: 'Select at least one source document',
        fr: 'Sélectionnez au moins un document source',
      }),
      detail: pickServerLocale(locale, {
        pt: 'O AI Course Builder precisa de pelo menos um documento pronto na sua Smart Library para estruturar o curso.',
        en: 'The AI Course Builder requires at least one ready document from your Smart Library to structure the course.',
        fr: 'Le générateur de cours IA nécessite au moins un document prêt dans votre Smart Library pour structurer le cours.',
      }),
    });
  }

  const docs: LibraryDocument[] = [];
  for (const docId of uniqueIds) {
    const doc = foundationStore.documentRepo.findById(docId);
    if (!doc) {
      throw new ApiProblemError({
        status: 404,
        code: 'COURSE_SOURCE_NOT_FOUND',
        title: pickServerLocale(locale, {
          pt: 'Documento-fonte não encontrado',
          en: 'Source document not found',
          fr: 'Document source introuvable',
        }),
        detail: pickServerLocale(locale, {
          pt: `O documento "${docId}" não existe na sua biblioteca.`,
          en: `Document "${docId}" does not exist in your library.`,
          fr: `Le document « ${docId} » n’existe pas dans votre bibliothèque.`,
        }),
      });
    }
    if (doc.ownerId !== userId) {
      throw new ApiProblemError({
        status: 403,
        code: 'COURSE_SOURCE_FORBIDDEN',
        title: pickServerLocale(locale, {
          pt: 'Acesso negado ao documento-fonte',
          en: 'Access denied to source document',
          fr: 'Accès refusé au document source',
        }),
        detail: pickServerLocale(locale, {
          pt: 'Não tem permissão para associar documentos pertencentes a outro utilizador.',
          en: 'You do not have permission to attach documents belonging to another user.',
          fr: 'Vous n’avez pas l’autorisation d’associer des documents appartenant à un autre utilisateur.',
        }),
      });
    }
    if (doc.status !== 'ready') {
      throw new ApiProblemError({
        status: 422,
        code: 'COURSE_SOURCE_NOT_READY',
        title: pickServerLocale(locale, {
          pt: 'Documento ainda em processamento',
          en: 'Document is still processing',
          fr: 'Document encore en cours de traitement',
        }),
        detail: pickServerLocale(locale, {
          pt: `O documento "${doc.title}" ainda não terminou a extracção de texto.`,
          en: `Document "${doc.title}" has not finished text extraction yet.`,
          fr: `Le document « ${doc.title} » n’a pas encore terminé l’extraction de texte.`,
        }),
      });
    }
    docs.push(doc);
  }
  return docs;
}

/**
 * Evenly samples representative chunks across all selected sources so the AI covers the entire arc
 * of every attached document without exceeding context limits.
 */
function sampleCourseSourceChunks(
  documents: LibraryDocument[],
  maxChunksTotal = 16,
): { chunks: DocumentChunk[]; totalWords: number; coverageWarning?: string; localeHint?: string } {
  const chunksByDoc = documents.map((doc) => ({
    doc,
    chunks: chunkDocument(doc),
  }));

  const nonEmpty = chunksByDoc.filter((entry) => entry.chunks.length > 0);
  const perDocQuota = Math.max(2, Math.floor(maxChunksTotal / Math.max(1, nonEmpty.length)));
  const picked: DocumentChunk[] = [];

  for (const { chunks } of nonEmpty) {
    if (chunks.length <= perDocQuota) {
      picked.push(...chunks);
      continue;
    }
    const step = (chunks.length - 1) / Math.max(1, perDocQuota - 1);
    for (let i = 0; i < perDocQuota; i++) {
      picked.push(chunks[Math.round(i * step)]);
    }
  }

  const totalWords = documents.reduce(
    (sum, doc) => sum + Math.max(doc.wordCount || 0, (doc.extractedText || '').split(/\s+/).filter(Boolean).length),
    0,
  );

  return {
    chunks: picked.slice(0, maxChunksTotal),
    totalWords,
  };
}

function buildGroundedSourceContext(documents: LibraryDocument[], chunks: DocumentChunk[]): string {
  const catalog = documents
    .map(
      (doc, idx) =>
        `[DOC ${idx + 1}] id="${doc.id}" | title="${doc.title}" | discipline="${doc.discipline}" | pages=${doc.pageCount || 1} | words=${doc.wordCount || 0}`,
    )
    .join('\n');

  const passages =
    chunks.length > 0
      ? chunks
          .map(
            (chunk) =>
              `--- CHUNK id="${chunk.id}" docId="${chunk.documentId}" docTitle="${chunk.documentTitle}" page=${chunk.pageNumber} section="${chunk.sectionHeading}" ---\n${chunk.text.slice(0, 950)}`,
          )
          .join('\n\n')
      : documents
          .map(
            (doc) =>
              `--- EXCERPT docId="${doc.id}" docTitle="${doc.title}" page=1 ---\n${(doc.extractedText || doc.excerpt || '').slice(0, 1200)}`,
          )
          .join('\n\n');

  return `SELECTED LIBRARY SOURCES:\n${catalog}\n\nGROUNDED PASSAGES:\n${passages}`;
}

/**
 * Sanitizes AI-proposed sourceReferences strictly against the real documents and real page ranges.
 * Guarantees the AI can never fabricate fake document IDs or out-of-range page numbers.
 */
function sanitizeSourceReferences(
  rawRefs: unknown,
  documents: LibraryDocument[],
  chunks: DocumentChunk[],
): CourseSourceReference[] {
  const docById = new Map(documents.map((d) => [d.id, d]));
  const docByTitleLower = new Map(documents.map((d) => [d.title.toLowerCase(), d]));
  const validChunkIds = new Set(chunks.map((c) => c.id));
  const cleaned: CourseSourceReference[] = [];
  const seenDocIds = new Set<string>();

  if (Array.isArray(rawRefs)) {
    for (const item of rawRefs) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawId = typeof obj.documentId === 'string' ? obj.documentId.trim() : '';
      const rawTitle = typeof obj.documentTitle === 'string' ? obj.documentTitle.trim() : '';

      let matched = docById.get(rawId) ?? docByTitleLower.get(rawTitle.toLowerCase());
      if (!matched && rawTitle) {
        matched = documents.find((d) =>
          d.title.toLowerCase().includes(rawTitle.toLowerCase()) ||
          rawTitle.toLowerCase().includes(d.title.toLowerCase()),
        );
      }
      if (!matched || seenDocIds.has(matched.id)) continue;
      seenDocIds.add(matched.id);

      const maxPage = Math.max(1, matched.pageCount || 1);
      const pages = Array.isArray(obj.pageNumbers)
        ? Array.from(
            new Set(
              obj.pageNumbers
                .map((p) => Number(p))
                .filter((p) => Number.isInteger(p) && p >= 1 && p <= maxPage),
            ),
          ).sort((a, b) => a - b)
        : undefined;

      const cIds = Array.isArray(obj.chunkIds)
        ? obj.chunkIds.filter((c): c is string => typeof c === 'string' && validChunkIds.has(c))
        : undefined;

      const note =
        typeof obj.note === 'string' && obj.note.trim().length > 0
          ? obj.note.trim().slice(0, 180)
          : undefined;

      cleaned.push({
        documentId: matched.id,
        documentTitle: matched.title,
        ...(pages && pages.length > 0 ? { pageNumbers: pages } : {}),
        ...(cIds && cIds.length > 0 ? { chunkIds: cIds } : {}),
        ...(note ? { note } : {}),
      });
    }
  }

  return cleaned;
}

// === STRICT ZOD SCHEMAS FOR AI OUTPUT VALIDATION ===

const aiObjectivesSchema = z.object({
  suggestedTitle: z.string().trim().min(2).max(160),
  suggestedDescription: z.string().trim().min(10).max(800),
  suggestedTopic: z.string().trim().min(2).max(140),
  learningObjectives: z.array(z.string().trim().min(6).max(260)).min(2).max(8),
  detectedConcepts: z.array(z.string().trim().min(2).max(100)).max(12).optional().default([]),
  sourceGaps: z.array(z.string().trim().min(4).max(260)).max(8).optional().default([]),
});

const aiSourceRefSchema = z.object({
  documentId: z.string().optional().default(''),
  documentTitle: z.string().optional().default(''),
  pageNumbers: z.array(z.coerce.number()).optional(),
  chunkIds: z.array(z.string()).optional(),
  note: z.string().optional(),
});

const aiLessonSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().min(8).max(700),
  pedagogicalObjective: z.string().trim().min(6).max(320),
  keyConcepts: z.array(z.string().trim().min(2).max(100)).max(8).optional().default([]),
  sourceReferences: z.array(aiSourceRefSchema).optional().default([]),
  practicalActivity: z.string().trim().max(420).optional(),
  estimatedMinutes: z.coerce.number().int().min(5).max(240).optional(),
});

const aiModuleSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().min(8).max(600),
  objectives: z.array(z.string().trim().min(4).max(260)).min(1).max(6).optional().default([]),
  bloomFocus: z.string().trim().max(90).optional(),
  estimatedMinutes: z.coerce.number().int().min(10).max(600).optional(),
  lessons: z.array(aiLessonSchema).min(1).max(10),
});

const aiCurriculumSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(10).max(900),
  topic: z.string().trim().min(2).max(140),
  learningObjectives: z.array(z.string().trim().min(6).max(260)).min(1).max(8),
  sourceGaps: z.array(z.string().trim().min(4).max(260)).max(8).optional().default([]),
  modules: z.array(aiModuleSchema).min(1).max(8),
});

/**
 * Etapa A + B — Analyzes selected Smart Library documents and proposes observable learning objectives,
 * suggested course title/description/topic, key concepts, and any detected source gaps.
 */
export async function suggestCourseObjectives(
  user: UserProfile,
  input: SuggestCourseObjectivesRequest,
  localeOverride?: string | null,
): Promise<SuggestCourseObjectivesResponse> {
  const locale = getEffectiveLocale(user, localeOverride);
  const documents = resolveOwnedReadyDocuments(user.id, input.sourceDocumentIds, locale);
  const { chunks, totalWords } = sampleCourseSourceChunks(documents, 12);

  const audience = input.targetAudience ?? user.profileType ?? 'university';
  const difficulty = input.difficultyLevel ?? 'intermediate';
  const thinSourceWarning =
    totalWords < 120
      ? pickServerLocale(locale, {
          pt: `As fontes seleccionadas contêm pouco texto extraído (${totalWords} palavras). A proposta será limitada ao conteúdo realmente presente e assinalará lacunas.`,
          en: `Selected sources contain limited extracted text (${totalWords} words). The proposal will stay grounded in available text and flag content gaps.`,
          fr: `Les sources sélectionnées contiennent peu de texte extrait (${totalWords} mots). La proposition restera ancrée dans le contenu disponible et signalera les lacunes.`,
        })
      : undefined;

  const sourceContext = buildGroundedSourceContext(documents, chunks);

  const systemInstruction = [
    'You are Kudula’s Senior Instructional Designer and Pedagogical Structuring Assistant.',
    buildLocaleAiDirective(locale),
    describeUserPedagogicalProfile(user),
    'PEDAGOGICAL RULES:',
    '- Analyze ONLY the provided source documents. Never invent topics, citations, or facts absent from the sources.',
    '- Write clear, observable learning objectives using Bloom action verbs (Explain, Identify, Compare, Apply, Analyze, Design).',
    '- Adapt scope and tone to the target audience and difficulty level.',
    '- Explicitly list any gaps if the user topic asks for something not covered in the sources.',
    '- Return strictly valid JSON with no markdown prose outside JSON.',
  ].join('\n\n');

  const prompt = [
    `TARGET AUDIENCE: ${describeAudience(audience, locale)}`,
    `DIFFICULTY LEVEL: ${describeDifficulty(difficulty, locale)}`,
    input.title ? `USER DRAFT TITLE: ${input.title}` : 'USER DRAFT TITLE: (suggest a clear, grounded course title)',
    input.topic ? `USER TOPIC / FOCUS: ${input.topic}` : 'USER TOPIC / FOCUS: (infer main topic strictly from the sources)',
    input.description ? `USER PURPOSE / DESCRIPTION: ${input.description}` : 'USER PURPOSE / DESCRIPTION: (suggest a concise pedagogical description)',
    sourceContext,
    'RETURN EXACT JSON SCHEMA:',
    `{
  "suggestedTitle": "string (clear course title)",
  "suggestedDescription": "string (2-3 concise sentences explaining the course purpose)",
  "suggestedTopic": "string (main subject)",
  "learningObjectives": ["3 to 6 observable learning outcomes starting with action verbs"],
  "detectedConcepts": ["4 to 8 core concepts found in the sources"],
  "sourceGaps": ["optional list of gaps or limitations noticed in the sources"]
}`,
    buildOutputLanguageFooter(locale),
  ].join('\n\n');

  let parsed: z.infer<typeof aiObjectivesSchema> | null = null;
  let modelUsed = 'gemini';
  let lastParseError = '';

  for (let attempt = 0; attempt < 2; attempt++) {
    const aiRes = await aiOrchestrator.generateText({
      taskClass: 'structured_extraction',
      systemInstruction,
      prompt:
        attempt === 0
          ? prompt
          : `${prompt}\n\nPREVIOUS OUTPUT FAILED VALIDATION (${lastParseError}). Return ONLY a strictly valid JSON object matching the exact schema above.`,
      responseMimeType: 'application/json',
      maxOutputTokens: 1600,
    });
    modelUsed = aiRes.model;
    const rawJson = extractJsonObject(aiRes.text);
    const check = aiObjectivesSchema.safeParse(rawJson);
    if (check.success) {
      parsed = check.data;
      break;
    }
    lastParseError = check.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  }

  if (!parsed) {
    throw new ApiProblemError({
      status: 502,
      code: 'AI_INVALID_OBJECTIVES_STRUCTURE',
      title: pickServerLocale(locale, {
        pt: 'Resposta da IA incompleta ao sugerir objetivos',
        en: 'Incomplete AI response while suggesting objectives',
        fr: 'Réponse IA incomplète lors de la suggestion d’objectifs',
      }),
      detail: pickServerLocale(locale, {
        pt: 'A IA não devolveu objetivos pedagógicos válidos após nova tentativa. Pode tentar novamente ou escrever os objetivos manualmente.',
        en: 'The AI did not return valid learning objectives after retrying. You can try again or enter objectives manually.',
        fr: 'L’IA n’a pas renvoyé d’objectifs pédagogiques valides après une nouvelle tentative. Vous pouvez réessayer ou les saisir manuellement.',
      }),
    });
  }

  return {
    suggestedTitle: input.title?.trim() || parsed.suggestedTitle,
    suggestedDescription: input.description?.trim() || parsed.suggestedDescription,
    suggestedTopic: input.topic?.trim() || parsed.suggestedTopic,
    learningObjectives: parsed.learningObjectives,
    detectedConcepts: parsed.detectedConcepts,
    sourceGaps: parsed.sourceGaps,
    sourceCoverageWarning: thinSourceWarning,
    locale,
    modelUsed,
  };
}

/**
 * Etapa C — Generates a structured, editable course curriculum proposal grounded strictly
 * in the selected Smart Library documents. Does NOT mark the course approved; approval belongs to the user.
 */
export async function generateCourseCurriculum(
  user: UserProfile,
  input: GenerateCourseRequest,
  localeOverride?: string | null,
): Promise<GenerateCourseResponse> {
  const startedAt = Date.now();
  const locale = getEffectiveLocale(user, localeOverride);
  const ownedWorkspaceId = assertOwnedOptionalWorkspace(user.id, input.workspaceId, locale);
  const documents = resolveOwnedReadyDocuments(user.id, input.sourceDocumentIds, locale);
  const { chunks, totalWords } = sampleCourseSourceChunks(documents, 16);

  const thinSourceWarning =
    totalWords < 120
      ? pickServerLocale(locale, {
          pt: `As fontes contêm conteúdo reduzido (${totalWords} palavras). O curso gerado concentra-se estritamente no que existe nas fontes sem inventar módulos artificiais.`,
          en: `Selected sources have limited text (${totalWords} words). The generated structure stays strictly grounded in available content without artificial filler modules.`,
          fr: `Les sources contiennent peu de texte (${totalWords} mots). La structure générée reste strictement fondée sur le contenu disponible sans modules artificiels.`,
        })
      : undefined;

  const sourceContext = buildGroundedSourceContext(documents, chunks);
  const userObjectives = input.learningObjectives.map((o) => o.trim()).filter(Boolean);

  const systemInstruction = [
    'You are Kudula’s Pedagogical Structuring Engine for SCR-24 (AI Course Builder).',
    buildLocaleAiDirective(locale),
    describeUserPedagogicalProfile(user),
    'NON-NEGOTIABLE PEDAGOGICAL & GROUNDING PRINCIPLES:',
    '1. Build a coherent, progressive learning sequence (foundations -> structured understanding -> practical application/analysis).',
    '2. Do NOT inflate module or lesson counts artificially. Right-size the curriculum (typically 2 to 5 modules, 2 to 4 lessons per module depending on actual source depth; if sources are short, produce 1-2 focused modules).',
    '3. Avoid repetition across modules and lessons.',
    '4. Ground every lesson in the provided source passages. In `sourceReferences`, ONLY use exact `documentId`, `documentTitle`, and real `pageNumbers` observed in the chunks above. NEVER invent page numbers, citations, or external sources.',
    '5. If the requested topic/objectives go beyond what the documents cover, explicitly list those gaps in `sourceGaps` rather than fabricating ungrounded lessons.',
    '6. Output strictly valid JSON conforming to the schema below, 100% in the required output language regardless of source document language.',
  ].join('\n\n');

  const prompt = [
    `COURSE CONFIGURATION:`,
    `- Title preference: ${input.title?.trim() || '(propose clear grounded title)'}`,
    `- Topic / Subject: ${input.topic?.trim() || '(infer from sources)'}`,
    `- Description / Purpose: ${input.description?.trim() || '(propose clear pedagogical summary)'}`,
    `- Target Audience: ${describeAudience(input.targetAudience, locale)}`,
    `- Difficulty Level: ${describeDifficulty(input.difficultyLevel, locale)}`,
    userObjectives.length > 0
      ? `- Learning Objectives defined by user:\n${userObjectives.map((o, i) => `  ${i + 1}. ${o}`).join('\n')}`
      : '- Learning Objectives: propose 3 to 5 clear, observable learning objectives grounded in the sources.',
    sourceContext,
    'RETURN EXACT JSON SCHEMA:',
    `{
  "title": "string",
  "description": "string",
  "topic": "string",
  "learningObjectives": ["string (observable learning outcomes)"],
  "sourceGaps": ["string (any content limitations or gaps observed in the sources)"],
  "modules": [
    {
      "title": "string (clear module title without redundant 'Module 1:' prefix)",
      "description": "string (concise module summary)",
      "objectives": ["string (1-3 specific objectives for this module)"],
      "bloomFocus": "string (e.g. Understand & Compare / Apply / Analyze)",
      "estimatedMinutes": 45,
      "lessons": [
        {
          "title": "string (clear lesson title without redundant 'Lesson 1:' prefix)",
          "description": "string (concise explanation of what this lesson covers, grounded in the sources)",
          "pedagogicalObjective": "string (what the learner will understand or be able to do after this lesson)",
          "keyConcepts": ["2 to 5 key concepts covered"],
          "practicalActivity": "string (short concrete reflection or practice activity grounded in the lesson)",
          "estimatedMinutes": 20,
          "sourceReferences": [
            {
              "documentId": "exact docId from SELECTED LIBRARY SOURCES",
              "documentTitle": "exact document title",
              "pageNumbers": [1],
              "note": "brief note of which topic/section supports this lesson"
            }
          ]
        }
      ]
    }
  ]
}`,
    buildOutputLanguageFooter(locale),
  ].join('\n\n');

  let parsed: z.infer<typeof aiCurriculumSchema> | null = null;
  let modelUsed = 'gemini';
  let lastValidationErr = '';

  // Controlled retry (max 2 attempts) — never auto-saves invalid AI responses (AC-14 / AC-15)
  for (let attempt = 0; attempt < 2; attempt++) {
    const aiRes = await aiOrchestrator.generateText({
      taskClass: 'document_synthesis',
      systemInstruction,
      prompt:
        attempt === 0
          ? prompt
          : `${prompt}\n\nPREVIOUS JSON FAILED VALIDATION (${lastValidationErr}). Fix every field and return ONLY valid JSON matching the exact schema.`,
      responseMimeType: 'application/json',
      maxOutputTokens: 4200,
    });
    modelUsed = aiRes.model;
    const rawObj = extractJsonObject(aiRes.text);
    const check = aiCurriculumSchema.safeParse(rawObj);
    if (check.success) {
      parsed = check.data;
      break;
    }
    lastValidationErr = check.error.issues
      .slice(0, 6)
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
  }

  if (!parsed) {
    throw new ApiProblemError({
      status: 502,
      code: 'AI_INVALID_COURSE_STRUCTURE',
      title: pickServerLocale(locale, {
        pt: 'Estrutura gerada pela IA inválida ou incompleta',
        en: 'AI-generated course structure was invalid or incomplete',
        fr: 'Structure de cours générée par l’IA invalide ou incomplète',
      }),
      detail: pickServerLocale(locale, {
        pt: 'A proposta devolvida pela IA não cumpriu o contrato estrutural após nova tentativa. As suas alterações actuais foram preservadas — tente gerar novamente.',
        en: 'The AI proposal did not match the required curriculum contract after retrying. Your current edits were preserved — please retry generation.',
        fr: 'La proposition de l’IA n’a pas respecté le format requis après une nouvelle tentative. Vos modifications actuelles ont été préservées — veuillez réessayer.',
      }),
    });
  }

  const now = new Date().toISOString();
  const draftCourseId = makeId('crs');

  const courseRecord: CourseRecord = {
    id: draftCourseId,
    ownerId: user.id,
    workspaceId: ownedWorkspaceId,
    title: input.title?.trim() || parsed.title,
    description: input.description?.trim() || parsed.description,
    topic: input.topic?.trim() || parsed.topic,
    targetAudience: input.targetAudience,
    difficultyLevel: input.difficultyLevel,
    learningObjectives: userObjectives.length > 0 ? userObjectives : parsed.learningObjectives,
    sourceDocumentIds: documents.map((d) => d.id),
    sourceGaps: parsed.sourceGaps,
    status: 'ready_for_review',
    locale,
    modelUsed,
    approvedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const modules = parsed.modules.map((mod, mIdx) => {
    const moduleId = makeId('cmod');
    const lessons: CourseLessonRecord[] = mod.lessons.map((lesson, lIdx) => {
      const sanitizedRefs = sanitizeSourceReferences(lesson.sourceReferences, documents, chunks);
      return {
        id: makeId('cles'),
        moduleId,
        courseId: draftCourseId,
        title: lesson.title,
        description: lesson.description,
        pedagogicalObjective: lesson.pedagogicalObjective,
        keyConcepts: lesson.keyConcepts,
        sourceReferences: sanitizedRefs,
        practicalActivity: lesson.practicalActivity,
        estimatedMinutes: lesson.estimatedMinutes ?? 20,
        orderIndex: lIdx,
        createdAt: now,
        updatedAt: now,
      };
    });

    return {
      id: moduleId,
      courseId: draftCourseId,
      title: mod.title,
      description: mod.description,
      objectives: mod.objectives.length > 0 ? mod.objectives : [mod.description.slice(0, 140)],
      bloomFocus: mod.bloomFocus,
      estimatedMinutes:
        mod.estimatedMinutes ??
        lessons.reduce((sum, l) => sum + (l.estimatedMinutes ?? 20), 0),
      orderIndex: mIdx,
      createdAt: now,
      updatedAt: now,
      lessons,
    };
  });

  return {
    proposal: {
      course: courseRecord,
      modules,
    },
    sourceCoverageWarning: thinSourceWarning,
    modelUsed,
    latencyMs: Date.now() - startedAt,
  };
}

/**
 * Validates all Etapa E structural & ownership requirements before saving or approving a course.
 */
function buildValidatedCourseHierarchy(
  user: UserProfile,
  payload: SaveCoursePayload,
  existingCourse: CourseRecord | undefined,
  targetStatus: CourseStatus,
  locale: AppLocale,
): {
  course: CourseRecord;
  modules: CourseModuleRecord[];
  lessons: CourseLessonRecord[];
} {
  const title = payload.title.trim();
  const description = payload.description.trim();
  const topic = payload.topic.trim();
  const objectives = payload.learningObjectives.map((o) => o.trim()).filter(Boolean);
  const errors: Array<{ field: string; message: string }> = [];

  if (title.length < 2) {
    errors.push({
      field: 'title',
      message: pickServerLocale(locale, {
        pt: 'O título do curso é obrigatório.',
        en: 'Course title is required.',
        fr: 'Le titre du cours est obligatoire.',
      }),
    });
  }

  // Validate optional workspace ownership + existence/ownership of all attached sources (AC-12, Etapa E)
  const validatedWorkspaceId =
    payload.workspaceId !== undefined
      ? assertOwnedOptionalWorkspace(user.id, payload.workspaceId, locale)
      : existingCourse?.workspaceId ?? null;
  const ownedDocs = resolveOwnedReadyDocuments(user.id, payload.sourceDocumentIds, locale);
  const ownedDocById = new Map(ownedDocs.map((d) => [d.id, d]));

  if (targetStatus === 'approved') {
    if (objectives.length === 0) {
      errors.push({
        field: 'learningObjectives',
        message: pickServerLocale(locale, {
          pt: 'Defina pelo menos um objetivo de aprendizagem antes de aprovar o curso.',
          en: 'Define at least one learning objective before approving the course.',
          fr: 'Définissez au moins un objectif d’apprentissage avant d’approuver le cours.',
        }),
      });
    }
    if (!payload.modules || payload.modules.length === 0) {
      errors.push({
        field: 'modules',
        message: pickServerLocale(locale, {
          pt: 'O curso precisa de pelo menos um módulo antes da aprovação.',
          en: 'The course needs at least one module before approval.',
          fr: 'Le cours doit comporter au moins un module avant approbation.',
        }),
      });
    }
    let totalLessons = 0;
    (payload.modules ?? []).forEach((mod, mIdx) => {
      if (!mod.title || mod.title.trim().length < 2) {
        errors.push({
          field: `modules.${mIdx}.title`,
          message: pickServerLocale(locale, {
            pt: `O Módulo ${mIdx + 1} precisa de um título válido.`,
            en: `Module ${mIdx + 1} requires a valid title.`,
            fr: `Le module ${mIdx + 1} doit avoir un titre valide.`,
          }),
        });
      }
      if (!mod.lessons || mod.lessons.length === 0) {
        errors.push({
          field: `modules.${mIdx}.lessons`,
          message: pickServerLocale(locale, {
            pt: `O Módulo ${mIdx + 1} precisa de pelo menos uma lição.`,
            en: `Module ${mIdx + 1} requires at least one lesson.`,
            fr: `Le module ${mIdx + 1} doit contenir au moins une leçon.`,
          }),
        });
      }
      (mod.lessons ?? []).forEach((les, lIdx) => {
        totalLessons++;
        if (!les.title || les.title.trim().length < 2) {
          errors.push({
            field: `modules.${mIdx}.lessons.${lIdx}.title`,
            message: pickServerLocale(locale, {
              pt: `A Lição ${mIdx + 1}.${lIdx + 1} precisa de um título válido.`,
              en: `Lesson ${mIdx + 1}.${lIdx + 1} requires a valid title.`,
              fr: `La leçon ${mIdx + 1}.${lIdx + 1} doit avoir un titre valide.`,
            }),
          });
        }
      });
    });

    if (totalLessons === 0) {
      errors.push({
        field: 'lessons',
        message: pickServerLocale(locale, {
          pt: 'O curso precisa de pelo menos uma lição antes da aprovação.',
          en: 'The course needs at least one lesson before approval.',
          fr: 'Le cours doit contenir au moins une leçon avant approbation.',
        }),
      });
    }
  }

  if (errors.length > 0) {
    throw new ApiProblemError({
      status: 422,
      code: 'COURSE_VALIDATION_FAILED',
      title: pickServerLocale(locale, {
        pt: 'Estrutura do curso incompleta',
        en: 'Incomplete course structure',
        fr: 'Structure du cours incomplète',
      }),
      detail: errors[0].message,
      errors,
    });
  }

  const now = new Date().toISOString();
  const courseId = existingCourse?.id ?? makeId('crs');

  const course: CourseRecord = {
    id: courseId,
    ownerId: user.id,
    workspaceId: validatedWorkspaceId,
    title,
    description,
    topic: topic || title,
    targetAudience: payload.targetAudience,
    difficultyLevel: payload.difficultyLevel,
    learningObjectives: objectives,
    sourceDocumentIds: ownedDocs.map((d) => d.id),
    sourceGaps: (payload.sourceGaps ?? []).map((g) => g.trim()).filter(Boolean),
    status: targetStatus,
    locale: normalizeAppLocale(payload.locale || existingCourse?.locale || locale),
    modelUsed: payload.modelUsed ?? existingCourse?.modelUsed,
    approvedAt:
      targetStatus === 'approved'
        ? existingCourse?.approvedAt ?? now
        : existingCourse?.approvedAt ?? null,
    createdAt: existingCourse?.createdAt ?? now,
    updatedAt: now,
  };

  const modules: CourseModuleRecord[] = [];
  const lessons: CourseLessonRecord[] = [];

  const existingModulesById = new Map(
    (existingCourse ? foundationStore.courseRepo.listModulesByCourse(existingCourse.id) : []).map(
      (m) => [m.id, m],
    ),
  );
  const existingLessonsById = new Map(
    (existingCourse ? foundationStore.courseRepo.listLessonsByCourse(existingCourse.id) : []).map(
      (l) => [l.id, l],
    ),
  );

  (payload.modules ?? []).forEach((modInput, mIdx) => {
    const existingMod = modInput.id ? existingModulesById.get(modInput.id) : undefined;
    const moduleId = existingMod?.id ?? makeId('cmod');

    const modLessons: CourseLessonRecord[] = (modInput.lessons ?? []).map((lesInput, lIdx) => {
      const existingLes = lesInput.id ? existingLessonsById.get(lesInput.id) : undefined;
      const lessonId = existingLes?.id ?? makeId('cles');
      const cleanedRefs: CourseSourceReference[] = (lesInput.sourceReferences ?? [])
        .filter((ref) => ownedDocById.has(ref.documentId))
        .map((ref) => {
          const doc = ownedDocById.get(ref.documentId)!;
          return {
            documentId: doc.id,
            documentTitle: doc.title,
            ...(ref.pageNumbers && ref.pageNumbers.length > 0 ? { pageNumbers: ref.pageNumbers } : {}),
            ...(ref.chunkIds && ref.chunkIds.length > 0 ? { chunkIds: ref.chunkIds } : {}),
            ...(ref.note ? { note: ref.note.trim() } : {}),
          };
        });

      return {
        id: lessonId,
        moduleId,
        courseId,
        title: lesInput.title.trim(),
        description: lesInput.description.trim(),
        pedagogicalObjective: lesInput.pedagogicalObjective.trim(),
        keyConcepts: (lesInput.keyConcepts ?? []).map((c) => c.trim()).filter(Boolean),
        sourceReferences: cleanedRefs,
        practicalActivity: lesInput.practicalActivity?.trim() || undefined,
        estimatedMinutes: lesInput.estimatedMinutes ?? 20,
        orderIndex: lIdx,
        createdAt: existingLes?.createdAt ?? now,
        updatedAt: now,
      };
    });

    modules.push({
      id: moduleId,
      courseId,
      title: modInput.title.trim(),
      description: modInput.description.trim(),
      objectives: (modInput.objectives ?? []).map((o) => o.trim()).filter(Boolean),
      bloomFocus: modInput.bloomFocus?.trim() || undefined,
      estimatedMinutes:
        modInput.estimatedMinutes ??
        modLessons.reduce((sum, l) => sum + (l.estimatedMinutes ?? 20), 0),
      orderIndex: mIdx,
      createdAt: existingMod?.createdAt ?? now,
      updatedAt: now,
    });

    lessons.push(...modLessons);
  });

  return { course, modules, lessons };
}

export function listCoursesForUser(userId: string, workspaceId?: string | null): CourseSummary[] {
  if (workspaceId && workspaceId.trim()) {
    assertOwnedOptionalWorkspace(userId, workspaceId, 'pt-AO');
  }
  return foundationStore.courseRepo.listByOwner(userId, workspaceId);
}

export function getCourseDetailForUser(
  courseId: string,
  userId: string,
  localeRaw?: string | null,
): CourseDetail {
  const locale = normalizeAppLocale(localeRaw);
  const existing = foundationStore.courseRepo.findCourseById(courseId);
  if (!existing) {
    throw new ApiProblemError({
      status: 404,
      code: 'COURSE_NOT_FOUND',
      title: pickServerLocale(locale, {
        pt: 'Curso não encontrado',
        en: 'Course not found',
        fr: 'Cours introuvable',
      }),
      detail: pickServerLocale(locale, {
        pt: 'O curso solicitado não existe ou foi eliminado.',
        en: 'The requested course does not exist or was deleted.',
        fr: 'Le cours demandé n’existe pas ou a été supprimé.',
      }),
    });
  }
  if (existing.ownerId !== userId) {
    throw new ApiProblemError({
      status: 403,
      code: 'COURSE_FORBIDDEN',
      title: pickServerLocale(locale, {
        pt: 'Acesso não autorizado ao curso',
        en: 'Unauthorized access to course',
        fr: 'Accès non autorisé au cours',
      }),
      detail: pickServerLocale(locale, {
        pt: 'Não tem permissão para aceder ou modificar cursos de outro utilizador.',
        en: 'You do not have permission to access or modify another user’s course.',
        fr: 'Vous n’avez pas l’autorisation d’accéder ou de modifier le cours d’un autre utilisateur.',
      }),
    });
  }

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
        pt: 'Não foi possível reconstruir a hierarquia do curso.',
        en: 'Could not load the course hierarchy.',
        fr: 'Impossible de charger la hiérarchie du cours.',
      }),
    });
  }
  return detail;
}

export function createCourseForUser(
  user: UserProfile,
  payload: SaveCoursePayload,
  localeOverride?: string | null,
): CourseDetail {
  const locale = getEffectiveLocale(user, localeOverride);
  const targetStatus: CourseStatus = payload.status ?? 'ready_for_review';
  const { course, modules, lessons } = buildValidatedCourseHierarchy(
    user,
    payload,
    undefined,
    targetStatus,
    locale,
  );
  return foundationStore.courseRepo.saveHierarchyTransactional(course, modules, lessons);
}

export function updateCourseForUser(
  courseId: string,
  user: UserProfile,
  payload: SaveCoursePayload,
  localeOverride?: string | null,
): CourseDetail {
  const locale = getEffectiveLocale(user, localeOverride);
  const existing = getCourseDetailForUser(courseId, user.id, locale).course;
  const targetStatus: CourseStatus = payload.status ?? existing.status;
  const { course, modules, lessons } = buildValidatedCourseHierarchy(
    user,
    payload,
    existing,
    targetStatus,
    locale,
  );
  return foundationStore.courseRepo.saveHierarchyTransactional(course, modules, lessons);
}

export function approveCourseForUser(
  courseId: string,
  user: UserProfile,
  payload?: SaveCoursePayload,
  localeOverride?: string | null,
): CourseDetail {
  const locale = getEffectiveLocale(user, localeOverride);
  const existingDetail = getCourseDetailForUser(courseId, user.id, locale);
  const effectivePayload: SaveCoursePayload = payload ?? {
    workspaceId: existingDetail.course.workspaceId,
    title: existingDetail.course.title,
    description: existingDetail.course.description,
    topic: existingDetail.course.topic,
    targetAudience: existingDetail.course.targetAudience,
    difficultyLevel: existingDetail.course.difficultyLevel,
    learningObjectives: existingDetail.course.learningObjectives,
    sourceDocumentIds: existingDetail.course.sourceDocumentIds,
    sourceGaps: existingDetail.course.sourceGaps,
    locale: existingDetail.course.locale,
    modelUsed: existingDetail.course.modelUsed,
    modules: existingDetail.modules.map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      objectives: m.objectives,
      bloomFocus: m.bloomFocus,
      estimatedMinutes: m.estimatedMinutes,
      lessons: m.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        description: l.description,
        pedagogicalObjective: l.pedagogicalObjective,
        keyConcepts: l.keyConcepts,
        sourceReferences: l.sourceReferences,
        practicalActivity: l.practicalActivity,
        estimatedMinutes: l.estimatedMinutes,
      })),
    })),
  };

  const { course, modules, lessons } = buildValidatedCourseHierarchy(
    user,
    effectivePayload,
    existingDetail.course,
    'approved',
    locale,
  );
  return foundationStore.courseRepo.saveHierarchyTransactional(course, modules, lessons);
}

export function deleteCourseForUser(
  courseId: string,
  userId: string,
  localeRaw?: string | null,
): { deletedId: string } {
  const locale = normalizeAppLocale(localeRaw);
  // Enforce existence + ownership first (returns 404 or 403 cleanly)
  getCourseDetailForUser(courseId, userId, locale);
  foundationStore.courseRepo.deleteCourseCascade(courseId, userId);
  return { deletedId: courseId };
}
