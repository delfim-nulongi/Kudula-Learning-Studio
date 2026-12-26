import React, { useEffect, useMemo, useState } from 'react';
import { Building2, FileText, Loader2, Lock, Plus, Users, X } from 'lucide-react';
import { getOrgVisualLabels } from '@/src/lib/institutional/orgLabels';
import type {
  CreateMissionInput,
  InstitutionalAssignableMemberOption,
  InstitutionalDepartmentOption,
  OfficialDocumentOption,
  OrgType,
} from '@/src/types/contracts';

interface NewMissionModalProps {
  open: boolean;
  orgType: OrgType;
  canSelectDepartment: boolean;
  accessibleDepartments: InstitutionalDepartmentOption[];
  defaultDepartmentId: string | null;
  officialDocuments: OfficialDocumentOption[];
  documentsLoading: boolean;
  assignableMembers: InstitutionalAssignableMemberOption[];
  membersLoading: boolean;
  onClose: () => void;
  onLoadDocuments: (deptId?: string) => Promise<void>;
  onLoadAssignableMembers: (deptId: string) => Promise<void>;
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
  canSelectDepartment,
  accessibleDepartments,
  defaultDepartmentId,
  officialDocuments,
  documentsLoading,
  assignableMembers,
  membersLoading,
  onClose,
  onLoadDocuments,
  onLoadAssignableMembers,
  onSubmit,
}: NewMissionModalProps) {
  const labels = getOrgVisualLabels(orgType);

  const [departmentId, setDepartmentId] = useState(
    defaultDepartmentId ?? accessibleDepartments[0]?.id ?? '',
  );
  const [assigneeUserId, setAssigneeUserId] = useState<string>('all');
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
    setAssigneeUserId('all');
    setTitle('');
    setDescription('');
    setMinScore(75);
    setDueDate(getDefaultDueDateInput());
    setErrorMessage(null);
    void onLoadDocuments(resolvedDept || undefined);
    if (resolvedDept) {
      void onLoadAssignableMembers(resolvedDept);
    }
  }, [
    open,
    defaultDepartmentId,
    accessibleDepartments,
    onLoadDocuments,
    onLoadAssignableMembers,
  ]);

  // Security filter: strictly display only active official manuals (is_official = true) for the selected department
  const selectableOfficialDocuments = useMemo(
    () =>
      officialDocuments.filter(
        (doc) => doc.isOfficial === true && (!departmentId || doc.departmentId === departmentId),
      ),
    [officialDocuments, departmentId],
  );

  // Scoped active members for the currently selected department
  const departmentMembers = useMemo(
    () =>
      assignableMembers.filter((m) => !departmentId || m.departmentId === departmentId),
    [assignableMembers, departmentId],
  );

  const selectedAssignee = useMemo(
    () =>
      assigneeUserId !== 'all'
        ? departmentMembers.find((m) => m.userId === assigneeUserId) ?? null
        : null,
    [assigneeUserId, departmentMembers],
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

  useEffect(() => {
    if (!open) return;
    if (
      assigneeUserId !== 'all' &&
      !membersLoading &&
      !departmentMembers.some((m) => m.userId === assigneeUserId)
    ) {
      setAssigneeUserId('all');
    }
  }, [open, assigneeUserId, membersLoading, departmentMembers]);

  if (!open) return null;

  const handleDepartmentChange = (nextDeptId: string) => {
    setDepartmentId(nextDeptId);
    setAssigneeUserId('all');
    void onLoadDocuments(nextDeptId || undefined);
    if (nextDeptId) {
      void onLoadAssignableMembers(nextDeptId);
    }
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
    if (
      assigneeUserId !== 'all' &&
      !departmentMembers.some((m) => m.userId === assigneeUserId)
    ) {
      setErrorMessage('Seleccione um destinatário activo válido deste departamento.');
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
        assigneeUserId: assigneeUserId === 'all' ? 'all' : assigneeUserId,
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

  const lockedDeptName =
    accessibleDepartments.find((d) => d.id === departmentId)?.name ??
    accessibleDepartments[0]?.name ??
    labels.unitSingular;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-mission-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] shadow-xl"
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
              Defina o {labels.unitSingular.toLowerCase()} alvo e escolha se a missão é para toda a
              equipa ou para um colaborador específico.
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
          {/* 2-Column Row Above Title: Target Department + Assignee */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* 1. Target Department */}
            <div>
              <label
                htmlFor="mission-dept"
                className="flex items-center justify-between text-xs font-semibold text-[var(--color-text-primary)]"
              >
                <span>{labels.unitSingular} alvo</span>
                {!canSelectDepartment && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-normal text-[var(--color-text-muted)]">
                    <Lock className="h-3 w-3" />
                    <span>Fixo</span>
                  </span>
                )}
              </label>

              {canSelectDepartment ? (
                <div className="relative mt-1.5">
                  <Building2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
                  <select
                    id="mission-dept"
                    required
                    value={departmentId}
                    onChange={(e) => handleDepartmentChange(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-9 pr-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    {accessibleDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="relative mt-1.5">
                  <Building2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
                  <select
                    id="mission-dept"
                    disabled
                    value={departmentId}
                    aria-label={`${labels.unitSingular} alvo (bloqueado)`}
                    className="h-10 w-full cursor-not-allowed rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] pl-9 pr-3 text-xs font-semibold text-[var(--color-text-secondary)] opacity-90"
                  >
                    <option value={departmentId}>{lockedDeptName}</option>
                  </select>
                </div>
              )}
            </div>

            {/* 2. Assignee / Destinatário */}
            <div>
              <label
                htmlFor="mission-assignee"
                className="block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Destinatário / Atribuir a
              </label>
              <div className="relative mt-1.5">
                {membersLoading ? (
                  <Loader2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[var(--color-action-primary)]" />
                ) : (
                  <Users className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-action-primary)]" />
                )}
                <select
                  id="mission-assignee"
                  value={assigneeUserId}
                  disabled={membersLoading}
                  onChange={(e) => setAssigneeUserId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-9 pr-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none disabled:opacity-65"
                >
                  <option value="all">
                    Todos os membros do {labels.unitSingular.toLowerCase()}
                  </option>
                  {departmentMembers.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.name} ({member.email})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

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

          {/* Dynamic assignment summary reflecting 'all' vs single collaborator */}
          <p className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/60 px-3 py-2 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
            {selectedAssignee ? (
              <>
                Atribui a missão apenas a{' '}
                <strong className="font-semibold text-[var(--color-text-primary)]">
                  {selectedAssignee.name}
                </strong>{' '}
                ({selectedAssignee.email}), criando apenas 1 registo{' '}
                <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                  pending
                </span>{' '}
                em <span className="font-mono">mission_progress</span> para este colaborador.
              </>
            ) : (
              <>
                Atribui a missão a todos os membros activos do {labels.unitSingular.toLowerCase()}
                {!membersLoading && (
                  <>
                    {' '}
                    (
                    <span className="font-mono font-semibold text-[var(--color-text-primary)] tabular-nums">
                      {departmentMembers.length}
                    </span>{' '}
                    {departmentMembers.length === 1 ? 'membro activo' : 'membros activos'})
                  </>
                )}
                , criando automaticamente registos{' '}
                <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                  pending
                </span>{' '}
                em <span className="font-mono">mission_progress</span>.
              </>
            )}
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
