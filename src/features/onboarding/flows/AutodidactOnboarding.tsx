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
import { useApp } from '@/src/stores/appContext';
import type {
  CognitiveArchetype,
  StudyWindowPreset,
  TutorPosture,
  WeeklyRhythm,
} from '@/src/types/contracts';
import { OnboardingFileUploader } from '../components/OnboardingFileUploader';
import { OnboardingShell, type OnboardingStepDescriptor } from '../components/OnboardingShell';

const AUTODIDACT_STEPS: OnboardingStepDescriptor[] = [
  { step: 1, title: 'Identidade & Metas', subtitle: 'Arquétipo, áreas e ritmo' },
  { step: 2, title: 'Fontes & Biblioteca', subtitle: 'Carregamento PDF/TXT real' },
  { step: 3, title: 'Calibração FSRS', subtitle: 'Retenção e janela de foco' },
  { step: 4, title: 'Soberania & Chaves', subtitle: 'Resumo e activação final' },
];

const ARCHETYPE_OPTIONS: Array<{
  id: CognitiveArchetype;
  title: string;
  subtitle: string;
  traits: string;
  recommended?: boolean;
}> = [
  {
    id: 'polymath',
    title: 'Explorador Polímata & Transdisciplinar',
    subtitle:
      'Ligações simultâneas entre múltiplos domínios (ex.: IA, Economia e Filosofia) com sínteses cruzadas.',
    traits: 'Sínteses transversais · Raciocínio analógico',
    recommended: true,
  },
  {
    id: 'deep_diver',
    title: 'Deep Diver / Foco Cirúrgico Monotemático',
    subtitle:
      'Imersão profunda num único tópico até domínio estruturado antes de ramificar para novas áreas.',
    traits: 'Rigor vertical · Aprofundamento progressivo',
  },
  {
    id: 'pragmatic',
    title: 'Pragmático / Orientado a Projectos & Portfólio',
    subtitle:
      'Aquisição de teoria focada na criação de artefactos práticos, código, ensaios ou projectos aplicáveis.',
    traits: 'Aplicação imediata · Entrega orientada a resultados',
  },
];

const SUGGESTED_DOMAINS = [
  'Inteligência Artificial & LLMs',
  'Economia & Estratégia',
  'Teoria dos Jogos',
  'Engenharia de Software',
  'Filosofia & Epistemologia',
  'Finanças Quantitativas',
  'Ciências de Dados',
  'Cibersegurança & Criptografia',
];

const RHYTHM_OPTIONS: Array<{
  id: WeeklyRhythm;
  title: string;
  hours: string;
  note: string;
}> = [
  {
    id: 'fluid',
    title: 'Ritmo Fluido',
    hours: '3–5h / semana',
    note: 'Leituras e revisões assíncronas flexíveis.',
  },
  {
    id: 'moderate',
    title: 'Ritmo Moderado',
    hours: '6–10h / semana',
    note: 'Equilíbrio recomendado para retenção contínua.',
  },
  {
    id: 'immersion',
    title: 'Imersão Total',
    hours: '15h+ / semana',
    note: 'Rotina diária intensiva de síntese e prática.',
  },
];

const WINDOW_PRESETS: Array<{
  id: StudyWindowPreset;
  label: string;
  start: string;
  end: string;
  note: string;
}> = [
  { id: 'morning', label: 'Manhã Focada', start: '08:00', end: '10:30', note: 'Pico matinal' },
  { id: 'afternoon', label: 'Bloco da Tarde', start: '14:00', end: '16:30', note: 'Sessão analítica' },
  { id: 'evening', label: 'Estudo Nocturno', start: '20:00', end: '22:30', note: 'Revisão calma' },
];

const FUTURE_CONNECTORS = [
  {
    id: 'rss_arxiv',
    title: 'RSS & Artigos arXiv',
    desc: 'Importação periódica de artigos científicos por tópico.',
    icon: <Rss className="h-4 w-4" />,
  },
  {
    id: 'youtube_lectures',
    title: 'Canais YouTube & Palestras',
    desc: 'Transcrição e síntese de aulas gravadas com referências.',
    icon: <Youtube className="h-4 w-4" />,
  },
  {
    id: 'local_markdown',
    title: 'Notas Locais (Obsidian / Markdown)',
    desc: 'Sincronização de cofres de apontamentos pessoais.',
    icon: <FolderOpen className="h-4 w-4" />,
  },
];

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
  const { user, documents, updateOnboarding, navigate, pushToast } = useApp();
  const initial = user?.onboarding;

  const [step, setStep] = useState<number>(() =>
    Math.min(4, Math.max(1, initial?.currentStep ?? 1)),
  );
  const [archetype, setArchetype] = useState<CognitiveArchetype>(
    initial?.archetype ?? 'polymath',
  );
  const [focusDomains, setFocusDomains] = useState<string[]>(
    initial?.focusDomains?.length
      ? initial.focusDomains
      : ['Inteligência Artificial & LLMs', 'Economia & Estratégia'],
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
    WINDOW_PRESETS.find((w) => w.id === windowPreset) ?? WINDOW_PRESETS[0];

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
  ) => ({
    status: nextStatus,
    currentStep: nextStep,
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
  });

  const persistAndMove = async (targetStep: number) => {
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(targetStep, 'in_progress'));
      setStep(targetStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Não foi possível guardar o passo',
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
        title: 'Calibração guardada para mais tarde',
        description: `Podes retomar no Passo ${step} a partir do Dashboard ou das Configurações.`,
      });
    } catch {
      navigate('home');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async () => {
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(4, 'completed'));
      navigate('home');
      pushToast({
        tone: 'success',
        title: 'Espaço Autodidata calibrado',
        description: 'As tuas preferências de estudo e Tutor Kudu foram guardadas com sucesso.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao concluir calibração',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  };

  const stepHeaders: Record<number, { title: string; subtitle: string }> = {
    1: {
      title: 'Define a tua Identidade Epistémica e Ritmo de Estudo',
      subtitle:
        'Configura a tua jornada autónoma sem amarras institucionais. O Tutor Kudu e a Biblioteca adaptam-se às tuas áreas de investigação e metas.',
    },
    2: {
      title: 'Alimenta o Teu Cockpit com as Tuas Próprias Fontes',
      subtitle:
        'Carrega livros em PDF ou apontamentos em texto (TXT) directamente para a tua Smart Library privada e assinala os conectores que pretendes na Fase F2.',
    },
    3: {
      title: 'Calibração FSRS e Janela de Estudo',
      subtitle:
        'Define desde já a tua meta de retenção e o horário ideal de foco. Estas preferências ficam guardadas na tua conta e alimentam o motor FSRS na Fase F2.',
    },
    4: {
      title: 'Soberania, Privacidade e Activação do Cockpit',
      subtitle:
        'Revê o resumo da tua configuração antes de entrar no espaço de trabalho principal. Podes recalibrar qualquer parâmetro nas Configurações.',
    },
  };

  // Retention curve path computed cleanly from fsrsRetention
  const fsrsEndY = Math.round(115 - ((fsrsRetention - 70) / 30) * 85);
  const fsrsMidY = Math.round(fsrsEndY + 8);

  return (
    <OnboardingShell
      modeLabel="Onboarding Autodidata · Pesquisador Livre"
      userLine={`${user?.name ?? 'Investigador'} · Perfil Autodidata`}
      title={stepHeaders[step].title}
      subtitle={stepHeaders[step].subtitle}
      steps={AUTODIDACT_STEPS}
      activeStep={step}
      onSelectStep={(s) => void persistAndMove(s)}
      onDefer={() => void handleDefer()}
      saving={saving}
      footerLeft={
        step === 1 ? (
          <button
            type="button"
            onClick={() => void handleDefer()}
            disabled={saving}
            className="h-10 rounded-xl px-4 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
          >
            Configurar Mais Tarde
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void persistAndMove(step - 1)}
            disabled={saving}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{step === 4 ? 'Rever Configurações' : `Voltar ao Passo ${step - 1}`}</span>
          </button>
        )
      }
      footerRight={
        step < 4 ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void persistAndMove(step + 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-bg-navy)] px-5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            <span>
              {step === 1
                ? 'Avançar para Fontes & Biblioteca (Passo 2)'
                : step === 2
                  ? 'Avançar para Calibração FSRS (Passo 3)'
                  : 'Avançar para Soberania & Chaves (Passo 4)'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleComplete()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-action-primary)] px-5 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <span>Concluir Onboarding &amp; Entrar no Cockpit</span>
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
                    Estilo e Arquétipo de Aprendizagem
                  </h2>
                </div>
                <span className="text-xs text-[var(--color-text-muted)]">1 seleccionado</span>
              </div>

              <div className="space-y-2.5" role="radiogroup" aria-label="Arquétipo cognitivo">
                {ARCHETYPE_OPTIONS.map((option) => {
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
                            Recomendado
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
                  Áreas Centrais de Exploração Inicial
                </h2>
                <span className="font-mono text-xs text-[var(--color-action-primary)] tabular-nums">
                  {focusDomains.length} activas
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Estes tópicos organizam o teu ponto de partida na Biblioteca e orientam as recomendações futuras do Tutor Kudu.
              </p>

              <div className="flex flex-wrap gap-2">
                {Array.from(new Set([...SUGGESTED_DOMAINS, ...focusDomains])).map((domain) => {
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
                  placeholder="Adicionar domínio personalizado (ex.: Energias Renováveis)"
                  className="h-10 flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Adicionar</span>
                </button>
              </form>
            </section>

            {/* Weekly Rhythm */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Ritmo Semanal e Compromisso de Foco
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {RHYTHM_OPTIONS.map((r) => {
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
                    <p className="text-sm font-bold text-white">Tutor Kudu</p>
                    <p className="text-xs text-slate-300">Pré-visualização da postura pedagógica</p>
                  </div>
                </div>
              </div>

              <blockquote className="rounded-xl bg-white/[0.06] p-4 text-sm leading-relaxed text-slate-100">
                &ldquo;Com base no teu perfil{' '}
                <strong className="text-[#7DD3FC]">
                  {archetype === 'polymath'
                    ? 'polímata'
                    : archetype === 'deep_diver'
                      ? 'deep diver'
                      : 'pragmático'}
                </strong>
                , vou organizar sínteses e perguntas ligando{' '}
                <strong className="text-white">
                  {focusDomains.slice(0, 2).join(' e ') || 'as tuas áreas de estudo'}
                </strong>{' '}
                assim que activares as sessões interactivas de estudo. Que nível de desafio socrático preferes?&rdquo;
              </blockquote>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300">
                  Postura Crítica do Tutor (sincronizada com as Configurações)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'proactive' as const, label: 'Proactivo', sub: 'Nível 3 · Socrático' },
                    { id: 'balanced' as const, label: 'Equilibrado', sub: 'Nível 2 · Guiado' },
                    { id: 'passive' as const, label: 'Passivo', sub: 'Nível 1 · Sob pedido' },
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
                Preferência guardada agora na conta · Sessões conversacionais do Tutor Kudu chegam na Fase F2.
              </p>
            </section>

            {/* 30-Day Goal */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    Meta de Curto Prazo (30 Dias)
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  {goal30Days.length}/400
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Define o artefacto, projecto ou tema que pretendes consolidar nas próximas quatro semanas.
              </p>
              <textarea
                rows={4}
                maxLength={400}
                value={goal30Days}
                onChange={(e) => setGoal30Days(e.target.value)}
                placeholder="Ex.: Dominar os fundamentos de arquiteturas de recuperação documental e sintetizar 5 artigos base na minha biblioteca."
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
                defaultDiscipline={focusDomains[0] ?? 'Investigação'}
                heading="Área de Ingestão Documental Pessoal"
                description="Carrega os teus primeiros PDFs, artigos ou apontamentos em texto (.txt). Os ficheiros são processados agora e guardados na tua Smart Library."
              />
            </section>

            {/* Progressive Connectors (Honest F2 Roadmap) */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    Conectores Rápidos de Fontes Livres
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    Integração progressiva · Fase F2 · Assinala os conectores que pretendes priorizar.
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  Em preparação (F2)
                </span>
              </div>

              <div className="space-y-2.5">
                {FUTURE_CONNECTORS.map((connector) => {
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
                        {marked ? 'Interesse guardado' : 'Activar na F2'}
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
                  Mapa Conceptual Inicial · Pré-visualização
                </p>
                <h2 className="mt-0.5 text-base font-bold text-[var(--color-text-primary)]">
                  Domínios Ligados à Tua Biblioteca
                </h2>
              </div>

              <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                <svg viewBox="0 0 320 180" className="w-full h-auto" aria-label="Mapa de domínios seleccionados">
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
                    { cx: 65, cy: 42, label: focusDomains[0] ?? 'Domínio 1' },
                    { cx: 255, cy: 42, label: focusDomains[1] ?? 'Domínio 2' },
                    { cx: 72, cy: 140, label: focusDomains[2] ?? 'Biblioteca PDF' },
                    { cx: 248, cy: 140, label: focusDomains[3] ?? 'Síntese F2' },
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
                  <span>{focusDomains.length} domínios activos</span>
                  <span>{documents.length} fontes carregadas</span>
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
                    Privacidade e Isolamento da Biblioteca
                  </h3>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Garantia activa nesta versão F1
                  </p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                Os documentos carregados ficam associados exclusivamente à tua conta e são verificados por propriedade em todas as rotas do servidor. Nenhum ficheiro privado é partilhado publicamente por omissão.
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
                    Retenção-Alvo FSRS (Guardada nas Preferências)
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
                  aria-label="Retenção alvo FSRS"
                  className="w-full accent-[var(--color-action-primary)] cursor-pointer"
                />
                <div className="flex justify-between font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  <span>80% · Menos carga</span>
                  <span>90% · Recomendado</span>
                  <span>97% · Rigor máximo</span>
                </div>
              </div>

              <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                    Carga Diária Estimada (quando o motor FSRS entrar em F2)
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Baseada no teu ritmo semanal e na taxa de retenção seleccionada.
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-[var(--color-action-primary)] tabular-nums">
                  ~{estimatedDailyMinutes} min / dia
                </span>
              </div>
            </section>

            {/* Study Window */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Janela Horária Óptima de Estudo
                </h2>
                <span className="font-mono text-xs text-[var(--color-text-muted)] tabular-nums">
                  {selectedWindow.start} – {selectedWindow.end}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {WINDOW_PRESETS.map((w) => {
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
                      Sugerir cartões de revisão a partir de novos PDFs
                    </p>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      Preferência guardada para activação automática na Fase F2.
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
                      Incluir perguntas socráticas antes da resposta
                    </p>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      Reforça a evocação activa nas revisões espaçadas futuras.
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
                  Modelo de Curva de Retenção
                </p>
                <h2 className="mt-0.5 text-base font-bold text-[var(--color-text-primary)]">
                  Revisão Espaçada ({fsrsRetention}%) vs. Esquecimento Natural
                </h2>
              </div>

              <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                <svg viewBox="0 0 320 140" className="w-full h-auto" aria-label="Curva ilustrativa de retenção FSRS">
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
                  <span>Linha sólida: alvo FSRS ({fsrsRetention}%)</span>
                  <span>Tracejado: sem revisão</span>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Baralhos &amp; Agenda de Revisão
                </h3>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  Fase F2
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                O agendador activo de cartões FSRS v4.5 será activado na próxima fase (F2) directamente sobre os PDFs que já importares hoje na Smart Library. Os teus parâmetros acima ficam sincronizados nas Configurações.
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
                Resumo da Tua Calibração Autodidata
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] text-[var(--color-text-muted)]">Arquétipo &amp; Postura</p>
                  <p className="mt-1 text-sm font-bold text-[var(--color-text-primary)]">
                    {archetype === 'polymath'
                      ? 'Polímata Transdisciplinar'
                      : archetype === 'deep_diver'
                        ? 'Deep Diver Monotemático'
                        : 'Pragmático / Projectos'}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    Tutor Kudu:{' '}
                    {tutorPosture === 'proactive'
                      ? 'Proactivo (Nível 3)'
                      : tutorPosture === 'passive'
                        ? 'Passivo (Nível 1)'
                        : 'Equilibrado (Nível 2)'}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] text-[var(--color-text-muted)]">Retenção &amp; Horário</p>
                  <p className="mt-1 font-mono text-sm font-bold text-[var(--color-action-primary)] tabular-nums">
                    {fsrsRetention}% · {selectedWindow.start}–{selectedWindow.end}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    Ritmo {weeklyRhythm === 'immersion' ? 'Imersão (15h+)' : weeklyRhythm === 'moderate' ? 'Moderado (6–10h)' : 'Fluido (3–5h)'}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] text-[var(--color-text-muted)]">Áreas Seleccionadas</p>
                  <p className="mt-1 text-xs font-semibold text-[var(--color-text-primary)]">
                    {focusDomains.join(' · ')}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] text-[var(--color-text-muted)]">Smart Library Activa</p>
                  <p className="mt-1 font-mono text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                    {documents.length} {documents.length === 1 ? 'documento carregado' : 'documentos carregados'}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    PDF e TXT disponíveis imediatamente após entrar.
                  </p>
                </div>
              </div>
            </section>

            {/* Sovereign Credential / Passkey Card (Honest F1 active vs F2/F3 roadmap) */}
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                      Soberania de Dados e Credenciais
                    </h2>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Controlo de acesso e portabilidade da conta
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-status-success)]">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Activo Agora (Core F1)</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    Sessão protegida em memória, palavras-passe cifradas com scrypt, isolamento privado por conta e exportação JSON disponível nas Configurações.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold text-[var(--color-text-primary)]">
                    <span>Passkeys FIDO2 &amp; Chave Local</span>
                    <span className="font-mono text-[10px] font-medium text-[var(--color-text-muted)]">
                      Fase F2/F3
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    Autenticação biométrica WebAuthn e assinatura criptográfica local de portfólio serão integradas progressivamente nas próximas fases.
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
                  Linha de Base Inicial (Pré-Avaliação)
                </h2>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  Ponto de partida
                </span>
              </div>
              <div className="flex flex-col items-center rounded-xl bg-[var(--color-bg-subtle)] p-4">
                <svg viewBox="0 0 220 190" className="w-full max-w-[190px] h-auto" aria-label="Linha de base do heptágono cognitivo">
                  {[100, 68, 38].map((ring) => (
                    <polygon
                      key={ring}
                      points={buildBaselineHeptagon([ring, ring, ring, ring, ring, ring, ring], 110, 95, 70)}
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
                  A evolução completa por competência será calculada a partir das tuas leituras e revisões reais.
                </p>
              </div>
            </section>

            <section className="rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7DD3FC]">
                <BookOpen className="h-4 w-4" />
                <span>Espaço Pronto a Utilizar</span>
              </div>
              <h3 className="text-base font-bold text-white">
                Tudo pronto para iniciar a tua jornada na Kudula
              </h3>
              <p className="text-xs leading-relaxed text-slate-300">
                Ao concluir, entras directamente no Cockpit Principal com o teu perfil, preferências de retenção e documentos já sincronizados.
              </p>
            </section>
          </div>
        </div>
      )}
    </OnboardingShell>
  );
}
