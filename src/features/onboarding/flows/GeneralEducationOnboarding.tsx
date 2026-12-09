import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Check,
  Compass,
  GraduationCap,
  HelpCircle,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { KudulaApiError } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  AgeBand,
  OnboardingKuiSnapshot,
  SchoolCycle,
  SchoolDifficultyLevel,
  SchoolExamGoal,
  SchoolExplanationStyle,
  TutorPosture,
  WeeklyRhythm,
} from '@/src/types/contracts';
import { KuiOnboardingStep } from '@/src/features/kui/KuiOnboardingStep';
import { OnboardingFileUploader } from '../components/OnboardingFileUploader';
import { OnboardingShell, type OnboardingStepDescriptor } from '../components/OnboardingShell';

const CYCLE_1_GRADES = ['7.ª Classe', '8.ª Classe', '9.ª Classe'];
const CYCLE_2_GRADES = ['10.ª Classe', '11.ª Classe', '12.ª Classe', '13.ª Classe'];

export function GeneralEducationOnboarding() {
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
  const initialSchool = initial?.schoolContext;
  const isReconfiguring = Boolean(
    user?.onboardingCompleted || user?.onboarding?.status === 'completed',
  );

  const generalEdSteps = useMemo<OnboardingStepDescriptor[]>(
    () => [
      {
        step: 1,
        title: L({ pt: 'Ciclo & Disciplinas', en: 'Cycle & Subjects', fr: 'Cycle & Matières' }),
        subtitle: L({ pt: 'Classe, área e matérias', en: 'Grade, track & subjects', fr: 'Classe, filière et matières' }),
      },
      {
        step: 2,
        title: L({ pt: 'Explicação & Provas', en: 'Explanation & Exams', fr: 'Explication & Examens' }),
        subtitle: L({ pt: 'Ritmo e estilo de apoio', en: 'Pace & support style', fr: "Rythme et style d'aide" }),
      },
      {
        step: 3,
        title: L({ pt: 'Biblioteca Escolar', en: 'School Library', fr: 'Bibliothèque Scolaire' }),
        subtitle: L({ pt: 'Livros e apontamentos', en: 'Books & class notes', fr: 'Livres et notes de cours' }),
      },
      {
        step: 4,
        title: L({ pt: 'Futuro & Segurança', en: 'Future & Safety', fr: 'Avenir & Sécurité' }),
        subtitle: L({ pt: 'Interesses e modo seguro', en: 'Interests & safe mode', fr: 'Intérêts et mode sécurisé' }),
      },
      {
        step: 5,
        title: L({ pt: 'Perfil de Aprendizagem', en: 'Learning Profile', fr: "Profil d'Apprentissage" }),
        subtitle: L({ pt: 'Como aprendes melhor (~15s)', en: 'How you learn best (~15s)', fr: 'Comment vous apprenez (~15s)' }),
      },
    ],
    [locale],
  );

  const studyTracks = useMemo(
    () =>
      L({
        pt: [
          'Tronco Comum',
          'Ciências Físicas e Biológicas',
          'Ciências Económicas e Jurídicas',
          'Ciências Humanas',
          'Ensino Técnico Médio / Informática',
        ],
        en: [
          'Core Curriculum',
          'Physical & Biological Sciences',
          'Economics & Legal Studies',
          'Humanities',
          'Technical High School / IT',
        ],
        fr: [
          'Tronc Commun',
          'Sciences Physiques et Biologiques',
          'Sciences Économiques et Juridiques',
          'Sciences Humaines',
          'Enseignement Technique / Informatique',
        ],
      }),
    [locale],
  );

  const schoolSubjects = useMemo(
    () =>
      L({
        pt: [
          'Matemática',
          'Língua Portuguesa',
          'Física',
          'Química',
          'Biologia',
          'História',
          'Geografia',
          'Inglês',
          'Informática',
          'Filosofia',
          'Introdução à Economia',
          'Desenho e Geometria Descritiva',
        ],
        en: [
          'Mathematics',
          'Portuguese Language',
          'Physics',
          'Chemistry',
          'Biology',
          'History',
          'Geography',
          'English',
          'Computer Science',
          'Philosophy',
          'Introduction to Economics',
          'Technical Drawing & Geometry',
        ],
        fr: [
          'Mathématiques',
          'Langue Portugaise',
          'Physique',
          'Chimie',
          'Biologie',
          'Histoire',
          'Géographie',
          'Anglais',
          'Informatique',
          'Philosophie',
          "Introduction à l'Économie",
          'Dessin & Géométrie Descriptive',
        ],
      }),
    [locale],
  );

  const explanationOptions = useMemo<
    Array<{
      id: SchoolExplanationStyle;
      title: string;
      desc: string;
      posture: TutorPosture;
      recommended?: boolean;
    }>
  >(
    () => [
      {
        id: 'step_by_step',
        title: L({
          pt: 'Passo a passo com exemplos simples',
          en: 'Step-by-step with simple examples',
          fr: 'Étape par étape avec des exemples simples',
        }),
        desc: L({
          pt: 'Explica cada conceito desde o básico, com exemplos do dia-a-dia e sem saltar etapas.',
          en: 'Explains every concept from the basics using everyday examples without skipping steps.',
          fr: 'Explique chaque notion depuis les bases avec des exemples concrets sans sauter d’étapes.',
        }),
        posture: 'balanced',
        recommended: true,
      },
      {
        id: 'balanced',
        title: L({
          pt: 'Equilibrado (teoria + exercícios)',
          en: 'Balanced (theory + practice)',
          fr: 'Équilibré (théorie + exercices)',
        }),
        desc: L({
          pt: 'Resumo claro da matéria seguido de perguntas curtas para confirmar se percebeste bem.',
          en: 'Clear lesson summary followed by short check-in questions to confirm understanding.',
          fr: 'Résumé clair du cours suivi de courtes questions pour vérifier votre compréhension.',
        }),
        posture: 'balanced',
      },
      {
        id: 'exam_focused',
        title: L({
          pt: 'Foco em revisão para provas e exames',
          en: 'Focused on test & exam review',
          fr: 'Axé sur la révision des examens',
        }),
        desc: L({
          pt: 'Destaca fórmulas, pontos mais cobrados nos testes e exercícios de verificação rápida.',
          en: 'Highlights key formulas, commonly tested topics, and rapid verification drills.',
          fr: 'Met en avant les formules clés, les notions les plus évaluées et des exercices rapides.',
        }),
        posture: 'proactive',
      },
    ],
    [locale],
  );

  const difficultyOptions = useMemo<
    Array<{ id: SchoolDifficultyLevel; title: string; desc: string }>
  >(
    () => [
      {
        id: 'foundation',
        title: L({ pt: 'Reforço de bases', en: 'Foundation review', fr: 'Renforcement des bases' }),
        desc: L({
          pt: 'Rever conceitos anteriores antes de avançar.',
          en: 'Review prior fundamentals before advancing.',
          fr: 'Revoir les bases précédentes avant d’avancer.',
        }),
      },
      {
        id: 'grade_level',
        title: L({ pt: 'Nível da minha classe', en: 'My grade level', fr: 'Niveau de ma classe' }),
        desc: L({
          pt: 'Acompanhar o programa escolar habitual.',
          en: 'Follow the standard school curriculum.',
          fr: 'Suivre le programme scolaire habituel.',
        }),
      },
      {
        id: 'challenge',
        title: L({ pt: 'Desafio avançado', en: 'Advanced challenge', fr: 'Défi avancé' }),
        desc: L({
          pt: 'Aprofundar e preparar exames exigentes.',
          en: 'Go deeper and prepare for demanding exams.',
          fr: 'Approfondir et préparer des examens exigeants.',
        }),
      },
    ],
    [locale],
  );

  const examGoals = useMemo<Array<{ id: SchoolExamGoal; title: string; note: string }>>(
    () => [
      {
        id: 'term_tests',
        title: L({ pt: 'Testes trimestrais', en: 'Term tests', fr: 'Contrôles trimestriels' }),
        note: L({
          pt: 'Subir notas nas avaliações da escola',
          en: 'Raise grades on school assessments',
          fr: 'Améliorer vos notes aux évaluations',
        }),
      },
      {
        id: 'final_exams',
        title: L({ pt: 'Exames finais da classe', en: 'Final grade exams', fr: 'Examens de fin d’année' }),
        note: L({
          pt: 'Consolidação completa do ano lectivo',
          en: 'Complete end-of-year consolidation',
          fr: 'Consolidation complète de l’année scolaire',
        }),
      },
      {
        id: 'university_entrance',
        title: L({
          pt: 'Acesso ao Ensino Superior',
          en: 'University Entrance',
          fr: 'Accès à l’Université',
        }),
        note: L({
          pt: 'Preparação para exames de admissão',
          en: 'Preparation for admission exams',
          fr: 'Préparation aux concours d’admission',
        }),
      },
      {
        id: 'general_mastery',
        title: L({
          pt: 'Perceber melhor as matérias',
          en: 'Understand subjects deeply',
          fr: 'Mieux comprendre les cours',
        }),
        note: L({
          pt: 'Aprender com calma e autonomia',
          en: 'Learn calmly and independently',
          fr: 'Apprendre sereinement et en autonomie',
        }),
      },
    ],
    [locale],
  );

  const rhythmOptions = useMemo<Array<{ id: WeeklyRhythm; title: string; hours: string }>>(
    () => [
      {
        id: 'fluid',
        title: L({ pt: 'Leve e constante', en: 'Light & steady', fr: 'Léger et régulier' }),
        hours: L({ pt: '3–5h / semana', en: '3–5h / week', fr: '3–5h / semaine' }),
      },
      {
        id: 'moderate',
        title: L({ pt: 'Equilibrado escolar', en: 'Balanced school pace', fr: 'Équilibré scolaire' }),
        hours: L({ pt: '6–10h / semana', en: '6–10h / week', fr: '6–10h / semaine' }),
      },
      {
        id: 'immersion',
        title: L({ pt: 'Preparação de exames', en: 'Exam preparation', fr: 'Préparation examens' }),
        hours: L({ pt: '12h+ / semana', en: '12h+ / week', fr: '12h+ / semaine' }),
      },
    ],
    [locale],
  );

  const unsureLabel = L({
    pt: 'Ainda estou a descobrir',
    en: 'Still exploring',
    fr: 'Je découvre encore',
  });

  const vocationalAreas = useMemo(
    () => [
      L({ pt: 'Engenharias & Tecnologia', en: 'Engineering & Technology', fr: 'Ingénierie & Technologie' }),
      L({ pt: 'Saúde & Ciências da Vida', en: 'Health & Life Sciences', fr: 'Santé & Sciences de la Vie' }),
      L({ pt: 'Economia & Gestão', en: 'Economics & Management', fr: 'Économie & Gestion' }),
      L({ pt: 'Direito & Sociedade', en: 'Law & Society', fr: 'Droit & Société' }),
      L({ pt: 'Artes, Design & Comunicação', en: 'Arts, Design & Media', fr: 'Arts, Design & Communication' }),
      L({ pt: 'Ciências Exactas & Investigação', en: 'Exact Sciences & Research', fr: 'Sciences Exactes & Recherche' }),
      unsureLabel,
    ],
    [locale, unsureLabel],
  );

  const formatGradeLabel = (raw: string) => {
    const num = raw.match(/\d+/)?.[0];
    if (!num) return raw;
    return L({ pt: `${num}.ª Classe`, en: `Grade ${num}`, fr: `${num}e année` });
  };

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
  const [cycle, setCycle] = useState<SchoolCycle>(initialSchool?.cycle ?? 'upper_secondary');
  const [gradeLevel, setGradeLevel] = useState<string>(initialSchool?.gradeLevel ?? '10.ª Classe');
  const [studyTrack, setStudyTrack] = useState<string>(initialSchool?.studyTrack ?? studyTracks[0]);
  const [subjects, setSubjects] = useState<string[]>(
    initial?.focusDomains?.length
      ? initial.focusDomains
      : [schoolSubjects[0], schoolSubjects[1], schoolSubjects[2]],
  );
  const [customSubject, setCustomSubject] = useState('');

  const [explanationStyle, setExplanationStyle] = useState<SchoolExplanationStyle>(
    initialSchool?.explanationStyle ?? 'step_by_step',
  );
  const [difficultyLevel, setDifficultyLevel] = useState<SchoolDifficultyLevel>(
    initialSchool?.difficultyLevel ?? 'grade_level',
  );
  const [examGoal, setExamGoal] = useState<SchoolExamGoal>(
    initialSchool?.examGoal ?? 'term_tests',
  );
  const [weeklyRhythm, setWeeklyRhythm] = useState<WeeklyRhythm>(
    initial?.weeklyRhythm ?? 'moderate',
  );
  const [goal30Days, setGoal30Days] = useState<string>(initial?.goal30Days ?? '');

  const [vocationalInterests, setVocationalInterests] = useState<string[]>(
    initialSchool?.vocationalInterests?.length ? initialSchool.vocationalInterests : [unsureLabel],
  );
  const [ageBand, setAgeBand] = useState<AgeBand>(user?.safetyProfile?.ageBand ?? '16_to_17');
  const [minorSafeMode, setMinorSafeMode] = useState<boolean>(
    user?.safetyProfile?.minorSafeMode ?? true,
  );
  const [guardianEmail, setGuardianEmail] = useState<string>(
    user?.safetyProfile?.guardianContactEmail ?? '',
  );
  const [saving, setSaving] = useState(false);

  const isUnder18 = ageBand === 'under_16' || ageBand === '16_to_17';
  const effectiveMinorSafe = isUnder18 ? true : minorSafeMode;
  const availableGrades = cycle === 'lower_secondary' ? CYCLE_1_GRADES : CYCLE_2_GRADES;

  const handleSelectCycle = (nextCycle: SchoolCycle) => {
    setCycle(nextCycle);
    const nextList = nextCycle === 'lower_secondary' ? CYCLE_1_GRADES : CYCLE_2_GRADES;
    if (!nextList.includes(gradeLevel)) {
      setGradeLevel(nextList[0]);
    }
    if (nextCycle === 'lower_secondary') {
      setStudyTrack(studyTracks[0]);
    }
  };

  const toggleSubject = (subject: string) => {
    setSubjects((prev) => {
      if (prev.includes(subject)) {
        return prev.length > 1 ? prev.filter((s) => s !== subject) : prev;
      }
      if (prev.length >= 10) return prev;
      return [...prev, subject];
    });
  };

  const handleAddCustomSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customSubject.trim();
    if (!cleaned) return;
    if (!subjects.includes(cleaned) && subjects.length < 10) {
      setSubjects((prev) => [...prev, cleaned]);
    }
    setCustomSubject('');
  };

  const toggleVocational = (area: string) => {
    setVocationalInterests((prev) => {
      if (area === unsureLabel) return [unsureLabel];
      const withoutUnsure = prev.filter((item) => item !== unsureLabel && item !== 'Ainda estou a descobrir');
      if (withoutUnsure.includes(area)) {
        const next = withoutUnsure.filter((item) => item !== area);
        return next.length > 0 ? next : [unsureLabel];
      }
      if (withoutUnsure.length >= 4) return withoutUnsure;
      return [...withoutUnsure, area];
    });
  };

  const selectedExplanation = useMemo(
    () => explanationOptions.find((opt) => opt.id === explanationStyle) ?? explanationOptions[0],
    [explanationOptions, explanationStyle],
  );

  const buildPayload = (
    nextStep: number,
    nextStatus: 'in_progress' | 'deferred' | 'completed',
    kuiPreferences?: OnboardingKuiSnapshot,
  ) => ({
    status: nextStatus,
    currentStep: nextStep,
    onboardingStep: nextStep,
    onboardingCompleted: nextStatus === 'completed',
    profileType: user?.profileType ?? 'general_education',
    focusDomains: subjects,
    weeklyRhythm,
    goal30Days,
    tutorPosture: selectedExplanation.posture,
    schoolContext: {
      cycle,
      gradeLevel,
      studyTrack,
      explanationStyle,
      difficultyLevel,
      examGoal,
      vocationalInterests,
    },
    safetyProfile: {
      ageBand,
      minorSafeMode: effectiveMinorSafe,
      guardianContactEmail: guardianEmail.trim(),
    },
    ...(kuiPreferences ? { kuiPreferences } : {}),
  });

  const validateGuardianBeforeSave = (): boolean => {
    const cleaned = guardianEmail.trim();
    if (cleaned && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      pushToast({
        tone: 'warning',
        title: L({
          pt: 'E-mail do encarregado inválido',
          en: 'Invalid guardian email',
          fr: 'E-mail du tuteur invalide',
        }),
        description: L({
          pt: 'Verifica o formato do e-mail ou deixa o campo em branco.',
          en: 'Check the email format or leave the field blank.',
          fr: 'Vérifiez le format de l’e-mail ou laissez le champ vide.',
        }),
      });
      return false;
    }
    return true;
  };

  const persistAndMove = async (targetStep: number) => {
    if (!validateGuardianBeforeSave()) return;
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
          pt: 'Não foi possível guardar este passo',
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
      await updateOnboarding(buildPayload(step, 'deferred'));
      navigate('home');
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Configuração guardada para continuar depois',
          en: 'Setup saved to continue later',
          fr: 'Configuration enregistrée pour plus tard',
        }),
        description: L({
          pt: 'Podes retomar a configuração escolar a qualquer momento no Início.',
          en: 'You can resume your school setup anytime from Home.',
          fr: "Vous pouvez reprendre la configuration scolaire à tout moment depuis l'Accueil.",
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao adiar configuração',
          en: 'Error deferring setup',
          fr: 'Erreur lors du report',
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

  const handleFinish = async (kuiPreferences?: OnboardingKuiSnapshot) => {
    if (!validateGuardianBeforeSave()) return;
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(5, 'completed', kuiPreferences));
      navigate('home');
      pushToast({
        tone: 'success',
        title: L({ pt: 'Espaço escolar pronto!', en: 'School workspace ready!', fr: 'Espace scolaire prêt !' }),
        description: L({
          pt: `As tuas matérias da ${formatGradeLabel(gradeLevel)} já estão organizadas na tua Biblioteca.`,
          en: `Your ${formatGradeLabel(gradeLevel)} subjects are now organized in your Library.`,
          fr: `Vos matières de ${formatGradeLabel(gradeLevel)} sont organisées dans votre Bibliothèque.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao concluir configuração',
          en: 'Error finishing setup',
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

  const heroByStep: Record<number, { title: string; subtitle: string }> = {
    1: {
      title: L({
        pt: 'Organiza a tua classe e as tuas disciplinas',
        en: 'Organize your grade and school subjects',
        fr: 'Organisez votre classe et vos matières',
      }),
      subtitle: L({
        pt: 'Escolhe o teu ciclo de estudos e as matérias que queres reforçar. Vamos usar esta lista para organizar automaticamente os teus apontamentos na Biblioteca.',
        en: 'Choose your study cycle and the subjects you want to strengthen. We use this list to automatically organize your notes in the Library.',
        fr: 'Choisissez votre cycle d’études et les matières à renforcer. Nous utiliserons cette liste pour organiser vos notes dans la Bibliothèque.',
      }),
    },
    2: {
      title: L({
        pt: 'Como preferes aprender e preparar as tuas provas?',
        en: 'How do you prefer to learn and prepare for exams?',
        fr: 'Comment préférez-vous apprendre et préparer vos examens ?',
      }),
      subtitle: L({
        pt: 'Define o estilo de explicação mais claro para ti e o teu objectivo principal neste trimestre. Podes mudar estas preferências sempre que precisares.',
        en: 'Set the explanation style that works best for you and your main goal this term. You can update these preferences anytime.',
        fr: 'Définissez le style d’explication le plus clair pour vous et votre objectif principal ce trimestre. Modifiable à tout moment.',
      }),
    },
    3: {
      title: L({
        pt: 'Traz os teus livros, fichas e apontamentos',
        en: 'Bring your books, worksheets, and notes',
        fr: 'Importez vos livres, fiches et notes de cours',
      }),
      subtitle: L({
        pt: 'Importa PDFs de aulas ou apontamentos em texto (.txt) para a tua biblioteca pessoal. Tudo fica guardado na tua conta privada para consultares em qualquer altura.',
        en: 'Import class PDFs or text notes (.txt) to your private personal library so you can study them anytime.',
        fr: 'Importez vos PDF de cours ou notes texte (.txt) dans votre bibliothèque personnelle privée pour les consulter à tout moment.',
      }),
    },
    4: {
      title: L({
        pt: 'Explora o teu futuro e confirma o teu Modo Seguro',
        en: 'Explore your future & confirm Safe Mode',
        fr: 'Explorez votre avenir et confirmez le Mode Sécurisé',
      }),
      subtitle: L({
        pt: 'Indica áreas que despertam a tua curiosidade para futura orientação vocacional e verifica as definições de segurança da tua conta.',
        en: 'Indicate areas that spark your curiosity for future career guidance and review your account safety settings.',
        fr: 'Indiquez les domaines qui éveillent votre curiosité pour l’orientation future et vérifiez les paramètres de sécurité.',
      }),
    },
    5: {
      title: L({
        pt: 'Como aprendes mais depressa e com menos esforço?',
        en: 'How do you learn faster with less effort?',
        fr: 'Comment apprenez-vous plus vite et plus facilement ?',
      }),
      subtitle: L({
        pt: 'Escolhe os teus formatos favoritos em 15 segundos para calibrar o Tutor Kudu e, se quiseres, descobre pistas das tuas afinidades naturais.',
        en: 'Pick your favorite formats in 15 seconds to calibrate Tutor Kudu and optionally explore your natural strengths.',
        fr: 'Choisissez vos formats préférés en 15 secondes pour calibrer le Tuteur Kudu et découvrir vos affinités naturelles.',
      }),
    },
  };

  const currentHero = heroByStep[step] ?? heroByStep[1];

  return (
    <OnboardingShell
      modeLabel={L({
        pt: 'Estudante · Ensino Geral (7.ª a 13.ª)',
        en: 'Student · Secondary School (Grades 7–13)',
        fr: 'Élève · Enseignement Général (7e à 13e)',
      })}
      userLine={`${user?.name ?? L({ pt: 'Estudante', en: 'Student', fr: 'Élève' })} · ${formatGradeLabel(gradeLevel)} · ${user?.institution ?? L({ pt: 'Ensino Secundário / Médio', en: 'Secondary School', fr: 'Enseignement Secondaire' })}`}
      title={currentHero.title}
      subtitle={currentHero.subtitle}
      steps={generalEdSteps}
      activeStep={step}
      onSelectStep={(target) => void persistAndMove(target)}
      onDefer={() => void handleDefer()}
      saving={saving}
      isReconfiguring={isReconfiguring}
      footerLeft={
        step === 5 ? undefined : step > 1 ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void persistAndMove(step - 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>
              {L({
                pt: `Voltar ao Passo ${step - 1}`,
                en: `Back to Step ${step - 1}`,
                fr: `Retour à l'Étape ${step - 1}`,
              })}
            </span>
          </button>
        ) : (
          <span className="text-xs text-[var(--color-text-muted)]">
            {L({
              pt: 'Podes alterar a classe e as disciplinas depois nas Configurações.',
              en: 'You can change your grade and subjects later in Settings.',
              fr: 'Vous pourrez modifier votre classe et vos matières dans les Paramètres.',
            })}
          </span>
        )
      }
      footerRight={
        step === 5 ? undefined : (
          <button
            type="button"
            disabled={saving}
            onClick={() => void persistAndMove(step + 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-bg-navy)] px-5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <span>
              {L({
                pt: `Avançar para ${generalEdSteps[step]?.title ?? `Passo ${step + 1}`}`,
                en: `Continue to ${generalEdSteps[step]?.title ?? `Step ${step + 1}`}`,
                fr: `Continuer vers ${generalEdSteps[step]?.title ?? `Étape ${step + 1}`}`,
              })}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )
      }
    >
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <BookOpenCheck className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Ciclo e Classe Actual',
                    en: 'Current Cycle & Grade',
                    fr: 'Cycle et Classe Actuels',
                  })}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 'lower_secondary' as const,
                    title: L({ pt: 'I Ciclo Secundário', en: 'Lower Secondary', fr: '1er Cycle Secondaire' }),
                    desc: L({
                      pt: '7.ª, 8.ª e 9.ª classe · Bases sólidas',
                      en: 'Grades 7, 8 & 9 · Solid foundations',
                      fr: '7e, 8e et 9e année · Bases solides',
                    }),
                  },
                  {
                    id: 'upper_secondary' as const,
                    title: L({
                      pt: 'II Ciclo / Ensino Médio',
                      en: 'Upper Secondary / High School',
                      fr: '2e Cycle / Lycée',
                    }),
                    desc: L({
                      pt: '10.ª a 13.ª classe · Especialização e exames',
                      en: 'Grades 10 to 13 · Specialization & exams',
                      fr: '10e à 13e année · Spécialisation et examens',
                    }),
                  },
                ].map((opt) => {
                  const active = cycle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectCycle(opt.id)}
                      className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:bg-[var(--color-bg-surface)]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[var(--color-text-primary)]">{opt.title}</p>
                      <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {availableGrades.map((grade) => {
                  const active = gradeLevel === grade;
                  return (
                    <button
                      key={grade}
                      type="button"
                      onClick={() => setGradeLevel(grade)}
                      className={`h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)] text-[var(--color-action-text)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)]'
                      }`}
                    >
                      {formatGradeLabel(grade)}
                    </button>
                  );
                })}
              </div>

              {cycle === 'upper_secondary' && (
                <div className="space-y-1.5 pt-1">
                  <label
                    htmlFor="school-track"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    {L({
                      pt: 'Área / Opção do Ensino Médio',
                      en: 'High School Track / Major',
                      fr: 'Filière / Option du Lycée',
                    })}
                  </label>
                  <select
                    id="school-track"
                    value={studyTrack}
                    onChange={(e) => setStudyTrack(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    {studyTracks.map((track) => (
                      <option key={track} value={track}>
                        {track}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'As Tuas Disciplinas Prioritárias',
                      en: 'Your Priority Subjects',
                      fr: 'Vos Matières Prioritaires',
                    })}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Estas disciplinas vão aparecer primeiro quando importares fichas e livros na Biblioteca.',
                      en: 'These subjects appear first when you import worksheets and books into your Library.',
                      fr: 'Ces matières apparaîtront en premier lorsque vous importerez vos fiches dans la Bibliothèque.',
                    })}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[var(--color-action-primary)] tabular-nums shrink-0">
                  {subjects.length} {L({ pt: 'activas', en: 'active', fr: 'actives' })}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {Array.from(new Set([...schoolSubjects, ...subjects])).map((subj) => {
                  const active = subjects.includes(subj);
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => toggleSubject(subj)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)] font-semibold'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5" />}
                      <span>{subj}</span>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleAddCustomSubject} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder={L({
                    pt: 'Adicionar outra disciplina (ex.: Francês, Contabilidade...)',
                    en: 'Add another subject (e.g. French, Accounting...)',
                    fr: 'Ajouter une autre matière (ex. : Français, Comptabilité...)',
                  })}
                  className="h-9 flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{L({ pt: 'Adicionar', en: 'Add', fr: 'Ajouter' })}</span>
                </button>
              </form>
            </div>
          </div>

          <aside className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7DD3FC]">
                  <GraduationCap className="h-4 w-4" />
                  {L({
                    pt: 'Percurso Escolar Activo',
                    en: 'Active School Track',
                    fr: 'Parcours Scolaire Actif',
                  })}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {formatGradeLabel(gradeLevel)}
                </span>
              </div>

              <p className="text-sm font-semibold leading-relaxed text-white">
                {L({
                  pt: 'Tudo o que guardares hoje no Ensino Geral fica contigo quando passares para a Universidade.',
                  en: 'Everything you save today in Secondary School stays with you when you advance to University.',
                  fr: "Tout ce que vous enregistrez aujourd'hui reste avec vous lors de votre passage à l'Université.",
                })}
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                {L({
                  pt: 'Podes evoluir o teu perfil para Universitário nas Configurações sem perder nenhum livro, resumo ou apontamento da tua biblioteca.',
                  en: 'You can upgrade your profile to University in Settings without losing a single book, summary, or note from your library.',
                  fr: 'Vous pouvez faire évoluer votre profil vers Universitaire dans les Paramètres sans perdre aucun livre ou résumé.',
                })}
              </p>

              <div className="border-t border-white/10 pt-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-300">
                  <span>{L({ pt: 'Ciclo seleccionado', en: 'Selected cycle', fr: 'Cycle sélectionné' })}</span>
                  <span className="font-semibold text-white">
                    {cycle === 'lower_secondary'
                      ? L({ pt: 'I Ciclo (7.ª–9.ª)', en: 'Lower (Grades 7–9)', fr: '1er Cycle (7e–9e)' })
                      : L({ pt: 'II Ciclo / Médio', en: 'Upper Secondary', fr: '2e Cycle / Lycée' })}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span>{L({ pt: 'Área de estudos', en: 'Study track', fr: 'Filière' })}</span>
                  <span className="font-semibold text-white truncate max-w-[190px]">{studyTrack}</span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span>{L({ pt: 'Disciplinas escolhidas', en: 'Selected subjects', fr: 'Matières choisies' })}</span>
                  <span className="font-mono font-semibold text-[#7DD3FC] tabular-nums">
                    {subjects.length}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-2">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'O que já está pronto para ti',
                  en: 'Ready for you right away',
                  fr: 'Déjà prêt pour vous',
                })}
              </p>
              <ul className="space-y-1.5 text-xs text-[var(--color-text-secondary)]">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-status-success)]" />
                  <span>
                    {L({
                      pt: 'Biblioteca pessoal organizada pelas tuas disciplinas escolares.',
                      en: 'Personal library organized by your school subjects.',
                      fr: 'Bibliothèque personnelle organisée par matières scolaires.',
                    })}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-status-success)]" />
                  <span>
                    {L({
                      pt: 'Importação real de PDFs e apontamentos em texto (.txt) com leitura guiada.',
                      en: 'Real PDF and text (.txt) import with guided active reading.',
                      fr: 'Importation réelle de PDF et notes (.txt) avec lecture active guidée.',
                    })}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                  <span>
                    {L({
                      pt: 'Tutor Kudu adaptado ao teu nível escolar com explicações claras.',
                      en: 'Tutor Kudu adapted to your school level with clear explanations.',
                      fr: 'Tuteur Kudu adapté à votre niveau scolaire avec des explications claires.',
                    })}
                  </span>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      )}

      {step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-3.5">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Estilo de Explicação Preferido',
                    en: 'Preferred Explanation Style',
                    fr: "Style d'Explication Préféré",
                  })}
                </h2>
              </div>

              <div className="space-y-2.5">
                {explanationOptions.map((opt) => {
                  const active = explanationStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setExplanationStyle(opt.id)}
                      className={`w-full rounded-xl border p-4 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:bg-[var(--color-bg-surface)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[var(--color-text-primary)]">
                          {opt.title}
                        </p>
                        {opt.recommended && (
                          <span className="font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                            {L({ pt: 'Recomendado', en: 'Recommended', fr: 'Recommandé' })}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-5">
              <div className="space-y-2.5">
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({ pt: 'Nível de Profundidade', en: 'Depth Level', fr: 'Niveau de Profondeur' })}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {difficultyOptions.map((opt) => {
                    const active = difficultyLevel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDifficultyLevel(opt.id)}
                        className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:bg-[var(--color-bg-surface)]'
                        }`}
                      >
                        <p className="text-xs font-bold text-[var(--color-text-primary)]">{opt.title}</p>
                        <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Objectivo Principal nas Avaliações',
                      en: 'Main Assessment Goal',
                      fr: 'Objectif Principal aux Évaluations',
                    })}
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {examGoals.map((goal) => {
                    const active = examGoal === goal.id;
                    return (
                      <button
                        key={goal.id}
                        type="button"
                        onClick={() => setExamGoal(goal.id)}
                        className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:bg-[var(--color-bg-surface)]'
                        }`}
                      >
                        <p className="text-xs font-bold text-[var(--color-text-primary)]">{goal.title}</p>
                        <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">{goal.note}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="school-goal-30"
                  className="block text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  {L({
                    pt: 'Meta escolar para os próximos 30 dias (opcional)',
                    en: '30-day school goal (optional)',
                    fr: 'Objectif scolaire sur 30 jours (optionnel)',
                  })}
                </label>
                <input
                  id="school-goal-30"
                  type="text"
                  value={goal30Days}
                  onChange={(e) => setGoal30Days(e.target.value)}
                  placeholder={L({
                    pt: 'Ex.: Dominar funções quadráticas e subir a nota de Física no 2.º trimestre',
                    en: 'e.g. Master quadratic functions and improve my Physics grade this term',
                    fr: 'Ex. : Maîtriser les fonctions quadratiques et améliorer ma note de Physique',
                  })}
                  className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <aside className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7DD3FC]">
                  <Sparkles className="h-4 w-4" />
                  {L({
                    pt: 'Tutor Kudu · Modo Escolar',
                    en: 'Tutor Kudu · School Mode',
                    fr: 'Tuteur Kudu · Mode Scolaire',
                  })}
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  {L({ pt: 'Activo no Studio', en: 'Active in Studio', fr: 'Actif dans le Studio' })}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-slate-200">
                {L({
                  pt: `O Tutor Kudu adapta automaticamente as respostas para a ${formatGradeLabel(gradeLevel)} usando o modo "${selectedExplanation.title.toLowerCase()}".`,
                  en: `Tutor Kudu automatically adapts its answers for ${formatGradeLabel(gradeLevel)} using "${selectedExplanation.title.toLowerCase()}".`,
                  fr: `Le Tuteur Kudu adapte automatiquement ses réponses pour la ${formatGradeLabel(gradeLevel)} avec le mode « ${selectedExplanation.title.toLowerCase()} ».`,
                })}
              </p>

              <div className="space-y-2 border-t border-white/10 pt-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  {L({
                    pt: 'Exemplos de pedidos suportados',
                    en: 'Example prompts you can try',
                    fr: 'Exemples de demandes possibles',
                  })}
                </p>
                <div className="rounded-xl bg-white/[0.06] px-3.5 py-2.5 text-xs text-slate-200">
                  {L({
                    pt: '“Explica-me equações do 2.º grau passo a passo.”',
                    en: '“Explain quadratic equations step by step.”',
                    fr: '« Explique-moi les équations du second degré étape par étape. »',
                  })}
                </div>
                <div className="rounded-xl bg-white/[0.06] px-3.5 py-2.5 text-xs text-slate-200">
                  {L({
                    pt: '“Não percebi bem a fotossíntese. Dá-me um exemplo simples.”',
                    en: '“I did not fully understand photosynthesis. Give me a simple example.”',
                    fr: '« Je n’ai pas bien compris la photosynthèse. Donne-moi un exemple simple. »',
                  })}
                </div>
                <div className="rounded-xl bg-white/[0.06] px-3.5 py-2.5 text-xs text-slate-200">
                  {L({
                    pt: `“Cria 5 perguntas de revisão sobre o meu PDF de ${subjects[0] ?? 'História'}.”`,
                    en: `“Create 5 review questions from my ${subjects[0] ?? 'History'} PDF.”`,
                    fr: `« Crée 5 questions de révision à partir de mon PDF de ${subjects[0] ?? 'Histoire'}. »`,
                  })}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3">
              <h3 className="text-xs font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Ritmo semanal de estudo',
                  en: 'Weekly study pace',
                  fr: "Rythme hebdomadaire d'étude",
                })}
              </h3>
              <div className="grid grid-cols-1 gap-2">
                {rhythmOptions.map((r) => {
                  const active = weeklyRhythm === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setWeeklyRhythm(r.id)}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]'
                      }`}
                    >
                      <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {r.title}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--color-text-secondary)]">
                        {r.hours}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      )}

      {step === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8">
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6">
              <OnboardingFileUploader
                defaultDiscipline={subjects[0] ?? schoolSubjects[0]}
                heading={L({
                  pt: 'Carrega o teu primeiro livro, ficha ou apontamento',
                  en: 'Upload your first book, worksheet, or note',
                  fr: 'Importez votre premier livre, fiche ou note',
                })}
                description={L({
                  pt: `Os ficheiros carregados aqui entram directamente na tua Smart Library com a disciplina "${subjects[0] ?? schoolSubjects[0]}" e ficam disponíveis em todas as sessões.`,
                  en: `Files uploaded here go directly into your Smart Library under "${subjects[0] ?? schoolSubjects[0]}" and remain available across sessions.`,
                  fr: `Les fichiers importés ici rejoignent votre Smart Library dans la matière « ${subjects[0] ?? schoolSubjects[0]} » et restent accessibles à chaque session.`,
                })}
              />
            </div>
          </div>

          <aside className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'O que podes guardar aqui',
                    en: 'What you can store here',
                    fr: 'Ce que vous pouvez conserver ici',
                  })}
                </h2>
              </div>
              <ul className="space-y-2 text-xs text-[var(--color-text-secondary)]">
                <li>
                  {L({
                    pt: '• Sebentas e fichas de exercícios em PDF enviadas pelos professores.',
                    en: '• PDF handouts and exercise sheets shared by your teachers.',
                    fr: '• Polycopiés et fiches d’exercices PDF partagés par vos enseignants.',
                  })}
                </li>
                <li>
                  {L({
                    pt: '• Apontamentos de aulas em formato texto (.txt) preparados para revisão.',
                    en: '• Class notes in text format (.txt) prepared for review.',
                    fr: '• Notes de cours au format texte (.txt) prêtes pour la révision.',
                  })}
                </li>
                <li>
                  {L({
                    pt: '• Enunciados de testes antigos para consultar antes das avaliações.',
                    en: '• Past exam papers to review before assessments.',
                    fr: '• Anciens sujets d’examen à réviser avant les évaluations.',
                  })}
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-5 space-y-2">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Evolução da Biblioteca Escolar',
                  en: 'School Library Capabilities',
                  fr: 'Évolution de la Bibliothèque Scolaire',
                })}
              </p>
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Suporta PDF (texto e OCR multimodal) e Texto (.txt), com resumos em 3 níveis, modo ouvir e citações verificadas.',
                  en: 'Supports PDF (text and multimodal OCR) and plain text (.txt), with 3-level summaries, Listen Mode, and verified citations.',
                  fr: 'Prend en charge les PDF (texte et OCR multimodal) et le texte (.txt), avec résumés à 3 niveaux, Mode Écoute et citations vérifiées.',
                })}
              </p>
            </div>
          </aside>
        </div>
      )}

      {step === 4 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Áreas que Despertam a Tua Curiosidade',
                      en: 'Areas That Spark Your Curiosity',
                      fr: 'Domaines Qui Éveillent Votre Curiosité',
                    })}
                  </h2>
                </div>
                <span className="font-mono text-[10px] font-semibold text-[var(--color-text-muted)]">
                  {L({
                    pt: 'Orientação Vocacional',
                    en: 'Career Guidance',
                    fr: 'Orientation Professionnelle',
                  })}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Não precisas de ter a certeza agora. Guardamos os teus interesses para mostrar cursos superiores e profissões ligadas ao que gostas.',
                  en: 'You do not need to be certain right now. We save your interests to suggest degrees and careers aligned with what excites you.',
                  fr: 'Pas besoin d’être sûr dès maintenant. Nous enregistrons vos intérêts pour suggérer des filières et métiers adaptés.',
                })}
              </p>

              <div className="flex flex-wrap gap-2">
                {vocationalAreas.map((area) => {
                  const active = vocationalInterests.includes(area);
                  return (
                    <button
                      key={area}
                      type="button"
                      onClick={() => toggleVocational(area)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)] font-semibold'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5" />}
                      <span>{area}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Protecção Juvenil & Modo Seguro',
                      en: 'Youth Protection & Safe Mode',
                      fr: 'Protection des Mineurs & Mode Sécurisé',
                    })}
                  </h2>
                </div>
                <span className="font-mono text-[11px] font-semibold text-[var(--color-status-success)]">
                  {effectiveMinorSafe
                    ? L({ pt: 'Modo Seguro Activo', en: 'Safe Mode Active', fr: 'Mode Sécurisé Actif' })
                    : L({ pt: 'Modo Padrão', en: 'Standard Mode', fr: 'Mode Standard' })}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label
                    htmlFor="onb-ageband"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    {L({ pt: 'Faixa etária', en: 'Age group', fr: "Tranche d'âge" })}
                  </label>
                  <select
                    id="onb-ageband"
                    value={ageBand}
                    onChange={(e) => {
                      const next = e.target.value as AgeBand;
                      setAgeBand(next);
                      if (next === 'under_16' || next === '16_to_17') {
                        setMinorSafeMode(true);
                      }
                    }}
                    className="h-10 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    <option value="under_16">
                      {L({ pt: 'Menos de 16 anos', en: 'Under 16', fr: 'Moins de 16 ans' })}
                    </option>
                    <option value="16_to_17">
                      {L({ pt: '16 a 17 anos', en: '16 to 17 years', fr: '16 à 17 ans' })}
                    </option>
                    <option value="18_plus">
                      {L({ pt: '18 anos ou mais', en: '18 or older', fr: '18 ans ou plus' })}
                    </option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="onb-guardian"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    {L({
                      pt: 'E-mail do Encarregado (opcional)',
                      en: 'Guardian Email (optional)',
                      fr: 'E-mail du Tuteur (optionnel)',
                    })}
                  </label>
                  <input
                    id="onb-guardian"
                    type="email"
                    value={guardianEmail}
                    onChange={(e) => setGuardianEmail(e.target.value)}
                    placeholder={L({
                      pt: 'encarregado@exemplo.ao',
                      en: 'guardian@example.com',
                      fr: 'tuteur@exemple.ao',
                    })}
                    className="h-10 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>
              </div>

              {!isUnder18 && (
                <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-3.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                      {L({
                        pt: 'Manter Modo Seguro Pedagógico activo',
                        en: 'Keep Pedagogical Safe Mode enabled',
                        fr: 'Garder le Mode Pédagogique Sécurisé actif',
                      })}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {L({
                        pt: 'Filtra explicações para linguagem escolar clara e mantém a conta privada.',
                        en: 'Filters explanations for clear school language and keeps the account private.',
                        fr: 'Adapte les explications en langage scolaire clair et garde le compte privé.',
                      })}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={minorSafeMode}
                    onChange={(e) => setMinorSafeMode(e.target.checked)}
                    className="h-4 w-4 accent-[var(--color-action-primary)]"
                  />
                </label>
              )}

              <div className="flex items-start gap-2.5 rounded-xl bg-[var(--color-bg-subtle)] p-3.5 text-xs text-[var(--color-text-secondary)]">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
                <p className="leading-relaxed">
                  {L({
                    pt: 'Os teus documentos e notas são privados na tua conta. Caso registem um contacto de encarregado, esse endereço serve apenas para consentimento e acompanhamento futuro — nunca expõe automaticamente os teus ficheiros nem dados públicos.',
                    en: 'Your documents and notes remain strictly private. Any guardian contact is used solely for consent and optional updates—it never exposes your files publicly.',
                    fr: 'Vos documents et notes restent strictement privés. Le contact du tuteur sert uniquement au consentement et au suivi — vos fichiers ne sont jamais rendus publics.',
                  })}
                </p>
              </div>
            </div>
          </div>

          <aside className="lg:col-span-5">
            <div className="rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white space-y-4">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#7DD3FC]">
                {L({
                  pt: 'Resumo do Teu Espaço Escolar',
                  en: 'Your School Workspace Summary',
                  fr: 'Résumé de Votre Espace Scolaire',
                })}
              </p>
              <h3 className="text-lg font-bold text-white">
                {L({
                  pt: 'Tudo pronto para começares a estudar',
                  en: 'Everything is ready to start studying',
                  fr: 'Tout est prêt pour commencer à étudier',
                })}
              </h3>

              <div className="space-y-2.5 border-t border-white/10 pt-3.5 text-xs">
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span>{L({ pt: 'Classe e área', en: 'Grade & track', fr: 'Classe et filière' })}</span>
                  <span className="font-semibold text-white text-right">
                    {formatGradeLabel(gradeLevel)} · {studyTrack}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span>
                    {L({
                      pt: 'Disciplinas na Biblioteca',
                      en: 'Library subjects',
                      fr: 'Matières en Bibliothèque',
                    })}
                  </span>
                  <span className="font-semibold text-white text-right truncate max-w-[190px]">
                    {subjects.slice(0, 3).join(', ')}
                    {subjects.length > 3 ? ` +${subjects.length - 3}` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span>
                    {L({
                      pt: 'Estilo de explicação',
                      en: 'Explanation style',
                      fr: "Style d'explication",
                    })}
                  </span>
                  <span className="font-semibold text-white text-right">
                    {selectedExplanation.title}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span>
                    {L({
                      pt: 'Documentos carregados',
                      en: 'Uploaded documents',
                      fr: 'Documents importés',
                    })}
                  </span>
                  <span className="font-mono font-semibold text-[#7DD3FC] tabular-nums">
                    {documents.length}{' '}
                    {documents.length === 1
                      ? L({ pt: 'ficheiro', en: 'file', fr: 'fichier' })
                      : L({ pt: 'ficheiros', en: 'files', fr: 'fichiers' })}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span>
                    {L({ pt: 'Protecção de conta', en: 'Account protection', fr: 'Protection du compte' })}
                  </span>
                  <span className="font-semibold text-emerald-300">
                    {effectiveMinorSafe
                      ? L({ pt: 'Modo Seguro Activo', en: 'Safe Mode Active', fr: 'Mode Sécurisé Actif' })
                      : L({ pt: 'Conta Privada', en: 'Private Account', fr: 'Compte Privé' })}
                  </span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {step === 5 && (
        <KuiOnboardingStep
          profileType="general_education"
          saving={saving}
          onBack={() => void persistAndMove(4)}
          onFinish={handleFinish}
          finishLabel={L({
            pt: 'Concluir e Entrar no Meu Espaço',
            en: 'Finish & Enter My Workspace',
            fr: 'Terminer et Entrer dans Mon Espace',
          })}
        />
      )}
    </OnboardingShell>
  );
}
