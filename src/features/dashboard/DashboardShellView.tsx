import React, { useMemo, useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  Flame,
  Layers,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '@/src/stores/appContext';

function formatPtDate(): string {
  try {
    const formatted = new Intl.DateTimeFormat('pt-PT', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    return 'Hoje';
  }
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 19) return 'Boa tarde';
  return 'Boa noite';
}

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (diffMin < 1) return 'Agora mesmo';
  if (diffMin < 60) return `Há ${diffMin} min`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `Há ${diffHours}h`;
  const diffDays = Math.round(diffHours / 24);
  return `Há ${diffDays}d`;
}

/**
 * Computes 7 vertices for a clean SVG heptagon radar reflecting study coverage
 */
function buildRadarPolygon(values: number[], cx: number, cy: number, maxR: number): string {
  return values
    .map((val, idx) => {
      const angle = (Math.PI * 2 * idx) / values.length - Math.PI / 2;
      const r = (Math.max(12, Math.min(100, val)) / 100) * maxR;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export function DashboardShellView() {
  const {
    user,
    activeWorkspace,
    documents,
    navigate,
    openDocumentReader,
    openOnboarding,
    onboardingBannerDismissed,
    dismissOnboardingBanner,
  } = useApp();

  const onboardingPending =
    Boolean(user?.onboarding) && user!.onboarding.status !== 'completed';
  const showOnboardingResume = onboardingPending && !onboardingBannerDismissed;
  const totalOnboardingSteps = user?.profileType === 'university' ? 3 : 4;
  const currentOnboardingStep = Math.min(
    totalOnboardingSteps,
    Math.max(1, user?.onboarding?.currentStep ?? 1),
  );

  const carouselRef = useRef<HTMLDivElement | null>(null);

  const readyDocs = useMemo(() => documents.filter((d) => d.status === 'ready'), [documents]);
  const failedDocs = useMemo(() => documents.filter((d) => d.status === 'failed'), [documents]);
  const pdfCount = useMemo(() => documents.filter((d) => d.format === 'pdf').length, [documents]);
  const txtCount = useMemo(() => documents.filter((d) => d.format === 'txt').length, [documents]);

  const totalWords = useMemo(
    () => readyDocs.reduce((acc, d) => acc + d.wordCount, 0),
    [readyDocs],
  );

  const avgReadingProgress = useMemo(() => {
    if (readyDocs.length === 0) return 0;
    const sum = readyDocs.reduce((acc, d) => acc + d.readingProgress, 0);
    return Math.round(sum / readyDocs.length);
  }, [readyDocs]);

  const disciplineMetrics = useMemo(() => {
    if (documents.length === 0) {
      return [
        { label: 'Acervo Digital (PDF / TXT)', value: 0 },
        { label: 'Leitura Activa Iniciada', value: 0 },
        { label: 'Consistência de Estudo', value: 15 },
        { label: 'Organização por Disciplina', value: 0 },
        { label: 'Indexação de Conteúdos', value: 0 },
        { label: 'Prontidão de Revisão', value: 10 },
      ];
    }

    const byDiscipline = new Map<string, { count: number; totalProgress: number }>();
    for (const d of documents) {
      const entry = byDiscipline.get(d.discipline) ?? { count: 0, totalProgress: 0 };
      entry.count += 1;
      entry.totalProgress += d.status === 'ready' ? Math.max(20, d.readingProgress) : 10;
      byDiscipline.set(d.discipline, entry);
    }

    const items = Array.from(byDiscipline.entries())
      .map(([label, stat]) => ({
        label,
        value: Math.round(stat.totalProgress / stat.count),
      }))
      .slice(0, 6);

    if (items.length < 4) {
      items.push({
        label: 'Taxa de Ingestão Sem Erros',
        value: Math.round((readyDocs.length / documents.length) * 100),
      });
      items.push({
        label: 'Progresso Médio de Leitura',
        value: avgReadingProgress,
      });
    }
    return items.slice(0, 6);
  }, [documents, readyDocs.length, avgReadingProgress]);

  const radarValues = useMemo(() => {
    const base = disciplineMetrics.map((m) => m.value);
    while (base.length < 7) {
      base.push(documents.length > 0 ? Math.max(25, avgReadingProgress) : 18);
    }
    return base.slice(0, 7);
  }, [disciplineMetrics, documents.length, avgReadingProgress]);

  const latestDoc = documents[0] ?? null;
  const unreadDocs = useMemo(
    () => readyDocs.filter((d) => d.readingProgress < 100),
    [readyDocs],
  );

  // Weekly consistency strip (real current weekday highlighted)
  const todayIdx = (new Date().getDay() + 6) % 7; // 0 = Mon .. 6 = Sun
  const weekDays = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

  const scrollCarousel = (dir: 'left' | 'right') => {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({
      left: dir === 'left' ? -300 : 300,
      behavior: 'smooth',
    });
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Resume Onboarding Card when deferred or in progress */}
      {showOnboardingResume && (
        <section className="rounded-2xl border border-[var(--color-action-primary)]/35 bg-[var(--color-bg-subtle)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-bg-container-high)] text-[var(--color-action-primary)]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-action-primary)]">
                Calibração inicial pendente ·{' '}
                {user?.profileType === 'general_education'
                  ? `Ensino Geral · Passo ${currentOnboardingStep} de 4`
                  : user?.profileType === 'autodidact'
                    ? `Autodidata · Passo ${currentOnboardingStep} de 4`
                    : user?.profileType === 'professional'
                      ? `Profissional / Executivo · Passo ${currentOnboardingStep} de 4`
                      : 'Universitário · 3 Pilares'}
              </p>
              <p className="mt-0.5 text-sm font-bold text-[var(--color-text-primary)]">
                Retoma a configuração do teu espaço de aprendizagem
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                O teu progresso parcial foi guardado. Podes concluir agora ou ajustar mais tarde nas Configurações.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openOnboarding()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Retomar Calibração</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={dismissOnboardingBanner}
              aria-label="Dispensar aviso de calibração"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* ROW 1: Welcome Hero + Deep Navy Tutor Kudu Insight (Strict SCR-07 layout) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 8-col Welcome Card */}
        <div className="lg:col-span-8 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
              <span className="h-2 w-2 rounded-full bg-[var(--color-accent-cyan-soft)]" />
              <span>
                ESPAÇO DE TRABALHO ACTIVO · {activeWorkspace?.name ?? 'Workspace Principal'}
              </span>
            </div>

            <h1 className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {getGreeting()}, {user?.name ?? 'Estudante'}
            </h1>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              {formatPtDate()} ·{' '}
              <strong className="font-semibold text-[var(--color-text-primary)]">
                {user?.institution ?? 'Kudula Core 1.0'}
              </strong>
              {user?.courseOrFocus ? ` (${user.courseOrFocus})` : ''}
              {user?.safetyProfile?.minorSafeMode ? ' · Modo Seguro Activo' : ''}
            </p>
          </div>

          {/* 3 Compact Metric Pills */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-center gap-3 rounded-xl bg-[var(--color-bg-subtle)] px-3.5 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-container)] text-[var(--color-action-primary)]">
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                  Fontes na Biblioteca
                </p>
                <p className="text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                  {documents.length} {documents.length === 1 ? 'documento' : 'documentos'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl bg-[var(--color-bg-subtle)] px-3.5 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-container)] text-[var(--color-action-primary)]">
                <BookOpen className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                  Leitura Média
                </p>
                <p className="text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                  {avgReadingProgress}% concluído
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl bg-[var(--color-bg-subtle)] px-3.5 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-container)] text-[var(--color-action-primary)]">
                <Layers className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                  Texto Indexado
                </p>
                <p className="text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                  {totalWords.toLocaleString('pt-PT')} palavras
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right 4-col Deep Navy Tutor Kudu Card */}
        <div className="lg:col-span-4 rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white shadow-sm flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#39B8FD]">
                <Sparkles className="h-3 w-3" />
                TUTOR KUDU · COPILOTO
              </span>
              <span className="font-mono text-[10px] text-slate-400">CORE F1</span>
            </div>

            <h2 className="mt-4 text-base font-bold text-white">
              {failedDocs.length > 0
                ? 'Documento aguarda reprocessamento'
                : latestDoc
                  ? 'Retomar leitura da biblioteca'
                  : 'Comece a construir a sua biblioteca'}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {failedDocs.length > 0
                ? `"${failedDocs[0].title}" encontrou uma falha na Etapa 02. Pode reprocessar o ficheiro agora mesmo ou consultar o detalhe do erro.`
                : latestDoc
                  ? `"${latestDoc.title}" está pronto com ${latestDoc.wordCount.toLocaleString('pt-PT')} palavras extraídas (${latestDoc.readingProgress}% lido). Retome de onde parou.`
                  : 'Importe o seu primeiro ficheiro PDF ou apontamento TXT. A Kudula extrai o texto, guarda na sua conta e permite recuperar em qualquer sessão.'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              {latestDoc ? formatRelativeTime(latestDoc.updatedAt) : 'Pronto a importar'}
            </span>
            <button
              type="button"
              onClick={() => {
                if (failedDocs.length > 0) {
                  openDocumentReader(failedDocs[0].id);
                } else if (latestDoc) {
                  openDocumentReader(latestDoc.id);
                } else {
                  navigate('import');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#006591] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0079ad] transition-colors cursor-pointer"
            >
              <span>
                {failedDocs.length > 0
                  ? 'Inspecionar Erro'
                  : latestDoc
                    ? 'Abrir Leitor'
                    : 'Importar PDF/TXT'}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* ROW 2: Study Mastery Matrix (8-col) + Library Summary & Consistency (4-col) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 8-col Radar + Bars Card */}
        <div className="lg:col-span-8 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                MATRIZ DE CONHECIMENTO · COBERTURA DA BIBLIOTECA
              </p>
              <h2 className="mt-1 text-lg font-bold text-[var(--color-text-primary)]">
                Heptágono Cognitivo &amp; Progresso por Disciplina
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-bg-subtle)] px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
              {readyDocs.length} {readyDocs.length === 1 ? 'fonte pronta' : 'fontes prontas'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* SVG Heptagon */}
            <div className="md:col-span-5 flex flex-col items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] p-4">
              <svg viewBox="0 0 220 200" className="w-full max-w-[210px] h-auto">
                {[100, 72, 44].map((ring) => (
                  <polygon
                    key={ring}
                    points={buildRadarPolygon([ring, ring, ring, ring, ring, ring, ring], 110, 96, 74)}
                    fill="none"
                    stroke="var(--color-border-strong)"
                    strokeWidth="0.9"
                    strokeOpacity="0.45"
                  />
                ))}
                <polygon
                  points={buildRadarPolygon(radarValues, 110, 96, 74)}
                  fill="var(--color-accent-cyan-soft)"
                  fillOpacity="0.22"
                  stroke="var(--color-action-primary)"
                  strokeWidth="2"
                />
                {radarValues.map((val, idx) => {
                  const angle = (Math.PI * 2 * idx) / radarValues.length - Math.PI / 2;
                  const r = (Math.max(12, Math.min(100, val)) / 100) * 74;
                  const x = 110 + Math.cos(angle) * r;
                  const y = 96 + Math.sin(angle) * r;
                  return (
                    <circle
                      key={idx}
                      cx={x}
                      cy={y}
                      r="3"
                      fill="var(--color-action-primary)"
                    />
                  );
                })}
              </svg>
              <span className="mt-1 font-mono text-[10px] text-[var(--color-text-muted)]">
                Projecção Multidimensional da Biblioteca
              </span>
            </div>

            {/* Horizontal Progress Bars */}
            <div className="md:col-span-7 space-y-3.5">
              {disciplineMetrics.map((metric) => (
                <div key={metric.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--color-text-primary)] truncate pr-2">
                      {metric.label}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)] tabular-nums">
                      {metric.value} / 100
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-bg-container)]">
                    <div
                      className="h-full rounded-full bg-[var(--color-action-primary)] transition-all duration-300"
                      style={{ width: `${Math.max(4, metric.value)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right 4-col Stacked Cards */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          {/* Library Health Card */}
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 shadow-xs flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  SMART LIBRARY · ESTADO DO ACERVO
                </p>
                <BookOpen className="h-4 w-4 text-[var(--color-action-primary)]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
                  {documents.length}
                </span>
                <span className="font-mono text-xs text-[var(--color-text-muted)]">
                  fontes guardadas
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                {pdfCount} PDF · {txtCount} Texto (TXT) · {failedDocs.length} com erro
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-xs">
              <span className="font-medium text-[var(--color-text-secondary)]">
                Persistência de Sessão
              </span>
              <span className="font-mono text-[11px] font-semibold text-[var(--color-status-success)]">
                Activa · Privada
              </span>
            </div>
          </div>

          {/* Weekly Consistency Card */}
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3.5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                CONSISTÊNCIA SEMANAL
              </p>
              <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                Sessão Activa
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {weekDays.map((day, idx) => {
                const isToday = idx === todayIdx;
                const isPastActive = idx < todayIdx && documents.length > 0 && idx >= Math.max(0, todayIdx - 2);
                return (
                  <div key={`${day}-${idx}`} className="flex flex-col items-center gap-1.5">
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      {day}
                    </span>
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-semibold ${
                        isToday
                          ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)] shadow-xs'
                          : isPastActive
                            ? 'bg-[var(--color-bg-container-high)] text-[var(--color-action-primary)]'
                            : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)]'
                      }`}
                    >
                      {isToday || isPastActive ? <Check className="h-3.5 w-3.5" /> : '–'}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3.5 flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
              <span>
                Perfil:{' '}
                <strong className="font-semibold text-[var(--color-text-primary)]">
                  {user?.profileType === 'general_education'
                    ? 'Ensino Geral'
                    : user?.profileType === 'autodidact'
                      ? 'Autodidata'
                      : user?.profileType === 'professional'
                        ? 'Profissional'
                        : 'Universitário'}
                </strong>
              </span>
              <Flame className="h-4 w-4 text-[var(--color-action-primary)]" />
            </div>
          </div>
        </div>
      </section>

      {/* ROW 3: Matriz Tripartite de Ações Prioritárias */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[var(--color-action-primary)]" />
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Matriz Tripartite de Ações Prioritárias
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
            Priorização baseada no estado real dos teus documentos
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Column 1: Red Top Border — Immediate Actions */}
          <div className="rounded-2xl border border-[var(--color-border-default)] border-t-[3px] border-t-[var(--color-status-error)] bg-[var(--color-bg-surface)] p-4 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-status-error)]">
                • AÇÕES IMEDIATAS
              </span>
              <span className="rounded bg-[var(--color-status-error-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-status-error)]">
                {failedDocs.length > 0 ? `${failedDocs.length} alerta` : 'Em dia'}
              </span>
            </div>

            {failedDocs.length > 0 ? (
              failedDocs.slice(0, 2).map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-xl border border-[var(--color-status-error)]/25 bg-[var(--color-bg-subtle)] p-3.5 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-status-error)]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{doc.title}</span>
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary)] line-clamp-2">
                    {doc.errorMessage || 'Erro na extracção de texto. Reprocesse para recuperar.'}
                  </p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => openDocumentReader(doc.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-action-dark)] px-3 py-1.5 text-xs font-semibold text-[var(--color-action-dark-text)] hover:opacity-90 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Reprocessar</span>
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                <div>
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {documents.length === 0
                      ? 'Importar o primeiro PDF ou TXT'
                      : 'Nenhuma falha de processamento'}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    {documents.length === 0
                      ? 'Carregue um manual, artigo ou apontamento para activar a sua biblioteca pessoal.'
                      : 'Todos os documentos importados foram extraídos e guardados sem erros.'}
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => navigate('import')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-action-dark)] px-3 py-1.5 text-xs font-semibold text-[var(--color-action-dark-text)] hover:opacity-90 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Importar Fonte</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Column 2: Secondary Teal Top Border — Necessary Study Actions */}
          <div className="rounded-2xl border border-[var(--color-border-default)] border-t-[3px] border-t-[var(--color-action-primary)] bg-[var(--color-bg-surface)] p-4 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                • AÇÕES NECESSÁRIAS
              </span>
              <span className="rounded bg-[var(--color-bg-container)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                Hoje
              </span>
            </div>

            {unreadDocs.length > 0 ? (
              unreadDocs.slice(0, 2).map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase text-[var(--color-action-primary)]">
                      {doc.discipline}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      {doc.readingProgress}% lido
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
                    {doc.title}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)] line-clamp-2">
                    {doc.excerpt}
                  </p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => openDocumentReader(doc.id)}
                      className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                    >
                      Continuar Leitura
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                <div>
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    Organizar a Smart Library
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    Pesquise por texto integral, filtre por disciplina ou acompanhe o progresso de leitura dos seus documentos.
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => navigate('library')}
                    className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                  >
                    Abrir Biblioteca
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Column 3: Cyan Top Border — Profile & Platform Setup */}
          <div className="rounded-2xl border border-[var(--color-border-default)] border-t-[3px] border-t-[var(--color-accent-cyan-soft)] bg-[var(--color-bg-surface)] p-4 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                • PERFIL &amp; CONFIGURAÇÃO
              </span>
              <span className="rounded bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-text-muted)]">
                Opcional
              </span>
            </div>

            <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5 space-y-2 flex-1 flex flex-col justify-between">
              <div>
                <p className="font-mono text-[10px] text-[var(--color-action-primary)]">
                  Configurações da Plataforma (SCR-94)
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--color-text-primary)]">
                  Personalizar ambiente, perfil e idioma
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                  Ajuste o modo Canónico Claro / Obsidian Navy, a sua instituição ou exporte os dados da conta em JSON.
                </p>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                >
                  Abrir Configurações
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ROW 4: Núcleos de Aprendizagem Instrumental (4 cards matching SCR-07) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              ESPAÇOS DE AÇÃO DIRECTA
            </p>
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Núcleos de Aprendizagem Instrumental
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: 'Biblioteca Pessoal',
              desc: 'Consulta todos os teus PDFs e apontamentos TXT com pesquisa, filtros e progresso guardado.',
              cta: 'Abrir Biblioteca',
              route: 'library' as const,
              icon: <BookOpen className="h-4 w-4" />,
            },
            {
              title: 'Importação PDF & TXT',
              desc: 'Carrega documentos académicos ou cola apontamentos com pipeline transparente de 6 etapas.',
              cta: 'Importar Fonte',
              route: 'import' as const,
              icon: <Upload className="h-4 w-4" />,
            },
            {
              title: 'Estúdio de Aprendizagem',
              desc: 'Área preparada para leitura concentrada, síntese e verificação de fontes do workspace.',
              cta: 'Abrir Estúdio',
              route: 'studio' as const,
              icon: <Layers className="h-4 w-4" />,
            },
            {
              title: 'Configurações & Perfil',
              desc: 'Gere o teu perfil académico, alterna Light/Dark e exporta os teus dados com soberania.',
              cta: 'Gerir Conta',
              route: 'settings' as const,
              icon: <Settings className="h-4 w-4" />,
            },
          ].map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => navigate(item.route)}
              className="group rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 text-left shadow-xs hover:border-[var(--color-action-primary)]/50 hover:shadow-sm transition-all flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)] group-hover:bg-[var(--color-bg-container)]">
                  {item.icon}
                </div>
                <h3 className="mt-3.5 text-sm font-bold text-[var(--color-text-primary)]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {item.desc}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-action-primary)]">
                <span>{item.cta}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* ROW 5: Os Teus Materiais em Estudo Ativo (Horizontal Carousel matching SCR-07) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              ACERVO COGNITIVO ACTIVO
            </p>
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Os Teus Materiais em Estudo Ativo
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline font-mono text-[11px] text-[var(--color-text-muted)]">
              {documents.length} {documents.length === 1 ? 'documento' : 'documentos'}
            </span>
            <button
              type="button"
              aria-label="Deslocar para a esquerda"
              onClick={() => scrollCarousel('left')}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Deslocar para a direita"
              onClick={() => scrollCarousel('right')}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={carouselRef}
          className="flex gap-4 overflow-x-auto pb-2 snap-x"
        >
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="w-[290px] shrink-0 snap-start rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden shadow-xs hover:border-[var(--color-action-primary)]/50 transition-all flex flex-col justify-between"
            >
              {/* Top Visual Band */}
              <div className="relative h-28 bg-[var(--color-bg-container)] p-3.5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-white">
                    <FileText className="h-3 w-3" />
                    {doc.format}
                  </span>
                  {doc.status === 'failed' ? (
                    <span className="rounded bg-[var(--color-status-error-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-status-error)]">
                      Erro
                    </span>
                  ) : (
                    <span className="rounded bg-[var(--color-bg-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)] tabular-nums">
                      {doc.readingProgress}% Concluído
                    </span>
                  )}
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-surface)]/70">
                  <div
                    className={`h-full rounded-full ${
                      doc.status === 'failed'
                        ? 'bg-[var(--color-status-error)]'
                        : 'bg-[var(--color-action-primary)]'
                    }`}
                    style={{ width: `${doc.status === 'failed' ? 28 : Math.max(8, doc.readingProgress)}%` }}
                  />
                </div>
              </div>

              {/* Card Body */}
              <div className="p-4 flex flex-col justify-between flex-1 gap-3">
                <div>
                  <p className="font-mono text-[10px] text-[var(--color-text-muted)] truncate">
                    {doc.discipline} · {doc.wordCount.toLocaleString('pt-PT')} palavras
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-[var(--color-text-primary)] line-clamp-1">
                    {doc.title}
                  </h3>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                    {formatRelativeTime(doc.updatedAt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openDocumentReader(doc.id)}
                    className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                  >
                    {doc.status === 'failed' ? 'Resolver' : 'Continuar'}
                  </button>
                </div>
              </div>
            </div>
          ))}

          {/* Quick Import Card in Carousel */}
          <button
            type="button"
            onClick={() => navigate('import')}
            className="w-[260px] shrink-0 snap-start rounded-2xl border-2 border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]/70 p-5 flex flex-col items-center justify-center text-center hover:border-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer min-h-[210px]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-xs">
              <Plus className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-bold text-[var(--color-text-primary)]">
              Importar PDF ou TXT
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              Adiciona materiais à tua biblioteca pessoal
            </p>
          </button>
        </div>
      </section>
    </div>
  );
}
