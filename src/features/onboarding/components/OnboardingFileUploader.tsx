import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FileText,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  getReadableApiError,
  kudulaApi,
  KudulaApiError,
  MAX_CLIENT_UPLOAD_BYTES,
  MAX_CLIENT_UPLOAD_MB,
} from '@/src/lib/api/client';
import { formatBytes, formatNumber, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';

interface OnboardingFileUploaderProps {
  defaultDiscipline: string;
  heading: string;
  description: string;
  onUploaded?: () => void;
  compact?: boolean;
}

export function OnboardingFileUploader({
  defaultDiscipline,
  heading,
  description,
  onUploaded,
  compact = false,
}: OnboardingFileUploaderProps) {
  const {
    locale,
    activeWorkspace,
    documents,
    upsertLocalDocument,
    removeLocalDocument,
    openDocumentReader,
    pushToast,
  } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setErrorMsg(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.txt')) {
      setErrorMsg(
        L({
          pt: 'Nesta fase F1 são suportados ficheiros PDF (.pdf) e texto simples (.txt).',
          en: 'PDF (.pdf) and plain text (.txt) files are supported.',
          fr: 'Les fichiers PDF (.pdf) et texte brut (.txt) sont pris en charge.',
        }),
      );
      return;
    }
    if (file.size === 0) {
      setErrorMsg(
        L({
          pt: 'O ficheiro seleccionado está vazio (0 bytes).',
          en: 'The selected file is empty (0 bytes).',
          fr: 'Le fichier sélectionné est vide (0 octet).',
        }),
      );
      return;
    }
    if (file.size > MAX_CLIENT_UPLOAD_BYTES) {
      setErrorMsg(
        L({
          pt: `O ficheiro ultrapassa o limite máximo de ${MAX_CLIENT_UPLOAD_MB} MB por documento.`,
          en: `The file exceeds the maximum limit of ${MAX_CLIENT_UPLOAD_MB} MB per document.`,
          fr: `Le fichier dépasse la limite maximale de ${MAX_CLIENT_UPLOAD_MB} Mo par document.`,
        }),
      );
      return;
    }

    setUploading(true);
    try {
      const res = await kudulaApi.uploadDocumentFile({
        file,
        workspaceId: activeWorkspace?.id,
        discipline: defaultDiscipline || L({ pt: 'Geral', en: 'General', fr: 'Général' }),
      });
      upsertLocalDocument(res.data);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Documento guardado na Smart Library',
          en: 'Document saved to Smart Library',
          fr: 'Document enregistré dans la Smart Library',
        }),
        description: L({
          pt: `"${res.data.title}" foi extraído e ficará disponível na tua Biblioteca.`,
          en: `"${res.data.title}" was extracted and is now available in your Library.`,
          fr: `« ${res.data.title} » a été extrait et est disponible dans votre Bibliothèque.`,
        }),
      });
      onUploaded?.();
    } catch (err) {
      setErrorMsg(
        getReadableApiError(
          err,
          L({
            pt: 'Não foi possível importar o ficheiro.',
            en: 'Could not import the file.',
            fr: "Impossible d'importer le fichier.",
          }),
        ),
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleDelete = async (docId: string) => {
    setDeletingId(docId);
    try {
      await kudulaApi.deleteDocument(docId);
      removeLocalDocument(docId);
      pushToast({
        tone: 'info',
        title: L({ pt: 'Documento removido', en: 'Document removed', fr: 'Document supprimé' }),
        description: L({
          pt: 'O ficheiro foi eliminado da sua biblioteca pessoal.',
          en: 'The file was deleted from your personal library.',
          fr: 'Le fichier a été supprimé de votre bibliothèque personnelle.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao eliminar documento',
          en: 'Error deleting document',
          fr: 'Erreur lors de la suppression',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setDeletingId(null);
    }
  };

  const totalWords = documents.reduce((acc, d) => acc + d.wordCount, 0);

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 border-dashed transition-colors ${
          compact ? 'p-5' : 'p-6 sm:p-7'
        } text-center ${
          dragging
            ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
            : 'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,application/pdf,text/plain"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />

        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] border border-[var(--color-border-default)]">
          {uploading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Upload className="h-5 w-5" />
          )}
        </div>

        <h3 className="mt-3 text-sm font-bold text-[var(--color-text-primary)]">{heading}</h3>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--color-text-secondary)]">
          {description}
        </p>

        <div className="mt-4 flex flex-col items-center gap-2">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-bg-navy)] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>
              {uploading
                ? L({ pt: 'A extrair texto...', en: 'Extracting text...', fr: 'Extraction du texte...' })
                : L({
                    pt: 'Procurar Ficheiros Locais (PDF / TXT)',
                    en: 'Browse Local Files (PDF / TXT)',
                    fr: 'Parcourir les Fichiers Locaux (PDF / TXT)',
                  })}
            </span>
          </button>
          <span className="text-[11px] text-[var(--color-text-muted)]">
            {L({
              pt: `ou arrasta para esta área · Máx. ${MAX_CLIENT_UPLOAD_MB} MB · Texto + OCR multimodal de slides`,
              en: `or drag and drop here · Max ${MAX_CLIENT_UPLOAD_MB} MB · Text + multimodal slide OCR`,
              fr: `ou glissez-déposez ici · Max ${MAX_CLIENT_UPLOAD_MB} Mo · Texte + OCR multimodal`,
            })}
          </span>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-status-error-bg)] px-3.5 py-2.5 text-xs text-[var(--color-status-error)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Real Uploaded Documents List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--color-text-primary)]">
            {L({
              pt: `Fontes carregadas na tua biblioteca (${documents.length})`,
              en: `Sources loaded in your library (${documents.length})`,
              fr: `Sources chargées dans votre bibliothèque (${documents.length})`,
            })}
          </span>
          <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
            {formatNumber(locale, totalWords)}{' '}
            {L({ pt: 'palavras extraídas', en: 'words extracted', fr: 'mots extraits' })}
          </span>
        </div>

        {documents.length === 0 ? (
          <p className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-3 text-xs text-[var(--color-text-secondary)]">
            {L({
              pt: 'Ainda não carregaste nenhum ficheiro. Podes importar o teu primeiro PDF ou TXT agora ou continuar e carregar mais tarde na Biblioteca.',
              en: 'You have not uploaded any files yet. Import your first PDF or TXT now, or continue and add sources later in the Library.',
              fr: "Vous n'avez encore importé aucun fichier. Ajoutez votre premier PDF ou TXT maintenant, ou continuez pour le faire plus tard dans la Bibliothèque.",
            })}
          </p>
        ) : (
          <div className="space-y-2">
            {documents.slice(0, 4).map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                      {doc.title}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums truncate">
                      {doc.format.toUpperCase()} · {formatBytes(locale, doc.sizeBytes)} ·{' '}
                      {formatNumber(locale, doc.wordCount)}{' '}
                      {L({ pt: 'palavras', en: 'words', fr: 'mots' })} ·{' '}
                      <span
                        className={
                          doc.status === 'ready'
                            ? 'text-[var(--color-status-success)]'
                            : 'text-[var(--color-status-error)]'
                        }
                      >
                        {doc.status === 'ready'
                          ? L({ pt: 'Extraído e pronto', en: 'Extracted & ready', fr: 'Extrait et prêt' })
                          : L({ pt: 'Falha na extracção', en: 'Extraction failed', fr: "Échec d'extraction" })}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {doc.status === 'ready' && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-status-success)]" />
                  )}
                  <button
                    type="button"
                    onClick={() => openDocumentReader(doc.id)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 text-[11px] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                  >
                    <BookOpen className="h-3 w-3" />
                    <span>{L({ pt: 'Ler', en: 'Read', fr: 'Lire' })}</span>
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === doc.id}
                    onClick={() => handleDelete(doc.id)}
                    aria-label={L({
                      pt: `Eliminar ${doc.title}`,
                      en: `Delete ${doc.title}`,
                      fr: `Supprimer ${doc.title}`,
                    })}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-status-error-bg)] hover:text-[var(--color-status-error)] transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
