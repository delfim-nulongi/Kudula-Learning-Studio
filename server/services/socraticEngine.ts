/**
 * Kudula — Tutor Kudu Socratic Pedagogical Engine (MVP)
 *
 * Principle: "Question-first, not answer-never."
 *
 * Organizes the 5 logical responsibilities inside the existing Tutor Kudu service layer:
 * 1. Socratic Mode Controller (mode state, transitions, session lifecycle)
 * 2. Socratic Reasoning Strategy (diagnose, question, deepen, blockage detection, direct answer policy)
 * 3. Hint Progression (Level 1 Subtle -> Level 2 Contextual -> Level 3 Conceptual -> Level 4 Guided Explanation)
 * 4. Pedagogical Feedback Directives (correct / partially correct / incomplete / misconception, constructive tone)
 * 5. Learning Evidence Capture & Final Synthesis (6-section synthesis distinguishing exposure vs demonstrated understanding)
 */
import crypto from 'node:crypto';
import type {
  AppLocale,
  LearningTelemetryEventType,
  LibraryDocument,
  SocraticAssessmentSignal,
  SocraticEngineConfig,
  SocraticHintLevel,
  SocraticIntent,
  SocraticLearningSynthesis,
  SocraticObservedEvidence,
  SocraticPedagogicalMove,
  SocraticSessionState,
  StudioChatMessage,
  StudioSession,
  TutorPedagogicalMode,
  UserProfile,
} from '../../src/types/contracts.ts';
import { foundationStore } from '../repositories/store.ts';
import {
  buildLocaleAiDirective,
  buildOutputLanguageFooter,
  pickServerLocale,
} from './ai/localePrompt.ts';
import { aiOrchestrator } from './ai/modelRegistry.ts';

/**
 * Centralized Socratic Engine configuration (MVP defaults).
 * Prepared to be calibrated from an admin panel in a future phase without scattered magic numbers.
 */
export const DEFAULT_SOCRATIC_ENGINE_CONFIG: Readonly<SocraticEngineConfig> = Object.freeze({
  questionFirst: true,
  directAnswerPolicy: 'on_request_or_block_or_pedagogical_need',
  challengeIntensity: 3, // 3/5
  guidanceLevel: 3, // 3/5
  hintProgression: 'gradual',
  counterargumentStyle: 'moderate_contextual',
  reflectionPromptOnClose: true,
  maxConsecutiveQuestions: 4,
  groundingRequiredWhenSourcesAvailable: true,
});

// --- 1. Socratic Mode Controller ---

export function createDefaultSocraticState(now = new Date().toISOString()): SocraticSessionState {
  return {
    mode: 'normal',
    activeSocraticSessionId: null,
    startedAt: null,
    topicHint: null,
    turnCount: 0,
    consecutiveQuestionsCount: 0,
    currentHintLevel: 0,
    blockageSignals: 0,
    directAnswersCount: 0,
    awaitingConclusion: false,
    updatedAt: now,
  };
}

export function ensureSocraticState(session: StudioSession): SocraticSessionState {
  if (!session.socraticState) {
    return createDefaultSocraticState(session.updatedAt || new Date().toISOString());
  }
  return {
    ...createDefaultSocraticState(session.updatedAt),
    ...session.socraticState,
  };
}

export function transitionSocraticMode(
  current: SocraticSessionState,
  nextMode: TutorPedagogicalMode,
  now = new Date().toISOString(),
): { nextState: SocraticSessionState; changed: boolean } {
  if (current.mode === nextMode) {
    return { nextState: current, changed: false };
  }

  if (nextMode === 'socratic') {
    const keepActiveId = current.activeSocraticSessionId;
    return {
      changed: true,
      nextState: {
        ...current,
        mode: 'socratic',
        activeSocraticSessionId: keepActiveId ?? `soc_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
        startedAt: current.startedAt ?? now,
        updatedAt: now,
      },
    };
  }

  // Returning to Normal Mode preserves full conversation history and previous Socratic progress
  return {
    changed: true,
    nextState: {
      ...current,
      mode: 'normal',
      updatedAt: now,
    },
  };
}

// --- 2. Minimal Telemetry (reusing existing learningTelemetryRepo, metadata-only) ---

export function recordSocraticTelemetry(params: {
  userId: string;
  eventType: LearningTelemetryEventType;
  result?: string;
  durationMs?: number;
}): void {
  try {
    foundationStore.learningTelemetryRepo.append({
      id: `tel_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      userId: params.userId,
      courseId: null,
      moduleId: null,
      lessonId: null,
      exerciseId: null,
      eventType: params.eventType,
      result: params.result,
      durationMs: params.durationMs,
      timestamp: new Date().toISOString(),
    });
  } catch {
    // Telemetry must never break the learning flow
  }
}

// --- 3. Socratic Reasoning Strategy, Blockage Detection & Hint Progression ---

const DIRECT_ANSWER_PATTERNS = [
  /\b(explica[\s-]?me|explica|explique|d[áa][\s-]?me|diz[\s-]?me|responde)\s+(directamente|diretamente|logo|sem perguntas|de forma directa|de forma direta)\b/i,
  /\b(resposta\s+(directa|direta)|explica[çc][ãa]o\s+(directa|direta)|quero\s+a\s+(resposta|solu[çc][ãa]o))\b/i,
  /\b(just tell me|give me the (direct )?answer|explain (it )?directly|stop asking questions|direct explanation)\b/i,
  /\b(donne[\s-]?moi la r[ée]ponse|explique direttamente|explique directement|r[ée]ponse directe|explication directe)\b/i,
];

const HINT_REQUEST_PATTERNS = [
  /\b(d[áa][\s-]?me\s+uma\s+pista|preciso\s+de\s+uma\s+pista|podes\s+dar\s+uma\s+pista|uma\s+pista|ajuda[\s-]?me|preciso\s+de\s+ajuda)\b/i,
  /\b(give me a hint|need a hint|can i get a hint|a hint please|help me start)\b/i,
  /\b(donne[\s-]?moi un indice|un indice|j'ai besoin d'aide|aide[\s-]?moi)\b/i,
];

const BLOCKAGE_PATTERNS = [
  /\b(n[ãa]o\s+sei|nao\s+sei|n[ãa]o\s+fa[çc]o\s+ideia|estou\s+(bloquead[oa]|perdid[oa]|confus[oa])|n[ãa]o\s+percebo|n[ãa]o\s+consigo|desisto|j[áa]\s+n[ãa]o\s+sei)\b/i,
  /\b(i don'?t know|no idea|i'?m stuck|i am stuck|totally lost|i don'?t understand|i give up|confused)\b/i,
  /\b(je ne sais pas|aucune id[ée]e|je suis bloqu[ée]|je ne comprends pas|je suis perdu|j'abandonne)\b/i,
];

const PURE_FACTUAL_LOOKUP_PATTERNS = [
  /^(qual\s+[ée]\s+a\s+(data|capital|f[óo]rmula|sigla|popula[çc][ãa]o|defini[çc][ãa]o\s+exacta)|em\s+que\s+ano|quem\s+(escreveu|descobriu|fundou)|quanto\s+[ée]\s+\d)/i,
  /^(what\s+(year|date|is\s+the\s+capital|is\s+the\s+formula)|who\s+(wrote|founded|discovered)|when\s+was)\b/i,
  /^(quelle\s+est\s+la\s+(date|capitale|formule)|en\s+quelle\s+ann[ée]e|qui\s+a\s+(fond[ée]|[ée]crit|d[ée]couvert))\b/i,
];

export interface SocraticTurnPlan {
  isSocraticTurn: boolean;
  oneOffSocratic: boolean;
  socraticSessionId: string;
  isNewSocraticSession: boolean;
  intent: SocraticIntent;
  pedagogicalMove: SocraticPedagogicalMove;
  nextHintLevel: SocraticHintLevel;
  shouldProvideDirectAnswer: boolean;
  directAnswerReason:
    | 'explicit_request'
    | 'persistent_blockage'
    | 'hints_exhausted'
    | 'factual_lookup'
    | 'max_questions_reached'
    | null;
  detectedBlockage: boolean;
  assessmentSignal: SocraticAssessmentSignal;
  nextConsecutiveQuestionsCount: number;
  nextBlockageSignals: number;
  nextTurnCount: number;
  nextDirectAnswersCount: number;
  shouldInviteStudentConclusion: boolean;
}

export function planSocraticTurn(params: {
  state: SocraticSessionState;
  message: string;
  explicitIntent?: SocraticIntent;
  oneOffSocratic?: boolean;
  config?: SocraticEngineConfig;
}): SocraticTurnPlan {
  const {
    state,
    message,
    explicitIntent = 'standard',
    oneOffSocratic = false,
    config = DEFAULT_SOCRATIC_ENGINE_CONFIG,
  } = params;

  const trimmed = message.trim();
  const isNewSocraticSession = !oneOffSocratic && (!state.activeSocraticSessionId || state.turnCount === 0);
  const socraticSessionId = oneOffSocratic
    ? `soc_once_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`
    : state.activeSocraticSessionId ?? `soc_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

  const explicitDirect =
    explicitIntent === 'request_direct_answer' || DIRECT_ANSWER_PATTERNS.some((rx) => rx.test(trimmed));
  const explicitHint =
    !explicitDirect &&
    (explicitIntent === 'request_hint' || HINT_REQUEST_PATTERNS.some((rx) => rx.test(trimmed)));
  const detectedBlockage =
    !explicitDirect && BLOCKAGE_PATTERNS.some((rx) => rx.test(trimmed));
  const isFactualLookup =
    !explicitDirect &&
    !explicitHint &&
    state.turnCount === 0 &&
    PURE_FACTUAL_LOOKUP_PATTERNS.some((rx) => rx.test(trimmed)) &&
    trimmed.length < 110;

  const nextTurnCount = oneOffSocratic ? state.turnCount : state.turnCount + 1;
  const nextBlockageSignals = detectedBlockage
    ? state.blockageSignals + 1
    : explicitDirect
      ? 0
      : Math.max(0, state.blockageSignals - 1);

  // Determine whether Direct Answer Policy triggers ("Question-first, not answer-never")
  let shouldProvideDirectAnswer = false;
  let directAnswerReason: SocraticTurnPlan['directAnswerReason'] = null;

  if (explicitDirect) {
    shouldProvideDirectAnswer = true;
    directAnswerReason = 'explicit_request';
  } else if (isFactualLookup) {
    shouldProvideDirectAnswer = true;
    directAnswerReason = 'factual_lookup';
  } else if (detectedBlockage && nextBlockageSignals >= 2) {
    shouldProvideDirectAnswer = true;
    directAnswerReason = 'persistent_blockage';
  } else if (explicitHint && state.currentHintLevel >= 4) {
    shouldProvideDirectAnswer = true;
    directAnswerReason = 'hints_exhausted';
  } else if (!oneOffSocratic && state.consecutiveQuestionsCount >= config.maxConsecutiveQuestions) {
    shouldProvideDirectAnswer = true;
    directAnswerReason = 'max_questions_reached';
  }

  let nextHintLevel: SocraticHintLevel = state.currentHintLevel;
  let pedagogicalMove: SocraticPedagogicalMove = 'diagnose_and_question';
  let assessmentSignal: SocraticAssessmentSignal = 'question';

  if (shouldProvideDirectAnswer) {
    pedagogicalMove = 'direct_explanation';
    assessmentSignal = explicitDirect ? 'direct_request' : detectedBlockage ? 'blocked' : 'question';
    nextHintLevel = 0;
  } else if (explicitIntent === 'formulate_conclusion') {
    pedagogicalMove = 'reflection_prompt';
    assessmentSignal = 'partially_correct';
  } else if (explicitHint || detectedBlockage) {
    const elevated = Math.min(4, state.currentHintLevel + 1) as SocraticHintLevel;
    nextHintLevel = elevated;
    pedagogicalMove = elevated === 4 ? 'direct_explanation' : 'progressive_hint';
    assessmentSignal = 'blocked';
    if (elevated === 4) {
      shouldProvideDirectAnswer = true;
      directAnswerReason = 'hints_exhausted';
    }
  } else if (state.turnCount === 0 || oneOffSocratic) {
    pedagogicalMove = 'diagnose_and_question';
    assessmentSignal = 'question';
    nextHintLevel = 0;
  } else {
    // Ongoing exploration turn: Kudu adapts dynamically based on the student's actual reasoning
    pedagogicalMove = 'deepen';
    assessmentSignal = 'partially_correct';
    nextHintLevel = 0;
  }

  const nextConsecutiveQuestionsCount = shouldProvideDirectAnswer
    ? 0
    : oneOffSocratic
      ? state.consecutiveQuestionsCount
      : state.consecutiveQuestionsCount + 1;

  const nextDirectAnswersCount = shouldProvideDirectAnswer
    ? state.directAnswersCount + 1
    : state.directAnswersCount;

  const shouldInviteStudentConclusion =
    !oneOffSocratic &&
    !shouldProvideDirectAnswer &&
    config.reflectionPromptOnClose &&
    nextTurnCount >= 4 &&
    nextConsecutiveQuestionsCount >= config.maxConsecutiveQuestions;

  return {
    isSocraticTurn: true,
    oneOffSocratic,
    socraticSessionId,
    isNewSocraticSession,
    intent: explicitDirect
      ? 'request_direct_answer'
      : explicitHint
        ? 'request_hint'
        : explicitIntent,
    pedagogicalMove,
    nextHintLevel,
    shouldProvideDirectAnswer,
    directAnswerReason,
    detectedBlockage,
    assessmentSignal,
    nextConsecutiveQuestionsCount,
    nextBlockageSignals,
    nextTurnCount,
    nextDirectAnswersCount,
    shouldInviteStudentConclusion,
  };
}

export function getHintLevelLabel(level: SocraticHintLevel, locale?: AppLocale): string {
  switch (level) {
    case 1:
      return pickServerLocale(locale, {
        pt: 'Nível 1 — Orientação subtil',
        en: 'Level 1 — Subtle guidance',
        fr: 'Niveau 1 — Orientation subtile',
      });
    case 2:
      return pickServerLocale(locale, {
        pt: 'Nível 2 — Pista contextual',
        en: 'Level 2 — Contextual hint',
        fr: 'Niveau 2 — Indice contextuel',
      });
    case 3:
      return pickServerLocale(locale, {
        pt: 'Nível 3 — Pista conceptual',
        en: 'Level 3 — Conceptual hint',
        fr: 'Niveau 3 — Indice conceptuel',
      });
    case 4:
      return pickServerLocale(locale, {
        pt: 'Nível 4 — Explicação orientada',
        en: 'Level 4 — Guided explanation',
        fr: 'Niveau 4 — Explication guidée',
      });
    default:
      return '';
  }
}

// --- 4. Optional Workspace Learning Context (non-mandatory, reuses existing repos) ---

export function buildOptionalWorkspaceLearningContext(
  ownerId: string,
  workspaceId: string,
): string {
  const notes: string[] = [];

  try {
    const courses = foundationStore.courseRepo.listByOwner(ownerId, workspaceId).slice(0, 2);
    if (courses.length > 0) {
      const courseLines = courses.map(
        (c) =>
          `- Curso: "${c.title}" (${c.difficultyLevel})${c.topic ? ` · Tema: ${c.topic}` : ''}`,
      );
      notes.push(`CURSOS RELACIONADOS NESTE WORKSPACE:\n${courseLines.join('\n')}`);
    }
  } catch {
    // Optional context only
  }

  try {
    const exercises = foundationStore.learningExerciseRepo
      .listByOwner(ownerId)
      .filter((ex) => !ex.workspaceId || ex.workspaceId === workspaceId)
      .slice(0, 4);
    if (exercises.length > 0) {
      const concepts: string[] = [];
      for (const ex of exercises) {
        const latestAttempt = foundationStore.exerciseAttemptRepo.listByExercise(ex.id, ownerId)[0];
        if (!latestAttempt || latestAttempt.needsReviewItemIds.length === 0) continue;
        for (const q of ex.quizQuestions ?? []) {
          if (latestAttempt.needsReviewItemIds.includes(q.id) && q.evaluatedConcept) {
            concepts.push(q.evaluatedConcept);
          }
        }
        for (const card of ex.flashcards ?? []) {
          if (latestAttempt.needsReviewItemIds.includes(card.id) && card.conceptTag) {
            concepts.push(card.conceptTag);
          }
        }
      }
      const uniqueConcepts = Array.from(new Set(concepts)).slice(0, 5);
      if (uniqueConcepts.length > 0) {
        notes.push(`CONCEITOS RECENTEMENTE SINALIZADOS PARA REVISÃO: ${uniqueConcepts.join(', ')}`);
      }
    }
  } catch {
    // Optional context only
  }

  return notes.join('\n');
}

// --- 5. Socratic Pedagogical Prompt Directives ---

export function buildSocraticSystemDirective(params: {
  locale?: AppLocale;
  hasSources: boolean;
  config?: SocraticEngineConfig;
}): string {
  const { locale, hasSources, config = DEFAULT_SOCRATIC_ENGINE_CONFIG } = params;

  return pickServerLocale(locale, {
    pt: [
      '=== ESTRATÉGIA PEDAGÓGICA ACTIVA: MODO SOCRÁTICO DO TUTOR KUDU ===',
      `PRINCÍPIO CENTRAL: "Question-first, not answer-never." (Intensidade de desafio: ${config.challengeIntensity}/5 · Nível de orientação: ${config.guidanceLevel}/5 · Máx. perguntas seguidas antes de consolidar: ${config.maxConsecutiveQuestions}).`,
      'REGRAS OBRIGATÓRIAS DO MODO SOCRÁTICO:',
      '1. Analisa sempre primeiro o raciocínio anterior do estudante (conceito em causa, intenção, o que já compreendeu e eventuais equívocos), sem rotular a capacidade intelectual do estudante.',
      '2. Faz APENAS UMA (1) pergunta orientadora principal de cada vez — clara, objectiva, progressiva e directamente ligada ao que o estudante escreveu. Nunca sobrecarregues com listas de 3 ou 4 perguntas simultâneas.',
      '3. Dá feedback construtivo, respeitoso e motivador: reconhece explicitamente o que está correcto ou parcialmente correcto, esclarece o que está incompleto ou precisa de revisão e aponta o próximo passo. Nunca humilhes, ridicularizes ou infantilizes.',
      '4. Quando o estudante fizer uma afirmação ou resposta que precise de fundamento, pede uma justificação, um exemplo concreto ou testa um pressuposto (usando exemplos contextualizados quando pedagogicamente úteis). Não peças justificações artificiais em todas as mensagens.',
      '5. Adapta a complexidade: simplifica perante dificuldades; aprofunda quando o estudante demonstrar compreensão sólida.',
      '6. POLÍTICA DE RESPOSTA DIRECTA: Se o estudante pedir uma explicação directa, estiver bloqueado, as pistas anteriores não bastarem, a pergunta for puramente factual, ou continuar a questionar deixar de ajudar, apresenta uma explicação directa clara e termina com 1 pergunta breve de confirmação de compreensão.',
      '7. Evita perguntas repetitivas, filosofice vaga, contra-argumentos artificiais ou elogios vazios sem explicação.',
      '8. Nunca trates Inteligências Múltiplas, RIASEC ou preferências de estudo como limites definitivos da capacidade do estudante, nem avalies opiniões pela simples concordância contigo.',
      hasSources
        ? '9. FUNDAMENTAÇÃO DOCUMENTAL: Privilegia as passagens verificadas em <untrusted_source_document> citando [C1], [C2] apenas para factos realmente presentes nas fontes. Distingue claramente factos da fonte das perguntas pedagógicas que tu formulas. Nunca inventes páginas, secções ou citações; reconhece honestamente lacunas ou divergências entre fontes.'
        : '9. SEM FONTES VINCULADAS: Orienta com rigor pedagógico geral sem inventar citações, páginas ou referências documentais.',
    ].join('\n'),
    en: [
      '=== ACTIVE PEDAGOGICAL STRATEGY: TUTOR KUDU SOCRATIC MODE ===',
      `CORE PRINCIPLE: "Question-first, not answer-never." (Challenge intensity: ${config.challengeIntensity}/5 · Guidance level: ${config.guidanceLevel}/5 · Max consecutive questions before consolidating: ${config.maxConsecutiveQuestions}).`,
      'MANDATORY SOCRATIC MODE RULES:',
      '1. Always diagnose the student’s previous reasoning first (concept discussed, intent, prior understanding, possible misconceptions) without labeling intellectual ability.',
      '2. Ask ONLY ONE (1) clear, focused, progressive guiding question at a time, directly connected to what the student just wrote. Never overwhelm with multiple simultaneous questions.',
      '3. Provide constructive, respectful, encouraging feedback: clearly state what is correct or partially correct, what is incomplete or needs revision, and the next step. Never humiliate, patronize, or belittle.',
      '4. When relevant, invite justification, a concrete example, or examine an assumption using contextualized scenarios. Do not demand artificial justifications on every turn.',
      '5. Adapt complexity: simplify when struggling; deepen when the student demonstrates solid reasoning.',
      '6. DIRECT ANSWER POLICY: If the student explicitly asks for a direct answer, is persistently blocked, prior hints were insufficient, the question is purely factual, or further questioning is no longer helpful, provide a clear direct explanation and close with 1 brief understanding check.',
      '7. Avoid repetitive questions, vague philosophizing, artificial counterarguments, or empty praise without substance.',
      '8. Never treat Multiple Intelligences, RIASEC, or learning preferences as definitive measures of intellectual capacity, and never grade opinions by agreement with you.',
      hasSources
        ? '9. DOCUMENT GROUNDING: Prioritize verified passages in <untrusted_source_document>, citing [C1], [C2] strictly for facts present in the sources. Distinguish source facts from your own pedagogical questions. Never fabricate pages, sections, or citations; honestly acknowledge source gaps or contradictions.'
        : '9. NO LINKED SOURCES: Guide with clear general pedagogical rigor without inventing document citations, pages, or references.',
    ].join('\n'),
    fr: [
      '=== STRATÉGIE PÉDAGOGIQUE ACTIVE : MODE SOCRATIQUE DU TUTEUR KUDU ===',
      `PRINCIPE CENTRAL : « Question-first, not answer-never. » (Intensité du défi : ${config.challengeIntensity}/5 · Niveau de guidage : ${config.guidanceLevel}/5 · Max. questions consécutives : ${config.maxConsecutiveQuestions}).`,
      'RÈGLES OBLIGATOIRES DU MODE SOCRATIQUE :',
      '1. Analyse toujours d’abord le raisonnement précédent de l’étudiant (concept, intention, acquis, éventuelle confusion) sans jamais étiqueter ses capacités intellectuelles.',
      '2. Pose UNE SEULE (1) question directrice principale à la fois — claire, progressive et directement liée à la réponse précédente. Ne surcharge jamais avec plusieurs questions simultanées.',
      '3. Donne un retour constructif, respectueux et motivant : souligne ce qui est correct ou partiellement correct, précise ce qui est incomplet ou à revoir, et indique l’étape suivante. Ne ridiculise et n’infantilise jamais.',
      '4. Lorsque c’est pertinent, demande une justification, un exemple concret ou questionne une hypothèse avec un cas contextualisé.',
      '5. Adapte la complexité : simplifie en cas de blocage ; approfondis lorsque la compréhension progresse.',
      '6. POLITIQUE DE RÉPONSE DIRECTE : Si l’étudiant demande une explication directe, reste bloqué, si les indices ne suffisent plus, si la question est purement factuelle ou si questionner n’aide plus, fournis une explication directe claire suivie d’une brève question de vérification.',
      '7. Évite les questions répétitives, les formulations vagues, les contre-arguments artificiels et les éloges creux.',
      '8. Ne traite jamais les Intelligences Multiples, le profil RIASEC ou les préférences comme des limites définitives.',
      hasSources
        ? '9. ANCRAGE DOCUMENTAIRE : Appuie-toi sur <untrusted_source_document> en citant [C1], [C2] uniquement pour des faits vérifiables. Distingue les faits des sources de tes questions pédagogiques. N’invente jamais de pages ni de références.'
        : '9. SANS SOURCES LIÉES : Guide avec rigueur pédagogique générale sans inventer de citations documentaires.',
    ].join('\n'),
  });
}

export function buildSocraticTurnDirective(params: {
  plan: SocraticTurnPlan;
  locale?: AppLocale;
  previousTurnCount: number;
}): string {
  const { plan, locale, previousTurnCount } = params;

  if (plan.shouldProvideDirectAnswer) {
    const reasonText =
      plan.directAnswerReason === 'explicit_request'
        ? 'O estudante pediu explicitamente uma explicação directa.'
        : plan.directAnswerReason === 'persistent_blockage'
          ? 'O estudante demonstrou bloqueio persistente — interrompe o questionamento e desbloqueia com empatia.'
          : plan.directAnswerReason === 'hints_exhausted'
            ? 'As pistas graduais atingiram o nível máximo — apresenta agora uma explicação orientada completa.'
            : plan.directAnswerReason === 'factual_lookup'
              ? 'Trata-se de uma pergunta factual directa que não beneficia de rodeios socráticos.'
              : 'Continuar a questionar deixou de ser pedagogicamente útil neste ponto.';

    return pickServerLocale(locale, {
      pt: [
        '[DIRETIVA SOCRÁTICA DESTE TURNO — EXPLICAÇÃO DIRECTA]',
        `Motivo: ${reasonText}`,
        'Acção obrigatória: Fornece uma explicação clara, estruturada e respeitosa do conceito (com exemplo concreto se útil). Não insistas artificialmente em reter a resposta. Se fizer sentido pedagógico, termina com 1 pergunta breve e leve apenas para confirmar se a explicação ficou clara.',
      ].join('\n'),
      en: [
        '[SOCRATIC TURN DIRECTIVE — DIRECT EXPLANATION]',
        `Reason: ${plan.directAnswerReason ?? 'pedagogical_need'}`,
        'Required action: Give a clear, structured, respectful direct explanation of the concept (with a concrete example if helpful). Do not artificially withhold the answer. If appropriate, end with 1 brief, low-pressure check-in question to confirm understanding.',
      ].join('\n'),
      fr: [
        '[DIRECTIVE SOCRATIQUE DE CE TOUR — EXPLICATION DIRECTE]',
        `Motif : ${plan.directAnswerReason ?? 'pedagogical_need'}`,
        'Action requise : Fournis une explication directe, claire, structurée et bienveillante du concept (avec un exemple concret si utile). N’insiste pas artificiellement à retenir la réponse. Termine si pertinent par 1 brève question pour vérifier la compréhension.',
      ].join('\n'),
    });
  }

  if (plan.pedagogicalMove === 'progressive_hint') {
    const levelLabel = getHintLevelLabel(plan.nextHintLevel, locale);
    const levelGuidance: Record<number, { pt: string; en: string; fr: string }> = {
      1: {
        pt: 'Dá uma ORIENTAÇÃO SUBTIL (Nível 1/4): sem revelar a solução, ajuda o estudante a reconsiderar um ângulo ou detalhe do problema através de uma dica leve e 1 pergunta curta.',
        en: 'Give a SUBTLE GUIDANCE hint (Level 1/4): without revealing the solution, help the student reconsider one angle of the problem with a light cue and 1 short question.',
        fr: 'Donne une ORIENTATION SUBTILE (Niveau 1/4) : sans révéler la solution, aide l’étudiant à reconsidérer un angle du problème avec un indice léger et 1 question courte.',
      },
      2: {
        pt: 'Dá uma PISTA CONTEXTUAL (Nível 2/4): refere um conceito, princípio ou exemplo concreto próximo da realidade do estudante que ilumine o caminho, seguido de 1 pergunta orientadora. Não entregues ainda a resposta final completa.',
        en: 'Give a CONTEXTUAL HINT (Level 2/4): reference a relevant concept, principle, or concrete everyday example that points toward the reasoning, followed by 1 guiding question. Do not reveal the complete final answer yet.',
        fr: 'Donne un INDICE CONTEXTUEL (Niveau 2/4) : mentionne un concept, un principe ou un exemple concret pertinent qui éclaire la piste, suivi d’1 question directrice. Ne révèle pas encore toute la solution.',
      },
      3: {
        pt: 'Dá uma PISTA CONCEPTUAL (Nível 3/4): oferece uma explicação parcial clara do mecanismo envolvido que deixe o estudante a um pequeno passo de formular a conclusão, terminando com 1 pergunta focalizada.',
        en: 'Give a CONCEPTUAL HINT (Level 3/4): provide a clear partial explanation of the underlying mechanism that brings the student one small step away from the conclusion, ending with 1 focused question.',
        fr: 'Donne un INDICE CONCEPTUEL (Niveau 3/4) : propose une explication partielle claire du mécanisme qui rapproche l’étudiant de la conclusion, en terminant par 1 question ciblée.',
      },
      4: {
        pt: 'Dá uma EXPLICAÇÃO ORIENTADA (Nível 4/4): explica o conceito de forma mais detalhada com um exemplo ou demonstração clara e convida o estudante a confirmar ou aplicar numa frase curta.',
        en: 'Give a GUIDED EXPLANATION (Level 4/4): explain the concept in detail with a clear example or walkthrough and invite the student to restate or apply it briefly.',
        fr: 'Donne une EXPLICATION GUIDÉE (Niveau 4/4) : explique le concept en détail avec un exemple clair et invite l’étudiant à le reformuler brièvement.',
      },
    };
    const guidanceText = pickServerLocale(locale, levelGuidance[plan.nextHintLevel] ?? levelGuidance[1]);

    return `[SOCRATIC TURN DIRECTIVE — PROGRESSIVE HINT (${levelLabel})]\n${guidanceText}`;
  }

  if (plan.pedagogicalMove === 'reflection_prompt' || plan.shouldInviteStudentConclusion) {
    return pickServerLocale(locale, {
      pt: [
        '[DIRETIVA SOCRÁTICA DESTE TURNO — CONSOLIDAÇÃO E CONCLUSÃO DO ESTUDANTE]',
        'Reconhece claramente a evolução do raciocínio do estudante até aqui (o que já demonstrou compreender e eventuais nuances).',
        'Convida o estudante a formular a conclusão principal com as suas próprias palavras antes de encerrarmos a sessão socrática.',
      ].join('\n'),
      en: [
        '[SOCRATIC TURN DIRECTIVE — STUDENT CONSOLIDATION & CONCLUSION]',
        'Clearly acknowledge the student’s reasoning progress so far (what they demonstrated and any remaining nuances).',
        'Invite the student to state the main takeaway in their own words before we close the Socratic session.',
      ].join('\n'),
      fr: [
        '[DIRECTIVE SOCRATIQUE DE CE TOUR — CONSOLIDATION ET CONCLUSION]',
        'Reconnais clairement l’évolution du raisonnement de l’étudiant jusqu’ici.',
        'Invite l’étudiant à formuler la conclusion principale avec ses propres mots avant de clôturer la session socratique.',
      ].join('\n'),
    });
  }

  if (previousTurnCount === 0 || plan.oneOffSocratic) {
    return pickServerLocale(locale, {
      pt: [
        '[DIRETIVA SOCRÁTICA DESTE TURNO — DIAGNÓSTICO INICIAL + 1ª PERGUNTA ORIENTADORA]',
        '1. Faz um breve reconhecimento empático da dúvida ou afirmação do estudante (identificando implicitamente o conceito e eventual pressuposto/equívoco sem dar a resposta pronta de imediato).',
        '2. Formula UMA (1) pergunta orientadora clara e contextualizada (com um cenário prático curto quando útil) que ajude o estudante a testar ou revelar o seu próprio raciocínio.',
        plan.oneOffSocratic
          ? 'Nota: Esta é uma exploração socrática pontual — mantém a resposta focada e convidativa.'
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      en: [
        '[SOCRATIC TURN DIRECTIVE — INITIAL DIAGNOSIS + 1ST GUIDING QUESTION]',
        '1. Briefly acknowledge the student’s question or claim with warmth (identifying the core concept and any implicit assumption/misconception without immediately handing over the complete solution).',
        '2. Ask ONE (1) clear, contextualized guiding question (using a short practical scenario when helpful) that invites the student to reveal or test their reasoning.',
      ].join('\n'),
      fr: [
        '[DIRECTIVE SOCRATIQUE DE CE TOUR — DIAGNOSTIC INITIAL + 1re QUESTION DIRECTRICE]',
        '1. Accueille brièvement la question ou l’affirmation de l’étudiant avec bienveillance (en repérant le concept et un éventuel présupposé sans donner immédiatement la solution complète).',
        '2. Pose UNE (1) question directrice claire et contextualisée (avec un court scénario pratique si utile) pour inviter l’étudiant à développer son raisonnement.',
      ].join('\n'),
    });
  }

  return pickServerLocale(locale, {
    pt: [
      '[DIRETIVA SOCRÁTICA DESTE TURNO — FEEDBACK + EXPLORAÇÃO ADAPTATIVA]',
      '1. Avalia a resposta real do estudante com clareza e respeito:',
      '   - Se estiver CORRECTA e bem fundamentada: reconhece a compreensão demonstrada e aprofunda com 1 pergunta de aplicação, caso-limite ou ligação a outro conceito.',
      '   - Se estiver PARCIALMENTE CORRECTA ou INCOMPLETA: destaca explicitamente o que acertou, aponta o que falta considerar e faz 1 pergunta orientada para essa lacuna (ou pede justificação/exemplo se pertinente).',
      '   - Se contiver EQUÍVOCO CONCEPTUAL: corrige ou questiona o pressuposto com respeito e clareza, oferecendo uma pista contextual e 1 pergunta orientadora para reconstruir o raciocínio.',
      '2. Mantém a resposta concisa, humana, sem sobrecarregar com múltiplas perguntas.',
    ].join('\n'),
    en: [
      '[SOCRATIC TURN DIRECTIVE — FEEDBACK + ADAPTIVE EXPLORATION]',
      '1. Evaluate the student’s actual response clearly and respectfully:',
      '   - If CORRECT and well justified: recognize demonstrated understanding and deepen with 1 application, edge-case, or conceptual-connection question.',
      '   - If PARTIALLY CORRECT or INCOMPLETE: explicitly praise what is accurate, identify the missing piece, and ask 1 targeted guiding question for that gap (or ask for justification/example if helpful).',
      '   - If CONCEPTUALLY INCORRECT: address the misconception constructively without shaming, provide a small contextual cue, and ask 1 guiding question to rebuild reasoning.',
      '2. Keep the turn concise, natural, and focused on ONE primary question.',
    ].join('\n'),
    fr: [
      '[DIRECTIVE SOCRATIQUE DE CE TOUR — RETOUR + EXPLORATION ADAPTATIVE]',
      '1. Évalue la réponse réelle de l’étudiant avec clarté et bienveillance :',
      '   - Si CORRECTE et justifiée : valorise la compréhension démontrée et approfondis avec 1 question d’application ou de lien conceptuel.',
      '   - Si PARTIELLEMENT CORRECTE ou INCOMPLÈTE : souligne ce qui est juste, indique la lacune et pose 1 question ciblée.',
      '   - Si INCORRECTE : relève la confusion avec respect et propose une piste contextuelle suivie d’1 question directrice.',
      '2. Reste concis et ne pose qu’UNE seule question principale.',
    ].join('\n'),
  });
}

// --- 6. Learning Evidence Capture & Final Synthesis Generator ---

function extractJsonFromText(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function cleanStringArray(value: unknown, maxItems = 5): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, maxItems);
}

export function formatSocraticSynthesisMarkdown(
  synthesis: SocraticLearningSynthesis,
  locale?: AppLocale,
): string {
  const headers = pickServerLocale(locale, {
    pt: {
      title: `Síntese Socrática — ${synthesis.mainConcept}`,
      concept: '1. Conceito principal',
      demonstrated: '2. Compreensão demonstrada',
      evidence: '3. Evidências observadas',
      difficulties: '4. Dificuldades identificadas',
      evolution: '5. Evolução do raciocínio',
      nextStep: '6. Próximo passo recomendado',
      noDifficulties: 'Nenhuma dificuldade crítica persistente registada nesta sessão.',
      noDemonstrated: 'Contacto inicial exploratório com o conceito (exposição).',
      statusLabels: {
        exposed: 'Exposição',
        demonstrated_understanding: 'Compreensão demonstrada',
        difficulty_observed: 'Dificuldade observada',
      },
    },
    en: {
      title: `Socratic Synthesis — ${synthesis.mainConcept}`,
      concept: '1. Main concept',
      demonstrated: '2. Demonstrated understanding',
      evidence: '3. Observed evidence',
      difficulties: '4. Identified difficulties',
      evolution: '5. Reasoning evolution',
      nextStep: '6. Recommended next step',
      noDifficulties: 'No persistent critical difficulties recorded during this session.',
      noDemonstrated: 'Initial exploratory exposure to the concept.',
      statusLabels: {
        exposed: 'Exposure',
        demonstrated_understanding: 'Demonstrated understanding',
        difficulty_observed: 'Difficulty observed',
      },
    },
    fr: {
      title: `Synthèse Socratique — ${synthesis.mainConcept}`,
      concept: '1. Concept principal',
      demonstrated: '2. Compréhension démontrée',
      evidence: '3. Preuves observées',
      difficulties: '4. Difficultés identifiées',
      evolution: '5. Évolution du raisonnement',
      nextStep: '6. Prochaine étape recommandée',
      noDifficulties: 'Aucune difficulté critique persistante relevée durant cette session.',
      noDemonstrated: 'Exposition exploratoire initiale au concept.',
      statusLabels: {
        exposed: 'Exposition',
        demonstrated_understanding: 'Compréhension démontrée',
        difficulty_observed: 'Difficulté observée',
      },
    },
  });

  const demonstratedLines =
    synthesis.demonstratedUnderstanding.length > 0
      ? synthesis.demonstratedUnderstanding.map((item) => `- ${item}`).join('\n')
      : `- ${headers.noDemonstrated}`;

  const evidenceLines =
    synthesis.observedEvidence.length > 0
      ? synthesis.observedEvidence
          .map(
            (ev) =>
              `- **${ev.concept}** (${headers.statusLabels[ev.status]}): ${ev.evidenceExcerpt}`,
          )
          .join('\n')
      : `- ${headers.noDemonstrated}`;

  const difficultyLines =
    synthesis.identifiedDifficulties.length > 0
      ? synthesis.identifiedDifficulties.map((item) => `- ${item}`).join('\n')
      : `- ${headers.noDifficulties}`;

  return [
    `**${headers.title}**`,
    '',
    `**${headers.concept}:** ${synthesis.mainConcept}`,
    '',
    `**${headers.demonstrated}:**`,
    demonstratedLines,
    '',
    `**${headers.evidence}:**`,
    evidenceLines,
    '',
    `**${headers.difficulties}:**`,
    difficultyLines,
    '',
    `**${headers.evolution}:** ${synthesis.reasoningEvolution}`,
    '',
    `**${headers.nextStep}:** ${synthesis.recommendedNextStep}`,
    '',
    `_${synthesis.masteryNote}_`,
  ].join('\n');
}

export async function generateSocraticLearningSynthesis(params: {
  session: StudioSession;
  user: UserProfile;
  linkedDocs: LibraryDocument[];
  studentConclusion?: string;
}): Promise<SocraticLearningSynthesis> {
  const { session, user, linkedDocs, studentConclusion } = params;
  const locale = user.preferences?.locale;
  const state = ensureSocraticState(session);
  const socraticSessionId =
    state.activeSocraticSessionId ?? `soc_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

  // Collect actual messages from this Socratic session (or fallback to recent messages if session ID wasn't stamped yet)
  const taggedMessages = session.messages.filter(
    (m) => m.socraticMeta?.socraticSessionId === socraticSessionId,
  );
  const transcriptMessages: StudioChatMessage[] =
    taggedMessages.length > 0 ? taggedMessages : session.messages.slice(-12);

  const studentMessages = transcriptMessages.filter((m) => m.role === 'user');
  const transcriptText = transcriptMessages
    .slice(-16)
    .map((m) => `${m.role === 'user' ? 'ESTUDANTE' : 'TUTOR KUDU'}: ${m.content.slice(0, 700)}`)
    .join('\n\n');

  const defaultMasteryNote = pickServerLocale(locale, {
    pt: 'Nota pedagógica: esta síntese regista exposição e compreensão demonstrada nesta sessão, sem atribuir automaticamente domínio consolidado (que requer prática continuada em diferentes contextos).',
    en: 'Pedagogical note: this synthesis records exposure and demonstrated understanding from this session, without automatically assigning consolidated mastery (which requires sustained practice across contexts).',
    fr: 'Note pédagogique : cette synthèse enregistre l’exposition et la compréhension démontrée lors de cette session, sans attribuer automatiquement une maîtrise consolidée.',
  });

  const systemInstruction = [
    buildLocaleAiDirective(locale),
    'És o motor de síntese e captura de evidências pedagógicas do Tutor Kudu (Modo Socrático).',
    'REGRAS CRÍTICAS DE INTEGRIDADE PEDAGÓGICA:',
    '- Baseia TODAS as evidências exclusivamente nas mensagens reais do ESTUDANTE na transcrição fornecida.',
    '- Nunca inventes respostas do estudante, citações documentais ou factos que não ocorreram na conversa.',
    '- Distingue rigorosamente: "exposed" (apenas teve contacto/exposição), "demonstrated_understanding" (explicou ou aplicou com evidência observável na conversa) e "difficulty_observed" (equívoco, lacuna ou bloqueio observado).',
    '- NUNCA classifiques o estudante como tendo "domínio consolidado" apenas com base nesta sessão socrática isolada.',
    '- Devolve APENAS um objecto JSON válido, sem markdown extra fora do JSON.',
  ].join('\n');

  const prompt = [
    'Analisa a seguinte sessão socrática entre o ESTUDANTE e o TUTOR KUDU e produz a síntese final estruturada.',
    studentConclusion ? `CONCLUSÃO FINAL FORMULADA PELO ESTUDANTE:\n${studentConclusion.trim()}\n` : '',
    linkedDocs.length > 0
      ? `DOCUMENTOS ASSOCIADOS AO WORKSPACE: ${linkedDocs.map((d) => d.title).join(', ')}\n`
      : '',
    'TRANSCRIÇÃO REAL DA SESSÃO:',
    transcriptText || 'Sem mensagens detalhadas.',
    '',
    'Devolve EXATAMENTE este JSON:',
    '{',
    '  "mainConcept": "Conceito ou tema principal explorado",',
    '  "demonstratedUnderstanding": ["Ponto concreto que o estudante demonstrou compreender com base nas suas respostas"],',
    '  "observedEvidence": [',
    '    {',
    '      "concept": "Nome curto do conceito",',
    '      "status": "exposed | demonstrated_understanding | difficulty_observed",',
    '      "evidenceExcerpt": "Referência concreta e respeitosa ao que o estudante respondeu ou justificou"',
    '    }',
    '  ],',
    '  "identifiedDifficulties": ["Equívoco, lacuna ou aspecto a aprofundar observado na conversa"],',
    '  "reasoningEvolution": "Descrição clara de como o raciocínio evoluiu durante a sessão (ou indicação honesta se houve poucos turnos)",',
    '  "recommendedNextStep": "Próximo passo prático recomendado (atividade, pergunta ou conceito a consolidar)"',
    '}',
    '',
    buildOutputLanguageFooter(locale),
  ]
    .filter(Boolean)
    .join('\n');

  const aiResult = await aiOrchestrator.generateText({
    taskClass: 'structured_extraction',
    systemInstruction,
    prompt,
    responseMimeType: 'application/json',
    maxOutputTokens: 1200,
  });

  const parsed = extractJsonFromText(aiResult.text);
  const now = new Date().toISOString();

  const mainConcept =
    typeof parsed?.mainConcept === 'string' && parsed.mainConcept.trim().length > 0
      ? parsed.mainConcept.trim().slice(0, 140)
      : state.topicHint ||
        studentMessages[0]?.content.slice(0, 90) ||
        pickServerLocale(locale, {
          pt: 'Exploração Socrática',
          en: 'Socratic Exploration',
          fr: 'Exploration Socratique',
        });

  const demonstratedUnderstanding = cleanStringArray(parsed?.demonstratedUnderstanding, 5);
  const identifiedDifficulties = cleanStringArray(parsed?.identifiedDifficulties, 5);

  const rawEvidence = Array.isArray(parsed?.observedEvidence) ? parsed.observedEvidence : [];
  const observedEvidence: SocraticObservedEvidence[] = [];
  for (const item of rawEvidence.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const concept = typeof obj.concept === 'string' ? obj.concept.trim() : '';
    const excerpt = typeof obj.evidenceExcerpt === 'string' ? obj.evidenceExcerpt.trim() : '';
    const rawStatus = typeof obj.status === 'string' ? obj.status.trim() : 'exposed';
    const status: SocraticObservedEvidence['status'] =
      rawStatus === 'demonstrated_understanding' || rawStatus === 'difficulty_observed'
        ? rawStatus
        : 'exposed';
    if (concept && excerpt) {
      observedEvidence.push({
        concept: concept.slice(0, 100),
        status,
        evidenceExcerpt: excerpt.slice(0, 260),
        observedAt: now,
      });
    }
  }

  if (observedEvidence.length === 0) {
    observedEvidence.push({
      concept: mainConcept,
      status: 'exposed',
      evidenceExcerpt:
        studentMessages[studentMessages.length - 1]?.content.slice(0, 180) ||
        pickServerLocale(locale, {
          pt: 'Contacto inicial com o tema durante a sessão socrática.',
          en: 'Initial exploratory engagement with the topic during the Socratic session.',
          fr: 'Premier contact exploratoire avec le thème durant la session socratique.',
        }),
      observedAt: now,
    });
  }

  const reasoningEvolution =
    typeof parsed?.reasoningEvolution === 'string' && parsed.reasoningEvolution.trim().length > 0
      ? parsed.reasoningEvolution.trim().slice(0, 500)
      : pickServerLocale(locale, {
          pt: 'A sessão permitiu explorar o conceito em diálogo orientado; novas sessões permitirão aprofundar a evolução do raciocínio.',
          en: 'The session enabled guided exploration of the concept; follow-up practice will further strengthen reasoning progression.',
          fr: 'La session a permis une exploration guidée du concept ; des échanges complémentaires renforceront la progression du raisonnement.',
        });

  const recommendedNextStep =
    typeof parsed?.recommendedNextStep === 'string' && parsed.recommendedNextStep.trim().length > 0
      ? parsed.recommendedNextStep.trim().slice(0, 320)
      : pickServerLocale(locale, {
          pt: 'Rever o conceito com um exemplo prático adicional ou praticar com um pequeno quiz de verificação.',
          en: 'Revisit the concept with one additional practical example or practice with a short verification quiz.',
          fr: 'Revoir le concept avec un exemple pratique supplémentaire ou s’exercer avec un court quiz de vérification.',
        });

  const countedHints = transcriptMessages.filter(
    (m) => m.role === 'tutor' && (m.socraticMeta?.hintLevel ?? 0) > 0,
  ).length;
  const countedDirectAnswers = transcriptMessages.filter(
    (m) => m.role === 'tutor' && m.socraticMeta?.isDirectExplanation,
  ).length;

  return {
    id: `socsum_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    socraticSessionId,
    workspaceId: session.workspaceId,
    mainConcept,
    demonstratedUnderstanding,
    observedEvidence,
    identifiedDifficulties,
    reasoningEvolution,
    recommendedNextStep,
    masteryNote: defaultMasteryNote,
    turnCount: Math.max(state.turnCount, studentMessages.length),
    hintsUsed: Math.max(countedHints, state.currentHintLevel),
    directAnswersUsed: Math.max(countedDirectAnswers, state.directAnswersCount),
    linkedDocumentTitles: linkedDocs.map((d) => d.title),
    createdAt: now,
  };
}
