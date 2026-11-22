import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-PT', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function DocumentReaderModal() {
  const {
    documents,
    activeReaderDocId,
    closeDocumentReader,
    openDocumentInStudio,
    upsertLocalDocument,
    removeLocalDocument,
    pushToast,
  } = useApp();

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

  useEffect(() => {
    if (!doc) return;
    setProgressDraft(doc.readingProgress);
    setTitleDraft(doc.title);
    setDisciplineDraft(doc.discipline);
    setEditingMeta(false);
    setConfirmDelete(false);
  }, [doc]);

  useEffect(() => {
    if (!activeReaderDocId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDocumentReader();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeReaderDocId, closeDocumentReader]);

  if (!doc) return null;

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
        title: 'Progresso guardado',
        description: `Leitura actualizada para ${res.data.readingProgress}% em "${res.data.title}".`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao actualizar documento',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReprocess = async () => {
    setReprocessing(true);
    try {
      const res = await kudulaApi.reprocessDocument(doc.id);
      upsertLocalDocument(res.data);
      pushToast({
        tone: res.data.status === 'ready' ? 'success' : 'warning',
        title:
          res.data.status === 'ready'
            ? 'Documento reprocessado com sucesso'
            : 'Reprocessamento concluído com aviso',
        description:
          res.data.status === 'ready'
            ? `${res.data.wordCount.toLocaleString('pt-PT')} palavras extraídas e prontas para leitura.`
            : res.data.errorMessage,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha ao reprocessar',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Erro inesperado.',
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
        title: 'Transferência iniciada',
        description: `Ficheiro original "${doc.originalFilename}" descarregado.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha na transferência',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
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
        title: 'Documento eliminado',
        description: `"${doc.title}" foi removido permanentemente da sua biblioteca.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao eliminar',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Leitor de documento: ${doc.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6 backdrop-blur-[2px]"
      onClick={closeDocumentReader}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Deep Navy Header */}
        <div className="flex items-start justify-between gap-4 bg-[var(--color-bg-navy)] px-6 py-5 text-white">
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
                  Pronto
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded bg-red-500/20 px-2 py-0.5 text-red-200">
                  <AlertTriangle className="h-3 w-3" />
                  Erro de extracção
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
                  placeholder="Título do documento"
                  className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-semibold text-white placeholder:text-slate-400 focus:border-[#39B8FD] focus:outline-none"
                />
                <input
                  type="text"
                  value={disciplineDraft}
                  onChange={(e) => setDisciplineDraft(e.target.value)}
                  placeholder="Disciplina / Cadeira"
                  className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white placeholder:text-slate-400 focus:border-[#39B8FD] focus:outline-none"
                />
              </div>
            ) : (
              <h2 className="mt-2 truncate text-xl font-bold tracking-tight text-white">
                {doc.title}
              </h2>
            )}

            <p className="mt-1 font-mono text-[11px] text-slate-300">
              {doc.originalFilename} · {formatBytes(doc.sizeBytes)}
              {doc.pageCount ? ` · ${doc.pageCount} págs` : ''} ·{' '}
              {doc.wordCount.toLocaleString('pt-PT')} palavras · Guardado em{' '}
              {formatDateTime(doc.createdAt)}
            </p>
          </div>

          <button
            type="button"
            onClick={closeDocumentReader}
            aria-label="Fechar leitor"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Action & Reading Progress Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-6 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--color-text-secondary)]">
              <BookOpen className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
              <span>Progresso de leitura:</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={progressDraft}
                onChange={(e) => setProgressDraft(Number(e.target.value))}
                className="w-28 accent-[var(--color-action-primary)] cursor-pointer"
              />
              <span className="font-mono text-xs font-semibold text-[var(--color-text-primary)] tabular-nums w-9">
                {progressDraft}%
              </span>
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveChanges()}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-2.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'A guardar...' : 'Guardar'}</span>
            </button>

            <button
              type="button"
              onClick={() => setEditingMeta((v) => !v)}
              className="inline-flex h-7 items-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              {editingMeta ? 'Cancelar edição' : 'Editar metadados'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {doc.status === 'ready' && (
              <button
                type="button"
                onClick={() => openDocumentInStudio(doc.id)}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[var(--color-bg-navy)] px-2.5 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#39B8FD]" />
                <span>Estudar no Studio</span>
              </button>
            )}
            <button
              type="button"
              disabled={reprocessing}
              onClick={handleReprocess}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reprocessing ? 'animate-spin' : ''}`} />
              <span>Reprocessar</span>
            </button>

            <button
              type="button"
              disabled={downloading}
              onClick={handleDownload}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Descarregar</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error-bg)] px-2.5 text-xs font-semibold text-[var(--color-status-error)] hover:opacity-90 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Eliminar</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-lg bg-[var(--color-status-error-bg)] px-2 py-1">
                <span className="text-[11px] font-semibold text-[var(--color-status-error)]">
                  Confirmar?
                </span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="rounded bg-[var(--color-status-error)] px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                >
                  {deleting ? '...' : 'Sim'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--color-text-secondary)] cursor-pointer"
                >
                  Não
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Main Extracted Content Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {doc.status === 'failed' ? (
            <div className="rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-status-error-bg)] p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-status-error)]" />
                <div className="flex-1">
                  <h3 className="text-sm font-bold text-[var(--color-status-error)]">
                    Falha na extracção de texto
                  </h3>
                  <p className="mt-1 text-sm text-[var(--color-text-primary)]">
                    {doc.errorMessage ||
                      'Não foi possível ler a camada textual deste documento durante a ingestão.'}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={reprocessing}
                      onClick={handleReprocess}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-bg-navy)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${reprocessing ? 'animate-spin' : ''}`} />
                      <span>Tentar reprocessar agora</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs font-medium text-[var(--color-text-primary)] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Transferir ficheiro original</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Conteúdo Extraído · Leitura Directa
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--color-status-success)]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Persistido na sua conta privada
                </span>
              </div>

              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-5 sm:p-6">
                <div className="whitespace-pre-wrap break-words font-sans text-[15px] leading-7 text-[var(--color-text-primary)]">
                  {doc.extractedText || doc.excerpt}
                </div>
              </div>
            </div>
          )}

          {/* Pipeline Audit Summary */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-3">
              Estado do Pipeline de Ingestão (6 Etapas)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {doc.pipeline.map((stage) => (
                <div
                  key={stage.id}
                  className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      Etapa 0{stage.step}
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
                  <p className="mt-1 text-xs font-semibold text-[var(--color-text-primary)] leading-snug">
                    {stage.title}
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
