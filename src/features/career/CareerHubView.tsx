import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  GraduationCap,
  Layers,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { ErrorState, LoadingSkeleton } from '@/src/components/ui/States';
import { getReadableApiError, kudulaApi } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import type {
  CareerHorizon,
  CareerHubOverview,
  CareerRoadmapScreenSpec,
  CompetencyCategory,
} from '@/src/types/contracts';

type CareerSectionTab = 'foundation' | 'competencies' | 'roadmap';
type WaveFilter = 'all' | CareerRoadmapScreenSpec['wave'];

const HORIZON_OPTIONS: Array<{ value: CareerHorizon; label: string; hint: string }> = [
  { value: 'exploring', label: 'A explorar caminhos', hint: 'Descoberta de áreas e afinidades' },
  { value: '12_months', label: 'Próximos 12 meses', hint: 'Consolidação prática e foco próximo' },
  { value: '3_years', label: 'Horizonte 3 anos', hint: 'Construção progressiva de especialização' },
  {
    value: 'career_transition',
    label: 'Transição de área',
    hint: 'Mudança estruturada de função ou domínio',
  },
];

const CATEGORY_LABELS: Record<CompetencyCategory, string> = {
  domain: 'Domínio / Área',
  technical: 'Técnica',
  analytical: 'Analítica',
  communication: 'Comunicação',
  leadership: 'Liderança & Gestão',
};

const PHASE_PREP_TIMELINE = [
  {
    phase: 'F1',
    status: 'Activo agora',
    active: true,
    title: 'Contexto, Interesses e Objectivos (Opcional)',
    detail:
      'Recolha leve e opcional de contexto académico/profissional, interesses e metas sem sobrecarregar o MVP.',
  },
  {
    phase: 'F2',
    status: 'Activo agora',
    active: true,
    title: 'Smart Library + Learning Studio como Fonte de Evidência',
    detail:
      'Documentos lidos, artefactos guardados, citações RAG verificadas e lições concluídas já ficam ligados à conta.',
  },
  {
    phase: 'F4',
    status: 'Planeado · MVP Pedagógico',
    active: false,
    title: 'Course Builder & Actividades Associadas a Competências',
    detail:
      'Cada curso e exercício criado no Learning Studio passará a mapear directamente competências do modelo MICK.',
  },
  {
    phase: 'F5',
    status: 'Planeado · Learning Intelligence 2.0',
    active: false,
    title: 'Smart Revision, Quizzes e IKC (Evidência de Domínio)',
    detail:
      'A evolução real em flashcards, quizzes e Índice de Conhecimento Kudula (IKC) alimentará o perfil de competências.',
  },
  {
    phase: 'F6',
    status: 'Planeado · Institutional & Community 3.0',
    active: false,
    title: 'Ecossistema Institucional e Necessidades de Parceiros',
    detail:
      'Exploração de requisitos de universidades e empresas sem desviar o foco do estudante/profissional individual.',
  },
  {
    phase: 'F7',
    status: 'Lançamento Career & Sovereign 4.0+',
    active: false,
    title: 'Career Hub Completo (MICK, Rotas, Credenciais & Entrevistas)',
    detail:
      'Arranque por orientação profissional e percursos (Onda 1); credenciais verificáveis e candidaturas apenas com parceiros reais.',
  },
];

export function CareerHubView() {
  const { user, navigate, openDocumentInStudio, pushToast } = useApp();

  const [overview, setOverview] = useState<CareerHubOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [activeTab, setActiveTab] = useState<CareerSectionTab>('foundation');
  const [waveFilter, setWaveFilter] = useState<WaveFilter>('all');

  // Editable Career Foundation state (persisted via PATCH /api/v1/career/profile)
  const [currentRoleOrStage, setCurrentRoleOrStage] = useState('');
  const [targetRoleOrDirection, setTargetRoleOrDirection] = useState('');
  const [horizon, setHorizon] = useState<CareerHorizon>('exploring');
  const [careerInterests, setCareerInterests] = useState<string[]>([]);
  const [newInterest, setNewInterest] = useState('');
  const [futureSelfNote, setFutureSelfNote] = useState('');

  // Editable competency seeds (persisted to backend, zero fake scores)
  const [newCompName, setNewCompName] = useState('');
  const [newCompCategory, setNewCompCategory] = useState<CompetencyCategory>('domain');
  const [newCompDiscipline, setNewCompDiscipline] = useState('');

  const hydrateFromOverview = useCallback((data: CareerHubOverview) => {
    setOverview(data);
    setCurrentRoleOrStage(data.profile.currentRoleOrStage);
    setTargetRoleOrDirection(data.profile.targetRoleOrDirection);
    setHorizon(data.profile.horizon);
    setCareerInterests(data.profile.careerInterests);
    setFutureSelfNote(data.profile.futureSelfNote);
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await kudulaApi.getCareerOverview();
      hydrateFromOverview(res.data);
    } catch (err) {
      setLoadError(
        getReadableApiError(err, 'Não foi possível carregar a base arquitectural do Career Hub.'),
      );
    } finally {
      setLoading(false);
    }
  }, [hydrateFromOverview]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSaveFoundation = async () => {
    setSaving(true);
    try {
      const res = await kudulaApi.updateCareerProfile({
        currentRoleOrStage,
        targetRoleOrDirection,
        horizon,
        careerInterests,
        futureSelfNote,
      });
      hydrateFromOverview(res.data);
      pushToast({
        tone: 'success',
        title: 'Base de carreira guardada',
        description:
          'Os teus objectivos e interesses foram persistidos na conta e ficam prontos para as fases F4–F7.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao guardar base de carreira',
        description: getReadableApiError(err, 'Tente novamente.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddInterest = () => {
    const cleaned = newInterest.trim();
    if (!cleaned) return;
    if (careerInterests.some((i) => i.toLowerCase() === cleaned.toLowerCase())) {
      setNewInterest('');
      return;
    }
    if (careerInterests.length >= 12) {
      pushToast({
        tone: 'warning',
        title: 'Limite de interesses atingido',
        description: 'Podes registar até 12 áreas de interesse prioritárias.',
      });
      return;
    }
    setCareerInterests((prev) => [...prev, cleaned]);
    setNewInterest('');
  };

  const handleRemoveInterest = (label: string) => {
    setCareerInterests((prev) => prev.filter((item) => item !== label));
  };

  const handleAddCompetency = async () => {
    const cleanedName = newCompName.trim();
    if (cleanedName.length < 2 || !overview) return;

    const existingList = overview.profile.priorityCompetencies;
    if (existingList.length >= 12) {
      pushToast({
        tone: 'warning',
        title: 'Limite de competências-semente atingido',
        description: 'Podes mapear até 12 competências prioritárias nesta base.',
      });
      return;
    }

    const linkedDisciplines = newCompDiscipline
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const res = await kudulaApi.updateCareerProfile({
        priorityCompetencies: [
          ...existingList.map((c) => ({
            id: c.id,
            name: c.name,
            category: c.category,
            linkedDisciplines: c.linkedDisciplines,
            notes: c.notes,
          })),
          {
            name: cleanedName,
            category: newCompCategory,
            linkedDisciplines: linkedDisciplines.length > 0 ? linkedDisciplines : [cleanedName],
          },
        ],
      });
      hydrateFromOverview(res.data);
      setNewCompName('');
      setNewCompDiscipline('');
      pushToast({
        tone: 'success',
        title: 'Competência adicionada à semente MICK',
        description: `"${cleanedName}" já está ligada ao teu mapa de evidências reais.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao adicionar competência',
        description: getReadableApiError(err, 'Tente novamente.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveCompetency = async (compId: string) => {
    if (!overview) return;
    setSaving(true);
    try {
      const remaining = overview.profile.priorityCompetencies
        .filter((c) => c.id !== compId)
        .map((c) => ({
          id: c.id,
          name: c.name,
          category: c.category,
          linkedDisciplines: c.linkedDisciplines,
          notes: c.notes,
        }));
      const res = await kudulaApi.updateCareerProfile({ priorityCompetencies: remaining });
      hydrateFromOverview(res.data);
      pushToast({
        tone: 'info',
        title: 'Competência removida',
        description: 'O teu mapa inicial de competências foi actualizado.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao remover competência',
        description: getReadableApiError(err, 'Tente novamente.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const filteredScreens = useMemo(() => {
    if (!overview) return [];
    if (waveFilter === 'all') return overview.f7Screens;
    return overview.f7Screens.filter((s) => s.wave === waveFilter);
  }, [overview, waveFilter]);

  if (loading) {
    return (
      <div className="space-y-4 py-6">
        <LoadingSkeleton rows={4} />
        <LoadingSkeleton rows={3} />
      </div>
    );
  }

  if (loadError || !overview) {
    return (
      <div className="py-12">
        <ErrorState
          title="Falha ao abrir o Career Hub"
          description={loadError || 'Erro inesperado ao carregar dados.'}
          onRetry={() => void loadOverview()}
        />
      </div>
    );
  }

  const isMinorSafe = overview.minorSafeFraming;
  const totalEvidence =
    overview.evidenceSummary.readyDocuments +
    overview.evidenceSummary.savedArtifacts +
    overview.evidenceSummary.completedLessons;

  return (
    <div className="space-y-6 pb-8">
      {/* Header Banner — Honest Roadmap Positioning + Strategic Mission */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-2.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-bg-navy)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                <Compass className="h-3 w-3 text-[var(--color-accent-cyan-soft)]" />
                FASE F7 · BASE ARQUITECTURAL PREPARADA
              </span>
              {isMinorSafe && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-status-success)]/30 bg-[var(--color-status-success-bg)] px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--color-status-success)]">
                  <ShieldCheck className="h-3 w-3" />
                  Modo Seguro · Orientação Vocacional
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {isMinorSafe
                ? 'Orientação Vocacional & Futuro Académico'
                : 'Career Hub — Arquitectura de Competências e Percursos'}
            </h1>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
              {isMinorSafe
                ? 'A experiência completa do Career Hub será lançada na Fase F7. Desde já, podes registar opcionalmente os teus interesses e ver como os documentos e estudos que fazes no Learning Studio constroem a base do teu percurso académico futuro.'
                : 'O Career Hub entra em pleno na Fase F7 (Career & Sovereign 4.0+), após consolidarmos aprendizagem activa (F4), evidências/IKC (F5) e ecossistema institucional (F6). Esta base já recolhe opcionalmente o teu contexto, mapeia competências-semente e agrega evidências reais do Learning Studio — sem recriar dados mais tarde.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => navigate('import')}
            >
              Importar Fontes
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Layers className="h-3.5 w-3.5" />}
              onClick={() => navigate('studio')}
            >
              Estudar no Learning Studio
            </Button>
          </div>
        </div>

        {/* Real Evidence Snapshot Strip (100% real counts from server, zero fabricated scores) */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5 border-t border-[var(--color-border-default)]">
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
              Fontes Prontas (F1)
            </p>
            <p className="mt-1 text-xl font-bold text-[var(--color-text-primary)] tabular-nums">
              {overview.evidenceSummary.readyDocuments}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              {overview.evidenceSummary.mappedDisciplines.length} área(s) activas
            </p>
          </div>

          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
              Evidências Studio (F2)
            </p>
            <p className="mt-1 text-xl font-bold text-[var(--color-text-primary)] tabular-nums">
              {overview.evidenceSummary.savedArtifacts + overview.evidenceSummary.completedLessons}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              {overview.evidenceSummary.savedArtifacts} artefacto(s) ·{' '}
              {overview.evidenceSummary.completedLessons} lição(ões)
            </p>
          </div>

          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
              Competências-Semente
            </p>
            <p className="mt-1 text-xl font-bold text-[var(--color-text-primary)] tabular-nums">
              {overview.profile.priorityCompetencies.length}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              Contrato MICK preparado
            </p>
          </div>

          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
              Índice IKC & Badges
            </p>
            <p className="mt-1 text-sm font-bold text-[var(--color-action-primary)]">
              F5 (IKC) · F7 (Badges)
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              Sem pontuações simuladas
            </p>
          </div>
        </div>
      </section>

      {/* Strategic Value Chain: Learning Studio -> Aprendizagem -> Evidências -> Competências -> Career Hub -> Oportunidades */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              Ligação Estratégica da Kudula: do Estudo às Oportunidades
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              O Career Hub não é um módulo isolado: transforma o conhecimento e as evidências
              construídas no Learning Studio em orientação e provas reais de competência.
            </p>
          </div>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Fluxo progressivo F1 → F7
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-2.5">
          {overview.chainStages.map((stage) => {
            const isActive = stage.status === 'active';
            const isBuilding = stage.status === 'building';
            return (
              <div
                key={stage.id}
                className={`relative rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                  isActive
                    ? 'border-[var(--color-action-primary)]/40 bg-[var(--color-bg-container)]/40'
                    : isBuilding
                      ? 'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]'
                      : 'border-dashed border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-md font-mono text-[10px] font-bold ${
                        isActive
                          ? 'bg-[var(--color-action-primary)] text-white'
                          : isBuilding
                            ? 'bg-[var(--color-bg-navy)] text-white'
                            : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)] border border-[var(--color-border-default)]'
                      }`}
                    >
                      {stage.step}
                    </span>
                    <span
                      className={`font-mono text-[9px] font-semibold uppercase tracking-wider ${
                        isActive
                          ? 'text-[var(--color-action-primary)]'
                          : isBuilding
                            ? 'text-[var(--color-text-primary)]'
                            : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      {stage.phaseRange}
                    </span>
                  </div>

                  <p className="text-xs font-bold text-[var(--color-text-primary)]">
                    {stage.title}
                  </p>
                  <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                    {stage.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-[var(--color-border-default)]/70">
                  <p className="font-mono text-[10px] font-semibold text-[var(--color-text-primary)] truncate">
                    {stage.realMetricLabel}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--color-border-default)] pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('foundation')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'foundation'
              ? 'bg-[var(--color-bg-navy)] text-white'
              : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-default)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <Target className="h-3.5 w-3.5" />
          <span>1. Perfil & Metas (Activo F1/F2)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('competencies')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'competencies'
              ? 'bg-[var(--color-bg-navy)] text-white'
              : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-default)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          <span>
            2. Competências & Evidências ({overview.profile.priorityCompetencies.length} ·{' '}
            {totalEvidence})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('roadmap')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'roadmap'
              ? 'bg-[var(--color-bg-navy)] text-white'
              : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-default)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <Briefcase className="h-3.5 w-3.5" />
          <span>3. Arquitectura F7 (13 Ecrãs SCR-127..141)</span>
        </button>
      </div>

      {/* TAB 1: Optional F1/F2 Context, Interests & Future Self Seed */}
      {activeTab === 'foundation' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  {isMinorSafe
                    ? 'Contexto Escolar & Interesses Vocacionais (Opcional)'
                    : 'Contexto Académico / Profissional & Direcção (Opcional)'}
                </h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Estes dados opcionais ficam guardados na tua conta e alimentam automaticamente os
                  futuros módulos de orientação (F4–F7) sem teres de preencher tudo de novo.
                </p>
              </div>
              <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                Perfil: {user?.profileType}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {isMinorSafe
                    ? 'Ano escolar / Área actual'
                    : 'Contexto académico ou função actual'}
                </span>
                <input
                  type="text"
                  value={currentRoleOrStage}
                  onChange={(e) => setCurrentRoleOrStage(e.target.value)}
                  maxLength={160}
                  placeholder={
                    isMinorSafe
                      ? 'Ex.: 11.ª Classe · Ciências Físicas e Biológicas'
                      : 'Ex.: Estudante de Engenharia Informática / Analista Financeiro'
                  }
                  className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {isMinorSafe
                    ? 'Curso ou área futura que gostarias de explorar'
                    : 'Direcção profissional ou papel-alvo'}
                </span>
                <input
                  type="text"
                  value={targetRoleOrDirection}
                  onChange={(e) => setTargetRoleOrDirection(e.target.value)}
                  maxLength={160}
                  placeholder={
                    isMinorSafe
                      ? 'Ex.: Medicina, Engenharia Civil, Economia ou Ainda a explorar'
                      : 'Ex.: Engenheiro de Dados, Gestor de Risco, Docente Universitário'
                  }
                  className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </label>
            </div>

            {/* Horizon selector */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                Horizonte de evolução
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {HORIZON_OPTIONS.map((opt) => {
                  const selected = horizon === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setHorizon(opt.value)}
                      className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]/60'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:border-[var(--color-border-strong)]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[var(--color-text-primary)]">
                        {opt.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                        {opt.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interests tags */}
            <div className="space-y-2.5">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                Áreas de interesse (sincronizadas com o teu onboarding)
              </span>
              <div className="flex flex-wrap gap-2">
                {careerInterests.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-primary)]"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveInterest(item)}
                      aria-label={`Remover interesse ${item}`}
                      className="text-[var(--color-text-muted)] hover:text-[var(--color-status-error)] cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {careerInterests.length === 0 && (
                  <span className="text-xs text-[var(--color-text-muted)]">
                    Nenhum interesse registado ainda. Adiciona áreas abaixo se desejares.
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newInterest}
                  onChange={(e) => setNewInterest(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddInterest();
                    }
                  }}
                  maxLength={80}
                  placeholder="Adicionar área de interesse (ex.: Inteligência Artificial, Finanças, Saúde Pública)..."
                  className="flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={handleAddInterest}
                >
                  Adicionar
                </Button>
              </div>
            </div>

            {/* Future Self Note Seed (SCR-129 / SCR-130) */}
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                  Nota «Future Self» — Objectivo de médio/longo prazo (opcional)
                </span>
                <span className="font-mono text-[10px] text-[var(--color-action-primary)]">
                  Semente para SCR-129 & SCR-130 (F7)
                </span>
              </div>
              <textarea
                rows={4}
                value={futureSelfNote}
                onChange={(e) => setFutureSelfNote(e.target.value)}
                maxLength={1000}
                placeholder={
                  isMinorSafe
                    ? 'Escreve o que gostarias de dominar ou alcançar nos próximos anos de estudo...'
                    : 'Descreve que competências queres consolidar e que tipo de problemas profissionais queres resolver nos próximos 1 a 3 anos...'
                }
                className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none resize-y"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--color-border-default)]">
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                Última actualização:{' '}
                {new Date(overview.profile.updatedAt).toLocaleString('pt-PT', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <Button
                variant="primary"
                size="sm"
                loading={saving}
                leftIcon={<Save className="h-3.5 w-3.5" />}
                onClick={() => void handleSaveFoundation()}
              >
                Guardar Base de Carreira
              </Button>
            </div>
          </div>

          {/* Right Column: Progressive Preparation Strategy */}
          <aside className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--color-action-primary)]" />
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                Preparação Progressiva sem Desviar do MVP
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Em vez de lançar recomendações genéricas sem base real, cada fase da Kudula alimenta
              os contratos deste Career Hub de forma incremental:
            </p>

            <ol className="space-y-3">
              {PHASE_PREP_TIMELINE.map((step) => (
                <li
                  key={step.phase}
                  className={`rounded-xl border p-3 ${
                    step.active
                      ? 'border-[var(--color-action-primary)]/35 bg-[var(--color-bg-container)]/40'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[var(--color-text-primary)]">
                      Fase {step.phase}
                    </span>
                    <span
                      className={`font-mono text-[9px] font-semibold uppercase tracking-wider ${
                        step.active
                          ? 'text-[var(--color-action-primary)]'
                          : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      {step.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[var(--color-text-primary)]">
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                    {step.detail}
                  </p>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      )}

      {/* TAB 2: Competency Seed (MICK Contract) + Live Learning Evidence */}
      {activeTab === 'competencies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Competency Seeds */}
          <div className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  Competências-Semente (Contrato MICK · F4/F5/F7)
                </h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Cada competência cruza automaticamente com as fontes e artefactos reais do teu
                  Learning Studio. A validação formal e pontuação IKC entram nas fases F4 e F5.
                </p>
              </div>
              <span className="rounded-md bg-[var(--color-bg-subtle)] border border-[var(--color-border-default)] px-2 py-1 font-mono text-[10px] font-semibold text-[var(--color-text-muted)]">
                {overview.competencyReadiness.length} / 12 mapeadas
              </span>
            </div>

            {/* Add competency form */}
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 space-y-3">
              <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                Adicionar nova competência ao teu mapa
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  maxLength={100}
                  placeholder="Nome da competência (ex.: Análise Financeira)"
                  className="sm:col-span-2 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <select
                  value={newCompCategory}
                  onChange={(e) => setNewCompCategory(e.target.value as CompetencyCategory)}
                  className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 py-2 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  {(Object.keys(CATEGORY_LABELS) as CompetencyCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newCompDiscipline}
                  onChange={(e) => setNewCompDiscipline(e.target.value)}
                  maxLength={120}
                  placeholder="Disciplinas/fontes relacionadas separadas por vírgula (opcional)"
                  className="flex-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={saving}
                  disabled={newCompName.trim().length < 2}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => void handleAddCompetency()}
                >
                  Mapear Competência
                </Button>
              </div>
            </div>

            {/* Competency cards */}
            <div className="space-y-2.5">
              {overview.competencyReadiness.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] p-6 text-center">
                  <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                    Ainda não tens competências mapeadas.
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    Adiciona acima 2 ou 3 competências-alvo para ligar ao teu estudo actual.
                  </p>
                </div>
              ) : (
                overview.competencyReadiness.map((item) => (
                  <div
                    key={item.competency.id}
                    className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-[var(--color-text-primary)]">
                            {item.competency.name}
                          </p>
                          <span className="rounded-md bg-[var(--color-bg-subtle)] border border-[var(--color-border-default)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-text-secondary)]">
                            {CATEGORY_LABELS[item.competency.category]}
                          </span>
                          <span className="rounded-md bg-[var(--color-bg-container)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                            {item.realEvidenceCount}{' '}
                            {item.realEvidenceCount === 1 ? 'evidência real' : 'evidências reais'}
                          </span>
                        </div>
                        {item.competency.linkedDisciplines.length > 0 && (
                          <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                            Disciplinas ligadas: {item.competency.linkedDisciplines.join(' · ')}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleRemoveCompetency(item.competency.id)}
                        aria-label={`Remover competência ${item.competency.name}`}
                        className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-status-error-bg)] hover:text-[var(--color-status-error)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {item.matchedSourceTitles.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {item.matchedSourceTitles.map((src) => (
                          <span
                            key={src}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--color-bg-surface)] border border-[var(--color-border-default)] px-2 py-0.5 text-[11px] text-[var(--color-text-secondary)]"
                          >
                            <CheckCircle2 className="h-3 w-3 text-[var(--color-status-success)] shrink-0" />
                            <span className="truncate max-w-[220px]">{src}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        Ainda sem documentos ou artefactos associados — importa fontes ou cria um
                        artefacto no Learning Studio nesta área.
                      </p>
                    )}

                    <p className="font-mono text-[10px] text-[var(--color-text-muted)] pt-1 border-t border-[var(--color-border-default)]/60">
                      Próxima evolução: {item.nextPhaseUnlock}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right: Live Evidence Stream from F1/F2 */}
          <div className="lg:col-span-5 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  Evidências Reais Recolhidas (F1–F2)
                </h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Registos reais da tua biblioteca e do Learning Studio que servirão de base às
                  evidências verificadas na F5.
                </p>
              </div>
            </div>

            {overview.evidenceSignals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-6 text-center space-y-3">
                <GraduationCap className="mx-auto h-7 w-7 text-[var(--color-action-primary)]" />
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[var(--color-text-primary)]">
                    Ainda sem evidências de estudo registadas
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Importa um PDF/TXT na Smart Library ou guarda o primeiro artefacto/lição no
                    Learning Studio para começar a construir a tua base de evidências.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate('import')}
                  >
                    Importar Fonte
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => navigate('studio')}
                  >
                    Abrir Learning Studio
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {overview.evidenceSignals.map((sig) => (
                  <div
                    key={sig.id}
                    className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                        {sig.kind === 'document' ? (
                          <FileText className="h-3.5 w-3.5" />
                        ) : sig.kind === 'studio_artifact' ? (
                          <Sparkles className="h-3.5 w-3.5" />
                        ) : (
                          <BookOpen className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                          {sig.title}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          {sig.kind === 'document'
                            ? 'Fonte Smart Library'
                            : sig.kind === 'studio_artifact'
                              ? 'Artefacto Studio'
                              : 'Lição Concluída'}{' '}
                          · {sig.discipline} · {sig.sourcePhase}
                        </p>
                        {sig.matchedCompetencies.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {sig.matchedCompetencies.map((mc) => (
                              <span
                                key={mc}
                                className="rounded bg-[var(--color-bg-container)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]"
                              >
                                {mc}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {sig.kind === 'document' ? (
                      <button
                        type="button"
                        onClick={() => openDocumentInStudio(sig.sourceRefId)}
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                      >
                        <span>Studio</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigate('studio')}
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                      >
                        <span>Ver</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Canonical 13-Screen F7 Roadmap Blueprint */}
      {activeTab === 'roadmap' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  Mapa Arquitectural da Fase F7 — Career & Sovereign 4.0+ (13 Ecrãs)
                </h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Seguindo a recomendação estratégica, o lançamento da F7 começa por orientação
                  profissional, MICK e percursos (Onda 1); candidaturas reais, badges verificáveis e
                  entrevistas (Ondas 2 e 3) entram apenas quando existirem evidências validadas (F5)
                  e parceiros reais (F6).
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all' as const, label: 'Todos (13)' },
                  { id: 'wave_1_orientation' as const, label: 'Onda 1 · Orientação (5)' },
                  { id: 'wave_2_credentials' as const, label: 'Onda 2 · Credenciais (3)' },
                  { id: 'wave_3_interviews' as const, label: 'Onda 3 · Entrevistas (5)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setWaveFilter(opt.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                      waveFilter === opt.id
                        ? 'bg-[var(--color-action-primary)] text-white'
                        : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] border border-[var(--color-border-default)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredScreens.map((screen) => {
                const seeded = screen.status === 'architecture_seeded';
                return (
                  <div
                    key={screen.code}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      seeded
                        ? 'border-[var(--color-action-primary)]/40 bg-[var(--color-bg-container)]/35'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                          {screen.code}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                            seeded
                              ? 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success)]'
                              : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)]'
                          }`}
                        >
                          {seeded ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Contrato Preparado</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" />
                              <span>Planeado F7</span>
                            </>
                          )}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                        {screen.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                        {screen.summary}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--color-border-default)]/70">
                      <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                        {screen.waveLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--color-text-secondary)]">
                        <Clock className="h-3 w-3" />
                        Dep.: {screen.prerequisitePhases.join(', ')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
