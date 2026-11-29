/**
 * Kudula Voice — Provider-Independent Real-Time Voice Architecture Contracts
 *
 * Gemini Live API is strictly a replaceable real-time voice communication layer.
 * User identity, permissions, pedagogical rules, Smart Library grounding,
 * session persistence, and voice minute accounting belong exclusively to Kudula.
 */
import type {
  AIProviderId,
  AppLocale,
  KuduVoiceMode,
  KuduVoiceModeInfo,
  KuduVoiceName,
  KuduVoiceVisualAid,
  KuduVoiceVoicePreset,
  StudioCitation,
} from '../../../src/types/contracts.ts';

export const KUDU_VOICE_PRESETS: KuduVoiceVoicePreset[] = [
  {
    id: 'Zephyr',
    label: 'Nádia · Suave & Clara',
    persona: 'Voz feminina natural e acolhedora',
    tone: 'Calma, didática e articulada',
  },
  {
    id: 'Kore',
    label: 'Inês · Expressiva & Firme',
    persona: 'Voz feminina nítida e equilibrada',
    tone: 'Excelente para explicações estruturadas',
  },
  {
    id: 'Puck',
    label: 'Mateus · Dinâmico & Próximo',
    persona: 'Voz masculina conversacional',
    tone: 'Ideal para estudo interactivo e exemplos',
  },
  {
    id: 'Charon',
    label: 'Lucas · Sereno & Académico',
    persona: 'Voz masculina pausada e profunda',
    tone: 'Focada em síntese teórica e revisão',
  },
  {
    id: 'Fenrir',
    label: 'Tiago · Directo & Socrático',
    persona: 'Voz masculina assertiva',
    tone: 'Ótima para treino de raciocínio crítico',
  },
];

/**
 * Staged Kudu Voice capability registry:
 * - V1 & V2: Active in this release
 * - V3, V4, V5: Architectural contracts prepared for progressive rollout
 */
export const KUDU_VOICE_MODES: KuduVoiceModeInfo[] = [
  {
    id: 'document_study',
    versionTag: 'V2',
    title: 'Smart Library Voice',
    description:
      'Conversação em tempo real ancorada nos documentos ligados do workspace, com citações e apoio visual no ecrã.',
    status: 'active',
    requiresDocuments: true,
  },
  {
    id: 'tutor_contextual',
    versionTag: 'V1',
    title: 'Tutor Kudu Contextual',
    description:
      'Explicações adaptadas ao seu perfil, idioma e metas de estudo, com interrupção natural e continuidade em texto.',
    status: 'active',
    requiresDocuments: false,
  },
  {
    id: 'oral_assessment',
    versionTag: 'V3',
    title: 'Learning Voice',
    description:
      'Prática oral estruturada (explicar para aprender), exercícios guiados passo a passo e verificação oral com feedback pedagógico e evidências de aprendizagem.',
    status: 'active',
    requiresDocuments: false,
  },
  {
    id: 'career_coaching',
    versionTag: 'V4',
    title: 'Career Voice (Entrevistas & Idiomas)',
    description: 'Simulação de entrevistas, prática conversacional de línguas e orientação profissional.',
    status: 'planned_future',
    requiresDocuments: false,
  },
  {
    id: 'corporate_training',
    versionTag: 'V5',
    title: 'Corporate Voice (Formação Empresarial)',
    description: 'Treino organizacional, onboarding assistido e simulações de decisão corporativa.',
    status: 'planned_future',
    requiresDocuments: false,
  },
];

export interface VoiceToolExecutionContext {
  searchLinkedDocuments: (query: string) =>
    | {
        found: boolean;
        summary: string;
        citations: StudioCitation[];
        visualAids: KuduVoiceVisualAid[];
      }
    | Promise<{
        found: boolean;
        summary: string;
        citations: StudioCitation[];
        visualAids: KuduVoiceVisualAid[];
      }>;
  projectVisualAid: (input: {
    kind: 'concept' | 'formula' | 'example';
    title: string;
    body: string;
    subtitle?: string;
  }) => KuduVoiceVisualAid;
}

export interface RealtimeVoiceCallbacks {
  onAudioChunk: (base64Pcm24k: string) => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onTurnComplete: () => void;
  onInterrupted: () => void;
  onVisualAid: (aid: KuduVoiceVisualAid) => void;
  onCitation: (citation: StudioCitation) => void;
  onError: (message: string, recoverable: boolean) => void;
  onClose: (reason?: string) => void;
}

export interface RealtimeVoiceConnectOptions {
  voiceName: KuduVoiceName;
  locale: AppLocale;
  systemInstruction: string;
  enableDocumentTools: boolean;
  toolsContext: VoiceToolExecutionContext;
  callbacks: RealtimeVoiceCallbacks;
}

export interface RealtimeVoiceBridge {
  sendPcm16kAudio: (base64Pcm16k: string) => void;
  sendTextHint: (text: string) => void;
  close: () => void;
}

export interface RealtimeVoiceAdapter {
  readonly providerId: AIProviderId;
  readonly modelId: string;
  isConfigured: () => boolean;
  connect: (options: RealtimeVoiceConnectOptions) => Promise<RealtimeVoiceBridge>;
}
