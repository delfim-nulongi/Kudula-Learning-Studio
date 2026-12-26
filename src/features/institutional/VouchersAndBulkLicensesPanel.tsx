import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Plus,
  Upload,
} from 'lucide-react';
import {
  downloadVouchersCsv,
  formatReportShortDate,
} from '@/src/lib/institutional/reportExport';
import type {
  BulkCsvActivateInput,
  BulkCsvActivateResponse,
  CreateVouchersInput,
  InstitutionalDepartmentSummary,
  InstitutionalVouchersListResponse,
  PlanTier,
  VoucherDurationDays,
} from '@/src/types/contracts';

interface VouchersAndBulkLicensesPanelProps {
  organizationName: string;
  unitSingular: string;
  departments: InstitutionalDepartmentSummary[];
  data: InstitutionalVouchersListResponse | null;
  loading: boolean;
  error: string | null;
  onCreateVouchers: (input: CreateVouchersInput) => Promise<void>;
  onBulkActivateCsv: (input: BulkCsvActivateInput) => Promise<BulkCsvActivateResponse>;
  onRetry: () => void;
}

const PLAN_LABELS: Record<PlanTier, string> = {
  free: 'Grátis',
  exam_mode: 'Passe Modo Exame (7 dias)',
  academic: 'Plano 1 — Académico (Base)',
  pro: 'Plano 2 — Pro (Avançado)',
  premium: 'Plano 3 — Premium (Profissional)',
};

function defaultExpiryDateInput(daysAhead = 90): string {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function VouchersAndBulkLicensesPanel({
  organizationName,
  unitSingular,
  departments,
  data,
  loading,
  error,
  onCreateVouchers,
  onBulkActivateCsv,
  onRetry,
}: VouchersAndBulkLicensesPanelProps) {
  // Voucher generator state
  const [voucherMode, setVoucherMode] = useState<'group' | 'individual'>('group');
  const [voucherDeptId, setVoucherDeptId] = useState<string>(departments[0]?.id ?? '');
  const [voucherPlanTier, setVoucherPlanTier] = useState<'exam_mode' | 'academic' | 'pro' | 'premium'>('academic');
  const [voucherDuration, setVoucherDuration] = useState<VoucherDurationDays>(90);
  const [voucherMaxUses, setVoucherMaxUses] = useState<number>(30);
  const [voucherQty, setVoucherQty] = useState<number>(10);
  const [voucherPrefix, setVoucherPrefix] = useState<string>('UAN');
  const [voucherCustomCode, setVoucherCustomCode] = useState<string>('');
  const [voucherExpiresAt, setVoucherExpiresAt] = useState<string>(() => defaultExpiryDateInput(120));
  const [creatingVouchers, setCreatingVouchers] = useState(false);
  const [voucherFormError, setVoucherFormError] = useState<string | null>(null);
  const [voucherSuccessMsg, setVoucherSuccessMsg] = useState<string | null>(null);

  // CSV bulk activation state
  const [csvText, setCsvText] = useState('');
  const [csvFilename, setCsvFilename] = useState<string | null>(null);
  const [csvPlanTier, setCsvPlanTier] = useState<'exam_mode' | 'academic' | 'pro' | 'premium'>('academic');
  const [csvDuration, setCsvDuration] = useState<30 | 90 | 180>(90);
  const [csvDefaultDeptId, setCsvDefaultDeptId] = useState<string>(departments[0]?.id ?? '');
  const [csvSubmitting, setCsvSubmitting] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [csvResult, setCsvResult] = useState<BulkCsvActivateResponse | null>(null);

  // Copy feedback
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const canManage = data?.canManageVouchers ?? false;
  const canBulkImport = data?.canBulkImportCsv ?? false;

  const vouchers = useMemo(() => data?.vouchers ?? [], [data]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Clipboard blocked in restricted iframe fallback
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    }
  };

  const handleCreateVouchers = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoucherFormError(null);
    setVoucherSuccessMsg(null);
    setCreatingVouchers(true);
    try {
      const expiresIso = new Date(`${voucherExpiresAt}T23:59:59.000Z`).toISOString();
      await onCreateVouchers({
        mode: voucherMode,
        departmentId: voucherDeptId || null,
        planTier: voucherPlanTier,
        durationDays: voucherDuration,
        maxUses: voucherMode === 'group' ? voucherMaxUses : 1,
        quantity: voucherMode === 'individual' ? voucherQty : 1,
        codePrefix: voucherPrefix.trim() || 'UAN',
        customCode:
          voucherMode === 'group' && voucherCustomCode.trim()
            ? voucherCustomCode.trim()
            : undefined,
        expiresAt: expiresIso,
      });
      setVoucherCustomCode('');
      setVoucherSuccessMsg(
        voucherMode === 'group'
          ? 'Voucher de turma criado com sucesso (pré-pago, sem renovação automática).'
          : `${voucherQty} vouchers individuais criados com sucesso.`,
      );
    } catch (err) {
      setVoucherFormError(
        err instanceof Error ? err.message : 'Não foi possível gerar os vouchers institucionais.',
      );
    } finally {
      setCreatingVouchers(false);
    }
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFilename(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleBulkCsvSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCsvError(null);
    setCsvResult(null);
    if (!csvText.trim()) {
      setCsvError('Carregue um ficheiro .csv ou cole os registos no formato: email,nome,department_code');
      return;
    }
    setCsvSubmitting(true);
    try {
      const res = await onBulkActivateCsv({
        csvContent: csvText,
        planTier: csvPlanTier,
        durationDays: csvDuration,
        defaultDepartmentId: csvDefaultDeptId || null,
      });
      setCsvResult(res);
    } catch (err) {
      setCsvError(
        err instanceof Error ? err.message : 'Falha ao processar a activação em lote por CSV.',
      );
    } finally {
      setCsvSubmitting(false);
    }
  };

  const handleExportVouchers = () => {
    if (vouchers.length === 0) return;
    downloadVouchersCsv(organizationName, vouchers);
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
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
          Não foi possível carregar Licenças em Lote &amp; Vouchers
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

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-secondary)]">Vouchers Activos</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--color-text-primary)] tabular-nums">
            {data?.summary.activeVouchers ?? 0}{' '}
            <span className="text-xs font-normal text-[var(--color-text-muted)]">
              / {data?.summary.totalVouchers ?? 0}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-secondary)]">
            Resgates Efectuados
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--color-text-primary)] tabular-nums">
            {data?.summary.totalRedemptions ?? 0}{' '}
            <span className="text-xs font-normal text-[var(--color-text-muted)]">
              / {data?.summary.totalCapacity ?? 0} usos
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-secondary)]">
            Regime de Facturação
          </p>
          <p className="mt-1.5 text-sm font-bold text-[var(--color-text-primary)]">
            Pré-Pago Institucional (Sem Dívida)
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            auto_renew = false · reversão automática para Free
          </p>
        </div>
      </section>

      {/* Two-Column Creation Workspace: CSV Bulk Import + Voucher Generator */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 1. CSV Bulk Prepaid Activation */}
        <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
                <FileSpreadsheet className="h-4 w-4 text-[var(--color-action-primary)]" />
                <span>Activação por Lote (CSV)</span>
              </h3>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                Importe um ficheiro <code className="font-mono">.csv</code> com colunas{' '}
                <code className="font-mono">email,nome,department_code</code> para pré-activar
                licenças de 30, 90 ou 180 dias.
              </p>
            </div>
          </div>

          {!canBulkImport ? (
            <p className="mt-4 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 p-3 text-xs text-[var(--color-text-secondary)]">
              A activação em lote por CSV está disponível exclusivamente para o administrador da
              instituição (Reitoria / Direcção).
            </p>
          ) : (
            <form onSubmit={handleBulkCsvSubmit} className="mt-4 space-y-3.5">
              {csvError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/8 px-3 py-2 text-xs text-[var(--color-status-error)]"
                >
                  {csvError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="csv-plan-tier"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Plano Pré-Pago
                  </label>
                  <select
                    id="csv-plan-tier"
                    value={csvPlanTier}
                    onChange={(e) =>
                      setCsvPlanTier(
                        e.target.value as 'exam_mode' | 'academic' | 'pro' | 'premium',
                      )
                    }
                    className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    <option value="academic">{PLAN_LABELS.academic}</option>
                    <option value="pro">{PLAN_LABELS.pro}</option>
                    <option value="premium">{PLAN_LABELS.premium}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="csv-duration"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Duração (Pré-Pago)
                  </label>
                  <select
                    id="csv-duration"
                    value={csvDuration}
                    onChange={(e) => setCsvDuration(Number(e.target.value) as 30 | 90 | 180)}
                    className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    <option value={30}>30 dias (1 mês)</option>
                    <option value={90}>90 dias (Trimestre)</option>
                    <option value={180}>180 dias (Semestre)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="csv-default-dept"
                  className="block text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  {unitSingular} padrão (quando <code className="font-mono">department_code</code>{' '}
                  estiver vazio)
                </label>
                <select
                  id="csv-default-dept"
                  value={csvDefaultDeptId}
                  onChange={(e) => setCsvDefaultDeptId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  <option value="">Usar apenas código indicado no CSV</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} {d.joinCode ? `(${d.joinCode})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer">
                  <Upload className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                  <span>{csvFilename ? `Ficheiro: ${csvFilename}` : 'Carregar ficheiro .CSV'}</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvFileChange}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const sampleCode = departments[0]?.joinCode || 'UAN-FIN-2027';
                    setCsvText(
                      `email,nome,department_code\njoana.silva@estudante.uan.ao,Joana Silva,${sampleCode}\nmateus.bento@estudante.uan.ao,Mateus Bento,${sampleCode}`,
                    );
                    setCsvFilename('exemplo-turma.csv');
                  }}
                  className="text-[11px] font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
                >
                  Preencher exemplo CSV
                </button>
              </div>

              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'email,nome,department_code\naluno1@uan.ao,Maria Fernandes,UAN-FIN-2027'}
                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-2.5 font-mono text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />

              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  Sem cobrança recorrente · reverte para Free no fim.
                </span>
                <button
                  type="submit"
                  disabled={csvSubmitting}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {csvSubmitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Activar Licenças em Lote</span>
                </button>
              </div>
            </form>
          )}

          {csvResult && (
            <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-3 text-xs">
              <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                Lote processado: {csvResult.activatedCount} activado(s) · {csvResult.skippedCount}{' '}
                ignorado(s) ({csvResult.durationDays} dias, pré-pago sem renovação).
              </p>
              <div className="mt-2 max-h-36 overflow-y-auto divide-y divide-[var(--color-border-default)]">
                {csvResult.results.map((r) => (
                  <div
                    key={`${r.rowNumber}-${r.email}`}
                    className="flex items-center justify-between gap-2 py-1 text-[11px]"
                  >
                    <span className="truncate text-[var(--color-text-primary)]">
                      {r.name} ({r.email})
                    </span>
                    <span
                      className={`shrink-0 font-medium ${
                        r.status === 'activated'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {r.status === 'activated'
                        ? `Activo até ${formatReportShortDate(r.planExpiresAt)}`
                        : r.reason}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 2. Institutional Voucher Generator */}
        <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
              <KeyRound className="h-4 w-4 text-[var(--color-action-primary)]" />
              <span>Gerador de Vouchers Institucionais</span>
            </h3>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Crie códigos individuais (uso único) ou um código de grupo (com limite de utilizações)
              para distribuição imediata aos estudantes.
            </p>
          </div>

          {!canManage ? (
            <p className="mt-4 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 p-3 text-xs text-[var(--color-text-secondary)]">
              Pode consultar e exportar os vouchers do seu curso abaixo. A emissão de novos vouchers
              está reservada à administração da instituição.
            </p>
          ) : (
            <form onSubmit={handleCreateVouchers} className="mt-4 space-y-3.5">
              {voucherFormError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/8 px-3 py-2 text-xs text-[var(--color-status-error)]"
                >
                  {voucherFormError}
                </div>
              )}
              {voucherSuccessMsg && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  {voucherSuccessMsg}
                </div>
              )}

              {/* Mode toggle */}
              <div
                role="group"
                aria-label="Tipo de voucher"
                className="inline-flex rounded-lg bg-[var(--color-bg-subtle)] p-1"
              >
                {(
                  [
                    { id: 'group', label: 'Código de Grupo (N usos)' },
                    { id: 'individual', label: 'Códigos Individuais (1 uso cada)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVoucherMode(opt.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      voucherMode === opt.id
                        ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-xs'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="voucher-plan"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Plano
                  </label>
                  <select
                    id="voucher-plan"
                    value={voucherPlanTier}
                    onChange={(e) => {
                      const next = e.target.value as 'exam_mode' | 'academic' | 'pro' | 'premium';
                      setVoucherPlanTier(next);
                      if (next === 'exam_mode') setVoucherDuration(7);
                    }}
                    className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    <option value="academic">{PLAN_LABELS.academic}</option>
                    <option value="pro">{PLAN_LABELS.pro}</option>
                    <option value="premium">{PLAN_LABELS.premium}</option>
                    <option value="exam_mode">{PLAN_LABELS.exam_mode}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="voucher-duration"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Duração da Licença
                  </label>
                  <select
                    id="voucher-duration"
                    value={voucherDuration}
                    onChange={(e) =>
                      setVoucherDuration(Number(e.target.value) as VoucherDurationDays)
                    }
                    className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    <option value={7}>7 dias (Modo Exame)</option>
                    <option value={30}>30 dias</option>
                    <option value={90}>90 dias</option>
                    <option value={180}>180 dias</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="voucher-dept"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    {unitSingular} associado (opcional)
                  </label>
                  <select
                    id="voucher-dept"
                    value={voucherDeptId}
                    onChange={(e) => setVoucherDeptId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    <option value="">Toda a Instituição</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="voucher-expires"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Válido para resgate até
                  </label>
                  <input
                    id="voucher-expires"
                    type="date"
                    required
                    value={voucherExpiresAt}
                    onChange={(e) => setVoucherExpiresAt(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>
              </div>

              {voucherMode === 'group' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="voucher-max-uses"
                      className="block text-xs font-semibold text-[var(--color-text-primary)]"
                    >
                      Máximo de utilizações (<code className="font-mono">max_uses</code>)
                    </label>
                    <input
                      id="voucher-max-uses"
                      type="number"
                      min={1}
                      max={2000}
                      required
                      value={voucherMaxUses}
                      onChange={(e) => setVoucherMaxUses(Math.max(1, Number(e.target.value) || 1))}
                      className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 font-mono text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="voucher-custom-code"
                      className="block text-xs font-semibold text-[var(--color-text-primary)]"
                    >
                      Código personalizado (opcional)
                    </label>
                    <input
                      id="voucher-custom-code"
                      type="text"
                      maxLength={36}
                      value={voucherCustomCode}
                      onChange={(e) => setVoucherCustomCode(e.target.value.toUpperCase())}
                      placeholder="Ex.: UAN-FIN-2027-TURMA"
                      className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 font-mono text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="voucher-qty"
                      className="block text-xs font-semibold text-[var(--color-text-primary)]"
                    >
                      Quantidade de códigos únicos (1–100)
                    </label>
                    <input
                      id="voucher-qty"
                      type="number"
                      min={1}
                      max={100}
                      required
                      value={voucherQty}
                      onChange={(e) =>
                        setVoucherQty(Math.max(1, Math.min(100, Number(e.target.value) || 1)))
                      }
                      className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 font-mono text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="voucher-prefix"
                      className="block text-xs font-semibold text-[var(--color-text-primary)]"
                    >
                      Prefixo do lote
                    </label>
                    <input
                      id="voucher-prefix"
                      type="text"
                      maxLength={12}
                      value={voucherPrefix}
                      onChange={(e) => setVoucherPrefix(e.target.value.toUpperCase())}
                      placeholder="UAN"
                      className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 font-mono text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={creatingVouchers}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {creatingVouchers ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {voucherMode === 'group' ? 'Gerar Voucher de Grupo' : `Gerar ${voucherQty} Vouchers`}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      {/* Vouchers Ledger Table + Export CSV */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-default)] px-4 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Vouchers Emitidos ({vouchers.length})
            </h3>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              Os estudantes podem resgatar qualquer código activo no seu Perfil ou Painel Inicial.
            </p>
          </div>
          <button
            type="button"
            disabled={vouchers.length === 0}
            onClick={handleExportVouchers}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span>Exportar Vouchers CSV</span>
          </button>
        </div>

        {vouchers.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
            Ainda não foram emitidos vouchers institucionais para esta organização.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <th className="px-4 py-2.5">Código</th>
                  <th className="px-4 py-2.5">{unitSingular}</th>
                  <th className="px-4 py-2.5">Plano Pré-Pago</th>
                  <th className="px-4 py-2.5 text-right">Duração</th>
                  <th className="px-4 py-2.5 text-right">Usos</th>
                  <th className="px-4 py-2.5 text-right">Validade</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5 text-right">Copiar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-default)] text-xs">
                {vouchers.map((v) => {
                  const exhausted = v.remainingUses <= 0;
                  const statusText = !v.isActive
                    ? 'Desactivado'
                    : v.isExpired
                      ? 'Expirado'
                      : exhausted
                        ? 'Esgotado'
                        : 'Activo';
                  const statusColor =
                    statusText === 'Activo'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400';

                  return (
                    <tr
                      key={v.id}
                      className="transition-colors hover:bg-[var(--color-bg-subtle)]/40"
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                        {v.code}
                      </td>
                      <td className="px-4 py-3 text-[var(--color-text-secondary)] whitespace-nowrap">
                        {v.departmentName ?? 'Toda a Instituição'}
                      </td>
                      <td className="px-4 py-3 text-[var(--color-text-primary)] whitespace-nowrap">
                        {PLAN_LABELS[v.planTier] ?? v.planTier}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--color-text-secondary)] whitespace-nowrap">
                        {v.durationDays} dias
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--color-text-primary)] whitespace-nowrap">
                        {v.usedCount} / {v.maxUses}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] tabular-nums text-[var(--color-text-muted)] whitespace-nowrap">
                        {formatReportShortDate(v.expiresAt)}
                      </td>
                      <td className={`px-4 py-3 font-medium whitespace-nowrap ${statusColor}`}>
                        {statusText}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(v.code)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                        >
                          {copiedCode === v.code ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Copiar</span>
                            </>
                          )}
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
    </div>
  );
}
