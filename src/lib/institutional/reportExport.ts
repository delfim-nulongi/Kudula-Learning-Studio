/**
 * Kudula Learning Studio — Institutional Report Export Utilities (Phase 3)
 *
 * - Excel-compatible CSV export with UTF-8 BOM (`\uFEFF`) and CSV formula-injection neutralization.
 * - Clean A4 Print / Executive PDF view trigger (uses native `window.print()` scoped via `@media print`
 *   on `#kudula-institutional-executive-report`, avoiding `window.open` / `document.write`).
 */
import type {
  HeatmapPeriodFilter,
  InstitutionalHeatmapResponse,
  ReadinessStatus,
} from '@/src/types/contracts';
import { getMissionStatusLabel } from './orgLabels';

const FORMULA_INJECTION_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CSV Injection) and escapes RFC-4180 delimiters.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = FORMULA_INJECTION_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function formatReportDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Sem acesso';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Sem acesso';
  return d.toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatReportShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function getPeriodLabel(period: HeatmapPeriodFilter): string {
  switch (period) {
    case '30d':
      return 'Últimos 30 dias';
    case '90d':
      return 'Últimos 90 dias';
    default:
      return 'Todo o histórico';
  }
}

export function formatBinaryReadiness(readiness: ReadinessStatus): string {
  return readiness === 'apto' ? 'Apto' : 'Não Apto';
}

function sanitizeFilenameSlug(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'organizacao'
  );
}

/**
 * Builds an Excel-compatible UTF-8 (with BOM) CSV string using semicolon (`;`) delimiter
 * standard in Portuguese/Angolan Excel locales, with all requested columns.
 */
export function buildInstitutionalReportCsv(data: InstitutionalHeatmapResponse): string {
  const headers = [
    'Nome',
    'Departamento',
    'Supervisor',
    'Missão',
    'Estado',
    'Melhor Nota',
    'Tentativas',
    'Prontidão (Apto / Não Apto)',
    'Último Acesso',
  ];

  const delimiter = ';';
  const lines: string[] = [headers.map((h) => escapeCsvCell(h)).join(delimiter)];

  for (const row of data.exportRows) {
    const scoreDisplay = row.attempts > 0 ? `${row.bestScore}%` : '—';
    const cells = [
      row.memberName,
      row.departmentName,
      row.supervisorName,
      row.missionTitle,
      getMissionStatusLabel(row.status),
      scoreDisplay,
      row.attempts,
      formatBinaryReadiness(row.readiness),
      formatReportDateTime(row.lastAccessAt),
    ];
    lines.push(cells.map((c) => escapeCsvCell(c)).join(delimiter));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * Triggers browser download of the Excel-compatible UTF-8 CSV file.
 */
export function downloadInstitutionalReportCsv(data: InstitutionalHeatmapResponse): string {
  const csvContent = buildInstitutionalReportCsv(data);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const orgSlug = sanitizeFilenameSlug(data.organizationName);
  const scopeSlug = data.filters.departmentName
    ? `-${sanitizeFilenameSlug(data.filters.departmentName)}`
    : '';
  const filename = `kudula-relatorio-${orgSlug}${scopeSlug}-${dateStamp}.csv`;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}

/**
 * Opens the browser print / Save as PDF dialog targeting `#kudula-institutional-executive-report`.
 * Temporarily sets document.title so the suggested PDF filename is clean and branded.
 */
export function triggerExecutiveReportPrint(data: InstitutionalHeatmapResponse): void {
  const previousTitle = document.title;
  const dateStamp = new Date().toISOString().slice(0, 10);
  const scopeLabel = data.filters.departmentName ? ` - ${data.filters.departmentName}` : '';
  document.title = `Relatorio Executivo - ${data.organizationName}${scopeLabel} (${dateStamp})`;

  const restoreTitle = () => {
    document.title = previousTitle;
    window.removeEventListener('afterprint', restoreTitle);
  };
  window.addEventListener('afterprint', restoreTitle);

  window.requestAnimationFrame(() => {
    window.print();
    window.setTimeout(restoreTitle, 3000);
  });
}

const VOUCHER_PLAN_LABELS: Record<string, string> = {
  exam_mode: 'Passe Modo Exame',
  academic: 'Plano Académico (Base)',
  pro: 'Plano Pro (Avançado)',
  premium: 'Plano Premium (Profissional)',
  free: 'Grátis',
};

/**
 * Builds an Excel-compatible UTF-8 (with BOM) CSV string for institutional license vouchers.
 */
export function buildVouchersCsv(
  organizationName: string,
  vouchers: Array<{
    code: string;
    departmentName: string | null;
    planTier: string;
    durationDays: number;
    usedCount: number;
    maxUses: number;
    expiresAt: string;
    isActive: boolean;
    isExpired: boolean;
  }>,
): string {
  const headers = [
    'Instituição',
    'Código Voucher',
    'Curso / Turma',
    'Plano Pré-Pago',
    'Duração (Dias)',
    'Usos',
    'Limite de Usos',
    'Validade',
    'Estado',
  ];

  const delimiter = ';';
  const lines: string[] = [headers.map((h) => escapeCsvCell(h)).join(delimiter)];

  for (const v of vouchers) {
    const statusLabel = !v.isActive
      ? 'Desactivado'
      : v.isExpired
        ? 'Expirado'
        : v.usedCount >= v.maxUses
          ? 'Esgotado'
          : 'Activo';
    const cells = [
      organizationName,
      v.code,
      v.departmentName ?? 'Toda a Instituição',
      VOUCHER_PLAN_LABELS[v.planTier] ?? v.planTier,
      v.durationDays,
      v.usedCount,
      v.maxUses,
      formatReportShortDate(v.expiresAt),
      statusLabel,
    ];
    lines.push(cells.map((c) => escapeCsvCell(c)).join(delimiter));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadVouchersCsv(
  organizationName: string,
  vouchers: Array<{
    code: string;
    departmentName: string | null;
    planTier: string;
    durationDays: number;
    usedCount: number;
    maxUses: number;
    expiresAt: string;
    isActive: boolean;
    isExpired: boolean;
  }>,
): string {
  const csvContent = buildVouchersCsv(organizationName, vouchers);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const orgSlug = sanitizeFilenameSlug(organizationName);
  const filename = `kudula-vouchers-${orgSlug}-${dateStamp}.csv`;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}

