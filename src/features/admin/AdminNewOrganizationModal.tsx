import React, { useEffect, useState } from 'react';
import { Building2, Loader2, Plus, ShieldCheck, X } from 'lucide-react';
import type {
  CreateAdminOrganizationInput,
  OrgPlanTier,
  OrgType,
} from '@/src/types/contracts';

interface AdminNewOrganizationModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: CreateAdminOrganizationInput) => Promise<void>;
}

function defaultPilotExpiryInput(): string {
  const future = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const yyyy = future.getUTCFullYear();
  const mm = String(future.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(future.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function AdminNewOrganizationModal({
  open,
  onClose,
  onSubmit,
}: AdminNewOrganizationModalProps) {
  const [name, setName] = useState('');
  const [orgType, setOrgType] = useState<OrgType>('corporate');
  const [planTier, setPlanTier] = useState<OrgPlanTier>('pilot');
  const [maxSeats, setMaxSeats] = useState('30');
  const [pilotExpiryDate, setPilotExpiryDate] = useState(defaultPilotExpiryInput);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminName, setAdminName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setOrgType('corporate');
      setPlanTier('pilot');
      setMaxSeats('30');
      setPilotExpiryDate(defaultPilotExpiryInput());
      setAdminEmail('');
      setAdminName('');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    const cleanEmail = adminEmail.trim().toLowerCase();
    const parsedSeats = Math.round(Number(maxSeats));

    if (cleanName.length < 2) {
      setError('Indique o nome da organização (mínimo 2 caracteres).');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Indique um endereço de email válido para o primeiro Administrador da Organização.');
      return;
    }
    if (!Number.isFinite(parsedSeats) || parsedSeats < 1 || parsedSeats > 100000) {
      setError('Indique um número de lugares entre 1 e 100.000.');
      return;
    }

    const pilotExpiresAt =
      planTier === 'pilot' && pilotExpiryDate
        ? new Date(`${pilotExpiryDate}T23:59:59.000Z`).toISOString()
        : null;

    setSubmitting(true);
    try {
      await onSubmit({
        name: cleanName,
        orgType,
        planTier,
        maxSeats: parsedSeats,
        pilotExpiresAt,
        adminEmail: cleanEmail,
        adminName: adminName.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível criar a organização. Tente novamente.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-org-modal-title"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-action-primary)]/15 text-[var(--color-action-primary)]">
              <Building2 className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2
                id="new-org-modal-title"
                className="text-sm font-bold text-[var(--color-text-primary)]"
              >
                Nova Organização B2B / Multi-Tenant
              </h2>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Cria o tenant, define o plano inicial e atribui o primeiro Administrador (org_admin).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              Nome da Organização <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Banco Atlântico Academia, Universidade Agostinho Neto..."
              className="mt-1.5 h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                Tipo de Organização (<span className="font-mono">org_type</span>)
              </label>
              <select
                value={orgType}
                onChange={(e) => setOrgType(e.target.value as OrgType)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                <option value="corporate">Empresa / Corporativo (corporate)</option>
                <option value="university">Universidade (university)</option>
                <option value="academy">Centro de Formação / Academia (academy)</option>
              </select>
              <p className="mt-1 text-[10px] text-[var(--color-text-muted)]">
                {orgType === 'university'
                  ? 'Activa automaticamente Códigos de Turma, Vouchers e Auditoria TCC.'
                  : 'Módulos B2B2C começam desactivados (podem ser activados depois).'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                Plano (<span className="font-mono">plan_tier</span>)
              </label>
              <select
                value={planTier}
                onChange={(e) => setPlanTier(e.target.value as OrgPlanTier)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                <option value="pilot">Piloto (pilot)</option>
                <option value="institutional">Institucional (institutional)</option>
                <option value="corporate">Corporativo (corporate)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                Limite de Lugares (<span className="font-mono">max_seats</span>)
              </label>
              <input
                type="number"
                min={1}
                max={100000}
                required
                value={maxSeats}
                onChange={(e) => setMaxSeats(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 font-mono text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                Validade do Piloto (<span className="font-mono">pilot_expires_at</span>)
              </label>
              <input
                type="date"
                value={pilotExpiryDate}
                disabled={planTier !== 'pilot'}
                onChange={(e) => setPilotExpiryDate(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 font-mono text-xs text-[var(--color-text-primary)] disabled:opacity-50 focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <p className="mt-1 text-[10px] text-[var(--color-text-muted)]">
                {planTier === 'pilot'
                  ? 'Predefinido para 30 dias a partir de hoje.'
                  : 'Sem expiração automática em planos pagos.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3.5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--color-action-primary)]" />
              <span>Primeiro Administrador da Organização (org_admin)</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-[var(--color-text-secondary)]">
                  Email do org_admin <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="director@organizacao.ao"
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[var(--color-text-secondary)]">
                  Nome completo (opcional)
                </label>
                <input
                  type="text"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="Ex.: Dra. Joana Kiala"
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
            </div>
            <p className="text-[10px] leading-relaxed text-[var(--color-text-muted)]">
              Se o email já tiver conta na Kudula, será promovido imediatamente a org_admin. Caso contrário, a conta institucional será provisionada automaticamente.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border-default)] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-4 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>Criar Organização</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
