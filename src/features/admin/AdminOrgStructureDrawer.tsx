import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Gauge,
  Layers,
  Loader2,
  RefreshCw,
  Save,
  Shield,
  ShieldCheck,
  Sliders,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { getRoleDisplayLabel } from '@/src/lib/institutional/orgLabels';
import { useApp } from '@/src/stores/appContext';
import type {
  AdminOrgStructureResponse,
  AdminOrganizationRecord,
  OrgEnabledModules,
  OrgMemberRole,
  PilotLimitsConfig,
} from '@/src/types/contracts';

interface AdminOrgStructureDrawerProps {
  organization: AdminOrganizationRecord | null;
  onClose: () => void;
  onOpenPortal: (org: AdminOrganizationRecord) => void;
  onOrganizationUpdated: (updated: AdminOrganizationRecord) => void;
}

function extractError(err: unknown, fallback: string): string {
  if (err instanceof KudulaApiError) {
    return err.problem.detail || err.problem.title || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function AdminOrgStructureDrawer({
  organization,
  onClose,
  onOpenPortal,
  onOrganizationUpdated,
}: AdminOrgStructureDrawerProps) {
  const { pushToast } = useApp();
  const [data, setData] = useState<AdminOrgStructureResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<OrgMemberRole>('org_admin');
  const [departmentId, setDepartmentId] = useState<string>('');
  const [submittingMember, setSubmittingMember] = useState(false);
  const [busyMembershipId, setBusyMembershipId] = useState<string | null>(null);
  const [savingModules, setSavingModules] = useState(false);
  const [pilotLimitsDraft, setPilotLimitsDraft] = useState<PilotLimitsConfig | null>(null);
  const [savingPilotLimits, setSavingPilotLimits] = useState(false);

  const loadStructure = useCallback(async (orgId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await kudulaApi.getAdminOrganizationStructure(orgId);
      setData(res.data);
    } catch (err) {
      setError(extractError(err, 'Não foi possível carregar a estrutura da organização.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!organization) {
      setData(null);
      setPilotLimitsDraft(null);
      return;
    }
    setEmail('');
    setName('');
    setRole('org_admin');
    setDepartmentId('');
    setPilotLimitsDraft({ ...organization.pilotLimits });
    void loadStructure(organization.id);
  }, [organization, loadStructure]);

  useEffect(() => {
    if (data?.organization?.pilotLimits) {
      setPilotLimitsDraft({ ...data.organization.pilotLimits });
    }
  }, [data?.organization?.pilotLimits]);

  if (!organization) return null;

  const activeOrg = data?.organization ?? organization;
  const currentPilotLimits: PilotLimitsConfig = pilotLimitsDraft ?? activeOrg.pilotLimits;
  const pilotLimitsDirty =
    currentPilotLimits.tutor_messages_per_user_daily !==
      activeOrg.pilotLimits.tutor_messages_per_user_daily ||
    currentPilotLimits.quizzes_per_user_daily !==
      activeOrg.pilotLimits.quizzes_per_user_daily ||
    currentPilotLimits.max_official_pdfs !== activeOrg.pilotLimits.max_official_pdfs ||
    currentPilotLimits.max_pdf_size_mb !== activeOrg.pilotLimits.max_pdf_size_mb ||
    currentPilotLimits.org_ai_questions_monthly !==
      activeOrg.pilotLimits.org_ai_questions_monthly ||
    currentPilotLimits.org_quizzes_monthly !== activeOrg.pilotLimits.org_quizzes_monthly;

  const handleSavePilotLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPilotLimits(true);
    try {
      const sanitized: PilotLimitsConfig = {
        tutor_messages_per_user_daily: Math.max(
          1,
          Math.round(Number(currentPilotLimits.tutor_messages_per_user_daily) || 25),
        ),
        quizzes_per_user_daily: Math.max(
          1,
          Math.round(Number(currentPilotLimits.quizzes_per_user_daily) || 3),
        ),
        max_official_pdfs: Math.max(
          1,
          Math.round(Number(currentPilotLimits.max_official_pdfs) || 15),
        ),
        max_pdf_size_mb: Math.max(
          1,
          Math.round(Number(currentPilotLimits.max_pdf_size_mb) || 20),
        ),
        org_ai_questions_monthly: Math.max(
          1,
          Math.round(Number(currentPilotLimits.org_ai_questions_monthly) || 500),
        ),
        org_quizzes_monthly: Math.max(
          1,
          Math.round(Number(currentPilotLimits.org_quizzes_monthly) || 50),
        ),
      };
      const res = await kudulaApi.updateAdminOrganization(activeOrg.id, {
        pilotLimits: sanitized,
      });
      onOrganizationUpdated(res.data);
      setData((prev) => (prev ? { ...prev, organization: res.data } : prev));
      setPilotLimitsDraft({ ...res.data.pilotLimits });
      pushToast({
        tone: 'success',
        title: 'Limites do piloto actualizados',
        description: `Travões de IA e PDFs guardados para ${res.data.name}.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha ao guardar limites do piloto',
        description: extractError(err, 'Não foi possível actualizar pilot_limits.'),
      });
    } finally {
      setSavingPilotLimits(false);
    }
  };

  const handleToggleModule = async (moduleKey: keyof OrgEnabledModules) => {
    setSavingModules(true);
    try {
      const nextModules: OrgEnabledModules = {
        ...activeOrg.enabledModules,
        [moduleKey]: !activeOrg.enabledModules[moduleKey],
      };
      const res = await kudulaApi.updateAdminOrganization(activeOrg.id, {
        enabledModules: nextModules,
      });
      onOrganizationUpdated(res.data);
      setData((prev) => (prev ? { ...prev, organization: res.data } : prev));
      pushToast({
        tone: 'success',
        title: 'Módulos B2B2C actualizados',
        description: `Configuração guardada para ${res.data.name}.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha ao actualizar módulo',
        description: extractError(err, 'Não foi possível guardar a alteração.'),
      });
    } finally {
      setSavingModules(false);
    }
  };

  const handleAddOrPromote = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      pushToast({
        tone: 'error',
        title: 'Email inválido',
        description: 'Indique um endereço de email válido.',
      });
      return;
    }
    setSubmittingMember(true);
    try {
      const res = await kudulaApi.addOrPromoteAdminOrgMember(activeOrg.id, {
        email: cleanEmail,
        name: name.trim() || undefined,
        role,
        departmentId:
          role === 'org_admin' || role === 'owner' || role === 'analyst'
            ? null
            : departmentId || null,
      });
      setData(res.data);
      onOrganizationUpdated(res.data.organization);
      setEmail('');
      setName('');
      pushToast({
        tone: 'success',
        title: role === 'org_admin' ? 'Administrador atribuído' : 'Membro actualizado',
        description: `${cleanEmail} foi vinculado como ${getRoleDisplayLabel(activeOrg.orgType, role)}.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao actualizar membro',
        description: extractError(err, 'Não foi possível adicionar ou promover este utilizador.'),
      });
    } finally {
      setSubmittingMember(false);
    }
  };

  const handlePromoteExistingToAdmin = async (memberEmail: string, memberName: string) => {
    setSubmittingMember(true);
    try {
      const res = await kudulaApi.addOrPromoteAdminOrgMember(activeOrg.id, {
        email: memberEmail,
        name: memberName,
        role: 'org_admin',
        departmentId: null,
      });
      setData(res.data);
      onOrganizationUpdated(res.data.organization);
      pushToast({
        tone: 'success',
        title: 'Promovido a Administrador',
        description: `${memberName} (${memberEmail}) agora tem acesso org_admin em ${activeOrg.name}.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao promover membro',
        description: extractError(err, 'Não foi possível promover este utilizador.'),
      });
    } finally {
      setSubmittingMember(false);
    }
  };

  const handleToggleMemberStatus = async (membershipId: string, nextActive: boolean) => {
    setBusyMembershipId(membershipId);
    try {
      const res = await kudulaApi.toggleAdminOrgMemberStatus(
        activeOrg.id,
        membershipId,
        nextActive,
      );
      setData(res.data);
      onOrganizationUpdated(res.data.organization);
      pushToast({
        tone: nextActive ? 'success' : 'info',
        title: nextActive ? 'Membro reactivado' : 'Acesso revogado',
        description: nextActive
          ? 'O acesso do membro foi restaurado imediatamente.'
          : 'O acesso foi revogado sem apagar o histórico de avaliações.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha ao actualizar estado',
        description: extractError(err, 'Não foi possível alterar o estado do membro.'),
      });
    } finally {
      setBusyMembershipId(null);
    }
  };

  const moduleItems: Array<{
    key: keyof OrgEnabledModules;
    label: string;
    description: string;
  }> = [
    {
      key: 'join_code',
      label: 'Códigos de Turma',
      description: 'Auto-inscrição por código/link nas turmas e departamentos.',
    },
    {
      key: 'vouchers',
      label: 'Vouchers & Lotes CSV',
      description: 'Emissão de vouchers pré-pagos e activação em massa via CSV.',
    },
    {
      key: 'thesis_audit',
      label: 'Auditoria TCC & Pré-Defesa',
      description: 'Auditoria de citações em monografias e simulador de banca.',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="org-structure-drawer-title"
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-default)] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
              <Building2 className="h-3.5 w-3.5" />
              <span>Override Global · Estrutura &amp; Acessos</span>
            </div>
            <h2
              id="org-structure-drawer-title"
              className="mt-1 truncate text-base font-bold text-[var(--color-text-primary)]"
            >
              {activeOrg.name}
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
              {activeOrg.activeSeatsCount}/{activeOrg.maxSeats} lugares activos · plano{' '}
              <span className="font-mono">{activeOrg.planTier}</span> · tipo{' '}
              <span className="font-mono">{activeOrg.orgType}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenPortal(activeOrg)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Abrir Painel</span>
            </button>
            <button
              type="button"
              onClick={() => void loadStructure(activeOrg.id)}
              title="Actualizar estrutura"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Block 4: Per-Org B2B2C Module Toggles */}
          <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                  Módulos B2B2C Activos (enabled_modules)
                </h3>
              </div>
              {savingModules && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-text-muted)]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>A guardar...</span>
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {moduleItems.map((item) => {
                const enabled = Boolean(activeOrg.enabledModules[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={savingModules}
                    onClick={() => void handleToggleModule(item.key)}
                    className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                      enabled
                        ? 'border-emerald-500/45 bg-emerald-500/10'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {item.label}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          enabled
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)]'
                        }`}
                      >
                        {enabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-[var(--color-text-muted)]">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Pilot Soft Caps (pilot_limits) Consumption & Adjustment */}
          <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                  Limites do Modo Piloto (pilot_limits)
                </h3>
              </div>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                  activeOrg.planTier === 'pilot'
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)]'
                }`}
              >
                {activeOrg.planTier === 'pilot'
                  ? 'ACTIVO (plan_tier = pilot)'
                  : `Inactivo (plano ${activeOrg.planTier})`}
              </span>
            </div>

            {activeOrg.pilotUsage && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  {
                    label: 'Perguntas IA (30d)',
                    used: activeOrg.pilotUsage.orgAiQuestionsLast30d,
                    max: activeOrg.pilotLimits.org_ai_questions_monthly,
                  },
                  {
                    label: 'Simulados IA (30d)',
                    used: activeOrg.pilotUsage.orgQuizzesLast30d,
                    max: activeOrg.pilotLimits.org_quizzes_monthly,
                  },
                  {
                    label: 'PDFs Oficiais',
                    used: activeOrg.pilotUsage.officialPdfsCount,
                    max: activeOrg.pilotLimits.max_official_pdfs,
                  },
                ].map((meter) => {
                  const pct = Math.min(100, Math.round((meter.used / Math.max(1, meter.max)) * 100));
                  const full = meter.used >= meter.max;
                  return (
                    <div
                      key={meter.label}
                      className={`rounded-lg border p-2.5 ${
                        full
                          ? 'border-rose-500/40 bg-rose-500/[0.06]'
                          : pct >= 80
                            ? 'border-amber-500/40 bg-amber-500/[0.06]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] text-[var(--color-text-secondary)]">
                        <span>{meter.label}</span>
                        <span className="font-mono font-bold text-[var(--color-text-primary)] tabular-nums">
                          {meter.used}/{meter.max}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-subtle)]">
                        <div
                          className={`h-full rounded-full transition-all ${
                            full
                              ? 'bg-rose-500'
                              : pct >= 80
                                ? 'bg-amber-500'
                                : 'bg-[var(--color-action-primary)]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleSavePilotLimits} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {(
                  [
                    {
                      key: 'tutor_messages_per_user_daily',
                      label: 'Tutor / utilizador / dia',
                      max: 10000,
                    },
                    {
                      key: 'quizzes_per_user_daily',
                      label: 'Simulados / utilizador / dia',
                      max: 1000,
                    },
                    {
                      key: 'max_official_pdfs',
                      label: 'Máx. PDFs oficiais',
                      max: 1000,
                    },
                    {
                      key: 'max_pdf_size_mb',
                      label: 'Tamanho máx. PDF (MB)',
                      max: 200,
                    },
                    {
                      key: 'org_ai_questions_monthly',
                      label: 'Perguntas IA org (30d)',
                      max: 1000000,
                    },
                    {
                      key: 'org_quizzes_monthly',
                      label: 'Simulados org (30d)',
                      max: 100000,
                    },
                  ] as Array<{ key: keyof PilotLimitsConfig; label: string; max: number }>
                ).map((field) => (
                  <label key={field.key} className="space-y-1">
                    <span className="block text-[10px] font-semibold text-[var(--color-text-secondary)]">
                      {field.label}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={field.max}
                      value={currentPilotLimits[field.key]}
                      onChange={(e) =>
                        setPilotLimitsDraft({
                          ...currentPilotLimits,
                          [field.key]: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="h-8 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 font-mono text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    />
                  </label>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <p className="text-[10px] text-[var(--color-text-muted)]">
                  Aplicado apenas quando <span className="font-mono">plan_tier = pilot</span>. Nunca apaga dados nem bloqueia leitura.
                </p>
                <button
                  type="submit"
                  disabled={!pilotLimitsDirty || savingPilotLimits}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
                >
                  {savingPilotLimits ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>Guardar Limites</span>
                </button>
              </div>
            </form>
          </section>

          {/* Block 3: Promote / Add org_admin or Member */}
          <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[var(--color-action-primary)]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                Adicionar ou Promover Administrador / Membro
              </h3>
            </div>

            <form onSubmit={handleAddOrPromote} className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email (ex.: director@org.ao)"
                  className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nome completo (opcional)"
                  className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Papel institucional"
                  value={role}
                  onChange={(e) => setRole(e.target.value as OrgMemberRole)}
                  className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  <option value="org_admin">
                    {getRoleDisplayLabel(activeOrg.orgType, 'org_admin')} (org_admin)
                  </option>
                  <option value="dept_manager">
                    {getRoleDisplayLabel(activeOrg.orgType, 'dept_manager')} (dept_manager)
                  </option>
                  <option value="dept_supervisor">
                    {getRoleDisplayLabel(activeOrg.orgType, 'dept_supervisor')} (dept_supervisor)
                  </option>
                  <option value="member">
                    {getRoleDisplayLabel(activeOrg.orgType, 'member')} (member)
                  </option>
                </select>

                {role !== 'org_admin' && role !== 'owner' && role !== 'analyst' && (
                  <select
                    aria-label="Departamento"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    <option value="">Sem departamento</option>
                    {(data?.departments ?? []).map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="submit"
                  disabled={submittingMember}
                  className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {submittingMember ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  <span>Aplicar Override</span>
                </button>
              </div>
            </form>
          </section>

          {loading && !data ? (
            <div className="flex items-center justify-center py-12 text-xs text-[var(--color-text-muted)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              <span>A carregar departamentos e membros...</span>
            </div>
          ) : (
            <>
              {/* Departments Summary */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                    <Layers className="h-3.5 w-3.5" />
                    <span>Departamentos / Turmas ({data?.departments.length ?? 0})</span>
                  </h3>
                </div>
                {(data?.departments.length ?? 0) === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--color-border-default)] p-4 text-center text-xs text-[var(--color-text-muted)]">
                    Ainda sem departamentos criados nesta organização.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {data?.departments.map((dept) => (
                      <div
                        key={dept.id}
                        className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                            {dept.name}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                            {dept.activeMembersCount} activos
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--color-text-muted)]">
                          <span>/{dept.slug}</span>
                          {dept.joinCode && (
                            <span className="font-mono text-emerald-600 dark:text-emerald-400">
                              {dept.joinCode}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Current org_admins */}
              <section className="space-y-2.5">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                  <Shield className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                  <span>Administradores Actuais ({data?.orgAdmins.length ?? 0})</span>
                </h3>
                {(data?.orgAdmins.length ?? 0) === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--color-border-default)] p-4 text-center text-xs text-[var(--color-text-muted)]">
                    Nenhum org_admin atribuído. Utilize o formulário acima para atribuir um administrador.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data?.orgAdmins.map((adm) => (
                      <div
                        key={adm.membershipId}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                            {adm.name}
                          </p>
                          <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                            {adm.email}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            adm.isActive
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>{adm.isActive ? 'org_admin activo' : 'Revogado'}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Full Members Directory with Revoke / Reactivate / Promote */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                  Todos os Membros ({data?.members.length ?? 0})
                </h3>
                <div className="overflow-hidden rounded-xl border border-[var(--color-border-default)]">
                  <div className="divide-y divide-[var(--color-border-default)]">
                    {(data?.members ?? []).length === 0 ? (
                      <p className="p-4 text-center text-xs text-[var(--color-text-muted)]">
                        Sem membros registados nesta organização.
                      </p>
                    ) : (
                      data?.members.map((member) => {
                        const isBusy = busyMembershipId === member.membershipId;
                        const isAdminRole =
                          member.role === 'org_admin' || member.role === 'owner';
                        return (
                          <div
                            key={member.membershipId}
                            className="flex flex-wrap items-center justify-between gap-2 bg-[var(--color-bg-surface)] px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`truncate font-semibold ${
                                    member.isActive
                                      ? 'text-[var(--color-text-primary)]'
                                      : 'line-through text-[var(--color-text-muted)]'
                                  }`}
                                >
                                  {member.name}
                                </span>
                                <span className="rounded bg-[var(--color-bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-text-secondary)]">
                                  {getRoleDisplayLabel(activeOrg.orgType, member.role)}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-[var(--color-text-muted)]">
                                {member.email}
                                {member.departmentName ? ` · ${member.departmentName}` : ''}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {!isAdminRole && member.isActive && member.email && (
                                <button
                                  type="button"
                                  disabled={submittingMember}
                                  onClick={() =>
                                    void handlePromoteExistingToAdmin(member.email, member.name)
                                  }
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2 text-[10px] font-semibold text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                                >
                                  <ShieldCheck className="h-3 w-3 text-[var(--color-action-primary)]" />
                                  <span>Promover Admin</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleToggleMemberStatus(
                                    member.membershipId,
                                    !member.isActive,
                                  )
                                }
                                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[10px] font-semibold cursor-pointer ${
                                  member.isActive
                                    ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                                }`}
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : member.isActive ? (
                                  <UserX className="h-3 w-3" />
                                ) : (
                                  <UserCheck className="h-3 w-3" />
                                )}
                                <span>{member.isActive ? 'Revogar' : 'Reactivar'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
