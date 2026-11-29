import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  Download,
  Eraser,
  FileText,
  IndentIncrease,
  List,
  Maximize2,
  Minus,
  Pencil,
  Pilcrow,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  WrapText,
  X,
} from 'lucide-react';
import { KuduCompanion } from '@/src/components/kudu/KuduCompanion';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { formatBytes, formatDateTime, formatNumber, pickLocale } from '@/src/lib/i18n';
import { emitKuduEvent } from '@/src/lib/kudu/kuduEventBus';
import { useApp } from '@/src/stores/appContext';
import {
  DEFAULT_READER_PREFS,
  loadReaderPrefs,
  parseDocumentBlocks,
  reflowTextToEditablePlainText,
  saveReaderPrefs,
  type ReaderAlignment,
  type ReaderLineHeight,
  type ReaderPagePadding,
  type ReaderParagraphSpacing,
  type ReaderTypographyPrefs,
} from './readerFormatting';

const ALIGN_CLASS: Record<ReaderAlignment, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
  justify: 'text-justify [text-justify:inter-word] hyphens-auto',
};

const LINE_HEIGHT_CLASS: Record<ReaderLineHeight, string> = {
  '1.45': 'leading-[1.45]',
  '1.7': 'leading-[1.7]',
  '2.0': 'leading-[2.0]',
  '2.3': 'leading-[2.3]',
};

const PARAGRAPH_SPACING_CLASS: Record<ReaderParagraphSpacing, string> = {
  compact: 'space-y-2.5',
  normal: 'space-y-4',
  relaxed: 'space-y-6',
};

const PAGE_PADDING_CLASS: Record<ReaderPagePadding, string> = {
  compact: 'px-4 py-4 sm:px-5 sm:py-5',
  normal: 'px-5 py-5 sm:px-8 sm:py-7',
  wide: 'px-6 py-6 sm:px-14 sm:py-9',
};

const FONT_SIZE_CLASS: Record<number, string> = {
  13: 'text-[13px]',
  14: 'text-[14px]',
  15: 'text-[15px]',
  16: 'text-[16px]',
  17: 'text-[17px]',
  18: 'text-[18px]',
  19: 'text-[19px]',
  20: 'text-[20px]',
  21: 'text-[21px]',
  22: 'text-[22px]',
};

export function DocumentReaderModal() {
  const {
    locale,
    documents,
    activeReaderDocId,
    closeDocumentReader,
    openDocumentInStudio,
    upsertLocalDocument,
    removeLocalDocument,
    pushToast,
  } = useApp();

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const doc = documents.find((d) => d.id === activeReaderDocId) ?? null;

  const [progressDraft, setProgressDraft] = useState(0);
  const [titleDraft, setTitleDraft] = useState('');
  const [disciplineDraft, setDisciplineDraft] = useState('');
  const [editingMeta, setEditingMeta] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reprocessing, setReprocessing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Word-style reader layout & manual text editing states
  const [prefs, setPrefs] = useState<ReaderTypographyPrefs>(() => loadReaderPrefs());
  const [editingText, setEditingText] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const [savingText, setSavingText] = useState(false);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  const docId = doc?.id ?? null;
  const isBackgroundOcrActive = Boolean(
    doc &&
      doc.status === 'ready' &&
      doc.pipeline?.some((s) => s.id === 'extract' && s.detail?.includes('segundo plano')),
  );

  useEffect(() => {
    saveReaderPrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    if (!doc) return;
    emitKuduEvent({
      type: 'document_opened',
      source: 'DocumentReaderModal',
    });
    setProgressDraft(doc.readingProgress);
    setTitleDraft(doc.title);
    setDisciplineDraft(doc.discipline);
    setTextDraft(doc.extractedText || doc.excerpt || '');
    setEditingMeta(false);
    setEditingText(false);
    setConfirmDelete(false);
    // Only reset local edit drafts when switching to a different document
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  useEffect(() => {
    if (!docId || !isBackgroundOcrActive || editingText) return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      void kudulaApi
        .getDocument(docId)
        .then((res) => {
          if (!cancelled && res.data) {
            upsertLocalDocument(res.data);
          }
        })
        .catch(() => {
          // Non-fatal background refresh
        });
    }, 8_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [docId, isBackgroundOcrActive, editingText, upsertLocalDocument]);

  useEffect(() => {
    if (!activeReaderDocId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !editingText) closeDocumentReader();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeReaderDocId, closeDocumentReader, editingText]);

  const rawContent = doc?.extractedText || doc?.excerpt || '';
  const renderedBlocks = useMemo(
    () => parseDocumentBlocks(rawContent, prefs.autoReflow),
    [rawContent, prefs.autoReflow],
  );

  if (!doc) return null;

  const hasUnsavedTextChanges = editingText && textDraft !== rawContent;

  const updatePref = <K extends keyof ReaderTypographyPrefs>(
    key: K,
    value: ReaderTypographyPrefs[K],
  ) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
  };

  const openManualTextEditor = () => {
    const baseText = doc.extractedText || doc.excerpt || '';
    // Start the manual editor with clean reflowed paragraphs if autoReflow is active
    setTextDraft(prefs.autoReflow ? reflowTextToEditablePlainText(baseText) : baseText);
    setEditingText(true);
    window.setTimeout(() => {
      editorRef.current?.focus();
    }, 40);
  };

  const applyEditorTransform = (
    transformSelection: (selected: string) => string,
    transformWhole?: (full: string) => string,
  ) => {
    const el = editorRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;

    if (end > start) {
      const before = textDraft.slice(0, start);
      const selected = textDraft.slice(start, end);
      const after = textDraft.slice(end);
      const replaced = transformSelection(selected);
      const next = `${before}${replaced}${after}`;
      setTextDraft(next);
      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start, start + replaced.length);
      });
      return;
    }

    if (transformWhole) {
      const next = transformWhole(textDraft);
      setTextDraft(next);
      window.requestAnimationFrame(() => el.focus());
    } else {
      const inserted = transformSelection('');
      const next = `${textDraft.slice(0, start)}${inserted}${textDraft.slice(end)}`;
      setTextDraft(next);
      window.requestAnimationFrame(() => {
        el.focus();
        const cursor = start + inserted.length;
        el.setSelectionRange(cursor, cursor);
      });
    }
  };

  const handleJoinSelectedLines = () => {
    applyEditorTransform(
      (selected) =>
        selected
          .replace(/([a-zà-ÿ])-\s*\n\s*([a-zà-ÿ])/gi, '$1$2')
          .replace(/\s*\n+\s*/g, ' ')
          .replace(/[ \t]{2,}/g, ' ')
          .trim(),
      (full) => reflowTextToEditablePlainText(full),
    );
  };

  const handleInsertParagraphBreak = () => {
    applyEditorTransform((selected) => (selected ? `\n\n${selected}\n\n` : '\n\n'));
  };

  const handleToggleBullets = () => {
    const defaultBulletItem = L({ pt: 'Novo ponto', en: 'New item', fr: 'Nouvel élément' });
    applyEditorTransform((selected) => {
      const target = selected || defaultBulletItem;
      const lines = target.split('\n');
      const allBulleted = lines.every((l) => !l.trim() || /^•\s+/.test(l.trim()));
      return lines
        .map((l) => {
          const trimmed = l.trim();
          if (!trimmed) return l;
          return allBulleted ? trimmed.replace(/^•\s+/, '') : `• ${trimmed.replace(/^[-*•]\s+/, '')}`;
        })
        .join('\n');
    });
  };

  const handleCleanWhitespace = () => {
    applyEditorTransform(
      (selected) =>
        selected
          .replace(/[ \t]+$/gm, '')
          .replace(/[ \t]{2,}/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim(),
      (full) =>
        full
          .replace(/[ \t]+$/gm, '')
          .replace(/[ \t]{2,}/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim(),
    );
  };

  const handleSaveEditedText = async () => {
    const cleaned = textDraft.trim();
    if (!cleaned) {
      pushToast({
        tone: 'warning',
        title: L({ pt: 'Texto vazio', en: 'Empty text', fr: 'Texte vide' }),
        description: L({
          pt: 'O documento não pode ser guardado sem conteúdo textual.',
          en: 'A document cannot be saved without text content.',
          fr: 'Un document ne peut pas être enregistré sans contenu textuel.',
        }),
      });
      return;
    }
    setSavingText(true);
    try {
      const res = await kudulaApi.updateDocument(doc.id, {
        extractedText: cleaned,
      });
      upsertLocalDocument(res.data);
      setEditingText(false);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Texto actualizado e guardado',
          en: 'Text updated and saved',
          fr: 'Texte mis à jour et enregistré',
        }),
        description: L({
          pt: `Edição aplicada (${formatNumber(res.data.wordCount, locale)} palavras) e persistida na sua biblioteca.`,
          en: `Edit applied (${formatNumber(res.data.wordCount, locale)} words) and saved to your library.`,
          fr: `Modification appliquée (${formatNumber(res.data.wordCount, locale)} mots) et enregistrée dans votre bibliothèque.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao guardar edição do texto',
          en: 'Failed to save text edit',
          fr: 'Erreur lors de l’enregistrement du texte',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setSavingText(false);
    }
  };

  const handleSaveChanges = async (nextProgress?: number) => {
    setSaving(true);
    try {
      const res = await kudulaApi.updateDocument(doc.id, {
        title: titleDraft.trim() || doc.title,
        discipline: disciplineDraft.trim() || doc.discipline,
        readingProgress: nextProgress ?? progressDraft,
      });
      upsertLocalDocument(res.data);
      setEditingMeta(false);
      pushToast({
        tone: 'success',
        title: L({ pt: 'Progresso guardado', en: 'Progress saved', fr: 'Progression enregistrée' }),
        description: L({
          pt: `Leitura actualizada para ${res.data.readingProgress}% em "${res.data.title}".`,
          en: `Reading updated to ${res.data.readingProgress}% in "${res.data.title}".`,
          fr: `Lecture mise à jour à ${res.data.readingProgress}% dans « ${res.data.title} ».`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao actualizar documento',
          en: 'Failed to update document',
          fr: 'Erreur lors de la mise à jour du document',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReprocess = async () => {
    setReprocessing(true);
    emitKuduEvent({ type: 'source_verification_started', source: 'DocumentReaderModal:reprocess' });
    try {
      const res = await kudulaApi.reprocessDocument(doc.id);
      upsertLocalDocument(res.data);
      setEditingText(false);
      if (res.data.status === 'ready') {
        emitKuduEvent({ type: 'source_verification_completed', source: 'DocumentReaderModal:reprocess' });
      } else {
        emitKuduEvent({ type: 'citation_issue_detected', source: 'DocumentReaderModal:reprocess_warning' });
      }
      pushToast({
        tone: res.data.status === 'ready' ? 'success' : 'warning',
        title:
          res.data.status === 'ready'
            ? L({
                pt: 'Documento reprocessado com sucesso',
                en: 'Document reprocessed successfully',
                fr: 'Document retraité avec succès',
              })
            : L({
                pt: 'Reprocessamento concluído com aviso',
                en: 'Reprocessing completed with warning',
                fr: 'Retraitement terminé avec avertissement',
              }),
        description:
          res.data.status === 'ready'
            ? L({
                pt: `${formatNumber(res.data.wordCount, locale)} palavras extraídas e prontas para leitura.`,
                en: `${formatNumber(res.data.wordCount, locale)} words extracted and ready to read.`,
                fr: `${formatNumber(res.data.wordCount, locale)} mots extraits et prêts à être lus.`,
              })
            : res.data.errorMessage,
      });
    } catch (err) {
      emitKuduEvent({ type: 'operation_failed', source: 'DocumentReaderModal:reprocess' });
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha ao reprocessar',
          en: 'Reprocessing failed',
          fr: 'Échec du retraitement',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Erro inesperado.', en: 'Unexpected error.', fr: 'Erreur inattendue.' }),
      });
    } finally {
      setReprocessing(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await kudulaApi.downloadDocumentFile(doc.id, doc.originalFilename);
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Transferência iniciada',
          en: 'Download started',
          fr: 'Téléchargement démarré',
        }),
        description: L({
          pt: `Ficheiro original "${doc.originalFilename}" descarregado.`,
          en: `Original file "${doc.originalFilename}" downloaded.`,
          fr: `Fichier original « ${doc.originalFilename} » téléchargé.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha na transferência',
          en: 'Download failed',
          fr: 'Échec du téléchargement',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await kudulaApi.deleteDocument(doc.id);
      removeLocalDocument(doc.id);
      pushToast({
        tone: 'info',
        title: L({ pt: 'Documento eliminado', en: 'Document deleted', fr: 'Document supprimé' }),
        description: L({
          pt: `"${doc.title}" foi removido permanentemente da sua biblioteca.`,
          en: `"${doc.title}" was permanently removed from your library.`,
          fr: `« ${doc.title} » a été définitivement supprimé de votre bibliothèque.`,
        }),
      });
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
      setDeleting(false);
    }
  };

  const localizeStageTitle = (id: string, fallback: string) => {
    const map: Record<string, { pt: string; en: string; fr: string }> = {
      validate: { pt: 'Carregar e Validar', en: 'Upload & Validate', fr: 'Charger et valider' },
      extract: { pt: 'Extrair Conteúdo', en: 'Extract Content', fr: 'Extraire le contenu' },
      structure: { pt: 'Compreender a Estrutura', en: 'Analyze Structure', fr: 'Analyser la structure' },
      index: { pt: 'Indexar na Pesquisa', en: 'Index for Search', fr: 'Indexer pour la recherche' },
      prepare: { pt: 'Preparar Leitor & Studio', en: 'Prepare Reader & Studio', fr: 'Préparer Lecteur & Studio' },
      persist: { pt: 'Guardar na Biblioteca', en: 'Save to Library', fr: 'Enregistrer dans la bibliothèque' },
    };
    return map[id] ? L(map[id]) : fallback;
  };

  const fontSizeClass = FONT_SIZE_CLASS[prefs.fontSizePx] ?? 'text-[15px]';
  const alignClass = ALIGN_CLASS[prefs.alignment];
  const lineHeightClass = LINE_HEIGHT_CLASS[prefs.lineHeight];
  const paragraphSpacingClass = PARAGRAPH_SPACING_CLASS[prefs.paragraphSpacing];
  const pagePaddingClass = PAGE_PADDING_CLASS[prefs.pagePadding];
  const shouldIndentParagraph =
    prefs.firstLineIndent && (prefs.alignment === 'left' || prefs.alignment === 'justify');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={L({
        pt: `Leitor de documento: ${doc.title}`,
        en: `Document reader: ${doc.title}`,
        fr: `Lecteur de document : ${doc.title}`,
      })}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-5 backdrop-blur-[2px]"
      onClick={closeDocumentReader}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Deep Navy Header */}
        <div className="flex items-start justify-between gap-4 bg-[var(--color-bg-navy)] px-6 py-4 text-white">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
              <span className="inline-flex items-center gap-1 rounded bg-white/12 px-2 py-0.5 font-semibold text-[#39B8FD]">
                <FileText className="h-3 w-3" />
                {doc.format.toUpperCase()}
              </span>
              <span className="rounded bg-white/10 px-2 py-0.5 text-slate-200">
                {doc.discipline}
              </span>
              {doc.status === 'ready' ? (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  {L({ pt: 'Pronto', en: 'Ready', fr: 'Prêt' })}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded bg-red-500/20 px-2 py-0.5 text-red-200">
                  <AlertTriangle className="h-3 w-3" />
                  {L({ pt: 'Erro de extracção', en: 'Extraction error', fr: 'Erreur d’extraction' })}
                </span>
              )}
              <span className="text-slate-400">SHA-256: {doc.sha256Prefix}</span>
            </div>

            {editingMeta ? (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  placeholder={L({
                    pt: 'Título do documento',
                    en: 'Document title',
                    fr: 'Titre du document',
                  })}
                  className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-semibold text-white placeholder:text-slate-400 focus:border-[#39B8FD] focus:outline-none"
                />
                <input
                  type="text"
                  value={disciplineDraft}
                  onChange={(e) => setDisciplineDraft(e.target.value)}
                  placeholder={L({
                    pt: 'Disciplina / Cadeira',
                    en: 'Subject / Course',
                    fr: 'Matière / Cours',
                  })}
                  className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white placeholder:text-slate-400 focus:border-[#39B8FD] focus:outline-none"
                />
              </div>
            ) : (
              <h2 className="mt-1.5 truncate text-xl font-bold tracking-tight text-white">
                {doc.title}
              </h2>
            )}

            <p className="mt-1 font-mono text-[11px] text-slate-300">
              {doc.originalFilename} · {formatBytes(doc.sizeBytes, locale)}
              {doc.pageCount
                ? ` · ${doc.pageCount} ${L({ pt: 'págs', en: 'pages', fr: 'pages' })}`
                : ''}{' '}
              · {formatNumber(doc.wordCount, locale)}{' '}
              {L({ pt: 'palavras', en: 'words', fr: 'mots' })} ·{' '}
              {L({ pt: 'Guardado em', en: 'Saved on', fr: 'Enregistré le' })}{' '}
              {formatDateTime(doc.createdAt, locale)}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <KuduCompanion size="xs" surface="document_reader" />
            <button
              type="button"
              onClick={closeDocumentReader}
              aria-label={L({ pt: 'Fechar leitor', en: 'Close reader', fr: 'Fermer le lecteur' })}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Action & Reading Progress Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-secondary)]">
              <BookOpen className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
              <span>{L({ pt: 'Progresso:', en: 'Progress:', fr: 'Progression :' })}</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={progressDraft}
                onChange={(e) => setProgressDraft(Number(e.target.value))}
                className="w-24 accent-[var(--color-action-primary)] cursor-pointer"
              />
              <span className="font-mono text-xs font-semibold text-[var(--color-text-primary)] tabular-nums w-8">
                {progressDraft}%
              </span>
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveChanges()}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-2.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              <span>
                {saving
                  ? L({ pt: 'A guardar...', en: 'Saving...', fr: 'Enregistrement...' })
                  : L({ pt: 'Guardar', en: 'Save', fr: 'Enregistrer' })}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setEditingMeta((v) => !v)}
              className="inline-flex h-7 items-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer whitespace-nowrap"
            >
              {editingMeta
                ? L({ pt: 'Cancelar metadados', en: 'Cancel metadata', fr: 'Annuler métadonnées' })
                : L({ pt: 'Editar metadados', en: 'Edit metadata', fr: 'Modifier métadonnées' })}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {doc.status === 'ready' && (
              <button
                type="button"
                onClick={() => openDocumentInStudio(doc.id)}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[var(--color-bg-navy)] px-2.5 text-xs font-semibold text-white hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#39B8FD]" />
                <span>
                  {L({ pt: 'Estudar no Studio', en: 'Study in Studio', fr: 'Étudier dans le Studio' })}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={reprocessing}
              onClick={handleReprocess}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reprocessing ? 'animate-spin' : ''}`} />
              <span>{L({ pt: 'Reprocessar', en: 'Reprocess', fr: 'Retraiter' })}</span>
            </button>

            <button
              type="button"
              disabled={downloading}
              onClick={handleDownload}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{L({ pt: 'Descarregar', en: 'Download', fr: 'Télécharger' })}</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error-bg)] px-2.5 text-xs font-semibold text-[var(--color-status-error)] hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{L({ pt: 'Eliminar', en: 'Delete', fr: 'Supprimer' })}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-lg bg-[var(--color-status-error-bg)] px-2 py-1">
                <span className="text-[11px] font-semibold text-[var(--color-status-error)]">
                  {L({ pt: 'Confirmar?', en: 'Confirm?', fr: 'Confirmer ?' })}
                </span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="rounded bg-[var(--color-status-error)] px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                >
                  {deleting ? '...' : L({ pt: 'Sim', en: 'Yes', fr: 'Oui' })}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--color-text-secondary)] cursor-pointer"
                >
                  {L({ pt: 'Não', en: 'No', fr: 'Non' })}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Word-Style Formatting, Paragraph, Alignment & Manual Editing Toolbar */}
        {doc.status === 'ready' && (
          <div className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {/* Alignment Controls (Left / Center / Right / Justify) */}
                <div
                  className="inline-flex items-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-0.5"
                  role="group"
                  aria-label={L({ pt: 'Alinhamento do texto', en: 'Text alignment', fr: 'Alignement du texte' })}
                >
                  {(
                    [
                      {
                        id: 'left',
                        label: L({ pt: 'Alinhar à esquerda', en: 'Align left', fr: 'Aligner à gauche' }),
                        icon: AlignLeft,
                      },
                      {
                        id: 'center',
                        label: L({ pt: 'Centralizar', en: 'Center', fr: 'Centrer' }),
                        icon: AlignCenter,
                      },
                      {
                        id: 'right',
                        label: L({ pt: 'Alinhar à direita', en: 'Align right', fr: 'Aligner à droite' }),
                        icon: AlignRight,
                      },
                      {
                        id: 'justify',
                        label: L({
                          pt: 'Justificar (esquerda e direita)',
                          en: 'Justify (left and right)',
                          fr: 'Justifier (gauche et droite)',
                        }),
                        icon: AlignJustify,
                      },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => {
                    const active = prefs.alignment === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        title={label}
                        aria-label={label}
                        aria-pressed={active}
                        onClick={() => updatePref('alignment', id)}
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)] shadow-xs'
                            : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </div>

                {/* Line Spacing (Entrelinhas) */}
                <label
                  title={L({ pt: 'Espaçamento entre linhas', en: 'Line spacing', fr: 'Interligne' })}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-secondary)]"
                >
                  <ArrowUpDown className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                  <select
                    aria-label={L({ pt: 'Espaçamento entre linhas', en: 'Line spacing', fr: 'Interligne' })}
                    value={prefs.lineHeight}
                    onChange={(e) => updatePref('lineHeight', e.target.value as ReaderLineHeight)}
                    className="bg-transparent text-[11px] font-semibold text-[var(--color-text-primary)] focus:outline-none cursor-pointer"
                  >
                    <option value="1.45">{L({ pt: 'Linha 1,45', en: 'Line 1.45', fr: 'Ligne 1,45' })}</option>
                    <option value="1.7">{L({ pt: 'Linha 1,70', en: 'Line 1.70', fr: 'Ligne 1,70' })}</option>
                    <option value="2.0">{L({ pt: 'Linha 2,00', en: 'Line 2.00', fr: 'Ligne 2,00' })}</option>
                    <option value="2.3">{L({ pt: 'Linha 2,30', en: 'Line 2.30', fr: 'Ligne 2,30' })}</option>
                  </select>
                </label>

                {/* Paragraph Spacing */}
                <label
                  title={L({ pt: 'Espaçamento entre parágrafos', en: 'Paragraph spacing', fr: 'Espacement des paragraphes' })}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-secondary)]"
                >
                  <Pilcrow className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                  <select
                    aria-label={L({ pt: 'Espaçamento entre parágrafos', en: 'Paragraph spacing', fr: 'Espacement des paragraphes' })}
                    value={prefs.paragraphSpacing}
                    onChange={(e) =>
                      updatePref('paragraphSpacing', e.target.value as ReaderParagraphSpacing)
                    }
                    className="bg-transparent text-[11px] font-semibold text-[var(--color-text-primary)] focus:outline-none cursor-pointer"
                  >
                    <option value="compact">{L({ pt: 'Parágrafo curto', en: 'Compact spacing', fr: 'Paragraphe serré' })}</option>
                    <option value="normal">{L({ pt: 'Parágrafo médio', en: 'Normal spacing', fr: 'Paragraphe moyen' })}</option>
                    <option value="relaxed">{L({ pt: 'Parágrafo amplo', en: 'Relaxed spacing', fr: 'Paragraphe large' })}</option>
                  </select>
                </label>

                {/* First-Line Paragraph Indent */}
                <button
                  type="button"
                  title={L({
                    pt: 'Recuo na 1.ª linha de cada parágrafo',
                    en: 'First-line paragraph indentation',
                    fr: 'Retrait de première ligne de chaque paragraphe',
                  })}
                  aria-pressed={prefs.firstLineIndent}
                  onClick={() => updatePref('firstLineIndent', !prefs.firstLineIndent)}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors cursor-pointer ${
                    prefs.firstLineIndent
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  <IndentIncrease className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{L({ pt: 'Recuo', en: 'Indent', fr: 'Retrait' })}</span>
                </button>

                {/* Font Size Stepper */}
                <div
                  className="inline-flex h-8 items-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-1"
                  role="group"
                  aria-label={L({ pt: 'Tamanho da letra', en: 'Font size', fr: 'Taille du texte' })}
                >
                  <button
                    type="button"
                    title={L({ pt: 'Diminuir tamanho da letra', en: 'Decrease font size', fr: 'Réduire la taille du texte' })}
                    aria-label={L({ pt: 'Diminuir letra', en: 'Decrease font', fr: 'Réduire la police' })}
                    disabled={prefs.fontSizePx <= 13}
                    onClick={() => updatePref('fontSizePx', Math.max(13, prefs.fontSizePx - 1))}
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="px-1.5 font-mono text-[11px] font-semibold text-[var(--color-text-primary)] tabular-nums">
                    {prefs.fontSizePx}px
                  </span>
                  <button
                    type="button"
                    title={L({ pt: 'Aumentar tamanho da letra', en: 'Increase font size', fr: 'Augmenter la taille du texte' })}
                    aria-label={L({ pt: 'Aumentar letra', en: 'Increase font', fr: 'Augmenter la police' })}
                    disabled={prefs.fontSizePx >= 22}
                    onClick={() => updatePref('fontSizePx', Math.min(22, prefs.fontSizePx + 1))}
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>

                {/* Page Margins / Width */}
                <label
                  title={L({ pt: 'Margens laterais da folha', en: 'Page side margins', fr: 'Marges latérales de la page' })}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-secondary)]"
                >
                  <Maximize2 className="h-3 w-3 text-[var(--color-text-muted)]" />
                  <select
                    aria-label={L({ pt: 'Margens da página', en: 'Page margins', fr: 'Marges de la page' })}
                    value={prefs.pagePadding}
                    onChange={(e) => updatePref('pagePadding', e.target.value as ReaderPagePadding)}
                    className="bg-transparent text-[11px] font-semibold text-[var(--color-text-primary)] focus:outline-none cursor-pointer"
                  >
                    <option value="compact">{L({ pt: 'Margem estreita', en: 'Narrow margin', fr: 'Marge étroite' })}</option>
                    <option value="normal">{L({ pt: 'Margem normal', en: 'Normal margin', fr: 'Marge normale' })}</option>
                    <option value="wide">{L({ pt: 'Margem larga', en: 'Wide margin', fr: 'Marge large' })}</option>
                  </select>
                </label>

                {/* Auto-Reflow Toggle */}
                {!editingText && (
                  <button
                    type="button"
                    title={L({
                      pt: 'Ajustar automaticamente quebras de linha artificiais de PDF/OCR para preencher toda a largura',
                      en: 'Automatically fix artificial PDF/OCR line breaks to fill the full width',
                      fr: 'Corriger automatiquement les sauts de ligne artificiels PDF/OCR pour remplir toute la largeur',
                    })}
                    aria-pressed={prefs.autoReflow}
                    onClick={() => updatePref('autoReflow', !prefs.autoReflow)}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors cursor-pointer ${
                      prefs.autoReflow
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    <WrapText className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">
                      {L({ pt: 'Ajustar parágrafos', en: 'Reflow paragraphs', fr: 'Ajuster paragraphes' })}
                    </span>
                  </button>
                )}

                {/* Reset typography prefs */}
                <button
                  type="button"
                  title={L({ pt: 'Repor formatação visual padrão', en: 'Reset default formatting', fr: 'Réinitialiser le formatage par défaut' })}
                  onClick={() => setPrefs(DEFAULT_READER_PREFS)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Manual Text Edit Mode Toggle */}
              <div className="flex items-center gap-2">
                {!editingText ? (
                  <button
                    type="button"
                    onClick={openManualTextEditor}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-action-primary)] bg-[var(--color-bg-container)] px-3 text-xs font-semibold text-[var(--color-action-primary)] hover:opacity-90 cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>{L({ pt: 'Editar texto', en: 'Edit text', fr: 'Modifier le texte' })}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={savingText}
                      onClick={() => setEditingText(false)}
                      className="inline-flex h-8 items-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                    >
                      {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
                    </button>
                    <button
                      type="button"
                      disabled={savingText}
                      onClick={handleSaveEditedText}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>
                        {savingText
                          ? L({ pt: 'A guardar...', en: 'Saving...', fr: 'Enregistrement...' })
                          : L({ pt: 'Guardar texto', en: 'Save text', fr: 'Enregistrer le texte' })}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Secondary Manual Editing Helpers (Visible when editing text manually) */}
            {editingText && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border-default)] pt-2">
                <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {L({ pt: 'Edição manual:', en: 'Manual edit:', fr: 'Édition manuelle :' })}
                </span>
                <button
                  type="button"
                  onClick={handleJoinSelectedLines}
                  title={L({
                    pt: 'Une linhas partidas dentro do trecho seleccionado (ou em todo o documento)',
                    en: 'Join broken lines in the selected passage (or the entire document)',
                    fr: 'Fusionne les lignes coupées dans la sélection (ou tout le document)',
                  })}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                >
                  <WrapText className="h-3 w-3 text-[var(--color-action-primary)]" />
                  <span>{L({ pt: 'Unificar parágrafos', en: 'Unify paragraphs', fr: 'Unifier paragraphes' })}</span>
                </button>
                <button
                  type="button"
                  onClick={handleInsertParagraphBreak}
                  title={L({
                    pt: 'Insere uma quebra de parágrafo na posição do cursor',
                    en: 'Insert a paragraph break at the cursor position',
                    fr: 'Insère un saut de paragraphe à la position du curseur',
                  })}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                >
                  <Pilcrow className="h-3 w-3 text-[var(--color-action-primary)]" />
                  <span>{L({ pt: 'Novo parágrafo', en: 'New paragraph', fr: 'Nouveau paragraphe' })}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleBullets}
                  title={L({
                    pt: 'Aplica ou remove marcadores de lista nas linhas seleccionadas',
                    en: 'Toggle bullet markers on selected lines',
                    fr: 'Ajoute ou retire des puces sur les lignes sélectionnées',
                  })}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                >
                  <List className="h-3 w-3 text-[var(--color-action-primary)]" />
                  <span>{L({ pt: 'Lista', en: 'List', fr: 'Liste' })}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCleanWhitespace}
                  title={L({
                    pt: 'Remove linhas em branco excessivas e espaços duplicados',
                    en: 'Remove excessive blank lines and duplicate spaces',
                    fr: 'Supprime les lignes vides excessives et les espaces doubles',
                  })}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                >
                  <Eraser className="h-3 w-3 text-[var(--color-action-primary)]" />
                  <span>{L({ pt: 'Limpar espaços', en: 'Clean spaces', fr: 'Nettoyer espaces' })}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTextDraft(rawContent)}
                  title={L({
                    pt: 'Restaura o texto original guardado no servidor',
                    en: 'Restore the original text saved on the server',
                    fr: 'Restaure le texte original enregistré sur le serveur',
                  })}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{L({ pt: 'Repor original', en: 'Restore original', fr: 'Restaurer l’original' })}</span>
                </button>
                {hasUnsavedTextChanges && (
                  <span className="ml-auto font-mono text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                    {L({ pt: 'Alterações por guardar', en: 'Unsaved changes', fr: 'Modifications non enregistrées' })}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Main Extracted Content Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-5">
          {doc.status === 'failed' ? (
            <div className="rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-status-error-bg)] p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-status-error)]" />
                <div className="flex-1">
                  <h3 className="text-sm font-bold text-[var(--color-status-error)]">
                    {L({
                      pt: 'Falha na extracção de texto',
                      en: 'Text extraction failed',
                      fr: 'Échec de l’extraction de texte',
                    })}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--color-text-primary)]">
                    {doc.errorMessage ||
                      L({
                        pt: 'Não foi possível ler a camada textual deste documento durante a ingestão.',
                        en: 'Could not read the text layer of this document during ingestion.',
                        fr: 'Impossible de lire la couche textuelle de ce document lors de l’ingestion.',
                      })}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={reprocessing}
                      onClick={handleReprocess}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-bg-navy)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${reprocessing ? 'animate-spin' : ''}`} />
                      <span>
                        {L({
                          pt: 'Tentar reprocessar agora',
                          en: 'Try reprocessing now',
                          fr: 'Réessayer le retraitement',
                        })}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs font-medium text-[var(--color-text-primary)] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        {L({
                          pt: 'Transferir ficheiro original',
                          en: 'Download original file',
                          fr: 'Télécharger le fichier original',
                        })}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {editingText
                    ? L({
                        pt: 'Modo de Edição Manual · Ajuste livre de parágrafos e texto',
                        en: 'Manual Edit Mode · Freely adjust paragraphs and text',
                        fr: 'Mode édition manuelle · Ajustez librement paragraphes et texte',
                      })
                    : L({
                        pt: 'Conteúdo Extraído · Leitura Directa',
                        en: 'Extracted Content · Direct Reading',
                        fr: 'Contenu extrait · Lecture directe',
                      })}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--color-status-success)]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {L({
                    pt: 'Persistido na sua conta privada',
                    en: 'Persisted in your private account',
                    fr: 'Sauvegardé dans votre compte privé',
                  })}
                </span>
              </div>

              <div
                className={`w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] ${pagePaddingClass}`}
              >
                {editingText ? (
                  <textarea
                    ref={editorRef}
                    value={textDraft}
                    onChange={(e) => setTextDraft(e.target.value)}
                    spellCheck
                    rows={22}
                    aria-label={L({
                      pt: 'Editor manual do texto do documento',
                      en: 'Manual document text editor',
                      fr: 'Éditeur manuel du texte du document',
                    })}
                    className={`w-full min-h-[54vh] resize-y rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-4 font-sans text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none ${fontSizeClass} ${lineHeightClass} ${alignClass}`}
                  />
                ) : (
                  <article
                    lang={locale}
                    className={`w-full font-sans text-[var(--color-text-primary)] ${fontSizeClass} ${lineHeightClass} ${paragraphSpacingClass} ${alignClass}`}
                  >
                    {renderedBlocks.length > 0 ? (
                      renderedBlocks.map((block, idx) => {
                        if (block.kind === 'page_marker') {
                          return (
                            <div
                              key={idx}
                              className="flex items-center gap-3 pt-2 text-left select-none"
                            >
                              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                                {block.text}
                              </span>
                              <span className="h-px flex-1 bg-[var(--color-border-default)]" />
                            </div>
                          );
                        }

                        if (block.kind === 'heading') {
                          return (
                            <h3
                              key={idx}
                              className={`pt-1 font-bold tracking-tight text-[var(--color-text-primary)] ${
                                prefs.alignment === 'justify' ? 'text-left' : alignClass
                              }`}
                            >
                              {block.text}
                            </h3>
                          );
                        }

                        if (block.kind === 'list_item') {
                          return (
                            <p key={idx} className="w-full break-words pl-5 -indent-3">
                              {block.text}
                            </p>
                          );
                        }

                        if (block.kind === 'table_line') {
                          return (
                            <p
                              key={idx}
                              className="w-full break-words rounded-md bg-[var(--color-bg-subtle)]/70 px-3 py-1.5 font-mono text-[13px] text-left"
                            >
                              {block.text}
                            </p>
                          );
                        }

                        return (
                          <p
                            key={idx}
                            className={`w-full break-words ${
                              !prefs.autoReflow ? 'whitespace-pre-wrap' : ''
                            } ${shouldIndentParagraph ? 'indent-7' : ''}`}
                          >
                            {block.text}
                          </p>
                        );
                      })
                    ) : (
                      <p className="text-sm text-[var(--color-text-muted)]">
                        {L({
                          pt: 'Sem texto disponível para exibição.',
                          en: 'No text available to display.',
                          fr: 'Aucun texte disponible à afficher.',
                        })}
                      </p>
                    )}
                  </article>
                )}
              </div>
            </div>
          )}

          {/* Pipeline Audit Summary */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-3">
              {L({
                pt: 'Estado do Pipeline de Ingestão (6 Etapas)',
                en: 'Ingestion Pipeline Status (6 Stages)',
                fr: 'Statut du pipeline d’ingestion (6 étapes)',
              })}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {doc.pipeline.map((stage) => (
                <div
                  key={stage.id}
                  className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      0{stage.step}
                    </span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        stage.status === 'completed'
                          ? 'bg-[var(--color-status-success)]'
                          : stage.status === 'failed'
                            ? 'bg-[var(--color-status-error)]'
                            : 'bg-[var(--color-border-strong)]'
                      }`}
                    />
                  </div>
                  <p className="mt-1 text-[11px] font-semibold text-[var(--color-text-primary)] leading-tight">
                    {localizeStageTitle(stage.id, stage.title)}
                  </p>
                  {stage.detail && (
                    <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--color-text-muted)]">
                      {stage.detail}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
