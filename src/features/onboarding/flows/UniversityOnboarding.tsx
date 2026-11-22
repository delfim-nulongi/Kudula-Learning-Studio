import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  GraduationCap,
  Plus,
  Sparkles,
} from 'lucide-react';
import { KudulaApiError } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import type { StudyWindowPreset, TutorPosture } from '@/src/types/contracts';
import { OnboardingFileUploader } from '../components/OnboardingFileUploader';
import { OnboardingShell } from '../components/OnboardingShell';

const SEMESTERS = [
  '1.º Semestre',
  '2.º Semestre',
  'Ano Lectivo Completo',
  'Projecto Final / Tese',
];

const SUGGESTED_DISCIPLINES = [
  'Cálculo & Análise Matemática',
  'Algoritmos & Estruturas de Dados',
  'Microeconomia & Política Cambial',
  'Econometria',
  'Sistemas Operativos',
  'Direito & Ética Digital',
  'Metodologia de Investigação',
  'Física Aplicada',
];

const TUTOR_STYLES: Array<{
  id: TutorPosture;
  title: string;
  levelLabel: string;
  desc: string;
}> = [
  {
    id: 'proactive',
    title: 'Socrático Activo',
    levelLabel: 'Nível 3 · Perguntas guiadas',
    desc: 'Desafia as tuas hipóteses com perguntas antes de entregar a solução completa.',
  },
  {
    id: 'balanced',
    title: 'Equilibrado',
    levelLabel: 'Nível 2 · Explicação + prática',
    desc: 'Combina explicações claras baseadas nas tuas fontes com verificações rápidas.',
  },
  {
    id: 'passive',
    title: 'Directo / Preparação de Exame',
    levelLabel: 'Nível 1 · Síntese objectiva',
    desc: 'Respostas estruturadas e concisas para revisão acelerada de matéria.',
  },
];

const STUDY_WINDOWS: Array<{
  id: StudyWindowPreset;
  label: string;
  start: string;
  end: string;
}> = [
  { id: 'morning', label: 'Manhã (08:00–11:00)', start: '08:00', end: '11:00' },
  { id: 'afternoon', label: 'Tarde (14:00–17:00)', start: '14:00', end: '17:00' },
  { id: 'evening', label: 'Noite (19:30–22:00)', start: '19:30', end: '22:00' },
];

export function UniversityOnboarding() {
  const { user, documents, updateOnboarding, navigate, pushToast } = useApp();
  const initial = user?.onboarding;

  const [course, setCourse] = useState(
    initial?.universityCourse ?? user?.courseOrFocus ?? '',
  );
  const [semester, setSemester] = useState(initial?.universitySemester ?? SEMESTERS[0]);
  const [disciplines, setDisciplines] = useState<string[]>(
    initial?.focusDomains?.length
      ? initial.focusDomains
      : ['Algoritmos & Estruturas de Dados', 'Metodologia de Investigação'],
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
    STUDY_WINDOWS.find((w) => w.id === windowPreset) ?? STUDY_WINDOWS[0];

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

  const buildPayload = (status: 'deferred' | 'completed') => ({
    status,
    currentStep: 1,
    universityCourse: course.trim() || undefined,
    universitySemester: semester,
    focusDomains: disciplines,
    tutorPosture,
    studyWindowPreset: windowPreset,
    focusWindowStart: selectedWindow.start,
    focusWindowEnd: selectedWindow.end,
  });

  const handleDefer = async () => {
    setSaving(true);
    try {
      await updateOnboarding(buildPayload('deferred'));
      navigate('home');
      pushToast({
        tone: 'info',
        title: 'Calibração guardada para mais tarde',
        description: 'Podes concluir a tua calibração académica a qualquer momento no Dashboard.',
      });
    } catch {
      navigate('home');
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async (destination: 'home' | 'library') => {
    setSaving(true);
    try {
      await updateOnboarding(buildPayload('completed'));
      navigate(destination);
      pushToast({
        tone: 'success',
        title: 'Espaço universitário calibrado',
        description:
          destination === 'library'
            ? 'As tuas cadeiras e estilo de tutoria foram guardados. Explora a Smart Library.'
            : 'O teu Cockpit académico está pronto com as tuas preferências activas.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao guardar calibração',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingShell
      variant="university"
      modeLabel="Onboarding Universitário · Calibração Académica"
      userLine={`${user?.institution ?? 'Ensino Superior'} · Estudante Universitário`}
      title={`Bem-vindo à Kudula, ${user?.name ?? 'Estudante'}. Vamos calibrar o teu espaço académico.`}
      subtitle="Em três passos rápidos organizas o teu curso, escolhes como o Tutor Kudu te acompanha e carregas o primeiro programa ou sebenta para a tua Biblioteca."
      onDefer={() => void handleDefer()}
      saving={saving}
      footerLeft={
        <button
          type="button"
          onClick={() => void handleDefer()}
          disabled={saving}
          className="h-10 rounded-xl px-4 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
        >
          Configurar Mais Tarde
        </button>
      }
      footerRight={
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleFinish('library')}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span>Concluir e Abrir Biblioteca</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleFinish('home')}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-action-primary)] px-5 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <span>Entrar no Cockpit Académico</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      }
    >
      {/* 3-Pillar Balanced Academic Calibration Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Pillar 01: Perfil de Foco */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-[var(--color-action-primary)]">
                01. Perfil de Foco
              </span>
              <GraduationCap className="h-4 w-4 text-[var(--color-action-primary)]" />
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="uni-course"
                  className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1.5"
                >
                  Curso / Licenciatura
                </label>
                <input
                  id="uni-course"
                  type="text"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  maxLength={120}
                  placeholder="Ex.: Engenharia Informática · 3.º Ano"
                  className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="uni-semester"
                  className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1.5"
                >
                  Período Académico Actual
                </label>
                <select
                  id="uni-semester"
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  {SEMESTERS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--color-text-primary)]">
                  Cadeiras prioritárias
                </span>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  {disciplines.length} activas
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...SUGGESTED_DISCIPLINES, ...disciplines])).map((item) => {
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

          <form onSubmit={handleAddDiscipline} className="flex gap-2 pt-2 border-t border-[var(--color-border-default)]">
            <input
              type="text"
              value={customDiscipline}
              onChange={(e) => setCustomDiscipline(e.target.value)}
              maxLength={60}
              placeholder="Adicionar outra cadeira..."
              className="h-9 flex-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Adicionar cadeira"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>
        </section>

        {/* Pillar 02: Estilo de Tutoria */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-[var(--color-action-primary)]">
                02. Estilo de Tutoria
              </span>
              <Sparkles className="h-4 w-4 text-[var(--color-action-primary)]" />
            </div>

            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Escolhe a abordagem do Tutor Kudu. Esta preferência é sincronizada directamente com as Configurações da tua conta.
            </p>

            <div className="space-y-2.5" role="radiogroup" aria-label="Estilo de tutoria">
              {TUTOR_STYLES.map((style) => {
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
              Bloco Preferencial de Estudo
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {STUDY_WINDOWS.map((w) => {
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

        {/* Pillar 03: Corpus Inicial */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-[var(--color-action-primary)]">
                03. Corpus Inicial
              </span>
              <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                {documents.length} fonte(s)
              </span>
            </div>

            <OnboardingFileUploader
              compact
              defaultDiscipline={disciplines[0] ?? 'Académico'}
              heading="Carregar Plano de Cadeira ou Sebenta"
              description="Importa um PDF ou TXT agora para o teres imediatamente indexado e legível na tua Smart Library."
            />
          </div>

          <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
            <strong className="text-[var(--color-text-primary)]">Evolução progressiva:</strong>{' '}
            ligação automática a ementas institucionais e baralhos FSRS serão activados nas fases F2/F3 sem perderes os documentos que importares hoje.
          </div>
        </section>
      </div>
    </OnboardingShell>
  );
}
