import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Check,
  CheckCircle2,
  Compass,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getReadableApiError, kudulaApi } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  AccountProfileType,
  KuiAssessmentKind,
  KuiLearningFormatPreference,
  KuiPreferredDepth,
  KuiPreferredPace,
  OnboardingKuiSnapshot,
} from '@/src/types/contracts';

interface KuiOnboardingStepProps {
  profileType: AccountProfileType;
  saving?: boolean;
  onBack: () => void;
  onFinish: (kuiPrefs?: OnboardingKuiSnapshot) => Promise<void> | void;
  finishLabel?: string;
}

export function KuiOnboardingStep({
  profileType,
  saving = false,
  onBack,
  onFinish,
  finishLabel,
}: KuiOnboardingStepProps) {
  const { user, locale, kuiOverview, setKuiOverview, refreshKuiProfile, pushToast } = useApp();

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const ratingOptions = [
    { value: 1, label: L({ pt: 'Pouco', en: 'Rarely', fr: 'Peu' }) },
    { value: 2, label: L({ pt: 'Às vezes', en: 'Sometimes', fr: 'Parfois' }) },
    { value: 3, label: L({ pt: 'Muito', en: 'Often', fr: 'Beaucoup' }) },
  ];

  const depthOptions: Array<{ id: KuiPreferredDepth; label: string; shortLabel: string; hint: string }> = [
    {
      id: 'concise',
      label: L({ pt: 'Directo ao ponto', en: 'Concise', fr: 'Concis' }),
      shortLabel: L({ pt: 'Directo', en: 'Concise', fr: 'Concis' }),
      hint: L({
        pt: 'Sínteses ágeis e objectivas',
        en: 'Fast, to-the-point summaries',
        fr: 'Synthèses rapides et ciblées',
      }),
    },
    {
      id: 'balanced',
      label: L({ pt: 'Equilibrado', en: 'Balanced', fr: 'Équilibré' }),
      shortLabel: L({ pt: 'Equilibrado', en: 'Balanced', fr: 'Équilibré' }),
      hint: L({
        pt: 'Clareza + contexto prático',
        en: 'Clarity + practical context',
        fr: 'Clarté + contexte pratique',
      }),
    },
    {
      id: 'deep',
      label: L({ pt: 'Aprofundado', en: 'In-Depth', fr: 'Approfondi' }),
      shortLabel: L({ pt: 'Aprofundado', en: 'Deep', fr: 'Approfondi' }),
      hint: L({
        pt: 'Rigor e detalhes completos',
        en: 'Full rigor and thorough detail',
        fr: 'Rigueur et détails complets',
      }),
    },
  ];

  const paceOptions: Array<{ id: KuiPreferredPace; label: string; hint: string }> = [
    {
      id: 'guided',
      label: L({ pt: 'Guiado', en: 'Guided', fr: 'Guidé' }),
      hint: L({
        pt: 'Passo a passo sem pressa',
        en: 'Step-by-step without rushing',
        fr: 'Étape par étape sans précipitation',
      }),
    },
    {
      id: 'steady',
      label: L({ pt: 'Constante', en: 'Steady', fr: 'Constant' }),
      hint: L({
        pt: 'Progressão equilibrada',
        en: 'Balanced progression',
        fr: 'Progression équilibrée',
      }),
    },
    {
      id: 'accelerated',
      label: L({ pt: 'Acelerado', en: 'Fast', fr: 'Accéléré' }),
      hint: L({
        pt: 'Ritmo rápido orientado a metas',
        en: 'Fast goal-driven pace',
        fr: 'Rythme rapide axé sur les objectifs',
      }),
    },
  ];

  const profileCopy: Record<
    AccountProfileType,
    { badge: string; title: string; subtitle: string; focusLabel: string }
  > = {
    general_education: {
      badge: L({
        pt: 'Perfil de Aprendizagem · Ensino Geral',
        en: 'Learning Profile · General Education',
        fr: "Profil d'apprentissage · Enseignement général",
      }),
      title: L({
        pt: 'Como aprendes mais depressa e com menos esforço?',
        en: 'How do you learn fastest and most easily?',
        fr: 'Comment apprenez-vous le plus vite et avec moins d’effort ?',
      }),
      subtitle: L({
        pt: 'Escolhe até 3 formas favoritas de estudar. Em poucos segundos, o Tutor Kudu adapta explicações, exemplos e o Kudu Voice ao teu estilo.',
        en: 'Pick up to 3 favorite ways to study. In seconds, Tutor Kudu adapts explanations, examples, and Kudu Voice to your style.',
        fr: 'Choisissez jusqu’à 3 façons préférées d’étudier. En quelques secondes, le Tuteur Kudu adapte ses explications et Kudu Voice à votre style.',
      }),
      focusLabel: L({
        pt: 'Exploração educativa opcional — sem notas, sem rótulos fixos.',
        en: 'Optional educational exploration — no grades, no fixed labels.',
        fr: 'Exploration éducative optionnelle — sans notes ni étiquettes figées.',
      }),
    },
    university: {
      badge: L({
        pt: 'Perfil de Aprendizagem · Ensino Superior',
        en: 'Learning Profile · Higher Education',
        fr: "Profil d'apprentissage · Enseignement supérieur",
      }),
      title: L({
        pt: 'Calibra como o Tutor Kudu te explica e sintetiza',
        en: 'Calibrate how Tutor Kudu explains and synthesizes',
        fr: 'Calibrez comment le Tuteur Kudu explique et synthétise',
      }),
      subtitle: L({
        pt: 'Define o teu estilo preferido para transformar textos académicos, aulas e investigações em compreensão real.',
        en: 'Set your preferred style to turn academic texts, lectures, and research into real understanding.',
        fr: 'Définissez votre style préféré pour transformer cours, lectures et recherches en maîtrise concrète.',
      }),
      focusLabel: L({
        pt: 'Exploração opcional (~40s) — podes concluir agora ou no Dashboard.',
        en: 'Optional exploration (~40s) — finish now or later on your Dashboard.',
        fr: 'Exploration optionnelle (~40s) — à compléter maintenant ou sur le Tableau de bord.',
      }),
    },
    professional: {
      badge: L({
        pt: 'Perfil de Aprendizagem · Profissional & Executivo',
        en: 'Learning Profile · Professional & Executive',
        fr: "Profil d'apprentissage · Professionnel & Cadre",
      }),
      title: L({
        pt: 'Ajusta a inteligência da Kudula ao teu estilo de decisão',
        en: 'Tailor Kudula intelligence to your decision-making style',
        fr: "Ajustez l'intelligence Kudula à votre style de décision",
      }),
      subtitle: L({
        pt: 'Em 15 segundos, explora o teu perfil cognitivo e interesses, personaliza a profundidade, formato de síntese e exemplos para o teu dia-a-dia profissional.',
        en: 'In 15 seconds, explore your cognitive profile and interests, customizing depth, synthesis format, and real-world business examples.',
        fr: 'En 15 secondes, explorez votre profil cognitif et personnalisez la profondeur, les synthèses et les exemples pour votre quotidien professionnel.',
      }),
      focusLabel: L({
        pt: 'Módulos exploratórios opcionais — sempre sob teu controlo nas Definições.',
        en: 'Optional exploratory modules — always under your control in Settings.',
        fr: 'Modules exploratoires optionnels — toujours modifiables dans les Paramètres.',
      }),
    },
    autodidact: {
      badge: L({
        pt: 'Perfil de Aprendizagem · Autodidata',
        en: 'Learning Profile · Self-Learner',
        fr: "Profil d'apprentissage · Autodidacte",
      }),
      title: L({
        pt: 'Afina o teu ecossistema cognitivo pessoal',
        en: 'Fine-tune your personal cognitive ecosystem',
        fr: 'Affinez votre écosystème cognitif personnel',
      }),
      subtitle: L({
        pt: 'Indica como gostas de explorar novos domínios e opcionalmente descobre pistas das tuas afinidades naturais.',
        en: 'Tell us how you like exploring new domains and optionally uncover clues about your natural affinities.',
        fr: 'Indiquez comment vous aimez explorer de nouveaux domaines et découvrez en option vos affinités naturelles.',
      }),
      focusLabel: L({
        pt: 'Exploração evolutiva — nunca limita os teus caminhos de estudo.',
        en: 'Evolving exploration — never limits your learning paths.',
        fr: "Exploration évolutive — ne limite jamais vos parcours d'étude.",
      }),
    },
  };

  const resolvedFinishLabel =
    finishLabel ??
    L({
      pt: 'Concluir e entrar no meu espaço',
      en: 'Finish and enter my workspace',
      fr: 'Terminer et accéder à mon espace',
    });

  const persistedKui = user?.onboardingData?.kuiPreferences ?? user?.onboarding?.kuiPreferences;
  const [selectedFormats, setSelectedFormats] = useState<KuiLearningFormatPreference[]>(
    persistedKui?.preferredFormats && persistedKui.preferredFormats.length > 0
      ? persistedKui.preferredFormats
      : ['step_by_step', 'practical_examples'],
  );
  const [preferredDepth, setPreferredDepth] = useState<KuiPreferredDepth>(
    persistedKui?.preferredDepth ?? 'balanced',
  );
  const [preferredPace, setPreferredPace] = useState<KuiPreferredPace>(
    persistedKui?.preferredPace ?? 'steady',
  );

  const [activeExplorer, setActiveExplorer] = useState<KuiAssessmentKind | null>(null);
  const [miAnswers, setMiAnswers] = useState<Record<string, number>>({});
  const [riasecAnswers, setRiasecAnswers] = useState<Record<string, number>>({});
  const [savingKui, setSavingKui] = useState(false);
  const [savingAssessment, setSavingAssessment] = useState(false);

  useEffect(() => {
    void refreshKuiProfile();
  }, [locale, refreshKuiProfile]);

  useEffect(() => {
    if (!kuiOverview) return;
    const prefs = kuiOverview.profile.declared.preferences;
    if (prefs.preferredFormats.length > 0) {
      setSelectedFormats(prefs.preferredFormats);
    }
    setPreferredDepth(prefs.preferredDepth);
    setPreferredPace(prefs.preferredPace);

    const existingMi = kuiOverview.profile.declared.multipleIntelligences;
    if (existingMi?.answers) setMiAnswers(existingMi.answers);
    const existingRiasec = kuiOverview.profile.declared.riasec;
    if (existingRiasec?.answers) setRiasecAnswers(existingRiasec.answers);
  }, [kuiOverview]);

  const fallbackFormats = [
    {
      id: 'practical_examples' as const,
      label: L({ pt: 'Exemplos Práticos', en: 'Practical Examples', fr: 'Exemples pratiques' }),
      shortDesc: L({
        pt: 'Casos reais e analogias',
        en: 'Real cases and analogies',
        fr: 'Cas concrets et analogies',
      }),
    },
    {
      id: 'step_by_step' as const,
      label: L({ pt: 'Passo a Passo', en: 'Step by Step', fr: 'Étape par étape' }),
      shortDesc: L({
        pt: 'Explicações sequenciais',
        en: 'Sequential explanations',
        fr: 'Explications séquentielles',
      }),
    },
    {
      id: 'visual_diagrams' as const,
      label: L({ pt: 'Mapas & Diagramas', en: 'Maps & Diagrams', fr: 'Cartes & Schémas' }),
      shortDesc: L({
        pt: 'Esquemas e ligações visuais',
        en: 'Visual schemas and connections',
        fr: 'Schémas et liens visuels',
      }),
    },
    {
      id: 'ai_conversation' as const,
      label: L({ pt: 'Conversa com o Tutor', en: 'Tutor Dialogue', fr: 'Dialogue avec le Tuteur' }),
      shortDesc: L({
        pt: 'Diálogo interactivo',
        en: 'Interactive Q&A dialogue',
        fr: 'Dialogue interactif',
      }),
    },
    {
      id: 'audio_voice' as const,
      label: L({ pt: 'Áudio & Voz', en: 'Audio & Voice', fr: 'Audio & Voix' }),
      shortDesc: L({
        pt: 'Modo Ouvir e Kudu Voice',
        en: 'Listen Mode and Kudu Voice',
        fr: 'Mode Écoute et Kudu Voice',
      }),
    },
    {
      id: 'interactive_exercises' as const,
      label: L({ pt: 'Exercícios Práticos', en: 'Practice Exercises', fr: 'Exercices pratiques' }),
      shortDesc: L({
        pt: 'Resolver e praticar',
        en: 'Solve and practice',
        fr: 'Résoudre et pratiquer',
      }),
    },
    {
      id: 'text' as const,
      label: L({ pt: 'Leitura Estruturada', en: 'Structured Reading', fr: 'Lecture structurée' }),
      shortDesc: L({
        pt: 'Textos claros e rigorosos',
        en: 'Clear, rigorous text',
        fr: 'Textes clairs et rigoureux',
      }),
    },
    {
      id: 'projects' as const,
      label: L({ pt: 'Projectos Aplicados', en: 'Applied Projects', fr: 'Projets appliqués' }),
      shortDesc: L({
        pt: 'Construir soluções reais',
        en: 'Build real-world solutions',
        fr: 'Construire des solutions concrètes',
      }),
    },
  ];

  const formatsCatalog = kuiOverview?.catalog.learningFormats ?? [];
  const assessmentsCatalog = kuiOverview?.catalog.assessments;
  const miRecord = kuiOverview?.profile.declared.multipleIntelligences ?? null;
  const riasecRecord = kuiOverview?.profile.declared.riasec ?? null;
  const copy = profileCopy[profileType];

  const toggleFormat = (id: KuiLearningFormatPreference) => {
    setSelectedFormats((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const liveCalibrationPreview = useMemo(() => {
    const sourceFormats = formatsCatalog.length > 0 ? formatsCatalog : fallbackFormats;
    const selectedItems = sourceFormats.filter((f) => selectedFormats.includes(f.id));
    const labels = selectedItems.map((f) => f.label);
    const bullets: string[] = [];

    if (labels.length > 0) {
      bullets.push(
        pickLocale(locale, {
          pt: `Explicações priorizam ${labels.slice(0, 3).join(' + ')}.`,
          en: `Explanations prioritize ${labels.slice(0, 3).join(' + ')}.`,
          fr: `Les explications privilégient ${labels.slice(0, 3).join(' + ')}.`,
        }),
      );
    }
    const depthText = depthOptions.find((d) => d.id === preferredDepth)?.hint;
    const paceText = paceOptions.find((p) => p.id === preferredPace)?.hint;
    if (depthText && paceText) {
      bullets.push(
        pickLocale(locale, {
          pt: `${depthText}, num ritmo de ${paceText.toLowerCase()}.`,
          en: `${depthText}, at a ${paceText.toLowerCase()} pace.`,
          fr: `${depthText}, sur un rythme : ${paceText.toLowerCase()}.`,
        }),
      );
    }
    if (miRecord && miRecord.topDimensions.length > 0) {
      bullets.push(
        pickLocale(locale, {
          pt: `Afinidade exploratória: ${miRecord.topDimensions.slice(0, 2).map((d) => d.label).join(' & ')}.`,
          en: `Exploratory affinity: ${miRecord.topDimensions.slice(0, 2).map((d) => d.label).join(' & ')}.`,
          fr: `Affinité exploratoire : ${miRecord.topDimensions.slice(0, 2).map((d) => d.label).join(' & ')}.`,
        }),
      );
    }
    if (riasecRecord?.riasecCode) {
      bullets.push(
        pickLocale(locale, {
          pt: `Interesses exploratórios ${riasecRecord.riasecCode} enriquecem os exemplos.`,
          en: `Exploratory interests ${riasecRecord.riasecCode} enrich your examples.`,
          fr: `Les intérêts exploratoires ${riasecRecord.riasecCode} enrichissent vos exemples.`,
        }),
      );
    }

    return {
      headline:
        riasecRecord?.riasecCode && miRecord
          ? `${miRecord.topDimensions[0]?.label ?? 'Multimodal'} · ${pickLocale(locale, {
              pt: 'Interesses',
              en: 'Interests',
              fr: 'Intérêts',
            })} ${riasecRecord.riasecCode}`
          : labels[0]
            ? pickLocale(locale, {
                pt: `Calibrado para ${labels.slice(0, 2).join(' + ')}`,
                en: `Calibrated for ${labels.slice(0, 2).join(' + ')}`,
                fr: `Calibré pour ${labels.slice(0, 2).join(' + ')}`,
              })
            : pickLocale(locale, {
                pt: 'Tutor Kudu pronto a adaptar-se a ti',
                en: 'Tutor Kudu ready to adapt to you',
                fr: "Le Tuteur Kudu est prêt à s'adapter à vous",
              }),
      bullets,
    };
  }, [formatsCatalog, selectedFormats, preferredDepth, preferredPace, miRecord, riasecRecord, locale]);

  const handleSaveAssessment = async (kind: KuiAssessmentKind) => {
    const def = assessmentsCatalog?.[kind];
    if (!def) return;
    const rawAnswers = kind === 'multiple_intelligences' ? miAnswers : riasecAnswers;
    const completeAnswers: Record<string, number> = {};
    for (const item of def.items) {
      completeAnswers[item.id] = rawAnswers[item.id] ?? 2;
    }

    setSavingAssessment(true);
    try {
      const res = await kudulaApi.submitKuiAssessment({ kind, answers: completeAnswers });
      setKuiOverview(res.data);
      setActiveExplorer(null);
      pushToast({
        tone: 'success',
        title:
          kind === 'riasec'
            ? L({
                pt: `Interesses ${res.data.profile.declared.riasec?.riasecCode ?? ''} registados`,
                en: `Interests ${res.data.profile.declared.riasec?.riasecCode ?? ''} recorded`,
                fr: `Intérêts ${res.data.profile.declared.riasec?.riasecCode ?? ''} enregistrés`,
              })
            : L({
                pt: 'Afinidades de aprendizagem registadas',
                en: 'Learning affinities recorded',
                fr: "Affinités d'apprentissage enregistrées",
              }),
        description: L({
          pt: 'O teu insight imediato e o Tutor Kudu foram actualizados.',
          en: 'Your immediate insight and Tutor Kudu have been updated.',
          fr: 'Votre analyse immédiate et le Tuteur Kudu ont été mis à jour.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Não foi possível guardar a exploração',
          en: 'Could not save exploration',
          fr: "Impossible d'enregistrer l'exploration",
        }),
        description: getReadableApiError(
          err,
          L({
            pt: 'Tente novamente em instantes.',
            en: 'Please try again in a moment.',
            fr: 'Veuillez réessayer dans un instant.',
          }),
        ),
      });
    } finally {
      setSavingAssessment(false);
    }
  };

  const handleCompleteAndProceed = async () => {
    setSavingKui(true);
    try {
      const kuiSnapshot: OnboardingKuiSnapshot = {
        preferredFormats: selectedFormats,
        preferredDepth,
        preferredPace,
      };
      const res = await kudulaApi.updateKuiPreferences({
        preferredFormats: selectedFormats,
        preferredDepth,
        preferredPace,
        origin: 'onboarding',
      });
      setKuiOverview(res.data);
      await onFinish(kuiSnapshot);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao guardar preferências de aprendizagem',
          en: 'Error saving learning preferences',
          fr: "Erreur lors de l'enregistrement des préférences",
        }),
        description: getReadableApiError(
          err,
          L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
        ),
      });
    } finally {
      setSavingKui(false);
    }
  };

  const busy = saving || savingKui;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-action-primary)]">
            <Sparkles className="h-3.5 w-3.5" />
            {copy.badge}
          </span>
          <h2 className="mt-1.5 text-[22px] sm:text-[26px] font-bold tracking-[-0.02em] text-[var(--color-text-primary)] leading-tight">
            {copy.title}
          </h2>
          <p className="mt-1.5 text-[13.5px] text-[var(--color-text-secondary)] max-w-2xl leading-relaxed">
            {copy.subtitle}
          </p>
        </div>
        <span className="text-[11.5px] text-[var(--color-text-muted)] bg-[var(--color-bg-container)] border border-[var(--color-border-default)] rounded-lg px-2.5 py-1">
          {L({
            pt: '~15 segundos · Editável sempre',
            en: '~15 seconds · Always editable',
            fr: '~15 secondes · Toujours modifiable',
          })}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left column */}
        <div className="lg:col-span-7 space-y-5">
          {/* Block A: Learning format chips */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--color-text-primary)]">
                  {L({
                    pt: '1. Como preferes aprender?',
                    en: '1. How do you prefer to learn?',
                    fr: '1. Comment préférez-vous apprendre ?',
                  })}
                </h3>
                <p className="text-[12px] text-[var(--color-text-muted)]">
                  {L({
                    pt: `Selecciona 1 a 4 formatos favoritos (${selectedFormats.length}/4 seleccionados)`,
                    en: `Select 1 to 4 favorite formats (${selectedFormats.length}/4 selected)`,
                    fr: `Sélectionnez 1 à 4 formats préférés (${selectedFormats.length}/4 sélectionnés)`,
                  })}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(formatsCatalog.length > 0 ? formatsCatalog.slice(0, 8) : fallbackFormats).map(
                (fmt) => {
                  const active = selectedFormats.includes(fmt.id);
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => toggleFormat(fmt.id)}
                      className={`text-left rounded-lg border px-3 py-2.5 transition-all cursor-pointer ${
                        active
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] shadow-xs'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:border-[var(--color-action-primary)]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[var(--color-text-primary)]">
                          {fmt.label}
                        </span>
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)]'
                              : 'border border-[var(--color-border-strong)]'
                          }`}
                        >
                          {active && <Check className="w-2.5 h-2.5" />}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-[var(--color-text-secondary)] leading-snug">
                        {fmt.shortDesc}
                      </p>
                    </button>
                  );
                },
              )}
            </div>

            {/* Depth & Pace compact pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--color-border-default)]">
              <div>
                <p className="text-[12px] font-semibold text-[var(--color-text-primary)] mb-1.5">
                  {L({
                    pt: 'Profundidade das respostas',
                    en: 'Answer depth',
                    fr: 'Profondeur des réponses',
                  })}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {depthOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreferredDepth(opt.id)}
                      className={`rounded-md border px-2 py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                        preferredDepth === opt.id
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                          : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[12px] font-semibold text-[var(--color-text-primary)] mb-1.5">
                  {L({
                    pt: 'Ritmo de progressão',
                    en: 'Progression pace',
                    fr: 'Rythme de progression',
                  })}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {paceOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreferredPace(opt.id)}
                      className={`rounded-md border px-2 py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                        preferredPace === opt.id
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                          : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Block B: Optional MI & RIASEC cards */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--color-text-primary)]">
                  {L({
                    pt: '2. Explorações rápidas (Opcional — faz agora ou depois no Dashboard)',
                    en: '2. Quick explorations (Optional — do now or later on your Dashboard)',
                    fr: '2. Explorations rapides (Optionnel — maintenant ou plus tard sur le Tableau de bord)',
                  })}
                </h3>
                <p className="text-[12px] text-[var(--color-text-muted)]">{copy.focusLabel}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Multiple Intelligences launcher */}
              <button
                type="button"
                onClick={() =>
                  setActiveExplorer((prev) =>
                    prev === 'multiple_intelligences' ? null : 'multiple_intelligences',
                  )
                }
                className={`text-left rounded-lg border p-3 transition-all cursor-pointer ${
                  activeExplorer === 'multiple_intelligences'
                    ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                    : miRecord
                      ? 'border-emerald-500/40 bg-emerald-500/5'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:border-[var(--color-action-primary)]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--color-text-primary)]">
                    <Brain className="w-4 h-4 text-[var(--color-action-primary)]" />
                    {L({
                      pt: 'Inteligências Múltiplas',
                      en: 'Multiple Intelligences',
                      fr: 'Intelligences multiples',
                    })}
                  </span>
                  {miRecord ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5" />{' '}
                      {L({ pt: 'Feito', en: 'Done', fr: 'Fait' })}
                    </span>
                  ) : (
                    <span className="text-[11px] text-[var(--color-text-muted)]">~40s</span>
                  )}
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--color-text-secondary)]">
                  {miRecord
                    ? `${L({ pt: 'Topo:', en: 'Top:', fr: 'Top :' })} ${miRecord.topDimensions
                        .slice(0, 2)
                        .map((d) => d.label)
                        .join(', ')}`
                    : L({
                        pt: 'Descobre que ângulos de explicação funcionam melhor contigo.',
                        en: 'Discover which explanation angles work best for you.',
                        fr: "Découvrez quels angles d'explication fonctionnent le mieux pour vous.",
                      })}
                </p>
              </button>

              {/* RIASEC launcher */}
              <button
                type="button"
                onClick={() =>
                  setActiveExplorer((prev) => (prev === 'riasec' ? null : 'riasec'))
                }
                className={`text-left rounded-lg border p-3 transition-all cursor-pointer ${
                  activeExplorer === 'riasec'
                    ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                    : riasecRecord
                      ? 'border-emerald-500/40 bg-emerald-500/5'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:border-[var(--color-action-primary)]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--color-text-primary)]">
                    <Compass className="w-4 h-4 text-[var(--color-action-primary)]" />
                    {L({
                      pt: 'Interesses (RIASEC)',
                      en: 'Interests (RIASEC)',
                      fr: 'Intérêts (RIASEC)',
                    })}
                  </span>
                  {riasecRecord ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {riasecRecord.riasecCode}
                    </span>
                  ) : (
                    <span className="text-[11px] text-[var(--color-text-muted)]">~30s</span>
                  )}
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--color-text-secondary)]">
                  {riasecRecord
                    ? riasecRecord.topDimensions
                        .slice(0, 2)
                        .map((d) => d.label.split(' ')[0])
                        .join(' + ')
                    : L({
                        pt: 'Mapeia as áreas que mais te entusiasmam no estudo e carreira.',
                        en: 'Map the areas that excite you most in study and career.',
                        fr: 'Cartographiez les domaines qui vous passionnent le plus.',
                      })}
                </p>
              </button>
            </div>

            {/* Inline ultra-fast accordion */}
            {activeExplorer && assessmentsCatalog?.[activeExplorer] && (
              <div className="mt-3 rounded-lg border border-[var(--color-action-primary)]/30 bg-[var(--color-bg-subtle)] p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--color-text-primary)]">
                      {assessmentsCatalog[activeExplorer].title}
                    </p>
                    <p className="text-[11.5px] text-[var(--color-text-secondary)]">
                      {assessmentsCatalog[activeExplorer].subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveExplorer(null)}
                    className="text-[11.5px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                  >
                    {L({ pt: 'Fechar', en: 'Close', fr: 'Fermer' })}
                  </button>
                </div>

                <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                  {assessmentsCatalog[activeExplorer].items.map((item) => {
                    const currentMap =
                      activeExplorer === 'multiple_intelligences' ? miAnswers : riasecAnswers;
                    const value = currentMap[item.id] ?? 2;
                    return (
                      <div
                        key={item.id}
                        className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-medium text-[var(--color-text-primary)] leading-snug">
                            {item.prompt}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-muted)]">
                            {item.exampleHint}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {ratingOptions.map((opt) => {
                            const selected = value === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                  if (activeExplorer === 'multiple_intelligences') {
                                    setMiAnswers((prev) => ({ ...prev, [item.id]: opt.value }));
                                  } else {
                                    setRiasecAnswers((prev) => ({ ...prev, [item.id]: opt.value }));
                                  }
                                }}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)] text-[var(--color-action-text)]'
                                    : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-container)]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border-default)]">
                  <p className="text-[11px] text-[var(--color-text-muted)] max-w-md">
                    {assessmentsCatalog[activeExplorer].exploratoryDisclaimer}
                  </p>
                  <button
                    type="button"
                    disabled={savingAssessment}
                    onClick={() => handleSaveAssessment(activeExplorer)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] text-[var(--color-action-text)] px-3.5 py-2 text-[12.5px] font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {savingAssessment ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {L({
                      pt: 'Ver o meu insight agora',
                      en: 'View my insight now',
                      fr: 'Voir mon analyse maintenant',
                    })}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Immediate Personal Insight Card */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-[var(--color-action-primary)]/30 bg-[var(--color-bg-surface)] p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 text-[var(--color-action-primary)]">
              <Sparkles className="w-4 h-4" />
              <span className="text-[11.5px] font-semibold uppercase tracking-[0.06em]">
                {L({
                  pt: 'Insight Imediato · Tutor Kudu',
                  en: 'Immediate Insight · Tutor Kudu',
                  fr: 'Analyse immédiate · Tuteur Kudu',
                })}
              </span>
            </div>

            <div>
              <h3 className="text-[17px] font-bold text-[var(--color-text-primary)] leading-snug">
                {liveCalibrationPreview.headline}
              </h3>
              <p className="mt-1.5 text-[12.5px] text-[var(--color-text-secondary)] leading-relaxed">
                {kuiOverview?.profile.immediateInsight.summary ??
                  L({
                    pt: 'A cada ajuste, o Tutor Kudu e o Kudu Voice calibram o estilo, os exemplos e a profundidade das explicações para te ajudar a aprender melhor.',
                    en: 'With every adjustment, Tutor Kudu and Kudu Voice calibrate explanation style, examples, and depth to help you learn faster.',
                    fr: 'À chaque réglage, le Tuteur Kudu et Kudu Voice calibrent le style, les exemples et la profondeur des explications pour optimiser votre apprentissage.',
                  })}
              </p>
            </div>

            <div className="space-y-2 pt-1">
              {liveCalibrationPreview.bullets.map((bullet, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 rounded-lg bg-[var(--color-bg-subtle)] border border-[var(--color-border-default)] px-3 py-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-[var(--color-action-primary)] shrink-0 mt-0.5" />
                  <span className="text-[12.5px] text-[var(--color-text-primary)] leading-snug">
                    {bullet}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-lg bg-[var(--color-bg-container)]/70 border border-[var(--color-border-default)] px-3 py-2.5 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <p className="text-[11.5px] text-[var(--color-text-secondary)] leading-relaxed">
                <strong className="text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Privacidade & Transparência:',
                    en: 'Privacy & Transparency:',
                    fr: 'Confidentialité & Transparence :',
                  })}
                </strong>{' '}
                {L({
                  pt: 'O teu perfil evolui consigo, nunca te rotula e podes editar ou limpar dados comportamentais a qualquer momento nas Definições.',
                  en: 'Your profile evolves with you, never labels you, and you can edit or clear behavioral data anytime in Settings.',
                  fr: 'Votre profil évolue avec vous, ne vous enferme jamais et vous pouvez modifier ou effacer vos données comportementales à tout moment dans les Paramètres.',
                })}
              </p>
            </div>
          </div>

          {/* Action footer */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={onBack}
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-2.5 text-[13px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              {L({ pt: 'Voltar', en: 'Back', fr: 'Retour' })}
            </button>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {(!miRecord || !riasecRecord) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCompleteAndProceed}
                  className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-[12.5px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  {L({
                    pt: 'Explorar depois no Dashboard',
                    en: 'Explore later on Dashboard',
                    fr: 'Explorer plus tard',
                  })}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleCompleteAndProceed}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-action-primary)] text-[var(--color-action-text)] px-5 py-2.5 text-[13.5px] font-semibold hover:opacity-95 disabled:opacity-60 shadow-xs cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {resolvedFinishLabel}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
