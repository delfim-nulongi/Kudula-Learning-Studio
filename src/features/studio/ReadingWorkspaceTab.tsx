import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  FileText,
  Loader2,
  MessageSquarePlus,
  Plus,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import type {
  DocumentChunk,
  LibraryDocument,
  StudioMarginNote,
} from '@/src/types/contracts';

interface ReadingWorkspaceTabProps {
  linkedDocuments: LibraryDocument[];
  activeDocument: LibraryDocument | null;
  chunks: DocumentChunk[];
  chunksLoading: boolean;
  highlightedChunkId: string | null;
  notes: StudioMarginNote[];
  onSelectDocument: (docId: string) => void;
  onOpenAddSources: () => void;
  onAskAboutChunk: (chunk: DocumentChunk) => void;
  onAddNote: (input: {
    documentId: string;
    chunkId?: string;
    pageNumber: number;
    excerpt: string;
    note: string;
  }) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onClearHighlight: () => void;
}

/**
 * SCR-12 — Reading Workspace (Leitura Activa)
 * Renders verified passages of the active linked Smart Library PDF/TXT document,
 * supports in-document search, direct scroll & highlight when jumping from any
 * Tutor Kudu / RAG citation badge, citation copying, ask-on-passage, and persistent Margin Notes.
 */
export function ReadingWorkspaceTab({
  linkedDocuments,
  activeDocument,
  chunks,
  chunksLoading,
  highlightedChunkId,
  notes,
  onSelectDocument,
  onOpenAddSources,
  onAskAboutChunk,
  onAddNote,
  onDeleteNote,
  onClearHighlight,
}: ReadingWorkspaceTabProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedChunkId, setCopiedChunkId] = useState<string | null>(null);
  const [noteChunk, setNoteChunk] = useState<DocumentChunk | null>(null);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const chunkRefs = useRef<Map<string, HTMLElement>>(new Map());

  useEffect(() => {
    if (!highlightedChunkId) return;
    const node = chunkRefs.current.get(highlightedChunkId);
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedChunkId, chunks]);

  const docNotes = useMemo(
    () => (activeDocument ? notes.filter((n) => n.documentId === activeDocument.id) : []),
    [notes, activeDocument],
  );

  const filteredChunks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return chunks;
    return chunks.filter(
      (c) =>
        c.text.toLowerCase().includes(q) ||
        c.sectionHeading.toLowerCase().includes(q) ||
        `página ${c.pageNumber}`.includes(q),
    );
  }, [chunks, searchTerm]);

  const highlightedChunk = useMemo(
    () => chunks.find((c) => c.id === highlightedChunkId) ?? null,
    [chunks, highlightedChunkId],
  );

  const handleCopyCitation = async (chunk: DocumentChunk) => {
    const formatted = `"${chunk.text.slice(0, 220)}${chunk.text.length > 220 ? '...' : ''}" — ${chunk.documentTitle}, ${chunk.sectionHeading}, Pág. ${chunk.pageNumber} (Passagem #${chunk.index}).`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedChunkId(chunk.id);
      window.setTimeout(() => setCopiedChunkId(null), 1800);
    } catch {
      // Clipboard may be unavailable in restricted frames
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDocument || !noteText.trim()) return;
    setSavingNote(true);
    try {
      await onAddNote({
        documentId: activeDocument.id,
        chunkId: noteChunk?.id,
        pageNumber: noteChunk?.pageNumber ?? 1,
        excerpt: noteChunk ? noteChunk.text.slice(0, 180) : activeDocument.title,
        note: noteText.trim(),
      });
      setNoteText('');
      setNoteChunk(null);
    } finally {
      setSavingNote(false);
    }
  };

  if (linkedDocuments.length === 0 || !activeDocument) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="max-w-md rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-8 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
            Nenhum documento aberto no Leitor Activo
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Vincule pelo menos um ficheiro PDF ou TXT da sua Smart Library para ler o texto por
            passagens, criar notas marginais e verificar citações do Tutor Kudu.
          </p>
          <Button
            size="sm"
            variant="primary"
            className="mt-5"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={onOpenAddSources}
          >
            Adicionar Fontes da Smart Library
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Document Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-5 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileText className="h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
          {linkedDocuments.length > 1 ? (
            <select
              aria-label="Seleccionar documento em leitura"
              value={activeDocument.id}
              onChange={(e) => onSelectDocument(e.target.value)}
              className="h-8 max-w-[260px] rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs font-semibold text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
            >
              {linkedDocuments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.format.toUpperCase()})
                </option>
              ))}
            </select>
          ) : (
            <span className="truncate text-sm font-bold text-[var(--color-text-primary)]">
              {activeDocument.title}
            </span>
          )}
          <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
            {activeDocument.format.toUpperCase()} · {activeDocument.pageCount ?? 1} pág. ·{' '}
            {chunks.length} passagens
          </span>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Localizar no documento..."
            className="h-8 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-8 pr-7 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Limpar pesquisa no documento"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Focused Citation Callout Banner (when jumped from Tutor Kudu or SCR-29) */}
      {highlightedChunk && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-action-primary)]/30 bg-[var(--color-bg-subtle)] px-5 py-2.5">
          <div className="flex items-center gap-2 text-xs text-[var(--color-text-primary)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--color-action-primary)] shrink-0" />
            <span>
              Passagem citada em foco:{' '}
              <strong className="font-mono">
                Passagem #{highlightedChunk.index} · Pág. {highlightedChunk.pageNumber}
              </strong>{' '}
              — {highlightedChunk.sectionHeading}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAskAboutChunk(highlightedChunk)}
              className="rounded-lg bg-[var(--color-action-primary)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-95 cursor-pointer whitespace-nowrap"
            >
              Aprofundar com Tutor Kudu
            </button>
            <button
              type="button"
              onClick={onClearHighlight}
              className="rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
            >
              Limpar foco
            </button>
          </div>
        </div>
      )}

      {/* Split Editorial Document Canvas + Margin Notes Rail */}
      <div className="flex min-h-0 flex-1 flex-col xl:flex-row overflow-hidden">
        {/* Main Editorial Document Passages */}
        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8">
          <div className="mx-auto max-w-2xl space-y-5">
            <header className="border-b border-[var(--color-border-default)] pb-4">
              <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
                {activeDocument.discipline} · {activeDocument.originalFilename}
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-[var(--color-text-primary)]">
                {activeDocument.title}
              </h2>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                {activeDocument.wordCount.toLocaleString('pt-PT')} palavras extraídas ·{' '}
                {activeDocument.pageCount ?? 1} página{(activeDocument.pageCount ?? 1) === 1 ? '' : 's'}
              </p>
            </header>

            {chunksLoading ? (
              <div className="flex items-center gap-2 py-12 text-xs text-[var(--color-text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--color-action-primary)]" />
                <span>A carregar passagens indexadas do documento...</span>
              </div>
            ) : filteredChunks.length === 0 ? (
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 text-center text-xs text-[var(--color-text-secondary)]">
                Nenhuma passagem corresponde a &ldquo;{searchTerm}&rdquo;.
              </div>
            ) : (
              filteredChunks.map((chunk) => {
                const isHighlighted = chunk.id === highlightedChunkId;
                return (
                  <article
                    key={chunk.id}
                    ref={(el) => {
                      if (el) chunkRefs.current.set(chunk.id, el);
                      else chunkRefs.current.delete(chunk.id);
                    }}
                    className={`rounded-2xl border p-5 transition-all ${
                      isHighlighted
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-subtle)] ring-2 ring-[var(--color-action-primary)]/25'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--color-border-default)]">
                      <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {chunk.sectionHeading}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                        Passagem #{chunk.index} · Pág. {chunk.pageNumber}
                      </span>
                    </div>

                    <p className="mt-3 text-[14px] leading-[1.7] text-[var(--color-text-primary)] whitespace-pre-wrap">
                      {chunk.text}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2 pt-2.5 border-t border-[var(--color-border-default)]">
                      <button
                        type="button"
                        onClick={() => handleCopyCitation(chunk)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                      >
                        {copiedChunkId === chunk.id ? (
                          <>
                            <Check className="h-3 w-3 text-[var(--color-status-success)]" />
                            <span>Citação copiada</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copiar citação</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setNoteChunk(chunk)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                      >
                        <StickyNote className="h-3 w-3" />
                        <span>Anotar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onAskAboutChunk(chunk)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                      >
                        <MessageSquarePlus className="h-3 w-3" />
                        <span>Perguntar ao Tutor</span>
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>

        {/* Margin Notes Rail (SCR-12) */}
        <aside
          aria-label="Anotações e margem"
          className="w-full xl:w-72 shrink-0 border-t xl:border-t-0 xl:border-l border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 flex flex-col overflow-hidden max-h-72 xl:max-h-none"
        >
          <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-4 py-3">
            <span className="text-xs font-bold text-[var(--color-text-primary)]">
              Anotações de Margem ({docNotes.length})
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {/* Inline Note Composer */}
            <form
              onSubmit={handleCreateNote}
              className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--color-text-primary)]">
                  {noteChunk
                    ? `Nota na Passagem #${noteChunk.index} (Pág. ${noteChunk.pageNumber})`
                    : 'Nova nota no documento'}
                </span>
                {noteChunk && (
                  <button
                    type="button"
                    onClick={() => setNoteChunk(null)}
                    className="text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                  >
                    Limpar
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Registe uma ideia, dúvida ou resumo pessoal..."
                className="w-full resize-none rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                loading={savingNote}
                disabled={!noteText.trim()}
                className="w-full"
              >
                Guardar nota marginal
              </Button>
            </form>

            {docNotes.length === 0 ? (
              <p className="px-1 text-xs text-[var(--color-text-muted)]">
                Ainda sem notas neste documento. Clique em &ldquo;Anotar&rdquo; em qualquer passagem
                ou escreva acima.
              </p>
            ) : (
              docNotes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                      Pág. {n.pageNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(n.id)}
                      aria-label="Eliminar nota"
                      className="text-[var(--color-text-muted)] hover:text-[var(--color-status-error)] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--color-text-primary)]">
                    {n.note}
                  </p>
                  {n.excerpt && (
                    <p className="line-clamp-2 text-[11px] italic text-[var(--color-text-muted)]">
                      &ldquo;{n.excerpt}&rdquo;
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
