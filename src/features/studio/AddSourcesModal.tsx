import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CloudUpload,
  FileText,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { formatNumber, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { LibraryDocument } from '@/src/types/contracts';

interface AddSourcesModalProps {
  open: boolean;
  documents: LibraryDocument[];
  linkedDocumentIds: string[];
  workspaceName: string;
  isSaving: boolean;
  onClose: () => void;
  onSaveSources: (nextLinkedIds: string[]) => Promise<void>;
  onNavigateImport: () => void;
}

export function AddSourcesModal({
  open,
  documents,
  linkedDocumentIds,
  workspaceName,
  isSaving,
  onClose,
  onSaveSources,
  onNavigateImport,
}: AddSourcesModalProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const [selectedIds, setSelectedIds] = useState<string[]>(linkedDocumentIds);
  const [query, setQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | 'pdf' | 'txt' | 'xlsx' | 'pptx'>('all');
  const [disciplineFilter, setDisciplineFilter] = useState('all');

  React.useEffect(() => {
    if (open) {
      setSelectedIds(linkedDocumentIds);
    }
  }, [open, linkedDocumentIds]);

  const disciplines = useMemo(() => {
    const set = new Set<string>();
    for (const d of documents) {
      if (d.discipline) set.add(d.discipline);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, locale));
  }, [documents, locale]);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((d) => {
      if (formatFilter !== 'all' && d.format !== formatFilter) return false;
      if (disciplineFilter !== 'all' && d.discipline !== disciplineFilter) return false;
      if (q) {
        const hay = `${d.title} ${d.originalFilename} ${d.discipline} ${d.excerpt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, query, formatFilter, disciplineFilter]);

  const selectedWordCount = useMemo(() => {
    const idSet = new Set(selectedIds);
    return documents
      .filter((d) => idSet.has(d.id) && d.status === 'ready')
      .reduce((acc, d) => acc + d.wordCount, 0);
  }, [documents, selectedIds]);

  const toggleDoc = (doc: LibraryDocument) => {
    if (doc.status !== 'ready') return;
    setSelectedIds((prev) =>
      prev.includes(doc.id) ? prev.filter((id) => id !== doc.id) : [...prev, doc.id],
    );
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scr46-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-border-default)] px-6 py-4">
          <div className="min-w-0">
            <h2
              id="scr46-modal-title"
              className="text-base font-bold text-[var(--color-text-primary)]"
            >
              {L({
                pt: 'Adicionar Fontes da Smart Library',
                en: 'Add Sources from Smart Library',
                fr: 'Ajouter des sources de la Smart Library',
              })}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Seleccione os documentos que o Tutor Kudu deve consultar em ',
                en: 'Select the documents Tutor Kudu should consult in ',
                fr: 'Sélectionnez les documents que Tuteur Kudu doit consulter dans ',
              })}
              <strong className="text-[var(--color-text-primary)]">{workspaceName}</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={L({
              pt: 'Fechar selector de fontes',
              en: 'Close source selector',
              fr: 'Fermer le sélecteur de sources',
            })}
            className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-6 py-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={L({
                pt: 'Pesquisar na tua biblioteca por título, disciplina ou conteúdo...',
                en: 'Search your library by title, subject, or content...',
                fr: 'Rechercher dans votre bibliothèque par titre, matière ou contenu...',
              })}
              className="h-9 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-0.5">
            {(['all', 'pdf', 'xlsx', 'pptx', 'txt'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  formatFilter === fmt
                    ? 'bg-[var(--color-bg-navy)] text-white'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {fmt === 'all' ? L({ pt: 'Todos', en: 'All', fr: 'Tous' }) : fmt.toUpperCase()}
              </button>
            ))}
          </div>

          {disciplines.length > 0 && (
            <select
              aria-label={L({ pt: 'Filtrar por disciplina', en: 'Filter by subject', fr: 'Filtrer par matière' })}
              value={disciplineFilter}
              onChange={(e) => setDisciplineFilter(e.target.value)}
              className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
            >
              <option value="all">
                {L({ pt: 'Todas as disciplinas', en: 'All subjects', fr: 'Toutes les matières' })}
              </option>
              {disciplines.map((disc) => (
                <option key={disc} value={disc}>
                  {disc}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Document Selection List */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {documents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-6 py-10 text-center">
              <BookOpen className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
              <p className="mt-3 text-sm font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'A tua Smart Library ainda não tem documentos',
                  en: 'Your Smart Library has no documents yet',
                  fr: 'Votre Smart Library ne contient pas encore de documents',
                })}
              </p>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Importa um ficheiro PDF, Excel, PowerPoint ou texto (.txt) para fundamentar as respostas do Tutor Kudu.',
                  en: 'Import a PDF, Excel, PowerPoint, or text (.txt) file to ground Tutor Kudu’s answers.',
                  fr: 'Importez un fichier PDF, Excel, PowerPoint ou texte (.txt) pour fonder les réponses de Tuteur Kudu.',
                })}
              </p>
              <Button
                size="sm"
                variant="primary"
                className="mt-4"
                leftIcon={<CloudUpload className="h-3.5 w-3.5" />}
                onClick={() => {
                  onClose();
                  onNavigateImport();
                }}
              >
                {L({
                  pt: 'Importar documento agora',
                  en: 'Import document now',
                  fr: 'Importer un document maintenant',
                })}
              </Button>
            </div>
          ) : filteredDocs.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Nenhum documento encontrado para os filtros seleccionados.',
                en: 'No documents match the selected filters.',
                fr: 'Aucun document ne correspond aux filtres sélectionnés.',
              })}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredDocs.map((doc) => {
                const isSelected = selectedIds.includes(doc.id);
                const isReady = doc.status === 'ready';
                return (
                  <button
                    key={doc.id}
                    type="button"
                    disabled={!isReady}
                    onClick={() => toggleDoc(doc)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      !isReady
                        ? 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] opacity-65 cursor-not-allowed'
                        : isSelected
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-subtle)] cursor-pointer'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:border-[var(--color-border-strong)] cursor-pointer'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        isSelected
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)] text-white'
                          : 'border-[var(--color-border-strong)] bg-[var(--color-bg-surface)]'
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                          {doc.title}
                        </p>
                        <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                          {doc.format.toUpperCase()} ·{' '}
                          {doc.pageCount
                            ? `${doc.pageCount} ${L({ pt: 'pág.', en: 'p.', fr: 'p.' })}`
                            : L({ pt: 'Texto', en: 'Text', fr: 'Texte' })}{' '}
                          · {formatNumber(doc.wordCount, locale)}{' '}
                          {L({ pt: 'palavras', en: 'words', fr: 'mots' })}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-xs text-[var(--color-text-secondary)]">
                        {doc.discipline} · {doc.excerpt}
                      </p>
                      {!isReady && (
                        <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-status-error)]">
                          <AlertTriangle className="h-3 w-3" />
                          <span>
                            {L({
                              pt: 'Documento com erro na extracção — reprocesse na Smart Library antes de vincular.',
                              en: 'Document extraction failed — reprocess it in Smart Library before linking.',
                              fr: 'Erreur d’extraction — retraitez ce document dans la Smart Library avant de le lier.',
                            })}
                          </span>
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer with Real Context Volume & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-6 py-3.5">
          <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <FileText className="h-4 w-4 text-[var(--color-action-primary)]" />
            <span className="font-mono tabular-nums">
              <strong className="text-[var(--color-text-primary)]">{selectedIds.length}</strong>{' '}
              {L({
                pt: `fonte${selectedIds.length === 1 ? '' : 's'} seleccionada${selectedIds.length === 1 ? '' : 's'}`,
                en: `source${selectedIds.length === 1 ? '' : 's'} selected`,
                fr: `source${selectedIds.length === 1 ? '' : 's'} sélectionnée${selectedIds.length === 1 ? '' : 's'}`,
              })}{' '}
              · {formatNumber(selectedWordCount, locale)}{' '}
              {L({ pt: 'palavras disponíveis', en: 'words available', fr: 'mots disponibles' })}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<CloudUpload className="h-3.5 w-3.5" />}
              onClick={() => {
                onClose();
                onNavigateImport();
              }}
            >
              {L({
                pt: 'Importar novo ficheiro',
                en: 'Import new file',
                fr: 'Importer un nouveau fichier',
              })}
            </Button>
            <Button size="sm" variant="secondary" onClick={onClose} disabled={isSaving}>
              {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={isSaving}
              onClick={() => onSaveSources(selectedIds)}
            >
              {L({
                pt: `Aplicar fontes (${selectedIds.length})`,
                en: `Apply sources (${selectedIds.length})`,
                fr: `Appliquer les sources (${selectedIds.length})`,
              })}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
