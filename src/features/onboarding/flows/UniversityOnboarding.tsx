import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  GraduationCap,
  Plus,
  Sparkles,
} from 'lucide-react';
import { KudulaApiError } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  OnboardingKuiSnapshot,
  StudyWindowPreset,
  TutorPosture,
} from '@/src/types/contracts';
import { KuiOnboardingStep } from '@/src/features/kui/KuiOnboardingStep';
import { OnboardingFileUploader } from '../components/OnboardingFileUploader';
import { OnboardingShell, type OnboardingStepDescriptor } from '../components/OnboardingShell';

export function UniversityOnboarding() {
  const {
    locale,
    user,
    documents,
    updateOnboarding,
    onboardingInitialStep,
    navigate,
    pushToast,
  } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const initial = user?.onboardingData ?? user?.onboarding;
  const isReconfiguring = Boolean(
    user?.onboardingCompleted || user?.onboarding?.status === 'completed',
  );

  const universitySteps = useMemo<OnboardingStepDescriptor[]>(
    () => [
      {
        step: 1,
        title: L({ pt: 'Calibração Académica', en: 'Academic Calibration', fr: 'Calibration Académique' }),
        subtitle: L({ pt: 'Curso, tutor e corpus', en: 'Program, tutor & corpus', fr: 'Cursus, tuteur et corpus' }),
      },
      {
        step: 2,
        title: L({ pt: 'Perfil de Aprendizagem', en: 'Learning Profile', fr: "Profil d'Apprentissage" }),
        subtitle: L({ pt: 'Estilo & afinidades (~15s)', en: 'Style & affinities (~15s)', fr: 'Style & affinités (~15s)' }),
      },
    ],
    [locale],
  );

  const semesters = useMemo(
    () => [
      {
        value: '1.º Semestre',
        label: L({ pt: '1.º Semestre', en: '1st Semester', fr: '1er Semestre' }),
      },
      {
        value: '2.º Semestre',
        label: L({ pt: '2.º Semestre', en: '2nd Semester', fr: '2e Semestre' }),
      },
      {
        value: 'Ano Lectivo Completo',
        label: L({ pt: 'Ano Lectivo Completo', en: 'Full Academic Year', fr: 'Année Académique Complète' }),
      },
      {
        value: 'Projecto Final / Tese',
        label: L({ pt: 'Projecto Final / Tese', en: 'Capstone / Thesis', fr: 'Projet Final / Mémoire' }),
      },
    ],
    [locale],
  );

  const suggestedDisciplines = useMemo(
    () =>
      L({
        pt: [
          'Cálculo & Análise Matemática',
          'Algoritmos & Estruturas de Dados',
          'Microeconomia & Política Cambial',
          'Econometria',
          'Sistemas Operativos',
          'Direito & Ética Digital',
          'Metodologia de Investigação',
          'Física Aplicada',
        ],
        en: [
          'Calculus & Mathematical Analysis',
          'Algorithms & Data Structures',
          'Microeconomics & Monetary Policy',
          'Econometrics',
          'Operating Systems',
          'Digital Law & Ethics',
          'Research Methodology',
          'Applied Physics',
        ],
        fr: [
          'Calcul & Analyse Mathématique',
          'Algorithmes & Structures de Données',
          'Microéconomie & Politique Monétaire',
          'Économétrie',
          "Systèmes d'Exploitation",
          'Droit & Éthique Numérique',
          'Méthodologie de Recherche',
          'Physique Appliquée',
        ],
      }),
    [locale],
  );

  const tutorStyles = useMemo<
    Array<{ id: TutorPosture; title: string; levelLabel: string; desc: string }>
  >(
    () => [
      {
        id: 'proactive',
        title: L({ pt: 'Socrático Activo', en: 'Active Socratic', fr: 'Socratique Actif' }),
        levelLabel: L({
          pt: 'Nível 3 · Perguntas guiadas',
          en: 'Level 3 · Guided questions',
          fr: 'Niveau 3 · Questions guidées',
        }),
        desc: L({
          pt: 'Desafia as tuas hipóteses com perguntas antes de entregar a solução completa.',
          en: 'Challenges your hypotheses with questions before giving the full answer.',
          fr: 'Questionne vos hypothèses avant de livrer la solution complète.',
        }),
      },
      {
        id: 'balanced',
        title: L({ pt: 'Equilibrado', en: 'Balanced', fr: 'Équilibré' }),
        levelLabel: L({
          pt: 'Nível 2 · Explicação + prática',
          en: 'Level 2 · Explanation + practice',
          fr: 'Niveau 2 · Explication + pratique',
        }),
        desc: L({
          pt: 'Combina explicações claras baseadas nas tuas fontes com verificações rápidas.',
          en: 'Combines clear source-grounded explanations with quick mastery checks.',
          fr: 'Combine des explications claires ancrées dans vos sources avec des vérifications rapides.',
        }),
      },
      {
        id: 'passive',
        title: L({
          pt: 'Directo / Preparação de Exame',
          en: 'Direct / Exam Prep',
          fr: 'Direct / Préparation Examen',
        }),
        levelLabel: L({
          pt: 'Nível 1 · Síntese objectiva',
          en: 'Level 1 · Concise synthesis',
          fr: 'Niveau 1 · Synthèse directe',
        }),
        desc: L({
          pt: 'Respostas estruturadas e concisas para revisão acelerada de matéria.',
          en: 'Structured, concise responses for accelerated subject review.',
          fr: 'Réponses structurées et concises pour une révision accélérée.',
        }),
      },
    ],
    [locale],
  );

  const studyWindows = useMemo<
    Array<{ id: StudyWindowPreset; label: string; start: string; end: string }>
  >(
    () => [
      {
        id: 'morning',
        label: L({
          pt: 'Manhã (08:00–11:00)',
          en: 'Morning (08:00–11:00)',
          fr: 'Matin (08h00–11h00)',
        }),
        start: '08:00',
        end: '11:00',
      },
      {
        id: 'afternoon',
        label: L({
          pt: 'Tarde (14:00–17:00)',
          en: 'Afternoon (14:00–17:00)',
          fr: 'Après-midi (14h00–17h00)',
        }),
        start: '14:00',
        end: '17:00',
      },
      {
        id: 'evening',
        label: L({
          pt: 'Noite (19:30–22:00)',
          en: 'Evening (19:30–22:00)',
          fr: 'Soirée (19h30–22h00)',
        }),
        start: '19:30',
        end: '22:00',
      },
    ],
    [locale],
  );

  const [step, setStep] = useState<number>(() =>
    Math.min(
      2,
      Math.max(
        1,
        onboardingInitialStep ??
          (isReconfiguring ? 1 : (user?.onboardingStep ?? initial?.currentStep ?? 1)),
      ),
    ),
  );
  const [course, setCourse] = useState(
    initial?.universityCourse ?? user?.courseOrFocus ?? '',
  );
  const [semester, setSemester] = useState(initial?.universitySemester ?? semesters[0].value);
  const [disciplines, setDisciplines] = useState<string[]>(
    initial?.focusDomains?.length
      ? initial.focusDomains
      : [suggestedDisciplines[1], suggestedDisciplines[6]],
  );
  const [customDiscipline, setCustomDiscipline] = useState('');
  const [tutorPosture, setTutorPosture] = useState<TutorPosture>(
    initial?.tutorPosture ?? 'balanced',
  );
  const [windowPreset, setWindowPreset] = useState<StudyWindowPreset>(
    initial?.studyWindowPreset ?? 'morning',
  );
  const [saving, setSaving] = useState(false);

  const selectedWindow =
    studyWindows.find((w) => w.id === windowPreset) ?? studyWindows[0];

  const toggleDiscipline = (item: string) => {
    setDisciplines((prev) => {
      if (prev.includes(item)) {
        return prev.length > 1 ? prev.filter((d) => d !== item) : prev;
      }
      if (prev.length >= 8) return prev;
      return [...prev, item];
    });
  };

  const handleAddDiscipline = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customDiscipline.trim();
    if (!cleaned) return;
    if (!disciplines.includes(cleaned) && disciplines.length < 10) {
      setDisciplines((prev) => [...prev, cleaned]);
    }
    setCustomDiscipline('');
  };

  const buildPayload = (
    status: 'in_progress' | 'deferred' | 'completed',
    nextStep = step,
    kuiPreferences?: OnboardingKuiSnapshot,
  ) => ({
    status,
    currentStep: nextStep,
    onboardingStep: nextStep,
    onboardingCompleted: status === 'completed',
    profileType: user?.profileType ?? 'university',
    universityCourse: course.trim() || undefined,
    universitySemester: semester,
    focusDomains: disciplines,
    tutorPosture,
    studyWindowPreset: windowPreset,
    focusWindowStart: selectedWindow.start,
    focusWindowEnd: selectedWindow.end,
    ...(kuiPreferences ? { kuiPreferences } : {}),
  });

  const persistAndMove = async (targetStep: number) => {
    setSaving(true);
    try {
      await updateOnboarding(
        buildPayload(isReconfiguring ? 'completed' : 'in_progress', targetStep),
      );
      setStep(targetStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Não foi possível guardar o passo',
          en: 'Could not save this step',
          fr: "Impossible d'enregistrer cette étape",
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
      await updateOnboarding(buildPayload('deferred', step));
      navigate('home');
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Calibração guardada para mais tarde',
          en: 'Calibration saved for later',
          fr: 'Calibration enregistrée pour plus tard',
        }),
        description: L({
          pt: 'Podes concluir a tua calibração académica a qualquer momento no Dashboard.',
          en: 'You can finish your academic calibration anytime from the Dashboard.',
          fr: 'Vous pouvez terminer votre calibration académique à tout moment depuis le Tableau de Bord.',
        }),
      });
    } catch {
      navigate('home');
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async (
    destination: 'home' | 'library',
    kuiPreferences?: OnboardingKuiSnapshot,
  ) => {
    setSaving(true);
    try {
      await updateOnboarding(buildPayload('completed', 2, kuiPreferences));
      navigate(destination);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Espaço universitário calibrado',
          en: 'University workspace calibrated',
          fr: 'Espace universitaire calibré',
        }),
        description:
          destination === 'library'
            ? L({
                pt: 'As tuas cadeiras e estilo de tutoria foram guardados. Explora a Smart Library.',
                en: 'Your courses and tutoring style are saved. Explore your Smart Library.',
                fr: 'Vos matières et votre style de tutorat sont enregistrés. Explorez la Smart Library.',
              })
            : L({
                pt: 'O teu Cockpit académico está pronto com as tuas preferências activas.',
                en: 'Your academic Cockpit is ready with your active preferences.',
                fr: 'Votre Cockpit académique est prêt avec vos préférences actives.',
              }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao guardar calibração',
          en: 'Error saving calibration',
          fr: 'Erreur lors de la sauvegarde',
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

  return (
    <OnboardingShell
      variant="university"
      isReconfiguring={isReconfiguring}
      modeLabel={L({
        pt: 'Onboarding Universitário · Calibração Académica',
        en: 'University Onboarding · Academic Calibration',
        fr: 'Intégration Universitaire · Calibration Académique',
      })}
      userLine={`${user?.institution ?? L({ pt: 'Ensino Superior', en: 'Higher Education', fr: 'Enseignement Supérieur' })} · ${L({ pt: 'Estudante Universitário', en: 'University Student', fr: 'Étudiant Universitaire' })}`}
      title={
        step === 2
          ? L({
              pt: 'Calibra como o Tutor Kudu te explica e sintetiza',
              en: 'Calibrate how Tutor Kudu explains and synthesizes',
              fr: 'Calibrez comment le Tuteur Kudu vous explique et synthétise',
            })
          : L({
              pt: `Bem-vindo à Kudula, ${user?.name ?? 'Estudante'}. Vamos calibrar o teu espaço académico.`,
              en: `Welcome to Kudula, ${user?.name ?? 'Student'}. Let's calibrate your academic workspace.`,
              fr: `Bienvenue sur Kudula, ${user?.name ?? 'Étudiant'}. Calibrons votre espace académique.`,
            })
      }
      subtitle={
        step === 2
          ? L({
              pt: 'Escolhe os teus formatos favoritos em 15 segundos e, se quiseres, faz uma exploração rápida para receberes insights úteis desde o primeiro dia.',
              en: 'Pick your preferred learning formats in 15 seconds and optionally run a quick exploration for tailored day-one insights.',
              fr: 'Choisissez vos formats favoris en 15 secondes et lancez une exploration rapide pour des conseils adaptés dès le premier jour.',
            })
          : L({
              pt: 'Em três pilares rápidos organizas o teu curso, escolhes como o Tutor Kudu te acompanha e carregas o primeiro programa ou sebenta para a tua Biblioteca.',
              en: 'In three quick pillars you organize your degree, choose how Tutor Kudu guides you, and upload your first syllabus or handout to your Library.',
              fr: 'En trois piliers rapides, organisez votre cursus, choisissez la posture du Tuteur Kudu et importez votre premier support de cours.',
            })
      }
      steps={universitySteps}
      activeStep={step}
      onSelectStep={(target) => void persistAndMove(target)}
      onDefer={() => void handleDefer()}
      saving={saving}
      footerLeft={
        step === 2 ? undefined : (
          <button
            type="button"
            onClick={() => void handleDefer()}
            disabled={saving}
            className="h-10 rounded-xl px-4 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
          >
            {L({ pt: 'Configurar Mais Tarde', en: 'Set Up Later', fr: 'Configurer Plus Tard' })}
          </button>
        )
      }
      footerRight={
        step === 2 ? undefined : (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish('library')}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
              <span>
                {L({
                  pt: 'Concluir e Abrir Biblioteca',
                  en: 'Finish & Open Library',
                  fr: 'Terminer et Ouvrir la Bibliothèque',
                })}
              </span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void persistAndMove(2)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-action-primary)] px-5 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <span>
                {L({
                  pt: 'Avançar para Perfil de Aprendizagem (~15s)',
                  en: 'Continue to Learning Profile (~15s)',
                  fr: "Continuer vers le Profil d'Apprentissage (~15s)",
                })}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      }
    >
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {/* Pillar 01: Focus Profile */}
          <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[var(--color-action-primary)]">
                  {L({ pt: '01. Perfil de Foco', en: '01. Focus Profile', fr: '01. Profil de Focus' })}
                </span>
                <GraduationCap className="h-4 w-4 text-[var(--color-action-primary)]" />
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="uni-course"
                    className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1.5"
                  >
                    {L({ pt: 'Curso / Licenciatura', en: 'Degree / Major', fr: 'Cursus / Licence' })}
                  </label>
                  <input
                    id="uni-course"
                    type="text"
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                    maxLength={120}
                    placeholder={L({
                      pt: 'Ex.: Engenharia Informática · 3.º Ano',
                      en: 'e.g. Computer Engineering · Year 3',
                      fr: 'Ex. : Génie Informatique · 3e Année',
                    })}
                    className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="uni-semester"
                    className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1.5"
                  >
                    {L({
                      pt: 'Período Académico Actual',
                      en: 'Current Academic Term',
                      fr: 'Période Académique Actuelle',
                    })}
                  </label>
                  <select
                    id="uni-semester"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    {semesters.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    {L({ pt: 'Cadeiras prioritárias', en: 'Priority courses', fr: 'Matières prioritaires' })}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                    {disciplines.length} {L({ pt: 'activas', en: 'active', fr: 'actives' })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(new Set([...suggestedDisciplines, ...disciplines])).map((item) => {
                    const active = disciplines.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleDiscipline(item)}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-text-primary)]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
                        }`}
                      >
                        {active && <Check className="h-3 w-3 text-[var(--color-action-primary)]" />}
                        <span>{item}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <form
              onSubmit={handleAddDiscipline}
              className="flex gap-2 pt-2 border-t border-[var(--color-border-default)]"
            >
              <input
                type="text"
                value={customDiscipline}
                onChange={(e) => setCustomDiscipline(e.target.value)}
                maxLength={60}
                placeholder={L({
                  pt: 'Adicionar outra cadeira...',
                  en: 'Add another course...',
                  fr: 'Ajouter une autre matière...',
                })}
                className="h-9 flex-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label={L({ pt: 'Adicionar cadeira', en: 'Add course', fr: 'Ajouter une matière' })}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>
          </section>

          {/* Pillar 02: Tutoring Style */}
          <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[var(--color-action-primary)]">
                  {L({
                    pt: '02. Estilo de Tutoria',
                    en: '02. Tutoring Style',
                    fr: '02. Style de Tutorat',
                  })}
                </span>
                <Sparkles className="h-4 w-4 text-[var(--color-action-primary)]" />
              </div>

              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Escolhe a abordagem do Tutor Kudu. Esta preferência é sincronizada directamente com as Configurações da tua conta.',
                  en: 'Choose Tutor Kudu’s guidance approach. This preference syncs directly with your account Settings.',
                  fr: 'Choisissez l’approche du Tuteur Kudu. Cette préférence est synchronisée directement avec vos Paramètres.',
                })}
              </p>

              <div
                className="space-y-2.5"
                role="radiogroup"
                aria-label={L({ pt: 'Estilo de tutoria', en: 'Tutoring style', fr: 'Style de tutorat' })}
              >
                {tutorStyles.map((style) => {
                  const selected = tutorPosture === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setTutorPosture(style.id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:bg-[var(--color-bg-canvas)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--color-text-primary)]">
                          {style.title}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--color-action-primary)]">
                          {style.levelLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[var(--color-text-secondary)]">
                        {style.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-[var(--color-border-default)]">
              <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Bloco Preferencial de Estudo',
                  en: 'Preferred Study Window',
                  fr: "Créneau d'Étude Préféré",
                })}
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {studyWindows.map((w) => {
                  const active = windowPreset === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWindowPreset(w.id)}
                      className={`flex h-9 items-center justify-between rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]'
                      }`}
                    >
                      <span>{w.label}</span>
                      {active && <Check className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Pillar 03: Initial Corpus */}
          <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[var(--color-action-primary)]">
                  {L({ pt: '03. Corpus Inicial', en: '03. Initial Corpus', fr: '03. Corpus Initial' })}
                </span>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  {documents.length} {L({ pt: 'fonte(s)', en: 'source(s)', fr: 'source(s)' })}
                </span>
              </div>

              <OnboardingFileUploader
                compact
                defaultDiscipline={
                  disciplines[0] ?? L({ pt: 'Académico', en: 'Academic', fr: 'Académique' })
                }
                heading={L({
                  pt: 'Carregar Plano de Cadeira ou Sebenta',
                  en: 'Upload Course Syllabus or Handout',
                  fr: 'Importer un Programme ou Polycopié',
                })}
                description={L({
                  pt: 'Importa um PDF ou TXT agora para o teres imediatamente indexado e legível na tua Smart Library.',
                  en: 'Import a PDF or TXT now to have it immediately indexed and readable in your Smart Library.',
                  fr: 'Importez un PDF ou TXT dès maintenant pour le rendre immédiatement indexé dans votre Smart Library.',
                })}
              />
            </div>

            <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
              <strong className="text-[var(--color-text-primary)]">
                {L({
                  pt: 'Evolução progressiva:',
                  en: 'Progressive evolution:',
                  fr: 'Évolution progressive :',
                })}
              </strong>{' '}
              {L({
                pt: 'ligação automática a ementas institucionais e baralhos FSRS integram-se directamente sobre os documentos que importares hoje.',
                en: 'institutional syllabus mapping and FSRS decks build directly on the documents you import today.',
                fr: 'la liaison aux programmes institutionnels et aux paquets FSRS s’appuie directement sur les documents que vous importez aujourd’hui.',
              })}
            </div>
          </section>
        </div>
      )}

      {step === 2 && (
        <KuiOnboardingStep
          profileType="university"
          saving={saving}
          onBack={() => void persistAndMove(1)}
          onFinish={(kuiPrefs) => handleFinish('home', kuiPrefs)}
          finishLabel={L({
            pt: 'Entrar no Cockpit Académico',
            en: 'Enter Academic Cockpit',
            fr: 'Entrer dans le Cockpit Académique',
          })}
        />
      )}
    </OnboardingShell>
  );
}
