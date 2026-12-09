import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
import { ContextualPlanNotice } from '@/src/components/commercial/ContextualPlanNotice';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { formatBytes, formatNumber, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { LibraryDocument } from '@/src/types/contracts';

function formatShortDate(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

const LIBRARY_PAGE_SIZE = 40; // 10 linhas × 4 colunas

function buildLibraryPaginationItems(
  currentPage: number,
  totalPages: number,
): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const items: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) items.push('ellipsis');
  for (let p = left; p <= right; p += 1) {
    items.push(p);
  }
  if (right < totalPages - 1) items.push('ellipsis');
  items.push(totalPages);
  return items;
}

export function LibraryShellView() {
  const {
    user,
    locale,
    documents,
    documentsLoading,
    navigate,
    openDocumentReader,
    openDocumentInStudio,
    upsertLocalDocument,
    removeLocalDocument,
    pushToast,
    t,
  } = useApp();

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const [searchQuery, setSearchQuery] = useState('');
  const [disciplineFilter, setDisciplineFilter] = useState('all');
  const [formatFilter, setFormatFilter] = useState<'all' | 'pdf' | 'txt' | 'xlsx' | 'pptx'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'failed'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'progress' | 'oldest'>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [currentPage, setCurrentPage] = useState(1);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LibraryDocument | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const materialsSectionRef = useRef<HTMLElement | null>(null);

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
    if (sortBy === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title, locale));
    else if (sortBy === 'progress') sorted.sort((a, b) => b.readingProgress - a.readingProgress);
    else if (sortBy === 'oldest') sorted.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    else sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return sorted;
  }, [documents, searchQuery, disciplineFilter, formatFilter, statusFilter, sortBy, locale]);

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
    setCurrentPage(1);
  };

  // Reset pagination to Page 1 whenever search query, filters, or sorting change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, disciplineFilter, formatFilter, statusFilter, sortBy]);

  const totalFiltered = filteredDocs.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / LIBRARY_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const pageStartIndex = (safePage - 1) * LIBRARY_PAGE_SIZE;
  const paginatedDocs = useMemo(
    () => filteredDocs.slice(pageStartIndex, pageStartIndex + LIBRARY_PAGE_SIZE),
    [filteredDocs, pageStartIndex],
  );
  const rangeStart = totalFiltered === 0 ? 0 : pageStartIndex + 1;
  const rangeEnd = Math.min(totalFiltered, pageStartIndex + paginatedDocs.length);
  const paginationItems = useMemo(
    () => buildLibraryPaginationItems(safePage, totalPages),
    [safePage, totalPages],
  );

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === safePage) return;
    setCurrentPage(clamped);
    materialsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  const firstName =
    user?.name?.split(' ')[0] ??
    L({ pt: 'Estudante', en: 'Learner', fr: 'Apprenant' });

  const handleQuickReprocess = async (doc: LibraryDocument) => {
    setBusyDocId(doc.id);
    try {
      const res = await kudulaApi.reprocessDocument(doc.id);
      upsertLocalDocument(res.data);
      pushToast({
        tone: res.data.status === 'ready' ? 'success' : 'warning',
        title:
          res.data.status === 'ready'
            ? L({
                pt: 'Documento reprocessado',
                en: 'Document reprocessed',
                fr: 'Document retraité',
              })
            : L({
                pt: 'Reprocessamento voltou a falhar',
                en: 'Reprocessing failed again',
                fr: 'Le retraitement a de nouveau échoué',
              }),
        description:
          res.data.status === 'ready'
            ? L({
                pt: `"${res.data.title}" está agora pronto para consulta.`,
                en: `"${res.data.title}" is now ready to read.`,
                fr: `"${res.data.title}" est désormais prêt à être consulté.`,
              })
            : res.data.errorMessage,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao reprocessar',
          en: 'Reprocessing error',
          fr: 'Erreur lors du retraitement',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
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
        title: L({
          pt: 'Erro ao transferir',
          en: 'Download error',
          fr: 'Erreur de téléchargement',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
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
        title: L({
          pt: 'Documento eliminado',
          en: 'Document deleted',
          fr: 'Document supprimé',
        }),
        description: L({
          pt: `"${deleteTarget.title}" foi removido da sua Smart Library.`,
          en: `"${deleteTarget.title}" was removed from your Smart Library.`,
          fr: `"${deleteTarget.title}" a été supprimé de votre Smart Library.`,
        }),
      });
      setDeleteTarget(null);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao eliminar',
          en: 'Deletion error',
          fr: 'Erreur lors de la suppression',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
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
              {t('library.title')}
            </span>
            <span>PDF · TXT · Excel · PowerPoint</span>
          </div>
          <h1 className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
            {L({
              pt: `Bom dia, ${firstName}. O que pretendes aprender hoje?`,
              en: `Hello, ${firstName}. What would you like to learn today?`,
              fr: `Bonjour, ${firstName}. Que souhaitez-vous apprendre aujourd'hui ?`,
            })}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--color-text-secondary)]">
            {L({
              pt: 'Todos os teus documentos PDF, tabelas Excel, apresentações PowerPoint e apontamentos TXT organizados, extraídos e guardados na tua conta.',
              en: 'All your PDF documents, Excel spreadsheets, PowerPoint decks, and TXT notes organized, extracted, and stored privately in your account.',
              fr: 'Tous vos documents PDF, feuilles Excel, présentations PowerPoint et notes TXT organisés, extraits et sauvegardés dans votre compte.',
            })}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('import')}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--color-bg-navy)] px-4 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4 text-[#39B8FD]" />
          <span>{t('library.importBtn')}</span>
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
              placeholder={L({
                pt: 'Pesquisar por título, conceito, disciplina ou texto extraído...',
                en: 'Search by title, concept, subject, or extracted text...',
                fr: 'Rechercher par titre, concept, matière ou texte extrait...',
              })}
              className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] pl-9 pr-14 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label={L({ pt: 'Limpar pesquisa', en: 'Clear search', fr: 'Effacer la recherche' })}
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
            aria-label={L({ pt: 'Filtrar por disciplina', en: 'Filter by subject', fr: 'Filtrer par matière' })}
            value={disciplineFilter}
            onChange={(e) => setDisciplineFilter(e.target.value)}
            className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
          >
            <option value="all">
              {L({ pt: 'Disciplina: Todas', en: 'Subject: All', fr: 'Matière : Toutes' })}
            </option>
            {disciplines.map(([name, count]) => (
              <option key={name} value={name}>
                {name} ({count})
              </option>
            ))}
          </select>

          {/* Format Select */}
          <select
            aria-label={L({ pt: 'Filtrar por formato', en: 'Filter by format', fr: 'Filtrer par format' })}
            value={formatFilter}
            onChange={(e) =>
              setFormatFilter(e.target.value as 'all' | 'pdf' | 'txt' | 'xlsx' | 'pptx')
            }
            className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
          >
            <option value="all">
              {L({ pt: 'Formato: Todos', en: 'Format: All', fr: 'Format : Tous' })}
            </option>
            <option value="pdf">PDF (.pdf)</option>
            <option value="xlsx">Excel (.xlsx/.xls/.csv)</option>
            <option value="pptx">PowerPoint (.pptx)</option>
            <option value="txt">
              {L({ pt: 'Texto (.txt)', en: 'Text (.txt)', fr: 'Texte (.txt)' })}
            </option>
          </select>

          {/* Status Select */}
          <select
            aria-label={L({ pt: 'Filtrar por estado', en: 'Filter by status', fr: 'Filtrer par statut' })}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'ready' | 'failed')}
            className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
          >
            <option value="all">
              {L({ pt: 'Estado: Todos', en: 'Status: All', fr: 'Statut : Tous' })}
            </option>
            <option value="ready">
              {L({ pt: 'Pronto', en: 'Ready', fr: 'Prêt' })}
            </option>
            <option value="failed">
              {L({ pt: 'Com Erro', en: 'With Error', fr: 'En erreur' })}
            </option>
          </select>

          {/* Sort Select */}
          <select
            aria-label={L({ pt: 'Ordenar documentos', en: 'Sort documents', fr: 'Trier les documents' })}
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'recent' | 'title' | 'progress' | 'oldest')
            }
            className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
          >
            <option value="recent">
              {L({ pt: 'Atividade Recente', en: 'Recent Activity', fr: 'Activité récente' })}
            </option>
            <option value="title">
              {L({ pt: 'Título (A–Z)', en: 'Title (A–Z)', fr: 'Titre (A–Z)' })}
            </option>
            <option value="progress">
              {L({ pt: 'Maior Progresso', en: 'Highest Progress', fr: 'Progression la plus élevée' })}
            </option>
            <option value="oldest">
              {L({ pt: 'Mais Antigos', en: 'Oldest First', fr: 'Plus anciens' })}
            </option>
          </select>

          {/* Grid / List View Switcher */}
          <div className="inline-flex h-10 items-center rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-1">
            <button
              type="button"
              aria-label={L({ pt: 'Vista em grelha', en: 'Grid view', fr: 'Vue grille' })}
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
              aria-label={L({ pt: 'Vista em lista', en: 'List view', fr: 'Vue liste' })}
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
              {L({ pt: 'CADEIRAS:', en: 'SUBJECTS:', fr: 'MATIÈRES :' })}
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
              {L({
                pt: `Todas as Cadeiras (${documents.length})`,
                en: `All Subjects (${documents.length})`,
                fr: `Toutes les matières (${documents.length})`,
              })}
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
              <span>{L({ pt: 'Limpar filtros', en: 'Clear filters', fr: 'Effacer les filtres' })}</span>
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
                    {featuredDoc.status === 'failed'
                      ? L({ pt: 'COM ERRO', en: 'WITH ERROR', fr: 'EN ERREUR' })
                      : L({ pt: 'EM CURSO', en: 'IN PROGRESS', fr: 'EN COURS' })}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {L({ pt: 'Actualizado:', en: 'Updated:', fr: 'Mis à jour :' })}{' '}
                    {formatShortDate(featuredDoc.updatedAt, locale)}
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
                      {featuredDoc.pageCount
                        ? L({
                            pt: `${featuredDoc.pageCount} páginas`,
                            en: `${featuredDoc.pageCount} pages`,
                            fr: `${featuredDoc.pageCount} pages`,
                          })
                        : L({
                            pt: 'Texto extraído',
                            en: 'Extracted text',
                            fr: 'Texte extrait',
                          })}
                    </span>
                    <span className="text-[#39B8FD]">
                      {formatNumber(featuredDoc.wordCount, locale)}{' '}
                      {L({ pt: 'palavras', en: 'words', fr: 'mots' })}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[#39B8FD] transition-all duration-300"
                      style={{ width: `${Math.max(8, featuredDoc.readingProgress)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
                    <span>
                      {featuredDoc.readingProgress}%{' '}
                      {L({ pt: 'concluído', en: 'completed', fr: 'terminé' })}
                    </span>
                    <span>SHA-256: {featuredDoc.sha256Prefix}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {featuredDoc.status === 'ready' && (
                    <button
                      type="button"
                      onClick={() => openDocumentInStudio(featuredDoc.id)}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3.5 text-xs font-semibold text-white hover:bg-white/25 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#39B8FD]" />
                      <span>
                        {L({ pt: 'Estudar no Studio', en: 'Study in Studio', fr: 'Étudier dans le Studio' })}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openDocumentReader(featuredDoc.id)}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#006591] px-4 text-xs font-semibold text-white hover:bg-[#0079ad] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {L({ pt: 'Retomar leitura', en: 'Resume reading', fr: 'Reprendre la lecture' })}
                    </span>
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
                  {L({
                    pt: 'SMART LIBRARY · PRONTA A IMPORTAR',
                    en: 'SMART LIBRARY · READY TO IMPORT',
                    fr: 'SMART LIBRARY · PRÊTE À IMPORTER',
                  })}
                </span>
                <h2 className="mt-4 text-xl sm:text-2xl font-bold tracking-tight text-white">
                  {L({
                    pt: 'A tua biblioteca pessoal começa com o primeiro documento',
                    en: 'Your personal library starts with your first document',
                    fr: 'Votre bibliothèque personnelle commence avec votre premier document',
                  })}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  {L({
                    pt: 'Importa um PDF académico ou um ficheiro de texto (.txt). A Kudula extrai automaticamente o texto, indexa para pesquisa imediata e guarda o ficheiro de forma privada na tua conta.',
                    en: 'Import an academic PDF, spreadsheet, presentation, or text file (.txt). Kudula automatically extracts the text, indexes it for instant search, and stores it privately in your account.',
                    fr: 'Importez un PDF académique, un classeur, une présentation ou un fichier texte (.txt). Kudula extrait automatiquement le texte, l’indexe pour la recherche immédiate et le conserve de façon privée dans votre compte.',
                  })}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-[11px] text-slate-400">
                  {L({
                    pt: 'Formatos suportados: PDF, TXT, Excel e PowerPoint',
                    en: 'Supported formats: PDF, TXT, Excel, and PowerPoint',
                    fr: 'Formats pris en charge : PDF, TXT, Excel et PowerPoint',
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => navigate('import')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#006591] px-4 text-xs font-semibold text-white hover:bg-[#0079ad] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>
                    {L({
                      pt: 'Importar primeiro documento',
                      en: 'Import first document',
                      fr: 'Importer le premier document',
                    })}
                  </span>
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
                  {L({
                    pt: 'KUDU SUGERE PARA HOJE',
                    en: 'KUDU SUGGESTS FOR TODAY',
                    fr: 'KUDU SUGGÈRE POUR AUJOURD’HUI',
                  })}
                </h2>
              </div>
              <span className="rounded-md bg-[var(--color-bg-container)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                {L({ pt: 'Prioritário', en: 'Priority', fr: 'Prioritaire' })}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Passos práticos para manter a tua biblioteca organizada e pronta para consulta.',
                en: 'Practical steps to keep your library organized and ready for study.',
                fr: 'Étapes pratiques pour garder votre bibliothèque organisée et prête à étudier.',
              })}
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
                      {featuredDoc
                        ? L({
                            pt: `Continuar "${featuredDoc.title}"`,
                            en: `Continue "${featuredDoc.title}"`,
                            fr: `Continuer « ${featuredDoc.title} »`,
                          })
                        : L({
                            pt: 'Importar um ficheiro PDF',
                            en: 'Import a PDF file',
                            fr: 'Importer un fichier PDF',
                          })}
                    </p>
                    <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
                      {featuredDoc
                        ? L({
                            pt: `${featuredDoc.readingProgress}% lido · ${featuredDoc.discipline}`,
                            en: `${featuredDoc.readingProgress}% read · ${featuredDoc.discipline}`,
                            fr: `${featuredDoc.readingProgress}% lu · ${featuredDoc.discipline}`,
                          })
                        : L({
                            pt: 'Extracção automática de texto e paginação',
                            en: 'Automatic text extraction and pagination',
                            fr: 'Extraction automatique de texte et pagination',
                          })}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                  {L({ pt: 'Abrir', en: 'Open', fr: 'Ouvrir' })}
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
                      {L({
                        pt: 'Colar apontamentos de aula (.txt)',
                        en: 'Paste study notes (.txt)',
                        fr: 'Coller des notes de cours (.txt)',
                      })}
                    </p>
                    <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
                      {L({
                        pt: 'Entrada directa com persistência na Smart Library',
                        en: 'Direct entry persisted in your Smart Library',
                        fr: 'Saisie directe enregistrée dans la Smart Library',
                      })}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                  {L({ pt: 'Novo', en: 'New', fr: 'Nouveau' })}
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
                        ? L({
                            pt: `Reprocessar ${failedDocs.length} documento(s) com erro`,
                            en: `Reprocess ${failedDocs.length} document(s) with error`,
                            fr: `Retraiter ${failedDocs.length} document(s) en erreur`,
                          })
                        : L({
                            pt: 'Exportar cópia dos teus dados',
                            en: 'Export a copy of your data',
                            fr: 'Exporter une copie de vos données',
                          })}
                    </p>
                    <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
                      {failedDocs.length > 0
                        ? failedDocs[0].title
                        : L({
                            pt: 'Portabilidade JSON em Configurações (SCR-94)',
                            en: 'JSON data portability in Settings (SCR-94)',
                            fr: 'Portabilité JSON dans les Paramètres (SCR-94)',
                          })}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                  {failedDocs.length > 0
                    ? L({ pt: 'Corrigir', en: 'Fix', fr: 'Corriger' })
                    : L({ pt: 'Ver', en: 'View', fr: 'Voir' })}
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--color-border-default)] pt-3 text-xs">
            <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
              {L({
                pt: `${documents.length} fonte(s) na conta`,
                en: `${documents.length} source(s) in account`,
                fr: `${documents.length} source(s) dans le compte`,
              })}
            </span>
            <button
              type="button"
              onClick={() => navigate('import')}
              className="inline-flex items-center gap-1 font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
            >
              <span>
                {L({ pt: 'Ir para Importação', en: 'Go to Import', fr: 'Aller à l’importation' })}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Non-blocking contextual plan notice (renders only when live document count hits plan reference limit) */}
      <ContextualPlanNotice featureCode="active_documents" />

      {/* Main Materials Section (4-col Grid or List matching SCR-10 · max 40 cards/page) */}
      <section ref={materialsSectionRef} className="space-y-4 scroll-mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              {L({ pt: 'Os teus materiais', en: 'Your materials', fr: 'Vos documents' })}
            </h2>
            <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-text-secondary)] tabular-nums">
              {L({
                pt: `${filteredDocs.length} de ${documents.length}`,
                en: `${filteredDocs.length} of ${documents.length}`,
                fr: `${filteredDocs.length} sur ${documents.length}`,
              })}
            </span>
          </div>

          {/* Quick Format/Status Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--color-bg-subtle)] p-1">
            {[
              {
                id: 'all',
                label: L({ pt: 'Todos', en: 'All', fr: 'Tous' }),
                active: formatFilter === 'all' && statusFilter === 'all',
              },
              { id: 'pdf', label: 'PDF', active: formatFilter === 'pdf' },
              { id: 'xlsx', label: 'Excel', active: formatFilter === 'xlsx' },
              { id: 'pptx', label: 'PowerPoint', active: formatFilter === 'pptx' },
              { id: 'txt', label: 'TXT', active: formatFilter === 'txt' },
              {
                id: 'failed',
                label: L({
                  pt: `Com Erro (${failedDocs.length})`,
                  en: `Errors (${failedDocs.length})`,
                  fr: `Erreurs (${failedDocs.length})`,
                }),
                active: statusFilter === 'failed',
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === 'all') {
                    setFormatFilter('all');
                    setStatusFilter('all');
                  } else if (
                    tab.id === 'pdf' ||
                    tab.id === 'txt' ||
                    tab.id === 'xlsx' ||
                    tab.id === 'pptx'
                  ) {
                    setFormatFilter(tab.id);
                    setStatusFilter('all');
                  } else {
                    setFormatFilter('all');
                    setStatusFilter('failed');
                  }
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
              {L({
                pt: 'Nenhum documento encontrado para estes filtros',
                en: 'No documents match these filters',
                fr: 'Aucun document ne correspond à ces filtres',
              })}
            </h3>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              {L({
                pt: 'Ajuste a pesquisa ou limpe os filtros activos para ver toda a sua biblioteca.',
                en: 'Adjust your search or clear active filters to view your full library.',
                fr: 'Ajustez la recherche ou effacez les filtres actifs pour afficher toute votre bibliothèque.',
              })}
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-action-primary)] px-4 py-2 text-xs font-semibold text-[var(--color-action-text)] cursor-pointer"
            >
              {L({ pt: 'Limpar filtros', en: 'Clear filters', fr: 'Effacer les filtres' })}
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {paginatedDocs.map((doc) => {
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
                            {doc.status === 'ready'
                              ? L({ pt: 'Pronto', en: 'Ready', fr: 'Prêt' })
                              : L({ pt: 'Erro', en: 'Error', fr: 'Erreur' })}
                          </span>
                        </div>
                        <span className="rounded-md bg-[var(--color-bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--color-text-secondary)]">
                          {doc.pageCount
                            ? `${doc.pageCount} ${
                                doc.format === 'xlsx'
                                  ? L({ pt: 'folhas', en: 'sheets', fr: 'feuilles' })
                                  : doc.format === 'pptx'
                                    ? L({ pt: 'diap.', en: 'slides', fr: 'diapos' })
                                    : L({ pt: 'págs', en: 'pages', fr: 'pages' })
                              }`
                            : formatBytes(doc.sizeBytes, locale)}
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
                        {doc.discipline} · {formatNumber(doc.wordCount, locale)}{' '}
                        {L({ pt: 'palavras', en: 'words', fr: 'mots' })}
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
                            ? L({
                                pt: 'Falha na extracção',
                                en: 'Extraction failed',
                                fr: 'Échec de l’extraction',
                              })
                            : L({
                                pt: `${doc.readingProgress}% lido`,
                                en: `${doc.readingProgress}% read`,
                                fr: `${doc.readingProgress}% lu`,
                              })}
                        </span>
                        <span>{formatShortDate(doc.updatedAt, locale)}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 border-t border-[var(--color-border-default)] pt-2.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDocumentReader(doc.id)}
                          className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer whitespace-nowrap"
                        >
                          {doc.status === 'failed'
                            ? L({ pt: 'Ver erro', en: 'View error', fr: 'Voir erreur' })
                            : L({ pt: 'Ler', en: 'Read', fr: 'Lire' })}
                        </button>
                        {doc.status === 'ready' && (
                          <button
                            type="button"
                            onClick={() => openDocumentInStudio(doc.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-bg-navy)] px-2 py-1 text-xs font-semibold text-white hover:opacity-90 cursor-pointer whitespace-nowrap"
                            title={L({
                              pt: 'Estudar com Tutor Kudu no Learning Studio',
                              en: 'Study with Tutor Kudu in Learning Studio',
                              fr: 'Étudier avec Tuteur Kudu dans le Learning Studio',
                            })}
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
                            title={L({
                              pt: 'Reprocessar documento',
                              en: 'Reprocess document',
                              fr: 'Retraiter le document',
                            })}
                            onClick={() => handleQuickReprocess(doc)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-status-error-bg)] text-[var(--color-status-error)] hover:opacity-85 cursor-pointer"
                          >
                            <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          title={L({
                            pt: 'Descarregar original',
                            en: 'Download original',
                            fr: 'Télécharger l’original',
                          })}
                          onClick={() => handleQuickDownload(doc)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          title={L({
                            pt: 'Eliminar documento',
                            en: 'Delete document',
                            fr: 'Supprimer le document',
                          })}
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

            {/* Importar Nova Fonte Dropzone Tile (shown on the last page when within the 40-card cap) */}
            {safePage === totalPages && paginatedDocs.length < LIBRARY_PAGE_SIZE && (
              <button
                type="button"
                onClick={() => navigate('import')}
                className="rounded-2xl border-2 border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]/70 p-6 flex flex-col items-center justify-center text-center hover:border-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)] transition-all min-h-[270px] cursor-pointer"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-xs">
                  <CloudUpload className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Importar nova fonte',
                    en: 'Import new source',
                    fr: 'Importer une nouvelle source',
                  })}
                </h3>
                <p className="mt-1.5 max-w-[200px] text-xs text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Arrasta um PDF académico, Excel, PowerPoint ou TXT para a tua biblioteca pessoal.',
                    en: 'Drop an academic PDF, Excel, PowerPoint, or TXT file into your personal library.',
                    fr: 'Glissez un PDF académique, Excel, PowerPoint ou TXT dans votre bibliothèque personnelle.',
                  })}
                </p>
                <span className="mt-4 inline-flex items-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] shadow-2xs">
                  {L({ pt: 'Escolher ficheiro', en: 'Choose file', fr: 'Choisir un fichier' })}
                </span>
                <span className="mt-3 inline-flex items-center gap-1 font-mono text-[10px] text-[var(--color-text-muted)]">
                  <Lock className="h-3 w-3" />
                  {L({
                    pt: 'Privado & Persistido',
                    en: 'Private & Persisted',
                    fr: 'Privé et sauvegardé',
                  })}
                </span>
              </button>
            )}
          </div>
        ) : (
          /* List View */
          <div className="overflow-hidden rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
            <div className="divide-y divide-[var(--color-border-default)]">
              {paginatedDocs.map((doc) => (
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
                        {doc.discipline} · {formatBytes(doc.sizeBytes, locale)} ·{' '}
                        {formatNumber(doc.wordCount, locale)}{' '}
                        {L({ pt: 'palavras', en: 'words', fr: 'mots' })} ·{' '}
                        {formatShortDate(doc.updatedAt, locale)}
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
                      {doc.status === 'ready'
                        ? L({
                            pt: `${doc.readingProgress}% lido`,
                            en: `${doc.readingProgress}% read`,
                            fr: `${doc.readingProgress}% lu`,
                          })
                        : L({ pt: 'Erro', en: 'Error', fr: 'Erreur' })}
                    </span>
                    <button
                      type="button"
                      onClick={() => openDocumentReader(doc.id)}
                      className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer whitespace-nowrap"
                    >
                      {L({ pt: 'Abrir', en: 'Open', fr: 'Ouvrir' })}
                    </button>
                    {doc.status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => openDocumentInStudio(doc.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-bg-navy)] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90 cursor-pointer whitespace-nowrap"
                        title={L({
                          pt: 'Estudar com Tutor Kudu no Learning Studio',
                          en: 'Study with Tutor Kudu in Learning Studio',
                          fr: 'Étudier avec Tuteur Kudu dans le Learning Studio',
                        })}
                      >
                        <Sparkles className="h-3 w-3 text-[#39B8FD]" />
                        <span>Studio</span>
                      </button>
                    )}
                    {doc.status === 'failed' && (
                      <button
                        type="button"
                        onClick={() => handleQuickReprocess(doc)}
                        className="rounded-lg bg-[var(--color-status-error-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--color-status-error)] cursor-pointer whitespace-nowrap"
                      >
                        {L({ pt: 'Reprocessar', en: 'Reprocess', fr: 'Retraiter' })}
                      </button>
                    )}
                    <button
                      type="button"
                      title={L({ pt: 'Eliminar', en: 'Delete', fr: 'Supprimer' })}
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

        {/* Fixed / Sticky Bottom Pagination Bar (40 cards/page · 10 rows × 4 cols) */}
        {!documentsLoading && totalFiltered > 0 && (
          <nav
            aria-label={L({
              pt: 'Paginação da biblioteca',
              en: 'Library pagination',
              fr: 'Pagination de la bibliothèque',
            })}
            className="sticky bottom-3 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)]/95 backdrop-blur-md px-4 py-3 shadow-lg"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-secondary)] tabular-nums">
              <span>
                {L({
                  pt: (
                    <>
                      A mostrar <strong className="font-semibold text-[var(--color-text-primary)]">{rangeStart}–{rangeEnd}</strong> de{' '}
                      <strong className="font-semibold text-[var(--color-text-primary)]">{formatNumber(totalFiltered, locale)}</strong>{' '}
                      {totalFiltered === 1 ? 'material' : 'materiais'}
                    </>
                  ),
                  en: (
                    <>
                      Showing <strong className="font-semibold text-[var(--color-text-primary)]">{rangeStart}–{rangeEnd}</strong> of{' '}
                      <strong className="font-semibold text-[var(--color-text-primary)]">{formatNumber(totalFiltered, locale)}</strong>{' '}
                      {totalFiltered === 1 ? 'material' : 'materials'}
                    </>
                  ),
                  fr: (
                    <>
                      Affichage <strong className="font-semibold text-[var(--color-text-primary)]">{rangeStart}–{rangeEnd}</strong> sur{' '}
                      <strong className="font-semibold text-[var(--color-text-primary)]">{formatNumber(totalFiltered, locale)}</strong>{' '}
                      {totalFiltered === 1 ? 'document' : 'documents'}
                    </>
                  ),
                })}
              </span>
              <span className="text-[var(--color-text-muted)]" aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                {L({
                  pt: `Página ${safePage} de ${totalPages}`,
                  en: `Page ${safePage} of ${totalPages}`,
                  fr: `Page ${safePage} sur ${totalPages}`,
                })}
              </span>
            </div>

            <div className="flex items-center gap-1.5 self-end sm:self-auto">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => handlePageChange(safePage - 1)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>{L({ pt: 'Anterior', en: 'Previous', fr: 'Précédent' })}</span>
              </button>

              <div className="flex items-center gap-1">
                {paginationItems.map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-1.5 text-xs font-semibold text-[var(--color-text-muted)] select-none"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      aria-current={item === safePage ? 'page' : undefined}
                      onClick={() => handlePageChange(item)}
                      className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg px-2 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        item === safePage
                          ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)] shadow-xs'
                          : 'border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {item}
                    </button>
                  ),
                )}
              </div>

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => handlePageChange(safePage + 1)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors"
              >
                <span>{L({ pt: 'Seguinte', en: 'Next', fr: 'Suivant' })}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </nav>
        )}
      </section>

      {/* Bottom Deep Navy Provenance Strip (Exact SCR-10 footer bar) */}
      <footer className="rounded-2xl bg-[var(--color-bg-navy)] px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3 font-mono text-[11px]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#39B8FD]" />
            <strong>{documents.length}</strong>{' '}
            {L({ pt: 'Fontes Activas', en: 'Active Sources', fr: 'Sources actives' })} ·{' '}
            <strong>{formatNumber(totalWords, locale)}</strong>{' '}
            {L({
              pt: 'palavras indexadas na Smart Library',
              en: 'words indexed in Smart Library',
              fr: 'mots indexés dans la Smart Library',
            })}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-slate-300">
          <span>
            {L({ pt: 'Armazenamento:', en: 'Storage:', fr: 'Stockage :' })}{' '}
            {formatBytes(totalBytes, locale)}
          </span>
          <span className="text-emerald-300">
            {L({
              pt: 'Persistência de conta: Activa',
              en: 'Account persistence: Active',
              fr: 'Persistance du compte : Active',
            })}
          </span>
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
                  {L({
                    pt: 'Eliminar documento?',
                    en: 'Delete document?',
                    fr: 'Supprimer le document ?',
                  })}
                </h3>
                <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Tem a certeza que pretende eliminar ',
                    en: 'Are you sure you want to delete ',
                    fr: 'Voulez-vous vraiment supprimer ',
                  })}
                  <strong>"{deleteTarget.title}"</strong>?{' '}
                  {L({
                    pt: 'O ficheiro original e o texto extraído serão removidos permanentemente da sua biblioteca.',
                    en: 'The original file and extracted text will be permanently removed from your library.',
                    fr: 'Le fichier original et le texte extrait seront définitivement supprimés de votre bibliothèque.',
                  })}
                </p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-[var(--color-border-strong)] px-4 py-2 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
              >
                {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
              </button>
              <button
                type="button"
                disabled={busyDocId === deleteTarget.id}
                onClick={confirmDeleteDoc}
                className="rounded-xl bg-[var(--color-status-error)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {busyDocId === deleteTarget.id
                  ? L({ pt: 'A eliminar...', en: 'Deleting...', fr: 'Suppression...' })
                  : L({
                      pt: 'Eliminar permanentemente',
                      en: 'Delete permanently',
                      fr: 'Supprimer définitivement',
                    })}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
