import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Edit3,
  FileText,
  Loader2,
  MessageSquarePlus,
  Mic,
  Plus,
  Save,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import {
  getReaderTypographyClasses,
  ManualTextEditHelpersBar,
  ReflowedTextContent,
  useReaderTypographyPrefs,
  WordFormattingToolbar,
} from '@/src/features/library/WordFormattingToolbar';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { formatNumber, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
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
  onLaunchVoice?: () => void;
  onDocumentUpdated?: (doc: LibraryDocument) => void;
}

function replaceChunkInDocumentText(
  fullText: string,
  chunks: DocumentChunk[],
  targetChunk: DocumentChunk,
  nextChunkText: string,
): string {
  if (fullText) {
    if (fullText.includes(targetChunk.text)) {
      return fullText.replace(targetChunk.text, nextChunkText);
    }
    const trimmedTarget = targetChunk.text.trim();
    if (trimmedTarget && fullText.includes(trimmedTarget)) {
      return fullText.replace(trimmedTarget, nextChunkText.trim());
    }
  }
  return chunks
    .map((c) => (c.id === targetChunk.id ? nextChunkText : c.text))
    .join('\n\n');
}

/**
 * SCR-12 — Reading Workspace (Leitura Activa)
 * Renders verified passages of the active linked Smart Library PDF/TXT document,
 * with full-width edge-to-edge Word-style formatting controls, inline & full-document
 * manual text editing, in-document search, direct citation jump & highlight, and Margin Notes.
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
  onLaunchVoice,
  onDocumentUpdated,
}: ReadingWorkspaceTabProps) {
  const { t, locale, pushToast } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const { prefs, updatePref, resetPrefs } = useReaderTypographyPrefs();
  const typography = getReaderTypographyClasses(prefs);

  const [searchTerm, setSearchTerm] = useState('');
  const [copiedChunkId, setCopiedChunkId] = useState<string | null>(null);
  const [noteChunk, setNoteChunk] = useState<DocumentChunk | null>(null);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Manual Word-style editing states (single passage or full document)
  const [editingChunkId, setEditingChunkId] = useState<string | null>(null);
  const [chunkDraft, setChunkDraft] = useState('');
  const [savingChunkId, setSavingChunkId] = useState<string | null>(null);

  const [isEditingFullDoc, setIsEditingFullDoc] = useState(false);
  const [fullDocDraft, setFullDocDraft] = useState('');
  const [savingFullDoc, setSavingFullDoc] = useState(false);

  const chunkRefs = useRef<Map<string, HTMLElement>>(new Map());
  const chunkTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fullDocTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setEditingChunkId(null);
    setChunkDraft('');
    setIsEditingFullDoc(false);
    setFullDocDraft('');
  }, [activeDocument?.id]);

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
        `página ${c.pageNumber}`.includes(q) ||
        `page ${c.pageNumber}`.includes(q),
    );
  }, [chunks, searchTerm]);

  const highlightedChunk = useMemo(
    () => chunks.find((c) => c.id === highlightedChunkId) ?? null,
    [chunks, highlightedChunkId],
  );

  const pageAbbrev = L({ pt: 'Pág.', en: 'p.', fr: 'p.' });
  const passageLabel = L({ pt: 'Passagem', en: 'Passage', fr: 'Passage' });

  const handleCopyCitation = async (chunk: DocumentChunk) => {
    const formatted = `"${chunk.text.slice(0, 220)}${chunk.text.length > 220 ? '...' : ''}" — ${chunk.documentTitle}, ${chunk.sectionHeading}, ${pageAbbrev} ${chunk.pageNumber} (${passageLabel} #${chunk.index}).`;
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

  const handleStartChunkEdit = (chunk: DocumentChunk) => {
    setIsEditingFullDoc(false);
    setEditingChunkId(chunk.id);
    setChunkDraft(chunk.text);
  };

  const handleSaveChunkEdit = async (chunk: DocumentChunk) => {
    if (!activeDocument) return;
    const cleaned = chunkDraft.trim();
    if (!cleaned) {
      pushToast({
        tone: 'error',
        title: L({ pt: 'Passagem vazia', en: 'Empty passage', fr: 'Passage vide' }),
        description: L({
          pt: 'A passagem não pode ficar vazia.',
          en: 'The passage cannot be empty.',
          fr: 'Le passage ne peut pas être vide.',
        }),
      });
      return;
    }

    setSavingChunkId(chunk.id);
    try {
      const nextExtracted = replaceChunkInDocumentText(
        activeDocument.extractedText || '',
        chunks,
        chunk,
        cleaned,
      );
      const res = await kudulaApi.updateDocument(activeDocument.id, {
        extractedText: nextExtracted,
      });
      onDocumentUpdated?.(res.data);
      setEditingChunkId(null);
      setChunkDraft('');
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Passagem actualizada',
          en: 'Passage updated',
          fr: 'Passage mis à jour',
        }),
        description: L({
          pt: 'O texto e a organização dos parágrafos foram guardados no documento.',
          en: 'Text and paragraph layout have been saved to the document.',
          fr: 'Le texte et la mise en forme des paragraphes ont été enregistrés dans le document.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao guardar passagem',
          en: 'Failed to save passage',
          fr: 'Erreur lors de l’enregistrement du passage',
        }),
        description:
          err instanceof KudulaApiError
            ? err.message
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setSavingChunkId(null);
    }
  };

  const handleStartFullDocEdit = () => {
    if (!activeDocument) return;
    setEditingChunkId(null);
    const baseText =
      activeDocument.extractedText?.trim() || chunks.map((c) => c.text).join('\n\n');
    setFullDocDraft(baseText);
    setIsEditingFullDoc(true);
  };

  const handleSaveFullDocEdit = async () => {
    if (!activeDocument) return;
    if (!fullDocDraft.trim()) {
      pushToast({
        tone: 'error',
        title: L({ pt: 'Texto vazio', en: 'Empty text', fr: 'Texte vide' }),
        description: L({
          pt: 'O conteúdo do documento não pode ficar vazio.',
          en: 'Document content cannot be empty.',
          fr: 'Le contenu du document ne peut pas être vide.',
        }),
      });
      return;
    }

    setSavingFullDoc(true);
    try {
      const res = await kudulaApi.updateDocument(activeDocument.id, {
        extractedText: fullDocDraft,
      });
      onDocumentUpdated?.(res.data);
      setIsEditingFullDoc(false);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Documento actualizado',
          en: 'Document updated',
          fr: 'Document mis à jour',
        }),
        description: L({
          pt: 'As edições de texto e parágrafos foram guardadas permanentemente.',
          en: 'Text and paragraph edits have been saved permanently.',
          fr: 'Les modifications du texte et des paragraphes ont été enregistrées définitivement.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao guardar documento',
          en: 'Failed to save document',
          fr: 'Erreur lors de l’enregistrement du document',
        }),
        description:
          err instanceof KudulaApiError
            ? err.message
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setSavingFullDoc(false);
    }
  };

  if (linkedDocuments.length === 0 || !activeDocument) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="max-w-md rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-8 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Nenhum documento aberto no Leitor Activo',
              en: 'No document open in Active Reader',
              fr: 'Aucun document ouvert dans le lecteur actif',
            })}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: 'Vincule pelo menos um ficheiro PDF ou TXT da sua Smart Library para ler o texto por passagens, criar notas marginais e verificar citações do Tutor Kudu.',
              en: 'Link at least one PDF or TXT file from your Smart Library to read by passages, create margin notes, and verify Tutor Kudu citations.',
              fr: 'Associez au moins un fichier PDF ou TXT depuis votre Smart Library pour lire par passages, créer des notes marginales et vérifier les citations du Tuteur Kudu.',
            })}
          </p>
          <Button
            size="sm"
            variant="primary"
            className="mt-5"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={onOpenAddSources}
          >
            {L({
              pt: 'Adicionar Fontes da Smart Library',
              en: 'Add Sources from Smart Library',
              fr: 'Ajouter des sources de la Smart Library',
            })}
          </Button>
        </div>
      </div>
    );
  }

  const baseFullDocText =
    activeDocument.extractedText?.trim() || chunks.map((c) => c.text).join('\n\n');

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Document Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-5 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileText className="h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
          {linkedDocuments.length > 1 ? (
            <select
              aria-label={L({
                pt: 'Seleccionar documento em leitura',
                en: 'Select active reading document',
                fr: 'Sélectionner le document en lecture',
              })}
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
            {activeDocument.format.toUpperCase()} · {activeDocument.pageCount ?? 1}{' '}
            {L({ pt: 'pág.', en: 'pp.', fr: 'p.' })} · {chunks.length}{' '}
            {L({ pt: 'passagens', en: 'passages', fr: 'passages' })}
          </span>
        </div>

        <div className="flex w-full sm:w-auto items-center gap-2">
          {onLaunchVoice && (
            <button
              type="button"
              onClick={onLaunchVoice}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--color-bg-navy)] px-3 text-xs font-semibold text-white hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Mic className="h-3.5 w-3.5 text-[#39B8FD]" />
              <span>{t('voice.talkFromDoc')}</span>
            </button>
          )}
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={L({
                pt: 'Localizar no documento...',
                en: 'Find in document...',
                fr: 'Rechercher dans le document...',
              })}
              className="h-8 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-8 pr-7 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label={L({
                  pt: 'Limpar pesquisa no documento',
                  en: 'Clear document search',
                  fr: 'Effacer la recherche dans le document',
                })}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Word-Style Typography, Alignment, Spacing & Manual Edit Toolbar */}
      <div className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-5 py-2">
        <WordFormattingToolbar
          prefs={prefs}
          onUpdatePref={updatePref}
          onResetPrefs={resetPrefs}
          rightSlot={
            isEditingFullDoc ? (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setIsEditingFullDoc(false)}
                  disabled={savingFullDoc}
                >
                  {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  loading={savingFullDoc}
                  leftIcon={<Save className="h-3.5 w-3.5" />}
                  onClick={() => void handleSaveFullDocEdit()}
                >
                  {L({ pt: 'Guardar texto', en: 'Save text', fr: 'Enregistrer le texte' })}
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                onClick={handleStartFullDocEdit}
              >
                {L({ pt: 'Editar documento', en: 'Edit document', fr: 'Modifier le document' })}
              </Button>
            )
          }
        />
      </div>

      {/* Focused Citation Callout Banner (when jumped from Tutor Kudu or SCR-29) */}
      {highlightedChunk && !isEditingFullDoc && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-action-primary)]/30 bg-[var(--color-bg-subtle)] px-5 py-2.5">
          <div className="flex items-center gap-2 text-xs text-[var(--color-text-primary)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--color-action-primary)] shrink-0" />
            <span>
              {L({
                pt: 'Passagem citada em foco:',
                en: 'Focused cited passage:',
                fr: 'Passage cité mis en évidence :',
              })}{' '}
              <strong className="font-mono">
                {passageLabel} #{highlightedChunk.index} · {pageAbbrev}{' '}
                {highlightedChunk.pageNumber}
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
              {L({
                pt: 'Aprofundar com Tutor Kudu',
                en: 'Explore with Tutor Kudu',
                fr: 'Approfondir avec le Tuteur Kudu',
              })}
            </button>
            <button
              type="button"
              onClick={onClearHighlight}
              className="rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
            >
              {L({ pt: 'Limpar foco', en: 'Clear focus', fr: 'Effacer le focus' })}
            </button>
          </div>
        </div>
      )}

      {/* Split Editorial Document Canvas + Margin Notes Rail */}
      <div className="flex min-h-0 flex-1 flex-col xl:flex-row overflow-hidden">
        {/* Main Editorial Document Passages */}
        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className={`mx-auto w-full ${typography.containerWidthClass} space-y-5`}>
            <header className="border-b border-[var(--color-border-default)] pb-4">
              <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
                {activeDocument.discipline} · {activeDocument.originalFilename}
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-[var(--color-text-primary)]">
                {activeDocument.title}
              </h2>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                {formatNumber(activeDocument.wordCount, locale)}{' '}
                {L({
                  pt: `palavras extraídas · ${activeDocument.pageCount ?? 1} ${(activeDocument.pageCount ?? 1) === 1 ? 'página' : 'páginas'}`,
                  en: `extracted words · ${activeDocument.pageCount ?? 1} ${(activeDocument.pageCount ?? 1) === 1 ? 'page' : 'pages'}`,
                  fr: `mots extraits · ${activeDocument.pageCount ?? 1} ${(activeDocument.pageCount ?? 1) === 1 ? 'page' : 'pages'}`,
                })}
              </p>
            </header>

            {isEditingFullDoc ? (
              <div className="rounded-2xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-surface)] p-4 sm:p-5 space-y-3 shadow-xs">
                <ManualTextEditHelpersBar
                  textareaRef={fullDocTextareaRef}
                  value={fullDocDraft}
                  onChange={setFullDocDraft}
                  onReset={() => setFullDocDraft(baseFullDocText)}
                  dirty={fullDocDraft !== baseFullDocText}
                />
                <textarea
                  ref={fullDocTextareaRef}
                  rows={22}
                  value={fullDocDraft}
                  onChange={(e) => setFullDocDraft(e.target.value)}
                  aria-label={L({
                    pt: 'Editor manual do texto completo do documento',
                    en: 'Manual editor for full document text',
                    fr: 'Éditeur manuel du texte complet du document',
                  })}
                  className={`w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 font-sans text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none ${typography.alignClass} ${typography.lineHeightClass} ${typography.fontSizeClass}`}
                />
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {L({
                    pt: 'Dica: use "Unificar parágrafos" para remover quebras de linha artificiais do PDF/OCR e alinhar todo o documento de borda a borda. Ao guardar, as passagens serão reindexadas automaticamente.',
                    en: 'Tip: use "Merge paragraphs" to remove artificial PDF/OCR line breaks and align the whole document edge-to-edge. Upon saving, passages are automatically reindexed.',
                    fr: 'Astuce : utilisez « Unifier les paragraphes » pour supprimer les sauts de ligne artificiels PDF/OCR et aligner le document bord à bord. À l’enregistrement, les passages seront automatiquement réindexés.',
                  })}
                </p>
              </div>
            ) : chunksLoading ? (
              <div className="flex items-center gap-2 py-12 text-xs text-[var(--color-text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--color-action-primary)]" />
                <span>
                  {L({
                    pt: 'A carregar passagens indexadas do documento...',
                    en: 'Loading indexed document passages...',
                    fr: 'Chargement des passages indexés du document...',
                  })}
                </span>
              </div>
            ) : filteredChunks.length === 0 ? (
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 text-center text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: `Nenhuma passagem corresponde a "${searchTerm}".`,
                  en: `No passage matches "${searchTerm}".`,
                  fr: `Aucun passage ne correspond à « ${searchTerm} ».`,
                })}
              </div>
            ) : (
              filteredChunks.map((chunk) => {
                const isHighlighted = chunk.id === highlightedChunkId;
                const isEditingThisChunk = editingChunkId === chunk.id;

                return (
                  <article
                    key={chunk.id}
                    ref={(el) => {
                      if (el) chunkRefs.current.set(chunk.id, el);
                      else chunkRefs.current.delete(chunk.id);
                    }}
                    className={`w-full rounded-2xl border ${typography.pagePaddingClass} transition-all ${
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
                        {passageLabel} #{chunk.index} · {pageAbbrev} {chunk.pageNumber}
                      </span>
                    </div>

                    {isEditingThisChunk ? (
                      <div className="mt-3 space-y-2.5">
                        <ManualTextEditHelpersBar
                          compact
                          textareaRef={chunkTextareaRef}
                          value={chunkDraft}
                          onChange={setChunkDraft}
                          onReset={() => setChunkDraft(chunk.text)}
                          dirty={chunkDraft !== chunk.text}
                        />
                        <textarea
                          ref={chunkTextareaRef}
                          rows={8}
                          value={chunkDraft}
                          onChange={(e) => setChunkDraft(e.target.value)}
                          aria-label={L({
                            pt: `Editar Passagem ${chunk.index}`,
                            en: `Edit Passage ${chunk.index}`,
                            fr: `Modifier le passage ${chunk.index}`,
                          })}
                          className={`w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-3 font-sans text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none ${typography.alignClass} ${typography.lineHeightClass} ${typography.fontSizeClass}`}
                        />
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setEditingChunkId(null);
                              setChunkDraft('');
                            }}
                            disabled={savingChunkId === chunk.id}
                          >
                            {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            loading={savingChunkId === chunk.id}
                            leftIcon={<Save className="h-3.5 w-3.5" />}
                            onClick={() => void handleSaveChunkEdit(chunk)}
                          >
                            {L({
                              pt: 'Guardar passagem',
                              en: 'Save passage',
                              fr: 'Enregistrer le passage',
                            })}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 w-full">
                        <ReflowedTextContent text={chunk.text} prefs={prefs} />
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2 pt-2.5 border-t border-[var(--color-border-default)]">
                      <button
                        type="button"
                        onClick={() =>
                          isEditingThisChunk
                            ? setEditingChunkId(null)
                            : handleStartChunkEdit(chunk)
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          isEditingThisChunk
                            ? 'bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                            : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>
                          {isEditingThisChunk
                            ? L({ pt: 'Fechar edição', en: 'Close editor', fr: 'Fermer l’édition' })
                            : L({
                                pt: 'Editar passagem',
                                en: 'Edit passage',
                                fr: 'Modifier le passage',
                              })}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyCitation(chunk)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                      >
                        {copiedChunkId === chunk.id ? (
                          <>
                            <Check className="h-3 w-3 text-[var(--color-status-success)]" />
                            <span>
                              {L({
                                pt: 'Citação copiada',
                                en: 'Citation copied',
                                fr: 'Citation copiée',
                              })}
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>
                              {L({
                                pt: 'Copiar citação',
                                en: 'Copy citation',
                                fr: 'Copier la citation',
                              })}
                            </span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setNoteChunk(chunk)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                      >
                        <StickyNote className="h-3 w-3" />
                        <span>{L({ pt: 'Anotar', en: 'Annotate', fr: 'Annoter' })}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onAskAboutChunk(chunk)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                      >
                        <MessageSquarePlus className="h-3 w-3" />
                        <span>
                          {L({
                            pt: 'Perguntar ao Tutor',
                            en: 'Ask Tutor',
                            fr: 'Demander au Tuteur',
                          })}
                        </span>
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
          aria-label={L({
            pt: 'Anotações e margem',
            en: 'Margin notes',
            fr: 'Notes marginales',
          })}
          className="w-full xl:w-72 shrink-0 border-t xl:border-t-0 xl:border-l border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 flex flex-col overflow-hidden max-h-72 xl:max-h-none"
        >
          <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-4 py-3">
            <span className="text-xs font-bold text-[var(--color-text-primary)]">
              {L({
                pt: `Anotações de Margem (${docNotes.length})`,
                en: `Margin Notes (${docNotes.length})`,
                fr: `Notes marginales (${docNotes.length})`,
              })}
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
                    ? L({
                        pt: `Nota na Passagem #${noteChunk.index} (Pág. ${noteChunk.pageNumber})`,
                        en: `Note on Passage #${noteChunk.index} (p. ${noteChunk.pageNumber})`,
                        fr: `Note sur le passage #${noteChunk.index} (p. ${noteChunk.pageNumber})`,
                      })
                    : L({
                        pt: 'Nova nota no documento',
                        en: 'New note on document',
                        fr: 'Nouvelle note sur le document',
                      })}
                </span>
                {noteChunk && (
                  <button
                    type="button"
                    onClick={() => setNoteChunk(null)}
                    className="text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                  >
                    {L({ pt: 'Limpar', en: 'Clear', fr: 'Effacer' })}
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={L({
                  pt: 'Registe uma ideia, dúvida ou resumo pessoal...',
                  en: 'Write down an idea, question, or personal summary...',
                  fr: 'Notez une idée, une question ou un résumé personnel...',
                })}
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
                {L({
                  pt: 'Guardar nota marginal',
                  en: 'Save margin note',
                  fr: 'Enregistrer la note marginale',
                })}
              </Button>
            </form>

            {docNotes.length === 0 ? (
              <p className="px-1 text-xs text-[var(--color-text-muted)]">
                {L({
                  pt: 'Ainda sem notas neste documento. Clique em "Anotar" em qualquer passagem ou escreva acima.',
                  en: 'No notes in this document yet. Click "Annotate" on any passage or type above.',
                  fr: 'Aucune note dans ce document pour le moment. Cliquez sur « Annoter » sur un passage ou écrivez ci-dessus.',
                })}
              </p>
            ) : (
              docNotes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                      {pageAbbrev} {n.pageNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(n.id)}
                      aria-label={L({
                        pt: 'Eliminar nota',
                        en: 'Delete note',
                        fr: 'Supprimer la note',
                      })}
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
