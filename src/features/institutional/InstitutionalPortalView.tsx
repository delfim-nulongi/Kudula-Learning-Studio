import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Grid3X3,
  LayoutGrid,
  Lock,
  Mail,
  MessageCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  Users,
} from 'lucide-react';
import {
  buildCommercialMailtoUrl,
  buildCommercialWhatsAppUrl,
  COMMERCIAL_EMAIL,
  formatWhatsAppDisplay,
} from '@/src/config/commercial';
import {
  getMissionStatusLabel,
  getOrgVisualLabels,
  getReadinessLabel,
  getRoleDisplayLabel,
} from '@/src/lib/institutional/orgLabels';
import {
  useInstitutionalPortal,
  type InstitutionalTabId,
} from '@/src/lib/institutional/useInstitutionalPortal';
import { useApp } from '@/src/stores/appContext';
import type {
  AddOrganizationMemberInput,
  ArchiveOfficialManualInput,
  BulkCsvActivateInput,
  CreateDepartmentInput,
  CreateMissionInput,
  CreateVouchersInput,
  SubmitPreDefenseAnswersInput,
  SubmitThesisAuditInput,
  UpdateDepartmentJoinCodeInput,
  UploadOfficialManualInput,
} from '@/src/types/contracts';
import { CompetencyHeatmapScreen } from './CompetencyHeatmapScreen';
import { CriticalAlertsScreen } from './CriticalAlertsScreen';
import { DepartmentViewScreen } from './DepartmentViewScreen';
import { ExecutiveOverviewScreen } from './ExecutiveOverviewScreen';
import { NewMissionModal } from './NewMissionModal';
import { OfficialLibraryScreen } from './OfficialLibraryScreen';
import { TeamManagementScreen } from './TeamManagementScreen';
import { ThesisAuditScreen } from './ThesisAuditScreen';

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

export function InstitutionalPortalView() {
  const {
    isAuthenticated,
    user,
    navigate,
    pushToast,
    adminSupportOrg,
    exitAdminSupportMode,
  } = useApp();
  const portal = useInstitutionalPortal(isAuthenticated, adminSupportOrg?.id ?? null);
  const [missionModalOpen, setMissionModalOpen] = useState(false);

  const activeMembership = portal.context?.activeMembership ?? null;
  const orgType = activeMembership?.orgType ?? 'corporate';
  const labels = getOrgVisualLabels(orgType);
  const universityModuleEnabled = Boolean(portal.context?.canUseUniversityModule);
  const isAdminSupportMode = Boolean(adminSupportOrg && user?.role === 'admin');
  const isPilotPlan = activeMembership?.planTier === 'pilot';
  const isPilotReadOnly = Boolean(
    portal.context?.isPilotReadOnly || (isPilotPlan && activeMembership?.isPilotExpired),
  );
  const showCommercialPilotBanner = Boolean(
    isPilotPlan &&
      (isPilotReadOnly ||
        (activeMembership?.pilotDaysRemaining !== null &&
          activeMembership?.pilotDaysRemaining !== undefined &&
          activeMembership.pilotDaysRemaining <= 7)),
  );
  const pilotUsage = activeMembership?.pilotUsage ?? null;
  const pilotLimits = activeMembership?.pilotLimits;
  const showPilotAiCapBanner = Boolean(isPilotPlan && pilotUsage?.orgAiCapReached);

  const handleCreateMission = async (deptId: string, input: CreateMissionInput) => {
    const result = await portal.createMission(deptId, input);
    pushToast({
      tone: 'success',
      title: 'Missão criada e atribuída',
      description: result.assignedMemberName
        ? `"${result.mission.title}" foi atribuída apenas a ${result.assignedMemberName}.`
        : `"${result.mission.title}" foi atribuída automaticamente a ${result.assignedMembersCount} ${
            result.assignedMembersCount === 1 ? 'membro activo' : 'membros activos'
          }.`,
    });
  };

  const handleCreateDepartment = async (input: CreateDepartmentInput) => {
    const result = await portal.createDepartment(input);
    pushToast({
      tone: 'success',
      title: `${labels.unitSingular} criado`,
      description: `"${result.department.name}" já está disponível para membros, manuais e missões.`,
    });
  };

  const handleAddMember = async (input: AddOrganizationMemberInput) => {
    const result = await portal.addMember(input);
    pushToast({
      tone: 'success',
      title: result.createdNewUserAccount ? 'Membro adicionado e conta criada' : 'Membro adicionado',
      description: `${result.member.name} (${getRoleDisplayLabel(orgType, result.member.role)}) foi vinculado à organização.`,
    });
  };

  const handleToggleMemberStatus = async (membershipId: string, nextActive: boolean) => {
    const result = await portal.toggleMemberStatus(membershipId, nextActive);
    pushToast({
      tone: nextActive ? 'success' : 'info',
      title: nextActive ? 'Acesso reativado' : 'Acesso revogado',
      description: nextActive
        ? `${result.member.name} voltou a ter acesso activo ao painel institucional.`
        : `${result.member.name} foi bloqueado imediatamente. O histórico de avaliações permanece intacto.`,
    });
  };

  const handleUploadManual = async (input: UploadOfficialManualInput) => {
    const result = await portal.uploadManual(input);
    pushToast({
      tone: 'success',
      title: 'Manual oficial publicado',
      description: `"${result.document.title}" (${result.document.versionLabel}) já está activo para novas missões.`,
    });
  };

  const handleArchiveManual = async (docId: string, input?: ArchiveOfficialManualInput) => {
    const result = await portal.archiveManual(docId, input);
    pushToast({
      tone: 'success',
      title: result.replacementDocument
        ? 'Manual arquivado e nova versão publicada'
        : 'Manual arquivado',
      description: result.replacementDocument
        ? `"${result.archivedDocument.title}" passou a arquivado e "${result.replacementDocument.title}" (${result.replacementDocument.versionLabel}) ficou activo.`
        : `"${result.archivedDocument.title}" foi arquivado sem afectar missões nem avaliações passadas.`,
    });
  };

  const handleUpdateJoinCode = async (
    deptId: string,
    input: UpdateDepartmentJoinCodeInput,
  ) => {
    const result = await portal.updateJoinCode(deptId, input);
    pushToast({
      tone: 'success',
      title: 'Código de turma actualizado',
      description: result.joinCode
        ? `${result.departmentName}: ${result.joinCode} (${result.joinCodeActive ? 'activo' : 'desactivado'}).`
        : `Código actualizado para ${result.departmentName}.`,
    });
  };

  const handleCreateVouchers = async (input: CreateVouchersInput) => {
    const result = await portal.createVouchers(input);
    pushToast({
      tone: 'success',
      title: 'Vouchers institucionais gerados',
      description: `${result.vouchers.length} voucher(s) pré-pago(s) pronto(s) para distribuição.`,
    });
  };

  const handleBulkActivateCsv = async (input: BulkCsvActivateInput) => {
    const result = await portal.bulkActivateCsv(input);
    pushToast({
      tone: 'success',
      title: 'Activação em lote concluída',
      description: `${result.activatedCount} licença(s) pré-paga(s) de ${result.durationDays} dias activada(s) sem renovação automática.`,
    });
    return result;
  };

  const handleSubmitThesisAudit = async (input: SubmitThesisAuditInput) => {
    const record = await portal.submitThesisAudit(input);
    pushToast({
      tone: 'success',
      title: 'Auditoria de TCC concluída',
      description: `${record.citationAuditScore}% de citações validadas e ${record.preDefenseQuestions.length} perguntas de Pré-Defesa geradas pelo Tutor Kudu.`,
    });
    return record;
  };

  const handleSubmitPreDefense = async (
    auditId: string,
    input: SubmitPreDefenseAnswersInput,
  ) => {
    const updated = await portal.submitPreDefense(auditId, input);
    pushToast({
      tone: updated.defenseSeal === 'ready_for_defense' ? 'success' : 'info',
      title:
        updated.defenseSeal === 'ready_for_defense'
          ? 'Selo atribuído: Pronto para Banca'
          : 'Pré-Defesa avaliada — Necessita Revisão',
      description: `Nota de Pré-Defesa: ${updated.preDefenseScore}% · Citações validadas: ${updated.citationAuditScore}%.`,
    });
    return updated;
  };

  // Loading initial institutional membership context
  if (portal.contextLoading && !portal.context) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 py-2">
        <div className="h-16 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  // Error loading context
  if (portal.contextError) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <div className="rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-bg-surface)] p-6 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-[var(--color-status-error)]" />
          <h2 className="mt-3 text-base font-semibold text-[var(--color-text-primary)]">
            Não foi possível aceder ao Painel Institucional
          </h2>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{portal.contextError}</p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Voltar ao início</span>
            </button>
            <button
              type="button"
              onClick={() => void portal.refreshActiveView()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Tentar novamente</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // User has no active institutional membership
  if (!activeMembership || !portal.context || portal.context.memberships.length === 0) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-8 text-center">
          <Building2 className="mx-auto h-8 w-8 text-[var(--color-text-muted)]" />
          <h2 className="mt-3 text-base font-semibold text-[var(--color-text-primary)]">
            Sem organização institucional associada
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Esta conta não possui vínculo activo numa organização do Painel Institucional. O seu
            acesso individual na Kudula Learning Studio continua disponível normalmente.
          </p>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar ao espaço pessoal</span>
          </button>
        </div>
      </div>
    );
  }

  const roleDisplayLabel = getRoleDisplayLabel(activeMembership.orgType, activeMembership.role);
  const hasMultipleOrgs = portal.context.memberships.length > 1;
  const isMemberOnly = activeMembership.role === 'member';

  const navTabs: Array<{ id: InstitutionalTabId; label: string; icon: React.ReactNode }> = [];
  if (portal.context.canViewExecutive) {
    navTabs.push({
      id: 'executive',
      label: 'Visão Executiva',
      icon: <LayoutGrid className="h-3.5 w-3.5 shrink-0" />,
    });
  }
  if (!isMemberOnly) {
    navTabs.push({
      id: 'department',
      label: labels.departmentScreenTitle,
      icon: <Users className="h-3.5 w-3.5 shrink-0" />,
    });
  }
  if (portal.context.canViewAlerts) {
    navTabs.push({
      id: 'alerts',
      label: labels.alertsScreenTitle,
      icon: <AlertTriangle className="h-3.5 w-3.5 shrink-0" />,
    });
  }
  if (portal.context.canManageTeam) {
    navTabs.push({
      id: 'team',
      label: labels.teamScreenTitle,
      icon: <UserCog className="h-3.5 w-3.5 shrink-0" />,
    });
  }
  if (portal.context.canManageLibrary) {
    navTabs.push({
      id: 'library',
      label: labels.libraryScreenTitle,
      icon: <BookOpen className="h-3.5 w-3.5 shrink-0" />,
    });
  }
  if (portal.context.canViewHeatmap) {
    navTabs.push({
      id: 'heatmap',
      label: labels.heatmapScreenTitle,
      icon: <Grid3X3 className="h-3.5 w-3.5 shrink-0" />,
    });
  }
  if (universityModuleEnabled && portal.context.canViewThesisAudits) {
    navTabs.push({
      id: 'thesis',
      label: labels.thesisScreenTitle,
      icon: <GraduationCap className="h-3.5 w-3.5 shrink-0" />,
    });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      {/* Block 2: Discreet Admin Support Mode ("Entrar Como") Top Bar */}
      {isAdminSupportMode && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-[#0B1120] px-4 py-2.5 text-slate-100 shadow-sm print:hidden"
        >
          <div className="flex items-center gap-2.5 text-xs">
            <ShieldCheck className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="font-semibold text-amber-300">Modo Suporte Admin</span>
            <span className="text-slate-400">—</span>
            <span className="text-slate-100">
              A visualizar{' '}
              <strong className="font-semibold text-white">
                {activeMembership.organizationName}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={exitAdminSupportMode}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar ao Admin</span>
          </button>
        </div>
      )}

      {/* Top Institutional Header Bar */}
      <header className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 sm:p-5 print:hidden">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              <span>Painel Institucional</span>
              <span>·</span>
              <span>{labels.orgTypeName}</span>
              <span>·</span>
              <span className="text-[var(--color-action-primary)]">{roleDisplayLabel}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-bold tracking-tight text-[var(--color-text-primary)] sm:text-xl">
                {activeMembership.organizationName}
              </h1>
              {activeMembership.departmentName && (
                <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                  / {activeMembership.departmentName}
                </span>
              )}
            </div>
            {isPilotPlan && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
                    isPilotReadOnly
                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      : activeMembership.pilotDaysRemaining !== null &&
                          activeMembership.pilotDaysRemaining <= 7
                        ? 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)]'
                  }`}
                >
                  {isPilotReadOnly ? (
                    <Lock className="h-3 w-3 shrink-0" />
                  ) : (
                    <Clock className="h-3 w-3 shrink-0" />
                  )}
                  <span>
                    {isPilotReadOnly
                      ? `Modo Piloto expirado · ${activeMembership.activeSeatsCount}/${activeMembership.maxSeats} lugares ocupados · Apenas leitura`
                      : `Modo Piloto: ${
                          activeMembership.pilotDaysRemaining ?? 30
                        } ${
                          activeMembership.pilotDaysRemaining === 1 ? 'dia restante' : 'dias restantes'
                        } • ${activeMembership.activeSeatsCount}/${activeMembership.maxSeats} lugares ocupados`}
                  </span>
                </span>
                {activeMembership.pilotExpiresAt && (
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    Validade: {formatShortDate(activeMembership.pilotExpiresAt)}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Discreet Multi-Org Switcher (rendered ONLY when user belongs to > 1 organization) */}
            {hasMultipleOrgs && (
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                <span className="sr-only">Seleccionar organização activa</span>
                <select
                  aria-label="Organização activa"
                  value={activeMembership.organizationId}
                  onChange={(e) => portal.selectOrganization(e.target.value)}
                  className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs font-semibold text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  {portal.context.memberships.map((m) => (
                    <option key={m.organizationId} value={m.organizationId}>
                      {m.organizationName} ({getOrgVisualLabels(m.orgType).orgTypeName})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              onClick={() => void portal.refreshActiveView()}
              title="Actualizar dados"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)] cursor-pointer shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>

            {portal.context.canManageMissions && (
              <button
                type="button"
                disabled={isPilotReadOnly}
                title={
                  isPilotReadOnly
                    ? 'Modo Piloto expirado: apenas leitura. Contacte a equipa comercial para prolongar o piloto.'
                    : undefined
                }
                onClick={() => {
                  if (!isPilotReadOnly) setMissionModalOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity cursor-pointer whitespace-nowrap shrink-0"
              >
                {isPilotReadOnly ? (
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Plus className="h-4 w-4 shrink-0" />
                )}
                <span>+ {labels.newMissionCta}</span>
              </button>
            )}
          </div>
        </div>

        {/* Last 7 Days / Expired Pilot Commercial Contact Banner */}
        {showCommercialPilotBanner && (
          <div
            role="status"
            className={`mt-4 rounded-xl border p-3.5 sm:p-4 ${
              isPilotReadOnly
                ? 'border-rose-500/35 bg-rose-500/[0.07]'
                : 'border-amber-500/35 bg-amber-500/[0.08]'
            }`}
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-2.5 min-w-0">
                {isPilotReadOnly ? (
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                )}
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-[var(--color-text-primary)]">
                    {isPilotReadOnly
                      ? `O período piloto de ${activeMembership.organizationName} terminou — painel em modo apenas leitura`
                      : `O Modo Piloto de ${activeMembership.organizationName} termina em ${
                          activeMembership.pilotDaysRemaining
                        } ${activeMembership.pilotDaysRemaining === 1 ? 'dia' : 'dias'}`}
                  </p>
                  <p className="leading-relaxed text-[var(--color-text-secondary)]">
                    {isPilotReadOnly
                      ? 'Todos os dados, relatórios executivos, histórico de avaliações e notas permanecem intactos para consulta e exportação. A criação de novas missões, uploads de PDFs oficiais e adição de novos membros estão pausados até o plano ou prazo ser actualizado.'
                      : 'Contacte a nossa equipa comercial para prolongar o piloto ou activar o plano institucional definitivo sem interrupção das actividades da equipa.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={buildCommercialMailtoUrl(activeMembership.organizationName)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] transition-colors"
                >
                  <Mail className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                  <span>{COMMERCIAL_EMAIL}</span>
                </a>
                <a
                  href={buildCommercialWhatsAppUrl(activeMembership.organizationName)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp ({formatWhatsAppDisplay()})</span>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Cap 4: Pilot Global 30-day AI Soft Cap Commercial Banner (never blocks reading reports) */}
        {showPilotAiCapBanner && pilotUsage && pilotLimits && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/[0.09] p-3.5 sm:p-4"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-[var(--color-text-primary)]">
                    A tua equipa atingiu o volume de IA incluído no piloto — fala connosco para desbloquear mais capacidade.
                  </p>
                  <p className="leading-relaxed text-[var(--color-text-secondary)]">
                    Todos os relatórios executivos, mapas de calor e histórico de avaliações continuam disponíveis para consulta e exportação. Consumo nos últimos 30 dias:{' '}
                    <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                      {pilotUsage.orgAiQuestionsLast30d}/{pilotLimits.org_ai_questions_monthly} perguntas IA
                    </span>{' '}
                    ·{' '}
                    <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                      {pilotUsage.orgQuizzesLast30d}/{pilotLimits.org_quizzes_monthly} simulados
                    </span>
                    .
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={buildCommercialMailtoUrl(activeMembership.organizationName)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] transition-colors"
                >
                  <Mail className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                  <span>{COMMERCIAL_EMAIL}</span>
                </a>
                <a
                  href={buildCommercialWhatsAppUrl(activeMembership.organizationName)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp ({formatWhatsAppDisplay()})</span>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Segmented Navigation Tabs (Managers / Supervisors / Admins) */}
        {!isMemberOnly && navTabs.length > 0 && (
          <nav
            aria-label="Vistas do Painel Institucional"
            className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border-default)] pt-3"
          >
            {navTabs.map((tab) => {
              const active = portal.activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => portal.setActiveTab(tab.id)}
                  className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--color-bg-container)] font-semibold text-[var(--color-text-primary)]'
                      : 'font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  <span className={active ? 'text-[var(--color-action-primary)]' : ''}>
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* University Student 2-Tab Navigation (Missões vs Auditoria de TCC) */}
        {isMemberOnly && universityModuleEnabled && portal.context.canViewThesisAudits && (
          <nav
            aria-label="Área do Estudante Universitário"
            className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border-default)] pt-3"
          >
            <button
              type="button"
              onClick={() => portal.setActiveTab('department')}
              className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs transition-colors cursor-pointer ${
                portal.activeTab !== 'thesis'
                  ? 'bg-[var(--color-bg-container)] font-semibold text-[var(--color-text-primary)]'
                  : 'font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
              <span>As Minhas Missões</span>
            </button>
            <button
              type="button"
              onClick={() => portal.setActiveTab('thesis')}
              className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs transition-colors cursor-pointer ${
                portal.activeTab === 'thesis'
                  ? 'bg-[var(--color-bg-container)] font-semibold text-[var(--color-text-primary)]'
                  : 'font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
              <span>{labels.thesisScreenTitle}</span>
            </button>
          </nav>
        )}
      </header>

      {/* Member-Only Scoped Self-View (role === 'member') */}
      {isMemberOnly ? (
        portal.activeTab === 'thesis' &&
        universityModuleEnabled &&
        portal.context.canViewThesisAudits ? (
          <ThesisAuditScreen
            currentUserId={user?.id ?? ''}
            data={portal.thesisAuditsData}
            loading={portal.thesisAuditsLoading}
            error={portal.thesisAuditsError}
            accessibleDepartments={portal.context.accessibleDepartments}
            onSubmitThesisAudit={handleSubmitThesisAudit}
            onSubmitPreDefense={handleSubmitPreDefense}
            onRetry={() => void portal.refreshActiveView()}
          />
        ) : (
        <div className="space-y-6">
          <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
            <div className="border-b border-[var(--color-border-default)] px-4 py-3.5">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                As Minhas Missões Institucionais
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                Acompanhamento individual de prontidão e materiais oficiais atribuídos.
              </p>
            </div>

            {portal.memberLoading && !portal.memberData ? (
              <div className="p-4 space-y-3 animate-pulse">
                <div className="h-12 rounded bg-[var(--color-bg-subtle)]" />
                <div className="h-12 rounded bg-[var(--color-bg-subtle)]" />
              </div>
            ) : portal.memberError ? (
              <div className="p-6 text-center text-xs text-[var(--color-status-error)]">
                {portal.memberError}
              </div>
            ) : !portal.memberData || portal.memberData.missions.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <CheckCircle2 className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
                <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
                  Sem missões atribuídas neste momento
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  Quando o seu responsável atribuir uma nova missão, ela aparecerá aqui.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--color-border-default)]">
                {portal.memberData.missions.map((item) => (
                  <div
                    key={item.missionId}
                    className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {item.title}
                      </p>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {item.documentTitle} ({item.documentVersionLabel}) · {item.departmentName}
                      </p>
                      {item.description && (
                        <p className="text-[11.5px] leading-relaxed text-[var(--color-text-muted)]">
                          {item.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                        <span>Mínimo {item.minScore}%</span>
                        <span>·</span>
                        <span>Melhor nota: {item.bestScore}%</span>
                        <span>·</span>
                        <span>Prazo: {formatShortDate(item.dueAt)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-text-secondary)]">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{getMissionStatusLabel(item.status)}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          item.readiness === 'apto'
                            ? 'border-emerald-600/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                            : item.readiness === 'at_risk'
                              ? 'border-red-600/30 bg-red-500/10 text-red-800 dark:text-red-300'
                              : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                        }`}
                      >
                        <span>{getReadinessLabel(item.readiness)}</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {portal.memberData && portal.memberData.officialDocuments.length > 0 && (
            <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
              <div className="border-b border-[var(--color-border-default)] px-4 py-3.5">
                <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Documentos Oficiais Disponíveis
                </h2>
              </div>
              <div className="divide-y divide-[var(--color-border-default)]">
                {portal.memberData.officialDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[var(--color-text-primary)]">
                          {doc.title}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          {doc.discipline} · Versão {doc.versionLabel}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)] whitespace-nowrap">
                      PDF Oficial
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
        )
      ) : (
        <>
          {/* Screen 1: Executive Overview (org_admin only) */}
          {portal.activeTab === 'executive' && portal.context.canViewExecutive && (
            <ExecutiveOverviewScreen
              data={portal.executiveData}
              loading={portal.executiveLoading}
              error={portal.executiveError}
              onOpenDepartment={portal.openDepartment}
              onRetry={() => void portal.refreshActiveView()}
            />
          )}

          {/* Screen 2: Department View */}
          {portal.activeTab === 'department' && (
            <DepartmentViewScreen
              data={portal.departmentData}
              loading={portal.departmentLoading}
              error={portal.departmentError}
              accessibleDepartments={portal.context.accessibleDepartments}
              selectedDepartmentId={portal.selectedDepartmentId}
              canManageMissions={portal.context.canManageMissions && !isPilotReadOnly}
              onSelectDepartment={portal.openDepartment}
              onSelectMission={portal.selectMission}
              onOpenNewMission={() => {
                if (!isPilotReadOnly) setMissionModalOpen(true);
              }}
              onRetry={() => void portal.refreshActiveView()}
            />
          )}

          {/* Screen 3: Critical Alerts & Topics */}
          {portal.activeTab === 'alerts' && portal.context.canViewAlerts && (
            <CriticalAlertsScreen
              data={portal.alertsData}
              loading={portal.alertsLoading}
              error={portal.alertsError}
              canFilterDepartments={portal.context.canViewExecutive}
              accessibleDepartments={portal.context.accessibleDepartments}
              selectedDepartmentId={portal.alertDepartmentFilter}
              onSelectDepartmentFilter={portal.setAlertDepartmentFilter}
              onRetry={() => void portal.refreshActiveView()}
            />
          )}

          {/* Screen 5: Team, Departments, Join Codes & Vouchers */}
          {portal.activeTab === 'team' && portal.context.canManageTeam && (
            <TeamManagementScreen
              data={portal.teamData}
              loading={portal.teamLoading}
              error={portal.teamError}
              pilotReadOnly={isPilotReadOnly}
              canUseUniversityModule={universityModuleEnabled}
              canManageJoinCodes={universityModuleEnabled && portal.context.canManageJoinCodes}
              canManageVouchers={universityModuleEnabled && portal.context.canManageVouchers}
              vouchersData={portal.vouchersData}
              vouchersLoading={portal.vouchersLoading}
              vouchersError={portal.vouchersError}
              onCreateDepartment={handleCreateDepartment}
              onAddMember={handleAddMember}
              onToggleMemberStatus={handleToggleMemberStatus}
              onUpdateJoinCode={handleUpdateJoinCode}
              onCreateVouchers={handleCreateVouchers}
              onBulkActivateCsv={handleBulkActivateCsv}
              onRetryVouchers={() => void portal.loadVouchers()}
              onRetry={() => void portal.refreshActiveView()}
            />
          )}

          {/* Screen 6: Official Library & Version Control */}
          {portal.activeTab === 'library' && portal.context.canManageLibrary && (
            <OfficialLibraryScreen
              data={portal.libraryData}
              loading={portal.libraryLoading}
              error={portal.libraryError}
              organizationName={activeMembership.organizationName}
              isPilotPlan={isPilotPlan}
              pilotLimits={pilotLimits}
              pilotUsage={pilotUsage}
              pilotReadOnly={isPilotReadOnly}
              canFilterDepartments={portal.context.canViewExecutive}
              selectedDepartmentId={portal.libraryDepartmentFilter}
              onSelectDepartmentFilter={portal.setLibraryDepartmentFilter}
              onUploadManual={handleUploadManual}
              onArchiveManual={handleArchiveManual}
              onRetry={() => void portal.refreshActiveView()}
            />
          )}

          {/* Screen 7: Competency Heatmap & Executive Reports */}
          {portal.activeTab === 'heatmap' && portal.context.canViewHeatmap && (
            <CompetencyHeatmapScreen
              data={portal.heatmapData}
              loading={portal.heatmapLoading}
              error={portal.heatmapError}
              canSelectDepartment={portal.context.canViewExecutive}
              selectedDepartmentId={portal.heatmapDepartmentFilter}
              selectedMissionId={portal.heatmapMissionFilter}
              selectedPeriod={portal.heatmapPeriod}
              onSelectDepartment={portal.setHeatmapDepartmentFilter}
              onSelectMission={portal.setHeatmapMissionFilter}
              onSelectPeriod={portal.setHeatmapPeriod}
              onExportCsvSuccess={(filename) =>
                pushToast({
                  tone: 'success',
                  title: 'Relatório CSV exportado',
                  description: `Ficheiro "${filename}" descarregado em formato UTF-8 compatível com Excel.`,
                })
              }
              onRetry={() => void portal.refreshActiveView()}
            />
          )}

          {/* University Extension 3: Auditoria de Monografia (TCC) & Modo Pré-Defesa */}
          {portal.activeTab === 'thesis' &&
            universityModuleEnabled &&
            portal.context.canViewThesisAudits && (
              <ThesisAuditScreen
                currentUserId={user?.id ?? ''}
                data={portal.thesisAuditsData}
                loading={portal.thesisAuditsLoading}
                error={portal.thesisAuditsError}
                accessibleDepartments={portal.context.accessibleDepartments}
                onSubmitThesisAudit={handleSubmitThesisAudit}
                onSubmitPreDefense={handleSubmitPreDefense}
                onRetry={() => void portal.refreshActiveView()}
              />
            )}
        </>
      )}

      {/* Screen 4: + Nova Missão Modal */}
      <NewMissionModal
        open={missionModalOpen}
        orgType={orgType}
        canSelectDepartment={portal.context.canViewExecutive}
        accessibleDepartments={portal.context.accessibleDepartments}
        defaultDepartmentId={portal.selectedDepartmentId}
        officialDocuments={portal.officialDocuments}
        documentsLoading={portal.officialDocumentsLoading}
        assignableMembers={portal.assignableMembers}
        membersLoading={portal.assignableMembersLoading}
        onClose={() => setMissionModalOpen(false)}
        onLoadDocuments={portal.loadOfficialDocuments}
        onLoadAssignableMembers={portal.loadAssignableMembers}
        onSubmit={handleCreateMission}
      />
    </div>
  );
}
