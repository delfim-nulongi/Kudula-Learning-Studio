import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import type {
  EpistemicStatus,
  LibraryDocument,
  StudioSession,
} from '@/src/types/contracts';

interface ExportReportModalProps {
  open: boolean;
  workspaceName: string;
  session: StudioSession;
  linkedDocuments: LibraryDocument[];
  isSavingToLibrary: boolean;
  onClose: () => void;
  onSaveToLibrary: (input: {
    title: string;
    markdownContent: string;
    discipline?: string;
  }) => Promise<void>;
}

const EPISTEMIC_MD_LABEL: Record<EpistemicStatus, string> = {
  direct_source: '[Fonte Directa]',
  ai_interpretation: '[Interpretação IA]',
  inference: '[Inferência]',
  unconfirmed: '[Não Confirmado]',
};

const VALIDATION_MD_LABEL = {
  ai_draft: 'Rascunho IA (aguarda validação humana)',
  user_edited: 'Editado pelo utilizador (não validado)',
  user_validated: 'Validado pelo utilizador',
};

/**
 * SCR-159 — Exportação de Relatório PDF / Markdown + Guardar na Smart Library
 * Compiles real session intelligence modules into structured Markdown and a clean A4
 * printable sheet (`#kudula-printable-report`, triggered via `window.print()`, no `window.open`).
 */
export function ExportReportModal({
  open,
  workspaceName,
  session,
  linkedDocuments,
  isSavingToLibrary,
  onClose,
  onSaveToLibrary,
}: ExportReportModalProps) {
  const intel = session.intelligence;
  const hasAnalysis = Boolean(intel?.analysis);
  const hasSummary = Boolean(intel?.layeredSummary);
  const hasComparison = Boolean(intel?.comparisonMatrix);
  const hasExamples = Boolean(intel?.practicalExamples);
  const hasGraphs = Boolean(intel?.mindMap || intel?.ontologyGraph);

  const [format, setFormat] = useState<'pdf' | 'markdown'>('pdf');
  const [reportTitle, setReportTitle] = useState<string>(
    `Relatório de Estudo — ${workspaceName}`,
  );
  const [includeAnalysis, setIncludeAnalysis] = useState<boolean>(true);
  const [includeSummary, setIncludeSummary] = useState<boolean>(true);
  const [includeComparison, setIncludeComparison] = useState<boolean>(true);
  const [includeExamples, setIncludeExamples] = useState<boolean>(true);
  const [includeGraphs, setIncludeGraphs] = useState<boolean>(true);
  const [includeCitations, setIncludeCitations] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);

  const compiledMarkdown = useMemo(() => {
    const lines: string[] = [];
    const nowLabel = new Date().toLocaleDateString('pt-PT', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    lines.push(`# ${reportTitle.trim() || `Relatório — ${workspaceName}`}`);
    lines.push('');
    lines.push(`- **Workspace:** ${workspaceName}`);
    lines.push(`- **Data de compilação:** ${nowLabel}`);
    lines.push(`- **Fontes vinculadas (${linkedDocuments.length}):** ${
      linkedDocuments.length > 0
        ? linkedDocuments.map((d) => d.title).join('; ')
        : 'Nenhuma fonte vinculada'
    }`);
    lines.push('');

    if (session.overviewSummary) {
      lines.push('## Visão Geral da Sessão');
      lines.push('');
      lines.push(session.overviewSummary);
      lines.push('');
    }

    if (includeAnalysis && intel?.analysis) {
      const a = intel.analysis;
      lines.push(`## 1. Análise e Síntese — ${a.title}`);
      lines.push(`> Estado de validação: **${VALIDATION_MD_LABEL[a.validationStatus]}**`);
      lines.push('');
      lines.push(a.executiveSummary);
      lines.push('');
      for (const sec of a.sections) {
        lines.push(`### ${sec.axisLabel}: ${sec.title} ${EPISTEMIC_MD_LABEL[sec.epistemicStatus]}`);
        lines.push(sec.body);
        if (sec.calloutText) {
          lines.push(`> **${sec.calloutTitle}:** ${sec.calloutText}`);
        }
        lines.push('');
      }
      if (a.convergenceRows.length > 0) {
        lines.push('### Matriz de Convergências e Pontos de Ruptura');
        lines.push(`| Dimensão | ${a.perspectiveALabel} | ${a.perspectiveBLabel} | Síntese | Estado |`);
        lines.push('| --- | --- | --- | --- | --- |');
        for (const r of a.convergenceRows) {
          lines.push(
            `| ${r.dimension} | ${r.perspectiveA.replace(/\|/g, '/')} | ${r.perspectiveB.replace(/\|/g, '/')} | ${r.synthesis.replace(/\|/g, '/')} | ${EPISTEMIC_MD_LABEL[r.epistemicStatus]} |`,
          );
        }
        lines.push('');
      }
    }

    if (includeSummary && intel?.layeredSummary) {
      const s = intel.layeredSummary;
      lines.push(`## 2. Resumo em 3 Níveis — ${s.documentTitle}`);
      lines.push(`> Estado de validação: **${VALIDATION_MD_LABEL[s.validationStatus]}**`);
      lines.push('');
      const levelNames: Array<['one_minute' | 'essential' | 'detailed', string]> = [
        ['one_minute', 'Em 1 minuto'],
        ['essential', 'Essencial'],
        ['detailed', 'Detalhado'],
      ];
      for (const [lvlKey, lvlLabel] of levelNames) {
        const lvl = s.levels[lvlKey];
        if (!lvl) continue;
        lines.push(`### Nível: ${lvlLabel}`);
        lines.push(lvl.headline);
        lines.push('');
        for (const card of lvl.cards) {
          lines.push(
            `- **${card.title}** ${EPISTEMIC_MD_LABEL[card.epistemicStatus]}: ${card.body} *(Ideia-chave: ${card.takeaway})*`,
          );
        }
        lines.push('');
      }
    }

    if (includeComparison && intel?.comparisonMatrix) {
      const m = intel.comparisonMatrix;
      lines.push(`## 3. Matriz Comparativa — ${m.title}`);
      lines.push(`> Estado de validação: **${VALIDATION_MD_LABEL[m.validationStatus]}**`);
      lines.push('');
      const headerCols = m.columns.map((c) => c.label);
      lines.push(`| Dimensão | ${headerCols.join(' | ')} |`);
      lines.push(`| --- | ${headerCols.map(() => '---').join(' | ')} |`);
      for (const row of m.rows) {
        const vals = m.columns.map((col) => {
          const cell = row.cells[col.id];
          return cell
            ? `${cell.text.replace(/\|/g, '/')} ${EPISTEMIC_MD_LABEL[cell.epistemicStatus]}`
            : '—';
        });
        lines.push(`| **${row.dimension}** | ${vals.join(' | ')} |`);
      }
      lines.push('');
    }

    if (includeExamples && intel?.practicalExamples) {
      const ex = intel.practicalExamples;
      lines.push('## 4. Casos Práticos e Analogias Didácticas');
      lines.push(`> Estado de validação: **${VALIDATION_MD_LABEL[ex.validationStatus]}**`);
      lines.push('');
      for (const c of ex.cases) {
        lines.push(
          `### Caso ${c.index}: ${c.title} (${c.locationContext}) ${EPISTEMIC_MD_LABEL[c.epistemicStatus]}`,
        );
        lines.push(`- **Desafio:** ${c.challenge}`);
        lines.push(`- **Aplicação teórica:** ${c.theoryApplication}`);
        if (c.reflectionNote) {
          lines.push(`- **Reflexão do estudante:** ${c.reflectionNote}`);
        }
        lines.push('');
      }
      if (ex.analogies.length > 0) {
        lines.push('### Analogias Didácticas');
        for (const a of ex.analogies) {
          lines.push(`- **${a.title}** (${a.tag}) ${EPISTEMIC_MD_LABEL[a.epistemicStatus]}: ${a.explanation}`);
        }
        lines.push('');
      }
    }

    if (includeGraphs && (intel?.mindMap || intel?.ontologyGraph)) {
      lines.push('## 5. Estrutura Conceptual (Mapa Mental & Ontologia)');
      lines.push('');
      if (intel.mindMap) {
        lines.push(`### Mapa Mental: ${intel.mindMap.rootTitle}`);
        lines.push(`> Estado de validação: **${VALIDATION_MD_LABEL[intel.mindMap.validationStatus]}**`);
        for (const node of intel.mindMap.nodes) {
          const indent = node.parentId ? '  - ' : '- ';
          lines.push(
            `${indent}**${node.label}** ${EPISTEMIC_MD_LABEL[node.epistemicStatus]}: ${node.summary}`,
          );
        }
        lines.push('');
      }
      if (intel.ontologyGraph) {
        lines.push(`### Triplas Ontológicas: ${intel.ontologyGraph.title}`);
        lines.push(
          `> Estado de validação: **${VALIDATION_MD_LABEL[intel.ontologyGraph.validationStatus]}**`,
        );
        const byId = new Map(intel.ontologyGraph.nodes.map((n) => [n.id, n.label]));
        for (const t of intel.ontologyGraph.triples) {
          lines.push(
            `- **${byId.get(t.subjectId) ?? t.subjectId}** — *${t.relationLabel}* → **${byId.get(t.objectId) ?? t.objectId}** ${EPISTEMIC_MD_LABEL[t.epistemicStatus]}: ${t.justification}`,
          );
        }
        lines.push('');
      }
    }

    if (includeCitations && session.citations.length > 0) {
      lines.push('## Apêndice — Citações e Proveniência Verificada');
      lines.push('');
      session.citations.slice(0, 30).forEach((cit, idx) => {
        lines.push(
          `${idx + 1}. **${cit.documentTitle}** (Pág. ${cit.pageNumber}, ${cit.sectionHeading}): "${cit.excerpt.replace(/\s+/g, ' ').trim()}"`,
        );
      });
      lines.push('');
    }

    if (session.artifacts.length > 0) {
      lines.push('## Notas e Artefactos Guardados do Tutor Kudu');
      lines.push('');
      for (const art of session.artifacts.slice(0, 6)) {
        lines.push(`### ${art.title}`);
        lines.push(art.content);
        lines.push('');
      }
    }

    return lines.join('\n');
  }, [
    reportTitle,
    workspaceName,
    linkedDocuments,
    session.overviewSummary,
    session.citations,
    session.artifacts,
    intel,
    includeAnalysis,
    includeSummary,
    includeComparison,
    includeExamples,
    includeGraphs,
    includeCitations,
  ]);

  if (!open) return null;

  const wordCount = compiledMarkdown.trim().split(/\s+/).filter(Boolean).length;

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(compiledMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in some iframe contexts
    }
  };

  const handleDownloadMarkdown = () => {
    const slug = (reportTitle || workspaceName)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const blob = new Blob([compiledMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'kudula-relatorio'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Exportação de Relatório PDF e Markdown"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-default)] px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <Download className="h-4 w-4 text-[var(--color-action-primary)]" />
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                Exportar Relatório de Conhecimento (SCR-159)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              Compile os módulos reais desta sessão em PDF imprimível A4, Markdown estruturado ou
              guarde directamente na sua Smart Library.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de exportação"
            className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Two-column Body: Configuration Left + Live Printable Preview Right */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Configuration Column */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/60 p-5 overflow-y-auto space-y-5">
            {/* Title Input */}
            <div className="space-y-1.5">
              <label
                htmlFor="export-report-title"
                className="block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Título do relatório
              </label>
              <input
                id="export-report-title"
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>

            {/* Format Picker */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[var(--color-text-primary)]">
                Formato de saída
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormat('pdf')}
                  className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    format === 'pdf'
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] ring-1 ring-[var(--color-action-primary)]/20'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/60 hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  <Printer className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <span className="text-xs font-bold text-[var(--color-text-primary)]">
                    PDF Académico (A4)
                  </span>
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    Folha limpa via impressão PDF
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFormat('markdown')}
                  className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    format === 'markdown'
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] ring-1 ring-[var(--color-action-primary)]/20'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/60 hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  <FileCode2 className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <span className="text-xs font-bold text-[var(--color-text-primary)]">
                    Markdown (.md)
                  </span>
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    Obsidian, Notion, GitHub
                  </span>
                </button>
              </div>
            </div>

            {/* Content Checkboxes */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[var(--color-text-primary)]">
                Conteúdo a incluir
              </span>
              <div className="space-y-1.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3">
                {[
                  {
                    id: 'inc-analysis',
                    label: 'Síntese Analítica (SCR-33)',
                    available: hasAnalysis,
                    checked: includeAnalysis,
                    onChange: setIncludeAnalysis,
                  },
                  {
                    id: 'inc-summary',
                    label: 'Resumo em 3 Níveis (SCR-17)',
                    available: hasSummary,
                    checked: includeSummary,
                    onChange: setIncludeSummary,
                  },
                  {
                    id: 'inc-comparison',
                    label: 'Matriz Comparativa (SCR-73)',
                    available: hasComparison,
                    checked: includeComparison,
                    onChange: setIncludeComparison,
                  },
                  {
                    id: 'inc-examples',
                    label: 'Casos Práticos & Analogias (SCR-32)',
                    available: hasExamples,
                    checked: includeExamples,
                    onChange: setIncludeExamples,
                  },
                  {
                    id: 'inc-graphs',
                    label: 'Mapa Mental & Ontologia (SCR-18/156)',
                    available: hasGraphs,
                    checked: includeGraphs,
                    onChange: setIncludeGraphs,
                  },
                  {
                    id: 'inc-citations',
                    label: `Apêndice de Citações (${session.citations.length})`,
                    available: session.citations.length > 0,
                    checked: includeCitations,
                    onChange: setIncludeCitations,
                  },
                ].map((item) => (
                  <label
                    key={item.id}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs ${
                      item.available
                        ? 'text-[var(--color-text-primary)] cursor-pointer hover:bg-[var(--color-bg-subtle)]'
                        : 'text-[var(--color-text-muted)] opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!item.available}
                        checked={item.available && item.checked}
                        onChange={(e) => item.onChange(e.target.checked)}
                        className="rounded border-[var(--color-border-strong)]"
                      />
                      <span>{item.label}</span>
                    </span>
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      {item.available ? 'Pronto' : 'Não gerado'}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Real Compilation Metrics */}
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[var(--color-text-secondary)]">Palavras compiladas</span>
                <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                  {wordCount.toLocaleString('pt-PT')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-text-secondary)]">Fontes vinculadas</span>
                <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                  {linkedDocuments.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-text-secondary)]">Citações verificáveis</span>
                <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                  {session.citations.length}
                </span>
              </div>
            </div>
          </div>

          {/* Right Live Preview Pane (doubles as #kudula-printable-report for A4 print) */}
          <div className="lg:col-span-7 flex flex-col min-h-0 overflow-hidden bg-[var(--color-bg-canvas)]">
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)]">
                <FileText className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                {format === 'pdf' ? 'Pré-visualização A4 Imprimível' : 'Código Markdown (.md)'}
              </span>
              <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                Rótulos epistémicos preservados
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <article
                id="kudula-printable-report"
                className="mx-auto max-w-2xl rounded-xl border border-[var(--color-border-default)] bg-white p-6 sm:p-8 text-slate-900 shadow-xs"
              >
                {format === 'markdown' ? (
                  <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-slate-800">
                    {compiledMarkdown}
                  </pre>
                ) : (
                  <div className="space-y-4">
                    <header className="border-b border-slate-200 pb-4">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-sky-800">
                        Kudula Learning Studio · Relatório de Estudo
                      </p>
                      <h1 className="mt-1 text-xl font-bold text-slate-900">
                        {reportTitle.trim() || `Relatório — ${workspaceName}`}
                      </h1>
                      <p className="mt-1 text-xs text-slate-600">
                        Workspace: {workspaceName} · {linkedDocuments.length} fonte(s) ·{' '}
                        {session.citations.length} citação(ões) registada(s)
                      </p>
                    </header>

                    <div className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800 font-sans">
                      {compiledMarkdown}
                    </div>
                  </div>
                )}
              </article>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-5 py-3.5">
          <Button
            size="sm"
            variant="secondary"
            onClick={handleCopyMarkdown}
            leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          >
            {copied ? 'Markdown copiado' : 'Copiar Markdown'}
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              loading={isSavingToLibrary}
              onClick={() =>
                void onSaveToLibrary({
                  title: reportTitle.trim() || `Relatório — ${workspaceName}`,
                  markdownContent: compiledMarkdown,
                  discipline: linkedDocuments[0]?.discipline || 'Relatórios Kudula',
                })
              }
              leftIcon={<BookMarked className="h-3.5 w-3.5" />}
            >
              Guardar na Smart Library
            </Button>

            {format === 'markdown' ? (
              <Button
                size="sm"
                onClick={handleDownloadMarkdown}
                leftIcon={<Download className="h-3.5 w-3.5" />}
              >
                Descarregar .md
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={handlePrintPdf}
                leftIcon={<Printer className="h-3.5 w-3.5" />}
              >
                Imprimir / Guardar PDF (A4)
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
