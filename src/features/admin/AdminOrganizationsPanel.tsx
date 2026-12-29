import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Loader2,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Ticket,
  Users,
} from 'lucide-react';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import type {
  AdminAccountScope,
  AdminB2bHealthResponse,
  AdminGlobalVouchersResponse,
  AdminOrganizationRecord,
  CreateAdminOrganizationInput,
  OrgEnabledModules,
  OrgPlanTier,
  OrgType,
} from '@/src/types/contracts';
import { AdminNewOrganizationModal } from './AdminNewOrganizationModal';
import { AdminOrgStructureDrawer } from './AdminOrgStructureDrawer';

type B2bSubTab = 'organizations' | 'vouchers' | 'audit';
type OrgStatusFilter = 'all' | 'active' | 'expiring_soon' | 'expired' | 'paused';

interface OrgRowDraft {
  maxSeats: string;
  planTier: OrgPlanTier;
  pilotExpiresDate: string;
  enabledModules: OrgEnabledModules;
  isActive: boolean;
}

const ORG_TYPE_LABELS: Record<OrgType, string> = {
  corporate: 'Empresa',
  university: 'Universidade',
  academy: 'Academia',
};

const PLAN_TIER_OPTIONS: Array<{ value: OrgPlanTier; label: string }> = [
  { value: 'pilot', label: 'Piloto (pilot)' },
  { value: 'institutional', label: 'Institucional' },
  { value: 'corporate', label: 'Corporativo' },
];

const AUDIT_ACTION_LABELS: Record<string, string> = {
  org_created: 'Organização criada',
  org_seats_updated: 'Lugares alterados',
  org_pilot_extended: 'Piloto estendido',
  org_plan_updated: 'Plano alterado',
  org_paused: 'Organização pausada',
  org_reactivated: 'Organização reactivada',
  org_modules_updated: 'Módulos B2B2C',
  org_pilot_limits_updated: 'Limites piloto',
  org_updated: 'Configuração guardada',
  org_admin_assigned: 'org_admin atribuído',
  org_member_override: 'Membro actualizado',
  org_member_revoked: 'Acesso revogado',
  org_member_reactivated: 'Acesso reactivado',
  voucher_deactivated: 'Lote desactivado',
};

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addDaysToDateInput(currentDateInput: string, daysToAdd: number): string {
  const now = new Date();
  let baseMs = now.getTime();
  if (currentDateInput) {
    const parsed = new Date(`${currentDateInput}T23:59:59.000Z`).getTime();
    if (Number.isFinite(parsed) && parsed > baseMs) {
      baseMs = parsed;
    }
  }
  const next = new Date(baseMs + daysToAdd * 24 * 60 * 60 * 1000);
  return toDateInputValue(next.toISOString());
}

function toEndOfDayIso(dateInput: string): string | null {
  const trimmed = dateInput.trim();
  if (!trimmed) return null;
  const parsed = new Date(`${trimmed}T23:59:59.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function buildDraft(org: AdminOrganizationRecord): OrgRowDraft {
  return {
    maxSeats: String(org.maxSeats),
    planTier: org.planTier,
    pilotExpiresDate: toDateInputValue(org.pilotExpiresAt),
    enabledModules: { ...org.enabledModules },
    isActive: org.isActive,
  };
}

function isDraftDirty(org: AdminOrganizationRecord, draft: OrgRowDraft | undefined): boolean {
  if (!draft) return false;
  const parsedSeats = Number(draft.maxSeats);
  if (!Number.isFinite(parsedSeats) || Math.round(parsedSeats) !== org.maxSeats) return true;
  if (draft.planTier !== org.planTier) return true;
  if (draft.isActive !== org.isActive) return true;
  if (draft.pilotExpiresDate !== toDateInputValue(org.pilotExpiresAt)) return true;
  if (draft.enabledModules.join_code !== org.enabledModules.join_code) return true;
  if (draft.enabledModules.vouchers !== org.enabledModules.vouchers) return true;
  if (draft.enabledModules.thesis_audit !== org.enabledModules.thesis_audit) return true;
  return false;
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

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function extractError(err: unknown, fallback: string): string {
  if (err instanceof KudulaApiError) {
    return err.problem.detail || err.problem.title || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function deriveOrgStatus(org: AdminOrganizationRecord): Exclude<OrgStatusFilter, 'all'> {
  if (!org.isActive) return 'paused';
  if (org.planTier === 'pilot') {
    if (org.isPilotExpired) return 'expired';
    if (org.pilotDaysRemaining !== null && org.pilotDaysRemaining <= 7) return 'expiring_soon';
  }
  return 'active';
}

interface AdminOrganizationsPanelProps {
  refreshSignal?: number;
  accountScope?: AdminAccountScope;
}

export function AdminOrganizationsPanel({
  refreshSignal = 0,
  accountScope = 'real',
}: AdminOrganizationsPanelProps) {
  const { pushToast, enterAdminSupportMode } = useApp();

  const [subTab, setSubTab] = useState<B2bSubTab>('organizations');
  const [organizations, setOrganizations] = useState<AdminOrganizationRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<string, OrgRowDraft>>({});
  const [health, setHealth] = useState<AdminB2bHealthResponse | null>(null);
  const [vouchersData, setVouchersData] = useState<AdminGlobalVouchersResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [vouchersLoading, setVouchersLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingOrgId, setSavingOrgId] = useState<string | null>(null);
  const [deactivatingVoucherId, setDeactivatingVoucherId] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [orgTypeFilter, setOrgTypeFilter] = useState<OrgType | 'all'>('all');
  const [planFilter, setPlanFilter] = useState<OrgPlanTier | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<OrgStatusFilter>('all');
  const [voucherSearch, setVoucherSearch] = useState('');

  // Modals / Drawers
  const [newOrgModalOpen, setNewOrgModalOpen] = useState(false);
  const [structureOrg, setStructureOrg] = useState<AdminOrganizationRecord | null>(null);

  const loadCommandCenter = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [orgRes, healthRes] = await Promise.all([
        kudulaApi.listAdminOrganizations(accountScope),
        kudulaApi.getAdminB2bHealth(accountScope),
      ]);
      setOrganizations(orgRes.data.organizations);
      setHealth(healthRes.data);
      const nextDrafts: Record<string, OrgRowDraft> = {};
      for (const org of orgRes.data.organizations) {
        nextDrafts[org.id] = buildDraft(org);
      }
      setDrafts(nextDrafts);
    } catch (err) {
      setError(extractError(err, 'Não foi possível carregar o Centro de Comando B2B.'));
    } finally {
      setLoading(false);
    }
  }, [accountScope]);

  const loadGlobalVouchers = useCallback(async () => {
    setVouchersLoading(true);
    try {
      const res = await kudulaApi.listGlobalAdminVouchers();
      setVouchersData(res.data);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao carregar vouchers globais',
        description: extractError(err, 'Não foi possível consultar os lotes institucionais.'),
      });
    } finally {
      setVouchersLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadCommandCenter();
  }, [loadCommandCenter, refreshSignal]);

  useEffect(() => {
    if (subTab === 'vouchers' && !vouchersData) {
      void loadGlobalVouchers();
    }
  }, [subTab, vouchersData, loadGlobalVouchers]);

  const refreshHealthSilently = useCallback(async () => {
    try {
      const res = await kudulaApi.getAdminB2bHealth(accountScope);
      setHealth(res.data);
    } catch {
      // Non-blocking refresh
    }
  }, [accountScope]);

  const updateDraft = (orgId: string, patch: Partial<OrgRowDraft>) => {
    setDrafts((prev) => {
      const found = organizations.find((o) => o.id === orgId);
      const current = prev[orgId] ?? (found ? buildDraft(found) : undefined);
      if (!current) return prev;
      return {
        ...prev,
        [orgId]: { ...current, ...patch },
      };
    });
  };

  const handleToggleDraftModule = (
    org: AdminOrganizationRecord,
    moduleKey: keyof OrgEnabledModules,
  ) => {
    const current = drafts[org.id] ?? buildDraft(org);
    updateDraft(org.id, {
      enabledModules: {
        ...current.enabledModules,
        [moduleKey]: !current.enabledModules[moduleKey],
      },
    });
  };

  const handleQuickExtend = (org: AdminOrganizationRecord, days: number) => {
    const currentDraft = drafts[org.id] ?? buildDraft(org);
    const nextDate = addDaysToDateInput(currentDraft.pilotExpiresDate, days);
    updateDraft(org.id, { pilotExpiresDate: nextDate });
  };

  const handleCreateOrganization = async (input: CreateAdminOrganizationInput) => {
    const res = await kudulaApi.createAdminOrganization(input);
    const created = res.data.organization;
    setOrganizations((prev) => [created, ...prev]);
    setDrafts((prev) => ({ ...prev, [created.id]: buildDraft(created) }));
    pushToast({
      tone: 'success',
      title: 'Organização criada com sucesso',
      description: `${created.name} pronta com ${created.maxSeats} lugares e org_admin ${res.data.adminMember.email}.`,
    });
    void refreshHealthSilently();
  };

  const handleSaveOrg = async (org: AdminOrganizationRecord, overrideActive?: boolean) => {
    const draft = drafts[org.id] ?? buildDraft(org);
    const nextActive = typeof overrideActive === 'boolean' ? overrideActive : draft.isActive;
    const parsedSeats = Math.round(Number(draft.maxSeats));
    if (!Number.isFinite(parsedSeats) || parsedSeats < 1 || parsedSeats > 100000) {
      pushToast({
        tone: 'error',
        title: 'Número de lugares inválido',
        description: 'Indique um valor inteiro entre 1 e 100.000 lugares.',
      });
      return;
    }

    setSavingOrgId(org.id);
    try {
      const res = await kudulaApi.updateAdminOrganization(org.id, {
        maxSeats: parsedSeats,
        planTier: draft.planTier,
        pilotExpiresAt: toEndOfDayIso(draft.pilotExpiresDate),
        enabledModules: draft.enabledModules,
        isActive: nextActive,
      });
      const updated = res.data;
      setOrganizations((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setDrafts((prev) => ({ ...prev, [updated.id]: buildDraft(updated) }));
      pushToast({
        tone: 'success',
        title: 'Organização actualizada',
        description: `${updated.name}: plano ${updated.planTier}, ${updated.maxSeats} lugares, ${
          updated.isActive ? 'activa' : 'pausada'
        }.`,
      });
      void refreshHealthSilently();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao guardar organização',
        description: extractError(err, 'Não foi possível guardar as alterações.'),
      });
    } finally {
      setSavingOrgId(null);
    }
  };

  const handleOpenSupportPortal = (org: AdminOrganizationRecord) => {
    if (!org.isActive) {
      pushToast({
        tone: 'warning',
        title: 'Organização pausada',
        description: 'Reactive a organização antes de abrir o painel em Modo Suporte Admin.',
      });
      return;
    }
    setStructureOrg(null);
    enterAdminSupportMode({ id: org.id, name: org.name });
  };

  const handleDeactivateVoucher = async (voucherId: string, code: string) => {
    setDeactivatingVoucherId(voucherId);
    try {
      const res = await kudulaApi.deactivateGlobalAdminVoucher(voucherId);
      setVouchersData((prev) =>
        prev
          ? {
              ...prev,
              vouchers: prev.vouchers.map((v) => (v.id === voucherId ? res.data : v)),
              summary: {
                ...prev.summary,
                activeVouchers: Math.max(0, prev.summary.activeVouchers - 1),
              },
            }
          : prev,
      );
      pushToast({
        tone: 'info',
        title: 'Lote desactivado',
        description: `O voucher ${code} foi desactivado globalmente.`,
      });
      void refreshHealthSilently();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao desactivar lote',
        description: extractError(err, 'Não foi possível desactivar o voucher.'),
      });
    } finally {
      setDeactivatingVoucherId(null);
    }
  };

  const filteredOrgs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return organizations.filter((org) => {
      if (orgTypeFilter !== 'all' && org.orgType !== orgTypeFilter) return false;
      if (planFilter !== 'all' && org.planTier !== planFilter) return false;
      if (statusFilter !== 'all' && deriveOrgStatus(org) !== statusFilter) return false;
      if (!q) return true;
      return (
        org.name.toLowerCase().includes(q) ||
        org.slug.toLowerCase().includes(q) ||
        org.planTier.toLowerCase().includes(q) ||
        org.orgType.toLowerCase().includes(q)
      );
    });
  }, [organizations, searchQuery, orgTypeFilter, planFilter, statusFilter]);

  const filteredVouchers = useMemo(() => {
    const q = voucherSearch.trim().toLowerCase();
    const list = vouchersData?.vouchers ?? [];
    if (!q) return list;
    return list.filter(
      (v) =>
        v.code.toLowerCase().includes(q) ||
        v.organizationName.toLowerCase().includes(q) ||
        (v.departmentName ?? '').toLowerCase().includes(q) ||
        v.planTier.toLowerCase().includes(q),
    );
  }, [vouchersData, voucherSearch]);

  const kpis = health?.kpis;

  return (
    <section className="mt-6 space-y-5">
      {/* Block 5: Top B2B Health & 30d Consumption KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
            <span>Organizações Activas</span>
            <Building2 className="h-4 w-4 text-[var(--color-action-primary)]" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
            {loading && !kpis ? '—' : kpis?.totalActiveOrganizations ?? organizations.filter((o) => o.isActive).length}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            {kpis?.totalOrganizations ?? organizations.length} total · {kpis?.pausedOrganizationsCount ?? 0} pausadas
          </p>
        </div>

        <div
          className={`rounded-xl border p-4 ${
            (kpis?.pilotExpiringSoonCount ?? 0) > 0 || (kpis?.pilotExpiredCount ?? 0) > 0
              ? 'border-amber-500/40 bg-amber-500/[0.06]'
              : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
            <span>Organizações em Piloto</span>
            {(kpis?.pilotExpiringSoonCount ?? 0) > 0 ? (
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            ) : (
              <Clock className="h-4 w-4 text-[var(--color-action-primary)]" />
            )}
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
            {loading && !kpis ? '—' : kpis?.pilotOrganizationsCount ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            <span
              className={
                (kpis?.pilotExpiringSoonCount ?? 0) > 0
                  ? 'font-semibold text-amber-600 dark:text-amber-300'
                  : ''
              }
            >
              {kpis?.pilotExpiringSoonCount ?? 0} a expirar ≤7d
            </span>{' '}
            ·{' '}
            <span
              className={
                (kpis?.pilotExpiredCount ?? 0) > 0
                  ? 'font-semibold text-rose-600 dark:text-rose-400'
                  : ''
              }
            >
              {kpis?.pilotExpiredCount ?? 0} expirados
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
            <span>Utilizadores B2B Activos</span>
            <Users className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
            {loading && !kpis ? '—' : kpis?.totalActiveB2bUsers ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            Lugares activos ocupados nas organizações
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
            <span>Consumo B2B (30 dias)</span>
            <Activity className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2.5 font-mono">
            <span className="text-xl font-bold tabular-nums text-[var(--color-text-primary)]">
              {loading && !kpis
                ? '—'
                : (kpis?.missionsCreatedLast30d ?? 0) +
                  (kpis?.tutorQuestionsLast30d ?? 0) +
                  (kpis?.thesisAuditsLast30d ?? 0)}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
              eventos
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            {kpis?.missionsCreatedLast30d ?? 0} missões · {kpis?.tutorQuestionsLast30d ?? 0} dúvidas Tutor ·{' '}
            {kpis?.thesisAuditsLast30d ?? 0} TCC
          </p>
        </div>
      </div>

      {/* Sub-navigation bar + Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-1">
          <button
            type="button"
            onClick={() => setSubTab('organizations')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'organizations'
                ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Organizações &amp; Pilotos ({organizations.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('vouchers')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'vouchers'
                ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Ticket className="h-3.5 w-3.5" />
            <span>
              Vouchers Globais
              {vouchersData ? ` (${vouchersData.summary.totalVouchers})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'audit'
                ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Auditoria B2B ({health?.auditLogs.length ?? 0})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void loadCommandCenter();
              if (subTab === 'vouchers') void loadGlobalVouchers();
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={() => setNewOrgModalOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Organização</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadCommandCenter()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-500/30 px-3 font-semibold hover:bg-rose-500/10 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Tentar novamente</span>
          </button>
        </div>
      )}

      {/* SUB-TAB 1: Organizations, Pilots, Support Mode & Module Toggles */}
      {subTab === 'organizations' && (
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-[var(--color-border-default)] px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Centro de Comando B2B / Multi-Tenant
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                Controle planos, lugares, prazos piloto, módulos B2B2C, estrutura interna e Modo Suporte Admin.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Pesquisar organização..."
                  className="h-9 w-48 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>

              <select
                aria-label="Filtrar por tipo"
                value={orgTypeFilter}
                onChange={(e) => setOrgTypeFilter(e.target.value as OrgType | 'all')}
                className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                <option value="all">Todos os tipos</option>
                <option value="corporate">Empresa (corporate)</option>
                <option value="university">Universidade (university)</option>
                <option value="academy">Academia (academy)</option>
              </select>

              <select
                aria-label="Filtrar por plano"
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value as OrgPlanTier | 'all')}
                className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                <option value="all">Todos os planos</option>
                <option value="pilot">Piloto</option>
                <option value="institutional">Institucional</option>
                <option value="corporate">Corporativo</option>
                <option value="enterprise">Enterprise</option>
              </select>

              <select
                aria-label="Filtrar por estado"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as OrgStatusFilter)}
                className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                <option value="all">Todos os estados</option>
                <option value="active">Activa</option>
                <option value="expiring_soon">Piloto a Expirar (≤7d)</option>
                <option value="expired">Expirada</option>
                <option value="paused">Pausada</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1140px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <th className="px-4 py-3">Organização &amp; Módulos B2B2C</th>
                  <th className="px-3 py-3">Plano &amp; Lugares</th>
                  <th className="px-3 py-3">Expiração Piloto</th>
                  <th className="px-3 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acções &amp; Suporte</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-default)]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>A carregar organizações...</span>
                      </span>
                    </td>
                  </tr>
                ) : filteredOrgs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                      Nenhuma organização encontrada com os filtros actuais.
                    </td>
                  </tr>
                ) : (
                  filteredOrgs.map((org) => {
                    const draft = drafts[org.id] ?? buildDraft(org);
                    const dirty = isDraftDirty(org, draft);
                    const isSaving = savingOrgId === org.id;
                    const derivedStatus = deriveOrgStatus(org);
                    const planOptions =
                      draft.planTier === 'enterprise'
                        ? [
                            ...PLAN_TIER_OPTIONS,
                            { value: 'enterprise' as OrgPlanTier, label: 'Enterprise' },
                          ]
                        : PLAN_TIER_OPTIONS;

                    return (
                      <tr
                        key={org.id}
                        className={`align-top transition-colors ${
                          dirty
                            ? 'bg-[var(--color-action-primary)]/[0.04]'
                            : 'hover:bg-[var(--color-bg-subtle)]/35'
                        }`}
                      >
                        {/* Org Identity + Inline Module Toggles */}
                        <td className="px-4 py-3.5">
                          <div className="space-y-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-[var(--color-text-primary)]">
                                  {org.name}
                                </span>
                                <span className="rounded border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-text-secondary)]">
                                  {ORG_TYPE_LABELS[org.orgType]}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                                {org.departmentsCount} depts · {org.missionsCount} missões · Criada em{' '}
                                {formatShortDate(org.createdAt)}
                              </p>
                            </div>

                            {/* Block 4: Inline enabled_modules toggles */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(
                                [
                                  { key: 'join_code', label: 'Códigos Turma' },
                                  { key: 'vouchers', label: 'Vouchers' },
                                  { key: 'thesis_audit', label: 'TCC' },
                                ] as const
                              ).map((mod) => {
                                const on = draft.enabledModules[mod.key];
                                return (
                                  <button
                                    key={mod.key}
                                    type="button"
                                    onClick={() => handleToggleDraftModule(org, mod.key)}
                                    title={`Alternar módulo ${mod.label}`}
                                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                                      on
                                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        on ? 'bg-emerald-500' : 'bg-[var(--color-text-muted)]/40'
                                      }`}
                                    />
                                    <span>{mod.label}</span>
                                  </button>
                                );
                              })}
                            </div>

                            {org.planTier === 'pilot' && org.pilotUsage && (
                              <button
                                type="button"
                                onClick={() => setStructureOrg(org)}
                                title="Clique para ajustar os limites do modo piloto (pilot_limits)"
                                className={`inline-flex flex-wrap items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] transition-colors cursor-pointer ${
                                  org.pilotUsage.orgAiCapReached || org.pilotUsage.officialPdfsCapReached
                                    ? 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300'
                                    : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)]'
                                }`}
                              >
                                <span>
                                  IA 30d: {org.pilotUsage.orgAiQuestionsLast30d}/
                                  {org.pilotLimits.org_ai_questions_monthly}
                                </span>
                                <span>·</span>
                                <span>
                                  Simulados: {org.pilotUsage.orgQuizzesLast30d}/
                                  {org.pilotLimits.org_quizzes_monthly}
                                </span>
                                <span>·</span>
                                <span>
                                  PDFs: {org.pilotUsage.officialPdfsCount}/
                                  {org.pilotLimits.max_official_pdfs}
                                </span>
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Plan & Max Seats */}
                        <td className="px-3 py-3.5">
                          <div className="space-y-2">
                            <select
                              aria-label={`Plano de ${org.name}`}
                              value={draft.planTier}
                              onChange={(e) =>
                                updateDraft(org.id, { planTier: e.target.value as OrgPlanTier })
                              }
                              className="h-8 w-36 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                            >
                              {planOptions.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min={1}
                                max={100000}
                                aria-label={`Lugares máximos de ${org.name}`}
                                value={draft.maxSeats}
                                onChange={(e) => updateDraft(org.id, { maxSeats: e.target.value })}
                                className="h-8 w-20 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2 font-mono text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                              />
                              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                                {org.activeSeatsCount}/{draft.maxSeats || org.maxSeats} ocup.
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Pilot Expiry + Quick Extend */}
                        <td className="px-3 py-3.5">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]" />
                              <input
                                type="date"
                                aria-label={`Expiração piloto de ${org.name}`}
                                value={draft.pilotExpiresDate}
                                onChange={(e) =>
                                  updateDraft(org.id, { pilotExpiresDate: e.target.value })
                                }
                                className="h-8 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2 font-mono text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                              />
                            </div>
                            <div className="flex flex-wrap items-center gap-1">
                              {[15, 30, 60].map((days) => (
                                <button
                                  key={days}
                                  type="button"
                                  onClick={() => handleQuickExtend(org, days)}
                                  className="rounded border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] cursor-pointer"
                                >
                                  +{days}d
                                </button>
                              ))}
                            </div>
                          </div>
                        </td>

                        {/* Status Badge + Quick Pause/Reactivate */}
                        <td className="px-3 py-3.5">
                          <div className="space-y-2">
                            {derivedStatus === 'paused' ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-slate-500/40 bg-slate-500/15 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                <PauseCircle className="h-3 w-3" />
                                <span>Pausada</span>
                              </span>
                            ) : derivedStatus === 'expired' ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                                <Lock className="h-3 w-3" />
                                <span>Expirada (leitura)</span>
                              </span>
                            ) : derivedStatus === 'expiring_soon' ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                <Clock className="h-3 w-3" />
                                <span>Piloto: {org.pilotDaysRemaining}d</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>
                                  {org.planTier === 'pilot' && org.pilotDaysRemaining !== null
                                    ? `Activa (${org.pilotDaysRemaining}d)`
                                    : 'Activa'}
                                </span>
                              </span>
                            )}

                            <div>
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => void handleSaveOrg(org, !org.isActive)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                              >
                                {org.isActive ? (
                                  <>
                                    <PauseCircle className="h-3 w-3 text-amber-500" />
                                    <span>Pausar</span>
                                  </>
                                ) : (
                                  <>
                                    <PlayCircle className="h-3 w-3 text-emerald-500" />
                                    <span>Reactivar</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </td>

                        {/* Actions: Abrir Painel, Gerir Estrutura, Guardar */}
                        <td className="px-4 py-3.5 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenSupportPortal(org)}
                              title="Abrir /institucional em Modo Suporte Admin"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Abrir Painel</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setStructureOrg(org)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-[11px] font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] cursor-pointer"
                            >
                              <Settings2 className="h-3.5 w-3.5" />
                              <span>Gerir Estrutura</span>
                            </button>

                            <button
                              type="button"
                              disabled={!dirty || isSaving}
                              onClick={() => void handleSaveOrg(org)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--color-action-primary)] px-3 text-[11px] font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              {isSaving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Save className="h-3.5 w-3.5" />
                              )}
                              <span>Guardar</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: Block 4 — Global Vouchers Across All Organizations */}
      {subTab === 'vouchers' && (
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-[var(--color-border-default)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Vouchers Globais (Todas as Organizações)
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                {vouchersData
                  ? `${vouchersData.summary.activeVouchers} lotes activos · ${vouchersData.summary.totalRedemptions}/${vouchersData.summary.totalCapacity} resgates utilizados`
                  : 'Supervisão transversal de todos os lotes pré-pagos emitidos pelas organizações.'}
              </p>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input
                type="search"
                value={voucherSearch}
                onChange={(e) => setVoucherSearch(e.target.value)}
                placeholder="Pesquisar código ou organização..."
                className="h-9 w-60 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <th className="px-4 py-3">Código</th>
                  <th className="px-3 py-3">Organização / Turma</th>
                  <th className="px-3 py-3">Plano</th>
                  <th className="px-3 py-3">Duração</th>
                  <th className="px-3 py-3">Usos</th>
                  <th className="px-3 py-3">Validade</th>
                  <th className="px-3 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acção</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-default)]">
                {vouchersLoading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>A carregar vouchers globais...</span>
                      </span>
                    </td>
                  </tr>
                ) : filteredVouchers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                      Nenhum voucher institucional encontrado.
                    </td>
                  </tr>
                ) : (
                  filteredVouchers.map((v) => {
                    const exhausted = v.usedCount >= v.maxUses;
                    const canDeactivate = v.isActive && !v.isExpired;
                    return (
                      <tr key={v.id} className="hover:bg-[var(--color-bg-subtle)]/35">
                        <td className="px-4 py-3 font-mono font-semibold text-[var(--color-text-primary)]">
                          {v.code}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-[var(--color-text-primary)]">
                            {v.organizationName}
                          </p>
                          {v.departmentName && (
                            <p className="text-[11px] text-[var(--color-text-muted)]">
                              {v.departmentName}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono uppercase text-[var(--color-text-secondary)]">
                          {v.planTier}
                        </td>
                        <td className="px-3 py-3 font-mono text-[var(--color-text-secondary)]">
                          {v.durationDays}d
                        </td>
                        <td className="px-3 py-3 font-mono font-semibold text-[var(--color-text-primary)]">
                          {v.usedCount}/{v.maxUses}
                        </td>
                        <td className="px-3 py-3 font-mono text-[var(--color-text-secondary)]">
                          {formatShortDate(v.expiresAt)}
                        </td>
                        <td className="px-3 py-3">
                          {!v.isActive ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-500/35 bg-slate-500/15 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                              Desactivado
                            </span>
                          ) : v.isExpired ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                              Expirado
                            </span>
                          ) : exhausted ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                              Esgotado
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              Activo
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={!canDeactivate || deactivatingVoucherId === v.id}
                            onClick={() => void handleDeactivateVoucher(v.id, v.code)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {deactivatingVoucherId === v.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Ban className="h-3.5 w-3.5" />
                            )}
                            <span>Desactivar Lote</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: Block 5 — Audit Logs Table */}
      {subTab === 'audit' && (
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden">
          <div className="border-b border-[var(--color-border-default)] px-4 py-3.5">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Registo de Auditoria Global (<span className="font-mono">audit_logs</span>)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              Histórico imutável das últimas acções executadas por administradores globais sobre organizações, membros e vouchers.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <th className="px-4 py-3">Data / Hora</th>
                  <th className="px-3 py-3">Administrador</th>
                  <th className="px-3 py-3">Acção</th>
                  <th className="px-3 py-3">Organização</th>
                  <th className="px-4 py-3">Detalhe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-default)]">
                {(health?.auditLogs ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                      Sem eventos de auditoria registados ainda.
                    </td>
                  </tr>
                ) : (
                  health?.auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[var(--color-bg-subtle)]/35">
                      <td className="px-4 py-3 font-mono text-[11px] text-[var(--color-text-muted)] whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-[var(--color-text-primary)]">
                          {log.actorName}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          {log.actorEmail}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                          {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-medium text-[var(--color-text-primary)]">
                        {log.organizationName ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                        {log.summary}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Block 1 Modal: + Nova Organização */}
      <AdminNewOrganizationModal
        open={newOrgModalOpen}
        onClose={() => setNewOrgModalOpen(false)}
        onSubmit={handleCreateOrganization}
      />

      {/* Block 3 & 4 Drawer: Gerir Estrutura */}
      <AdminOrgStructureDrawer
        organization={structureOrg}
        onClose={() => setStructureOrg(null)}
        onOpenPortal={handleOpenSupportPortal}
        onOrganizationUpdated={(updated) => {
          setOrganizations((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
          setDrafts((prev) => ({ ...prev, [updated.id]: buildDraft(updated) }));
          setStructureOrg((prev) => (prev?.id === updated.id ? updated : prev));
          void refreshHealthSilently();
        }}
      />
    </section>
  );
}
