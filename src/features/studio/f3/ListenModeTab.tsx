import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  FastForward,
  Headphones,
  HelpCircle,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Rewind,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { kudulaApi } from '@/src/lib/api/client';
import type {
  LibraryDocument,
  ListenSegment,
  StudioCitation,
  StudioListenScript,
} from '@/src/types/contracts';
import { EpistemicBadge } from './EpistemicBadge';

interface ListenModeTabProps {
  workspaceId: string;
  listenScript?: StudioListenScript;
  linkedDocuments: LibraryDocument[];
  activeDocument: LibraryDocument | null;
  isPreparing: boolean;
  onPrepare: (input: { documentId?: string | null; mode: 'full' | 'essential' }) => void;
  onOpenCitation: (citation: StudioCitation) => void;
  onAskTutorAboutSegment: (segment: ListenSegment) => void;
  onOpenAddSources: () => void;
}

type VoiceChoice = 'Kore' | 'Puck' | 'Charon';
const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5] as const;

const VOICE_OPTIONS: Array<{ id: VoiceChoice; label: string; tone: string }> = [
  { id: 'Kore', label: 'Kore', tone: 'Clara e equilibrada' },
  { id: 'Puck', label: 'Puck', tone: 'Dinâmica e didáctica' },
  { id: 'Charon', label: 'Charon', tone: 'Calma e expositiva' },
];

/**
 * SCR-106 — Modo Ouvir — Áudio Síncrono e Pausa Socrática
 * Synchronized teleprompter + Gemini TTS unary WAV per segment with automatic
 * browser Web Speech API fallback + interactive Socratic comprehension pauses.
 */
export function ListenModeTab({
  workspaceId,
  listenScript,
  linkedDocuments,
  activeDocument,
  isPreparing,
  onPrepare,
  onOpenCitation,
  onAskTutorAboutSegment,
  onOpenAddSources,
}: ListenModeTabProps) {
  const [selectedDocId, setSelectedDocId] = useState<string>(
    listenScript?.documentId ?? activeDocument?.id ?? linkedDocuments[0]?.id ?? '',
  );
  const [mode, setMode] = useState<'full' | 'essential'>(listenScript?.mode ?? 'essential');
  const [voice, setVoice] = useState<VoiceChoice>('Kore');
  const [speed, setSpeed] = useState<number>(1.0);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState<boolean>(false);
  const [activeEngine, setActiveEngine] = useState<'idle' | 'gemini-tts' | 'browser-fallback'>(
    'idle',
  );
  const [engineNote, setEngineNote] = useState<string | null>(null);

  // Socratic checkpoint tracking: segmentId -> chosen optionId
  const [answersBySegment, setAnswersBySegment] = useState<Record<string, string>>({});
  const [pausedAtCheckpointId, setPausedAtCheckpointId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const playbackRunIdRef = useRef<number>(0);
  const speedRef = useRef<number>(speed);
  const segmentRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    speedRef.current = speed;
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (listenScript?.documentId) {
      setSelectedDocId(listenScript.documentId);
      setMode(listenScript.mode);
    } else if (activeDocument?.id && !selectedDocId) {
      setSelectedDocId(activeDocument.id);
    }
  }, [listenScript?.documentId, listenScript?.mode, activeDocument?.id, selectedDocId]);

  const stopAllAudio = useCallback(() => {
    playbackRunIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech synthesis errors on unsupported browsers
      }
    }
    setIsPlaying(false);
    setIsLoadingAudio(false);
  }, []);

  // Reset playback state when a new script is prepared
  useEffect(() => {
    stopAllAudio();
    setActiveIndex(0);
    setPausedAtCheckpointId(null);
    setAnswersBySegment({});
    setActiveEngine('idle');
    setEngineNote(null);
  }, [listenScript?.generatedAt, stopAllAudio]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      stopAllAudio();
    };
  }, [stopAllAudio]);

  const segments = listenScript?.segments ?? [];
  const currentSegment = segments[activeIndex] ?? null;

  // Auto-scroll active teleprompter segment into view
  useEffect(() => {
    if (!autoScroll || !currentSegment) return;
    const node = segmentRefs.current[currentSegment.id];
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex, autoScroll, currentSegment]);

  const playSegmentAt = useCallback(
    async (index: number) => {
      if (!listenScript || index < 0 || index >= listenScript.segments.length) {
        stopAllAudio();
        return;
      }

      stopAllAudio();
      const runId = playbackRunIdRef.current;
      const seg = listenScript.segments[index];
      setActiveIndex(index);
      setPausedAtCheckpointId(null);
      setIsPlaying(true);
      setIsLoadingAudio(true);

      const handleSegmentComplete = () => {
        if (playbackRunIdRef.current !== runId) return;

        // If this segment has an unanswered Socratic checkpoint, pause automatically
        if (seg.socraticPause && !answersBySegment[seg.id]) {
          setIsPlaying(false);
          setIsLoadingAudio(false);
          setPausedAtCheckpointId(seg.id);
          return;
        }

        if (index + 1 < listenScript.segments.length) {
          void playSegmentAt(index + 1);
        } else {
          setIsPlaying(false);
          setIsLoadingAudio(false);
        }
      };

      const speakWithBrowserFallback = (reason?: string) => {
        if (playbackRunIdRef.current !== runId) return;
        setActiveEngine('browser-fallback');
        setEngineNote(
          reason || 'Voz do navegador activa (Web Speech API — fallback automático em Português).',
        );
        setIsLoadingAudio(false);

        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          setIsPlaying(false);
          setEngineNote(
            'Este navegador não suporta síntese de voz local. Pode acompanhar a leitura síncrona e responder às pausas socráticas.',
          );
          return;
        }

        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(seg.text);
          utterance.lang = 'pt-PT';
          utterance.rate = speedRef.current;
          const voices = window.speechSynthesis.getVoices();
          const ptVoice =
            voices.find((v) => v.lang.toLowerCase().startsWith('pt')) ?? voices[0] ?? null;
          if (ptVoice) utterance.voice = ptVoice;
          utterance.onend = () => handleSegmentComplete();
          utterance.onerror = () => {
            if (playbackRunIdRef.current !== runId) return;
            setIsPlaying(false);
          };
          window.speechSynthesis.speak(utterance);
        } catch {
          setIsPlaying(false);
        }
      };

      const cacheKey = `${voice}:${seg.id}:${seg.text.slice(0, 60)}`;
      let audioBase64 = audioCacheRef.current.get(cacheKey);

      if (!audioBase64) {
        try {
          const res = await kudulaApi.synthesizeListenAudio(workspaceId, {
            text: seg.text,
            voiceName: voice,
          });
          if (playbackRunIdRef.current !== runId) return;
          if (res.data.engine === 'gemini-tts' && res.data.audioBase64) {
            audioBase64 = res.data.audioBase64;
            audioCacheRef.current.set(cacheKey, audioBase64);
          } else {
            speakWithBrowserFallback(res.data.fallbackReason);
            return;
          }
        } catch {
          if (playbackRunIdRef.current !== runId) return;
          speakWithBrowserFallback('Serviço Gemini TTS indisponível; a usar voz do navegador.');
          return;
        }
      }

      if (playbackRunIdRef.current !== runId) return;

      try {
        const audio = new Audio(`data:audio/wav;base64,${audioBase64}`);
        audio.playbackRate = speedRef.current;
        audioRef.current = audio;
        setActiveEngine('gemini-tts');
        setEngineNote(`Gemini TTS (${voice}) · WAV síncrono`);
        setIsLoadingAudio(false);

        audio.onended = () => handleSegmentComplete();
        audio.onerror = () => {
          speakWithBrowserFallback('Erro ao reproduzir áudio WAV; a usar voz do navegador.');
        };

        await audio.play();
      } catch {
        speakWithBrowserFallback(
          'Reprodução directa bloqueada pelo navegador; a usar voz local em Português.',
        );
      }
    },
    [listenScript, stopAllAudio, answersBySegment, voice, workspaceId],
  );

  const handleTogglePlay = () => {
    if (isPlaying || isLoadingAudio) {
      stopAllAudio();
    } else {
      void playSegmentAt(activeIndex);
    }
  };

  const handleSelectOption = (segmentId: string, optionId: string) => {
    setAnswersBySegment((prev) => ({ ...prev, [segmentId]: optionId }));
  };

  const handleContinueAfterPause = () => {
    setPausedAtCheckpointId(null);
    if (activeIndex + 1 < segments.length) {
      void playSegmentAt(activeIndex + 1);
    }
  };

  const handleOpenSourcePassage = (seg: ListenSegment) => {
    onOpenCitation({
      id: `listen-${seg.id}`,
      documentId: seg.documentId,
      documentTitle: seg.documentTitle,
      chunkId: seg.chunkId,
      chunkIndex: seg.index,
      pageNumber: seg.pageNumber,
      sectionHeading: seg.sectionHeading,
      excerpt: seg.text.slice(0, 220),
      relevanceScore: 1,
      createdAt: listenScript?.generatedAt ?? new Date().toISOString(),
    });
  };

  const totalCheckpoints = segments.filter((s) => Boolean(s.socraticPause)).length;
  const answeredCheckpoints = segments.filter(
    (s) => s.socraticPause && Boolean(answersBySegment[s.id]),
  );
  const correctCheckpoints = answeredCheckpoints.filter((s) => {
    const chosenId = answersBySegment[s.id];
    return s.socraticPause?.options.find((o) => o.id === chosenId)?.isCorrect;
  }).length;

  const totalEstimatedSec = segments.reduce((sum, s) => sum + s.estimatedSeconds, 0);
  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

  if (linkedDocuments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-bg-container)] text-[var(--color-action-primary)]">
            <Headphones className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-[var(--color-text-primary)]">
            Modo Ouvir com Áudio Síncrono (SCR-106)
          </h3>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Vincule pelo menos um documento da Smart Library para ouvir as passagens com destaque
            síncrono e pausas socráticas de verificação de compreensão.
          </p>
          <Button size="sm" onClick={onOpenAddSources} leftIcon={<Plus className="h-4 w-4" />}>
            Adicionar Fontes da Smart Library
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--color-bg-canvas)]">
      {/* Top Control Header */}
      <div className="shrink-0 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 sm:px-6 py-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Headphones className="h-4 w-4 text-[var(--color-action-primary)]" />
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                Modo Ouvir — Áudio Síncrono &amp; Pausa Socrática
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              Ouça o documento bloco a bloco com leitura acompanhada e perguntas de verificação nos
              pontos-chave.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Seleccionar documento para ouvir"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="max-w-[220px] truncate rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)]"
            >
              {linkedDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => setMode('essential')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'essential'
                    ? 'bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-2xs'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                Só o essencial
              </button>
              <button
                type="button"
                onClick={() => setMode('full')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'full'
                    ? 'bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-2xs'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                Capítulo completo
              </button>
            </div>

            <Button
              size="sm"
              loading={isPreparing}
              onClick={() => onPrepare({ documentId: selectedDocId || null, mode })}
              leftIcon={
                listenScript ? (
                  <RefreshCw className="h-3.5 w-3.5" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )
              }
            >
              {listenScript ? 'Regenerar Guião' : 'Preparar Áudio Síncrono'}
            </Button>
          </div>
        </div>

        {/* Engine & Real Progress Strip */}
        {listenScript && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-default)] pt-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-[var(--color-text-secondary)]">
              <span className="font-mono text-[11px] font-semibold text-[var(--color-text-primary)]">
                Bloco {activeIndex + 1} de {segments.length}
              </span>
              <span>·</span>
              <span className="font-mono text-[11px]">
                Duração estimada: {formatDuration(totalEstimatedSec)}
              </span>
              <span>·</span>
              <span className="font-mono text-[11px]">
                Pausas Socráticas: {answeredCheckpoints.length}/{totalCheckpoints}
                {answeredCheckpoints.length > 0
                  ? ` (${correctCheckpoints} correctas)`
                  : ''}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                  activeEngine === 'gemini-tts'
                    ? 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300'
                    : activeEngine === 'browser-fallback'
                      ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)]'
                }`}
              >
                <Volume2 className="h-3 w-3" />
                {activeEngine === 'gemini-tts'
                  ? 'Gemini TTS (WAV)'
                  : activeEngine === 'browser-fallback'
                    ? 'Voz do Navegador (PT)'
                    : 'Pronto (Gemini TTS + Fallback)'}
              </span>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={(e) => setAutoScroll(e.target.checked)}
                  className="rounded border-[var(--color-border-strong)]"
                />
                Auto-scroll
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Main Teleprompter + Socratic Checkpoints Area */}
      {!listenScript ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-lg rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 text-center space-y-3">
            <Headphones className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
              Transforme os seus apontamentos em audição activa
            </h3>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Escolha entre <strong>Só o essencial</strong> ou <strong>Capítulo completo</strong> e
              clique em <strong>Preparar Áudio Síncrono</strong>. A Kudula segmenta o texto real do
              documento e insere pausas socráticas interactivas para testar a sua compreensão.
            </p>
            <Button
              size="sm"
              loading={isPreparing}
              onClick={() => onPrepare({ documentId: selectedDocId || null, mode })}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              Preparar Áudio Síncrono
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
            <div className="mx-auto max-w-3xl space-y-4">
              {engineNote && (
                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3.5 py-2 text-xs text-[var(--color-text-secondary)]">
                  {engineNote}
                </div>
              )}

              {segments.map((seg, idx) => {
                const isCurrent = idx === activeIndex;
                const chosenOptionId = answersBySegment[seg.id];
                const chosenOption = seg.socraticPause?.options.find(
                  (o) => o.id === chosenOptionId,
                );
                const isCheckpointFocused = pausedAtCheckpointId === seg.id;

                return (
                  <div
                    key={seg.id}
                    ref={(el) => {
                      segmentRefs.current[seg.id] = el;
                    }}
                    className={`rounded-2xl border transition-all ${
                      isCurrent
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] shadow-sm ring-1 ring-[var(--color-action-primary)]/20'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/75 hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    <div className="p-4 sm:p-5 space-y-3">
                      {/* Segment Metadata Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                              isCurrent
                                ? 'bg-[var(--color-action-primary)] text-white'
                                : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                            {seg.keyConcept}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                            Pág. {seg.pageNumber} · ~{seg.estimatedSeconds}s
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <EpistemicBadge status={seg.epistemicStatus} />
                          <button
                            type="button"
                            onClick={() => handleOpenSourcePassage(seg)}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-default)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                          >
                            <BookOpen className="h-3 w-3" />
                            <span>Ver passagem</span>
                          </button>
                        </div>
                      </div>

                      {/* Synchronized Teleprompter Text */}
                      <button
                        type="button"
                        onClick={() => void playSegmentAt(idx)}
                        className="block w-full text-left cursor-pointer group"
                      >
                        <p
                          className={`text-sm leading-relaxed transition-colors ${
                            isCurrent
                              ? 'font-medium text-[var(--color-text-primary)]'
                              : 'text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)]'
                          }`}
                        >
                          {seg.text}
                        </p>
                      </button>

                      {/* Footer action to deepen with Tutor */}
                      <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--color-text-muted)]">
                        <span>{seg.sectionHeading}</span>
                        <button
                          type="button"
                          onClick={() => onAskTutorAboutSegment(seg)}
                          className="font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
                        >
                          Perguntar ao Tutor Kudu →
                        </button>
                      </div>
                    </div>

                    {/* Interactive Socratic Pause Card */}
                    {seg.socraticPause && (
                      <div
                        className={`border-t px-4 sm:px-5 py-4 rounded-b-2xl space-y-3 ${
                          isCheckpointFocused
                            ? 'border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/25'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-text-primary)]">
                            <HelpCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                            <span>Pausa Socrática Interactiva</span>
                          </div>
                          {isCheckpointFocused && (
                            <span className="rounded-md bg-amber-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                              Áudio em pausa
                            </span>
                          )}
                        </div>

                        <p className="text-xs sm:text-sm font-medium text-[var(--color-text-primary)]">
                          {seg.socraticPause.question}
                        </p>

                        <div className="space-y-2">
                          {seg.socraticPause.options.map((opt) => {
                            const isSelected = chosenOptionId === opt.id;
                            const showResult = Boolean(chosenOptionId);
                            let borderCls =
                              'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:border-[var(--color-action-primary)]';
                            if (showResult && opt.isCorrect) {
                              borderCls =
                                'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200';
                            } else if (showResult && isSelected && !opt.isCorrect) {
                              borderCls =
                                'border-rose-400 bg-rose-50/80 dark:bg-rose-950/35 text-rose-900 dark:text-rose-200';
                            }

                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleSelectOption(seg.id, opt.id)}
                                className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${borderCls}`}
                              >
                                <span className="mt-0.5 shrink-0">
                                  {showResult && opt.isCorrect ? (
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                  ) : showResult && isSelected && !opt.isCorrect ? (
                                    <XCircle className="h-4 w-4 text-rose-600" />
                                  ) : (
                                    <span className="inline-block h-3.5 w-3.5 rounded-full border border-[var(--color-border-strong)]" />
                                  )}
                                </span>
                                <span className="flex-1 leading-relaxed">{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {chosenOption && (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3.5 py-2.5">
                            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                              <strong className="text-[var(--color-text-primary)]">
                                {chosenOption.isCorrect
                                  ? 'Excelente leitura: '
                                  : 'Nota pedagógica: '}
                              </strong>
                              {chosenOption.feedback}
                            </p>
                            {isCheckpointFocused && activeIndex + 1 < segments.length && (
                              <Button
                                size="sm"
                                onClick={handleContinueAfterPause}
                                leftIcon={<Play className="h-3.5 w-3.5" />}
                              >
                                Continuar audição
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sticky Bottom Audio Transport Dock */}
          <div className="shrink-0 border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 sm:px-6 py-3">
            <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3">
              {/* Transport Controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={() => void playSegmentAt(Math.max(0, activeIndex - 1))}
                  aria-label="Bloco anterior"
                  className="rounded-lg border border-[var(--color-border-default)] p-2 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-40 cursor-pointer"
                >
                  <Rewind className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? 'Pausar audição' : 'Iniciar audição'}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-action-primary)] px-4 text-xs font-bold text-[var(--color-action-text)] shadow-xs hover:opacity-95 cursor-pointer"
                >
                  {isLoadingAudio ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  <span>
                    {isLoadingAudio
                      ? 'A sintetizar...'
                      : isPlaying
                        ? 'Pausar'
                        : 'Ouvir bloco actual'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={activeIndex >= segments.length - 1}
                  onClick={() =>
                    void playSegmentAt(Math.min(segments.length - 1, activeIndex + 1))
                  }
                  aria-label="Próximo bloco"
                  className="rounded-lg border border-[var(--color-border-default)] p-2 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-40 cursor-pointer"
                >
                  <FastForward className="h-4 w-4" />
                </button>
              </div>

              {/* Speed & Voice Selectors */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Velocidade de reprodução"
                  className="inline-flex rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-0.5"
                >
                  {SPEED_OPTIONS.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setSpeed(rate)}
                      className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold cursor-pointer ${
                        speed === rate
                          ? 'bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-2xs'
                          : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Voz do narrador Gemini TTS"
                  value={voice}
                  onChange={(e) => setVoice(e.target.value as VoiceChoice)}
                  className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)]"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      Voz {v.label} ({v.tone})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
