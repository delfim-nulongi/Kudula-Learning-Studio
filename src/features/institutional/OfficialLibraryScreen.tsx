import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BookOpen,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Mail,
  MessageCircle,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  buildCommercialMailtoUrl,
  buildCommercialWhatsAppUrl,
  COMMERCIAL_EMAIL,
  formatWhatsAppDisplay,
} from '@/src/config/commercial';
import { getOrgVisualLabels } from '@/src/lib/institutional/orgLabels';
import type {
  ArchiveOfficialManualInput,
  InstitutionalLibraryDocumentRow,
  InstitutionalLibraryResponse,
  PilotLimitsConfig,
  PilotUsageSnapshot,
  UploadOfficialManualInput,
} from '@/src/types/contracts';

interface OfficialLibraryScreenProps {
  data: InstitutionalLibraryResponse | null;
  loading: boolean;
  error: string | null;
  organizationName?: string;
  isPilotPlan?: boolean;
  pilotLimits?: PilotLimitsConfig;
  pilotUsage?: PilotUsageSnapshot | null;
  pilotReadOnly?: boolean;
  canFilterDepartments: boolean;
  selectedDepartmentId: string | null;
  onSelectDepartmentFilter: (deptId: string | null) => void;
  onUploadManual: (input: UploadOfficialManualInput) => Promise<void>;
  onArchiveManual: (docId: string, input?: ArchiveOfficialManualInput) => Promise<void>;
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

function suggestNextVersion(current: string): string {
  const match = current.match(/^v?(\d+)(?:\.(\d+))?/i);
  if (!match) return 'v2.0';
  const major = Number(match[1]);
  const minor = match[2] !== undefined ? Number(match[2]) : null;
  if (minor !== null) {
    return `v${major}.${minor + 1}`;
  }
  return `v${major + 1}.0`;
}

export function OfficialLibraryScreen({
  data,
  loading,
  error,
  organizationName = 'Organização',
  isPilotPlan = false,
  pilotLimits,
  pilotUsage,
  pilotReadOnly = false,
  canFilterDepartments,
  selectedDepartmentId,
  onSelectDepartmentFilter,
  onUploadManual,
  onArchiveManual,
  onRetry,
}: OfficialLibraryScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'official' | 'archived'>('all');

  // + Carregar Manual Oficial Modal state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualDeptId, setManualDeptId] = useState('');
  const [manualVersion, setManualVersion] = useState('v1.0');
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [uploadSubmitting, setUploadSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Arquivar / Substituir Versão Modal state
  const [archiveTarget, setArchiveTarget] = useState<InstitutionalLibraryDocumentRow | null>(null);
  const [replaceWithNew, setReplaceWithNew] = useState(false);
  const [replacementTitle, setReplacementTitle] = useState('');
  const [replacementVersion, setReplacementVersion] = useState('');
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [archiveSubmitting, setArchiveSubmitting] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const labels = getOrgVisualLabels(data?.orgType);

  const filteredDocuments = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.documents.filter((doc) => {
      if (statusFilter === 'official' && !doc.isOfficial) return false;
      if (statusFilter === 'archived' && doc.isOfficial) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.departmentName.toLowerCase().includes(q) ||
        doc.versionLabel.toLowerCase().includes(q) ||
        doc.originalFilename.toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery, statusFilter]);

  const openUploadModal = () => {
    setManualTitle('');
    setManualDeptId(selectedDepartmentId ?? data?.accessibleDepartments[0]?.id ?? '');
    setManualVersion('v1.0');
    setManualFile(null);
    setUploadError(null);
    setUploadModalOpen(true);
  };

  const openArchiveModal = (doc: InstitutionalLibraryDocumentRow) => {
    setArchiveTarget(doc);
    setReplaceWithNew(false);
    setReplacementTitle(doc.title);
    setReplacementVersion(suggestNextVersion(doc.versionLabel));
    setReplacementFile(null);
    setArchiveError(null);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (manualTitle.trim().length < 3) {
      setUploadError('Indique o título do manual oficial (mínimo 3 caracteres).');
      return;
    }
    if (!manualDeptId) {
      setUploadError(`Seleccione o ${labels.unitSingular.toLowerCase()} alvo.`);
      return;
    }
    if (!manualVersion.trim()) {
      setUploadError('Indique a versão do documento (ex.: v1.0, v2.0).');
      return;
    }
    if (manualFile && manualFile.type !== 'application/pdf' && !manualFile.name.toLowerCase().endsWith('.pdf')) {
      setUploadError('Apenas ficheiros PDF (.pdf) são aceites na Biblioteca Oficial.');
      return;
    }
    if (isPilotPlan && pilotLimits && manualFile) {
      const maxBytes = pilotLimits.max_pdf_size_mb * 1024 * 1024;
      if (manualFile.size > maxBytes) {
        setUploadError(
          `No modo piloto, cada PDF oficial pode ter no máximo ${pilotLimits.max_pdf_size_mb} MB. Comprima o ficheiro ou fale com a equipa comercial para aumentar o limite.`,
        );
        return;
      }
    }

    setUploadSubmitting(true);
    try {
      await onUploadManual({
        title: manualTitle.trim(),
        departmentId: manualDeptId,
        versionLabel: manualVersion.trim(),
        file: manualFile,
      });
      setUploadModalOpen(false);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Não foi possível carregar o manual oficial.',
      );
    } finally {
      setUploadSubmitting(false);
    }
  };

  const handleArchiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archiveTarget) return;
    setArchiveError(null);

    if (replaceWithNew) {
      if (replacementTitle.trim().length < 3) {
        setArchiveError('Indique o título da nova versão (mínimo 3 caracteres).');
        return;
      }
      if (!replacementVersion.trim()) {
        setArchiveError('Indique o rótulo da nova versão (ex.: v2.0).');
        return;
      }
      if (
        replacementFile &&
        replacementFile.type !== 'application/pdf' &&
        !replacementFile.name.toLowerCase().endsWith('.pdf')
      ) {
        setArchiveError('Apenas ficheiros PDF (.pdf) são aceites para a nova versão.');
        return;
      }
      if (isPilotPlan && pilotLimits && replacementFile) {
        const maxBytes = pilotLimits.max_pdf_size_mb * 1024 * 1024;
        if (replacementFile.size > maxBytes) {
          setArchiveError(
            `No modo piloto, cada PDF oficial pode ter no máximo ${pilotLimits.max_pdf_size_mb} MB.`,
          );
          return;
        }
      }
    }

    setArchiveSubmitting(true);
    try {
      await onArchiveManual(
        archiveTarget.id,
        replaceWithNew
          ? {
              replacementTitle: replacementTitle.trim(),
              replacementVersionLabel: replacementVersion.trim(),
              replacementFile,
            }
          : undefined,
      );
      setArchiveTarget(null);
    } catch (err) {
      setArchiveError(
        err instanceof Error ? err.message : 'Não foi possível arquivar/substituir a versão.',
      );
    } finally {
      setArchiveSubmitting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-3 gap-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-20 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse"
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
          Não foi possível carregar a Biblioteca Oficial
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

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <section aria-label="Resumo da Biblioteca Oficial" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-secondary)]">
            Manuais Oficiais Activos
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
            {isPilotPlan && pilotLimits
              ? `${pilotUsage?.officialPdfsCount ?? data.counts.official}/${pilotLimits.max_official_pdfs}`
              : data.counts.official}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            {isPilotPlan && pilotLimits
              ? `Limite modo piloto · máx. ${pilotLimits.max_pdf_size_mb} MB por PDF`
              : 'Disponíveis na selecção de + Nova Missão'}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-secondary)]">
            Versões Arquivadas
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
            {data.counts.archived}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            Histórico de avaliações preservado
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-secondary)]">
            Total na Biblioteca
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
            {data.counts.total}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            Isolado por organização e {labels.unitSingular.toLowerCase()}
          </p>
        </div>
      </section>

      {/* Cap 3: Pilot Official PDFs Soft Cap Upgrade Notice */}
      {isPilotPlan && pilotLimits && pilotUsage?.officialPdfsCapReached && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/40 bg-amber-500/[0.08] p-3.5 sm:p-4"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-0.5 text-xs">
              <p className="font-semibold text-[var(--color-text-primary)]">
                Limite de {pilotLimits.max_official_pdfs} PDFs oficiais do modo piloto atingido ({pilotUsage.officialPdfsCount}/{pilotLimits.max_official_pdfs})
              </p>
              <p className="leading-relaxed text-[var(--color-text-secondary)]">
                Pode arquivar ou substituir uma versão existente para libertar espaço, ou falar com a nossa equipa comercial para desbloquear mais capacidade na Biblioteca Oficial.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={buildCommercialMailtoUrl(organizationName)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)]"
              >
                <Mail className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                <span>{COMMERCIAL_EMAIL}</span>
              </a>
              <a
                href={buildCommercialWhatsAppUrl(organizationName)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>WhatsApp ({formatWhatsAppDisplay()})</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Main Library Table */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
        <div className="flex flex-col gap-3 border-b border-[var(--color-border-default)] px-4 py-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Biblioteca Oficial &amp; Controlo de Versões
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                Apenas manuais com estado <strong className="font-semibold text-[var(--color-text-secondary)]">Oficial / Activo</strong> aparecem ao criar novas missões.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!pilotReadOnly) openUploadModal();
              }}
              disabled={pilotReadOnly || data.accessibleDepartments.length === 0}
              title={
                pilotReadOnly
                  ? 'Modo Piloto expirado: novos uploads de PDFs oficiais estão bloqueados até renovação.'
                  : undefined
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>+ {labels.uploadManualCta}</span>
            </button>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Pesquisar manual ou versão..."
                  className="h-9 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>

              {canFilterDepartments && (
                <select
                  aria-label={`Filtrar por ${labels.unitSingular}`}
                  value={selectedDepartmentId ?? ''}
                  onChange={(e) => onSelectDepartmentFilter(e.target.value || null)}
                  className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  <option value="">Todos os {labels.unitPlural.toLowerCase()}</option>
                  {data.accessibleDepartments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div
              role="group"
              aria-label="Filtrar estado do manual"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-bg-subtle)] p-1 self-start sm:self-auto"
            >
              {(
                [
                  { id: 'all', label: `Todos (${data.counts.total})` },
                  { id: 'official', label: `Oficiais (${data.counts.official})` },
                  { id: 'archived', label: `Arquivados (${data.counts.archived})` },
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
        </div>

        {filteredDocuments.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <BookOpen className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
              Nenhum manual encontrado na Biblioteca Oficial
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Carregue um manual oficial em PDF para o disponibilizar nas missões da sua equipa.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <th className="px-4 py-2.5">Título do Manual</th>
                  <th className="px-4 py-2.5">{labels.unitSingular}</th>
                  <th className="px-4 py-2.5">Versão</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5 text-right">Missões Associadas</th>
                  <th className="px-4 py-2.5 text-right">Data de Upload</th>
                  <th className="px-4 py-2.5 text-right">Acções</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-default)] text-xs">
                {filteredDocuments.map((doc) => (
                  <tr
                    key={doc.id}
                    className={`transition-colors hover:bg-[var(--color-bg-subtle)]/40 ${
                      !doc.isOfficial ? 'opacity-75' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <FileText
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            doc.isOfficial
                              ? 'text-[var(--color-action-primary)]'
                              : 'text-[var(--color-text-muted)]'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--color-text-primary)] truncate max-w-[280px]" title={doc.title}>
                            {doc.title}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-muted)] truncate max-w-[280px]">
                            {doc.originalFilename}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)] whitespace-nowrap">
                      {doc.departmentName}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[var(--color-text-primary)] tabular-nums whitespace-nowrap">
                      {doc.versionLabel}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {doc.isOfficial ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Oficial / Activo</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--color-text-muted)]">
                          <Archive className="h-3.5 w-3.5" />
                          <span>Arquivado</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--color-text-primary)] tabular-nums whitespace-nowrap">
                      {doc.associatedMissionsCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums whitespace-nowrap">
                      {formatShortDate(doc.uploadedAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {doc.isOfficial ? (
                        <button
                          type="button"
                          onClick={() => openArchiveModal(doc)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-[11px] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Archive className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                          <span>Arquivar / Substituir versão</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-[var(--color-text-muted)]">
                          Histórico preservado
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal: + Carregar Manual Oficial */}
      {uploadModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-manual-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-5 py-4">
              <div>
                <h2
                  id="upload-manual-modal-title"
                  className="text-sm font-bold text-[var(--color-text-primary)]"
                >
                  + {labels.uploadManualCta}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  O manual será publicado com estado Oficial / Activo e ficará disponível em + Nova Missão.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setUploadModalOpen(false)}
                className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4 p-5">
              {uploadError && (
                <div
                  role="alert"
                  className="space-y-2 rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/8 px-3 py-2.5 text-xs text-[var(--color-status-error)]"
                >
                  <p>{uploadError}</p>
                  {isPilotPlan && /piloto|limite|comercial|mb/i.test(uploadError) && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={buildCommercialMailtoUrl(organizationName)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 text-[11px] font-semibold text-[var(--color-text-primary)]"
                      >
                        <Mail className="h-3 w-3 text-[var(--color-action-primary)]" />
                        <span>{COMMERCIAL_EMAIL}</span>
                      </a>
                      <a
                        href={buildCommercialWhatsAppUrl(organizationName)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3 w-3" />
                        <span>Falar no WhatsApp</span>
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="lib-manual-title"
                  className="block text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  Título do Manual
                </label>
                <input
                  id="lib-manual-title"
                  type="text"
                  required
                  minLength={3}
                  maxLength={180}
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Ex.: Manual de Procedimentos de Logística e Stock"
                  className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="lib-manual-dept"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    {labels.unitSingular} alvo
                  </label>
                  <select
                    id="lib-manual-dept"
                    required
                    value={manualDeptId}
                    disabled={!canFilterDepartments}
                    onChange={(e) => setManualDeptId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-sm text-[var(--color-text-primary)] disabled:opacity-70 focus:border-[var(--color-action-primary)] focus:outline-none"
                  >
                    {data.accessibleDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="lib-manual-version"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Versão (version_label)
                  </label>
                  <input
                    id="lib-manual-version"
                    type="text"
                    required
                    maxLength={32}
                    value={manualVersion}
                    onChange={(e) => setManualVersion(e.target.value)}
                    placeholder="Ex.: v1.0, v2.0"
                    className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 font-mono text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="lib-manual-file"
                  className="block text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  Ficheiro PDF Oficial (opcional no registo rápido)
                </label>
                <label
                  htmlFor="lib-manual-file"
                  className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3.5 py-3 text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] cursor-pointer transition-colors"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <FileUp className="h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
                    <span className="truncate">
                      {manualFile ? manualFile.name : 'Seleccionar ficheiro .PDF'}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--color-text-muted)] shrink-0">
                    {manualFile
                      ? `${(manualFile.size / (1024 * 1024)).toFixed(2)} MB`
                      : isPilotPlan && pilotLimits
                        ? `PDF · máx. ${pilotLimits.max_pdf_size_mb} MB`
                        : 'PDF'}
                  </span>
                  <input
                    id="lib-manual-file"
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => setManualFile(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={uploadSubmitting}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {uploadSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Publicar Manual Oficial</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Arquivar / Substituir versão */}
      {archiveTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="archive-manual-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-5 py-4">
              <div>
                <h2
                  id="archive-manual-modal-title"
                  className="text-sm font-bold text-[var(--color-text-primary)]"
                >
                  Arquivar / Substituir versão
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  {archiveTarget.title} ({archiveTarget.versionLabel}) · {archiveTarget.departmentName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setArchiveTarget(null)}
                className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleArchiveSubmit} className="space-y-4 p-5">
              {archiveError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/8 px-3 py-2 text-xs text-[var(--color-status-error)]"
                >
                  {archiveError}
                </div>
              )}

              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                Ao arquivar esta versão, ela deixará imediatamente de aparecer no selector de PDF
                Oficial de <strong>+ Nova Missão</strong>. Todas as{' '}
                <strong className="font-mono tabular-nums">
                  {archiveTarget.associatedMissionsCount}
                </strong>{' '}
                missões e avaliações históricas ligadas a este documento permanecem intactas.
              </p>

              <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--color-text-primary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={replaceWithNew}
                  onChange={(e) => setReplaceWithNew(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--color-border-strong)] accent-[var(--color-action-primary)]"
                />
                <span>Publicar simultaneamente uma nova versão substituta (Oficial / Activo)</span>
              </label>

              {replaceWithNew && (
                <div className="space-y-3 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 p-3.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1 sm:col-span-2">
                      <label
                        htmlFor="lib-replace-title"
                        className="block text-xs font-semibold text-[var(--color-text-primary)]"
                      >
                        Título da nova versão
                      </label>
                      <input
                        id="lib-replace-title"
                        type="text"
                        required
                        minLength={3}
                        maxLength={180}
                        value={replacementTitle}
                        onChange={(e) => setReplacementTitle(e.target.value)}
                        className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="lib-replace-version"
                        className="block text-xs font-semibold text-[var(--color-text-primary)]"
                      >
                        Nova versão
                      </label>
                      <input
                        id="lib-replace-version"
                        type="text"
                        required
                        maxLength={32}
                        value={replacementVersion}
                        onChange={(e) => setReplacementVersion(e.target.value)}
                        placeholder="v2.0"
                        className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 font-mono text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <label
                    htmlFor="lib-replace-file"
                    className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-secondary)] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <FileUp className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                      <span className="truncate">
                        {replacementFile ? replacementFile.name : 'Anexar novo PDF (opcional)'}
                      </span>
                    </span>
                    <input
                      id="lib-replace-file"
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={(e) => setReplacementFile(e.target.files?.[0] ?? null)}
                      className="sr-only"
                    />
                  </label>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setArchiveTarget(null)}
                  className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={archiveSubmitting}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {archiveSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {replaceWithNew ? 'Arquivar e Publicar Nova Versão' : 'Confirmar Arquivamento'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
