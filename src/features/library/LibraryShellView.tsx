import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  CloudUpload,
  Download,
  FileText,
  Filter,
  LayoutGrid,
  List,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import type { LibraryDocument } from '@/src/types/contracts';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-PT', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function LibraryShellView() {
  const {
    user,
    documents,
    documentsLoading,
    navigate,
    openDocumentReader,
    openDocumentInStudio,
    upsertLocalDocument,
    removeLocalDocument,
    pushToast,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [disciplineFilter, setDisciplineFilter] = useState('all');
  const [formatFilter, setFormatFilter] = useState<'all' | 'pdf' | 'txt'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'failed'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'progress' | 'oldest'>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LibraryDocument | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Cmd/Ctrl + K focuses library search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const disciplines = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of documents) {
      counts.set(d.discipline, (counts.get(d.discipline) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = documents.filter((d) => {
      if (disciplineFilter !== 'all' && d.discipline !== disciplineFilter) return false;
      if (formatFilter !== 'all' && d.format !== formatFilter) return false;
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (q) {
        const haystack =
          `${d.title} ${d.originalFilename} ${d.discipline} ${d.excerpt} ${d.extractedText}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title, 'pt'));
    else if (sortBy === 'progress') sorted.sort((a, b) => b.readingProgress - a.readingProgress);
    else if (sortBy === 'oldest') sorted.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    else sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return sorted;
  }, [documents, searchQuery, disciplineFilter, formatFilter, statusFilter, sortBy]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    disciplineFilter !== 'all' ||
    formatFilter !== 'all' ||
    statusFilter !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setDisciplineFilter('all');
    setFormatFilter('all');
    setStatusFilter('all');
  };

  const featuredDoc = useMemo(
    () => documents.find((d) => d.status === 'ready') ?? documents[0] ?? null,
    [documents],
  );
  const failedDocs = useMemo(() => documents.filter((d) => d.status === 'failed'), [documents]);
  const totalWords = useMemo(
    () => documents.reduce((acc, d) => acc + d.wordCount, 0),
    [documents],
  );
  const totalBytes = useMemo(
    () => documents.reduce((acc, d) => acc + d.sizeBytes, 0),
    [documents],
  );

  const firstName = user?.name?.split(' ')[0] ?? 'Estudante';

  const handleQuickReprocess = async (doc: LibraryDocument) => {
    setBusyDocId(doc.id);
    try {
      const res = await kudulaApi.reprocessDocument(doc.id);
      upsertLocalDocument(res.data);
      pushToast({
        tone: res.data.status === 'ready' ? 'success' : 'warning',
        title:
          res.data.status === 'ready'
            ? 'Documento reprocessado'
            : 'Reprocessamento voltou a falhar',
        description:
          res.data.status === 'ready'
            ? `"${res.data.title}" está agora pronto para consulta.`
            : res.data.errorMessage,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao reprocessar',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setBusyDocId(null);
    }
  };

  const handleQuickDownload = async (doc: LibraryDocument) => {
    setBusyDocId(doc.id);
    try {
      await kudulaApi.downloadDocumentFile(doc.id, doc.originalFilename);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao transferir',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setBusyDocId(null);
    }
  };

  const confirmDeleteDoc = async () => {
    if (!deleteTarget) return;
    setBusyDocId(deleteTarget.id);
    try {
      await kudulaApi.deleteDocument(deleteTarget.id);
      removeLocalDocument(deleteTarget.id);
      pushToast({
        tone: 'info',
        title: 'Documento eliminado',
        description: `"${deleteTarget.title}" foi removido da sua Smart Library.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao eliminar',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setBusyDocId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Top Greeting Header (Strict SCR-10 layout) */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--color-text-muted)]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-bg-navy)] px-2.5 py-0.5 text-[10px] font-semibold text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-[#39B8FD]" />
              Smart Library
            </span>
            <span>Kudula Core 1.0 · PDF &amp; TXT</span>
          </div>
          <h1 className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
            Bom dia, {firstName}. O que pretendes aprender hoje?
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--color-text-secondary)]">
            Todos os teus documentos PDF e apontamentos TXT organizados, extraídos e guardados na tua conta para consulta imediata em qualquer sessão.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('import')}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--color-bg-navy)] px-4 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
        >
          <Plus className="h-4 w-4 text-[#39B8FD]" />
          <span>Importar Fonte</span>
        </button>
      </section>

      {/* Search & Smart Filter Toolbar (#EFF4FF container matching SCR-10) */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar por título, conceito, disciplina ou texto extraído..."
              className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] pl-9 pr-14 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Limpar pesquisa"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-text-muted)]">
                ⌘K
              </span>
            )}
          </div>

          {/* Discipline Select */}
          <select
            aria-label="Filtrar por disciplina"
            value={disciplineFilter}
            onChange={(e) => setDisciplineFilter(e.target.value)}
            className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
          >
            <option value="all">Disciplina: Todas</option>
            {disciplines.map(([name, count]) => (
              <option key={name} value={name}>
                {name} ({count})
              </option>
            ))}
          </select>

          {/* Format Select */}
          <select
            aria-label="Filtrar por formato"
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value as 'all' | 'pdf' | 'txt')}
            className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
          >
            <option value="all">Formato: Todos</option>
            <option value="pdf">PDF (.pdf)</option>
            <option value="txt">Texto (.txt)</option>
          </select>

          {/* Status Select */}
          <select
            aria-label="Filtrar por estado"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'ready' | 'failed')}
            className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
          >
            <option value="all">Estado: Todos</option>
            <option value="ready">Pronto</option>
            <option value="failed">Com Erro</option>
          </select>

          {/* Sort Select */}
          <select
            aria-label="Ordenar documentos"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'recent' | 'title' | 'progress' | 'oldest')
            }
            className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
          >
            <option value="recent">Atividade Recente</option>
            <option value="title">Título (A–Z)</option>
            <option value="progress">Maior Progresso</option>
            <option value="oldest">Mais Antigos</option>
          </select>

          {/* Grid / List View Switcher */}
          <div className="inline-flex h-10 items-center rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-1">
            <button
              type="button"
              aria-label="Vista em grelha"
              onClick={() => setViewMode('grid')}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[var(--color-bg-navy)] text-white'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Vista em lista"
              onClick={() => setViewMode('list')}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[var(--color-bg-navy)] text-white'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Discipline Quick Chips Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mr-1">
              CADEIRAS:
            </span>
            <button
              type="button"
              onClick={() => setDisciplineFilter('all')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                disciplineFilter === 'all'
                  ? 'bg-[var(--color-bg-navy)] text-white'
                  : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-container)]'
              }`}
            >
              Todas as Cadeiras ({documents.length})
            </button>
            {disciplines.map(([name, count]) => (
              <button
                key={name}
                type="button"
                onClick={() => setDisciplineFilter(name)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  disciplineFilter === name
                    ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)] font-semibold'
                    : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-container)]'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent-cyan-soft)]" />
                <span>
                  {name} ({count})
                </span>
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
            >
              <Filter className="h-3 w-3" />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>
      </section>

      {/* 12-Col Bento Hero Row: Featured Deep Navy Card (7) + Kudu Suggestions (5) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 7-col Deep Navy Hero Card */}
        <div className="lg:col-span-7 rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white shadow-sm flex flex-col justify-between gap-6">
          {featuredDoc ? (
            <>
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#39B8FD]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#39B8FD]" />
                    {featuredDoc.format.toUpperCase()} ·{' '}
                    {featuredDoc.status === 'failed' ? 'COM ERRO' : 'EM CURSO'}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Actualizado: {formatShortDate(featuredDoc.updatedAt)}
                  </span>
                </div>

                <h2 className="mt-4 text-xl sm:text-2xl font-bold tracking-tight text-white">
                  {featuredDoc.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300 line-clamp-3">
                  {featuredDoc.discipline} — {featuredDoc.excerpt}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between font-mono text-[11px] text-slate-300">
                    <span>
                      {featuredDoc.pageCount ? `${featuredDoc.pageCount} páginas` : 'Texto extraído'}
                    </span>
                    <span className="text-[#39B8FD]">
                      {featuredDoc.wordCount.toLocaleString('pt-PT')} palavras
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[#39B8FD] transition-all duration-300"
                      style={{ width: `${Math.max(8, featuredDoc.readingProgress)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
                    <span>{featuredDoc.readingProgress}% concluído</span>
                    <span>SHA-256: {featuredDoc.sha256Prefix}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {featuredDoc.status === 'ready' && (
                    <button
                      type="button"
                      onClick={() => openDocumentInStudio(featuredDoc.id)}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3.5 text-xs font-semibold text-white hover:bg-white/25 transition-colors cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#39B8FD]" />
                      <span>Estudar no Studio</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openDocumentReader(featuredDoc.id)}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#006591] px-4 text-xs font-semibold text-white hover:bg-[#0079ad] transition-colors cursor-pointer"
                  >
                    <span>Retomar leitura</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#39B8FD]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#39B8FD]" />
                  SMART LIBRARY · PRONTA A IMPORTAR
                </span>
                <h2 className="mt-4 text-xl sm:text-2xl font-bold tracking-tight text-white">
                  A tua biblioteca pessoal começa com o primeiro documento
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Importa um PDF académico ou um ficheiro de texto (.txt). A Kudula extrai automaticamente o texto, indexa para pesquisa imediata e guarda o ficheiro de forma privada na tua conta.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-[11px] text-slate-400">
                  Formatos F1: PDF (.pdf) e Texto (.txt) até 10 MB
                </span>
                <button
                  type="button"
                  onClick={() => navigate('import')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#006591] px-4 text-xs font-semibold text-white hover:bg-[#0079ad] transition-colors cursor-pointer"
                >
                  <span>Importar primeiro documento</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Right 5-col Kudu Suggests Card (#EFF4FF matching SCR-10) */}
        <div className="lg:col-span-5 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                  KUDU SUGERE PARA HOJE
                </h2>
              </div>
              <span className="rounded-md bg-[var(--color-bg-container)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                Prioritário
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
              Passos práticos para manter a tua biblioteca organizada e pronta para consulta.
            </p>

            <div className="mt-3.5 space-y-2.5">
              <button
                type="button"
                onClick={() => (featuredDoc ? openDocumentReader(featuredDoc.id) : navigate('import'))}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3.5 py-3 text-left hover:border-[var(--color-action-primary)]/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                    <BookOpen className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                      {featuredDoc ? `Continuar "${featuredDoc.title}"` : 'Importar um ficheiro PDF'}
                    </p>
                    <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
                      {featuredDoc
                        ? `${featuredDoc.readingProgress}% lido · ${featuredDoc.discipline}`
                        : 'Extracção automática de texto e paginação'}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                  Abrir
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigate('import')}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3.5 py-3 text-left hover:border-[var(--color-action-primary)]/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                    <CloudUpload className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                      Colar apontamentos de aula (.txt)
                    </p>
                    <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
                      Entrada directa com persistência na Smart Library
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                  Novo
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  failedDocs.length > 0
                    ? openDocumentReader(failedDocs[0].id)
                    : navigate('settings')
                }
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3.5 py-3 text-left hover:border-[var(--color-action-primary)]/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      failedDocs.length > 0
                        ? 'bg-[var(--color-status-error-bg)] text-[var(--color-status-error)]'
                        : 'bg-[var(--color-bg-subtle)] text-[var(--color-status-success)]'
                    }`}
                  >
                    {failedDocs.length > 0 ? (
                      <AlertTriangle className="h-4 w-4" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                      {failedDocs.length > 0
                        ? `Reprocessar ${failedDocs.length} documento(s) com erro`
                        : 'Exportar cópia dos teus dados'}
                    </p>
                    <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
                      {failedDocs.length > 0
                        ? failedDocs[0].title
                        : 'Portabilidade JSON em Configurações (SCR-94)'}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                  {failedDocs.length > 0 ? 'Corrigir' : 'Ver'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--color-border-default)] pt-3 text-xs">
            <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
              {documents.length} fonte(s) na conta
            </span>
            <button
              type="button"
              onClick={() => navigate('import')}
              className="inline-flex items-center gap-1 font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
            >
              <span>Ir para Importação</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Main Materials Section (4-col Grid or List matching SCR-10) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Os teus materiais
            </h2>
            <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-text-secondary)] tabular-nums">
              {filteredDocs.length} de {documents.length}
            </span>
          </div>

          {/* Quick Format/Status Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--color-bg-subtle)] p-1">
            {[
              { id: 'all', label: 'Todos', active: formatFilter === 'all' && statusFilter === 'all' },
              { id: 'pdf', label: 'PDF', active: formatFilter === 'pdf' },
              { id: 'txt', label: 'Texto (TXT)', active: formatFilter === 'txt' },
              { id: 'failed', label: `Com Erro (${failedDocs.length})`, active: statusFilter === 'failed' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === 'all') {
                    setFormatFilter('all');
                    setStatusFilter('all');
                  } else if (tab.id === 'pdf' || tab.id === 'txt') {
                    setFormatFilter(tab.id);
                    setStatusFilter('all');
                  } else {
                    setFormatFilter('all');
                    setStatusFilter('failed');
                  }
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  tab.active
                    ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-xs'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {documentsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-64 animate-pulse rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4"
              />
            ))}
          </div>
        ) : filteredDocs.length === 0 && hasActiveFilters ? (
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-10 text-center">
            <Search className="mx-auto h-8 w-8 text-[var(--color-text-muted)]" />
            <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
              Nenhum documento encontrado para estes filtros
            </h3>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Ajuste a pesquisa ou limpe os filtros activos para ver toda a sua biblioteca.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-action-primary)] px-4 py-2 text-xs font-semibold text-[var(--color-action-text)] cursor-pointer"
            >
              Limpar filtros
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredDocs.map((doc) => {
              const isBusy = busyDocId === doc.id;
              return (
                <article
                  key={doc.id}
                  className="group rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden shadow-xs hover:border-[var(--color-action-primary)]/50 hover:shadow-sm transition-all flex flex-col justify-between"
                >
                  <div>
                    {/* Visual Header Strip (SCR-10 card aesthetic) */}
                    <div
                      onClick={() => openDocumentReader(doc.id)}
                      className="relative h-32 bg-[var(--color-bg-subtle)] p-3.5 flex flex-col justify-between cursor-pointer border-b border-[var(--color-border-default)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-white">
                            <FileText className="h-3 w-3 text-[#39B8FD]" />
                            {doc.format}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                              doc.status === 'ready'
                                ? 'bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                                : 'bg-[var(--color-status-error-bg)] text-[var(--color-status-error)]'
                            }`}
                          >
                            {doc.status === 'ready' ? 'Pronto' : 'Erro'}
                          </span>
                        </div>
                        <span className="rounded-md bg-[var(--color-bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--color-text-secondary)]">
                          {doc.pageCount ? `${doc.pageCount} págs` : formatBytes(doc.sizeBytes)}
                        </span>
                      </div>

                      {/* Clean Document Preview Lines */}
                      <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-2.5 shadow-2xs">
                        <p className="line-clamp-2 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                          {doc.excerpt}
                        </p>
                      </div>
                    </div>

                    {/* Metadata & Title */}
                    <div className="p-4 pb-2">
                      <button
                        type="button"
                        onClick={() => openDocumentReader(doc.id)}
                        className="text-left text-sm font-bold text-[var(--color-text-primary)] hover:text-[var(--color-action-primary)] line-clamp-2 cursor-pointer"
                      >
                        {doc.title}
                      </button>
                      <p className="mt-1 font-mono text-[11px] text-[var(--color-text-muted)] truncate">
                        {doc.discipline} · {doc.wordCount.toLocaleString('pt-PT')} palavras
                      </p>
                    </div>
                  </div>

                  {/* Progress Bar & Card Actions */}
                  <div className="px-4 pb-4 pt-2 space-y-3">
                    <div className="space-y-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-container)]">
                        <div
                          className={`h-full rounded-full transition-all ${
                            doc.status === 'failed'
                              ? 'bg-[var(--color-status-error)]'
                              : 'bg-[var(--color-action-primary)]'
                          }`}
                          style={{
                            width: `${doc.status === 'failed' ? 28 : Math.max(6, doc.readingProgress)}%`,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between font-mono text-[10px] text-[var(--color-text-muted)]">
                        <span>
                          {doc.status === 'failed'
                            ? 'Falha na extracção'
                            : `${doc.readingProgress}% lido`}
                        </span>
                        <span>{formatShortDate(doc.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 border-t border-[var(--color-border-default)] pt-2.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDocumentReader(doc.id)}
                          className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                        >
                          {doc.status === 'failed' ? 'Ver erro' : 'Ler'}
                        </button>
                        {doc.status === 'ready' && (
                          <button
                            type="button"
                            onClick={() => openDocumentInStudio(doc.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-bg-navy)] px-2 py-1 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                            title="Estudar com Tutor Kudu no Learning Studio"
                          >
                            <Sparkles className="h-3 w-3 text-[#39B8FD]" />
                            <span>Studio</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {doc.status === 'failed' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            title="Reprocessar documento"
                            onClick={() => handleQuickReprocess(doc)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-status-error-bg)] text-[var(--color-status-error)] hover:opacity-85 cursor-pointer"
                          >
                            <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          title="Descarregar original"
                          onClick={() => handleQuickDownload(doc)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          title="Eliminar documento"
                          onClick={() => setDeleteTarget(doc)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-status-error-bg)] hover:text-[var(--color-status-error)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}

            {/* Card 8: Importar Nova Fonte Dropzone Tile (Exact SCR-10 slot) */}
            <button
              type="button"
              onClick={() => navigate('import')}
              className="rounded-2xl border-2 border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]/70 p-6 flex flex-col items-center justify-center text-center hover:border-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)] transition-all min-h-[270px] cursor-pointer"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-xs">
                <CloudUpload className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-[var(--color-text-primary)]">
                Importar nova fonte
              </h3>
              <p className="mt-1.5 max-w-[200px] text-xs text-[var(--color-text-secondary)]">
                Arrasta um PDF académico ou apontamento TXT para a tua biblioteca pessoal.
              </p>
              <span className="mt-4 inline-flex items-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] shadow-2xs">
                Escolher ficheiro
              </span>
              <span className="mt-3 inline-flex items-center gap-1 font-mono text-[10px] text-[var(--color-text-muted)]">
                <Lock className="h-3 w-3" />
                Privado &amp; Persistido
              </span>
            </button>
          </div>
        ) : (
          /* List View */
          <div className="overflow-hidden rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
            <div className="divide-y divide-[var(--color-border-default)]">
              {filteredDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 hover:bg-[var(--color-bg-subtle)]/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="inline-flex h-9 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-navy)] font-mono text-[10px] font-bold uppercase text-white">
                      {doc.format}
                    </span>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => openDocumentReader(doc.id)}
                        className="truncate text-left text-sm font-bold text-[var(--color-text-primary)] hover:text-[var(--color-action-primary)] cursor-pointer block max-w-full"
                      >
                        {doc.title}
                      </button>
                      <p className="truncate font-mono text-[11px] text-[var(--color-text-muted)]">
                        {doc.discipline} · {formatBytes(doc.sizeBytes)} ·{' '}
                        {doc.wordCount.toLocaleString('pt-PT')} palavras ·{' '}
                        {formatShortDate(doc.updatedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        doc.status === 'ready'
                          ? 'bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                          : 'bg-[var(--color-status-error-bg)] text-[var(--color-status-error)]'
                      }`}
                    >
                      {doc.status === 'ready' ? `${doc.readingProgress}% lido` : 'Erro'}
                    </span>
                    <button
                      type="button"
                      onClick={() => openDocumentReader(doc.id)}
                      className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                    >
                      Abrir
                    </button>
                    {doc.status === 'failed' && (
                      <button
                        type="button"
                        onClick={() => handleQuickReprocess(doc)}
                        className="rounded-lg bg-[var(--color-status-error-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--color-status-error)] cursor-pointer"
                      >
                        Reprocessar
                      </button>
                    )}
                    <button
                      type="button"
                      title="Eliminar"
                      onClick={() => setDeleteTarget(doc)}
                      className="p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-status-error)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Bottom Deep Navy Provenance Strip (Exact SCR-10 footer bar) */}
      <footer className="rounded-2xl bg-[var(--color-bg-navy)] px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3 font-mono text-[11px]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#39B8FD]" />
            <strong>{documents.length}</strong> Fontes Activas ·{' '}
            <strong>{totalWords.toLocaleString('pt-PT')}</strong> palavras indexadas na Smart Library
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-slate-300">
          <span>Armazenamento: {formatBytes(totalBytes)}</span>
          <span className="text-emerald-300">Persistência de conta: Activa</span>
        </div>
      </footer>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-status-error-bg)] text-[var(--color-status-error)]">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                  Eliminar documento?
                </h3>
                <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                  Tem a certeza que pretende eliminar <strong>"{deleteTarget.title}"</strong>? O ficheiro original e o texto extraído serão removidos permanentemente da sua biblioteca.
                </p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-[var(--color-border-strong)] px-4 py-2 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyDocId === deleteTarget.id}
                onClick={confirmDeleteDoc}
                className="rounded-xl bg-[var(--color-status-error)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {busyDocId === deleteTarget.id ? 'A eliminar...' : 'Eliminar permanentemente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
