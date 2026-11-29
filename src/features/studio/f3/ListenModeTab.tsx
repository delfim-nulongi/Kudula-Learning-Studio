import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Edit3,
  FileText,
  Headphones,
  HelpCircle,
  Layers,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Sparkles,
  Type,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import {
  getReaderTypographyClasses,
  ManualTextEditHelpersBar,
  ReflowedTextContent,
  useReaderTypographyPrefs,
  WordFormattingToolbar,
} from '@/src/features/library/WordFormattingToolbar';
import { kudulaApi } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  LibraryDocument,
  ListenSegment,
  ListenVoiceProfileId,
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
  onTrainFlashcards?: (input: { topic: string; documentId?: string | null }) => void;
  onOpenAddSources: () => void;
}

const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5] as const;
const SPECTRUM_BAR_COUNT = 22;
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

interface TimedSentence {
  text: string;
  charStart: number;
  charEnd: number;
  startRatio: number;
  endRatio: number;
}

function splitIntoTimedSentences(text: string): TimedSentence[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const rawParts = cleaned
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (rawParts.length === 0) {
    return [{ text: cleaned, charStart: 0, charEnd: cleaned.length, startRatio: 0, endRatio: 1 }];
  }

  const weights = rawParts.map((part) => Math.max(14, part.length));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  let cursorChar = 0;
  let accWeight = 0;
  return rawParts.map((part, idx) => {
    const foundAt = cleaned.indexOf(part, cursorChar);
    const charStart = foundAt >= 0 ? foundAt : cursorChar;
    const charEnd = charStart + part.length;
    cursorChar = charEnd;

    const startRatio = accWeight / totalWeight;
    accWeight += weights[idx];
    const endRatio = idx === rawParts.length - 1 ? 1 : accWeight / totalWeight;
    return { text: part, charStart, charEnd, startRatio, endRatio };
  });
}

interface VoiceOptionMeta {
  id: ListenVoiceProfileId;
  label: string;
  gender: 'female' | 'male';
  variantGroup: 'pt-AO-PT' | 'pt-BR';
  variantTag: string;
  browserLang: 'pt-PT' | 'pt-BR';
  tone: { pt: string; ptPT?: string; en: string; fr: string };
  geminiVoice: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
}

const VOICE_PROFILES: VoiceOptionMeta[] = [
  {
    id: 'nadia_pt_ao',
    label: 'Nádia',
    gender: 'female',
    variantGroup: 'pt-AO-PT',
    variantTag: 'PT-AO',
    browserLang: 'pt-PT',
    tone: {
      pt: 'Suave e calorosa',
      en: 'Warm and clear',
      fr: 'Douce et chaleureuse',
    },
    geminiVoice: 'Zephyr',
  },
  {
    id: 'ines_pt_pt',
    label: 'Inês',
    gender: 'female',
    variantGroup: 'pt-AO-PT',
    variantTag: 'PT-PT',
    browserLang: 'pt-PT',
    tone: {
      pt: 'Clara e didáctica',
      ptPT: 'Clara e didática',
      en: 'Clear and didactic',
      fr: 'Claire et didactique',
    },
    geminiVoice: 'Kore',
  },
  {
    id: 'mateus_pt_ao',
    label: 'Mateus',
    gender: 'male',
    variantGroup: 'pt-AO-PT',
    variantTag: 'PT-AO',
    browserLang: 'pt-PT',
    tone: {
      pt: 'Sereno e expositivo',
      en: 'Calm and expository',
      fr: 'Serein et posé',
    },
    geminiVoice: 'Charon',
  },
  {
    id: 'sofia_pt_br',
    label: 'Sofia',
    gender: 'female',
    variantGroup: 'pt-BR',
    variantTag: 'PT-BR',
    browserLang: 'pt-BR',
    tone: {
      pt: 'Natural e envolvente',
      en: 'Natural and engaging',
      fr: 'Naturelle et engageante',
    },
    geminiVoice: 'Zephyr',
  },
  {
    id: 'clara_pt_br',
    label: 'Clara',
    gender: 'female',
    variantGroup: 'pt-BR',
    variantTag: 'PT-BR',
    browserLang: 'pt-BR',
    tone: {
      pt: 'Calma e equilibrada',
      en: 'Calm and balanced',
      fr: 'Calme et équilibrée',
    },
    geminiVoice: 'Kore',
  },
  {
    id: 'lucas_pt_br',
    label: 'Lucas',
    gender: 'male',
    variantGroup: 'pt-BR',
    variantTag: 'PT-BR',
    browserLang: 'pt-BR',
    tone: {
      pt: 'Fluido e didáctico',
      ptPT: 'Fluido e didático',
      en: 'Fluid and didactic',
      fr: 'Fluide et didactique',
    },
    geminiVoice: 'Puck',
  },
];

const FEMALE_PT_VOICE_HINTS = [
  'joana',
  'raquel',
  'inês',
  'ines',
  'francisca',
  'maria',
  'catarina',
  'luciana',
  'fernanda',
  'vitória',
  'vitoria',
  'camila',
  'letícia',
  'leticia',
  'helena',
  'thalita',
  'yara',
  'female',
  'mulher',
  'feminina',
];

const MALE_PT_VOICE_HINTS = [
  'duarte',
  'cristiano',
  'antónio',
  'antonio',
  'daniel',
  'ricardo',
  'felipe',
  'fábio',
  'fabio',
  'humberto',
  'nicolau',
  'male',
  'homem',
  'masculina',
];

function selectBestBrowserVoice(
  voices: SpeechSynthesisVoice[],
  profile: VoiceOptionMeta,
  appLocale: string,
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  if (appLocale === 'en-US' || appLocale === 'fr-FR') {
    const prefix = appLocale.slice(0, 2).toLowerCase();
    const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
    if (langVoices.length > 0) {
      const naturalMatch = langVoices.find((v) => /natural|neural|online|google/i.test(v.name));
      return naturalMatch ?? langVoices[0] ?? null;
    }
  }

  const ptVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('pt'));
  if (ptVoices.length === 0) return null;

  const targetLang = profile.browserLang.toLowerCase();
  const exactVariant = ptVoices.filter((v) => v.lang.toLowerCase().startsWith(targetLang));
  const pool = exactVariant.length > 0 ? exactVariant : ptVoices;

  const hints = profile.gender === 'female' ? FEMALE_PT_VOICE_HINTS : MALE_PT_VOICE_HINTS;
  const genderMatch = pool.find((v) => {
    const lower = v.name.toLowerCase();
    return hints.some((h) => lower.includes(h));
  });
  if (genderMatch) return genderMatch;

  const naturalMatch = pool.find((v) => /natural|neural|online|google/i.test(v.name));
  return naturalMatch ?? pool[0] ?? null;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
}

/**
 * SCR-106 — Modo Ouvir — Sintetizador Áudio Síncrono & Pausa Socrática
 * Two-zone studio experience:
 *  - Left Rail: Real source selector, Gemini Neural Voice selector, and interactive track playlist.
 *  - Right Studio Stage: Master Audio Deck (±15s seek, scrub bar with Socratic markers, reactive spectrum),
 *    real Sustained Focus ring, sentence-by-sentence karaoke transcript, inline editing,
 *    interactive Socratic Pause cards, and direct Flashcards & Tutor Kudu bridges.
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
  onTrainFlashcards,
  onOpenAddSources,
}: ListenModeTabProps) {
  const { locale, t } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const { prefs, updatePref, resetPrefs } = useReaderTypographyPrefs();
  const typography = getReaderTypographyClasses(prefs);

  const [selectedDocId, setSelectedDocId] = useState<string>(
    listenScript?.documentId ?? activeDocument?.id ?? linkedDocuments[0]?.id ?? '',
  );
  const [mode, setMode] = useState<'full' | 'essential'>(listenScript?.mode ?? 'full');
  const [voiceProfileId, setVoiceProfileId] = useState<ListenVoiceProfileId>('nadia_pt_ao');
  const selectedVoiceProfile =
    VOICE_PROFILES.find((v) => v.id === voiceProfileId) ?? VOICE_PROFILES[0];
  const [speed, setSpeed] = useState<number>(1.0);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [autoPlayNext, setAutoPlayNext] = useState<boolean>(true);
  const [showFormattingBar, setShowFormattingBar] = useState<boolean>(false);

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState<boolean>(false);
  const [activeEngine, setActiveEngine] = useState<'idle' | 'gemini-tts' | 'browser-fallback'>(
    'idle',
  );
  const [engineNote, setEngineNote] = useState<string | null>(null);

  // Live playback timing & sentence karaoke sync
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [durationSec, setDurationSec] = useState<number>(0);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number>(0);
  const [wavePhase, setWavePhase] = useState<number>(0);
  const [completedSegmentIds, setCompletedSegmentIds] = useState<Set<string>>(new Set());

  // Manual segment text overrides (synced immediately with TTS playback)
  const [editedSegmentTexts, setEditedSegmentTexts] = useState<Record<string, string>>({});
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
  const [segmentDraft, setSegmentDraft] = useState<string>('');
  const editedSegmentTextsRef = useRef<Record<string, string>>({});
  const segmentTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Socratic checkpoint tracking: segmentId -> chosen optionId
  const [answersBySegment, setAnswersBySegment] = useState<Record<string, string>>({});
  const [pausedAtCheckpointId, setPausedAtCheckpointId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const playbackRunIdRef = useRef<number>(0);
  const speedRef = useRef<number>(speed);
  const autoPlayNextRef = useRef<boolean>(autoPlayNext);
  const answersRef = useRef<Record<string, string>>(answersBySegment);
  const segmentRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const fallbackTimerRef = useRef<number | null>(null);

  const localizedVoiceDisplay = useMemo(
    () => (v: VoiceOptionMeta) => ({
      genderLabel:
        v.gender === 'female'
          ? L({ pt: 'Feminina', en: 'Female', fr: 'Féminine' })
          : L({ pt: 'Masculina', en: 'Male', fr: 'Masculine' }),
      tone: L(v.tone),
      langTag: locale === 'en-US' ? 'EN-US' : locale === 'fr-FR' ? 'FR-FR' : v.variantTag,
    }),
    [locale],
  );

  useEffect(() => {
    editedSegmentTextsRef.current = editedSegmentTexts;
  }, [editedSegmentTexts]);

  useEffect(() => {
    autoPlayNextRef.current = autoPlayNext;
  }, [autoPlayNext]);

  useEffect(() => {
    answersRef.current = answersBySegment;
  }, [answersBySegment]);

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

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const stopAllAudio = useCallback(() => {
    playbackRunIdRef.current += 1;
    clearFallbackTimer();
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.onloadedmetadata = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore unsupported browser speech synthesis
      }
    }
    setIsPlaying(false);
    setIsLoadingAudio(false);
  }, [clearFallbackTimer]);

  // Reset playback state when a new script is prepared
  useEffect(() => {
    stopAllAudio();
    setActiveIndex(0);
    setCurrentTimeSec(0);
    setDurationSec(listenScript?.segments[0]?.estimatedSeconds ?? 0);
    setActiveSentenceIdx(0);
    setCompletedSegmentIds(new Set());
    setPausedAtCheckpointId(null);
    setAnswersBySegment({});
    setEditedSegmentTexts({});
    setEditingSegmentId(null);
    setSegmentDraft('');
    setActiveEngine('idle');
    setEngineNote(null);
  }, [listenScript?.generatedAt, stopAllAudio]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      stopAllAudio();
    };
  }, [stopAllAudio]);

  // Reactive spectrum animation loop strictly while audio is playing
  useEffect(() => {
    if (!isPlaying || isLoadingAudio) return;
    let rafId = 0;
    let lastTick = performance.now();
    const loop = (now: number) => {
      if (now - lastTick >= 90) {
        setWavePhase((p) => (p + 0.38) % (Math.PI * 20));
        lastTick = now;
      }
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, isLoadingAudio]);

  const segments = listenScript?.segments ?? [];
  const currentSegment = segments[activeIndex] ?? null;

  // Precompute cumulative timeline ranges for each segment (MM:SS - MM:SS)
  const segmentRanges = useMemo(() => {
    let cursor = 0;
    return segments.map((s) => {
      const start = cursor;
      const end = cursor + s.estimatedSeconds;
      cursor = end;
      return { start, end };
    });
  }, [segments]);

  const activeSegmentText = currentSegment
    ? editedSegmentTexts[currentSegment.id] ?? currentSegment.text
    : '';

  const activeSentences = useMemo(
    () => splitIntoTimedSentences(activeSegmentText),
    [activeSegmentText],
  );

  // Sync activeSentenceIdx from currentTimeSec / durationSec when using HTMLAudioElement
  useEffect(() => {
    if (activeEngine !== 'gemini-tts' || activeSentences.length === 0) return;
    const effectiveDur = durationSec > 0 ? durationSec : currentSegment?.estimatedSeconds ?? 1;
    const ratio = Math.min(0.999, Math.max(0, currentTimeSec / Math.max(0.1, effectiveDur)));
    const idx = activeSentences.findIndex((s) => ratio >= s.startRatio && ratio < s.endRatio);
    if (idx >= 0) {
      setActiveSentenceIdx(idx);
    } else if (ratio >= 0.99) {
      setActiveSentenceIdx(activeSentences.length - 1);
    }
  }, [activeEngine, currentTimeSec, durationSec, activeSentences, currentSegment?.estimatedSeconds]);

  // Auto-scroll active teleprompter segment into view
  useEffect(() => {
    if (!autoScroll || !currentSegment) return;
    const node = segmentRefs.current[currentSegment.id];
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex, autoScroll, currentSegment]);

  const playSegmentAt = useCallback(
    async (index: number, initialRatio = 0) => {
      if (!listenScript || index < 0 || index >= listenScript.segments.length) {
        stopAllAudio();
        return;
      }

      stopAllAudio();
      const runId = playbackRunIdRef.current;
      const seg = listenScript.segments[index];
      const effectiveText = editedSegmentTextsRef.current[seg.id] ?? seg.text;
      const sentences = splitIntoTimedSentences(effectiveText);

      setActiveIndex(index);
      setPausedAtCheckpointId(null);
      setIsPlaying(true);
      setIsLoadingAudio(true);
      setDurationSec(seg.estimatedSeconds);
      setCurrentTimeSec(Math.max(0, initialRatio * seg.estimatedSeconds));
      const initialSentIdx = Math.max(
        0,
        sentences.findIndex((s) => initialRatio >= s.startRatio && initialRatio < s.endRatio),
      );
      setActiveSentenceIdx(initialSentIdx);

      const voiceMeta = localizedVoiceDisplay(selectedVoiceProfile);

      const handleSegmentComplete = () => {
        if (playbackRunIdRef.current !== runId) return;
        clearFallbackTimer();
        setCompletedSegmentIds((prev) => new Set([...prev, seg.id]));
        setCurrentTimeSec((d) => (durationSec > 0 ? durationSec : Math.max(d, seg.estimatedSeconds)));

        // If this segment has an unanswered Socratic checkpoint, pause automatically
        if (seg.socraticPause && !answersRef.current[seg.id]) {
          setIsPlaying(false);
          setIsLoadingAudio(false);
          setPausedAtCheckpointId(seg.id);
          return;
        }

        if (autoPlayNextRef.current && index + 1 < listenScript.segments.length) {
          void playSegmentAt(index + 1, 0);
        } else {
          setIsPlaying(false);
          setIsLoadingAudio(false);
        }
      };

      const speakWithBrowserFallback = (reason?: string) => {
        if (playbackRunIdRef.current !== runId) return;
        setActiveEngine('browser-fallback');
        setIsLoadingAudio(false);

        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          setIsPlaying(false);
          setEngineNote(
            pickLocale(locale, {
              pt: 'Este navegador não suporta síntese de voz local. Pode acompanhar a leitura síncrona e responder às pausas socráticas.',
              en: 'This browser does not support local speech synthesis. You can still follow the synchronized text and answer Socratic pauses.',
              fr: 'Ce navigateur ne prend pas en charge la synthèse vocale locale. Vous pouvez suivre la lecture synchronisée et répondre aux pauses socratiques.',
            }),
          );
          return;
        }

        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(effectiveText);
          const targetLang =
            locale === 'en-US'
              ? 'en-US'
              : locale === 'fr-FR'
                ? 'fr-FR'
                : selectedVoiceProfile.browserLang;
          utterance.lang = targetLang;
          utterance.rate = speedRef.current;
          utterance.pitch = selectedVoiceProfile.gender === 'female' ? 1.03 : 0.97;

          const voices = window.speechSynthesis.getVoices();
          const chosenVoice = selectBestBrowserVoice(voices, selectedVoiceProfile, locale);
          if (chosenVoice) {
            utterance.voice = chosenVoice;
            utterance.lang = chosenVoice.lang;
            setEngineNote(
              `${reason ? `${reason} ` : ''}${pickLocale(locale, {
                pt: `Voz local nativa: ${chosenVoice.name} (${chosenVoice.lang}).`,
                en: `Local native voice: ${chosenVoice.name} (${chosenVoice.lang}).`,
                fr: `Voix locale native : ${chosenVoice.name} (${chosenVoice.lang}).`,
              })}`,
            );
          } else {
            setEngineNote(
              reason ||
                pickLocale(locale, {
                  pt: `Voz do navegador em ${targetLang} (${selectedVoiceProfile.label} · ${voiceMeta.langTag}).`,
                  en: `Browser voice in ${targetLang} (${selectedVoiceProfile.label} · ${voiceMeta.langTag}).`,
                  fr: `Voix du navigateur en ${targetLang} (${selectedVoiceProfile.label} · ${voiceMeta.langTag}).`,
                }),
            );
          }

          const startedAt = Date.now();
          const estTotalSec = Math.max(3, seg.estimatedSeconds / Math.max(0.5, speedRef.current));
          setDurationSec(estTotalSec);

          utterance.onboundary = (ev) => {
            if (playbackRunIdRef.current !== runId) return;
            const charIdx = ev.charIndex ?? 0;
            const matchIdx = sentences.findIndex(
              (s) => charIdx >= s.charStart && charIdx <= s.charEnd + 2,
            );
            if (matchIdx >= 0) {
              setActiveSentenceIdx(matchIdx);
            }
          };

          clearFallbackTimer();
          fallbackTimerRef.current = window.setInterval(() => {
            if (playbackRunIdRef.current !== runId) return;
            const elapsed = (Date.now() - startedAt) / 1000;
            setCurrentTimeSec(Math.min(estTotalSec, elapsed));
            const ratio = Math.min(0.99, elapsed / estTotalSec);
            const fallbackIdx = sentences.findIndex(
              (s) => ratio >= s.startRatio && ratio < s.endRatio,
            );
            if (fallbackIdx >= 0) {
              setActiveSentenceIdx((prev) => Math.max(prev, fallbackIdx));
            }
          }, 250);

          utterance.onend = () => handleSegmentComplete();
          utterance.onerror = () => {
            if (playbackRunIdRef.current !== runId) return;
            clearFallbackTimer();
            setIsPlaying(false);
          };
          window.speechSynthesis.speak(utterance);
        } catch {
          clearFallbackTimer();
          setIsPlaying(false);
        }
      };

      const cacheKey = `${locale}:${voiceProfileId}:${seg.id}:${effectiveText.length}:${effectiveText.slice(0, 60)}`;
      let audioBase64 = audioCacheRef.current.get(cacheKey);

      if (!audioBase64) {
        try {
          const res = await kudulaApi.synthesizeListenAudio(workspaceId, {
            text: effectiveText,
            voiceProfileId,
            voiceName: selectedVoiceProfile.geminiVoice,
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
          speakWithBrowserFallback(
            pickLocale(locale, {
              pt: 'Serviço Gemini TTS indisponível; a usar voz nativa do navegador.',
              en: 'Gemini TTS service unavailable; using native browser voice.',
              fr: 'Service Gemini TTS indisponible ; utilisation de la voix native du navigateur.',
            }),
          );
          return;
        }
      }

      if (playbackRunIdRef.current !== runId) return;

      try {
        const audio = new Audio(`data:audio/wav;base64,${audioBase64}`);
        audio.playbackRate = speedRef.current;
        audioRef.current = audio;
        setActiveEngine('gemini-tts');
        setEngineNote(null);
        setIsLoadingAudio(false);

        audio.onloadedmetadata = () => {
          if (playbackRunIdRef.current !== runId) return;
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            setDurationSec(audio.duration);
            if (initialRatio > 0 && initialRatio < 0.98) {
              audio.currentTime = audio.duration * initialRatio;
              setCurrentTimeSec(audio.currentTime);
            }
          }
        };

        audio.ontimeupdate = () => {
          if (playbackRunIdRef.current !== runId) return;
          setCurrentTimeSec(audio.currentTime);
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            setDurationSec(audio.duration);
          }
        };

        audio.onended = () => handleSegmentComplete();
        audio.onerror = () => {
          speakWithBrowserFallback(
            pickLocale(locale, {
              pt: 'Erro ao reproduzir áudio WAV; a usar voz nativa do navegador.',
              en: 'Error playing WAV audio; using native browser voice.',
              fr: 'Erreur de lecture audio WAV ; utilisation de la voix native du navigateur.',
            }),
          );
        };

        await audio.play();
      } catch {
        speakWithBrowserFallback(
          pickLocale(locale, {
            pt: 'Reprodução directa bloqueada pelo navegador; a usar voz local do navegador.',
            ptPT: 'Reprodução direta bloqueada pelo navegador; a usar voz local do navegador.',
            en: 'Direct playback blocked by browser; using local browser voice.',
            fr: 'Lecture directe bloquée par le navigateur ; utilisation de la voix locale.',
          }),
        );
      }
    },
    [
      listenScript,
      stopAllAudio,
      clearFallbackTimer,
      voiceProfileId,
      selectedVoiceProfile,
      localizedVoiceDisplay,
      locale,
      workspaceId,
      durationSec,
    ],
  );

  const handleTogglePlay = () => {
    if (isPlaying || isLoadingAudio) {
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setIsPlaying(false);
        return;
      }
      stopAllAudio();
    } else if (audioRef.current && activeEngine === 'gemini-tts' && audioRef.current.paused && audioRef.current.currentTime < (audioRef.current.duration || Infinity)) {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => void playSegmentAt(activeIndex, 0));
    } else {
      void playSegmentAt(activeIndex, 0);
    }
  };

  const handleSeekBySeconds = (deltaSec: number) => {
    const audio = audioRef.current;
    if (audio && activeEngine === 'gemini-tts' && Number.isFinite(audio.duration) && audio.duration > 0) {
      const target = audio.currentTime + deltaSec;
      if (target < 0 && activeIndex > 0) {
        void playSegmentAt(activeIndex - 1, 0);
        return;
      }
      if (target >= audio.duration && activeIndex + 1 < segments.length) {
        void playSegmentAt(activeIndex + 1, 0);
        return;
      }
      const clamped = Math.max(0, Math.min(audio.duration - 0.1, target));
      audio.currentTime = clamped;
      setCurrentTimeSec(clamped);
      return;
    }

    // Fallback when paused or using browser speech synthesis
    if (deltaSec < 0 && activeIndex > 0) {
      void playSegmentAt(activeIndex - 1, 0);
    } else if (deltaSec > 0 && activeIndex + 1 < segments.length) {
      void playSegmentAt(activeIndex + 1, 0);
    }
  };

  const handleScrubRatio = (ratio: number) => {
    const clamped = Math.max(0, Math.min(0.995, ratio));
    const audio = audioRef.current;
    if (audio && activeEngine === 'gemini-tts' && Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = clamped * audio.duration;
      setCurrentTimeSec(audio.currentTime);
    } else {
      void playSegmentAt(activeIndex, clamped);
    }
  };

  const handleSelectOption = (segmentId: string, optionId: string) => {
    setAnswersBySegment((prev) => ({ ...prev, [segmentId]: optionId }));
  };

  const handleContinueAfterPause = (segIdx: number) => {
    setPausedAtCheckpointId(null);
    if (segIdx + 1 < segments.length) {
      void playSegmentAt(segIdx + 1, 0);
    }
  };

  const handleSwitchMode = (nextMode: 'full' | 'essential') => {
    setMode(nextMode);
    if (listenScript && listenScript.mode !== nextMode) {
      onPrepare({ documentId: selectedDocId || null, mode: nextMode });
    }
  };

  const handleOpenSourcePassage = (seg: ListenSegment) => {
    const effectiveText = editedSegmentTexts[seg.id] ?? seg.text;
    onOpenCitation({
      id: `listen-${seg.id}`,
      documentId: seg.documentId,
      documentTitle: seg.documentTitle,
      chunkId: seg.chunkId,
      chunkIndex: seg.index,
      pageNumber: seg.pageNumber,
      sectionHeading: seg.sectionHeading,
      excerpt: effectiveText.slice(0, 220),
      relevanceScore: 1,
      createdAt: listenScript?.generatedAt ?? new Date().toISOString(),
    });
  };

  const handleStartSegmentEdit = (seg: ListenSegment) => {
    stopAllAudio();
    setEditingSegmentId(seg.id);
    setSegmentDraft(editedSegmentTexts[seg.id] ?? seg.text);
  };

  const handleApplySegmentEdit = (seg: ListenSegment) => {
    const cleaned = segmentDraft.trim();
    if (!cleaned) return;
    setEditedSegmentTexts((prev) => {
      const next = { ...prev };
      if (cleaned === seg.text) {
        delete next[seg.id];
      } else {
        next[seg.id] = cleaned;
      }
      editedSegmentTextsRef.current = next;
      return next;
    });
    for (const key of Array.from(audioCacheRef.current.keys())) {
      if (key.includes(`:${seg.id}:`)) {
        audioCacheRef.current.delete(key);
      }
    }
    setEditingSegmentId(null);
    setSegmentDraft('');
  };

  // Real session telemetry (100% derived from user activity — zero fabricated numbers!)
  const totalCheckpoints = segments.filter((s) => Boolean(s.socraticPause)).length;
  const answeredCheckpoints = segments.filter(
    (s) => s.socraticPause && Boolean(answersBySegment[s.id]),
  );
  const correctCheckpoints = answeredCheckpoints.filter((s) => {
    const chosenId = answersBySegment[s.id];
    return s.socraticPause?.options.find((o) => o.id === chosenId)?.isCorrect;
  }).length;

  const totalEstimatedSec = segments.reduce((sum, s) => sum + s.estimatedSeconds, 0);
  const totalMinutesRounded = Math.max(1, Math.round(totalEstimatedSec / 60));

  const remainingTotalSec = useMemo(() => {
    if (segments.length === 0) return 0;
    const activeRem = Math.max(
      0,
      (durationSec > 0 ? durationSec : currentSegment?.estimatedSeconds ?? 0) - currentTimeSec,
    );
    const futureSec = segments
      .slice(activeIndex + 1)
      .reduce((sum, s) => sum + s.estimatedSeconds, 0);
    return Math.round(activeRem + futureSec);
  }, [segments, activeIndex, durationSec, currentSegment?.estimatedSeconds, currentTimeSec]);

  const effectiveDuration =
    durationSec > 0 ? durationSec : currentSegment?.estimatedSeconds ?? 1;
  const progressRatio = Math.min(1, Math.max(0, currentTimeSec / Math.max(0.1, effectiveDuration)));

  // Real Sustained Focus score (0..100%)
  const sustainedFocusPct = useMemo(() => {
    if (segments.length === 0) return 0;
    const listenProgress =
      (completedSegmentIds.size + (isPlaying || currentTimeSec > 0 ? progressRatio : 0)) /
      segments.length;
    const clampedListen = Math.min(1, listenProgress);
    if (totalCheckpoints === 0) {
      return Math.round(clampedListen * 100);
    }
    const pauseScore =
      answeredCheckpoints.length === 0
        ? clampedListen
        : (correctCheckpoints * 1 + (answeredCheckpoints.length - correctCheckpoints) * 0.45) /
          totalCheckpoints;
    return Math.min(100, Math.round(clampedListen * 65 + Math.min(1, pauseScore) * 35));
  }, [
    segments.length,
    completedSegmentIds.size,
    isPlaying,
    currentTimeSec,
    progressRatio,
    totalCheckpoints,
    answeredCheckpoints.length,
    correctCheckpoints,
  ]);

  const focusStatusLabel =
    sustainedFocusPct >= 75
      ? L({ pt: 'Excelente foco', en: 'Excellent focus', fr: 'Excellent focus' })
      : sustainedFocusPct >= 35
        ? L({ pt: 'Bom ritmo', en: 'Good pace', fr: 'Bon rythme' })
        : sustainedFocusPct > 0
          ? L({ pt: 'Em progresso', en: 'In progress', fr: 'En cours' })
          : L({ pt: 'Pronto a ouvir', en: 'Ready to listen', fr: 'Prêt à écouter' });

  const pageSpan = useMemo(() => {
    if (segments.length === 0) return null;
    const pages = segments.map((s) => s.pageNumber).filter((p) => Number.isFinite(p));
    if (pages.length === 0) return null;
    const min = Math.min(...pages);
    const max = Math.max(...pages);
    return min === max ? `p. ${min}` : `p. ${min}–${max}`;
  }, [segments]);

  // Real time savings when listening in Essential (Gist) mode
  const isEssentialMode = (listenScript?.mode ?? mode) === 'essential';
  const fullBaselineSec = listenScript?.fullEstimatedSeconds ?? totalEstimatedSec;
  const timeSavedPct =
    isEssentialMode && fullBaselineSec > totalEstimatedSec && fullBaselineSec > 0
      ? Math.round(((fullBaselineSec - totalEstimatedSec) / fullBaselineSec) * 100)
      : 0;

  // Next upcoming unanswered Socratic pause
  const nextPauseInfo = useMemo(() => {
    for (let i = activeIndex; i < segments.length; i += 1) {
      const seg = segments[i];
      if (seg.socraticPause && !answersBySegment[seg.id]) {
        const secUntil =
          i === activeIndex
            ? Math.max(0, Math.round(effectiveDuration - currentTimeSec))
            : Math.max(
                0,
                Math.round(effectiveDuration - currentTimeSec) +
                  segments.slice(activeIndex + 1, i + 1).reduce((s, x) => s + x.estimatedSeconds, 0),
              );
        return { blockNumber: i + 1, isCurrentBlock: i === activeIndex, secUntil };
      }
    }
    return null;
  }, [activeIndex, segments, answersBySegment, effectiveDuration, currentTimeSec]);

  if (linkedDocuments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-bg-container)] text-[var(--color-action-primary)]">
            <Headphones className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Sintetizador Áudio — Modo Ouvir',
              en: 'Audio Synthesizer — Listen Mode',
              fr: 'Synthétiseur audio — Mode Écoute',
            })}
          </h3>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: 'Vincule pelo menos um documento da Smart Library para ouvir as passagens com voz neural sincronizada frase-a-frase e pausas socráticas.',
              en: 'Link at least one Smart Library document to listen with sentence-synced neural voice and Socratic pauses.',
              fr: 'Liez au moins un document de la Smart Library pour écouter avec voix neurale synchronisée phrase par phrase et pauses socratiques.',
            })}
          </p>
          <Button size="sm" onClick={onOpenAddSources} leftIcon={<Plus className="h-4 w-4" />}>
            {L({
              pt: 'Adicionar Fontes da Smart Library',
              en: 'Add Smart Library Sources',
              fr: 'Ajouter des sources Smart Library',
            })}
          </Button>
        </div>
      </div>
    );
  }

  const voiceMeta = localizedVoiceDisplay(selectedVoiceProfile);
  const ringCircumference = 2 * Math.PI * 22;
  const ringDashOffset = ringCircumference * (1 - sustainedFocusPct / 100);

  return (
    <div className="flex h-full flex-col lg:flex-row overflow-hidden bg-[var(--color-bg-canvas)]">
      {/* Left Internal Rail: Document Structure, Neural Voice & Track Playlist */}
      <aside className="flex w-full shrink-0 flex-col border-b lg:w-[276px] lg:border-b-0 lg:border-r border-[var(--color-border-default)] bg-[var(--color-bg-surface)] max-h-[290px] lg:max-h-none overflow-hidden">
        {/* Top Structure Header */}
        <div className="border-b border-[var(--color-border-default)] px-4 py-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            {L({
              pt: 'Estrutura do Texto',
              en: 'Text Structure',
              fr: 'Structure du texte',
            })}
          </p>
          <h2 className="text-sm font-bold tabular-nums text-[var(--color-text-primary)]">
            {listenScript
              ? L({
                  pt: `${totalMinutesRounded} min total de escuta`,
                  en: `${totalMinutesRounded} min total listening`,
                  fr: `${totalMinutesRounded} min d’écoute totale`,
                })
              : L({
                  pt: 'Preparar escuta activa',
                  ptPT: 'Preparar escuta ativa',
                  en: 'Prepare active listening',
                  fr: 'Préparer l’écoute active',
                })}
          </h2>
        </div>

        {/* Scrollable Source Card + Neural Voice Config + Track Playlist */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3.5">
          {/* Active Source Document Card */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/70 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
                {L({ pt: 'Documento Fonte', en: 'Source Document', fr: 'Document source' })}
              </span>
              {listenScript && (
                <button
                  type="button"
                  disabled={isPreparing}
                  onClick={() => onPrepare({ documentId: selectedDocId || null, mode })}
                  title={L({ pt: 'Regenerar guião', en: 'Regenerate script', fr: 'Régénérer le script' })}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${isPreparing ? 'animate-spin' : ''}`} />
                  <span>{L({ pt: 'Atualizar', en: 'Refresh', fr: 'Actualiser' })}</span>
                </button>
              )}
            </div>

            <select
              aria-label={L({
                pt: 'Seleccionar documento para ouvir',
                ptPT: 'Selecionar documento para ouvir',
                en: 'Select document to listen to',
                fr: 'Sélectionner le document à écouter',
              })}
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-text-primary)]"
            >
              {linkedDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>

            {listenScript && (
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--color-text-muted)]">
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3 w-3" />
                  {pageSpan ?? `${segments.length} seg.`}
                </span>
                <span className="inline-flex items-center gap-1">
                  <HelpCircle className="h-3 w-3 text-[var(--color-action-primary)]" />
                  {L({
                    pt: `${totalCheckpoints} Pausas`,
                    en: `${totalCheckpoints} Pauses`,
                    fr: `${totalCheckpoints} Pauses`,
                  })}
                </span>
              </div>
            )}
          </div>

          {/* Neural Voice & Dialect Selector Card */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/70 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-primary)]">
                <Volume2 className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                {L({ pt: 'Voz Neural', en: 'Neural Voice', fr: 'Voix neurale' })}
              </span>
              <span className="font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                {activeEngine === 'gemini-tts'
                  ? 'Gemini TTS'
                  : activeEngine === 'browser-fallback'
                    ? L({ pt: 'Voz Local', en: 'Local Voice', fr: 'Voix locale' })
                    : 'Gemini TTS'}
              </span>
            </div>

            <label className="block space-y-1">
              <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
                {t('listen.voiceLabel')}
              </span>
              <select
                aria-label={t('listen.voiceLabel')}
                value={voiceProfileId}
                onChange={(e) => setVoiceProfileId(e.target.value as ListenVoiceProfileId)}
                className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)]"
              >
                <optgroup
                  label={L({
                    pt: 'Português (Angola / Portugal)',
                    en: 'Natural Voices · Set A',
                    fr: 'Voix naturelles · Série A',
                  })}
                >
                  {VOICE_PROFILES.filter((v) => v.variantGroup === 'pt-AO-PT').map((v) => {
                    const meta = localizedVoiceDisplay(v);
                    return (
                      <option key={v.id} value={v.id}>
                        {v.label} ({meta.langTag} · {meta.tone})
                      </option>
                    );
                  })}
                </optgroup>
                <optgroup
                  label={L({
                    pt: 'Português (Brasil)',
                    en: 'Natural Voices · Set B',
                    fr: 'Voix naturelles · Série B',
                  })}
                >
                  {VOICE_PROFILES.filter((v) => v.variantGroup === 'pt-BR').map((v) => {
                    const meta = localizedVoiceDisplay(v);
                    return (
                      <option key={v.id} value={v.id}>
                        {v.label} ({meta.langTag} · {meta.tone})
                      </option>
                    );
                  })}
                </optgroup>
              </select>
            </label>

            <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
              <span>{voiceMeta.genderLabel}</span>
              <span>{voiceMeta.tone}</span>
            </div>
          </div>

          {/* Document Track Playlist */}
          {listenScript && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {L({
                    pt: 'Faixas do Documento',
                    en: 'Document Tracks',
                    fr: 'Pistes du document',
                  })}
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-action-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoPlayNext}
                    onChange={(e) => setAutoPlayNext(e.target.checked)}
                    className="h-3 w-3 rounded border-[var(--color-border-strong)] accent-[var(--color-action-primary)]"
                  />
                  <span>{L({ pt: 'Auto-reproduzir', en: 'Auto-play', fr: 'Lecture auto' })}</span>
                </label>
              </div>

              <div className="space-y-1.5" role="list">
                {segments.map((seg, idx) => {
                  const isCurrent = idx === activeIndex;
                  const isDone = completedSegmentIds.has(seg.id);
                  const hasPause = Boolean(seg.socraticPause);
                  const isPauseAnswered = Boolean(answersBySegment[seg.id]);

                  return (
                    <button
                      key={seg.id}
                      type="button"
                      role="listitem"
                      onClick={() => void playSegmentAt(idx, 0)}
                      className={`flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer ${
                        isCurrent
                          ? 'border-[#131B2E] bg-[#131B2E] text-white shadow-xs dark:border-[#39B8FD] dark:bg-[#006591]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/55 text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)]'
                      }`}
                    >
                      <span className="mt-0.5 shrink-0">
                        {isCurrent ? (
                          isPlaying ? (
                            <Volume2 className="h-4 w-4 text-[#39B8FD] dark:text-white" />
                          ) : (
                            <Play className="h-4 w-4 text-[#39B8FD] dark:text-white" />
                          )
                        ) : isDone ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[var(--color-border-strong)] font-mono text-[9px] font-bold text-[var(--color-text-muted)]">
                            {idx + 1}
                          </span>
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold">
                          {idx + 1}. {seg.keyConcept}
                        </p>
                        <p
                          className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                            isCurrent ? 'text-sky-200' : 'text-[var(--color-text-muted)]'
                          }`}
                        >
                          {isCurrent
                            ? `${formatTime(currentTimeSec)} / ${formatTime(effectiveDuration)}`
                            : `${formatTime(seg.estimatedSeconds)}${
                                isDone
                                  ? ` · ${L({ pt: 'Concluído', en: 'Done', fr: 'Terminé' })}`
                                  : hasPause
                                    ? ` · ${
                                        isPauseAnswered
                                          ? L({ pt: 'Pausa validada', en: 'Pause verified', fr: 'Pause validée' })
                                          : L({ pt: '1 Pausa Socrática', en: '1 Socratic Pause', fr: '1 Pause socratique' })
                                      }`
                                    : ''
                              }`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Pedagogical Reflective Tip */}
        <div className="hidden lg:block shrink-0 border-t border-[var(--color-border-default)] bg-[var(--color-action-primary)]/8 p-3.5">
          <div className="flex items-start gap-2">
            <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
            <div>
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Pausa Reflexiva Cognitiva',
                  en: 'Cognitive Reflective Pause',
                  fr: 'Pause réflexive cognitive',
                })}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Responder às pausas socráticas durante a audição consolida a memória activa e reduz a escuta passiva.',
                  ptPT: 'Responder às pausas socráticas durante a audição consolida a memória ativa e reduz a escuta passiva.',
                  en: 'Answering Socratic pauses while listening strengthens active recall and prevents passive listening.',
                  fr: 'Répondre aux pauses socratiques pendant l’écoute renforce le rappel actif et évite l’écoute passive.',
                })}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Main Audio Studio Stage */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {!listenScript ? (
          <div className="flex flex-1 items-center justify-center p-6 overflow-y-auto">
            <div className="max-w-lg rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 text-center space-y-4 shadow-xs">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-action-primary)]/10 text-[var(--color-action-primary)]">
                <Headphones className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Aprende de olhos descansados.',
                    en: 'Learn with rested eyes.',
                    fr: 'Apprenez les yeux reposés.',
                  })}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'A voz neural Gemini lê o teu documento com sincronização frase-a-frase e activa pausas socráticas nos conceitos-chave para consolidar o teu raciocínio.',
                    ptPT: 'A voz neural Gemini lê o teu documento com sincronização frase-a-frase e ativa pausas socráticas nos conceitos-chave para consolidar o teu raciocínio.',
                    en: 'Gemini neural voice reads your document with sentence-by-sentence sync and triggers Socratic pauses at key concepts to reinforce comprehension.',
                    fr: 'La voix neurale Gemini lit votre document avec synchronisation phrase par phrase et active des pauses socratiques aux concepts clés.',
                  })}
                </p>
              </div>

              <div className="inline-flex rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-1">
                <button
                  type="button"
                  onClick={() => setMode('full')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'full'
                      ? 'bg-[#131B2E] text-white dark:bg-[var(--color-action-primary)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {L({ pt: 'Capítulo Completo', en: 'Full Chapter', fr: 'Chapitre complet' })}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('essential')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'essential'
                      ? 'bg-[#131B2E] text-white dark:bg-[var(--color-action-primary)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {L({ pt: 'Só o Essencial', en: 'Essentials Only', fr: 'L’essentiel' })}
                </button>
              </div>

              <div>
                <Button
                  variant="primary"
                  loading={isPreparing}
                  onClick={() => onPrepare({ documentId: selectedDocId || null, mode })}
                  leftIcon={<Sparkles className="h-4 w-4" />}
                >
                  {L({
                    pt: 'Preparar Áudio Síncrono',
                    en: 'Prepare Synced Audio',
                    fr: 'Préparer l’audio synchronisé',
                  })}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
            <div className={`mx-auto w-full ${typography.containerWidthClass} space-y-5`}>
              {/* Editorial Header + Real Sustained Focus Ring */}
              <header className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--color-text-muted)]">
                    <span className="font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                      {isEssentialMode
                        ? L({
                            pt: 'MODO ESSENCIAL · SÍNTESE EXECUTIVA',
                            en: 'ESSENTIAL MODE · EXECUTIVE SYNTHESIS',
                            fr: 'MODE ESSENTIEL · SYNTHÈSE EXÉCUTIVE',
                          })
                        : L({
                            pt: 'CAPÍTULO COMPLETO · LEITURA INTEGRAL',
                            en: 'FULL CHAPTER · VERBATIM READING',
                            fr: 'CHAPITRE COMPLET · LECTURE INTÉGRALE',
                          })}
                    </span>
                    {currentSegment && (
                      <>
                        <span>·</span>
                        <span>
                          {L({
                            pt: `Página ${currentSegment.pageNumber} · Bloco ${activeIndex + 1}/${segments.length}`,
                            en: `Page ${currentSegment.pageNumber} · Block ${activeIndex + 1}/${segments.length}`,
                            fr: `Page ${currentSegment.pageNumber} · Bloc ${activeIndex + 1}/${segments.length}`,
                          })}
                        </span>
                      </>
                    )}
                  </div>
                  {isEssentialMode && timeSavedPct >= 10 && (
                    <p className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {L({
                        pt: `Redução real de ${timeSavedPct}% no tempo de escuta (${formatTime(fullBaselineSec)} → ${formatTime(totalEstimatedSec)})`,
                        en: `Real ${timeSavedPct}% listening time reduction (${formatTime(fullBaselineSec)} → ${formatTime(totalEstimatedSec)})`,
                        fr: `Réduction réelle de ${timeSavedPct}% du temps d’écoute (${formatTime(fullBaselineSec)} → ${formatTime(totalEstimatedSec)})`,
                      })}
                    </p>
                  )}
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
                    {isEssentialMode
                      ? L({
                          pt: 'Síntese Executiva em Voz.',
                          en: 'Executive Spoken Synthesis.',
                          fr: 'Synthèse exécutive en voix.',
                        })
                      : L({
                          pt: 'Aprende de olhos descansados.',
                          en: 'Learn with rested eyes.',
                          fr: 'Apprenez les yeux reposés.',
                        })}
                  </h1>
                  <p className="max-w-xl text-xs sm:text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    {isEssentialMode
                      ? L({
                          pt: 'O sintetizador condensou o documento nas suas proposições nucleares para audição rápida, mantendo citações verificáveis e pausas socráticas.',
                          en: 'The synthesizer distilled the document into its core spoken propositions for fast listening, preserving verifiable citations and Socratic pauses.',
                          fr: 'Le synthétiseur a condensé le document en propositions clés pour une écoute rapide, avec citations vérifiables et pauses socratiques.',
                        })
                      : L({
                          pt: 'A voz neural lê o material fielmente e destaca cada frase em sincronia directa. Nos pontos-chave, o Tutor Kudu activa pausas socráticas para consolidar o teu raciocínio.',
                          ptPT: 'A voz neural lê o material fielmente e destaca cada frase em sincronia direta. Nos pontos-chave, o Tutor Kudu ativa pausas socráticas para consolidar o teu raciocínio.',
                          en: 'Neural voice reads the material faithfully with live sentence highlighting. At key checkpoints, Tutor Kudu activates Socratic pauses to consolidate your reasoning.',
                          fr: 'La voix neurale lit le contenu fidèlement avec surlignage phrase par phrase. Aux points clés, le Tuteur Kudu active des pauses socratiques.',
                        })}
                  </p>
                </div>

                {/* Real Sustained Focus Circular Ring Widget */}
                <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3.5 py-2.5 shadow-2xs">
                  <div className="relative h-12 w-12 shrink-0">
                    <svg className="h-12 w-12 -rotate-90" viewBox="0 0 52 52">
                      <circle
                        cx="26"
                        cy="26"
                        r="22"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        className="text-[var(--color-border-default)]"
                      />
                      <circle
                        cx="26"
                        cy="26"
                        r="22"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringDashOffset}
                        className="text-[var(--color-action-primary)] transition-all duration-300"
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-bold tabular-nums text-[var(--color-text-primary)]">
                      {sustainedFocusPct}%
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--color-text-primary)] whitespace-nowrap">
                      {L({ pt: 'Foco Sustentado', en: 'Sustained Focus', fr: 'Focus soutenu' })}
                    </p>
                    <p className="text-[11px] text-[var(--color-action-primary)] whitespace-nowrap">
                      {focusStatusLabel}
                    </p>
                  </div>
                </div>
              </header>

              {/* Master Audio Deck */}
              <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 sm:p-5 space-y-4 shadow-xs">
                {/* Top Row: Full vs Essential + Speed + Typography Drawer Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="inline-flex rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-0.5">
                    <button
                      type="button"
                      disabled={isPreparing}
                      onClick={() => handleSwitchMode('full')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        mode === 'full'
                          ? 'bg-[#131B2E] text-white dark:bg-[var(--color-action-primary)]'
                          : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {L({ pt: 'Capítulo Completo', en: 'Full Chapter', fr: 'Chapitre complet' })}
                    </button>
                    <button
                      type="button"
                      disabled={isPreparing}
                      onClick={() => handleSwitchMode('essential')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        mode === 'essential'
                          ? 'bg-[#131B2E] text-white dark:bg-[var(--color-action-primary)]'
                          : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {L({ pt: 'Só o Essencial', en: 'Essentials Only', fr: 'L’essentiel' })}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      role="group"
                      aria-label={L({
                        pt: 'Velocidade de reprodução',
                        en: 'Playback speed',
                        fr: 'Vitesse de lecture',
                      })}
                      className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-0.5"
                    >
                      {SPEED_OPTIONS.map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => setSpeed(rate)}
                          className={`rounded-lg px-2 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                            speed === rate
                              ? 'bg-[var(--color-action-primary)] text-white shadow-2xs'
                              : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                          }`}
                        >
                          {rate}x
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowFormattingBar((v) => !v)}
                      title={L({
                        pt: 'Opções de tipografia',
                        en: 'Typography options',
                        fr: 'Options typographiques',
                      })}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        showFormattingBar
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-action-primary)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      <Type className="h-3.5 w-3.5" />
                      <span>Aa</span>
                    </button>
                  </div>
                </div>

                {showFormattingBar && (
                  <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/70 p-2">
                    <WordFormattingToolbar
                      prefs={prefs}
                      onUpdatePref={updatePref}
                      onResetPrefs={resetPrefs}
                    />
                  </div>
                )}

                {/* Middle Row: Transport Controls (±15s + Play/Pause) + Reactive Frequency Spectrum */}
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={activeIndex === 0}
                      onClick={() => void playSegmentAt(Math.max(0, activeIndex - 1), 0)}
                      aria-label={L({ pt: 'Faixa anterior', en: 'Previous track', fr: 'Piste précédente' })}
                      className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:opacity-40 cursor-pointer"
                    >
                      <SkipBack className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSeekBySeconds(-15)}
                      aria-label={L({ pt: 'Recuar 15 segundos', en: 'Rewind 15 seconds', fr: 'Reculer de 15 secondes' })}
                      title={L({ pt: 'Recuar 15s', en: 'Rewind 15s', fr: 'Reculer 15s' })}
                      className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-2 font-mono text-[11px] font-bold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>15</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      aria-label={
                        isPlaying
                          ? L({ pt: 'Pausar audição', en: 'Pause listening', fr: 'Mettre en pause' })
                          : L({ pt: 'Iniciar audição', en: 'Start listening', fr: 'Démarrer l’écoute' })
                      }
                      className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-action-primary)] text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      {isLoadingAudio ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : isPlaying ? (
                        <Pause className="h-5 w-5" />
                      ) : (
                        <Play className="h-5 w-5 translate-x-0.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSeekBySeconds(15)}
                      aria-label={L({ pt: 'Avançar 15 segundos', en: 'Forward 15 seconds', fr: 'Avancer de 15 secondes' })}
                      title={L({ pt: 'Avançar 15s', en: 'Forward 15s', fr: 'Avancer 15s' })}
                      className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-2 font-mono text-[11px] font-bold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                    >
                      <span>15</span>
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={activeIndex >= segments.length - 1}
                      onClick={() => void playSegmentAt(Math.min(segments.length - 1, activeIndex + 1), 0)}
                      aria-label={L({ pt: 'Próxima faixa', en: 'Next track', fr: 'Piste suivante' })}
                      className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:opacity-40 cursor-pointer"
                    >
                      <SkipForward className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Reactive Frequency Spectrum Visualizer */}
                  <div
                    aria-hidden="true"
                    className="flex h-11 min-w-[140px] flex-1 items-center justify-between gap-1 px-1"
                  >
                    {Array.from({ length: SPECTRUM_BAR_COUNT }).map((_, i) => {
                      const ratioPos = i / (SPECTRUM_BAR_COUNT - 1);
                      const isPassed = ratioPos <= progressRatio;
                      const envelope = Math.sin(ratioPos * Math.PI);
                      const dynamicAmp =
                        isPlaying && !isLoadingAudio
                          ? 0.28 +
                            0.72 *
                              Math.abs(Math.sin(wavePhase + i * 0.62) * Math.cos(wavePhase * 0.5 + i * 0.31))
                          : 0.22 + 0.35 * Math.abs(Math.sin(i * 0.85));
                      const heightPct = Math.max(16, Math.round((0.25 + envelope * 0.75) * dynamicAmp * 100));

                      return (
                        <button
                          key={i}
                          type="button"
                          tabIndex={-1}
                          onClick={() => handleScrubRatio(ratioPos)}
                          className={`w-1.5 rounded-full transition-all duration-100 cursor-pointer ${
                            isPassed
                              ? 'bg-[var(--color-action-primary)]'
                              : 'bg-[var(--color-border-strong)]/60 hover:bg-[var(--color-action-primary)]/50'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Interactive Scrub Timeline Bar with Socratic Checkpoint Marker */}
                <div className="space-y-1.5">
                  <div className="relative flex items-center">
                    <input
                      type="range"
                      min={0}
                      max={1000}
                      value={Math.round(progressRatio * 1000)}
                      onChange={(e) => handleScrubRatio(Number(e.target.value) / 1000)}
                      aria-label={L({
                        pt: 'Progresso do áudio',
                        en: 'Audio progress',
                        fr: 'Progression audio',
                      })}
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--color-border-default)] accent-[var(--color-action-primary)]"
                    />
                    {currentSegment?.socraticPause && (
                      <span
                        title={L({
                          pt: 'Pausa Socrática no final deste bloco',
                          en: 'Socratic Pause at the end of this block',
                          fr: 'Pause socratique à la fin de ce bloc',
                        })}
                        className="pointer-events-none absolute right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--color-bg-surface)] bg-amber-500"
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      {formatTime(currentTimeSec)} / {formatTime(effectiveDuration)}
                    </span>
                    <span className="font-medium text-[var(--color-action-primary)]">
                      {activeSentences.length > 0
                        ? L({
                            pt: `Frase ${Math.min(activeSentenceIdx + 1, activeSentences.length)} de ${activeSentences.length}`,
                            en: `Sentence ${Math.min(activeSentenceIdx + 1, activeSentences.length)} of ${activeSentences.length}`,
                            fr: `Phrase ${Math.min(activeSentenceIdx + 1, activeSentences.length)} sur ${activeSentences.length}`,
                          })
                        : ''}
                      {nextPauseInfo && (
                        <span className="text-[var(--color-text-secondary)]">
                          {' · '}
                          {nextPauseInfo.isCurrentBlock
                            ? L({
                                pt: `Pausa socrática em ~${formatTime(nextPauseInfo.secUntil)}`,
                                en: `Socratic pause in ~${formatTime(nextPauseInfo.secUntil)}`,
                                fr: `Pause socratique dans ~${formatTime(nextPauseInfo.secUntil)}`,
                              })
                            : L({
                                pt: `Próxima pausa no bloco ${nextPauseInfo.blockNumber}`,
                                en: `Next pause at block ${nextPauseInfo.blockNumber}`,
                                fr: `Prochaine pause au bloc ${nextPauseInfo.blockNumber}`,
                              })}
                        </span>
                      )}
                    </span>
                    <span className="text-[var(--color-text-muted)]">
                      {L({
                        pt: `Restam ${formatTime(remainingTotalSec)}`,
                        en: `${formatTime(remainingTotalSec)} left`,
                        fr: `Reste ${formatTime(remainingTotalSec)}`,
                      })}
                    </span>
                  </div>
                </div>
              </section>

              {engineNote && (
                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3.5 py-2 text-xs text-[var(--color-text-secondary)]">
                  {engineNote}
                </div>
              )}

              {/* Transcript Header + Smart Auto-Scroll Toggle */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-text-primary)]">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                  <span>
                    {L({
                      pt: 'Transcrição Síncrona Dinâmica',
                      en: 'Dynamic Synced Transcript',
                      fr: 'Transcription synchronisée dynamique',
                    })}
                  </span>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-text-secondary)] cursor-pointer select-none">
                  <span>
                    {L({
                      pt: 'Auto-rolagem inteligente',
                      en: 'Smart auto-scroll',
                      fr: 'Défilement intelligent',
                    })}
                  </span>
                  <input
                    type="checkbox"
                    checked={autoScroll}
                    onChange={(e) => setAutoScroll(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--color-border-strong)] accent-[var(--color-action-primary)]"
                  />
                </label>
              </div>

              {/* Synchronized Segment Cards */}
              <div className="space-y-4 pb-6">
                {segments.map((seg, idx) => {
                  const isCurrent = idx === activeIndex;
                  const isCompleted = completedSegmentIds.has(seg.id) && !isCurrent;
                  const chosenOptionId = answersBySegment[seg.id];
                  const chosenOption = seg.socraticPause?.options.find(
                    (o) => o.id === chosenOptionId,
                  );
                  const isCheckpointFocused = pausedAtCheckpointId === seg.id;
                  const displayText = editedSegmentTexts[seg.id] ?? seg.text;
                  const isEditingSegment = editingSegmentId === seg.id;
                  const range = segmentRanges[idx] ?? { start: 0, end: seg.estimatedSeconds };
                  const sentencesForSeg = isCurrent ? activeSentences : [];

                  return (
                    <div
                      key={seg.id}
                      ref={(el) => {
                        segmentRefs.current[seg.id] = el;
                      }}
                      className={`rounded-2xl border transition-all ${
                        isCurrent
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] shadow-sm ring-1 ring-[var(--color-action-primary)]/20'
                          : isCompleted
                            ? 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/65 opacity-80 hover:opacity-100'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/85 hover:border-[var(--color-border-strong)]'
                      }`}
                    >
                      <div className={`${typography.pagePaddingClass} space-y-3`}>
                        {/* Segment Header Row */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {isCurrent ? (
                              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                                {isEssentialMode
                                  ? L({
                                      pt: `PROPOSIÇÃO ESSENCIAL [${formatTime(range.start)} - ${formatTime(range.end)}]`,
                                      en: `ESSENTIAL PROPOSITION [${formatTime(range.start)} - ${formatTime(range.end)}]`,
                                      fr: `PROPOSITION ESSENTIELLE [${formatTime(range.start)} - ${formatTime(range.end)}]`,
                                    })
                                  : isPlaying
                                    ? L({
                                        pt: `LEITURA INTEGRAL · EM DIRETO [${formatTime(range.start)} - ${formatTime(range.end)}]`,
                                        en: `FULL READING · LIVE [${formatTime(range.start)} - ${formatTime(range.end)}]`,
                                        fr: `LECTURE INTÉGRALE · EN DIRECT [${formatTime(range.start)} - ${formatTime(range.end)}]`,
                                      })
                                    : L({
                                        pt: `LEITURA INTEGRAL [${formatTime(range.start)} - ${formatTime(range.end)}]`,
                                        en: `FULL READING [${formatTime(range.start)} - ${formatTime(range.end)}]`,
                                        fr: `LECTURE INTÉGRALE [${formatTime(range.start)} - ${formatTime(range.end)}]`,
                                      })}
                              </span>
                            ) : (
                              <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                                [{formatTime(range.start)} - {formatTime(range.end)}] ·{' '}
                                {isCompleted
                                  ? L({ pt: 'Concluído', en: 'Completed', fr: 'Terminé' })
                                  : L({ pt: 'Na fila', en: 'Queued', fr: 'En attente' })}
                              </span>
                            )}
                            <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                              · {L({ pt: `Pág. ${seg.pageNumber}`, en: `p. ${seg.pageNumber}`, fr: `p. ${seg.pageNumber}` })}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <EpistemicBadge status={seg.epistemicStatus} compact />
                            <button
                              type="button"
                              onClick={() =>
                                isEditingSegment
                                  ? setEditingSegmentId(null)
                                  : handleStartSegmentEdit(seg)
                              }
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                                isEditingSegment
                                  ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-action-primary)]'
                                  : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
                              }`}
                            >
                              <Edit3 className="h-3 w-3" />
                              <span>
                                {isEditingSegment
                                  ? L({ pt: 'Fechar', en: 'Close', fr: 'Fermer' })
                                  : L({ pt: 'Editar', en: 'Edit', fr: 'Modifier' })}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenSourcePassage(seg)}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-default)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                            >
                              <BookOpen className="h-3 w-3" />
                              <span>
                                {L({ pt: 'Ver passagem', en: 'View passage', fr: 'Voir passage' })}
                              </span>
                            </button>
                          </div>
                        </div>

                        {/* Body: Inline Manual Editor OR Sentence-by-Sentence Karaoke OR Standard Block */}
                        {isEditingSegment ? (
                          <div className="space-y-2.5">
                            <ManualTextEditHelpersBar
                              compact
                              textareaRef={segmentTextareaRef}
                              value={segmentDraft}
                              onChange={setSegmentDraft}
                              onReset={() => setSegmentDraft(seg.text)}
                              dirty={segmentDraft !== displayText}
                            />
                            <textarea
                              ref={segmentTextareaRef}
                              rows={5}
                              value={segmentDraft}
                              onChange={(e) => setSegmentDraft(e.target.value)}
                              aria-label={L({
                                pt: `Editar bloco ${idx + 1} do Modo Ouvir`,
                                en: `Edit Listen Mode block ${idx + 1}`,
                                fr: `Modifier le bloc ${idx + 1} du Mode Écoute`,
                              })}
                              className={`w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-3 font-sans text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none ${typography.alignClass} ${typography.lineHeightClass} ${typography.fontSizeClass}`}
                            />
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                leftIcon={<X className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  setEditingSegmentId(null);
                                  setSegmentDraft('');
                                }}
                              >
                                {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
                              </Button>
                              <Button
                                size="sm"
                                variant="primary"
                                leftIcon={<Check className="h-3.5 w-3.5" />}
                                onClick={() => handleApplySegmentEdit(seg)}
                              >
                                {L({
                                  pt: 'Aplicar texto ao áudio',
                                  en: 'Apply text to audio',
                                  fr: 'Appliquer à l’audio',
                                })}
                              </Button>
                            </div>
                          </div>
                        ) : isCurrent && sentencesForSeg.length > 0 ? (
                          <div
                            className={`space-y-1 text-[var(--color-text-primary)] ${typography.fontSizeClass} ${typography.lineHeightClass} ${typography.alignClass}`}
                          >
                            <p>
                              {sentencesForSeg.map((sent, sIdx) => {
                                const isSpokenNow = sIdx === activeSentenceIdx;
                                return (
                                  <React.Fragment key={sIdx}>
                                    <span
                                      role="button"
                                      tabIndex={0}
                                      onClick={() => {
                                        if (isPlaying && activeEngine === 'gemini-tts') {
                                          handleScrubRatio(sent.startRatio);
                                        } else {
                                          void playSegmentAt(idx, sent.startRatio);
                                        }
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          void playSegmentAt(idx, sent.startRatio);
                                        }
                                      }}
                                      className={`cursor-pointer rounded px-1 py-0.5 -mx-0.5 transition-colors box-decoration-clone ${
                                        isSpokenNow
                                          ? 'bg-sky-200/80 font-semibold text-[#001E2F] dark:bg-sky-500/35 dark:text-white'
                                          : 'hover:bg-[var(--color-bg-subtle)]'
                                      }`}
                                    >
                                      {sent.text}
                                    </span>{' '}
                                  </React.Fragment>
                                );
                              })}
                            </p>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void playSegmentAt(idx, 0)}
                            className="block w-full text-left cursor-pointer group"
                          >
                            <ReflowedTextContent
                              text={displayText}
                              prefs={prefs}
                              textColorClass="text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)]"
                            />
                          </button>
                        )}

                        {/* Segment Footer: Nuclear Concept + Flashcards + Tutor Kudu */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-default)]/70 pt-2.5 text-[11px]">
                          <span className="font-medium text-[var(--color-text-muted)]">
                            {L({
                              pt: `Conceito Nuclear: ${seg.keyConcept}`,
                              en: `Core Concept: ${seg.keyConcept}`,
                              fr: `Concept clé : ${seg.keyConcept}`,
                            })}
                          </span>

                          <div className="flex flex-wrap items-center gap-3">
                            {onTrainFlashcards && (
                              <button
                                type="button"
                                onClick={() =>
                                  onTrainFlashcards({
                                    topic: seg.keyConcept,
                                    documentId: seg.documentId,
                                  })
                                }
                                className="inline-flex items-center gap-1 font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-action-primary)] cursor-pointer"
                              >
                                <Layers className="h-3 w-3" />
                                <span>
                                  {L({
                                    pt: 'Treinar Flashcards',
                                    en: 'Train Flashcards',
                                    fr: 'Réviser Flashcards',
                                  })}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onAskTutorAboutSegment({ ...seg, text: displayText })
                              }
                              className="inline-flex items-center gap-1 font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
                            >
                              <MessageSquare className="h-3 w-3" />
                              <span>
                                {L({
                                  pt: 'Perguntar ao Kudu',
                                  en: 'Ask Kudu',
                                  fr: 'Demander à Kudu',
                                })}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Interactive Socratic Pause Card */}
                      {seg.socraticPause && (
                        <div
                          className={`rounded-b-2xl border-t px-4 sm:px-5 py-4 space-y-3 ${
                            isCheckpointFocused
                              ? 'border-[var(--color-action-primary)]/40 bg-sky-50/70 dark:border-[#39B8FD]/40 dark:bg-sky-950/30'
                              : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/75'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#131B2E] text-white dark:bg-[var(--color-action-primary)]">
                                <HelpCircle className="h-4 w-4" />
                              </span>
                              <div>
                                <p className="text-xs font-bold text-[var(--color-text-primary)]">
                                  {L({
                                    pt: 'Pausa Socrática Interactiva Kudu',
                                    ptPT: 'Pausa Socrática Interativa Kudu',
                                    en: 'Kudu Interactive Socratic Pause',
                                    fr: 'Pause socratique interactive Kudu',
                                  })}
                                </p>
                                <p className="text-[11px] text-[var(--color-action-primary)]">
                                  {L({
                                    pt: 'O áudio retomará logo após a tua validação',
                                    en: 'Audio resumes right after your validation',
                                    fr: 'L’audio reprendra juste après votre validation',
                                  })}
                                </p>
                              </div>
                            </div>

                            {isCheckpointFocused && (
                              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                                {L({
                                  pt: 'Áudio em pausa',
                                  en: 'Audio paused',
                                  fr: 'Audio en pause',
                                })}
                              </span>
                            )}
                          </div>

                          <p className="text-xs sm:text-sm font-semibold leading-relaxed text-[var(--color-text-primary)]">
                            “{seg.socraticPause.question}”
                          </p>

                          <div className="space-y-2">
                            {seg.socraticPause.options.map((opt, optIdx) => {
                              const isSelected = chosenOptionId === opt.id;
                              const showResult = Boolean(chosenOptionId);
                              let cardCls =
                                'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:border-[var(--color-action-primary)]';
                              if (showResult && opt.isCorrect) {
                                cardCls =
                                  'border-emerald-500 bg-emerald-50/85 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100';
                              } else if (showResult && isSelected && !opt.isCorrect) {
                                cardCls =
                                  'border-rose-400 bg-rose-50/85 dark:bg-rose-950/35 text-rose-950 dark:text-rose-100';
                              }

                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => handleSelectOption(seg.id, opt.id)}
                                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${cardCls}`}
                                >
                                  <span
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                                      showResult && opt.isCorrect
                                        ? 'bg-emerald-600 text-white'
                                        : showResult && isSelected && !opt.isCorrect
                                          ? 'bg-rose-600 text-white'
                                          : isSelected
                                            ? 'bg-[var(--color-action-primary)] text-white'
                                            : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                                    }`}
                                  >
                                    {OPTION_LETTERS[optIdx] ?? optIdx + 1}
                                  </span>
                                  <span className="flex-1 leading-relaxed font-medium">
                                    {opt.label}
                                  </span>
                                  {showResult && opt.isCorrect && (
                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                  )}
                                  {showResult && isSelected && !opt.isCorrect && (
                                    <XCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          {chosenOption && (
                            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                              <strong className="text-[var(--color-text-primary)]">
                                {chosenOption.isCorrect
                                  ? L({
                                      pt: 'Excelente leitura: ',
                                      en: 'Great comprehension: ',
                                      fr: 'Excellente compréhension : ',
                                    })
                                  : L({
                                      pt: 'Nota pedagógica: ',
                                      en: 'Learning note: ',
                                      fr: 'Note pédagogique : ',
                                    })}
                              </strong>
                              {chosenOption.feedback}
                            </div>
                          )}

                          {/* Action Footer: Source Note + Skip Pause + Confirm & Resume Audio */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] text-[var(--color-text-muted)]">
                              {L({
                                pt: `Fundamentado em ${seg.documentTitle} · pág. ${seg.pageNumber}`,
                                en: `Grounded in ${seg.documentTitle} · p. ${seg.pageNumber}`,
                                fr: `Ancré dans ${seg.documentTitle} · p. ${seg.pageNumber}`,
                              })}
                            </span>

                            <div className="flex flex-wrap items-center gap-2">
                              {isCheckpointFocused && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleContinueAfterPause(idx)}
                                >
                                  {L({
                                    pt: 'Ignorar Pausa',
                                    en: 'Skip Pause',
                                    fr: 'Ignorer la pause',
                                  })}
                                </Button>
                              )}
                              {(isCheckpointFocused || chosenOption) && idx + 1 < segments.length && (
                                <Button
                                  size="sm"
                                  variant="primary"
                                  leftIcon={<Play className="h-3.5 w-3.5" />}
                                  onClick={() => handleContinueAfterPause(idx)}
                                >
                                  {L({
                                    pt: 'Confirmar & Retomar Áudio',
                                    en: 'Confirm & Resume Audio',
                                    fr: 'Confirmer & Reprendre',
                                  })}
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
