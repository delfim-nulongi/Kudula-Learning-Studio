/**
 * Kudula User Intelligence (KUI — KUDULA-STR-005)
 * Phase 2 — Behavioral Learning Intelligence Engine
 *
 * Enforces strict multi-signal rules (§5.3):
 * - NEVER creates hypotheses from a single click or isolated event.
 * - Minimum threshold: MIN_SIGNALS_FOR_INFERENCE = 3 within 30 days.
 * - Strictly separates `declared`, `observed`, and `inferred` layers.
 * - Never auto-promotes `inferred` hypotheses to `validated` (reserved for Phase 3).
 */
import crypto from 'node:crypto';
import type {
  KuiBehavioralEvent,
  KuiDeclaredPreferences,
  KuiInferenceKind,
  KuiInferredHypothesis,
  KuiObservedSummary,
} from '../../../src/types/contracts.ts';
import { getFormatLabel } from './assessmentCatalog.ts';

export const KUI_BEHAVIORAL_WINDOW_DAYS = 30;
export const KUI_MIN_SIGNALS_FOR_INFERENCE = 3;

const FORMAT_SIGNAL_LABELS: Record<string, string> = {
  audio_voice: 'Áudio & Voz',
  visual_diagrams: 'Mapas & Diagramas',
  text: 'Leitura Estruturada',
  practical_examples: 'Exemplos Práticos',
  interactive_exercises: 'Exercícios Práticos',
  step_by_step: 'Passo a Passo',
  ai_conversation: 'Conversa com o Tutor',
  projects: 'Projectos Aplicados',
  summary: 'Resumo em 3 Níveis',
  mindmap: 'Mapa Mental',
  listen: 'Modo Ouvir',
  comparison: 'Comparação de Fontes',
};

function mapEventToCanonicalFormat(event: KuiBehavioralEvent): string | null {
  if (event.eventType === 'voice_session_completed') return 'audio_voice';
  if (event.eventType === 'mindmap_generated') return 'visual_diagrams';
  if (event.eventType === 'summary_generated') return 'step_by_step';
  if (event.eventType === 'tutor_example') return 'practical_examples';
  if (event.eventType === 'tutor_exercise') return 'interactive_exercises';
  if (event.eventType === 'tutor_simplify') return 'step_by_step';
  if (event.eventType === 'tutor_question') return 'ai_conversation';
  if (event.eventType === 'format_selected') {
    const raw = String(event.properties.format ?? '').trim();
    if (!raw) return null;
    if (raw === 'listen' || raw === 'audio') return 'audio_voice';
    if (raw === 'mindmap' || raw === 'graph') return 'visual_diagrams';
    if (raw === 'summary') return 'step_by_step';
    if (raw === 'examples') return 'practical_examples';
    if (raw === 'comparison') return 'visual_diagrams';
    return raw;
  }
  return null;
}

export function computeObservedSummary(events: KuiBehavioralEvent[]): KuiObservedSummary {
  const cutoff = Date.now() - KUI_BEHAVIORAL_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const recent = events.filter((e) => Date.parse(e.timestamp) >= cutoff);

  const formatCounts = new Map<string, number>();
  const supportCounts = {
    simplify: 0,
    example: 0,
    exercise: 0,
    compare: 0,
    voiceSessions: 0,
    summaries: 0,
    mindmaps: 0,
    artifacts: 0,
  };

  for (const event of recent) {
    const mappedFormat = mapEventToCanonicalFormat(event);
    if (mappedFormat) {
      formatCounts.set(mappedFormat, (formatCounts.get(mappedFormat) ?? 0) + 1);
    }

    switch (event.eventType) {
      case 'tutor_simplify':
        supportCounts.simplify++;
        break;
      case 'tutor_example':
        supportCounts.example++;
        break;
      case 'tutor_exercise':
        supportCounts.exercise++;
        break;
      case 'tutor_compare':
        supportCounts.compare++;
        break;
      case 'voice_session_completed':
        supportCounts.voiceSessions++;
        break;
      case 'summary_generated':
        supportCounts.summaries++;
        break;
      case 'mindmap_generated':
        supportCounts.mindmaps++;
        break;
      case 'artifact_saved':
        supportCounts.artifacts++;
        break;
      default:
        break;
    }
  }

  const topUsedFormats = Array.from(formatCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([format, count]) => ({
      format,
      label: FORMAT_SIGNAL_LABELS[format] ?? getFormatLabel(format),
      count,
    }));

  return {
    epistemicState: 'observed',
    totalSignals: recent.length,
    windowDays: KUI_BEHAVIORAL_WINDOW_DAYS,
    topUsedFormats,
    supportCounts,
    lastEventAt: recent[0]?.timestamp,
  };
}

interface CandidateHypothesis {
  kind: KuiInferenceKind;
  title: string;
  description: string;
  confidence: number;
  signalCount: number;
  originSignals: string[];
  declaredValue?: string;
  observedValue?: string;
  tutorAdaptationHint: string;
}

/**
 * Evaluates multi-signal patterns comparing Declared preferences vs Observed behavior.
 * Only produces hypotheses when signalCount >= KUI_MIN_SIGNALS_FOR_INFERENCE (3).
 */
export function evaluateBehavioralHypotheses(input: {
  userId: string;
  declared: KuiDeclaredPreferences;
  observed: KuiObservedSummary;
  existingInferences: KuiInferredHypothesis[];
}): {
  updated: KuiInferredHypothesis[];
  newlyCreated: KuiInferredHypothesis[];
} {
  const { userId, declared, observed, existingInferences } = input;
  const candidates: CandidateHypothesis[] = [];

  // 1. Declared vs Observed dominant format contrast
  const topFormat = observed.topUsedFormats[0];
  if (
    topFormat &&
    topFormat.count >= KUI_MIN_SIGNALS_FOR_INFERENCE &&
    !declared.preferredFormats.includes(topFormat.format as KuiDeclaredPreferences['preferredFormats'][number])
  ) {
    const declaredLabel =
      declared.preferredFormats.length > 0
        ? declared.preferredFormats.slice(0, 2).map((fmt) => getFormatLabel(fmt)).join(', ')
        : 'Não declarado';
    const confidence = Math.min(0.9, Number((0.55 + topFormat.count * 0.06).toFixed(2)));
    candidates.push({
      kind: 'declared_vs_observed_format',
      title: `Forte adesão observada a ${topFormat.label}`,
      description: `Declaraste preferência por ${declaredLabel}, mas nas últimas sessões recorreste ${topFormat.count} vezes a ${topFormat.label}. O Tutor Kudu equilibra ambos os estilos silenciosamente.`,
      confidence,
      signalCount: topFormat.count,
      originSignals: [`${topFormat.count} interacções com ${topFormat.label} nos últimos ${observed.windowDays} dias`],
      declaredValue: declaredLabel,
      observedValue: topFormat.label,
      tutorAdaptationHint: `Combinar a preferência declarada (${declaredLabel}) com elementos de ${topFormat.label}, dado o padrão recorrente observado.`,
    });
  }

  // 2. Recurring pedagogical support style (examples / simplify / exercises)
  const supportEntries: Array<{ key: 'example' | 'simplify' | 'exercise'; label: string; count: number; hint: string }> = [
    {
      key: 'example',
      label: 'exemplos concretos',
      count: observed.supportCounts.example,
      hint: 'Incluir logo um exemplo concreto e aplicado em cada explicação do Tutor Kudu.',
    },
    {
      key: 'simplify',
      label: 'explicações mais simples e progressivas',
      count: observed.supportCounts.simplify,
      hint: 'Começar sempre pela intuição simples e frases curtas antes de introduzir termos técnicos.',
    },
    {
      key: 'exercise',
      label: 'prática imediata com exercícios',
      count: observed.supportCounts.exercise,
      hint: 'Fechar explicações-chave com uma micro-pergunta ou exercício curto de consolidação.',
    },
  ];

  const topSupport = supportEntries.sort((a, b) => b.count - a.count)[0];
  if (topSupport && topSupport.count >= KUI_MIN_SIGNALS_FOR_INFERENCE) {
    const confidence = Math.min(0.92, Number((0.58 + topSupport.count * 0.06).toFixed(2)));
    candidates.push({
      kind: 'recurring_support_style',
      title: `Padrão recorrente por ${topSupport.label}`,
      description: `Pediste ${topSupport.label} em ${topSupport.count} momentos recentes. O Tutor Kudu passa a antecipar este formato nas próximas respostas.`,
      confidence,
      signalCount: topSupport.count,
      originSignals: [`${topSupport.count} pedidos recorrentes de ${topSupport.label}`],
      observedValue: topSupport.label,
      tutorAdaptationHint: topSupport.hint,
    });
  }

  // 3. Voice modality affinity (Kudu Voice + Listen mode)
  const audioFormatSignals =
    observed.topUsedFormats.find((f) => f.format === 'audio_voice')?.count ?? 0;
  const totalVoiceSignals = Math.max(audioFormatSignals, observed.supportCounts.voiceSessions);
  if (totalVoiceSignals >= KUI_MIN_SIGNALS_FOR_INFERENCE) {
    const confidence = Math.min(0.9, Number((0.56 + totalVoiceSignals * 0.07).toFixed(2)));
    candidates.push({
      kind: 'voice_modality_affinity',
      title: 'Alta receptividade a aprendizagem por Áudio e Voz',
      description: `Foram observadas ${totalVoiceSignals} utilizações recentes de Modo Ouvir ou Kudu Voice. As explicações estão afinadas para fluidez oral e síntese audível.`,
      confidence,
      signalCount: totalVoiceSignals,
      originSignals: [`${totalVoiceSignals} sessões/interacções de áudio e voz`],
      observedValue: 'Áudio & Kudu Voice',
      tutorAdaptationHint: 'Manter explicações fluidas, naturais para leitura em voz alta e com ritmo conversacional.',
    });
  }

  // 4. Structured synthesis affinity (summaries + mindmaps + saved artifacts)
  const synthesisSignals =
    observed.supportCounts.summaries +
    observed.supportCounts.mindmaps +
    observed.supportCounts.artifacts;
  if (synthesisSignals >= KUI_MIN_SIGNALS_FOR_INFERENCE) {
    const confidence = Math.min(0.91, Number((0.56 + synthesisSignals * 0.05).toFixed(2)));
    candidates.push({
      kind: 'structured_synthesis_affinity',
      title: 'Preferência prática por síntese estruturada e mapas',
      description: `Geraste ou guardaste ${synthesisSignals} resumos, mapas ou artefactos recentemente. O Tutor prioriza sínteses claras com tópicos accionáveis.`,
      confidence,
      signalCount: synthesisSignals,
      originSignals: [
        `${observed.supportCounts.summaries} resumos`,
        `${observed.supportCounts.mindmaps} mapas mentais`,
        `${observed.supportCounts.artifacts} artefactos guardados`,
      ].filter((s) => !s.startsWith('0 ')),
      observedValue: 'Sínteses & Mapas',
      tutorAdaptationHint: 'Entregar respostas bem estruturadas com síntese-chave no topo e pontos claros.',
    });
  }

  const now = new Date().toISOString();
  const byKind = new Map(existingInferences.map((item) => [item.kind, item]));
  const updated: KuiInferredHypothesis[] = [];
  const newlyCreated: KuiInferredHypothesis[] = [];

  for (const candidate of candidates) {
    const existing = byKind.get(candidate.kind);
    if (existing) {
      // Preserve user's explicit dismissal or acceptance decision
      const next: KuiInferredHypothesis = {
        ...existing,
        title: candidate.title,
        description: candidate.description,
        confidence: candidate.confidence,
        signalCount: candidate.signalCount,
        originSignals: candidate.originSignals,
        declaredValue: candidate.declaredValue,
        observedValue: candidate.observedValue,
        tutorAdaptationHint: candidate.tutorAdaptationHint,
        updatedAt: now,
      };
      updated.push(next);
    } else {
      const created: KuiInferredHypothesis = {
        id: `kui_inf_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
        userId,
        kind: candidate.kind,
        title: candidate.title,
        description: candidate.description,
        epistemicState: 'inferred',
        confidence: candidate.confidence,
        signalCount: candidate.signalCount,
        minSignalsRequired: KUI_MIN_SIGNALS_FOR_INFERENCE,
        windowDays: observed.windowDays,
        originSignals: candidate.originSignals,
        declaredValue: candidate.declaredValue,
        observedValue: candidate.observedValue,
        tutorAdaptationHint: candidate.tutorAdaptationHint,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };
      updated.push(created);
      newlyCreated.push(created);
    }
  }

  return { updated, newlyCreated };
}
