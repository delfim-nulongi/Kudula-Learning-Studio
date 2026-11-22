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
import { useApp } from '@/src/stores/appContext';
import type {
  AgeBand,
  SchoolCycle,
  SchoolDifficultyLevel,
  SchoolExamGoal,
  SchoolExplanationStyle,
  TutorPosture,
  WeeklyRhythm,
} from '@/src/types/contracts';
import { OnboardingFileUploader } from '../components/OnboardingFileUploader';
import { OnboardingShell, type OnboardingStepDescriptor } from '../components/OnboardingShell';

const GENERAL_ED_STEPS: OnboardingStepDescriptor[] = [
  { step: 1, title: 'Ciclo & Disciplinas', subtitle: 'Classe, área e matérias' },
  { step: 2, title: 'Explicação & Provas', subtitle: 'Ritmo e estilo de apoio' },
  { step: 3, title: 'Biblioteca Escolar', subtitle: 'Livros e apontamentos' },
  { step: 4, title: 'Futuro & Segurança', subtitle: 'Interesses e modo seguro' },
];

const CYCLE_1_GRADES = ['7.ª Classe', '8.ª Classe', '9.ª Classe'];
const CYCLE_2_GRADES = ['10.ª Classe', '11.ª Classe', '12.ª Classe', '13.ª Classe'];

const STUDY_TRACKS = [
  'Tronco Comum',
  'Ciências Físicas e Biológicas',
  'Ciências Económicas e Jurídicas',
  'Ciências Humanas',
  'Ensino Técnico Médio / Informática',
];

const SCHOOL_SUBJECTS = [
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
];

const EXPLANATION_OPTIONS: Array<{
  id: SchoolExplanationStyle;
  title: string;
  desc: string;
  posture: TutorPosture;
  recommended?: boolean;
}> = [
  {
    id: 'step_by_step',
    title: 'Passo a passo com exemplos simples',
    desc: 'Explica cada conceito desde o básico, com exemplos do dia-a-dia e sem saltar etapas.',
    posture: 'balanced',
    recommended: true,
  },
  {
    id: 'balanced',
    title: 'Equilibrado (teoria + exercícios)',
    desc: 'Resumo claro da matéria seguido de perguntas curtas para confirmar se percebeste bem.',
    posture: 'balanced',
  },
  {
    id: 'exam_focused',
    title: 'Foco em revisão para provas e exames',
    desc: 'Destaca fórmulas, pontos mais cobrados nos testes e exercícios de verificação rápida.',
    posture: 'proactive',
  },
];

const DIFFICULTY_OPTIONS: Array<{
  id: SchoolDifficultyLevel;
  title: string;
  desc: string;
}> = [
  {
    id: 'foundation',
    title: 'Reforço de bases',
    desc: 'Rever conceitos anteriores antes de avançar.',
  },
  {
    id: 'grade_level',
    title: 'Nível da minha classe',
    desc: 'Acompanhar o programa escolar habitual.',
  },
  {
    id: 'challenge',
    title: 'Desafio avançado',
    desc: 'Aprofundar e preparar exames exigentes.',
  },
];

const EXAM_GOALS: Array<{
  id: SchoolExamGoal;
  title: string;
  note: string;
}> = [
  { id: 'term_tests', title: 'Testes trimestrais', note: 'Subir notas nas avaliações da escola' },
  { id: 'final_exams', title: 'Exames finais da classe', note: 'Consolidação completa do ano lectivo' },
  { id: 'university_entrance', title: 'Acesso ao Ensino Superior', note: 'Preparação para exames de admissão' },
  { id: 'general_mastery', title: 'Perceber melhor as matérias', note: 'Aprender com calma e autonomia' },
];

const RHYTHM_OPTIONS: Array<{
  id: WeeklyRhythm;
  title: string;
  hours: string;
}> = [
  { id: 'fluid', title: 'Leve e constante', hours: '3–5h / semana' },
  { id: 'moderate', title: 'Equilibrado escolar', hours: '6–10h / semana' },
  { id: 'immersion', title: 'Preparação de exames', hours: '12h+ / semana' },
];

const VOCATIONAL_AREAS = [
  'Engenharias & Tecnologia',
  'Saúde & Ciências da Vida',
  'Economia & Gestão',
  'Direito & Sociedade',
  'Artes, Design & Comunicação',
  'Ciências Exactas & Investigação',
  'Ainda estou a descobrir',
];

export function GeneralEducationOnboarding() {
  const { user, documents, updateOnboarding, navigate, pushToast } = useApp();
  const initial = user?.onboarding;
  const initialSchool = initial?.schoolContext;

  const [step, setStep] = useState<number>(() =>
    Math.min(4, Math.max(1, initial?.currentStep ?? 1)),
  );

  // Step 1 — Cycle, Grade, Track & Subjects
  const [cycle, setCycle] = useState<SchoolCycle>(initialSchool?.cycle ?? 'upper_secondary');
  const [gradeLevel, setGradeLevel] = useState<string>(initialSchool?.gradeLevel ?? '10.ª Classe');
  const [studyTrack, setStudyTrack] = useState<string>(initialSchool?.studyTrack ?? 'Tronco Comum');
  const [subjects, setSubjects] = useState<string[]>(
    initial?.focusDomains?.length
      ? initial.focusDomains
      : ['Matemática', 'Língua Portuguesa', 'Física'],
  );
  const [customSubject, setCustomSubject] = useState('');

  // Step 2 — Explanation Style, Difficulty, Exam Goal & Rhythm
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

  // Step 4 — Vocational Discovery & Minor Safety
  const [vocationalInterests, setVocationalInterests] = useState<string[]>(
    initialSchool?.vocationalInterests?.length
      ? initialSchool.vocationalInterests
      : ['Ainda estou a descobrir'],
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
      setStudyTrack('Tronco Comum');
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
      if (area === 'Ainda estou a descobrir') {
        return ['Ainda estou a descobrir'];
      }
      const withoutUnsure = prev.filter((item) => item !== 'Ainda estou a descobrir');
      if (withoutUnsure.includes(area)) {
        const next = withoutUnsure.filter((item) => item !== area);
        return next.length > 0 ? next : ['Ainda estou a descobrir'];
      }
      if (withoutUnsure.length >= 4) return withoutUnsure;
      return [...withoutUnsure, area];
    });
  };

  const selectedExplanation = useMemo(
    () => EXPLANATION_OPTIONS.find((opt) => opt.id === explanationStyle) ?? EXPLANATION_OPTIONS[0],
    [explanationStyle],
  );

  const buildPayload = (
    nextStep: number,
    nextStatus: 'in_progress' | 'deferred' | 'completed',
  ) => ({
    status: nextStatus,
    currentStep: nextStep,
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
  });

  const validateGuardianBeforeSave = (): boolean => {
    const cleaned = guardianEmail.trim();
    if (cleaned && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      pushToast({
        tone: 'warning',
        title: 'E-mail do encarregado inválido',
        description: 'Verifica o formato do e-mail ou deixa o campo em branco.',
      });
      return false;
    }
    return true;
  };

  const persistAndMove = async (targetStep: number) => {
    if (!validateGuardianBeforeSave()) return;
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(targetStep, 'in_progress'));
      setStep(targetStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Não foi possível guardar este passo',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDefer = async () => {
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(step, 'deferred'));
      navigate('home');
      pushToast({
        tone: 'info',
        title: 'Configuração guardada para continuar depois',
        description: 'Podes retomar a configuração escolar a qualquer momento no Início.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao adiar configuração',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async () => {
    if (!validateGuardianBeforeSave()) return;
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(4, 'completed'));
      navigate('home');
      pushToast({
        tone: 'success',
        title: 'Espaço escolar pronto!',
        description: `As tuas matérias da ${gradeLevel} já estão organizadas na tua Biblioteca.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao concluir configuração',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  };

  const heroByStep: Record<number, { title: string; subtitle: string }> = {
    1: {
      title: 'Organiza a tua classe e as tuas disciplinas',
      subtitle:
        'Escolhe o teu ciclo de estudos e as matérias que queres reforçar. Vamos usar esta lista para organizar automaticamente os teus apontamentos na Biblioteca.',
    },
    2: {
      title: 'Como preferes aprender e preparar as tuas provas?',
      subtitle:
        'Define o estilo de explicação mais claro para ti e o teu objectivo principal neste trimestre. Podes mudar estas preferências sempre que precisares.',
    },
    3: {
      title: 'Traz os teus livros, fichas e apontamentos',
      subtitle:
        'Importa PDFs de aulas ou apontamentos em texto (.txt) para a tua biblioteca pessoal. Tudo fica guardado na tua conta privada para consultares em qualquer altura.',
    },
    4: {
      title: 'Explora o teu futuro e confirma o teu Modo Seguro',
      subtitle:
        'Indica áreas que despertam a tua curiosidade para futura orientação vocacional e verifica as definições de segurança da tua conta.',
    },
  };

  const currentHero = heroByStep[step] ?? heroByStep[1];

  return (
    <OnboardingShell
      modeLabel="Estudante · Ensino Geral (7.ª a 13.ª)"
      userLine={`${user?.name ?? 'Estudante'} · ${gradeLevel} · ${user?.institution ?? 'Ensino Secundário / Médio'}`}
      title={currentHero.title}
      subtitle={currentHero.subtitle}
      steps={GENERAL_ED_STEPS}
      activeStep={step}
      onSelectStep={(target) => void persistAndMove(target)}
      onDefer={() => void handleDefer()}
      saving={saving}
      footerLeft={
        step > 1 ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void persistAndMove(step - 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar ao Passo {step - 1}</span>
          </button>
        ) : (
          <span className="text-xs text-[var(--color-text-muted)]">
            Podes alterar a classe e as disciplinas depois nas Configurações.
          </span>
        )
      }
      footerRight={
        step < 4 ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void persistAndMove(step + 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-bg-navy)] px-5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <span>
              Avançar para {GENERAL_ED_STEPS[step]?.title ?? `Passo ${step + 1}`}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleFinish()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-action-primary)] px-5 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] disabled:opacity-50 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Concluir e Entrar no Meu Espaço</span>
          </button>
        )
      }
    >
      {/* STEP 1 — CYCLE, GRADE, TRACK & SUBJECTS */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            {/* Cycle & Grade Selector */}
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <BookOpenCheck className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Ciclo e Classe Actual
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 'lower_secondary' as const,
                    title: 'I Ciclo Secundário',
                    desc: '7.ª, 8.ª e 9.ª classe · Bases sólidas',
                  },
                  {
                    id: 'upper_secondary' as const,
                    title: 'II Ciclo / Ensino Médio',
                    desc: '10.ª a 13.ª classe · Especialização e exames',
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
                      <p className="text-xs font-bold text-[var(--color-text-primary)]">
                        {opt.title}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                        {opt.desc}
                      </p>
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
                      {grade}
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
                    Área / Opção do Ensino Médio
                  </label>
                  <select
                    id="school-track"
                    value={studyTrack}
                    onChange={(e) => setStudyTrack(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    {STUDY_TRACKS.map((track) => (
                      <option key={track} value={track}>
                        {track}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* School Subjects Multi-Select */}
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    As Tuas Disciplinas Prioritárias
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    Estas disciplinas vão aparecer primeiro quando importares fichas e livros na Biblioteca.
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[var(--color-action-primary)] tabular-nums shrink-0">
                  {subjects.length} activas
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {Array.from(new Set([...SCHOOL_SUBJECTS, ...subjects])).map((subj) => {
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
                  placeholder="Adicionar outra disciplina (ex.: Francês, Contabilidade...)"
                  className="h-9 flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Adicionar</span>
                </button>
              </form>
            </div>
          </div>

          {/* Right Summary Card */}
          <aside className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7DD3FC]">
                  <GraduationCap className="h-4 w-4" />
                  Percurso Escolar Activo
                </span>
                <span className="font-mono text-[11px] text-slate-400">{gradeLevel}</span>
              </div>

              <p className="text-sm font-semibold leading-relaxed text-white">
                Tudo o que guardares hoje no Ensino Geral fica contigo quando passares para a Universidade.
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                Podes evoluir o teu perfil para <strong className="text-white">Universitário</strong> nas Configurações sem perder nenhum livro, resumo ou apontamento da tua biblioteca.
              </p>

              <div className="border-t border-white/10 pt-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-300">
                  <span>Ciclo seleccionado</span>
                  <span className="font-semibold text-white">
                    {cycle === 'lower_secondary' ? 'I Ciclo (7.ª–9.ª)' : 'II Ciclo / Médio'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span>Área de estudos</span>
                  <span className="font-semibold text-white truncate max-w-[190px]">
                    {studyTrack}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span>Disciplinas escolhidas</span>
                  <span className="font-mono font-semibold text-[#7DD3FC] tabular-nums">
                    {subjects.length}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-2">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                O que já está activo nesta Fase F1
              </p>
              <ul className="space-y-1.5 text-xs text-[var(--color-text-secondary)]">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-status-success)]" />
                  <span>Biblioteca pessoal organizada pelas tuas disciplinas escolares.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-status-success)]" />
                  <span>Importação real de PDFs e apontamentos em texto (.txt) com leitura guiada.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                  <span>
                    Tutor Kudu escolar interactivo e simuladores de provas ficam activos na <strong className="text-[var(--color-text-primary)]">Fase F2</strong> usando estas preferências.
                  </span>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      )}

      {/* STEP 2 — EXPLANATION STYLE, DIFFICULTY & EXAM GOALS */}
      {step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            {/* Explanation Style */}
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-3.5">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Estilo de Explicação Preferido
                </h2>
              </div>

              <div className="space-y-2.5">
                {EXPLANATION_OPTIONS.map((opt) => {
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
                            Recomendado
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

            {/* Difficulty & Exam Goal */}
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-5">
              <div className="space-y-2.5">
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Nível de Profundidade
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {DIFFICULTY_OPTIONS.map((opt) => {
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
                        <p className="text-xs font-bold text-[var(--color-text-primary)]">
                          {opt.title}
                        </p>
                        <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    Objectivo Principal nas Avaliações
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {EXAM_GOALS.map((goal) => {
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
                        <p className="text-xs font-bold text-[var(--color-text-primary)]">
                          {goal.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                          {goal.note}
                        </p>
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
                  Meta escolar para os próximos 30 dias (opcional)
                </label>
                <input
                  id="school-goal-30"
                  type="text"
                  value={goal30Days}
                  onChange={(e) => setGoal30Days(e.target.value)}
                  placeholder="Ex.: Dominar funções quadráticas e subir a nota de Física no 2.º trimestre"
                  className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Right Tutor Kudu School Preview + Weekly Rhythm */}
          <aside className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7DD3FC]">
                  <Sparkles className="h-4 w-4" />
                  Tutor Kudu · Modo Escolar
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  Interactivo na Fase F2
                </span>
              </div>

              <p className="text-xs leading-relaxed text-slate-200">
                Quando activarmos o diálogo com o Tutor Kudu na Fase F2, ele vai adaptar automaticamente as respostas para a <strong className="text-white">{gradeLevel}</strong> usando o modo <strong className="text-[#7DD3FC]">{selectedExplanation.title.toLowerCase()}</strong>.
              </p>

              <div className="space-y-2 border-t border-white/10 pt-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  Exemplos de pedidos suportados na Fase F2
                </p>
                <div className="rounded-xl bg-white/[0.06] px-3.5 py-2.5 text-xs text-slate-200">
                  &ldquo;Explica-me equações do 2.º grau passo a passo.&rdquo;
                </div>
                <div className="rounded-xl bg-white/[0.06] px-3.5 py-2.5 text-xs text-slate-200">
                  &ldquo;Não percebi bem a fotossíntese. Dá-me um exemplo simples.&rdquo;
                </div>
                <div className="rounded-xl bg-white/[0.06] px-3.5 py-2.5 text-xs text-slate-200">
                  &ldquo;Cria 5 perguntas de revisão sobre o meu PDF de {subjects[0] ?? 'História'}.&rdquo;
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3">
              <h3 className="text-xs font-bold text-[var(--color-text-primary)]">
                Ritmo semanal de estudo
              </h3>
              <div className="grid grid-cols-1 gap-2">
                {RHYTHM_OPTIONS.map((r) => {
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

      {/* STEP 3 — SCHOOL LIBRARY UPLOAD (REAL F1 PDF/TXT) */}
      {step === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8">
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6">
              <OnboardingFileUploader
                defaultDiscipline={subjects[0] ?? 'Matemática'}
                heading="Carrega o teu primeiro livro, ficha ou apontamento"
                description={`Os ficheiros carregados aqui entram directamente na tua Smart Library com a disciplina "${subjects[0] ?? 'Matemática'}" e ficam disponíveis em todas as sessões.`}
              />
            </div>
          </div>

          <aside className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  O que podes guardar aqui
                </h2>
              </div>
              <ul className="space-y-2 text-xs text-[var(--color-text-secondary)]">
                <li>• Sebentas e fichas de exercícios em PDF enviadas pelos professores.</li>
                <li>• Apontamentos de aulas em formato texto (.txt) preparados para revisão.</li>
                <li>• Enunciados de testes antigos para consultar antes das avaliações.</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-5 space-y-2">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                Evolução da Biblioteca Escolar
              </p>
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                Na Fase F1 estão activos <strong className="text-[var(--color-text-primary)]">PDF e Texto (.txt)</strong>. A leitura de fotografias de caderno (OCR) e exercícios interactivos entram na próxima fase.
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* STEP 4 — VOCATIONAL CURIOSITY & MINORS SAFETY */}
      {step === 4 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            {/* Vocational Interests */}
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    Áreas que Despertam a Tua Curiosidade
                  </h2>
                </div>
                <span className="font-mono text-[10px] font-semibold text-[var(--color-text-muted)]">
                  Orientação Vocacional · Fase F3
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                Não precisas de ter a certeza agora. Guardamos os teus interesses para, quando o módulo de orientação vocacional ficar activo, mostrar cursos superiores e profissões ligadas ao que gostas.
              </p>

              <div className="flex flex-wrap gap-2">
                {VOCATIONAL_AREAS.map((area) => {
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

            {/* Minors Protection & Safety Settings */}
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    Protecção Juvenil &amp; Modo Seguro
                  </h2>
                </div>
                <span className="font-mono text-[11px] font-semibold text-[var(--color-status-success)]">
                  {effectiveMinorSafe ? 'Modo Seguro Activo' : 'Modo Padrão'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label
                    htmlFor="onb-ageband"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Faixa etária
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
                    <option value="under_16">Menos de 16 anos</option>
                    <option value="16_to_17">16 a 17 anos</option>
                    <option value="18_plus">18 anos ou mais</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="onb-guardian"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    E-mail do Encarregado (opcional)
                  </label>
                  <input
                    id="onb-guardian"
                    type="email"
                    value={guardianEmail}
                    onChange={(e) => setGuardianEmail(e.target.value)}
                    placeholder="encarregado@exemplo.ao"
                    className="h-10 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>
              </div>

              {!isUnder18 && (
                <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-3.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                      Manter Modo Seguro Pedagógico activo
                    </p>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      Filtra explicações para linguagem escolar clara e mantém a conta privada.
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
                  Os teus documentos e notas são privados na tua conta. Caso registem um contacto de encarregado, esse endereço serve apenas para consentimento e acompanhamento futuro — nunca expõe automaticamente os teus ficheiros nem dados públicos.
                </p>
              </div>
            </div>
          </div>

          {/* Final Activation Summary Card */}
          <aside className="lg:col-span-5">
            <div className="rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white space-y-4">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#7DD3FC]">
                Resumo do Teu Espaço Escolar
              </p>
              <h3 className="text-lg font-bold text-white">
                Tudo pronto para começares a estudar
              </h3>

              <div className="space-y-2.5 border-t border-white/10 pt-3.5 text-xs">
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span>Classe e área</span>
                  <span className="font-semibold text-white text-right">
                    {gradeLevel} · {studyTrack}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span>Disciplinas na Biblioteca</span>
                  <span className="font-semibold text-white text-right truncate max-w-[190px]">
                    {subjects.slice(0, 3).join(', ')}
                    {subjects.length > 3 ? ` +${subjects.length - 3}` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span>Estilo de explicação</span>
                  <span className="font-semibold text-white text-right">
                    {selectedExplanation.title}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span>Documentos carregados</span>
                  <span className="font-mono font-semibold text-[#7DD3FC] tabular-nums">
                    {documents.length} {documents.length === 1 ? 'ficheiro' : 'ficheiros'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span>Protecção de conta</span>
                  <span className="font-semibold text-emerald-300">
                    {effectiveMinorSafe ? 'Modo Seguro Activo' : 'Conta Privada'}
                  </span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </OnboardingShell>
  );
}
