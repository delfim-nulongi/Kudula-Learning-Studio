import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Search,
  Users,
} from 'lucide-react';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import type { AdminOrganizationRecord, OrgPlanTier, OrgType } from '@/src/types/contracts';

interface OrgRowDraft {
  maxSeats: string;
  planTier: OrgPlanTier;
  pilotExpiresDate: string; // YYYY-MM-DD or ''
  isActive: boolean;
}

const ORG_TYPE_LABELS: Record<OrgType, string> = {
  corporate: 'Empresa / Corporativo',
  university: 'Universidade',
  academy: 'Centro de Formação',
};

const PLAN_TIER_OPTIONS: Array<{ value: OrgPlanTier; label: string }> = [
  { value: 'pilot', label: 'Piloto (pilot)' },
  { value: 'institutional', label: 'Institucional (institutional)' },
  { value: 'corporate', label: 'Corporativo (corporate)' },
];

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

function extractError(err: unknown, fallback: string): string {
  if (err instanceof KudulaApiError) {
    return err.problem.detail || err.problem.title || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

interface AdminOrganizationsPanelProps {
  refreshSignal?: number;
}

export function AdminOrganizationsPanel({ refreshSignal = 0 }: AdminOrganizationsPanelProps) {
  const { pushToast } = useApp();
  const [organizations, setOrganizations] = useState<AdminOrganizationRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<string, OrgRowDraft>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingOrgId, setSavingOrgId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [planFilter, setPlanFilter] = useState<'all' | 'pilot' | 'paid' | 'expired'>('all');

  const loadOrganizations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await kudulaApi.listAdminOrganizations();
      setOrganizations(res.data.organizations);
      const nextDrafts: Record<string, OrgRowDraft> = {};
      for (const org of res.data.organizations) {
        nextDrafts[org.id] = buildDraft(org);
      }
      setDrafts(nextDrafts);
    } catch (err) {
      setError(extractError(err, 'Não foi possível carregar as organizações institucionais.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrganizations();
  }, [loadOrganizations, refreshSignal]);

  const updateDraft = (orgId: string, patch: Partial<OrgRowDraft>) => {
    setDrafts((prev) => {
      const current =
        prev[orgId] ??
        (() => {
          const found = organizations.find((o) => o.id === orgId);
          return found
            ? buildDraft(found)
            : { maxSeats: '30', planTier: 'pilot' as OrgPlanTier, pilotExpiresDate: '', isActive: true };
        })();
      return {
        ...prev,
        [orgId]: { ...current, ...patch },
      };
    });
  };

  const handleQuickExtend = (org: AdminOrganizationRecord, days: number) => {
    const currentDraft = drafts[org.id] ?? buildDraft(org);
    const nextDate = addDaysToDateInput(currentDraft.pilotExpiresDate, days);
    updateDraft(org.id, { pilotExpiresDate: nextDate });
  };

  const handleSaveOrg = async (org: AdminOrganizationRecord) => {
    const draft = drafts[org.id] ?? buildDraft(org);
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
        isActive: draft.isActive,
      });
      const updated = res.data;
      setOrganizations((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setDrafts((prev) => ({ ...prev, [updated.id]: buildDraft(updated) }));
      pushToast({
        tone: 'success',
        title: 'Organização actualizada',
        description: `${updated.name}: plano ${updated.planTier}, ${updated.maxSeats} lugares, ${
          updated.isActive ? 'activa' : 'suspensa'
        }.`,
      });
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

  const summary = useMemo(() => {
    const total = organizations.length;
    const inPilot = organizations.filter((o) => o.planTier === 'pilot').length;
    const expiredPilots = organizations.filter((o) => o.planTier === 'pilot' && o.isPilotExpired).length;
    const expiringSoon = organizations.filter(
      (o) =>
        o.planTier === 'pilot' &&
        !o.isPilotExpired &&
        o.pilotDaysRemaining !== null &&
        o.pilotDaysRemaining <= 7,
    ).length;
    const totalActiveSeats = organizations.reduce((acc, o) => acc + o.activeSeatsCount, 0);
    return { total, inPilot, expiredPilots, expiringSoon, totalActiveSeats };
  }, [organizations]);

  const filteredOrgs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return organizations.filter((org) => {
      if (planFilter === 'pilot' && org.planTier !== 'pilot') return false;
      if (planFilter === 'paid' && org.planTier === 'pilot') return false;
      if (planFilter === 'expired' && !(org.planTier === 'pilot' && org.isPilotExpired)) {
        return false;
      }
      if (!q) return true;
      return (
        org.name.toLowerCase().includes(q) ||
        org.slug.toLowerCase().includes(q) ||
        org.planTier.toLowerCase().includes(q) ||
        org.orgType.toLowerCase().includes(q)
      );
    });
  }, [organizations, searchQuery, planFilter]);

  return (
    <section className="mt-6 space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
            <span>Total de Organizações</span>
            <Building2 className="h-4 w-4 text-[var(--color-text-muted)]" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
            {loading ? '—' : summary.total}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            Empresas, universidades e academias
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
            <span>Em Modo Piloto</span>
            <Clock className="h-4 w-4 text-[var(--color-action-primary)]" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
            {loading ? '—' : summary.inPilot}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            {summary.expiringSoon} a expirar nos próximos 7 dias
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
            <span>Pilotos Expirados</span>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
            {loading ? '—' : summary.expiredPilots}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            Em modo apenas leitura até renovação
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
            <span>Lugares Activos Ocupados</span>
            <Users className="h-4 w-4 text-[var(--color-text-muted)]" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
            {loading ? '—' : summary.totalActiveSeats}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            Membros activos em todas as organizações
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadOrganizations()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-500/30 px-3 font-semibold hover:bg-rose-500/10 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Tentar novamente</span>
          </button>
        </div>
      )}

      {/* Search & Filters + Management Table */}
      <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--color-border-default)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Controlo Manual de Organizações &amp; Pilotos
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              Ajuste lugares (<span className="font-mono">max_seats</span>), plano (<span className="font-mono">plan_tier</span>), prazo do piloto (<span className="font-mono">pilot_expires_at</span>) e estado activo em tempo real.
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
                className="h-9 w-52 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filtrar por plano"
              value={planFilter}
              onChange={(e) =>
                setPlanFilter(e.target.value as 'all' | 'pilot' | 'paid' | 'expired')
              }
              className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
            >
              <option value="all">Todas ({organizations.length})</option>
              <option value="pilot">Em Piloto ({summary.inPilot})</option>
              <option value="expired">Pilotos Expirados ({summary.expiredPilots})</option>
              <option value="paid">Planos Pagos ({summary.total - summary.inPilot})</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <th className="px-4 py-3">Organização</th>
                <th className="px-3 py-3">Plano (plan_tier)</th>
                <th className="px-3 py-3">Lugares (max_seats)</th>
                <th className="px-3 py-3">Expiração Piloto (pilot_expires_at)</th>
                <th className="px-3 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acção</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-default)]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>A carregar organizações...</span>
                    </span>
                  </td>
                </tr>
              ) : filteredOrgs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                    Nenhuma organização encontrada com os filtros actuais.
                  </td>
                </tr>
              ) : (
                filteredOrgs.map((org) => {
                  const draft = drafts[org.id] ?? buildDraft(org);
                  const dirty = isDraftDirty(org, draft);
                  const isSaving = savingOrgId === org.id;
                  const planOptions =
                    draft.planTier === 'enterprise'
                      ? [
                          ...PLAN_TIER_OPTIONS,
                          { value: 'enterprise' as OrgPlanTier, label: 'Enterprise (enterprise)' },
                        ]
                      : PLAN_TIER_OPTIONS;

                  return (
                    <tr
                      key={org.id}
                      className={`align-top transition-colors ${
                        dirty ? 'bg-[var(--color-action-primary)]/[0.04]' : 'hover:bg-[var(--color-bg-subtle)]/40'
                      }`}
                    >
                      {/* Organization Identity */}
                      <td className="px-4 py-3.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--color-text-primary)]">
                              {org.name}
                            </span>
                            {org.planTier === 'pilot' && org.isPilotExpired && (
                              <span className="inline-flex items-center gap-1 rounded border border-rose-500/35 bg-rose-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                <Lock className="h-2.5 w-2.5" />
                                Expirado
                              </span>
                            )}
                            {org.planTier === 'pilot' &&
                              !org.isPilotExpired &&
                              org.pilotDaysRemaining !== null &&
                              org.pilotDaysRemaining <= 7 && (
                                <span className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                  {org.pilotDaysRemaining}d restantes
                                </span>
                              )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
                            <span>{ORG_TYPE_LABELS[org.orgType] ?? org.orgType}</span>
                            <span>·</span>
                            <span>{org.departmentsCount} depts</span>
                            <span>·</span>
                            <span>{org.missionsCount} missões</span>
                          </div>
                          <p className="font-mono text-[10px] text-[var(--color-text-muted)]">
                            {org.slug} · Criada {formatShortDate(org.createdAt)}
                          </p>
                        </div>
                      </td>

                      {/* Plan Tier Selector */}
                      <td className="px-3 py-3.5">
                        <select
                          aria-label={`Plano de ${org.name}`}
                          value={draft.planTier}
                          onChange={(e) =>
                            updateDraft(org.id, { planTier: e.target.value as OrgPlanTier })
                          }
                          className="h-9 w-44 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                        >
                          {planOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Max Seats Numeric Input */}
                      <td className="px-3 py-3.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={1}
                              max={100000}
                              aria-label={`Lugares máximos de ${org.name}`}
                              value={draft.maxSeats}
                              onChange={(e) => updateDraft(org.id, { maxSeats: e.target.value })}
                              className="h-9 w-24 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 font-mono text-xs font-semibold text-[var(--color-text-primary)] tabular-nums focus:border-[var(--color-action-primary)] focus:outline-none"
                            />
                            <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                              ({org.activeSeatsCount} ocup.)
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Pilot Expires At Date Picker + Quick Buttons */}
                      <td className="px-3 py-3.5">
                        <div className="space-y-1.5">
                          <div className="relative flex items-center gap-1.5">
                            <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                            <input
                              type="date"
                              aria-label={`Data de expiração do piloto de ${org.name}`}
                              value={draft.pilotExpiresDate}
                              onChange={(e) =>
                                updateDraft(org.id, { pilotExpiresDate: e.target.value })
                              }
                              className="h-9 w-40 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] pl-8 pr-2 font-mono text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {[15, 30, 60].map((days) => (
                              <button
                                key={days}
                                type="button"
                                onClick={() => handleQuickExtend(org, days)}
                                className="rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer"
                              >
                                +{days} dias
                              </button>
                            ))}
                          </div>
                        </div>
                      </td>

                      {/* Active Toggle */}
                      <td className="px-3 py-3.5">
                        <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={draft.isActive}
                            onChange={(e) => updateDraft(org.id, { isActive: e.target.checked })}
                            className="h-3.5 w-3.5 accent-[var(--color-action-primary)]"
                          />
                          <span
                            className={
                              draft.isActive
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }
                          >
                            {draft.isActive ? 'Activa' : 'Suspensa'}
                          </span>
                        </label>
                      </td>

                      {/* Save Action */}
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={!dirty || isSaving}
                          onClick={() => void handleSaveOrg(org)}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-opacity whitespace-nowrap ${
                            dirty
                              ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)] hover:opacity-95 cursor-pointer'
                              : 'border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[var(--color-text-muted)] opacity-60 cursor-not-allowed'
                          }`}
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : dirty ? (
                            <Save className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          <span>{isSaving ? 'A guardar...' : dirty ? 'Guardar' : 'Guardado'}</span>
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
    </section>
  );
}
