import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  CheckCircle2,
  FileCheck2,
  FileText,
  GraduationCap,
  Loader2,
  MessageSquareQuote,
  Plus,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { formatReportShortDate } from '@/src/lib/institutional/reportExport';
import type {
  InstitutionalDepartmentOption,
  SubmitPreDefenseAnswersInput,
  SubmitThesisAuditInput,
  ThesisAuditRecord,
  ThesisAuditsListResponse,
} from '@/src/types/contracts';

interface ThesisAuditScreenProps {
  currentUserId: string;
  data: ThesisAuditsListResponse | null;
  loading: boolean;
  error: string | null;
  accessibleDepartments: InstitutionalDepartmentOption[];
  onSubmitThesisAudit: (input: SubmitThesisAuditInput) => Promise<ThesisAuditRecord>;
  onSubmitPreDefense: (
    auditId: string,
    input: SubmitPreDefenseAnswersInput,
  ) => Promise<ThesisAuditRecord>;
  onRetry: () => void;
}

export function ThesisAuditScreen({
  currentUserId,
  data,
  loading,
  error,
  accessibleDepartments,
  onSubmitThesisAudit,
  onSubmitPreDefense,
  onRetry,
}: ThesisAuditScreenProps) {
  const [selectedAuditId, setSelectedAuditId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'citations' | 'pre_defense'>('citations');
  const [submitModalOpen, setSubmitModalOpen] = useState(false);

  // Submit new TCC audit form state
  const [title, setTitle] = useState('');
  const [departmentId, setDepartmentId] = useState<string>(accessibleDepartments[0]?.id ?? '');
  const [thesisFile, setThesisFile] = useState<File | null>(null);
  const [referenceFiles, setReferenceFiles] = useState<File[]>([]);
  const [thesisExcerpt, setThesisExcerpt] = useState('');
  const [submittingAudit, setSubmittingAudit] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Pre-defense draft answers map
  const [answersDraft, setAnswersDraft] = useState<Record<string, string>>({});
  const [submittingDefense, setSubmittingDefense] = useState(false);
  const [defenseError, setDefenseError] = useState<string | null>(null);
  const [defenseSuccess, setDefenseSuccess] = useState<string | null>(null);

  const audits = useMemo(() => data?.audits ?? [], [data]);

  const selectedAudit = useMemo(() => {
    if (audits.length === 0) return null;
    if (selectedAuditId) {
      const found = audits.find((a) => a.id === selectedAuditId);
      if (found) return found;
    }
    return audits[0];
  }, [audits, selectedAuditId]);

  // Sync draft answers when switching selected audit
  useEffect(() => {
    if (!selectedAudit) {
      setAnswersDraft({});
      return;
    }
    const nextDraft: Record<string, string> = {};
    for (const q of selectedAudit.preDefenseQuestions) {
      nextDraft[q.id] = q.studentAnswer ?? '';
    }
    setAnswersDraft(nextDraft);
    setDefenseError(null);
    setDefenseSuccess(null);
  }, [selectedAudit]);

  const openSubmitModal = () => {
    setTitle('');
    setDepartmentId(accessibleDepartments[0]?.id ?? '');
    setThesisFile(null);
    setReferenceFiles([]);
    setThesisExcerpt('');
    setSubmitError(null);
    setSubmitModalOpen(true);
  };

  const handleSubmitNewAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (title.trim().length < 5) {
      setSubmitError('Indique o título da monografia com pelo menos 5 caracteres.');
      return;
    }
    if (!thesisFile && thesisExcerpt.trim().length < 30) {
      setSubmitError(
        'Anexe o PDF da monografia ou cole um excerto representativo do texto (mínimo 30 caracteres) para auditoria.',
      );
      return;
    }
    setSubmittingAudit(true);
    try {
      const created = await onSubmitThesisAudit({
        title: title.trim(),
        departmentId: departmentId || undefined,
        thesisFile,
        referenceFiles,
        thesisExcerpt: thesisExcerpt.trim() || undefined,
      });
      setSubmitModalOpen(false);
      setSelectedAuditId(created.id);
      setDetailTab('citations');
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Não foi possível auditar a monografia.',
      );
    } finally {
      setSubmittingAudit(false);
    }
  };

  const handleSubmitPreDefense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAudit) return;
    setDefenseError(null);
    setDefenseSuccess(null);

    const answersPayload = selectedAudit.preDefenseQuestions
      .map((q) => ({
        questionId: q.id,
        answer: (answersDraft[q.id] ?? '').trim(),
      }))
      .filter((item) => item.answer.length > 0);

    if (answersPayload.length === 0) {
      setDefenseError('Responda às perguntas do júri antes de submeter para avaliação.');
      return;
    }

    setSubmittingDefense(true);
    try {
      const updated = await onSubmitPreDefense(selectedAudit.id, {
        answers: answersPayload,
      });
      setDefenseSuccess(
        updated.defenseSeal === 'ready_for_defense'
          ? `Pré-Defesa concluída (${updated.preDefenseScore}%) — Selo atribuído: Pronto para Banca!`
          : `Pré-Defesa avaliada (${updated.preDefenseScore}%). Rever os alertas para atingir >= 80% citações e >= 75% Pré-Defesa.`,
      );
    } catch (err) {
      setDefenseError(
        err instanceof Error ? err.message : 'Não foi possível avaliar a Pré-Defesa.',
      );
    } finally {
      setSubmittingDefense(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-bg-surface)] p-6 text-center">
        <AlertCircle className="mx-auto h-7 w-7 text-[var(--color-status-error)]" />
        <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
          Não foi possível carregar Auditoria de TCC
        </p>
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] cursor-pointer"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!data) return null;

  const canAnswerSelected =
    selectedAudit !== null && selectedAudit.studentId === currentUserId;

  return (
    <div className="space-y-6">
      {/* Header + Primary CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
            <GraduationCap className="h-4.5 w-4.5 text-[var(--color-action-primary)]" />
            <span>Auditoria de Monografia (TCC) &amp; Modo Pré-Defesa</span>
          </h2>
          <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
            Auditoria rigorosa de citações pelo Tutor Kudu + simulação de banca (10–15 perguntas
            críticas). Selo <strong className="text-[var(--color-text-primary)]">Pronto para Banca</strong>{' '}
            com &ge;80% citações validadas e &ge;75% na Pré-Defesa.
          </p>
        </div>

        <button
          type="button"
          onClick={openSubmitModal}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Submeter Monografia (TCC)</span>
        </button>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--color-text-secondary)]">Monografias</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--color-text-primary)] tabular-nums">
            {data.kpis.totalAudits}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--color-text-secondary)]">
            Prontas para Banca
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {data.kpis.readyForDefenseCount}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--color-text-secondary)]">
            Necessitam Revisão
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {data.kpis.needsRevisionCount}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--color-text-secondary)]">
            Média Citações
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--color-text-primary)] tabular-nums">
            {data.kpis.averageCitationScore !== null ? `${data.kpis.averageCitationScore}%` : '—'}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 col-span-2 lg:col-span-1">
          <p className="text-[11px] font-medium text-[var(--color-text-secondary)]">
            Média Pré-Defesa
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--color-text-primary)] tabular-nums">
            {data.kpis.averagePreDefenseScore !== null
              ? `${data.kpis.averagePreDefenseScore}%`
              : '—'}
          </p>
        </div>
      </section>

      {/* Advisor / Coordinator Summary Table */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
        <div className="border-b border-[var(--color-border-default)] px-4 py-3.5">
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Painel de Auditoria de Monografias ({audits.length})
          </h3>
          <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
            Seleccione uma monografia para rever as citações sinalizadas e o desempenho na
            Pré-Defesa.
          </p>
        </div>

        {audits.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <FileCheck2 className="mx-auto h-8 w-8 text-[var(--color-text-muted)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
              Nenhuma monografia auditada ainda
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Submeta o PDF da sua monografia e os PDFs de referência para iniciar a auditoria de
              citações e o Modo Pré-Defesa.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <th className="px-4 py-2.5">Título</th>
                  <th className="px-4 py-2.5 text-right">% Citações Validadas</th>
                  <th className="px-4 py-2.5 text-right">Citações em Alerta</th>
                  <th className="px-4 py-2.5 text-right">Nota Pré-Defesa</th>
                  <th className="px-4 py-2.5">Selo</th>
                  <th className="px-4 py-2.5 text-right">Detalhe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-default)] text-xs">
                {audits.map((audit) => {
                  const isSelected = selectedAudit?.id === audit.id;
                  const isReady = audit.defenseSeal === 'ready_for_defense';
                  return (
                    <tr
                      key={audit.id}
                      onClick={() => setSelectedAuditId(audit.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[var(--color-action-primary)]/8'
                          : 'hover:bg-[var(--color-bg-subtle)]/40'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[var(--color-text-primary)] line-clamp-1 max-w-[340px]">
                          {audit.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                          {audit.studentName} · {audit.departmentName}
                          {audit.advisorName ? ` · Orientador: ${audit.advisorName}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        <span
                          className={
                            audit.citationAuditScore >= 80
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {audit.citationAuditScore}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-[var(--color-text-primary)]">
                        {audit.flaggedCitationsCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        {audit.preDefenseScore !== null ? (
                          <span
                            className={
                              audit.preDefenseScore >= 75
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {audit.preDefenseScore}%
                          </span>
                        ) : (
                          <span className="font-sans font-normal text-[var(--color-text-muted)]">
                            Pendente
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isReady ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Pronto para Banca</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>Necessita Revisão</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAuditId(audit.id);
                          }}
                          className="inline-flex h-8 items-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-[11px] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                        >
                          {isSelected ? 'Aberto' : 'Inspeccionar'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Selected Audit Inspection & Interactive Pre-Defense Workspace */}
      {selectedAudit && (
        <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
          {/* Detail Header */}
          <div className="flex flex-col gap-3 border-b border-[var(--color-border-default)] p-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--color-text-muted)]">
                <span>{selectedAudit.studentName}</span>
                <span>·</span>
                <span>{selectedAudit.departmentName}</span>
                <span>·</span>
                <span>Actualizado {formatReportShortDate(selectedAudit.updatedAt)}</span>
              </div>
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                {selectedAudit.title}
              </h3>
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {selectedAudit.auditSummary.tutorNotes}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-2 text-right">
                <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                  Citações
                </p>
                <p className="font-mono text-base font-bold text-[var(--color-text-primary)] tabular-nums">
                  {selectedAudit.citationAuditScore}%
                </p>
              </div>
              <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-2 text-right">
                <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                  Pré-Defesa
                </p>
                <p className="font-mono text-base font-bold text-[var(--color-text-primary)] tabular-nums">
                  {selectedAudit.preDefenseScore !== null ? `${selectedAudit.preDefenseScore}%` : '—'}
                </p>
              </div>
              <div
                className={`rounded-lg border px-3 py-2 ${
                  selectedAudit.defenseSeal === 'ready_for_defense'
                    ? 'border-emerald-600/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                    : 'border-amber-600/35 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                }`}
              >
                <p className="text-[10px] uppercase tracking-wider opacity-80">Selo da Banca</p>
                <p className="flex items-center gap-1 text-xs font-bold">
                  <Award className="h-3.5 w-3.5" />
                  <span>
                    {selectedAudit.defenseSeal === 'ready_for_defense'
                      ? 'Pronto para Banca'
                      : 'Necessita Revisão'}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Detail Sub-tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--color-border-default)] px-4 py-2.5 bg-[var(--color-bg-subtle)]/35">
            <button
              type="button"
              onClick={() => setDetailTab('citations')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'citations'
                  ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-xs'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <MessageSquareQuote className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
              <span>
                Auditoria de Citações ({selectedAudit.flaggedCitationsCount} alerta
                {selectedAudit.flaggedCitationsCount === 1 ? '' : 's'})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('pre_defense')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'pre_defense'
                  ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-xs'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
              <span>
                Modo Pré-Defesa ({selectedAudit.preDefenseQuestions.length} perguntas do júri)
              </span>
            </button>
          </div>

          {/* Tab 1: Citation Audit Findings */}
          {detailTab === 'citations' && (
            <div className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
                <span>
                  Afirmações analisadas:{' '}
                  <strong className="font-mono text-[var(--color-text-primary)]">
                    {selectedAudit.auditSummary.totalClaimsAnalyzed}
                  </strong>{' '}
                  · Citações validadas:{' '}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    {selectedAudit.auditSummary.validatedCitationsCount}
                  </strong>
                </span>
                <span>
                  PDFs de referência associados:{' '}
                  <strong className="font-mono text-[var(--color-text-primary)]">
                    {selectedAudit.referenceDocumentIds.length}
                  </strong>
                </span>
              </div>

              {selectedAudit.auditSummary.findings.length === 0 ? (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-4 text-xs text-emerald-700 dark:text-emerald-300">
                  Excelente! Nenhuma afirmação sem fonte/página identificável foi sinalizada nesta
                  auditoria.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedAudit.auditSummary.findings.map((finding) => (
                    <div
                      key={finding.id}
                      className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3.5 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-wider ${
                            finding.severity === 'critical'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {finding.severity === 'critical'
                            ? 'Alerta Crítico — Fonte em falta'
                            : 'Aviso — Referência incompleta'}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                          {finding.pageNumber ? `Página ${finding.pageNumber}` : 'Manuscrito'}
                        </span>
                      </div>
                      <blockquote className="border-l-2 border-[var(--color-action-primary)]/50 pl-3 text-xs italic text-[var(--color-text-primary)]">
                        “{finding.excerpt}”
                      </blockquote>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        <strong>Diagnóstico:</strong> {finding.reason}
                      </p>
                      <p className="text-xs text-[var(--color-text-muted)]">
                        <strong>Correcção recomendada:</strong> {finding.suggestedFix}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Pre-Defense Mode (10–15 Critical Jury Questions) */}
          {detailTab === 'pre_defense' && (
            <form onSubmit={handleSubmitPreDefense} className="p-4 space-y-4">
              {defenseError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/8 px-3 py-2 text-xs text-[var(--color-status-error)]"
                >
                  {defenseError}
                </div>
              )}
              {defenseSuccess && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  {defenseSuccess}
                </div>
              )}

              {!canAnswerSelected && (
                <p className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 px-3 py-2 text-xs text-[var(--color-text-secondary)]">
                  Modo de revisão de orientador — a visualizar as respostas submetidas por{' '}
                  <strong>{selectedAudit.studentName}</strong> e a avaliação do Tutor Kudu.
                </p>
              )}

              <div className="space-y-3">
                {selectedAudit.preDefenseQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
                        Pergunta {q.index} · {q.category}
                      </span>
                      {q.score !== null && (
                        <span
                          className={`font-mono text-xs font-bold tabular-nums ${
                            q.score >= 75
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          Nota: {q.score}%
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[var(--color-text-primary)] leading-relaxed">
                      {q.question}
                    </p>

                    {canAnswerSelected ? (
                      <textarea
                        rows={3}
                        value={answersDraft[q.id] ?? ''}
                        onChange={(e) =>
                          setAnswersDraft((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                        placeholder="Redija a sua defesa técnica com base na metodologia, dados empíricos e fontes da monografia..."
                        className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-2.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                      />
                    ) : (
                      <div className="rounded-md bg-[var(--color-bg-surface)] p-2.5 text-xs text-[var(--color-text-secondary)]">
                        {q.studentAnswer ? (
                          q.studentAnswer
                        ) : (
                          <span className="italic text-[var(--color-text-muted)]">
                            Ainda sem resposta submetida pelo estudante.
                          </span>
                        )}
                      </div>
                    )}

                    {q.feedback && (
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        <strong className="text-[var(--color-text-secondary)]">
                          Parecer Tutor Kudu:
                        </strong>{' '}
                        {q.feedback}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {canAnswerSelected && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-default)] pt-3">
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    Submeta as suas respostas para calcular a nota final de Pré-Defesa e actualizar
                    o Selo da Banca.
                  </p>
                  <button
                    type="submit"
                    disabled={submittingDefense}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    {submittingDefense ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>Submeter Defesa para Avaliação</span>
                  </button>
                </div>
              )}
            </form>
          )}
        </section>
      )}

      {/* Modal: Submeter Nova Monografia (TCC) */}
      {submitModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-tcc-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-xl rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-5 py-4">
              <div>
                <h2
                  id="submit-tcc-modal-title"
                  className="text-sm font-bold text-[var(--color-text-primary)]"
                >
                  Submeter Monografia (TCC) para Auditoria
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  O Tutor Kudu audita citações sem fonte/página e gera 12 perguntas críticas de
                  Pré-Defesa.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setSubmitModalOpen(false)}
                className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitNewAudit} className="space-y-4 p-5">
              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/8 px-3 py-2 text-xs text-[var(--color-status-error)]"
                >
                  {submitError}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="tcc-title"
                  className="block text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  Título da Monografia (TCC)
                </label>
                <input
                  id="tcc-title"
                  type="text"
                  required
                  minLength={5}
                  maxLength={220}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Impacto do Regime Simplificado do IVA na Liquidez das PME em Luanda"
                  className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>

              {accessibleDepartments.length > 1 && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="tcc-dept"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Curso / Turma
                  </label>
                  <select
                    id="tcc-dept"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    {accessibleDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[var(--color-text-primary)]">
                    PDF da Monografia (TCC)
                  </span>
                  <label className="flex min-h-[76px] flex-col items-center justify-center rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-3 text-center hover:border-[var(--color-action-primary)] cursor-pointer">
                    <Upload className="h-4 w-4 text-[var(--color-action-primary)]" />
                    <span className="mt-1 text-[11px] font-medium text-[var(--color-text-primary)] truncate max-w-full">
                      {thesisFile ? thesisFile.name : 'Seleccionar PDF principal'}
                    </span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={(e) => setThesisFile(e.target.files?.[0] ?? null)}
                      className="sr-only"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[var(--color-text-primary)]">
                    PDFs de Referência (opcional, até 6)
                  </span>
                  <label className="flex min-h-[76px] flex-col items-center justify-center rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-3 text-center hover:border-[var(--color-action-primary)] cursor-pointer">
                    <FileText className="h-4 w-4 text-[var(--color-action-primary)]" />
                    <span className="mt-1 text-[11px] font-medium text-[var(--color-text-primary)]">
                      {referenceFiles.length > 0
                        ? `${referenceFiles.length} referência(s) seleccionada(s)`
                        : 'Anexar artigos / livros PDF'}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="application/pdf,.pdf"
                      onChange={(e) =>
                        setReferenceFiles(Array.from(e.target.files ?? []).slice(0, 6))
                      }
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="tcc-excerpt"
                  className="block text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  Excerto da Revisão da Literatura / Metodologia (opcional)
                </label>
                <textarea
                  id="tcc-excerpt"
                  rows={4}
                  value={thesisExcerpt}
                  onChange={(e) => setThesisExcerpt(e.target.value)}
                  placeholder="Cole parágrafos-chave com citações (Autor, Ano, p. X) para o Tutor Kudu validar directamente cada afirmação..."
                  className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-2.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmitModalOpen(false)}
                  className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingAudit}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {submittingAudit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Iniciar Auditoria Tutor Kudu</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
