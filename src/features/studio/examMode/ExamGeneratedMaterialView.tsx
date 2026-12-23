import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  HelpCircle,
  Loader2,
  Lock,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  WifiOff,
  Zap,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { RichTutorText } from '@/src/components/ui/RichTutorText';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import type {
  ExamModeGeneratedMaterial,
  ExamModeKind,
  LibraryDocument,
  StudioCitation,
} from '@/src/types/contracts';
import {
  formatExamMaterialPlainText,
  type ExamModeDocCache,
} from './examModeStorage';
import { downloadPocketStudyPdf } from './exportPocketPdf';

interface ExamGeneratedMaterialViewProps {
  activeDocument: LibraryDocument | null;
  allReadyDocuments: LibraryDocument[];
  activeMode: ExamModeKind;
  onChangeMode: (mode: ExamModeKind) => void;
  materialsByMode: ExamModeDocCache;
  loadingMode: ExamModeKind | null;
  errorMessage: string | null;
  examDraftText: string;
  onChangeExamDraftText: (value: string) => void;
  examDraftDocId: string;
  onChangeExamDraftDocId: (value: string) => void;
  examInputMethod: 'paste' | 'pdf';
  onChangeExamInputMethod: (method: 'paste' | 'pdf') => void;
  onGenerate: (
    mode: ExamModeKind,
    overrides?: { examQuestionsText?: string; examDocumentId?: string },
  ) => Promise<void>;
  onOpenCitation: (citation: StudioCitation) => void;
  onNotify?: (toast: { tone: 'success' | 'info' | 'warning' | 'error'; title: string; description?: string }) => void;
}

const MODE_TABS: Array<{
  mode: ExamModeKind;
  shortLabel: string;
  fullTitle: string;
  icon: React.ComponentType<{ className?: string }>;
  emptyDescription: string;
  ctaLabel: string;
}> = [
  {
    mode: 'solve_exam',
    shortLabel: 'Enunciado',
    fullTitle: 'Resolução de Enunciado Anterior',
    icon: ScrollText,
    emptyDescription:
      'Cola as questões de uma prova anterior ou escolhe um 2.º PDF da tua biblioteca para o Kudu resolver questão a questão com citações [C1] da sebenta.',
    ctaLabel: 'Resolver Enunciado',
  },
  {
    mode: 'qa_20',
    shortLabel: '20 P&R',
    fullTitle: 'Questionário de 20 Perguntas & Respostas',
    icon: HelpCircle,
    emptyDescription:
      'Gera exatamente 20 perguntas prováveis de exame com respostas diretas de 3 a 5 linhas e referências [C1] ordenadas logicamente pela sebenta.',
    ctaLabel: 'Gerar 20 P&R',
  },
  {
    mode: 'revision_sheet',
    shortLabel: 'Véspera',
    fullTitle: 'Folha de Revisão de Véspera',
    icon: Zap,
    emptyDescription:
      'Condensa a sebenta numa folha ultra-densa dividida em Definições Essenciais, Fórmulas/Regras/Artigos-Chave e Pontos Críticos de Prova.',
    ctaLabel: 'Gerar Resumo de Véspera',
  },
];

function formatSavedTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

/**
 * Sub-tab "Material Gerado" inside the Tutor Kudu side panel.
 * Displays structured Exam Mode outputs (Resolver Enunciado, 20 P&R, Folha de Véspera)
 * with auditable [C1] citations, offline localStorage persistence, Copy Text, and Pocket PDF export.
 */
export function ExamGeneratedMaterialView({
  activeDocument,
  allReadyDocuments,
  activeMode,
  onChangeMode,
  materialsByMode,
  loadingMode,
  errorMessage,
  examDraftText,
  onChangeExamDraftText,
  examDraftDocId,
  onChangeExamDraftDocId,
  examInputMethod,
  onChangeExamInputMethod,
  onGenerate,
  onOpenCitation,
  onNotify,
}: ExamGeneratedMaterialViewProps) {
  const { billingStatus, openCheckoutModal } = useCommercial();
  const [copied, setCopied] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showSolveComposer, setShowSolveComposer] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const pdfExportAllowed = billingStatus ? billingStatus.limits.pdfExportAllowed : false;
  const currentMaterial: ExamModeGeneratedMaterial | undefined = materialsByMode[activeMode];
  const isCurrentLoading = loadingMode === activeMode;
  const isAnyLoading = loadingMode !== null;

  const secondaryExamDocs = allReadyDocuments.filter(
    (doc) => doc.id !== activeDocument?.id && doc.status === 'ready',
  );

  useEffect(() => {
    setCopied(false);
    if (activeMode === 'solve_exam' && !materialsByMode.solve_exam) {
      setShowSolveComposer(true);
    } else if (activeMode === 'solve_exam' && materialsByMode.solve_exam) {
      setShowSolveComposer(false);
    }
  }, [activeMode, activeDocument?.id, materialsByMode.solve_exam]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const activeMeta = MODE_TABS.find((t) => t.mode === activeMode) ?? MODE_TABS[0];

  const handleCopyText = async () => {
    if (!currentMaterial) return;
    const plain = formatExamMaterialPlainText(currentMaterial);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(plain);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = plain;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onNotify?.({
        tone: 'warning',
        title: 'Não foi possível copiar automaticamente',
        description: 'Seleciona o texto manualmente ou exporta o PDF Leve.',
      });
    }
  };

  const handleDownloadPocketPdf = async () => {
    if (!currentMaterial || exportingPdf) return;
    if (!pdfExportAllowed) {
      openCheckoutModal({
        planId: 'exam_pass_7d',
        reason:
          'O download do PDF Leve (Modo Bolso) está disponível a partir do Passe Modo Exame — 7 Dias (5.000 Kz) e nos planos pré-pagos de 30 dias. No Plano Grátis a leitura é apenas no ecrã.',
      });
      return;
    }
    setExportingPdf(true);
    try {
      const { filename, sizeKb } = await downloadPocketStudyPdf(currentMaterial);
      onNotify?.({
        tone: 'success',
        title: 'PDF Leve (Modo Bolso) descarregado',
        description: `${filename} (${sizeKb} KB) pronto para consulta offline.`,
      });
    } catch {
      onNotify?.({
        tone: 'error',
        title: 'Falha ao gerar o PDF Leve',
        description: 'Tenta novamente ou utiliza a opção Copiar Texto.',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleRunSolveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDocument || isAnyLoading) return;
    if (examInputMethod === 'paste') {
      const trimmed = examDraftText.trim();
      if (trimmed.length < 10) return;
      setShowSolveComposer(false);
      await onGenerate('solve_exam', { examQuestionsText: trimmed });
    } else {
      if (!examDraftDocId) return;
      setShowSolveComposer(false);
      await onGenerate('solve_exam', { examDocumentId: examDraftDocId });
    }
  };

  const canSubmitSolve =
    Boolean(activeDocument) &&
    !isAnyLoading &&
    (examInputMethod === 'paste'
      ? examDraftText.trim().length >= 10
      : Boolean(examDraftDocId));

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--color-bg-surface)]">
      {/* Compact 3-Mode Selector Bar */}
      <div className="shrink-0 border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2">
        <div
          role="tablist"
          aria-label="Modos de Material Gerado"
          className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-0.5"
        >
          {MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeMode === tab.mode;
            const hasSaved = Boolean(materialsByMode[tab.mode]);
            const isTabLoading = loadingMode === tab.mode;
            return (
              <button
                key={tab.mode}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onChangeMode(tab.mode)}
                className={`relative inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  selected
                    ? 'bg-[var(--color-bg-navy)] text-white shadow-xs'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {isTabLoading ? (
                  <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                ) : (
                  <Icon className="h-3 w-3 shrink-0" />
                )}
                <span>{tab.shortLabel}</span>
                {hasSaved && !isTabLoading && (
                  <span
                    aria-label="Guardado offline"
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      selected ? 'bg-[#39B8FD]' : 'bg-[var(--color-status-success)]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Active document anchor badge */}
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-[var(--color-text-muted)]">
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <BookOpen className="h-3 w-3 shrink-0 text-[var(--color-action-primary)]" />
            <span className="truncate font-medium text-[var(--color-text-secondary)]">
              {activeDocument ? activeDocument.title : 'Nenhuma sebenta selecionada'}
            </span>
          </span>
          {currentMaterial && !isCurrentLoading && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-[var(--color-status-success)]">
              <WifiOff className="h-2.5 w-2.5" />
              <span>Offline</span>
            </span>
          )}
        </div>
      </div>

      {/* Main Scrollable Content Area */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-3.5 space-y-3">
        {/* No document ready warning */}
        {!activeDocument && (
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 text-center space-y-2">
            <FileText className="mx-auto h-6 w-6 text-[var(--color-text-muted)]" />
            <p className="text-xs font-semibold text-[var(--color-text-primary)]">
              Seleciona ou carrega uma sebenta primeiro
            </p>
            <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
              O Modo Exame ancora todas as respostas e citações [C1] no documento ativo desta sessão.
            </p>
          </div>
        )}

        {/* Mode 1: Inline Exam Questions Composer (paste text or choose 2nd PDF) */}
        {activeDocument && activeMode === 'solve_exam' && (showSolveComposer || !currentMaterial) && !isCurrentLoading && (
          <form
            onSubmit={handleRunSolveExam}
            className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[var(--color-text-primary)]">
                Enunciado da Prova Anterior
              </span>
              {currentMaterial && (
                <button
                  type="button"
                  onClick={() => setShowSolveComposer(false)}
                  className="text-[10px] font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => onChangeExamInputMethod('paste')}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  examInputMethod === 'paste'
                    ? 'bg-[var(--color-bg-navy)] text-white'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                Colar questões
              </button>
              <button
                type="button"
                onClick={() => onChangeExamInputMethod('pdf')}
                disabled={secondaryExamDocs.length === 0}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  examInputMethod === 'pdf'
                    ? 'bg-[var(--color-bg-navy)] text-white'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                2.º PDF ({secondaryExamDocs.length})
              </button>
            </div>

            {examInputMethod === 'paste' ? (
              <textarea
                rows={4}
                value={examDraftText}
                onChange={(e) => onChangeExamDraftText(e.target.value)}
                placeholder="Ex.: 1. Define o princípio da legalidade...&#10;2. Distingue dolo direto de dolo eventual..."
                className="w-full resize-y rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            ) : (
              <select
                value={examDraftDocId}
                onChange={(e) => onChangeExamDraftDocId(e.target.value)}
                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 py-2 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                <option value="">Seleciona o PDF do enunciado...</option>
                {secondaryExamDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title}
                  </option>
                ))}
              </select>
            )}

            <Button
              type="submit"
              size="sm"
              variant="primary"
              disabled={!canSubmitSolve}
              className="w-full"
            >
              <ScrollText className="h-3.5 w-3.5" />
              <span>Resolver Enunciado</span>
            </Button>
          </form>
        )}

        {/* Loading State — Clear, Reassuring Feedback */}
        {isCurrentLoading && (
          <div className="rounded-xl border border-[var(--color-action-primary)]/30 bg-[var(--color-bg-container)]/60 p-5 text-center space-y-2.5">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-action-primary)]/15 text-[var(--color-action-primary)]">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
            <p className="text-xs font-bold text-[var(--color-text-primary)]">
              Kudu está a analisar a sebenta...
            </p>
            <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
              A cruzar os capítulos relevantes de{' '}
              <span className="font-semibold text-[var(--color-text-primary)]">
                {activeDocument?.title ?? 'documento'}
              </span>{' '}
              e a ancorar citações auditáveis [C1], [C2].
            </p>
          </div>
        )}

        {/* Error banner */}
        {errorMessage && !isCurrentLoading && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[var(--color-status-danger)]/35 bg-[var(--color-status-danger)]/10 p-3 text-xs text-[var(--color-status-danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-semibold">Não foi possível gerar este material</p>
              <p className="text-[11px] leading-snug opacity-90">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* Empty state for Mode 2 & Mode 3 when not yet generated */}
        {activeDocument && !currentMaterial && !isCurrentLoading && activeMode !== 'solve_exam' && (
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 text-center space-y-3">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-bg-container)] text-[var(--color-action-primary)]">
              <activeMeta.icon className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-[var(--color-text-primary)]">
                {activeMeta.fullTitle}
              </h4>
              <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                {activeMeta.emptyDescription}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={isAnyLoading}
              onClick={() => void onGenerate(activeMode)}
              className="w-full"
            >
              <activeMeta.icon className="h-3.5 w-3.5" />
              <span>{activeMeta.ctaLabel}</span>
            </Button>
          </div>
        )}

        {/* Generated Result View */}
        {currentMaterial && !isCurrentLoading && (
          <div className="space-y-3">
            {/* Top Lightweight Export Action Bar */}
            <div className="sticky top-0 z-10 -mx-0.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/95 p-2 shadow-xs backdrop-blur-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  className={`inline-flex flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                    copied
                      ? 'border-[var(--color-status-success)] bg-[var(--color-status-success)]/12 text-[var(--color-status-success)]'
                      : 'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)]'
                  }`}
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copiado!' : 'Copiar Texto'}</span>
                </button>

                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleDownloadPocketPdf()}
                  className="inline-flex flex-1 min-w-[158px] items-center justify-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
                >
                  {exportingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : !pdfExportAllowed ? (
                    <Lock className="h-3.5 w-3.5" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>Baixar PDF Leve (Modo Bolso)</span>
                </button>

                <button
                  type="button"
                  disabled={isAnyLoading}
                  onClick={() => {
                    if (activeMode === 'solve_exam') {
                      setShowSolveComposer((v) => !v);
                    } else {
                      void onGenerate(activeMode);
                    }
                  }}
                  title={
                    activeMode === 'solve_exam'
                      ? 'Inserir outro enunciado'
                      : 'Regenerar material'
                  }
                  aria-label={
                    activeMode === 'solve_exam'
                      ? 'Inserir outro enunciado'
                      : 'Regenerar material'
                  }
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Structured Study Guide Card */}
            <article className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 space-y-3">
              <header className="border-b border-[var(--color-border-default)] pb-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                    <ShieldCheck className="h-3 w-3" />
                    <span>Ancorado na Sebenta</span>
                  </span>
                  {currentMaterial.generatedAt && (
                    <span className="text-[10px] text-[var(--color-text-muted)]">
                      {formatSavedTime(currentMaterial.generatedAt)}
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-bold leading-snug text-[var(--color-text-primary)]">
                  {currentMaterial.title}
                </h3>
                {currentMaterial.examDocumentTitle && (
                  <p className="text-[11px] text-[var(--color-text-secondary)]">
                    Enunciado: <span className="font-semibold">{currentMaterial.examDocumentTitle}</span>
                  </p>
                )}
              </header>

              {/* Safe React Markdown renderer (zero dangerouslySetInnerHTML) */}
              <RichTutorText
                text={currentMaterial.contentMarkdown}
                className="text-xs leading-relaxed text-[var(--color-text-primary)]"
              />

              {/* Free Plan Soft Paywall Banner inside Sample Outputs */}
              {currentMaterial.isFreePreview && !pdfExportAllowed && (
                <div className="rounded-xl border border-emerald-500/40 bg-gradient-to-r from-emerald-500/10 to-amber-500/10 p-3 space-y-2">
                  <div className="flex items-start gap-2">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-bold text-[var(--color-text-primary)]">
                        {currentMaterial.mode === 'qa_20'
                          ? 'Amostra Gratuita: 5 de 20 perguntas geradas'
                          : currentMaterial.mode === 'solve_exam'
                            ? 'Amostra Gratuita: até 3 questões resolvidas'
                            : 'Pré-visualização Gratuita (apenas leitura no ecrã)'}
                      </p>
                      <p className="text-[11px] leading-snug text-[var(--color-text-secondary)]">
                        {currentMaterial.previewNote ??
                          'Ativa o Passe Modo Exame — 7 Dias (5.000 Kz) para gerar as 20 perguntas completas, resolver enunciados inteiros e descarregar o PDF Leve.'}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() =>
                      openCheckoutModal({
                        planId: 'exam_pass_7d',
                        reason:
                          currentMaterial.mode === 'qa_20'
                            ? 'Desbloqueia as 20 perguntas completas com respostas diretas e download em PDF Leve (Modo Bolso).'
                            : 'Desbloqueia a resolução completa de enunciados anteriores (+3 questões inéditas) e download em PDF Leve.',
                      })
                    }
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>
                      {currentMaterial.mode === 'qa_20'
                        ? 'Desbloquear 20 Perguntas Completas — 5.000 Kz'
                        : 'Desbloquear Modo Exame Completo — 5.000 Kz'}
                    </span>
                  </Button>
                </div>
              )}

              {/* Auditable Clickable Citations Strip */}
              {currentMaterial.citations.length > 0 && (
                <div className="border-t border-[var(--color-border-default)] pt-2.5 space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Citações auditáveis ({currentMaterial.citations.length}) — clica para abrir na sebenta
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {currentMaterial.citations.map((cit, idx) => (
                      <button
                        key={cit.id || `${cit.chunkId}_${idx}`}
                        type="button"
                        onClick={() => onOpenCitation(cit)}
                        title={`${cit.documentTitle} — ${cit.sectionHeading} (Pág. ${cit.pageNumber})`}
                        className="inline-flex max-w-full items-center gap-1 rounded-md border border-[var(--color-action-primary)]/30 bg-[var(--color-bg-surface)] px-2 py-1 text-[10px] font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] transition-colors cursor-pointer"
                      >
                        <span className="font-mono font-bold">[C{idx + 1}]</span>
                        <span className="truncate max-w-[140px]">
                          Pág. {cit.pageNumber} · {cit.sectionHeading}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          </div>
        )}
      </div>
    </div>
  );
}
