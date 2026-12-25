import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Loader2, Plus, X } from 'lucide-react';
import { getOrgVisualLabels } from '@/src/lib/institutional/orgLabels';
import type {
  CreateMissionInput,
  InstitutionalDepartmentOption,
  OfficialDocumentOption,
  OrgType,
} from '@/src/types/contracts';

interface NewMissionModalProps {
  open: boolean;
  orgType: OrgType;
  accessibleDepartments: InstitutionalDepartmentOption[];
  defaultDepartmentId: string | null;
  officialDocuments: OfficialDocumentOption[];
  documentsLoading: boolean;
  onClose: () => void;
  onLoadDocuments: (deptId?: string) => Promise<void>;
  onSubmit: (deptId: string, input: CreateMissionInput) => Promise<void>;
}

function getDefaultDueDateInput(): string {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function NewMissionModal({
  open,
  orgType,
  accessibleDepartments,
  defaultDepartmentId,
  officialDocuments,
  documentsLoading,
  onClose,
  onLoadDocuments,
  onSubmit,
}: NewMissionModalProps) {
  const labels = getOrgVisualLabels(orgType);

  const [departmentId, setDepartmentId] = useState(
    defaultDepartmentId ?? accessibleDepartments[0]?.id ?? '',
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [minScore, setMinScore] = useState(75);
  const [dueDate, setDueDate] = useState(getDefaultDueDateInput);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const resolvedDept = defaultDepartmentId ?? accessibleDepartments[0]?.id ?? '';
    setDepartmentId(resolvedDept);
    setTitle('');
    setDescription('');
    setMinScore(75);
    setDueDate(getDefaultDueDateInput());
    setErrorMessage(null);
    void onLoadDocuments(resolvedDept || undefined);
  }, [open, defaultDepartmentId, accessibleDepartments, onLoadDocuments]);

  // Security filter: strictly display only active official manuals (is_official = true) for the selected department
  const selectableOfficialDocuments = useMemo(
    () =>
      officialDocuments.filter(
        (doc) => doc.isOfficial === true && (!departmentId || doc.departmentId === departmentId),
      ),
    [officialDocuments, departmentId],
  );

  useEffect(() => {
    if (!open) return;
    if (
      selectableOfficialDocuments.length > 0 &&
      !selectableOfficialDocuments.some((d) => d.id === documentId)
    ) {
      setDocumentId(selectableOfficialDocuments[0].id);
    } else if (selectableOfficialDocuments.length === 0) {
      setDocumentId('');
    }
  }, [open, selectableOfficialDocuments, documentId]);

  if (!open) return null;

  const handleDepartmentChange = (nextDeptId: string) => {
    setDepartmentId(nextDeptId);
    void onLoadDocuments(nextDeptId || undefined);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!departmentId) {
      setErrorMessage(`Seleccione um ${labels.unitSingular.toLowerCase()}.`);
      return;
    }
    if (title.trim().length < 3) {
      setErrorMessage('Indique um título de missão com pelo menos 3 caracteres.');
      return;
    }
    if (!documentId || !selectableOfficialDocuments.some((d) => d.id === documentId)) {
      setErrorMessage('Seleccione um documento PDF oficial activo para vincular à missão.');
      return;
    }
    if (!dueDate) {
      setErrorMessage('Defina a data limite (prazo) da missão.');
      return;
    }

    const dueIso = new Date(`${dueDate}T23:59:59.000Z`).toISOString();
    setSubmitting(true);
    try {
      await onSubmit(departmentId, {
        title: title.trim(),
        description: description.trim() || undefined,
        documentId,
        minScore: Math.max(0, Math.min(100, Math.round(minScore))),
        dueAt: dueIso,
      });
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Não foi possível criar a missão. Tente novamente.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-mission-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-5 py-4">
          <div>
            <h2
              id="new-mission-modal-title"
              className="text-base font-semibold text-[var(--color-text-primary)]"
            >
              + {labels.newMissionCta}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              Atribui automaticamente a missão a todos os membros activos do{' '}
              {labels.unitSingular.toLowerCase()}.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar janela"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          {accessibleDepartments.length > 1 && (
            <div>
              <label
                htmlFor="mission-dept"
                className="block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                {labels.unitSingular} alvo
              </label>
              <select
                id="mission-dept"
                value={departmentId}
                onChange={(e) => handleDepartmentChange(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                {accessibleDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="mission-title"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Título da missão
            </label>
            <input
              id="mission-title"
              type="text"
              required
              minLength={3}
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Certificação de Controlo Interno e Auditoria Fiscal"
              className="mt-1.5 h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="mission-description"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Descrição / Critérios de conclusão{' '}
              <span className="font-normal text-[var(--color-text-muted)]">(opcional)</span>
            </label>
            <textarea
              id="mission-description"
              rows={3}
              maxLength={1200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Ler os capítulos 2 e 3 sobre conciliação bancária, tirar dúvidas com o Tutor Kudu e atingir no mínimo 75% no simulado."
              className="mt-1.5 w-full resize-none rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs leading-relaxed text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="mission-doc"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              PDF Oficial (is_official = true)
            </label>
            {documentsLoading ? (
              <div className="mt-1.5 flex h-10 items-center gap-2 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>A carregar documentos oficiais...</span>
              </div>
            ) : selectableOfficialDocuments.length === 0 ? (
              <div className="mt-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                Nenhum PDF oficial activo encontrado para este {labels.unitSingular.toLowerCase()}.
                Carregue ou publique um manual oficial na aba Biblioteca Oficial.
              </div>
            ) : (
              <div className="relative mt-1.5">
                <FileText className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-action-primary)]" />
                <select
                  id="mission-doc"
                  value={documentId}
                  onChange={(e) => setDocumentId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-9 pr-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  {selectableOfficialDocuments.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.title} ({doc.versionLabel})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mission-min-score"
                className="block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Nota mínima de aprovação (%)
              </label>
              <input
                id="mission-min-score"
                type="number"
                min={0}
                max={100}
                required
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="mt-1.5 h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 font-mono text-xs font-semibold text-[var(--color-text-primary)] tabular-nums focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="mission-due"
                className="block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Prazo (data limite)
              </label>
              <input
                id="mission-due"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 font-mono text-xs text-[var(--color-text-primary)] tabular-nums focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>
          </div>

          <p className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/60 px-3 py-2 text-[11px] text-[var(--color-text-secondary)]">
            Ao confirmar, o sistema cria automaticamente um registo{' '}
            <span className="font-mono font-semibold text-[var(--color-text-primary)]">pending</span>{' '}
            em <span className="font-mono">mission_progress</span> para todos os membros activos do
            escopo seleccionado.
          </p>

          {errorMessage && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300">
              {errorMessage}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border-default)] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || selectableOfficialDocuments.length === 0}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>{submitting ? 'A atribuir...' : 'Criar e Atribuir Missão'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
