import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  BookmarkPlus,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  PhoneOff,
  Play,
  Presentation,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { KuduCompanion } from '@/src/components/kudu/KuduCompanion';
import { Button } from '@/src/components/ui/Button';
import { getReadableApiError, kudulaApi } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { emitKuduEvent } from '@/src/lib/kudu/kuduEventBus';
import { KuduVoiceRealtimeClient } from '@/src/lib/voice/kuduVoiceClient';
import { useApp } from '@/src/stores/appContext';
import type {
  KuduVoiceCapabilities,
  KuduVoiceConnectionState,
  KuduVoiceMode,
  KuduVoiceName,
  KuduVoiceSessionRecord,
  KuduVoiceTranscriptTurn,
  KuduVoiceVisualAid,
  LearningVoiceAvailableContextsResponse,
  LearningVoiceContextInput,
  LearningVoiceSessionData,
  LibraryDocument,
  StudioCitation,
  StudioSession,
  UserProfile,
} from '@/src/types/contracts';
import { VisualAidCard } from '../visualBoard/VisualAidCard';
import {
  LearningVoiceSetupPanel,
  type LearningVoiceSetupState,
} from './LearningVoiceSetupPanel';
import { LearningVoiceSummaryCard } from './LearningVoiceSummaryCard';

interface KuduVoiceExperienceProps {
  workspaceId: string;
  activeTab: string;
  activeDocument: LibraryDocument | null;
  linkedDocuments: LibraryDocument[];
  user: UserProfile | null;
  open: boolean;
  launchSignal?: number;
  launchMode?: KuduVoiceMode | null;
  tutorSocraticActive?: boolean;
  sharedVisualAids?: KuduVoiceVisualAid[];
  onVoiceVisualAidsChange?: (aids: KuduVoiceVisualAid[]) => void;
  onOpenVisualBoard?: () => void;
  onClose: () => void;
  onOpenCitation: (citation: StudioCitation) => void;
  onSessionSynced: (session: StudioSession) => void;
}

function formatDurationMMSS(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function AcousticBars({
  level,
  active,
  accent,
  barCount = 12,
}: {
  level: number;
  active: boolean;
  accent: 'mic' | 'tutor' | 'idle';
  barCount?: number;
}) {
  const weights = useMemo(() => {
    return Array.from({ length: barCount }, (_, idx) => {
      const center = (barCount - 1) / 2;
      const dist = Math.abs(idx - center) / Math.max(1, center);
      return 1 - dist * 0.62;
    });
  }, [barCount]);

  const barColor =
    accent === 'tutor'
      ? 'bg-[#39B8FD]'
      : accent === 'mic'
        ? 'bg-[var(--color-action-primary)]'
        : 'bg-[var(--color-border-strong)]';

  return (
    <div
      aria-hidden="true"
      className="flex h-8 items-center justify-center gap-1"
    >
      {weights.map((weight, idx) => {
        const dynamicScale = active
          ? Math.max(0.18, Math.min(1, 0.22 + level * weight * 1.15))
          : 0.16;
        return (
          <span
            key={idx}
            className={`w-1 rounded-full transition-transform duration-100 ease-out motion-reduce:transition-none ${barColor}`}
            style={{
              height: '28px',
              transform: `scaleY(${dynamicScale.toFixed(2)})`,
            }}
          />
        );
      })}
    </div>
  );
}

/**
 * Kudu Voice Experience (V0 + V1 + V2 + V3–V5 Foundation)
 * - Integrated directly inside the Tutor Kudu dock panel
 * - Expandable to a 2-Zone Focused Voice Mode (Synchronized Visual Board + Acoustic & Transcript Deck)
 * - Explicit microphone consent, live active-mic indicator, session timer + minutes counter
 * - Seamless sync of transcript & visual aids with Tutor Kudu text chat & 1-click Save Summary as Artifact
 */
export function KuduVoiceExperience({
  workspaceId,
  activeTab,
  activeDocument,
  linkedDocuments,
  user,
  open,
  launchSignal = 0,
  launchMode = null,
  tutorSocraticActive = false,
  sharedVisualAids,
  onVoiceVisualAidsChange,
  onOpenVisualBoard,
  onClose,
  onOpenCitation,
  onSessionSynced,
}: KuduVoiceExperienceProps) {
  const { t, locale, pushToast } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const voicePresetsFallback = useMemo<
    Array<{ id: KuduVoiceName; label: string; persona: string }>
  >(
    () => [
      {
        id: 'Zephyr',
        label: L({
          pt: 'Nádia · Suave & Clara',
          en: 'Nádia · Warm & Clear',
          fr: 'Nádia · Douce & Claire',
        }),
        persona: L({
          pt: 'Voz feminina natural',
          en: 'Natural female voice',
          fr: 'Voix féminine naturelle',
        }),
      },
      {
        id: 'Kore',
        label: L({
          pt: 'Inês · Expressiva & Firme',
          en: 'Inês · Expressive & Crisp',
          fr: 'Inês · Expressive & Posée',
        }),
        persona: L({
          pt: 'Voz feminina estruturada',
          en: 'Structured female voice',
          fr: 'Voix féminine structurée',
        }),
      },
      {
        id: 'Puck',
        label: L({
          pt: 'Mateus · Dinâmico',
          en: 'Mateus · Dynamic',
          fr: 'Mateus · Dynamique',
        }),
        persona: L({
          pt: 'Voz masculina conversacional',
          en: 'Conversational male voice',
          fr: 'Voix masculine conversationnelle',
        }),
      },
      {
        id: 'Charon',
        label: L({
          pt: 'Lucas · Sereno & Académico',
          en: 'Lucas · Calm & Academic',
          fr: 'Lucas · Serein & Académique',
        }),
        persona: L({
          pt: 'Voz masculina pausada',
          en: 'Measured male voice',
          fr: 'Voix masculine calme',
        }),
      },
      {
        id: 'Fenrir',
        label: L({
          pt: 'Tiago · Directo & Socrático',
          ptPT: 'Tiago · Direto & Socrático',
          en: 'Tiago · Direct & Socratic',
          fr: 'Tiago · Direct & Socratique',
        }),
        persona: L({
          pt: 'Voz masculina assertiva',
          en: 'Assertive male voice',
          fr: 'Voix masculine affirmée',
        }),
      },
    ],
    [locale],
  );

  const quickVoiceSteering = useMemo<Array<{ id: string; label: string; hint: string }>>(
    () => [
      {
        id: 'simpler',
        label: L({
          pt: 'Explicar mais simples',
          en: 'Explain more simply',
          fr: 'Expliquer plus simplement',
        }),
        hint: L({
          pt: 'Por favor explica esse conceito de forma mais simples e passo a passo.',
          en: 'Please explain this concept more simply and step by step.',
          fr: 'Explique-moi ce concept plus simplement et étape par étape, s’il te plaît.',
        }),
      },
      {
        id: 'example',
        label: L({
          pt: 'Dar exemplo prático',
          en: 'Give a practical example',
          fr: 'Donner un exemple pratique',
        }),
        hint: L({
          pt: 'Dá-me um exemplo prático do dia-a-dia e mostra os pontos-chave num cartão visual no ecrã.',
          en: 'Give me a real-world practical example and show the key points on a visual card on screen.',
          fr: 'Donne-moi un exemple pratique du quotidien et affiche les points clés sur une carte visuelle à l’écran.',
        }),
      },
      {
        id: 'cite',
        label: L({
          pt: 'Citar documento',
          en: 'Cite document',
          fr: 'Citer le document',
        }),
        hint: L({
          pt: 'Procura nos documentos ligados da Smart Library e diz-me exactamente em que secção e página isso aparece.',
          en: 'Search the linked Smart Library documents and tell me the exact section and page where this appears.',
          fr: 'Cherche dans les documents liés de la Smart Library et dis-moi exactement dans quelle section et à quelle page cela apparaît.',
        }),
      },
      {
        id: 'check',
        label: L({
          pt: 'Fazer pergunta rápida',
          en: 'Ask a quick check',
          fr: 'Poser une question rapide',
        }),
        hint: L({
          pt: 'Faz-me uma pergunta breve para verificar se compreendi bem o tema.',
          en: 'Ask me a brief question to check if I understood the topic well.',
          fr: 'Pose-moi une courte question pour vérifier si j’ai bien compris le sujet.',
        }),
      },
    ],
    [locale],
  );

  const [capabilities, setCapabilities] = useState<KuduVoiceCapabilities | null>(null);
  const [availableContexts, setAvailableContexts] =
    useState<LearningVoiceAvailableContextsResponse | null>(null);
  const [loadingContexts, setLoadingContexts] = useState(false);
  const [pastSessions, setPastSessions] = useState<KuduVoiceSessionRecord[]>([]);

  const [selectedMode, setSelectedMode] = useState<KuduVoiceMode>(
    linkedDocuments.length > 0 ? 'document_study' : 'tutor_contextual',
  );
  const [lvSetup, setLvSetup] = useState<LearningVoiceSetupState>({
    activityType: 'oral_practice',
    contextKind: linkedDocuments.length > 0 ? 'document' : 'topic',
    topic: '',
    documentId: activeDocument?.id ?? linkedDocuments[0]?.id ?? '',
    courseId: '',
    lessonId: '',
    exerciseId: '',
    socraticEnabled: true,
  });
  const [activeLearningVoice, setActiveLearningVoice] = useState<LearningVoiceSessionData | null>(
    null,
  );

  const [selectedVoice, setSelectedVoice] = useState<KuduVoiceName>('Zephyr');
  const [consentAccepted, setConsentAccepted] = useState<boolean>(false);

  const [connectionState, setConnectionState] = useState<KuduVoiceConnectionState>('consent');
  const [isMuted, setIsMuted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isFocusedMode, setIsFocusedMode] = useState(false);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);

  const [transcript, setTranscript] = useState<KuduVoiceTranscriptTurn[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveTutorDraft, setLiveTutorDraft] = useState('');
  const [visualAids, setVisualAids] = useState<KuduVoiceVisualAid[]>([]);
  const [citations, setCitations] = useState<StudioCitation[]>([]);

  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [completedRecord, setCompletedRecord] = useState<KuduVoiceSessionRecord | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [savingArtifact, setSavingArtifact] = useState(false);

  const clientRef = useRef<KuduVoiceRealtimeClient | null>(null);
  const activeVoiceSessionIdRef = useRef<string | null>(null);
  const transcriptRef = useRef<KuduVoiceTranscriptTurn[]>([]);
  const visualAidsRef = useRef<KuduVoiceVisualAid[]>([]);
  const citationsRef = useRef<StudioCitation[]>([]);
  const elapsedRef = useRef<number>(0);
  const isFinalizedRef = useRef<boolean>(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    visualAidsRef.current = visualAids;
    onVoiceVisualAidsChange?.(visualAids);
  }, [visualAids, onVoiceVisualAidsChange]);

  useEffect(() => {
    citationsRef.current = citations;
  }, [citations]);

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  // Keep default mode synced with launchMode / linked documents when idle/consent
  useEffect(() => {
    if (connectionState === 'consent' || connectionState === 'idle') {
      if (
        launchMode &&
        (launchMode === 'document_study' ||
          launchMode === 'tutor_contextual' ||
          launchMode === 'oral_assessment')
      ) {
        setSelectedMode(
          launchMode === 'document_study' && linkedDocuments.length === 0
            ? 'tutor_contextual'
            : launchMode,
        );
      } else {
        setSelectedMode(linkedDocuments.length > 0 ? 'document_study' : 'tutor_contextual');
      }
    }
  }, [linkedDocuments.length, launchMode, launchSignal, connectionState]);

  // Sync default Learning Voice document & Socratic preference while in setup
  useEffect(() => {
    if (connectionState !== 'consent' && connectionState !== 'idle') return;
    setLvSetup((prev) => ({
      ...prev,
      documentId: prev.documentId || activeDocument?.id || linkedDocuments[0]?.id || '',
      socraticEnabled: tutorSocraticActive ? true : prev.socraticEnabled,
    }));
  }, [activeDocument?.id, linkedDocuments, tutorSocraticActive, connectionState]);

  // Fetch voice capabilities, real learning contexts, and recent voice sessions whenever panel opens
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingContexts(true);
    void Promise.allSettled([
      kudulaApi.getKuduVoiceCapabilities(),
      kudulaApi.getLearningVoiceContexts(workspaceId),
      kudulaApi.listKuduVoiceSessions(workspaceId),
    ]).then(([capRes, ctxRes, sessRes]) => {
      if (cancelled) return;
      if (capRes.status === 'fulfilled') setCapabilities(capRes.value.data);
      if (ctxRes.status === 'fulfilled') {
        const ctxData = ctxRes.value.data;
        setAvailableContexts(ctxData);
        setLvSetup((prev) => ({
          ...prev,
          documentId: prev.documentId || ctxData.documents[0]?.id || '',
          courseId: prev.courseId || ctxData.courses[0]?.id || '',
          exerciseId: prev.exerciseId || ctxData.exercises[0]?.id || '',
        }));
      }
      if (sessRes.status === 'fulfilled') {
        setPastSessions(sessRes.value.data.sessions);
      }
      setLoadingContexts(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, workspaceId, locale]);

  // Live session timer (counts only while connected & not paused)
  const isLiveSession =
    connectionState === 'listening' ||
    connectionState === 'thinking' ||
    connectionState === 'speaking' ||
    connectionState === 'paused';

  useEffect(() => {
    if (!isLiveSession || isPaused) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isLiveSession, isPaused]);

  // Auto-scroll live transcript
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [transcript.length, liveUserDraft, liveTutorDraft]);

  const finalizeCurrentSession = useCallback(
    async (status: 'completed' | 'fallback_text' | 'error' = 'completed') => {
      const voiceSessionId = activeVoiceSessionIdRef.current;
      if (!voiceSessionId || isFinalizedRef.current) return;
      isFinalizedRef.current = true;
      setFinalizing(true);

      try {
        const res = await kudulaApi.completeKuduVoiceSession(workspaceId, voiceSessionId, {
          durationSeconds: elapsedRef.current,
          status,
          syncToChat: true,
          transcript: transcriptRef.current,
          visualAids: visualAidsRef.current,
          citations: citationsRef.current,
        });
        setCompletedRecord(res.data.voiceSession);
        setPastSessions((prev) => [
          res.data.voiceSession,
          ...prev.filter((s) => s.id !== res.data.voiceSession.id),
        ]);
        setCapabilities((prev) => (prev ? { ...prev, usage: res.data.usage } : prev));
        onSessionSynced(res.data.studioSession);
      } catch (err) {
        console.warn('[Kudu Voice] Failed to finalize session:', err);
      } finally {
        setFinalizing(false);
        activeVoiceSessionIdRef.current = null;
      }
    },
    [workspaceId, onSessionSynced],
  );

  // Strict teardown on unmount or workspace switch
  useEffect(() => {
    return () => {
      if (clientRef.current) {
        clientRef.current.stop(true);
        clientRef.current = null;
      }
    };
  }, [workspaceId]);

  const buildLearningVoiceInput = (): LearningVoiceContextInput | undefined => {
    if (selectedMode !== 'oral_assessment') return undefined;
    const base: LearningVoiceContextInput = {
      activityType: lvSetup.activityType,
      socraticEnabled: lvSetup.socraticEnabled,
    };
    if (lvSetup.contextKind === 'document' && lvSetup.documentId) {
      base.documentId = lvSetup.documentId;
    } else if (lvSetup.contextKind === 'course' && lvSetup.courseId) {
      base.courseId = lvSetup.courseId;
      if (lvSetup.lessonId) base.lessonId = lvSetup.lessonId;
    } else if (lvSetup.contextKind === 'exercise' && lvSetup.exerciseId) {
      base.exerciseId = lvSetup.exerciseId;
    } else if (lvSetup.topic.trim()) {
      base.topic = lvSetup.topic.trim();
    }
    return base;
  };

  const handleStartVoiceSession = async () => {
    setErrorDetail(null);
    setCompletedRecord(null);
    setActiveLearningVoice(null);
    setTranscript([]);
    setLiveUserDraft('');
    setLiveTutorDraft('');
    setVisualAids([]);
    setCitations([]);
    setElapsedSeconds(0);
    setIsMuted(false);
    setIsPaused(false);
    isFinalizedRef.current = false;
    setConnectionState('connecting');

    try {
      const learningVoicePayload = buildLearningVoiceInput();
      const ticketRes = await kudulaApi.createKuduVoiceTicket(workspaceId, {
        mode: selectedMode,
        voiceName: selectedVoice,
        activeDocumentId: activeDocument?.id ?? null,
        activeTab,
        learningVoice: learningVoicePayload,
      });

      const ticketData = ticketRes.data;
      activeVoiceSessionIdRef.current = ticketData.voiceSessionId;
      if (ticketData.learningVoice) {
        setActiveLearningVoice(ticketData.learningVoice);
      }

      if (!ticketData.configured) {
        throw new Error(
          L({
            pt: 'O motor de voz em tempo real não está configurado no servidor. Pode continuar a estudar por texto.',
            en: 'The real-time voice engine is not configured on the server. You can continue studying via text.',
            fr: 'Le moteur vocal en temps réel n’est pas configuré sur le serveur. Vous pouvez continuer à étudier par texte.',
          }),
        );
      }

      const client = new KuduVoiceRealtimeClient({
        onReady: () => {
          setConnectionState('listening');
          if (ticketData.mode === 'oral_assessment' && ticketData.learningVoice) {
            const lv = ticketData.learningVoice;
            const openingCue =
              lv.activityType === 'oral_practice'
                ? L({
                    pt: `Inicia agora a Prática Oral sobre "${lv.context.topic}". Cumprimenta brevemente e convida-me a explicar o conceito com as minhas próprias palavras.`,
                    en: `Begin Oral Practice on "${lv.context.topic}" now. Greet me briefly and invite me to explain the concept in my own words.`,
                    fr: `Commence la Pratique orale sur « ${lv.context.topic} » maintenant. Salue-moi brièvement et invite-moi à expliquer le concept avec mes propres mots.`,
                  })
                : lv.activityType === 'guided_exercise'
                  ? L({
                      pt: `Inicia agora o Exercício Guiado sobre "${lv.context.topic}". Apresenta a primeira questão ou problema e pergunta-me qual seria o primeiro passo, sem dar a solução pronta.`,
                      en: `Begin the Guided Exercise on "${lv.context.topic}" now. Present the first question or problem and ask me for my first step without revealing the full solution.`,
                      fr: `Commence l’Exercice guidé sur « ${lv.context.topic} » maintenant. Présente le premier problème et demande-moi ma première étape sans révéler la solution.`,
                    })
                  : L({
                      pt: `Inicia agora a Verificação Oral sobre "${lv.context.topic}". Explica brevemente o formato e faz apenas a Pergunta 1.`,
                      en: `Begin the Oral Knowledge Check on "${lv.context.topic}" now. Briefly state the format and ask Question 1 only.`,
                      fr: `Commence la Vérification orale sur « ${lv.context.topic} » maintenant. Explique brièvement le format et pose uniquement la Question 1.`,
                    });
            client.sendTextHint(openingCue);
          }
        },
        onStatus: (state) => {
          setConnectionState(state);
        },
        onInputTranscript: (fullText) => {
          setLiveUserDraft(fullText);
        },
        onOutputTranscript: (fullText) => {
          setLiveTutorDraft(fullText);
        },
        onTurnCommitted: (turn) => {
          if (turn.role === 'user') setLiveUserDraft('');
          if (turn.role === 'tutor') setLiveTutorDraft('');
          setTranscript((prev) =>
            prev.some((tItem) => tItem.id === turn.id) ? prev : [...prev, turn],
          );
        },
        onVisualAid: (aid) => {
          setVisualAids((prev) => [aid, ...prev.filter((a) => a.id !== aid.id)].slice(0, 20));
        },
        onCitation: (cit) => {
          setCitations((prev) =>
            prev.some((c) => c.documentId === cit.documentId && c.chunkId === cit.chunkId)
              ? prev
              : [cit, ...prev],
          );
        },
        onInterrupted: () => {
          setLiveTutorDraft('');
        },
        onAudioLevel: ({ mic, output }) => {
          setMicLevel(mic);
          setOutputLevel(output);
        },
        onError: (msg, recoverable) => {
          setErrorDetail(msg);
          if (!recoverable) {
            setConnectionState('error');
            void finalizeCurrentSession('error');
          }
        },
        onClosed: () => {
          setMicLevel(0);
          setOutputLevel(0);
          clientRef.current = null;
          setConnectionState((prev) => (prev === 'error' ? 'error' : 'ended'));
          void finalizeCurrentSession('completed');
        },
      });

      clientRef.current = client;
      await client.start(ticketData.wsPath, ticketData.ticket);
      setConsentAccepted(true);
    } catch (err) {
      if (clientRef.current) {
        clientRef.current.stop(false);
        clientRef.current = null;
      }
      const readable = getReadableApiError(
        err,
        L({
          pt: 'Não foi possível iniciar o Kudu Voice. Pode continuar em modo texto.',
          en: 'Unable to start Kudu Voice. You can continue in text mode.',
          fr: 'Impossible de démarrer Kudu Voice. Vous pouvez continuer en mode texte.',
        }),
      );
      setErrorDetail(readable);
      setConnectionState('error');
      void finalizeCurrentSession('fallback_text');
    }
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    clientRef.current?.setMuted(next);
  };

  const handleTogglePause = () => {
    const next = !isPaused;
    setIsPaused(next);
    clientRef.current?.setPaused(next);
  };

  const handleEndSession = async () => {
    const activeId = activeVoiceSessionIdRef.current;
    if (selectedMode === 'oral_assessment' && activeId && transcriptRef.current.length > 0) {
      void kudulaApi
        .recordLearningVoiceEvent(workspaceId, activeId, { event: 'activity_completed' })
        .catch(() => {});
    }
    if (clientRef.current) {
      clientRef.current.stop(true);
      clientRef.current = null;
    }
    setMicLevel(0);
    setOutputLevel(0);
    setIsFocusedMode(false);
    setConnectionState('ended');
    await finalizeCurrentSession('completed');
  };

  const handleSendQuickSteering = (hint: string) => {
    clientRef.current?.sendTextHint(hint);
  };

  const handleLearningVoiceAction = (
    event:
      | 'hint_requested'
      | 'direct_explanation_requested'
      | 'retry_requested'
      | 'socratic_toggled'
      | 'next_question',
    spokenCue: string,
    socraticEnabled?: boolean,
  ) => {
    clientRef.current?.sendTextHint(spokenCue);
    const activeId = activeVoiceSessionIdRef.current;
    if (!activeId) return;
    void kudulaApi
      .recordLearningVoiceEvent(workspaceId, activeId, { event, socraticEnabled })
      .then((res) => {
        if (res.data.voiceSession.learningVoice) {
          setActiveLearningVoice(res.data.voiceSession.learningVoice);
        }
      })
      .catch(() => {
        // Non-fatal; spoken steering was already delivered
      });
  };

  const handleSaveAsArtifact = async () => {
    if (!completedRecord || completedRecord.savedArtifactId) return;
    setSavingArtifact(true);
    try {
      const res = await kudulaApi.saveKuduVoiceArtifact(workspaceId, completedRecord.id);
      setCompletedRecord(res.data.voiceSession);
      onSessionSynced(res.data.studioSession);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Resumo Kudu Voice guardado',
          en: 'Kudu Voice summary saved',
          fr: 'Résumé Kudu Voice enregistré',
        }),
        description: L({
          pt: `Artefacto "${res.data.artifact.title}" adicionado à sessão do workspace.`,
          ptPT: `Artefato "${res.data.artifact.title}" adicionado à sessão do workspace.`,
          en: `Artifact "${res.data.artifact.title}" added to the workspace session.`,
          fr: `Artefact « ${res.data.artifact.title} » ajouté à la session de l’espace de travail.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao guardar artefacto',
          ptPT: 'Erro ao guardar artefato',
          en: 'Error saving artifact',
          fr: 'Erreur lors de l’enregistrement',
        }),
        description: getReadableApiError(
          err,
          L({
            pt: 'Não foi possível guardar o resumo da sessão de voz.',
            en: 'Unable to save the voice session summary.',
            fr: 'Impossible d’enregistrer le résumé de la session vocale.',
          }),
        ),
      });
    } finally {
      setSavingArtifact(false);
    }
  };

  const handleExitToText = async () => {
    if (isLiveSession) {
      await handleEndSession();
    }
    setIsFocusedMode(false);
    setConnectionState('consent');
    emitKuduEvent({
      type: 'voice_session_ended',
      source: 'KuduVoiceExperience',
    });
    onClose();
  };

  // Sync KUDU behavioural states strictly to real microphone & voice pipeline activity
  useEffect(() => {
    if (!open) return;
    const micCapturingNow =
      (connectionState === 'listening' ||
        connectionState === 'thinking' ||
        connectionState === 'speaking') &&
      !isMuted &&
      !isPaused;

    if (connectionState === 'listening' && micCapturingNow) {
      emitKuduEvent({
        type: 'voice_mic_activated',
        source: 'KuduVoiceExperience',
      });
    } else if (connectionState === 'thinking') {
      emitKuduEvent({
        type: 'voice_response_started',
        source: 'KuduVoiceExperience',
        isSocratic: Boolean(tutorSocraticActive || activeLearningVoice?.socraticEnabled),
      });
    } else if (connectionState === 'speaking') {
      emitKuduEvent({
        type: 'voice_response_completed',
        source: 'KuduVoiceExperience',
      });
    } else if (connectionState === 'paused') {
      emitKuduEvent({
        type: 'voice_listening_completed',
        source: 'KuduVoiceExperience',
      });
    } else if (connectionState === 'error') {
      emitKuduEvent({
        type: 'operation_failed',
        source: 'KuduVoiceExperience',
      });
    } else if (connectionState === 'ended' && completedRecord) {
      const evaluation = completedRecord.learningVoice?.evaluation;
      const demonstrated =
        evaluation?.learningState === 'demonstrated_understanding' &&
        !evaluation.insufficientEvidence;
      if (demonstrated) {
        emitKuduEvent({
          type: 'learning_milestone_reached',
          source: 'KuduVoiceExperience',
          confirmed: true,
        });
      } else {
        emitKuduEvent({
          type: 'voice_session_ended',
          source: 'KuduVoiceExperience',
        });
      }
    }
  }, [
    open,
    connectionState,
    isMuted,
    isPaused,
    tutorSocraticActive,
    activeLearningVoice?.socraticEnabled,
    completedRecord,
  ]);

  if (!open) return null;

  const isMicActivelyCapturing =
    (connectionState === 'listening' ||
      connectionState === 'thinking' ||
      connectionState === 'speaking') &&
    !isMuted &&
    !isPaused;

  const statusText = (() => {
    switch (connectionState) {
      case 'connecting':
        return t('voice.connecting');
      case 'listening':
        return isMuted ? t('voice.micMuted') : t('voice.listening');
      case 'thinking':
        return t('voice.thinking');
      case 'speaking':
        return t('voice.speaking');
      case 'paused':
        return t('voice.paused');
      default:
        return t('voice.subtitle');
    }
  })();

  const voiceList =
    locale === 'en-US' || locale === 'fr-FR'
      ? voicePresetsFallback
      : (capabilities?.voices ?? voicePresetsFallback);
  const activeLevel = connectionState === 'speaking' ? outputLevel : micLevel;
  const acousticAccent: 'mic' | 'tutor' | 'idle' =
    connectionState === 'speaking'
      ? 'tutor'
      : isMicActivelyCapturing
        ? 'mic'
        : 'idle';

  const usageMinutes = capabilities?.usage.activeMonthMinutes ?? 0;
  const usageSessions = capabilities?.usage.sessionsCount ?? 0;
  const youLabel = L({ pt: 'Tu', en: 'You', fr: 'Vous' });
  const boardVisualAids =
    sharedVisualAids && sharedVisualAids.length > 0 ? sharedVisualAids : visualAids;

  // =========================================================================
  // EXPANDABLE FOCUSED VOICE MODE (2-Zone Educational Stage)
  // =========================================================================
  if (isFocusedMode) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={L({
          pt: 'Kudu Voice — Modo Focado',
          en: 'Kudu Voice — Focused Mode',
          fr: 'Kudu Voice — Mode Focus',
        })}
        className="fixed inset-0 z-50 flex flex-col bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]"
      >
        {/* Top Focused Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--color-border-default)] bg-[var(--color-bg-navy)] px-5 text-white">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#006591] text-white">
              <AudioLines className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-white">
                {t('voice.title')} ·{' '}
                {selectedMode === 'oral_assessment'
                  ? `Learning Voice${activeLearningVoice ? ` · ${activeLearningVoice.context.topic}` : ''}`
                  : selectedMode === 'document_study'
                    ? 'Smart Library Voice'
                    : L({
                        pt: 'Tutor Contextual',
                        en: 'Contextual Tutor',
                        fr: 'Tuteur contextuel',
                      })}
              </h2>
              <p className="truncate text-[11px] text-slate-300">
                {linkedDocuments.length > 0
                  ? L({
                      pt: `${linkedDocuments.length} fonte(s) vinculada(s) · Idioma ${locale}`,
                      en: `${linkedDocuments.length} linked source(s) · Language ${locale}`,
                      fr: `${linkedDocuments.length} source(s) liée(s) · Langue ${locale}`,
                    })
                  : L({
                      pt: `Modo pedagógico contextual · Idioma ${locale}`,
                      en: `Contextual tutoring mode · Language ${locale}`,
                      fr: `Mode pédagogique contextuel · Langue ${locale}`,
                    })}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {/* Explicit Active Mic Telemetry (Real Live Hardware State) */}
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200 whitespace-nowrap">
              {isMicActivelyCapturing ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"
                  />
                  <span>{t('voice.micActive')}</span>
                </>
              ) : (
                <>
                  <MicOff className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>{isPaused ? t('voice.paused') : t('voice.micMuted')}</span>
                </>
              )}
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span className="font-mono tabular-nums text-white">
                {formatDurationMMSS(elapsedSeconds)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsFocusedMode(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>{t('voice.minimizeDock')}</span>
            </button>
          </div>
        </header>

        {/* 2-Zone Body: Left Visual Board (60%) + Right Voice Control & Transcript Deck (40%) */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Zone: Synchronized Visual Aids & Smart Library Grounding */}
          <section className="lg:col-span-7 flex min-h-0 flex-col border-b lg:border-b-0 lg:border-r border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] overflow-y-auto p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Quadro Visual Sincronizado',
                    en: 'Synchronized Visual Board',
                    fr: 'Tableau visuel synchronisé',
                  })}
                </h3>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Passagens citadas da Smart Library, fórmulas, projecções e exemplos do Kudu Voice e do chat de texto surgem sincronizados aqui.',
                    ptPT: 'Passagens citadas da Smart Library, fórmulas, projeções e exemplos do Kudu Voice e do chat de texto surgem sincronizados aqui.',
                    en: 'Cited Smart Library passages, formulas, projections, and examples from Kudu Voice and text chat appear synchronized here.',
                    fr: 'Les passages cités de la Smart Library, formules, projections et exemples de Kudu Voice et du chat texte apparaissent synchronisés ici.',
                  })}
                </p>
              </div>
              {user?.safetyProfile?.minorSafeMode && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-status-success)]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {L({
                      pt: 'Modo Seguro Activo',
                      ptPT: 'Modo Seguro Ativo',
                      en: 'Safe Mode Active',
                      fr: 'Mode sécurisé actif',
                    })}
                  </span>
                </span>
              )}
            </div>

            {/* Active Linked Sources Strip */}
            {linkedDocuments.length > 0 && (
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
                  <span>
                    {L({
                      pt: `Fontes da Smart Library em contexto (${linkedDocuments.length})`,
                      en: `Smart Library sources in context (${linkedDocuments.length})`,
                      fr: `Sources Smart Library en contexte (${linkedDocuments.length})`,
                    })}
                  </span>
                  <span className="text-[11px] font-normal text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Citações verificáveis em tempo real',
                      en: 'Real-time verifiable citations',
                      fr: 'Citations vérifiables en temps réel',
                    })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {linkedDocuments.map((doc) => (
                    <span
                      key={doc.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs text-[var(--color-text-secondary)]"
                    >
                      <FileText className="h-3 w-3 text-[var(--color-action-primary)]" />
                      <span className="truncate max-w-[220px]">{doc.title}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Active Learning Voice Rubric & Steering Panel (V3) */}
            {selectedMode === 'oral_assessment' && activeLearningVoice ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--color-action-primary)]/35 bg-[var(--color-bg-surface)] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-action-primary)]">
                      <Compass className="h-3.5 w-3.5" />
                      <span>
                        {activeLearningVoice.activityType === 'oral_practice'
                          ? L({
                              pt: 'Prática Oral · Explicar para Aprender',
                              en: 'Oral Practice · Explain to Learn',
                              fr: 'Pratique orale · Expliquer pour apprendre',
                            })
                          : activeLearningVoice.activityType === 'guided_exercise'
                            ? L({
                                pt: 'Exercícios Guiados · Aprender a Resolver',
                                en: 'Guided Exercises · Learn by Solving',
                                fr: 'Exercices guidés · Apprendre en résolvant',
                              })
                            : L({
                                pt: 'Verificação Oral · Demonstrar Conhecimento',
                                en: 'Oral Knowledge Check · Demonstrate Learning',
                                fr: 'Vérification orale · Démontrer ses acquis',
                              })}
                      </span>
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--color-text-muted)]">
                      {activeLearningVoice.socraticEnabled
                        ? L({ pt: 'Modo Socrático Activo', ptPT: 'Modo Socrático Ativo', en: 'Socratic Mode On', fr: 'Mode socratique actif' })
                        : L({ pt: 'Modo Directo', ptPT: 'Modo Direto', en: 'Direct Mode', fr: 'Mode direct' })}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                    {activeLearningVoice.context.label}
                  </p>
                  {activeLearningVoice.rubricCriteria.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {activeLearningVoice.rubricCriteria.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-2"
                        >
                          <p className="text-[11px] font-bold text-[var(--color-text-primary)]">
                            {c.label}
                          </p>
                          <p className="text-[10px] leading-snug text-[var(--color-text-secondary)]">
                            {c.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* V3 Pedagogical Oral Actions */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!isLiveSession || isPaused}
                    onClick={() =>
                      handleLearningVoiceAction(
                        'hint_requested',
                        L({
                          pt: 'Podes dar-me uma pista progressiva sem revelar ainda a resposta completa?',
                          en: 'Can you give me a progressive hint without revealing the full answer yet?',
                          fr: 'Peux-tu me donner un indice progressif sans révéler toute la réponse ?',
                        }),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>
                      {L({ pt: 'Pedir pista', en: 'Ask for hint', fr: 'Demander un indice' })}
                      {activeLearningVoice.hintsUsed > 0 ? ` (${activeLearningVoice.hintsUsed})` : ''}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!isLiveSession || isPaused}
                    onClick={() =>
                      handleLearningVoiceAction(
                        'direct_explanation_requested',
                        L({
                          pt: 'Por favor, dá-me agora uma explicação directa e clara deste conceito ou passo.',
                          en: 'Please give me a clear direct explanation of this concept or step now.',
                          fr: 'Donne-moi maintenant une explication directe et claire de ce concept ou de cette étape.',
                        }),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>
                      {L({
                        pt: 'Explicação directa',
                        ptPT: 'Explicação direta',
                        en: 'Direct explanation',
                        fr: 'Explication directe',
                      })}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!isLiveSession || isPaused}
                    onClick={() =>
                      handleLearningVoiceAction(
                        'retry_requested',
                        L({
                          pt: 'Quero tentar novamente e reformular a minha resposta com as minhas próprias palavras.',
                          en: 'I want to try again and reformulate my answer in my own words.',
                          fr: 'Je veux réessayer et reformuler ma réponse avec mes propres mots.',
                        }),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>
                      {L({ pt: 'Tentar novamente', en: 'Try again', fr: 'Réessayer' })}
                    </span>
                  </button>

                  {activeLearningVoice.activityType !== 'oral_practice' && (
                    <button
                      type="button"
                      disabled={!isLiveSession || isPaused}
                      onClick={() =>
                        handleLearningVoiceAction(
                          'next_question',
                          L({
                            pt: 'Podemos avançar para a próxima questão ou exercício?',
                            en: 'Can we move on to the next question or exercise?',
                            fr: 'Pouvons-nous passer à la question ou à l’exercice suivant ?',
                          }),
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                      <span>
                        {L({ pt: 'Próxima questão', en: 'Next question', fr: 'Question suivante' })}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!isLiveSession || isPaused}
                    onClick={() => {
                      const nextSocratic = !activeLearningVoice.socraticEnabled;
                      handleLearningVoiceAction(
                        'socratic_toggled',
                        nextSocratic
                          ? L({
                              pt: 'Activa novamente o Modo Socrático: faz perguntas orientadoras primeiro.',
                              en: 'Turn Socratic Mode back on: guide me with questions first.',
                              fr: 'Réactive le Mode socratique : guide-moi d’abord par des questions.',
                            })
                          : L({
                              pt: 'Podes desligar temporariamente o Modo Socrático e ser mais directo nas explicações.',
                              en: 'You can temporarily turn off Socratic Mode and be more direct with explanations.',
                              fr: 'Tu peux désactiver temporairement le Mode socratique et expliquer plus directement.',
                            }),
                        nextSocratic,
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                  >
                    <Compass className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    <span>
                      {activeLearningVoice.socraticEnabled
                        ? L({ pt: 'Socrático: ON', en: 'Socratic: ON', fr: 'Socratique : ON' })
                        : L({ pt: 'Socrático: OFF', en: 'Socratic: OFF', fr: 'Socratique : OFF' })}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              /* Quick Voice Steering Hints (V1/V2) */
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Orientar a explicação por voz (ou fale directamente):',
                    ptPT: 'Orientar a explicação por voz (ou fale diretamente):',
                    en: 'Guide the voice explanation (or speak directly):',
                    fr: 'Orienter l’explication vocale (ou parlez directement) :',
                  })}
                </p>
                <div className="flex flex-wrap gap-2">
                  {quickVoiceSteering.filter(
                    (item) => item.id !== 'cite' || linkedDocuments.length > 0,
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!isLiveSession || isPaused}
                      onClick={() => handleSendQuickSteering(item.hint)}
                      className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Live Visual Aids Feed */}
            {boardVisualAids.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]/50 p-10 text-center">
                <Sparkles className="h-7 w-7 text-[var(--color-action-primary)]" />
                <p className="mt-3 text-sm font-semibold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'A aguardar apoios visuais e citações da conversa',
                    en: 'Waiting for visual aids and citations from the conversation',
                    fr: 'En attente de supports visuels et citations de la conversation',
                  })}
                </p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Experimente perguntar ao Tutor Kudu sobre um conceito do seu documento ou pedir uma fórmula ou exemplo prático — o apoio visual aparecerá automaticamente aqui.',
                    en: 'Try asking Tutor Kudu about a concept in your document or requesting a formula or practical example — the visual aid will appear here automatically.',
                    fr: 'Essayez de questionner Tutor Kudu sur un concept de votre document ou de demander une formule ou un exemple pratique — le support visuel apparaîtra automatiquement ici.',
                  })}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {boardVisualAids.map((aid) => (
                  <VisualAidCard
                    key={aid.id}
                    aid={aid}
                    onOpenCitation={(cit) => {
                      setIsFocusedMode(false);
                      onOpenCitation(cit);
                    }}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Right Zone: Live Acoustic Control & Transcript Deck */}
          <section className="lg:col-span-5 flex min-h-0 flex-col bg-[var(--color-bg-surface)]">
            {/* Acoustic Presence Stage */}
            <div className="shrink-0 border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
                <span className="font-semibold text-[var(--color-text-primary)]">{statusText}</span>
                <span className="font-mono tabular-nums text-[var(--color-text-muted)]">
                  {formatDurationMMSS(elapsedSeconds)}
                </span>
              </div>

              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-4 px-3 flex flex-col items-center gap-3">
                <KuduCompanion
                  size="lg"
                  audioLevel={isMicActivelyCapturing ? activeLevel : 0}
                  surface="kudu_voice_focused"
                />
                <AcousticBars
                  level={activeLevel}
                  active={isLiveSession && !isPaused}
                  accent={acousticAccent}
                  barCount={18}
                />
              </div>

              {/* Primary Live Voice Controls */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Button
                  size="sm"
                  variant={isMuted ? 'secondary' : 'primary'}
                  onClick={handleToggleMute}
                  leftIcon={isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                >
                  {isMuted ? t('voice.unmute') : t('voice.mute')}
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleTogglePause}
                  leftIcon={isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                >
                  {isPaused ? t('voice.resume') : t('voice.pause')}
                </Button>

                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => void handleEndSession()}
                  leftIcon={<PhoneOff className="h-3.5 w-3.5" />}
                >
                  {t('voice.end')}
                </Button>
              </div>
            </div>

            {/* Live Transcript Stream */}
            <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--color-text-muted)]">
                <span>
                  {L({
                    pt: 'Transcrição em tempo real',
                    en: 'Live transcript',
                    fr: 'Transcription en temps réel',
                  })}
                </span>
                <span className="font-mono tabular-nums">
                  {L({
                    pt: `${transcript.length} turno(s)`,
                    en: `${transcript.length} turn(s)`,
                    fr: `${transcript.length} tour(s)`,
                  })}
                </span>
              </div>

              {transcript.length === 0 && !liveUserDraft && !liveTutorDraft ? (
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Comece a falar naturalmente. Tudo o que conversar aqui será sincronizado no histórico de texto do Tutor Kudu ao terminar.',
                    en: 'Start speaking naturally. Everything discussed here will be synced to your Tutor Kudu text history when you finish.',
                    fr: 'Commencez à parler naturellement. Toute votre discussion sera synchronisée dans l’historique texte de Tutor Kudu à la fin.',
                  })}
                </p>
              ) : (
                <>
                  {transcript.map((turn) => (
                    <div
                      key={turn.id}
                      className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        turn.role === 'user'
                          ? 'ml-8 bg-[var(--color-bg-navy)] text-white'
                          : 'mr-4 border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]'
                      }`}
                    >
                      <p className="mb-1 text-[10px] font-semibold opacity-75">
                        {turn.role === 'user' ? user?.name?.split(' ')[0] || youLabel : 'Tutor Kudu'}
                      </p>
                      <p className="whitespace-pre-wrap break-words">{turn.text}</p>
                    </div>
                  ))}
                  {liveUserDraft && (
                    <div className="ml-8 rounded-xl bg-[var(--color-bg-navy)]/85 px-3.5 py-2.5 text-xs leading-relaxed text-white">
                      <p className="mb-1 text-[10px] font-semibold opacity-75">
                        {L({ pt: 'A falar...', en: 'Speaking...', fr: 'En train de parler...' })}
                      </p>
                      <p>{liveUserDraft}</p>
                    </div>
                  )}
                  {liveTutorDraft && (
                    <div className="mr-4 rounded-xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-primary)]">
                      <p className="mb-1 text-[10px] font-semibold text-[var(--color-action-primary)]">
                        {L({
                          pt: 'Tutor Kudu · ao vivo',
                          en: 'Tutor Kudu · live',
                          fr: 'Tutor Kudu · en direct',
                        })}
                      </p>
                      <p>{liveTutorDraft}</p>
                    </div>
                  )}
                </>
              )}
              <div ref={transcriptEndRef} />
            </div>
          </section>
        </div>
      </div>
    );
  }

  // =========================================================================
  // INTEGRATED DOCK EXPERIENCE INSIDE TUTOR KUDU PANEL
  // =========================================================================
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--color-bg-subtle)]">
      {/* Sub-header Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <AudioLines className="h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
          <span className="truncate text-xs font-bold text-[var(--color-text-primary)]">
            {t('voice.title')}
          </span>
          <span aria-hidden="true" className="text-[var(--color-text-muted)]">
            ·
          </span>
          <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
            {isLiveSession
              ? formatDurationMMSS(elapsedSeconds)
              : L({
                  pt: `${usageMinutes} min/mês`,
                  en: `${usageMinutes} min/mo`,
                  fr: `${usageMinutes} min/mois`,
                })}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isLiveSession ? (
            <button
              type="button"
              onClick={() => setIsFocusedMode(true)}
              title={L({
                pt: 'Abrir Quadro Visual Sincronizado',
                en: 'Open Synchronized Visual Board',
                fr: 'Ouvrir le Tableau visuel synchronisé',
              })}
              aria-label={L({
                pt: 'Abrir Quadro Visual Sincronizado',
                en: 'Open Synchronized Visual Board',
                fr: 'Ouvrir le Tableau visuel synchronisé',
              })}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer whitespace-nowrap"
            >
              <Presentation className="h-3 w-3" />
              <span>
                {L({
                  pt: 'Quadro Visual',
                  en: 'Visual Board',
                  fr: 'Tableau visuel',
                })}
              </span>
            </button>
          ) : (
            onOpenVisualBoard && (
              <button
                type="button"
                onClick={onOpenVisualBoard}
                title={L({
                  pt: 'Abrir Quadro Visual Sincronizado',
                  en: 'Open Synchronized Visual Board',
                  fr: 'Ouvrir le Tableau visuel synchronisé',
                })}
                aria-label={L({
                  pt: 'Abrir Quadro Visual Sincronizado',
                  en: 'Open Synchronized Visual Board',
                  fr: 'Ouvrir le Tableau visuel synchronisé',
                })}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Presentation className="h-3 w-3" />
                <span>
                  {L({
                    pt: 'Quadro Visual',
                    en: 'Visual Board',
                    fr: 'Tableau visuel',
                  })}
                </span>
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => void handleExitToText()}
            title={t('voice.backToText')}
            aria-label={t('voice.backToText')}
            className="rounded-md p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* STATE 1: CONSENT, MODE & VOICE SELECTION */}
      {(connectionState === 'consent' || connectionState === 'idle') && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-3.5">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: 'Aprenda conversando em tempo real com o Tutor Kudu',
                en: 'Learn through real-time voice conversation with Tutor Kudu',
                fr: 'Apprenez en discutant en temps réel avec Tutor Kudu',
              })}
            </p>
            <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
              {L({
                pt: 'Pergunte naturalmente por voz, interrompa quando quiser e continue em texto com a transcrição guardada na sua sessão privada.',
                en: 'Ask naturally by voice, interrupt anytime, and continue in text with the transcript saved in your private session.',
                fr: 'Posez vos questions naturellement à la voix, interrompez quand vous voulez et poursuivez par texte avec la transcription enregistrée dans votre session privée.',
              })}
            </p>
          </div>

          {/* Mode Selector (V1 Contextual · V2 Smart Library · V3 Learning Voice) */}
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--color-bg-surface)] p-1 border border-[var(--color-border-default)]">
            <button
              type="button"
              disabled={linkedDocuments.length === 0}
              onClick={() => setSelectedMode('document_study')}
              className={`rounded-md px-2 py-1.5 text-[10px] font-semibold transition-colors whitespace-nowrap truncate ${
                selectedMode === 'document_study'
                  ? 'bg-[var(--color-bg-navy)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              } disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer`}
            >
              {L({
                pt: `Fontes (${linkedDocuments.length})`,
                en: `Sources (${linkedDocuments.length})`,
                fr: `Sources (${linkedDocuments.length})`,
              })}
            </button>
            <button
              type="button"
              onClick={() => setSelectedMode('tutor_contextual')}
              className={`rounded-md px-2 py-1.5 text-[10px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                selectedMode === 'tutor_contextual'
                  ? 'bg-[var(--color-bg-navy)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {L({
                pt: 'Contextual',
                en: 'Contextual',
                fr: 'Contextuel',
              })}
            </button>
            <button
              type="button"
              onClick={() => setSelectedMode('oral_assessment')}
              className={`rounded-md px-2 py-1.5 text-[10px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                selectedMode === 'oral_assessment'
                  ? 'bg-[var(--color-action-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              Learning Voice
            </button>
          </div>

          {/* Learning Voice V3 Activity & Context Setup */}
          {selectedMode === 'oral_assessment' && (
            <LearningVoiceSetupPanel
              value={lvSetup}
              onChange={setLvSetup}
              availableContexts={availableContexts}
              loadingContexts={loadingContexts}
              pastSessions={pastSessions}
              onInspectPastSession={(record) => {
                setCompletedRecord(record);
                setConnectionState('ended');
              }}
            />
          )}

          {/* Voice Selector */}
          <div className="space-y-1">
            <label
              htmlFor="kudu-voice-select"
              className="block text-[11px] font-semibold text-[var(--color-text-secondary)]"
            >
              {L({
                pt: `Voz do Tutor Kudu (${locale})`,
                en: `Tutor Kudu Voice (${locale})`,
                fr: `Voix de Tutor Kudu (${locale})`,
              })}
            </label>
            <select
              id="kudu-voice-select"
              value={selectedVoice}
              onChange={(e) => setSelectedVoice(e.target.value as KuduVoiceName)}
              className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
            >
              {voiceList.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          {/* Transparent Microphone & Privacy Consent Box */}
          <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 space-y-1.5 text-[11px] text-[var(--color-text-secondary)]">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)]">
              <Mic className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
              <span>
                {L({
                  pt: 'Privacidade e Microfone',
                  en: 'Privacy & Microphone',
                  fr: 'Confidentialité & Microphone',
                })}
              </span>
            </div>
            <p className="leading-relaxed">
              {L({
                pt: 'O microfone só capta áudio enquanto a sessão estiver activa e visível. Nenhum áudio bruto é arquivado — apenas a transcrição e o resumo ficam guardados na sua sessão privada.',
                ptPT: 'O microfone só capta áudio enquanto a sessão estiver ativa e visível. Nenhum áudio bruto é arquivado — apenas a transcrição e o resumo ficam guardados na sua sessão privada.',
                en: 'Your microphone only captures audio while the session is active and visible. No raw audio is archived — only the transcript and summary are saved to your private session.',
                fr: 'Le microphone ne capte l’audio que lorsque la session est active et visible. Aucun audio brut n’est archivé — seuls la transcription et le résumé sont conservés dans votre session privée.',
              })}
            </p>
            <div className="flex items-center gap-2 pt-0.5 text-[10px] text-[var(--color-text-muted)] font-mono tabular-nums">
              <Clock className="h-3 w-3 shrink-0" />
              <span>
                {L({
                  pt: `Registo de voz: ${usageMinutes} min (${usageSessions} sessões)`,
                  en: `Voice usage: ${usageMinutes} min (${usageSessions} sessions)`,
                  fr: `Usage vocal : ${usageMinutes} min (${usageSessions} sessions)`,
                })}
              </span>
            </div>
          </div>

          </div>

          <div className="shrink-0 border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3">
            <Button
              size="sm"
              variant="primary"
              className="w-full"
              onClick={() => void handleStartVoiceSession()}
              leftIcon={<Mic className="h-3.5 w-3.5" />}
            >
              {consentAccepted
                ? t('voice.startBtn')
                : L({
                    pt: 'Autorizar microfone e iniciar',
                    en: 'Allow microphone & start',
                    fr: 'Autoriser le micro et démarrer',
                  })}
            </Button>
          </div>
        </div>
      )}

      {/* STATE 2: CONNECTING */}
      {connectionState === 'connecting' && (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 overflow-y-auto overscroll-contain px-4 py-6 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--color-action-primary)]" />
          <p className="text-xs font-semibold text-[var(--color-text-primary)]">
            {t('voice.connecting')}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {L({
              pt: 'A preparar áudio bidirecional e contexto pedagógico seguro...',
              en: 'Preparing two-way audio and secure tutoring context...',
              fr: 'Préparation de l’audio bidirectionnel et du contexte pédagogique sécurisé...',
            })}
          </p>
        </div>
      )}

      {/* STATE 3: LIVE VOICE SESSION (LISTENING / THINKING / SPEAKING / PAUSED) */}
      {isLiveSession && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-3">
          {/* Active Mic Live Telemetry Strip */}
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              {isMicActivelyCapturing ? (
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 animate-pulse"
                />
              ) : (
                <MicOff className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              )}
              <span className="truncate text-[11px] font-semibold text-[var(--color-text-primary)]">
                {isMicActivelyCapturing
                  ? t('voice.micActive')
                  : isPaused
                    ? t('voice.paused')
                    : t('voice.micMuted')}
              </span>
            </div>
            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[var(--color-action-primary)]">
              {formatDurationMMSS(elapsedSeconds)}
            </span>
          </div>

          {/* Acoustic Visualizer + Live State */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-3 text-center space-y-2.5 flex flex-col items-center">
            <KuduCompanion
              size="md"
              audioLevel={isMicActivelyCapturing ? activeLevel : 0}
              surface="kudu_voice_dock"
            />
            <AcousticBars
              level={activeLevel}
              active={!isPaused}
              accent={acousticAccent}
              barCount={12}
            />
            <p className="text-[11px] font-medium text-[var(--color-text-secondary)] flex items-center justify-center gap-1.5">
              {connectionState === 'speaking' && (
                <Volume2 className="h-3.5 w-3.5 text-[var(--color-action-primary)] shrink-0" />
              )}
              <span>{statusText}</span>
            </p>
          </div>

          {/* Learning Voice V3 Active Activity Banner & Quick Oral Actions inside Dock */}
          {selectedMode === 'oral_assessment' && activeLearningVoice && (
            <div className="rounded-lg border border-[var(--color-action-primary)]/35 bg-[var(--color-bg-surface)] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="inline-flex items-center gap-1 font-bold text-[var(--color-action-primary)] truncate">
                  <Compass className="h-3 w-3 shrink-0" />
                  <span className="truncate">{activeLearningVoice.context.topic}</span>
                </span>
                <span className="shrink-0 font-mono text-[var(--color-text-muted)]">
                  {activeLearningVoice.socraticEnabled ? 'Socrático' : 'Directo'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={isPaused}
                  onClick={() =>
                    handleLearningVoiceAction(
                      'hint_requested',
                      L({
                        pt: 'Podes dar-me uma pista progressiva sem revelar ainda a resposta completa?',
                        en: 'Can you give me a progressive hint without revealing the full answer yet?',
                        fr: 'Peux-tu me donner un indice progressif sans révéler toute la réponse ?',
                      }),
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2 py-1 text-[10px] font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                >
                  <Lightbulb className="h-3 w-3 text-[var(--color-action-primary)]" />
                  <span>
                    {L({ pt: 'Pista', en: 'Hint', fr: 'Indice' })}
                    {activeLearningVoice.hintsUsed > 0 ? ` (${activeLearningVoice.hintsUsed})` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isPaused}
                  onClick={() =>
                    handleLearningVoiceAction(
                      'direct_explanation_requested',
                      L({
                        pt: 'Por favor, dá-me agora uma explicação directa e clara deste conceito ou passo.',
                        en: 'Please give me a clear direct explanation of this concept or step now.',
                        fr: 'Donne-moi maintenant une explication directe et claire de ce concept.',
                      }),
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2 py-1 text-[10px] font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                >
                  <HelpCircle className="h-3 w-3 text-[var(--color-action-primary)]" />
                  <span>
                    {L({
                      pt: 'Explicação directa',
                      ptPT: 'Explicação direta',
                      en: 'Direct answer',
                      fr: 'Explication directe',
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isPaused}
                  onClick={() =>
                    handleLearningVoiceAction(
                      'retry_requested',
                      L({
                        pt: 'Quero tentar novamente e reformular a minha resposta.',
                        en: 'I want to try again and reformulate my answer.',
                        fr: 'Je veux réessayer et reformuler ma réponse.',
                      }),
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2 py-1 text-[10px] font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{L({ pt: 'Reformular', en: 'Retry', fr: 'Réessayer' })}</span>
                </button>
                {activeLearningVoice.activityType !== 'oral_practice' && (
                  <button
                    type="button"
                    disabled={isPaused}
                    onClick={() =>
                      handleLearningVoiceAction(
                        'next_question',
                        L({
                          pt: 'Podemos avançar para a próxima questão?',
                          en: 'Can we move to the next question?',
                          fr: 'Pouvons-nous passer à la question suivante ?',
                        }),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2 py-1 text-[10px] font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                  >
                    <ChevronRight className="h-3 w-3" />
                    <span>{L({ pt: 'Próxima', en: 'Next', fr: 'Suivante' })}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Live Transcript Preview inside Dock */}
          {(liveUserDraft || liveTutorDraft || transcript.length > 0) && (
            <div className="max-h-48 overflow-y-auto overscroll-contain rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-2.5 space-y-2 text-[11px]">
              {transcript.slice(-6).map((turn) => (
                <div key={turn.id} className="leading-relaxed">
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    {turn.role === 'user' ? `${youLabel}: ` : 'Kudu: '}
                  </span>
                  <span className="text-[var(--color-text-secondary)]">{turn.text}</span>
                </div>
              ))}
              {liveUserDraft && (
                <div className="leading-relaxed text-[var(--color-text-primary)]">
                  <span className="font-semibold">
                    {L({ pt: 'Tu (ao vivo): ', en: 'You (live): ', fr: 'Vous (en direct) : ' })}
                  </span>
                  <span>{liveUserDraft}</span>
                </div>
              )}
              {liveTutorDraft && (
                <div className="leading-relaxed text-[var(--color-action-primary)]">
                  <span className="font-semibold">
                    {L({ pt: 'Kudu (ao vivo): ', en: 'Kudu (live): ', fr: 'Kudu (en direct) : ' })}
                  </span>
                  <span>{liveTutorDraft}</span>
                </div>
              )}
              <div ref={transcriptEndRef} />
            </div>
          )}

          {/* Latest Projected Visual Aid Preview */}
          {boardVisualAids.length > 0 && (
            <div className="rounded-lg border border-[var(--color-action-primary)]/35 bg-[var(--color-bg-surface)] p-2.5 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[var(--color-action-primary)]">
                <span className="inline-flex items-center gap-1 truncate">
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span className="truncate">{boardVisualAids[0].title}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsFocusedMode(true)}
                  className="shrink-0 hover:underline cursor-pointer"
                >
                  {L({
                    pt: `Ver tudo (${boardVisualAids.length})`,
                    en: `View all (${boardVisualAids.length})`,
                    fr: `Tout voir (${boardVisualAids.length})`,
                  })}
                </button>
              </div>
              <p className="line-clamp-2 text-[11px] text-[var(--color-text-secondary)]">
                {boardVisualAids[0].body}
              </p>
              {boardVisualAids[0].documentId && boardVisualAids[0].chunkId && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenCitation({
                      id: `cit_dock_${boardVisualAids[0].id}`,
                      documentId: boardVisualAids[0].documentId!,
                      documentTitle: boardVisualAids[0].documentTitle || boardVisualAids[0].title,
                      chunkId: boardVisualAids[0].chunkId!,
                      chunkIndex: 1,
                      pageNumber: boardVisualAids[0].pageNumber ?? 1,
                      sectionHeading: boardVisualAids[0].sectionHeading || boardVisualAids[0].title,
                      excerpt: boardVisualAids[0].body,
                      relevanceScore: 0.95,
                      createdAt: boardVisualAids[0].createdAt,
                    })
                  }
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
                >
                  <BookOpen className="h-3 w-3" />
                  <span>
                    {L({
                      pt: `Abrir passagem (Pág. ${boardVisualAids[0].pageNumber ?? 1})`,
                      en: `Open passage (p. ${boardVisualAids[0].pageNumber ?? 1})`,
                      fr: `Ouvrir le passage (p. ${boardVisualAids[0].pageNumber ?? 1})`,
                    })}
                  </span>
                </button>
              )}
            </div>
          )}
          </div>

          {/* Pinned Live Controls Footer */}
          <div className="shrink-0 border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3">
            <div className="flex items-center justify-between gap-1.5">
              <Button
                size="sm"
                variant={isMuted ? 'secondary' : 'primary'}
                className="flex-1"
                onClick={handleToggleMute}
                leftIcon={isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              >
                {isMuted ? t('voice.unmute') : t('voice.mute')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={handleTogglePause}
                aria-label={isPaused ? t('voice.resume') : t('voice.pause')}
                leftIcon={isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              >
                {isPaused ? t('voice.resume') : t('voice.pause')}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => void handleEndSession()}
                aria-label={t('voice.end')}
                leftIcon={<PhoneOff className="h-3.5 w-3.5" />}
              >
                {t('voice.end')}
              </Button>
            </div>
            <p className="mt-2 text-center text-[10px] leading-tight text-[var(--color-text-muted)]">
              {L({
                pt: 'O Tutor Kudu baseia-se nas tuas fontes, mas pode cometer erros. Confirma sempre informações críticas.',
                en: 'Tutor Kudu is grounded in your sources, but can make mistakes. Always verify critical information.',
                fr: 'Le Tuteur Kudu s’appuie sur vos sources, mais peut commettre des erreurs. Vérifiez toujours les informations critiques.',
              })}
            </p>
          </div>
        </div>
      )}

      {/* STATE 4: GRACEFUL TEXT FALLBACK / ERROR */}
      {connectionState === 'error' && (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-3">
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-800 dark:text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                {L({
                  pt: 'Não foi possível manter a ligação de voz',
                  en: 'Could not maintain the voice connection',
                  fr: 'Impossible de maintenir la connexion vocale',
                })}
              </p>
              <p className="text-[11px] leading-relaxed opacity-90">
                {errorDetail ||
                  L({
                    pt: 'Verifique o microfone ou a ligação à internet. A sua conversa pode continuar imediatamente por texto.',
                    en: 'Check your microphone or internet connection. Your conversation can continue immediately via text.',
                    fr: 'Vérifiez votre microphone ou votre connexion Internet. Votre conversation peut se poursuivre immédiatement par texte.',
                  })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="flex-1"
              onClick={() => setConnectionState('consent')}
            >
              {L({ pt: 'Tentar novamente', en: 'Try again', fr: 'Réessayer' })}
            </Button>
            <Button
              size="sm"
              variant="primary"
              className="flex-1"
              onClick={() => void handleExitToText()}
              leftIcon={<MessageSquare className="h-3.5 w-3.5" />}
            >
              {t('voice.continueText')}
            </Button>
          </div>
        </div>
      )}

      {/* STATE 5: POST-SESSION SUMMARY & ARTIFACT SAVE */}
      {connectionState === 'ended' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {finalizing ? (
            <div className="flex flex-1 items-center justify-center gap-2 p-4 text-xs text-[var(--color-text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--color-action-primary)]" />
              <span>
                {L({
                  pt: 'A guardar transcrição no chat e gerar resumo pedagógico...',
                  en: 'Saving transcript to chat and generating study summary...',
                  fr: 'Enregistrement de la transcription et génération du résumé pédagogique...',
                })}
              </span>
            </div>
          ) : (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
                    <span className="font-semibold text-[var(--color-status-success)]">
                      {L({
                        pt: 'Sessão de voz concluída',
                        en: 'Voice session completed',
                        fr: 'Session vocale terminée',
                      })}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatDurationMMSS(completedRecord?.durationSeconds ?? elapsedSeconds)} ·{' '}
                      {L({
                        pt: `${completedRecord?.turnCount ?? transcript.length} turno(s)`,
                        en: `${completedRecord?.turnCount ?? transcript.length} turn(s)`,
                        fr: `${completedRecord?.turnCount ?? transcript.length} tour(s)`,
                      })}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-[var(--color-text-primary)]">
                    {completedRecord?.summary?.headline ||
                      L({
                        pt: 'Resumo da sessão Kudu Voice',
                        en: 'Kudu Voice session summary',
                        fr: 'Résumé de la session Kudu Voice',
                      })}
                  </h4>
                </div>

                {completedRecord?.mode === 'oral_assessment' &&
                completedRecord.learningVoice?.evaluation ? (
                  <LearningVoiceSummaryCard record={completedRecord} />
                ) : (
                  completedRecord?.summary && (
                    <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 space-y-2 text-[11px]">
                      {completedRecord.summary.keyPoints.length > 0 && (
                        <div className="space-y-1">
                          <p className="font-semibold text-[var(--color-text-primary)]">
                            {L({ pt: 'Pontos-chave', en: 'Key points', fr: 'Points clés' })}
                          </p>
                          <ul className="list-disc pl-4 space-y-0.5 text-[var(--color-text-secondary)]">
                            {completedRecord.summary.keyPoints.slice(0, 3).map((pt, i) => (
                              <li key={i}>{pt}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {completedRecord.summary.recommendations.length > 0 && (
                        <div className="space-y-1 pt-1 border-t border-[var(--color-border-default)]">
                          <p className="font-semibold text-[var(--color-text-primary)]">
                            {L({ pt: 'Recomendações', en: 'Recommendations', fr: 'Recommandations' })}
                          </p>
                          <p className="text-[var(--color-text-secondary)]">
                            {completedRecord.summary.recommendations[0]}
                          </p>
                        </div>
                      )}
                    </div>
                  )
                )}
              </div>

              <div className="shrink-0 border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  {completedRecord && (
                    <Button
                      size="sm"
                      variant={completedRecord.savedArtifactId ? 'secondary' : 'primary'}
                      loading={savingArtifact}
                      disabled={Boolean(completedRecord.savedArtifactId)}
                      onClick={() => void handleSaveAsArtifact()}
                      leftIcon={
                        completedRecord.savedArtifactId ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <BookmarkPlus className="h-3.5 w-3.5" />
                        )
                      }
                      className="flex-1"
                    >
                      {completedRecord.savedArtifactId
                        ? t('voice.artifactSaved')
                        : t('voice.saveArtifact')}
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setCompletedRecord(null);
                      setConnectionState('consent');
                    }}
                  >
                    {L({ pt: 'Nova sessão', en: 'New session', fr: 'Nouvelle session' })}
                  </Button>

                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleExitToText()}
                    leftIcon={<MessageSquare className="h-3.5 w-3.5" />}
                    className="flex-1"
                  >
                    {t('voice.continueText')}
                  </Button>
                </div>
                <p className="mt-2 text-center text-[10px] leading-tight text-[var(--color-text-muted)]">
                  {L({
                    pt: 'O Tutor Kudu baseia-se nas tuas fontes, mas pode cometer erros. Confirma sempre informações críticas.',
                    en: 'Tutor Kudu is grounded in your sources, but can make mistakes. Always verify critical information.',
                    fr: 'Le Tuteur Kudu s’appuie sur vos sources, mais peut commettre des erreurs. Vérifiez toujours les informations critiques.',
                  })}
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
