import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  Clock,
  FolderOpen,
  KeyRound,
  Lock,
  Plus,
  Rss,
  ShieldCheck,
  Sliders,
  Sparkles,
  Target,
  Youtube,
} from 'lucide-react';
import { KudulaApiError } from '@/src/lib/api/client';
import { formatNumber, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  CognitiveArchetype,
  OnboardingKuiSnapshot,
  StudyWindowPreset,
  TutorPosture,
  WeeklyRhythm,
} from '@/src/types/contracts';
import { KuiOnboardingStep } from '@/src/features/kui/KuiOnboardingStep';
import { OnboardingFileUploader } from '../components/OnboardingFileUploader';
import { OnboardingShell, type OnboardingStepDescriptor } from '../components/OnboardingShell';

function buildBaselineHeptagon(values: number[], cx: number, cy: number, maxR: number): string {
  return values
    .map((val, idx) => {
      const angle = (Math.PI * 2 * idx) / values.length - Math.PI / 2;
      const r = (Math.max(18, Math.min(100, val)) / 100) * maxR;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export function AutodidactOnboarding() {
  const {
    user,
    locale,
    documents,
    updateOnboarding,
    onboardingInitialStep,
    navigate,
    pushToast,
  } = useApp();
  const initial = user?.onboardingData ?? user?.onboarding;
  const isReconfiguring = Boolean(
    user?.onboardingCompleted || user?.onboarding?.status === 'completed',
  );

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const autodidactSteps: OnboardingStepDescriptor[] = [
    {
      step: 1,
      title: L({ pt: 'Identidade & Metas', en: 'Identity & Goals', fr: 'Identité & Objectifs' }),
      subtitle: L({
        pt: 'Arquétipo, áreas e ritmo',
        en: 'Archetype, domains & pace',
        fr: 'Archétype, domaines & rythme',
      }),
    },
    {
      step: 2,
      title: L({ pt: 'Fontes & Biblioteca', en: 'Sources & Library', fr: 'Sources & Bibliothèque' }),
      subtitle: L({
        pt: 'Carregamento PDF/TXT real',
        en: 'Real PDF/TXT upload',
        fr: 'Import PDF/TXT réel',
      }),
    },
    {
      step: 3,
      title: L({ pt: 'Calibração FSRS', en: 'FSRS Calibration', fr: 'Calibration FSRS' }),
      subtitle: L({
        pt: 'Retenção e janela de foco',
        en: 'Retention & focus window',
        fr: 'Rétention & créneau de focus',
      }),
    },
    {
      step: 4,
      title: L({ pt: 'Soberania & Chaves', en: 'Sovereignty & Keys', fr: 'Souveraineté & Clés' }),
      subtitle: L({
        pt: 'Resumo e activação final',
        en: 'Summary & activation',
        fr: 'Résumé & activation',
      }),
    },
    {
      step: 5,
      title: L({
        pt: 'Perfil de Aprendizagem',
        en: 'Learning Profile',
        fr: "Profil d'apprentissage",
      }),
      subtitle: L({
        pt: 'Estilo & afinidades (~15s)',
        en: 'Style & affinities (~15s)',
        fr: 'Style & affinités (~15s)',
      }),
    },
  ];

  const archetypeOptions: Array<{
    id: CognitiveArchetype;
    title: string;
    subtitle: string;
    traits: string;
    recommended?: boolean;
  }> = [
    {
      id: 'polymath',
      title: L({
        pt: 'Explorador Polímata & Transdisciplinar',
        en: 'Polymath & Cross-Disciplinary Explorer',
        fr: 'Explorateur polymathe & transdisciplinaire',
      }),
      subtitle: L({
        pt: 'Ligações simultâneas entre múltiplos domínios (ex.: IA, Economia e Filosofia) com sínteses cruzadas.',
        en: 'Simultaneous connections across multiple domains (e.g., AI, Economics, and Philosophy) with cross-syntheses.',
        fr: "Connexions simultanées entre plusieurs domaines (ex. : IA, Économie et Philosophie) avec synthèses croisées.",
      }),
      traits: L({
        pt: 'Sínteses transversais · Raciocínio analógico',
        en: 'Cross-domain synthesis · Analogical reasoning',
        fr: 'Synthèses transversales · Raisonnement analogique',
      }),
      recommended: true,
    },
    {
      id: 'deep_diver',
      title: L({
        pt: 'Deep Diver / Foco Cirúrgico Monotemático',
        en: 'Deep Diver / Surgical Single-Topic Focus',
        fr: 'Deep Diver / Focus chirurgical monothématique',
      }),
      subtitle: L({
        pt: 'Imersão profunda num único tópico até domínio estruturado antes de ramificar para novas áreas.',
        en: 'Deep immersion in a single subject until structured mastery before branching into new areas.',
        fr: "Immersion profonde dans un sujet unique jusqu'à maîtrise structurée avant d'explorer de nouveaux domaines.",
      }),
      traits: L({
        pt: 'Rigor vertical · Aprofundamento progressivo',
        en: 'Vertical rigor · Progressive deepening',
        fr: 'Rigueur verticale · Approfondissement progressif',
      }),
    },
    {
      id: 'pragmatic',
      title: L({
        pt: 'Pragmático / Orientado a Projectos & Portfólio',
        en: 'Pragmatic / Project & Portfolio Driven',
        fr: 'Pragmatique / Orienté projets & portfolio',
      }),
      subtitle: L({
        pt: 'Aquisição de teoria focada na criação de artefactos práticos, código, ensaios ou projectos aplicáveis.',
        en: 'Theory acquisition focused on building practical artifacts, code, essays, or real-world projects.',
        fr: "Acquisition théorique axée sur la création d'artefacts pratiques, de code, d'essais ou de projets concrets.",
      }),
      traits: L({
        pt: 'Aplicação imediata · Entrega orientada a resultados',
        en: 'Immediate application · Outcome-driven delivery',
        fr: 'Application immédiate · Livraison orientée résultats',
      }),
    },
  ];

  const suggestedDomains = L({
    pt: [
      'Inteligência Artificial & LLMs',
      'Economia & Estratégia',
      'Teoria dos Jogos',
      'Engenharia de Software',
      'Filosofia & Epistemologia',
      'Finanças Quantitativas',
      'Ciências de Dados',
      'Cibersegurança & Criptografia',
    ],
    en: [
      'Artificial Intelligence & LLMs',
      'Economics & Strategy',
      'Game Theory',
      'Software Engineering',
      'Philosophy & Epistemology',
      'Quantitative Finance',
      'Data Science',
      'Cybersecurity & Cryptography',
    ],
    fr: [
      'Intelligence Artificielle & LLMs',
      'Économie & Stratégie',
      'Théorie des jeux',
      'Génie logiciel',
      'Philosophie & Épistémologie',
      'Finance quantitative',
      'Science des données',
      'Cybersécurité & Cryptographie',
    ],
  });

  const rhythmOptions: Array<{
    id: WeeklyRhythm;
    title: string;
    hours: string;
    note: string;
  }> = [
    {
      id: 'fluid',
      title: L({ pt: 'Ritmo Fluido', en: 'Fluid Rhythm', fr: 'Rythme fluide' }),
      hours: L({ pt: '3–5h / semana', en: '3–5h / week', fr: '3–5h / semaine' }),
      note: L({
        pt: 'Leituras e revisões assíncronas flexíveis.',
        en: 'Flexible asynchronous reading and review.',
        fr: 'Lectures et révisions asynchrones flexibles.',
      }),
    },
    {
      id: 'moderate',
      title: L({ pt: 'Ritmo Moderado', en: 'Moderate Rhythm', fr: 'Rythme modéré' }),
      hours: L({ pt: '6–10h / semana', en: '6–10h / week', fr: '6–10h / semaine' }),
      note: L({
        pt: 'Equilíbrio recomendado para retenção contínua.',
        en: 'Recommended balance for sustained retention.',
        fr: 'Équilibre recommandé pour une rétention durable.',
      }),
    },
    {
      id: 'immersion',
      title: L({ pt: 'Imersão Total', en: 'Full Immersion', fr: 'Immersion totale' }),
      hours: L({ pt: '15h+ / semana', en: '15h+ / week', fr: '15h+ / semaine' }),
      note: L({
        pt: 'Rotina diária intensiva de síntese e prática.',
        en: 'Intensive daily routine of synthesis and practice.',
        fr: 'Routine quotidienne intensive de synthèse et pratique.',
      }),
    },
  ];

  const windowPresets: Array<{
    id: StudyWindowPreset;
    label: string;
    start: string;
    end: string;
    note: string;
  }> = [
    {
      id: 'morning',
      label: L({ pt: 'Manhã Focada', en: 'Focused Morning', fr: 'Matinée focalisée' }),
      start: '08:00',
      end: '10:30',
      note: L({ pt: 'Pico matinal', en: 'Morning peak', fr: 'Pic matinal' }),
    },
    {
      id: 'afternoon',
      label: L({ pt: 'Bloco da Tarde', en: 'Afternoon Block', fr: "Bloc d'après-midi" }),
      start: '14:00',
      end: '16:30',
      note: L({ pt: 'Sessão analítica', en: 'Analytical session', fr: 'Session analytique' }),
    },
    {
      id: 'evening',
      label: L({ pt: 'Estudo Nocturno', en: 'Evening Study', fr: 'Étude nocturne' }),
      start: '20:00',
      end: '22:30',
      note: L({ pt: 'Revisão calma', en: 'Calm review', fr: 'Révision calme' }),
    },
  ];

  const futureConnectors = [
    {
      id: 'rss_arxiv',
      title: L({ pt: 'RSS & Artigos arXiv', en: 'RSS & arXiv Papers', fr: 'RSS & Articles arXiv' }),
      desc: L({
        pt: 'Importação periódica de artigos científicos por tópico.',
        en: 'Scheduled import of scientific papers by topic.',
        fr: "Importation périodique d'articles scientifiques par sujet.",
      }),
      icon: <Rss className="h-4 w-4" />,
    },
    {
      id: 'youtube_lectures',
      title: L({
        pt: 'Canais YouTube & Palestras',
        en: 'YouTube Channels & Lectures',
        fr: 'Chaînes YouTube & Conférences',
      }),
      desc: L({
        pt: 'Transcrição e síntese de aulas gravadas com referências.',
        en: 'Transcription and synthesis of recorded lectures with references.',
        fr: 'Transcription et synthèse de cours enregistrés avec références.',
      }),
      icon: <Youtube className="h-4 w-4" />,
    },
    {
      id: 'local_markdown',
      title: L({
        pt: 'Notas Locais (Obsidian / Markdown)',
        en: 'Local Notes (Obsidian / Markdown)',
        fr: 'Notes locales (Obsidian / Markdown)',
      }),
      desc: L({
        pt: 'Sincronização de cofres de apontamentos pessoais.',
        en: 'Sync personal note vaults directly into your workspace.',
        fr: 'Synchronisation de vos coffres de notes personnelles.',
      }),
      icon: <FolderOpen className="h-4 w-4" />,
    },
  ];

  const [step, setStep] = useState<number>(() =>
    Math.min(
      5,
      Math.max(
        1,
        onboardingInitialStep ??
          (isReconfiguring ? 1 : (user?.onboardingStep ?? initial?.currentStep ?? 1)),
      ),
    ),
  );
  const [archetype, setArchetype] = useState<CognitiveArchetype>(
    initial?.archetype ?? 'polymath',
  );
  const [focusDomains, setFocusDomains] = useState<string[]>(
    initial?.focusDomains?.length ? initial.focusDomains : suggestedDomains.slice(0, 2),
  );
  const [customDomain, setCustomDomain] = useState('');
  const [weeklyRhythm, setWeeklyRhythm] = useState<WeeklyRhythm>(
    initial?.weeklyRhythm ?? 'moderate',
  );
  const [tutorPosture, setTutorPosture] = useState<TutorPosture>(
    initial?.tutorPosture ?? 'balanced',
  );
  const [goal30Days, setGoal30Days] = useState(initial?.goal30Days ?? '');
  const [connectorInterests, setConnectorInterests] = useState<string[]>(
    initial?.futureConnectorInterests ?? [],
  );

  const [fsrsRetention, setFsrsRetention] = useState<number>(
    user?.preferences?.fsrsTargetRetention ?? 90,
  );
  const [windowPreset, setWindowPreset] = useState<StudyWindowPreset>(
    initial?.studyWindowPreset ?? 'morning',
  );
  const [fsrsAutoFlashcards, setFsrsAutoFlashcards] = useState<boolean>(
    initial?.fsrsAutoFlashcards ?? true,
  );
  const [fsrsSocraticChecks, setFsrsSocraticChecks] = useState<boolean>(
    initial?.fsrsSocraticChecks ?? true,
  );

  const [saving, setSaving] = useState(false);

  const selectedWindow =
    windowPresets.find((w) => w.id === windowPreset) ?? windowPresets[0];

  const estimatedDailyMinutes = useMemo(() => {
    const base = weeklyRhythm === 'immersion' ? 35 : weeklyRhythm === 'moderate' ? 20 : 12;
    const retentionDelta = Math.max(0, fsrsRetention - 85) * 1.6;
    return Math.round(base + retentionDelta);
  }, [weeklyRhythm, fsrsRetention]);

  const toggleDomain = (domain: string) => {
    setFocusDomains((prev) => {
      if (prev.includes(domain)) {
        return prev.length > 1 ? prev.filter((d) => d !== domain) : prev;
      }
      if (prev.length >= 8) return prev;
      return [...prev, domain];
    });
  };

  const handleAddCustomDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customDomain.trim();
    if (!cleaned) return;
    if (!focusDomains.includes(cleaned) && focusDomains.length < 10) {
      setFocusDomains((prev) => [...prev, cleaned]);
    }
    setCustomDomain('');
  };

  const toggleConnectorInterest = (id: string) => {
    setConnectorInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const buildPayload = (
    nextStep: number,
    nextStatus: 'in_progress' | 'deferred' | 'completed',
    kuiPreferences?: OnboardingKuiSnapshot,
  ) => ({
    status: nextStatus,
    currentStep: nextStep,
    onboardingStep: nextStep,
    onboardingCompleted: nextStatus === 'completed',
    profileType: user?.profileType ?? 'autodidact',
    archetype,
    focusDomains,
    weeklyRhythm,
    goal30Days,
    tutorPosture,
    studyWindowPreset: windowPreset,
    fsrsAutoFlashcards,
    fsrsSocraticChecks,
    futureConnectorInterests: connectorInterests,
    fsrsTargetRetention: fsrsRetention,
    focusWindowStart: selectedWindow.start,
    focusWindowEnd: selectedWindow.end,
    ...(kuiPreferences ? { kuiPreferences } : {}),
  });

  const persistAndMove = async (targetStep: number) => {
    setSaving(true);
    try {
      await updateOnboarding(
        buildPayload(targetStep, isReconfiguring ? 'completed' : 'in_progress'),
      );
      setStep(targetStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Não foi possível guardar o passo',
          en: 'Could not save step',
          fr: "Impossible d'enregistrer l'étape",
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDefer = async () => {
    if (isReconfiguring) {
      navigate('home');
      return;
    }
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(step, 'deferred'));
      navigate('home');
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Calibração guardada para mais tarde',
          en: 'Calibration saved for later',
          fr: 'Calibration enregistrée pour plus tard',
        }),
        description: L({
          pt: `Podes retomar no Passo ${step} a partir do Dashboard ou das Configurações.`,
          en: `You can resume at Step ${step} from the Dashboard or Settings.`,
          fr: `Vous pouvez reprendre à l'Étape ${step} depuis le Tableau de bord ou les Paramètres.`,
        }),
      });
    } catch {
      navigate('home');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async (kuiPreferences?: OnboardingKuiSnapshot) => {
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(5, 'completed', kuiPreferences));
      navigate('home');
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Espaço Autodidata calibrado',
          en: 'Self-Learner space calibrated',
          fr: 'Espace autodidacte calibré',
        }),
        description: L({
          pt: 'As tuas preferências de estudo e Tutor Kudu foram guardadas com sucesso.',
          en: 'Your study preferences and Tutor Kudu settings were saved successfully.',
          fr: "Vos préférences d'étude et du Tuteur Kudu ont été enregistrées avec succès.",
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao concluir calibração',
          en: 'Error finishing calibration',
          fr: 'Erreur lors de la finalisation',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setSaving(false);
    }
  };

  const stepHeaders: Record<number, { title: string; subtitle: string }> = {
    1: {
      title: L({
        pt: 'Define a tua Identidade Epistémica e Ritmo de Estudo',
        en: 'Define Your Epistemic Identity & Study Rhythm',
        fr: "Définissez votre identité épistémique et rythme d'étude",
      }),
      subtitle: L({
        pt: 'Configura a tua jornada autónoma sem amarras institucionais. O Tutor Kudu e a Biblioteca adaptam-se às tuas áreas de investigação e metas.',
        en: 'Configure your independent journey without institutional limits. Tutor Kudu and your Library adapt to your research domains and goals.',
        fr: "Configurez votre parcours autonome sans contraintes institutionnelles. Le Tuteur Kudu et la Bibliothèque s'adaptent à vos domaines et objectifs.",
      }),
    },
    2: {
      title: L({
        pt: 'Alimenta o Teu Cockpit com as Tuas Próprias Fontes',
        en: 'Fuel Your Cockpit with Your Own Sources',
        fr: 'Alimentez votre cockpit avec vos propres sources',
      }),
      subtitle: L({
        pt: 'Carrega livros em PDF ou apontamentos em texto (TXT) directamente para a tua Smart Library privada e assinala os conectores que pretendes na Fase F2.',
        en: 'Upload PDF books or text notes (TXT) directly to your private Smart Library and flag the connectors you want in Phase F2.',
        fr: 'Téléversez des livres PDF ou des notes texte (TXT) dans votre Smart Library privée et sélectionnez les connecteurs souhaités pour la Phase F2.',
      }),
    },
    3: {
      title: L({
        pt: 'Calibração FSRS e Janela de Estudo',
        en: 'FSRS Calibration & Study Window',
        fr: "Calibration FSRS et créneau d'étude",
      }),
      subtitle: L({
        pt: 'Define desde já a tua meta de retenção e o horário ideal de foco. Estas preferências ficam guardadas na tua conta e alimentam o motor FSRS na Fase F2.',
        en: 'Set your retention target and ideal focus window now. These preferences stay saved to your account and power the FSRS engine in Phase F2.',
        fr: 'Définissez votre objectif de rétention et votre créneau idéal. Ces préférences sont sauvegardées et alimenteront le moteur FSRS en Phase F2.',
      }),
    },
    4: {
      title: L({
        pt: 'Soberania, Privacidade e Activação do Cockpit',
        en: 'Sovereignty, Privacy & Cockpit Activation',
        fr: 'Souveraineté, confidentialité et activation du cockpit',
      }),
      subtitle: L({
        pt: 'Revê o resumo da tua configuração antes de calibrar o teu estilo de aprendizagem no último passo rápido.',
        en: 'Review your setup summary before calibrating your learning style in the final quick step.',
        fr: "Vérifiez le résumé de votre configuration avant de calibrer votre style d'apprentissage dans la dernière étape rapide.",
      }),
    },
    5: {
      title: L({
        pt: 'Afina o Teu Ecossistema Cognitivo Pessoal',
        en: 'Fine-Tune Your Personal Cognitive Ecosystem',
        fr: 'Affinez votre écosystème cognitif personnel',
      }),
      subtitle: L({
        pt: 'Indica como gostas de explorar novos domínios em 15 segundos e opcionalmente descobre pistas das tuas afinidades naturais.',
        en: 'Tell us how you like exploring new domains in 15 seconds and optionally discover cues about your natural affinities.',
        fr: 'Indiquez comment vous aimez explorer de nouveaux domaines en 15 secondes et découvrez en option vos affinités naturelles.',
      }),
    },
  };

  // Retention curve path computed cleanly from fsrsRetention
  const fsrsEndY = Math.round(115 - ((fsrsRetention - 70) / 30) * 85);
  const fsrsMidY = Math.round(fsrsEndY + 8);
  const domainJoiner = L({ pt: ' e ', en: ' and ', fr: ' et ' });

  return (
    <OnboardingShell
      modeLabel={L({
        pt: 'Onboarding Autodidata · Pesquisador Livre',
        en: 'Self-Learner Onboarding · Independent Researcher',
        fr: 'Intégration Autodidacte · Chercheur indépendant',
      })}
      userLine={`${user?.name ?? L({ pt: 'Investigador', en: 'Researcher', fr: 'Chercheur' })} · ${L({
        pt: 'Perfil Autodidata',
        en: 'Self-Learner Profile',
        fr: 'Profil Autodidacte',
      })}`}
      title={stepHeaders[step].title}
      subtitle={stepHeaders[step].subtitle}
      steps={autodidactSteps}
      activeStep={step}
      onSelectStep={(s) => void persistAndMove(s)}
      onDefer={() => void handleDefer()}
      saving={saving}
      isReconfiguring={isReconfiguring}
      footerLeft={
        step === 5 ? undefined : step === 1 ? (
          <button
            type="button"
            onClick={() => void handleDefer()}
            disabled={saving}
            className="h-10 rounded-xl px-4 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
          >
            {isReconfiguring
              ? L({ pt: 'Voltar ao Workspace', en: 'Back to Workspace', fr: "Retour à l'espace" })
              : L({ pt: 'Configurar Mais Tarde', en: 'Set Up Later', fr: 'Configurer plus tard' })}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void persistAndMove(step - 1)}
            disabled={saving}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>
              {step === 4
                ? L({ pt: 'Rever Configurações', en: 'Review Settings', fr: 'Revoir les réglages' })
                : L({
                    pt: `Voltar ao Passo ${step - 1}`,
                    en: `Back to Step ${step - 1}`,
                    fr: `Retour à l'Étape ${step - 1}`,
                  })}
            </span>
          </button>
        )
      }
      footerRight={
        step === 5 ? undefined : (
          <button
            type="button"
            disabled={saving}
            onClick={() => void persistAndMove(step + 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-bg-navy)] px-5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            <span>
              {step === 1
                ? L({
                    pt: 'Avançar para Fontes & Biblioteca (Passo 2)',
                    en: 'Continue to Sources & Library (Step 2)',
                    fr: 'Passer aux Sources & Bibliothèque (Étape 2)',
                  })
                : step === 2
                  ? L({
                      pt: 'Avançar para Calibração FSRS (Passo 3)',
                      en: 'Continue to FSRS Calibration (Step 3)',
                      fr: 'Passer à la Calibration FSRS (Étape 3)',
                    })
                  : step === 3
                    ? L({
                        pt: 'Avançar para Soberania & Chaves (Passo 4)',
                        en: 'Continue to Sovereignty & Keys (Step 4)',
                        fr: 'Passer à la Souveraineté & Clés (Étape 4)',
                      })
                    : L({
                        pt: 'Avançar para Perfil de Aprendizagem (Passo 5)',
                        en: 'Continue to Learning Profile (Step 5)',
                        fr: "Passer au Profil d'apprentissage (Étape 5)",
                      })}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )
      }
    >
      {/* STEP 1: IDENTIDADE & METAS */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 columns */}
          <div className="lg:col-span-7 space-y-6">
            {/* Cognitive Archetype */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Brain className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Estilo e Arquétipo de Aprendizagem',
                      en: 'Learning Style & Archetype',
                      fr: "Style et archétype d'apprentissage",
                    })}
                  </h2>
                </div>
                <span className="text-xs text-[var(--color-text-muted)]">
                  {L({ pt: '1 seleccionado', en: '1 selected', fr: '1 sélectionné' })}
                </span>
              </div>

              <div
                className="space-y-2.5"
                role="radiogroup"
                aria-label={L({
                  pt: 'Arquétipo cognitivo',
                  en: 'Cognitive archetype',
                  fr: 'Archétype cognitif',
                })}
              >
                {archetypeOptions.map((option) => {
                  const selected = archetype === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setArchetype(option.id)}
                      className={`w-full rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-subtle)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] hover:border-[var(--color-border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                          {option.title}
                        </p>
                        {option.recommended && (
                          <span className="text-[11px] font-semibold text-[var(--color-action-primary)] shrink-0">
                            {L({ pt: 'Recomendado', en: 'Recommended', fr: 'Recommandé' })}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                        {option.subtitle}
                      </p>
                      <p className="mt-2 text-[11px] font-medium text-[var(--color-action-primary)]">
                        {option.traits}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Exploration Domains */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Áreas Centrais de Exploração Inicial',
                    en: 'Core Initial Exploration Domains',
                    fr: "Domaines centraux d'exploration initiale",
                  })}
                </h2>
                <span className="font-mono text-xs text-[var(--color-action-primary)] tabular-nums">
                  {L({
                    pt: `${focusDomains.length} activas`,
                    en: `${focusDomains.length} active`,
                    fr: `${focusDomains.length} actifs`,
                  })}
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Estes tópicos organizam o teu ponto de partida na Biblioteca e orientam as recomendações futuras do Tutor Kudu.',
                  en: 'These topics organize your starting point in the Library and guide future recommendations from Tutor Kudu.',
                  fr: 'Ces sujets organisent votre point de départ dans la Bibliothèque et orientent les futures recommandations du Tuteur Kudu.',
                })}
              </p>

              <div className="flex flex-wrap gap-2">
                {Array.from(new Set([...suggestedDomains, ...focusDomains])).map((domain) => {
                  const active = focusDomains.includes(domain);
                  return (
                    <button
                      key={domain}
                      type="button"
                      onClick={() => toggleDomain(domain)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-text-primary)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />}
                      <span>{domain}</span>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleAddCustomDomain} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  maxLength={60}
                  placeholder={L({
                    pt: 'Adicionar domínio personalizado (ex.: Energias Renováveis)',
                    en: 'Add custom domain (e.g., Renewable Energy)',
                    fr: 'Ajouter un domaine personnalisé (ex. : Énergies renouvelables)',
                  })}
                  className="h-10 flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{L({ pt: 'Adicionar', en: 'Add', fr: 'Ajouter' })}</span>
                </button>
              </form>
            </section>

            {/* Weekly Rhythm */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Ritmo Semanal e Compromisso de Foco',
                    en: 'Weekly Rhythm & Focus Commitment',
                    fr: 'Rythme hebdomadaire et engagement de focus',
                  })}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {rhythmOptions.map((r) => {
                  const selected = weeklyRhythm === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setWeeklyRhythm(r.id)}
                      className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:bg-[var(--color-bg-surface)]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[var(--color-text-primary)]">{r.title}</p>
                      <p className="mt-1 font-mono text-xs font-semibold text-[var(--color-action-primary)] tabular-nums">
                        {r.hours}
                      </p>
                      <p className="mt-1.5 text-[11px] leading-snug text-[var(--color-text-secondary)]">
                        {r.note}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right 5 columns: Deep Navy Tutor Kudu Preview + 30-Day Goal */}
          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-[#39B8FD]">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">
                      {L({ pt: 'Tutor Kudu', en: 'Tutor Kudu', fr: 'Tuteur Kudu' })}
                    </p>
                    <p className="text-xs text-slate-300">
                      {L({
                        pt: 'Pré-visualização da postura pedagógica',
                        en: 'Pedagogical posture preview',
                        fr: 'Aperçu de la posture pédagogique',
                      })}
                    </p>
                  </div>
                </div>
              </div>

              <blockquote className="rounded-xl bg-white/[0.06] p-4 text-sm leading-relaxed text-slate-100">
                {L({
                  pt: '«Com base no teu perfil ',
                  en: '“Based on your ',
                  fr: '« Selon votre profil ',
                })}
                <strong className="text-[#7DD3FC]">
                  {archetype === 'polymath'
                    ? L({ pt: 'polímata', en: 'polymath', fr: 'polymathe' })
                    : archetype === 'deep_diver'
                      ? L({ pt: 'deep diver', en: 'deep diver', fr: 'deep diver' })
                      : L({ pt: 'pragmático', en: 'pragmatic', fr: 'pragmatique' })}
                </strong>
                {L({
                  pt: ', vou organizar sínteses e perguntas ligando ',
                  en: ' profile, I will organize syntheses and questions connecting ',
                  fr: ', j’organiserai des synthèses et des questions reliant ',
                })}
                <strong className="text-white">
                  {focusDomains.slice(0, 2).join(domainJoiner) ||
                    L({
                      pt: 'as tuas áreas de estudo',
                      en: 'your study domains',
                      fr: "vos domaines d'étude",
                    })}
                </strong>
                {L({
                  pt: ' assim que activares as sessões interactivas de estudo. Que nível de desafio socrático preferes?»',
                  en: ' as soon as you launch interactive study sessions. What level of Socratic challenge do you prefer?”',
                  fr: ' dès que vous lancerez vos sessions interactives. Quel niveau de défi socratique préférez-vous ? »',
                })}
              </blockquote>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300">
                  {L({
                    pt: 'Postura Crítica do Tutor (sincronizada com as Configurações)',
                    en: 'Tutor Critical Posture (synced with Settings)',
                    fr: 'Posture critique du Tuteur (synchronisée avec les Paramètres)',
                  })}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    {
                      id: 'proactive' as const,
                      label: L({ pt: 'Proactivo', en: 'Proactive', fr: 'Proactif' }),
                      sub: L({
                        pt: 'Nível 3 · Socrático',
                        en: 'Level 3 · Socratic',
                        fr: 'Niveau 3 · Socratique',
                      }),
                    },
                    {
                      id: 'balanced' as const,
                      label: L({ pt: 'Equilibrado', en: 'Balanced', fr: 'Équilibré' }),
                      sub: L({
                        pt: 'Nível 2 · Guiado',
                        en: 'Level 2 · Guided',
                        fr: 'Niveau 2 · Guidé',
                      }),
                    },
                    {
                      id: 'passive' as const,
                      label: L({ pt: 'Passivo', en: 'Passive', fr: 'Passif' }),
                      sub: L({
                        pt: 'Nível 1 · Sob pedido',
                        en: 'Level 1 · On demand',
                        fr: 'Niveau 1 · Sur demande',
                      }),
                    },
                  ].map((opt) => {
                    const active = tutorPosture === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTutorPosture(opt.id)}
                        className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#38BDF8] bg-[#006591] text-white'
                            : 'border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]'
                        }`}
                      >
                        <p className="text-xs font-bold">{opt.label}</p>
                        <p className="mt-0.5 text-[10px] text-slate-200/80">{opt.sub}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-[11px] text-slate-400">
                {L({
                  pt: 'Preferência guardada agora na conta · Sessões conversacionais do Tutor Kudu chegam na Fase F2.',
                  en: 'Preference saved to your account now · Interactive Tutor Kudu sessions arrive in Phase F2.',
                  fr: 'Préférence enregistrée sur votre compte · Les sessions conversationnelles du Tuteur Kudu arrivent en Phase F2.',
                })}
              </p>
            </section>

            {/* 30-Day Goal */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Meta de Curto Prazo (30 Dias)',
                      en: 'Short-Term Goal (30 Days)',
                      fr: 'Objectif à court terme (30 jours)',
                    })}
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  {goal30Days.length}/400
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Define o artefacto, projecto ou tema que pretendes consolidar nas próximas quatro semanas.',
                  en: 'Define the artifact, project, or topic you want to master over the next four weeks.',
                  fr: "Définissez l'artefact, le projet ou le sujet que vous souhaitez consolider au cours des quatre prochaines semaines.",
                })}
              </p>
              <textarea
                rows={4}
                maxLength={400}
                value={goal30Days}
                onChange={(e) => setGoal30Days(e.target.value)}
                placeholder={L({
                  pt: 'Ex.: Dominar os fundamentos de arquiteturas de recuperação documental e sintetizar 5 artigos base na minha biblioteca.',
                  en: 'e.g., Master document retrieval architectures and synthesize 5 foundational papers in my library.',
                  fr: 'Ex. : Maîtriser les architectures de recherche documentaire et synthétiser 5 articles clés dans ma bibliothèque.',
                })}
                className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none resize-none"
              />
            </section>
          </div>
        </div>
      )}

      {/* STEP 2: FONTES & BIBLIOTECA */}
      {step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Real PDF/TXT Uploader + Progressive F2 Connectors */}
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6">
              <OnboardingFileUploader
                defaultDiscipline={
                  focusDomains[0] ?? L({ pt: 'Investigação', en: 'Research', fr: 'Recherche' })
                }
                heading={L({
                  pt: 'Área de Ingestão Documental Pessoal',
                  en: 'Personal Document Ingestion Area',
                  fr: "Zone d'ingestion documentaire personnelle",
                })}
                description={L({
                  pt: 'Carrega os teus primeiros PDFs, artigos ou apontamentos em texto (.txt). Os ficheiros são processados agora e guardados na tua Smart Library.',
                  en: 'Upload your first PDFs, papers, or text notes (.txt). Files are processed immediately and stored in your Smart Library.',
                  fr: 'Téléversez vos premiers PDF, articles ou notes texte (.txt). Les fichiers sont traités immédiatement et stockés dans votre Smart Library.',
                })}
              />
            </section>

            {/* Progressive Connectors (Honest F2 Roadmap) */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Conectores Rápidos de Fontes Livres',
                      en: 'Quick Open-Source Connectors',
                      fr: 'Connecteurs rapides de sources libres',
                    })}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Integração progressiva · Fase F2 · Assinala os conectores que pretendes priorizar.',
                      en: 'Progressive rollout · Phase F2 · Flag the connectors you want prioritized.',
                      fr: 'Intégration progressive · Phase F2 · Sélectionnez les connecteurs à prioriser.',
                    })}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  {L({ pt: 'Em preparação (F2)', en: 'Coming in F2', fr: 'En préparation (F2)' })}
                </span>
              </div>

              <div className="space-y-2.5">
                {futureConnectors.map((connector) => {
                  const marked = connectorInterests.includes(connector.id);
                  return (
                    <div
                      key={connector.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-surface)] text-[var(--color-action-primary)]">
                          {connector.icon}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                            {connector.title}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-secondary)] truncate">
                            {connector.desc}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleConnectorInterest(connector.id)}
                        className={`h-9 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          marked
                            ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                            : 'border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {marked
                          ? L({
                              pt: 'Interesse guardado',
                              en: 'Interest saved',
                              fr: 'Intérêt enregistré',
                            })
                          : L({ pt: 'Activar na F2', en: 'Enable in F2', fr: 'Activer en F2' })}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right 5 cols: Preliminary Conceptual Map + Privacy Card */}
          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div>
                <p className="text-xs font-medium text-[var(--color-action-primary)]">
                  {L({
                    pt: 'Mapa Conceptual Inicial · Pré-visualização',
                    en: 'Initial Concept Map · Preview',
                    fr: 'Carte conceptuelle initiale · Aperçu',
                  })}
                </p>
                <h2 className="mt-0.5 text-base font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Domínios Ligados à Tua Biblioteca',
                    en: 'Domains Linked to Your Library',
                    fr: 'Domaines liés à votre bibliothèque',
                  })}
                </h2>
              </div>

              <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                <svg
                  viewBox="0 0 320 180"
                  className="w-full h-auto"
                  aria-label={L({
                    pt: 'Mapa de domínios seleccionados',
                    en: 'Selected domains map',
                    fr: 'Carte des domaines sélectionnés',
                  })}
                >
                  {/* Connecting lines */}
                  <line x1="160" y1="88" x2="65" y2="42" stroke="var(--color-border-strong)" strokeWidth="1.5" />
                  <line x1="160" y1="88" x2="255" y2="42" stroke="var(--color-border-strong)" strokeWidth="1.5" />
                  <line x1="160" y1="88" x2="72" y2="140" stroke="var(--color-border-strong)" strokeWidth="1.5" />
                  <line x1="160" y1="88" x2="248" y2="140" stroke="var(--color-border-strong)" strokeWidth="1.5" />
                  {/* Center Hub */}
                  <circle cx="160" cy="88" r="22" fill="var(--color-bg-navy)" />
                  <text x="160" y="92" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="700">
                    KUDULA
                  </text>
                  {/* Dynamic domain nodes */}
                  {[
                    {
                      cx: 65,
                      cy: 42,
                      label: focusDomains[0] ?? L({ pt: 'Domínio 1', en: 'Domain 1', fr: 'Domaine 1' }),
                    },
                    {
                      cx: 255,
                      cy: 42,
                      label: focusDomains[1] ?? L({ pt: 'Domínio 2', en: 'Domain 2', fr: 'Domaine 2' }),
                    },
                    {
                      cx: 72,
                      cy: 140,
                      label:
                        focusDomains[2] ??
                        L({ pt: 'Biblioteca PDF', en: 'PDF Library', fr: 'Bibliothèque PDF' }),
                    },
                    {
                      cx: 248,
                      cy: 140,
                      label:
                        focusDomains[3] ??
                        L({ pt: 'Síntese F2', en: 'F2 Synthesis', fr: 'Synthèse F2' }),
                    },
                  ].map((node, idx) => (
                    <g key={idx}>
                      <circle
                        cx={node.cx}
                        cy={node.cy}
                        r="11"
                        fill="var(--color-bg-container-high)"
                        stroke="var(--color-action-primary)"
                        strokeWidth="1.5"
                      />
                      <text
                        x={node.cx}
                        y={node.cy + 24}
                        textAnchor="middle"
                        fill="var(--color-text-secondary)"
                        fontSize="9"
                        fontWeight="600"
                      >
                        {node.label.length > 18 ? `${node.label.slice(0, 17)}…` : node.label}
                      </text>
                    </g>
                  ))}
                </svg>
                <div className="mt-3 flex items-center justify-between border-t border-[var(--color-border-default)] pt-3 text-xs text-[var(--color-text-secondary)] tabular-nums">
                  <span>
                    {L({
                      pt: `${focusDomains.length} domínios activos`,
                      en: `${focusDomains.length} active domains`,
                      fr: `${focusDomains.length} domaines actifs`,
                    })}
                  </span>
                  <span>
                    {L({
                      pt: `${formatNumber(documents.length, locale)} fontes carregadas`,
                      en: `${formatNumber(documents.length, locale)} sources uploaded`,
                      fr: `${formatNumber(documents.length, locale)} sources importées`,
                    })}
                  </span>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Privacidade e Isolamento da Biblioteca',
                      en: 'Library Privacy & Isolation',
                      fr: 'Confidentialité et isolation de la bibliothèque',
                    })}
                  </h3>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Garantia activa nesta versão F1',
                      en: 'Active guarantee in F1',
                      fr: 'Garantie active en version F1',
                    })}
                  </p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Os documentos carregados ficam associados exclusivamente à tua conta e são verificados por propriedade em todas as rotas do servidor. Nenhum ficheiro privado é partilhado publicamente por omissão.',
                  en: 'Uploaded documents belong exclusively to your account and are ownership-checked across all server routes. No private file is ever shared publicly by default.',
                  fr: 'Les documents importés sont associés exclusivement à votre compte et vérifiés par propriété sur chaque route serveur. Aucun fichier privé n’est partagé par défaut.',
                })}
              </p>
            </section>
          </div>
        </div>
      )}

      {/* STEP 3: CALIBRAÇÃO FSRS */}
      {step === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Real synced preferences */}
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Retenção-Alvo FSRS (Guardada nas Preferências)',
                      en: 'FSRS Target Retention (Saved in Preferences)',
                      fr: 'Rétention cible FSRS (Enregistrée dans les Préférences)',
                    })}
                  </h2>
                </div>
                <span className="font-mono text-lg font-bold text-[var(--color-action-primary)] tabular-nums">
                  {fsrsRetention}%
                </span>
              </div>

              <div className="space-y-2">
                <input
                  type="range"
                  min={80}
                  max={97}
                  step={1}
                  value={fsrsRetention}
                  onChange={(e) => setFsrsRetention(Number(e.target.value))}
                  aria-label={L({
                    pt: 'Retenção alvo FSRS',
                    en: 'FSRS target retention',
                    fr: 'Rétention cible FSRS',
                  })}
                  className="w-full accent-[var(--color-action-primary)] cursor-pointer"
                />
                <div className="flex justify-between font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  <span>{L({ pt: '80% · Menos carga', en: '80% · Lighter load', fr: '80% · Moins de charge' })}</span>
                  <span>{L({ pt: '90% · Recomendado', en: '90% · Recommended', fr: '90% · Recommandé' })}</span>
                  <span>{L({ pt: '97% · Rigor máximo', en: '97% · Max rigor', fr: '97% · Rigueur max' })}</span>
                </div>
              </div>

              <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Carga Diária Estimada (quando o motor FSRS entrar em F2)',
                      en: 'Estimated Daily Load (when the FSRS engine launches in F2)',
                      fr: 'Charge quotidienne estimée (dès le lancement FSRS en F2)',
                    })}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Baseada no teu ritmo semanal e na taxa de retenção seleccionada.',
                      en: 'Based on your weekly rhythm and selected retention rate.',
                      fr: 'Basée sur votre rythme hebdomadaire et votre taux de rétention.',
                    })}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-[var(--color-action-primary)] tabular-nums">
                  {L({
                    pt: `~${estimatedDailyMinutes} min / dia`,
                    en: `~${estimatedDailyMinutes} min / day`,
                    fr: `~${estimatedDailyMinutes} min / jour`,
                  })}
                </span>
              </div>
            </section>

            {/* Study Window */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Janela Horária Óptima de Estudo',
                    en: 'Optimal Study Time Window',
                    fr: "Créneau horaire optimal d'étude",
                  })}
                </h2>
                <span className="font-mono text-xs text-[var(--color-text-muted)] tabular-nums">
                  {selectedWindow.start} – {selectedWindow.end}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {windowPresets.map((w) => {
                  const selected = windowPreset === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWindowPreset(w.id)}
                      className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:bg-[var(--color-bg-surface)]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[var(--color-text-primary)]">{w.label}</p>
                      <p className="mt-1 font-mono text-xs font-semibold text-[var(--color-action-primary)] tabular-nums">
                        {w.start} – {w.end}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">{w.note}</p>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5 pt-2">
                <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-[var(--color-text-primary)]">
                      {L({
                        pt: 'Sugerir cartões de revisão a partir de novos PDFs',
                        en: 'Suggest review flashcards from new PDFs',
                        fr: 'Suggérer des fiches de révision depuis les nouveaux PDF',
                      })}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {L({
                        pt: 'Preferência guardada para activação automática na Fase F2.',
                        en: 'Saved for automatic activation in Phase F2.',
                        fr: 'Préférence enregistrée pour activation automatique en Phase F2.',
                      })}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={fsrsAutoFlashcards}
                    onChange={(e) => setFsrsAutoFlashcards(e.target.checked)}
                    className="h-4 w-4 accent-[var(--color-action-primary)]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-[var(--color-text-primary)]">
                      {L({
                        pt: 'Incluir perguntas socráticas antes da resposta',
                        en: 'Include Socratic prompts before revealing answers',
                        fr: 'Inclure des questions socratiques avant la réponse',
                      })}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {L({
                        pt: 'Reforça a evocação activa nas revisões espaçadas futuras.',
                        en: 'Strengthens active recall in upcoming spaced reviews.',
                        fr: 'Renforce le rappel actif lors des futures révisions espacées.',
                      })}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={fsrsSocraticChecks}
                    onChange={(e) => setFsrsSocraticChecks(e.target.checked)}
                    className="h-4 w-4 accent-[var(--color-action-primary)]"
                  />
                </label>
              </div>
            </section>
          </div>

          {/* Right 5 cols: Retention Curve Visualization + F2 Starter Deck Notice */}
          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div>
                <p className="text-xs font-medium text-[var(--color-action-primary)]">
                  {L({
                    pt: 'Modelo de Curva de Retenção',
                    en: 'Retention Curve Model',
                    fr: 'Modèle de courbe de rétention',
                  })}
                </p>
                <h2 className="mt-0.5 text-base font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: `Revisão Espaçada (${fsrsRetention}%) vs. Esquecimento Natural`,
                    en: `Spaced Repetition (${fsrsRetention}%) vs. Natural Forgetting`,
                    fr: `Répétition espacée (${fsrsRetention}%) vs Oubli naturel`,
                  })}
                </h2>
              </div>

              <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                <svg
                  viewBox="0 0 320 140"
                  className="w-full h-auto"
                  aria-label={L({
                    pt: 'Curva ilustrativa de retenção FSRS',
                    en: 'Illustrative FSRS retention curve',
                    fr: 'Courbe illustrative de rétention FSRS',
                  })}
                >
                  <line x1="24" y1="120" x2="300" y2="120" stroke="var(--color-border-strong)" strokeWidth="1" />
                  <line x1="24" y1="18" x2="24" y2="120" stroke="var(--color-border-strong)" strokeWidth="1" />
                  {/* Natural forgetting curve */}
                  <path
                    d="M 24 22 Q 95 95, 296 112"
                    fill="none"
                    stroke="var(--color-text-muted)"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                  />
                  {/* FSRS Target curve */}
                  <path
                    d={`M 24 22 Q 110 ${fsrsMidY}, 296 ${fsrsEndY}`}
                    fill="none"
                    stroke="var(--color-action-primary)"
                    strokeWidth="2.5"
                  />
                  <circle cx="296" cy={fsrsEndY} r="4" fill="var(--color-action-primary)" />
                </svg>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--color-text-secondary)]">
                  <span>
                    {L({
                      pt: `Linha sólida: alvo FSRS (${fsrsRetention}%)`,
                      en: `Solid line: FSRS target (${fsrsRetention}%)`,
                      fr: `Ligne pleine : cible FSRS (${fsrsRetention}%)`,
                    })}
                  </span>
                  <span>
                    {L({
                      pt: 'Tracejado: sem revisão',
                      en: 'Dashed: without review',
                      fr: 'Pointillé : sans révision',
                    })}
                  </span>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Baralhos & Agenda de Revisão',
                    en: 'Decks & Review Schedule',
                    fr: 'Paquets & Calendrier de révision',
                  })}
                </h3>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  {L({ pt: 'Fase F2', en: 'Phase F2', fr: 'Phase F2' })}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'O agendador activo de cartões FSRS v4.5 será activado na próxima fase (F2) directamente sobre os PDFs que já importares hoje na Smart Library. Os teus parâmetros acima ficam sincronizados nas Configurações.',
                  en: 'The active FSRS v4.5 flashcard scheduler launches in Phase F2 directly over the PDFs you import today in Smart Library. Your settings above stay synced in Settings.',
                  fr: 'Le planificateur actif de fiches FSRS v4.5 sera activé en Phase F2 directement sur vos PDF importés dans la Smart Library. Vos paramètres ci-dessus restent synchronisés.',
                })}
              </p>
            </section>
          </div>
        </div>
      )}

      {/* STEP 4: SOBERANIA & CHAVES */}
      {step === 4 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Summary + Sovereign Security Roadmap */}
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Resumo da Tua Calibração Autodidata',
                  en: 'Your Self-Learner Calibration Summary',
                  fr: 'Résumé de votre calibration autodidacte',
                })}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Arquétipo & Postura',
                      en: 'Archetype & Posture',
                      fr: 'Archétype & Posture',
                    })}
                  </p>
                  <p className="mt-1 text-sm font-bold text-[var(--color-text-primary)]">
                    {archetype === 'polymath'
                      ? L({
                          pt: 'Polímata Transdisciplinar',
                          en: 'Cross-Disciplinary Polymath',
                          fr: 'Polymathe transdisciplinaire',
                        })
                      : archetype === 'deep_diver'
                        ? L({
                            pt: 'Deep Diver Monotemático',
                            en: 'Single-Topic Deep Diver',
                            fr: 'Deep Diver monothématique',
                          })
                        : L({
                            pt: 'Pragmático / Projectos',
                            en: 'Pragmatic / Projects',
                            fr: 'Pragmatique / Projets',
                          })}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    {L({ pt: 'Tutor Kudu:', en: 'Tutor Kudu:', fr: 'Tuteur Kudu :' })}{' '}
                    {tutorPosture === 'proactive'
                      ? L({ pt: 'Proactivo (Nível 3)', en: 'Proactive (Level 3)', fr: 'Proactif (Niveau 3)' })
                      : tutorPosture === 'passive'
                        ? L({ pt: 'Passivo (Nível 1)', en: 'Passive (Level 1)', fr: 'Passif (Niveau 1)' })
                        : L({
                            pt: 'Equilibrado (Nível 2)',
                            en: 'Balanced (Level 2)',
                            fr: 'Équilibré (Niveau 2)',
                          })}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Retenção & Horário',
                      en: 'Retention & Window',
                      fr: 'Rétention & Créneau',
                    })}
                  </p>
                  <p className="mt-1 font-mono text-sm font-bold text-[var(--color-action-primary)] tabular-nums">
                    {fsrsRetention}% · {selectedWindow.start}–{selectedWindow.end}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    {weeklyRhythm === 'immersion'
                      ? L({
                          pt: 'Ritmo Imersão (15h+)',
                          en: 'Immersion Rhythm (15h+)',
                          fr: 'Rythme Immersion (15h+)',
                        })
                      : weeklyRhythm === 'moderate'
                        ? L({
                            pt: 'Ritmo Moderado (6–10h)',
                            en: 'Moderate Rhythm (6–10h)',
                            fr: 'Rythme Modéré (6–10h)',
                          })
                        : L({
                            pt: 'Ritmo Fluido (3–5h)',
                            en: 'Fluid Rhythm (3–5h)',
                            fr: 'Rythme Fluide (3–5h)',
                          })}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Áreas Seleccionadas',
                      en: 'Selected Domains',
                      fr: 'Domaines sélectionnés',
                    })}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-[var(--color-text-primary)]">
                    {focusDomains.join(' · ')}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Smart Library Activa',
                      en: 'Active Smart Library',
                      fr: 'Smart Library active',
                    })}
                  </p>
                  <p className="mt-1 font-mono text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                    {formatNumber(documents.length, locale)}{' '}
                    {documents.length === 1
                      ? L({
                          pt: 'documento carregado',
                          en: 'document uploaded',
                          fr: 'document importé',
                        })
                      : L({
                          pt: 'documentos carregados',
                          en: 'documents uploaded',
                          fr: 'documents importés',
                        })}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'PDF e TXT disponíveis imediatamente após entrar.',
                      en: 'PDF and TXT available immediately upon entry.',
                      fr: "PDF et TXT disponibles immédiatement dès l'entrée.",
                    })}
                  </p>
                </div>
              </div>
            </section>

            {/* Sovereign Credential / Passkey Card */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                      {L({
                        pt: 'Soberania de Dados e Credenciais',
                        en: 'Data Sovereignty & Credentials',
                        fr: 'Souveraineté des données et identifiants',
                      })}
                    </h2>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {L({
                        pt: 'Controlo de acesso e portabilidade da conta',
                        en: 'Access control and account portability',
                        fr: "Contrôle d'accès et portabilité du compte",
                      })}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-status-success)]">
                    <Lock className="h-3.5 w-3.5" />
                    <span>
                      {L({
                        pt: 'Activo Agora (Core F1)',
                        en: 'Active Now (Core F1)',
                        fr: 'Actif maintenant (Core F1)',
                      })}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Sessão protegida em memória, palavras-passe cifradas com scrypt, isolamento privado por conta e exportação JSON disponível nas Configurações.',
                      en: 'Protected session, scrypt-encrypted passwords, strict per-account isolation, and JSON export available in Settings.',
                      fr: 'Session protégée, mots de passe chiffrés via scrypt, isolation privée par compte et export JSON disponible dans les Paramètres.',
                    })}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold text-[var(--color-text-primary)]">
                    <span>
                      {L({
                        pt: 'Passkeys FIDO2 & Chave Local',
                        en: 'FIDO2 Passkeys & Local Key',
                        fr: 'Passkeys FIDO2 & Clé locale',
                      })}
                    </span>
                    <span className="font-mono text-[10px] font-medium text-[var(--color-text-muted)]">
                      {L({ pt: 'Fase F2/F3', en: 'Phase F2/F3', fr: 'Phase F2/F3' })}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Autenticação biométrica WebAuthn e assinatura criptográfica local de portfólio serão integradas progressivamente nas próximas fases.',
                      en: 'WebAuthn biometric sign-in and local cryptographic portfolio signing will roll out progressively in upcoming phases.',
                      fr: "L'authentification biométrique WebAuthn et la signature cryptographique locale du portfolio seront intégrées progressivement.",
                    })}
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Right 5 cols: Baseline Heptagon + Ready CTA card */}
          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Linha de Base Inicial (Pré-Avaliação)',
                    en: 'Initial Baseline (Pre-Assessment)',
                    fr: 'Ligne de base initiale (Pré-évaluation)',
                  })}
                </h2>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  {L({ pt: 'Ponto de partida', en: 'Starting point', fr: 'Point de départ' })}
                </span>
              </div>
              <div className="flex flex-col items-center rounded-xl bg-[var(--color-bg-subtle)] p-4">
                <svg
                  viewBox="0 0 220 190"
                  className="w-full max-w-[190px] h-auto"
                  aria-label={L({
                    pt: 'Linha de base do heptágono cognitivo',
                    en: 'Cognitive heptagon baseline',
                    fr: "Ligne de base de l'heptagone cognitif",
                  })}
                >
                  {[100, 68, 38].map((ring) => (
                    <polygon
                      key={ring}
                      points={buildBaselineHeptagon(
                        [ring, ring, ring, ring, ring, ring, ring],
                        110,
                        95,
                        70,
                      )}
                      fill="none"
                      stroke="var(--color-border-strong)"
                      strokeWidth="0.9"
                      strokeOpacity="0.5"
                    />
                  ))}
                  <polygon
                    points={buildBaselineHeptagon(
                      [
                        documents.length > 0 ? 55 : 28,
                        42,
                        goal30Days.trim() ? 58 : 30,
                        Math.min(70, 25 + focusDomains.length * 8),
                        48,
                        35,
                        40,
                      ],
                      110,
                      95,
                      70,
                    )}
                    fill="var(--color-accent-cyan-soft)"
                    fillOpacity="0.22"
                    stroke="var(--color-action-primary)"
                    strokeWidth="2"
                  />
                </svg>
                <p className="mt-1 text-center text-[11px] text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'A evolução completa por competência será calculada a partir das tuas leituras e revisões reais.',
                    en: 'Full competency progress will be calculated from your real reading and review sessions.',
                    fr: 'La progression complète par compétence sera calculée à partir de vos lectures et révisions réelles.',
                  })}
                </p>
              </div>
            </section>

            <section className="rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7DD3FC]">
                <BookOpen className="h-4 w-4" />
                <span>
                  {L({
                    pt: 'Espaço Pronto a Utilizar',
                    en: 'Workspace Ready to Go',
                    fr: 'Espace prêt à utiliser',
                  })}
                </span>
              </div>
              <h3 className="text-base font-bold text-white">
                {L({
                  pt: 'Tudo pronto para iniciar a tua jornada na Kudula',
                  en: 'Everything is ready to begin your Kudula journey',
                  fr: 'Tout est prêt pour démarrer votre parcours sur Kudula',
                })}
              </h3>
              <p className="text-xs leading-relaxed text-slate-300">
                {L({
                  pt: 'Ao concluir, entras directamente no Cockpit Principal com o teu perfil, preferências de retenção e documentos já sincronizados.',
                  en: 'Once finished, you enter the Main Cockpit with your profile, retention targets, and documents already synced.',
                  fr: 'Une fois terminé, vous accédez directement au Cockpit principal avec votre profil, vos préférences et vos documents synchronisés.',
                })}
              </p>
            </section>
          </div>
        </div>
      )}

      {/* STEP 5: KUDULA USER INTELLIGENCE (KUI) */}
      {step === 5 && (
        <KuiOnboardingStep
          profileType="autodidact"
          saving={saving}
          onBack={() => void persistAndMove(4)}
          onFinish={handleComplete}
          finishLabel={L({
            pt: 'Concluir Onboarding & Entrar no Cockpit',
            en: 'Finish Onboarding & Enter Cockpit',
            fr: "Terminer l'intégration & Accéder au Cockpit",
          })}
        />
      )}
    </OnboardingShell>
  );
}
