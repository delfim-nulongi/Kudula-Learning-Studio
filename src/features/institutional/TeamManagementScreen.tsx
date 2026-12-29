import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  Copy,
  FolderPlus,
  KeyRound,
  Link2,
  Loader2,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { KudulaApiError } from '@/src/lib/api/client';
import {
  getOrgVisualLabels,
  getRoleDisplayLabel,
} from '@/src/lib/institutional/orgLabels';
import { VouchersAndBulkLicensesPanel } from './VouchersAndBulkLicensesPanel';
import type {
  AddOrganizationMemberInput,
  BulkCsvActivateInput,
  BulkCsvActivateResponse,
  CreateDepartmentInput,
  CreateVouchersInput,
  InstitutionalTeamManagementResponse,
  InstitutionalVouchersListResponse,
  OrgMemberRole,
  UpdateDepartmentJoinCodeInput,
} from '@/src/types/contracts';

interface TeamManagementScreenProps {
  data: InstitutionalTeamManagementResponse | null;
  loading: boolean;
  error: string | null;
  pilotReadOnly?: boolean;
  canUseUniversityModule?: boolean;
  canManageJoinCodes?: boolean;
  canManageVouchers?: boolean;
  vouchersData?: InstitutionalVouchersListResponse | null;
  vouchersLoading?: boolean;
  vouchersError?: string | null;
  onCreateDepartment: (input: CreateDepartmentInput) => Promise<void>;
  onAddMember: (input: AddOrganizationMemberInput) => Promise<void>;
  onToggleMemberStatus: (membershipId: string, nextActive: boolean) => Promise<void>;
  onUpdateJoinCode?: (deptId: string, input: UpdateDepartmentJoinCodeInput) => Promise<void>;
  onCreateVouchers?: (input: CreateVouchersInput) => Promise<void>;
  onBulkActivateCsv?: (input: BulkCsvActivateInput) => Promise<BulkCsvActivateResponse>;
  onRetryVouchers?: () => void;
  onRetry: () => void;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

const FULL_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;

function isValidFullEmail(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 160) return false;
  return FULL_EMAIL_REGEX.test(trimmed);
}

export function TeamManagementScreen({
  data,
  loading,
  error,
  pilotReadOnly = false,
  canUseUniversityModule = false,
  canManageJoinCodes = false,
  canManageVouchers = false,
  vouchersData = null,
  vouchersLoading = false,
  vouchersError = null,
  onCreateDepartment,
  onAddMember,
  onToggleMemberStatus,
  onUpdateJoinCode,
  onCreateVouchers,
  onBulkActivateCsv,
  onRetryVouchers,
  onRetry,
}: TeamManagementScreenProps) {
  const [subTab, setSubTab] = useState<'members' | 'vouchers'>('members');
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'revoked'>('all');
  const [busyMembershipId, setBusyMembershipId] = useState<string | null>(null);
  const [busyJoinCodeDeptId, setBusyJoinCodeDeptId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // + Novo Departamento Modal state
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [deptSubmitting, setDeptSubmitting] = useState(false);
  const [deptError, setDeptError] = useState<string | null>(null);

  // + Adicionar Membro Modal state
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<
    'org_admin' | 'dept_manager' | 'dept_supervisor' | 'member'
  >('member');
  const [memberDeptId, setMemberDeptId] = useState('');
  const [memberSupervisorId, setMemberSupervisorId] = useState('');
  const [memberSubmitting, setMemberSubmitting] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);

  const labels = getOrgVisualLabels(data?.orgType);

  const handleJoinCodeAction = async (
    deptId: string,
    input: UpdateDepartmentJoinCodeInput,
  ) => {
    if (!onUpdateJoinCode) return;
    setBusyJoinCodeDeptId(deptId);
    try {
      await onUpdateJoinCode(deptId, input);
    } finally {
      setBusyJoinCodeDeptId(null);
    }
  };

  const handleCopyInvite = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Ignore clipboard rejection inside restricted iframe
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const filteredMembers = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.members.filter((m) => {
      if (statusFilter === 'active' && !m.isActive) return false;
      if (statusFilter === 'revoked' && m.isActive) return false;
      if (departmentFilter !== 'all') {
        if (departmentFilter === '__none__') {
          if (m.departmentId !== null) return false;
        } else if (m.departmentId !== departmentFilter) {
          return false;
        }
      }
      if (roleFilter !== 'all' && m.role !== roleFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.departmentName ?? '').toLowerCase().includes(q) ||
        (m.supervisorName ?? '').toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery, departmentFilter, roleFilter, statusFilter]);

  const supervisorCandidates = useMemo(() => {
    if (!data) return [];
    const targetDeptId = data.canCreateDepartments
      ? memberDeptId
      : data.viewerDepartmentId ?? '';
    return data.supervisors.filter(
      (s) => !targetDeptId || !s.departmentId || s.departmentId === targetDeptId,
    );
  }, [data, memberDeptId]);

  const openDepartmentModal = () => {
    setNewDeptName('');
    setDeptError(null);
    setDeptModalOpen(true);
  };

  const openAddMemberModal = () => {
    setMemberName('');
    setMemberEmail('');
    setMemberRole('member');
    const defaultDept = data?.canCreateDepartments
      ? data.departments[0]?.id ?? ''
      : data?.viewerDepartmentId ?? data?.departments[0]?.id ?? '';
    setMemberDeptId(defaultDept);
    setMemberSupervisorId('');
    setMemberError(null);
    setMemberModalOpen(true);
  };

  const handleSubmitDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeptError(null);
    if (newDeptName.trim().length < 2) {
      setDeptError(`Indique o nome do ${labels.unitSingular.toLowerCase()} (mínimo 2 caracteres).`);
      return;
    }
    setDeptSubmitting(true);
    try {
      await onCreateDepartment({ name: newDeptName.trim() });
      setDeptModalOpen(false);
    } catch (err) {
      setDeptError(
        err instanceof Error
          ? err.message
          : `Não foi possível criar o ${labels.unitSingular.toLowerCase()}.`,
      );
    } finally {
      setDeptSubmitting(false);
    }
  };

  const handleSubmitMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemberError(null);
    if (memberName.trim().length < 2) {
      setMemberError('Indique o nome completo do membro (mínimo 2 caracteres).');
      return;
    }
    const cleanEmail = memberEmail.trim();
    if (!isValidFullEmail(cleanEmail)) {
      setMemberError(
        'Introduza um e-mail completo com @ e domínio válido (ex.: nome@gmail.com).',
      );
      return;
    }
    const effectiveDept = data?.canCreateDepartments
      ? memberRole === 'org_admin'
        ? null
        : memberDeptId || null
      : data?.viewerDepartmentId ?? null;

    if (memberRole !== 'org_admin' && !effectiveDept) {
      setMemberError(`Seleccione um ${labels.unitSingular.toLowerCase()} para este membro.`);
      return;
    }

    setMemberSubmitting(true);
    try {
      await onAddMember({
        name: memberName.trim(),
        email: cleanEmail,
        role: memberRole,
        departmentId: effectiveDept,
        supervisorId: memberRole === 'member' && memberSupervisorId ? memberSupervisorId : null,
      });
      setMemberModalOpen(false);
    } catch (err) {
      if (err instanceof KudulaApiError) {
        setMemberError(err.problem.detail || err.problem.title || 'Não foi possível adicionar o membro.');
      } else {
        setMemberError(
          err instanceof Error ? err.message : 'Não foi possível adicionar o membro.',
        );
      }
    } finally {
      setMemberSubmitting(false);
    }
  };

  const handleToggleStatus = async (membershipId: string, nextActive: boolean) => {
    setBusyMembershipId(membershipId);
    try {
      await onToggleMemberStatus(membershipId, nextActive);
    } finally {
      setBusyMembershipId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-bg-surface)] p-6 text-center">
        <AlertCircle className="mx-auto h-7 w-7 text-[var(--color-status-error)]" />
        <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
          Não foi possível carregar Equipa &amp; Departamentos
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

  const seatUsagePercent = Math.min(
    100,
    Math.round((data.seats.activeCount / Math.max(1, data.seats.maxSeats)) * 100),
  );
  const seatsNearLimit = seatUsagePercent >= 85;
  const seatsFull = data.seats.availableSeats <= 0;

  const showVouchersSubTab = canUseUniversityModule && canManageVouchers;
  const activeSubTab = showVouchersSubTab ? subTab : 'members';

  return (
    <div className="space-y-6">
      {/* University / B2B2C Sub-Tab Switcher inside Screen 5 */}
      {showVouchersSubTab && (
        <div
          role="tablist"
          aria-label="Sub-secções de Equipa e Licenças"
          className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-bg-subtle)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'members'}
            onClick={() => setSubTab('members')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeSubTab === 'members'
                ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-xs'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Membros, {labels.unitPlural} &amp; Códigos de Turma</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'vouchers'}
            onClick={() => setSubTab('vouchers')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeSubTab === 'vouchers'
                ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-xs'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Licenças em Lote &amp; Vouchers</span>
          </button>
        </div>
      )}

      {activeSubTab === 'vouchers' && onCreateVouchers && onBulkActivateCsv ? (
        <VouchersAndBulkLicensesPanel
          organizationName={data.organizationName}
          unitSingular={labels.unitSingular}
          departments={data.departments}
          data={vouchersData}
          loading={vouchersLoading}
          error={vouchersError}
          onCreateVouchers={onCreateVouchers}
          onBulkActivateCsv={onBulkActivateCsv}
          onRetry={onRetryVouchers ?? onRetry}
        />
      ) : (
        <>
      {/* Top Governance Summary & Actions */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Seat Capacity Indicator */}
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[var(--color-text-secondary)]">
                Capacidade de Lugares Activos ({data.organizationName})
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
                  {data.seats.activeCount} / {data.seats.maxSeats}
                </span>
                <span className="text-xs text-[var(--color-text-muted)]">
                  lugares activos · {data.seats.availableSeats}{' '}
                  {data.seats.availableSeats === 1 ? 'disponível' : 'disponíveis'}
                  {data.seats.revokedCount > 0 ? ` · ${data.seats.revokedCount} revogado(s)` : ''}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {data.canCreateDepartments && (
                <button
                  type="button"
                  disabled={pilotReadOnly}
                  title={
                    pilotReadOnly
                      ? 'Modo Piloto expirado: apenas leitura. Contacte a equipa comercial para prolongar.'
                      : undefined
                  }
                  onClick={() => {
                    if (!pilotReadOnly) openDepartmentModal();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FolderPlus className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                  <span>+ {labels.newUnitCta}</span>
                </button>
              )}
              {data.assignableRoles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (!pilotReadOnly) openAddMemberModal();
                  }}
                  disabled={seatsFull || pilotReadOnly}
                  title={
                    pilotReadOnly
                      ? 'Modo Piloto expirado: adição de novos membros bloqueada até renovação.'
                      : seatsFull
                        ? 'Limite de lugares activos atingido. Revogue um acesso antes de adicionar.'
                        : undefined
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity cursor-pointer whitespace-nowrap shrink-0"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>+ {labels.addMemberCta}</span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-3.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-bg-subtle)]">
              <div
                className={`h-full rounded-full transition-all ${
                  seatsFull
                    ? 'bg-[var(--color-status-error)]'
                    : seatsNearLimit
                      ? 'bg-amber-500'
                      : 'bg-[var(--color-action-primary)]'
                }`}
                style={{ width: `${seatUsagePercent}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
              <span className="font-mono tabular-nums">{seatUsagePercent}% da licença ocupada</span>
              <span>
                {seatsFull
                  ? 'Limite atingido — revogue um acesso para libertar uma licença.'
                  : 'Revogar um acesso liberta o lugar imediatamente sem apagar o histórico.'}
              </span>
            </div>
          </div>
        </div>

        {/* Active Departments Overview */}
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">
              {labels.unitPlural} Activos
            </p>
            <span className="font-mono text-xs font-semibold text-[var(--color-text-primary)] tabular-nums">
              {data.departments.length}
            </span>
          </div>
          {data.departments.length === 0 ? (
            <p className="mt-3 text-xs leading-relaxed text-[var(--color-text-muted)]">
              Ainda não existem {labels.unitPlural.toLowerCase()} criados.
              {data.canCreateDepartments
                ? ` Use "+ ${labels.newUnitCta}" para estruturar a sua organização.`
                : ''}
            </p>
          ) : (
            <div className="mt-2.5 divide-y divide-[var(--color-border-default)] max-h-28 overflow-y-auto pr-1">
              {data.departments.map((dept) => (
                <div
                  key={dept.id}
                  className="flex items-center justify-between gap-2 py-1.5 text-xs"
                >
                  <span className="truncate font-medium text-[var(--color-text-primary)]">
                    {dept.name}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums whitespace-nowrap shrink-0">
                    {dept.activeMembersCount} activo{dept.activeMembersCount === 1 ? '' : 's'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Extension 1 — University Class / Course Join Codes */}
      {canUseUniversityModule && canManageJoinCodes && data.departments.length > 0 && (
        <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
          <div className="border-b border-[var(--color-border-default)] px-4 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-text-primary)]">
              <Link2 className="h-4 w-4 text-[var(--color-action-primary)]" />
              <span>Códigos de Turma / Cadeira (Convite Directo de Estudantes)</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              Partilhe o código ou link directo (<code className="font-mono">/entrar?codigo=...</code>)
              para que os estudantes entrem automaticamente na turma sem cadastro manual.
            </p>
          </div>
          <div className="divide-y divide-[var(--color-border-default)]">
            {data.departments.map((dept) => {
              const isBusy = busyJoinCodeDeptId === dept.id;
              const inviteUrl = dept.joinCode
                ? `${window.location.origin}/entrar?codigo=${encodeURIComponent(dept.joinCode)}`
                : null;
              return (
                <div
                  key={dept.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {dept.name}
                      </p>
                      {dept.joinCode ? (
                        <span
                          className={`text-[11px] font-medium ${
                            dept.joinCodeActive
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          · {dept.joinCodeActive ? 'Convite activo' : 'Convite desactivado'}
                        </span>
                      ) : (
                        <span className="text-[11px] text-[var(--color-text-muted)]">
                          · Sem código atribuído
                        </span>
                      )}
                    </div>
                    {dept.joinCode && inviteUrl && (
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px]">
                        <span className="font-mono font-bold tracking-wider text-[var(--color-action-primary)]">
                          {dept.joinCode}
                        </span>
                        <span className="truncate font-mono text-[var(--color-text-muted)] max-w-[340px]">
                          {inviteUrl}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {dept.joinCode ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleCopyInvite(`code_${dept.id}`, dept.joinCode!)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-[11px] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                        >
                          {copiedKey === `code_${dept.id}` ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedKey === `code_${dept.id}` ? 'Copiado' : 'Copiar código'}</span>
                        </button>
                        {inviteUrl && (
                          <button
                            type="button"
                            onClick={() => void handleCopyInvite(`link_${dept.id}`, inviteUrl)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-[11px] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                          >
                            {copiedKey === `link_${dept.id}` ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Link2 className="h-3 w-3" />
                            )}
                            <span>{copiedKey === `link_${dept.id}` ? 'Link copiado' : 'Copiar link'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleJoinCodeAction(dept.id, {
                              action: 'toggle',
                              isActive: !dept.joinCodeActive,
                            })
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-[11px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:opacity-50 cursor-pointer"
                        >
                          <Power className="h-3 w-3" />
                          <span>{dept.joinCodeActive ? 'Desactivar' : 'Activar'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleJoinCodeAction(dept.id, { action: 'regenerate' })
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-[11px] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3 w-3" />
                          )}
                          <span>Regenerar</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleJoinCodeAction(dept.id, { action: 'generate' })}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3 text-[11px] font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <KeyRound className="h-3 w-3" />
                        )}
                        <span>Gerar código de turma</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Members & Access Control Table */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
        {/* Toolbar & Filters */}
        <div className="flex flex-col gap-3 border-b border-[var(--color-border-default)] px-4 py-3.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Membros, Papéis &amp; Controlo de Acessos
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                {data.canCreateDepartments
                  ? 'Gestão completa de utilizadores, departamentos e licenças activas da organização.'
                  : `Gestão de equipa limitada ao seu ${labels.unitSingular.toLowerCase()}.`}
              </p>
            </div>

            {/* Segmented Status Filter */}
            <div
              role="group"
              aria-label="Filtrar por estado de acesso"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-bg-subtle)] p-1 self-start sm:self-auto"
            >
              {(
                [
                  { id: 'all', label: `Todos (${data.members.length})` },
                  {
                    id: 'active',
                    label: `Activos (${data.members.filter((m) => m.isActive).length})`,
                  },
                  {
                    id: 'revoked',
                    label: `Revogados (${data.members.filter((m) => !m.isActive).length})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === opt.id
                      ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-xs'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar por nome, e-mail ou supervisor..."
                className="h-9 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>

            {data.canCreateDepartments ? (
              <select
                aria-label={`Filtrar por ${labels.unitSingular}`}
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                <option value="all">Todos os {labels.unitPlural.toLowerCase()}</option>
                <option value="__none__">Direcção / Organização (Global)</option>
                {data.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex h-9 items-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 px-3 text-xs text-[var(--color-text-secondary)]">
                <Building2 className="mr-2 h-3.5 w-3.5 text-[var(--color-text-muted)] shrink-0" />
                <span className="truncate">
                  {data.departments[0]?.name ?? labels.unitSingular}
                </span>
              </div>
            )}

            <select
              aria-label="Filtrar por papel"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
            >
              <option value="all">Todos os papéis</option>
              {(['org_admin', 'dept_manager', 'dept_supervisor', 'member'] as OrgMemberRole[]).map(
                (r) => (
                  <option key={r} value={r}>
                    {getRoleDisplayLabel(data.orgType, r)}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        {/* Members Table */}
        {filteredMembers.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <Users className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
              {data.members.length === 0
                ? 'Ainda não existem membros nesta organização'
                : 'Nenhum membro encontrado com os filtros actuais'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {data.members.length === 0
                ? 'Adicione o primeiro membro real para começar a gerir equipas, manuais e missões.'
                : 'Ajuste a pesquisa ou adicione novos membros à sua organização.'}
            </p>
            {data.members.length === 0 && data.assignableRoles.length > 0 && !pilotReadOnly && !seatsFull && (
              <button
                type="button"
                onClick={openAddMemberModal}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 transition-opacity cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>+ {labels.addMemberCta}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <th className="px-4 py-2.5">Membro</th>
                  <th className="px-4 py-2.5">{labels.unitSingular}</th>
                  <th className="px-4 py-2.5">Papel</th>
                  <th className="px-4 py-2.5">Supervisor</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5 text-right">Entrada</th>
                  <th className="px-4 py-2.5 text-right">Acção</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-default)] text-xs">
                {filteredMembers.map((member) => {
                  const isBusy = busyMembershipId === member.membershipId;
                  return (
                    <tr
                      key={member.membershipId}
                      className={`transition-colors hover:bg-[var(--color-bg-subtle)]/40 ${
                        !member.isActive ? 'opacity-70' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[var(--color-text-primary)] truncate max-w-[220px]">
                          {member.name}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)] truncate max-w-[220px]">
                          {member.email}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[var(--color-text-secondary)] whitespace-nowrap">
                        {member.departmentName ?? 'Organização (Global)'}
                      </td>
                      <td className="px-4 py-3 text-[var(--color-text-primary)] whitespace-nowrap">
                        {getRoleDisplayLabel(data.orgType, member.role)}
                      </td>
                      <td className="px-4 py-3 text-[var(--color-text-secondary)] whitespace-nowrap">
                        {member.supervisorName ?? '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {member.isActive ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>Activo</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700 dark:text-red-400">
                            <UserMinus className="h-3.5 w-3.5" />
                            <span>Revogado</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums whitespace-nowrap">
                        {formatShortDate(member.joinedAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {member.canToggleStatus ? (
                          member.isActive ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleStatus(member.membershipId, false)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/8 px-2.5 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-500/15 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <UserMinus className="h-3 w-3" />
                              )}
                              <span>Revogar acesso</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy || seatsFull}
                              title={
                                seatsFull
                                  ? 'Sem lugares disponíveis para reativar este membro.'
                                  : undefined
                              }
                              onClick={() => void handleToggleStatus(member.membershipId, true)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-600/35 bg-emerald-500/10 px-2.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/18 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <RotateCcw className="h-3 w-3" />
                              )}
                              <span>Reativar acesso</span>
                            </button>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-text-muted)]">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>Protegido</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      )}

      {/* Modal: + Novo Departamento */}
      {deptModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-department-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-5 py-4">
              <div>
                <h2
                  id="new-department-modal-title"
                  className="text-sm font-bold text-[var(--color-text-primary)]"
                >
                  + {labels.newUnitCta}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  Adicione um novo {labels.unitSingular.toLowerCase()} ligado a {data.organizationName}.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setDeptModalOpen(false)}
                className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitDepartment} className="space-y-4 p-5">
              {deptError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/8 px-3 py-2 text-xs text-[var(--color-status-error)]"
                >
                  {deptError}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="inst-new-dept-name"
                  className="block text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  Nome do {labels.unitSingular}
                </label>
                <input
                  id="inst-new-dept-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder={
                    data.orgType === 'university'
                      ? 'Ex.: Engenharia Informática, Economia, Direito'
                      : 'Ex.: Logística, Contabilidade, Marketing, Comercial'
                  }
                  className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeptModalOpen(false)}
                  className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={deptSubmitting}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {deptSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Criar {labels.unitSingular}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: + Adicionar Membro */}
      {memberModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-member-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-5 py-4">
              <div>
                <h2
                  id="add-member-modal-title"
                  className="text-sm font-bold text-[var(--color-text-primary)]"
                >
                  + {labels.addMemberCta}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  Vincule um utilizador existente ou novo à organização ({data.seats.availableSeats}{' '}
                  lugares disponíveis).
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setMemberModalOpen(false)}
                className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitMember} noValidate className="space-y-4 p-5">
              {memberError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/8 px-3 py-2 text-xs text-[var(--color-status-error)]"
                >
                  {memberError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-member-name"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Nome completo
                  </label>
                  <input
                    id="inst-member-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="Ex.: Mariana Lopes"
                    className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-member-email"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    E-mail
                  </label>
                  <input
                    id="inst-member-email"
                    type="email"
                    required
                    maxLength={160}
                    value={memberEmail}
                    onChange={(e) => {
                      setMemberEmail(e.target.value);
                      if (memberError) setMemberError(null);
                    }}
                    placeholder="nome@empresa.ao"
                    aria-invalid={Boolean(memberEmail.trim() && !isValidFullEmail(memberEmail))}
                    className={`h-10 w-full rounded-lg border bg-[var(--color-bg-canvas)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none ${
                      memberEmail.trim() && !isValidFullEmail(memberEmail)
                        ? 'border-[var(--color-status-error)] focus:border-[var(--color-status-error)]'
                        : 'border-[var(--color-border-strong)] focus:border-[var(--color-action-primary)]'
                    }`}
                  />
                  {memberEmail.trim().length > 0 && !isValidFullEmail(memberEmail) && (
                    <p className="text-[11px] text-[var(--color-status-error)]">
                      Indique um domínio completo com ponto (ex.: @gmail.com).
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-member-role"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Papel na organização
                  </label>
                  <select
                    id="inst-member-role"
                    value={memberRole}
                    onChange={(e) =>
                      setMemberRole(
                        e.target.value as
                          | 'org_admin'
                          | 'dept_manager'
                          | 'dept_supervisor'
                          | 'member',
                      )
                    }
                    className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    {data.assignableRoles.map((roleOpt) => (
                      <option key={roleOpt} value={roleOpt}>
                        {getRoleDisplayLabel(data.orgType, roleOpt)}
                      </option>
                    ))}
                  </select>
                </div>

                {memberRole !== 'org_admin' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="inst-member-dept"
                      className="block text-xs font-semibold text-[var(--color-text-primary)]"
                    >
                      {labels.unitSingular}
                    </label>
                    <select
                      id="inst-member-dept"
                      value={memberDeptId}
                      disabled={!data.canCreateDepartments}
                      onChange={(e) => {
                        setMemberDeptId(e.target.value);
                        setMemberSupervisorId('');
                      }}
                      className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-sm text-[var(--color-text-primary)] disabled:opacity-70 focus:border-[var(--color-action-primary)] focus:outline-none"
                    >
                      {data.departments.length === 0 ? (
                        <option value="">
                          Crie primeiro um {labels.unitSingular.toLowerCase()}
                        </option>
                      ) : (
                        data.departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                )}
              </div>

              {memberRole === 'member' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-member-supervisor"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    {getRoleDisplayLabel(data.orgType, 'dept_supervisor')} responsável (opcional)
                  </label>
                  <select
                    id="inst-member-supervisor"
                    value={memberSupervisorId}
                    onChange={(e) => setMemberSupervisorId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    <option value="">Sem supervisor específico</option>
                    {supervisorCandidates.map((sup) => (
                      <option key={sup.userId} value={sup.userId}>
                        {sup.name} ({getRoleDisplayLabel(data.orgType, sup.role)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMemberModalOpen(false)}
                  className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    memberSubmitting ||
                    (memberRole !== 'org_admin' && data.departments.length === 0)
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {memberSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Guardar Membro</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
