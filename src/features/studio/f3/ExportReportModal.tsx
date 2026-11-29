import React, { useEffect, useMemo, useState } from 'react';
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
import { formatDate, formatNumber, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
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
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const epistemicMdLabel = useMemo<Record<EpistemicStatus, string>>(
    () => ({
      direct_source: L({
        pt: '[Fonte Directa]',
        ptPT: '[Fonte Direta]',
        en: '[Direct Source]',
        fr: '[Source directe]',
      }),
      ai_interpretation: L({
        pt: '[Interpretação IA]',
        en: '[AI Interpretation]',
        fr: '[Interprétation IA]',
      }),
      inference: L({ pt: '[Inferência]', en: '[Inference]', fr: '[Inférence]' }),
      unconfirmed: L({ pt: '[Não Confirmado]', en: '[Unconfirmed]', fr: '[Non confirmé]' }),
    }),
    [locale],
  );

  const validationMdLabel = useMemo(
    () => ({
      ai_draft: L({
        pt: 'Rascunho IA (aguarda validação humana)',
        en: 'AI Draft (awaiting human validation)',
        fr: 'Brouillon IA (en attente de validation humaine)',
      }),
      user_edited: L({
        pt: 'Editado pelo utilizador (não validado)',
        en: 'User-edited (not yet validated)',
        fr: 'Modifié par l’utilisateur (non validé)',
      }),
      user_validated: L({
        pt: 'Validado pelo utilizador',
        en: 'Validated by user',
        fr: 'Validé par l’utilisateur',
      }),
    }),
    [locale],
  );

  const defaultReportTitle = useMemo(
    () =>
      L({
        pt: `Relatório de Estudo — ${workspaceName}`,
        en: `Study Report — ${workspaceName}`,
        fr: `Rapport d’étude — ${workspaceName}`,
      }),
    [locale, workspaceName],
  );

  const intel = session.intelligence;
  const hasAnalysis = Boolean(intel?.analysis);
  const hasSummary = Boolean(intel?.layeredSummary);
  const hasComparison = Boolean(intel?.comparisonMatrix);
  const hasExamples = Boolean(intel?.practicalExamples);
  const hasGraphs = Boolean(intel?.mindMap || intel?.ontologyGraph);

  const [format, setFormat] = useState<'pdf' | 'markdown'>('pdf');
  const [reportTitle, setReportTitle] = useState<string>(defaultReportTitle);
  const [titleEdited, setTitleEdited] = useState<boolean>(false);
  const [includeAnalysis, setIncludeAnalysis] = useState<boolean>(true);
  const [includeSummary, setIncludeSummary] = useState<boolean>(true);
  const [includeComparison, setIncludeComparison] = useState<boolean>(true);
  const [includeExamples, setIncludeExamples] = useState<boolean>(true);
  const [includeGraphs, setIncludeGraphs] = useState<boolean>(true);
  const [includeCitations, setIncludeCitations] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (!titleEdited) {
      setReportTitle(defaultReportTitle);
    }
  }, [defaultReportTitle, titleEdited]);

  const compiledMarkdown = useMemo(() => {
    const lines: string[] = [];
    const nowLabel = formatDate(locale, new Date().toISOString(), {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const fallbackTitle = L({
      pt: `Relatório — ${workspaceName}`,
      en: `Report — ${workspaceName}`,
      fr: `Rapport — ${workspaceName}`,
    });
    const validationPrefix = L({
      pt: 'Estado de validação',
      en: 'Validation status',
      fr: 'Statut de validation',
    });

    lines.push(`# ${reportTitle.trim() || fallbackTitle}`);
    lines.push('');
    lines.push(`- **Workspace:** ${workspaceName}`);
    lines.push(
      `- **${L({ pt: 'Data de compilação', en: 'Compilation date', fr: 'Date de compilation' })}:** ${nowLabel}`,
    );
    lines.push(
      `- **${L({
        pt: `Fontes vinculadas (${linkedDocuments.length})`,
        en: `Linked sources (${linkedDocuments.length})`,
        fr: `Sources liées (${linkedDocuments.length})`,
      })}:** ${
        linkedDocuments.length > 0
          ? linkedDocuments.map((d) => d.title).join('; ')
          : L({
              pt: 'Nenhuma fonte vinculada',
              en: 'No linked sources',
              fr: 'Aucune source liée',
            })
      }`,
    );
    lines.push('');

    if (session.overviewSummary) {
      lines.push(
        `## ${L({ pt: 'Visão Geral da Sessão', en: 'Session Overview', fr: 'Vue d’ensemble de la session' })}`,
      );
      lines.push('');
      lines.push(session.overviewSummary);
      lines.push('');
    }

    if (includeAnalysis && intel?.analysis) {
      const a = intel.analysis;
      lines.push(
        `## 1. ${L({ pt: 'Análise e Síntese', en: 'Analysis & Synthesis', fr: 'Analyse et Synthèse' })} — ${a.title}`,
      );
      lines.push(`> ${validationPrefix}: **${validationMdLabel[a.validationStatus]}**`);
      lines.push('');
      lines.push(a.executiveSummary);
      lines.push('');
      for (const sec of a.sections) {
        lines.push(`### ${sec.axisLabel}: ${sec.title} ${epistemicMdLabel[sec.epistemicStatus]}`);
        lines.push(sec.body);
        if (sec.calloutText) {
          lines.push(`> **${sec.calloutTitle}:** ${sec.calloutText}`);
        }
        lines.push('');
      }
      if (a.convergenceRows.length > 0) {
        lines.push(
          `### ${L({
            pt: 'Matriz de Convergências e Pontos de Ruptura',
            en: 'Convergence & Rupture Matrix',
            fr: 'Matrice des convergences et points de rupture',
          })}`,
        );
        lines.push(
          `| ${L({ pt: 'Dimensão', en: 'Dimension', fr: 'Dimension' })} | ${a.perspectiveALabel} | ${a.perspectiveBLabel} | ${L({ pt: 'Síntese', en: 'Synthesis', fr: 'Synthèse' })} | ${L({ pt: 'Estado', en: 'Status', fr: 'Statut' })} |`,
        );
        lines.push('| --- | --- | --- | --- | --- |');
        for (const r of a.convergenceRows) {
          lines.push(
            `| ${r.dimension} | ${r.perspectiveA.replace(/\|/g, '/')} | ${r.perspectiveB.replace(/\|/g, '/')} | ${r.synthesis.replace(/\|/g, '/')} | ${epistemicMdLabel[r.epistemicStatus]} |`,
          );
        }
        lines.push('');
      }
    }

    if (includeSummary && intel?.layeredSummary) {
      const s = intel.layeredSummary;
      lines.push(
        `## 2. ${L({ pt: 'Resumo em 3 Níveis', en: '3-Level Layered Summary', fr: 'Résumé en 3 niveaux' })} — ${s.documentTitle}`,
      );
      lines.push(`> ${validationPrefix}: **${validationMdLabel[s.validationStatus]}**`);
      lines.push('');
      const levelNames: Array<['one_minute' | 'essential' | 'detailed', string]> = [
        ['one_minute', L({ pt: 'Em 1 minuto', en: '1-Minute Brief', fr: 'En 1 minute' })],
        ['essential', L({ pt: 'Essencial', en: 'Essential', fr: 'Essentiel' })],
        ['detailed', L({ pt: 'Detalhado', en: 'Detailed', fr: 'Détaillé' })],
      ];
      const levelPrefix = L({ pt: 'Nível', en: 'Level', fr: 'Niveau' });
      const takeawayLabel = L({ pt: 'Ideia-chave', en: 'Key takeaway', fr: 'Idée clé' });
      for (const [lvlKey, lvlLabel] of levelNames) {
        const lvl = s.levels[lvlKey];
        if (!lvl) continue;
        lines.push(`### ${levelPrefix}: ${lvlLabel}`);
        lines.push(lvl.headline);
        lines.push('');
        for (const card of lvl.cards) {
          lines.push(
            `- **${card.title}** ${epistemicMdLabel[card.epistemicStatus]}: ${card.body} *(${takeawayLabel}: ${card.takeaway})*`,
          );
        }
        lines.push('');
      }
    }

    if (includeComparison && intel?.comparisonMatrix) {
      const m = intel.comparisonMatrix;
      lines.push(
        `## 3. ${L({ pt: 'Matriz Comparativa', en: 'Comparison Matrix', fr: 'Matrice Comparative' })} — ${m.title}`,
      );
      lines.push(`> ${validationPrefix}: **${validationMdLabel[m.validationStatus]}**`);
      lines.push('');
      const headerCols = m.columns.map((c) => c.label);
      lines.push(
        `| ${L({ pt: 'Dimensão', en: 'Dimension', fr: 'Dimension' })} | ${headerCols.join(' | ')} |`,
      );
      lines.push(`| --- | ${headerCols.map(() => '---').join(' | ')} |`);
      for (const row of m.rows) {
        const vals = m.columns.map((col) => {
          const cell = row.cells[col.id];
          return cell
            ? `${cell.text.replace(/\|/g, '/')} ${epistemicMdLabel[cell.epistemicStatus]}`
            : '—';
        });
        lines.push(`| **${row.dimension}** | ${vals.join(' | ')} |`);
      }
      lines.push('');
    }

    if (includeExamples && intel?.practicalExamples) {
      const ex = intel.practicalExamples;
      lines.push(
        `## 4. ${L({
          pt: 'Casos Práticos e Analogias Didácticas',
          ptPT: 'Casos Práticos e Analogias Didáticas',
          en: 'Practical Cases & Didactic Analogies',
          fr: 'Cas Pratiques et Analogies Didactiques',
        })}`,
      );
      lines.push(`> ${validationPrefix}: **${validationMdLabel[ex.validationStatus]}**`);
      lines.push('');
      const caseLabel = L({ pt: 'Caso', en: 'Case', fr: 'Cas' });
      const challengeLabel = L({ pt: 'Desafio', en: 'Challenge', fr: 'Défi' });
      const theoryLabel = L({
        pt: 'Aplicação teórica',
        en: 'Theoretical application',
        fr: 'Application théorique',
      });
      const reflectionLabel = L({
        pt: 'Reflexão do estudante',
        en: 'Learner reflection',
        fr: 'Réflexion de l’apprenant',
      });
      for (const c of ex.cases) {
        lines.push(
          `### ${caseLabel} ${c.index}: ${c.title} (${c.locationContext}) ${epistemicMdLabel[c.epistemicStatus]}`,
        );
        lines.push(`- **${challengeLabel}:** ${c.challenge}`);
        lines.push(`- **${theoryLabel}:** ${c.theoryApplication}`);
        if (c.reflectionNote) {
          lines.push(`- **${reflectionLabel}:** ${c.reflectionNote}`);
        }
        lines.push('');
      }
      if (ex.analogies.length > 0) {
        lines.push(
          `### ${L({ pt: 'Analogias Didácticas', ptPT: 'Analogias Didáticas', en: 'Didactic Analogies', fr: 'Analogies didactiques' })}`,
        );
        for (const a of ex.analogies) {
          lines.push(`- **${a.title}** (${a.tag}) ${epistemicMdLabel[a.epistemicStatus]}: ${a.explanation}`);
        }
        lines.push('');
      }
    }

    if (includeGraphs && (intel?.mindMap || intel?.ontologyGraph)) {
      lines.push(
        `## 5. ${L({
          pt: 'Estrutura Conceptual (Mapa Mental & Ontologia)',
          en: 'Conceptual Structure (Mind Map & Ontology)',
          fr: 'Structure conceptuelle (Carte Mentale & Ontologie)',
        })}`,
      );
      lines.push('');
      if (intel.mindMap) {
        lines.push(
          `### ${L({ pt: 'Mapa Mental', en: 'Mind Map', fr: 'Carte Mentale' })}: ${intel.mindMap.rootTitle}`,
        );
        lines.push(`> ${validationPrefix}: **${validationMdLabel[intel.mindMap.validationStatus]}**`);
        for (const node of intel.mindMap.nodes) {
          const indent = node.parentId ? '  - ' : '- ';
          lines.push(
            `${indent}**${node.label}** ${epistemicMdLabel[node.epistemicStatus]}: ${node.summary}`,
          );
        }
        lines.push('');
      }
      if (intel.ontologyGraph) {
        lines.push(
          `### ${L({ pt: 'Triplas Ontológicas', en: 'Ontological Triples', fr: 'Triplets ontologiques' })}: ${intel.ontologyGraph.title}`,
        );
        lines.push(
          `> ${validationPrefix}: **${validationMdLabel[intel.ontologyGraph.validationStatus]}**`,
        );
        const byId = new Map(intel.ontologyGraph.nodes.map((n) => [n.id, n.label]));
        for (const t of intel.ontologyGraph.triples) {
          lines.push(
            `- **${byId.get(t.subjectId) ?? t.subjectId}** — *${t.relationLabel}* → **${byId.get(t.objectId) ?? t.objectId}** ${epistemicMdLabel[t.epistemicStatus]}: ${t.justification}`,
          );
        }
        lines.push('');
      }
    }

    if (includeCitations && session.citations.length > 0) {
      lines.push(
        `## ${L({
          pt: 'Apêndice — Citações e Proveniência Verificada',
          en: 'Appendix — Verified Citations & Provenance',
          fr: 'Annexe — Citations vérifiées et provenance',
        })}`,
      );
      lines.push('');
      const pageShort = L({ pt: 'Pág.', en: 'p.', fr: 'p.' });
      session.citations.slice(0, 30).forEach((cit, idx) => {
        lines.push(
          `${idx + 1}. **${cit.documentTitle}** (${pageShort} ${cit.pageNumber}, ${cit.sectionHeading}): "${cit.excerpt.replace(/\s+/g, ' ').trim()}"`,
        );
      });
      lines.push('');
    }

    if (session.artifacts.length > 0) {
      lines.push(
        `## ${L({
          pt: 'Notas e Artefactos Guardados do Tutor Kudu',
          ptPT: 'Notas e Artefatos Guardados do Tutor Kudu',
          en: 'Saved Tutor Kudu Notes & Artifacts',
          fr: 'Notes et artefacts enregistrés de Tutor Kudu',
        })}`,
      );
      lines.push('');
      for (const art of session.artifacts.slice(0, 6)) {
        lines.push(`### ${art.title}`);
        lines.push(art.content);
        lines.push('');
      }
    }

    return lines.join('\n');
  }, [
    locale,
    epistemicMdLabel,
    validationMdLabel,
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
    a.download = `${slug || L({ pt: 'kudula-relatorio', en: 'kudula-report', fr: 'kudula-rapport' })}.md`;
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
      aria-label={L({
        pt: 'Exportação de Relatório PDF e Markdown',
        en: 'PDF and Markdown Report Export',
        fr: 'Exportation de rapport PDF et Markdown',
      })}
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
                {L({
                  pt: 'Exportar Relatório de Conhecimento (SCR-159)',
                  en: 'Export Knowledge Report (SCR-159)',
                  fr: 'Exporter le rapport de connaissances (SCR-159)',
                })}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Compile os módulos reais desta sessão em PDF imprimível A4, Markdown estruturado ou guarde directamente na sua Smart Library.',
                ptPT: 'Compile os módulos reais desta sessão em PDF imprimível A4, Markdown estruturado ou guarde diretamente na sua Smart Library.',
                en: 'Compile the active modules from this session into printable A4 PDF, structured Markdown, or save directly to your Smart Library.',
                fr: 'Compilez les modules actifs de cette session en PDF A4 imprimable, en Markdown structuré ou enregistrez directement dans votre Smart Library.',
              })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={L({
              pt: 'Fechar janela de exportação',
              en: 'Close export dialog',
              fr: 'Fermer la fenêtre d’exportation',
            })}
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
                {L({ pt: 'Título do relatório', en: 'Report title', fr: 'Titre du rapport' })}
              </label>
              <input
                id="export-report-title"
                type="text"
                value={reportTitle}
                onChange={(e) => {
                  setTitleEdited(true);
                  setReportTitle(e.target.value);
                }}
                className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>

            {/* Format Picker */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[var(--color-text-primary)]">
                {L({ pt: 'Formato de saída', en: 'Output format', fr: 'Format de sortie' })}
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
                    {L({
                      pt: 'PDF Académico (A4)',
                      en: 'Academic PDF (A4)',
                      fr: 'PDF Académique (A4)',
                    })}
                  </span>
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Folha limpa via impressão PDF',
                      en: 'Clean layout via PDF print',
                      fr: 'Mise en page nette via impression PDF',
                    })}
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
                {L({ pt: 'Conteúdo a incluir', en: 'Content to include', fr: 'Contenu à inclure' })}
              </span>
              <div className="space-y-1.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3">
                {[
                  {
                    id: 'inc-analysis',
                    label: L({
                      pt: 'Síntese Analítica (SCR-33)',
                      en: 'Analytical Synthesis (SCR-33)',
                      fr: 'Synthèse Analytique (SCR-33)',
                    }),
                    available: hasAnalysis,
                    checked: includeAnalysis,
                    onChange: setIncludeAnalysis,
                  },
                  {
                    id: 'inc-summary',
                    label: L({
                      pt: 'Resumo em 3 Níveis (SCR-17)',
                      en: '3-Level Summary (SCR-17)',
                      fr: 'Résumé en 3 niveaux (SCR-17)',
                    }),
                    available: hasSummary,
                    checked: includeSummary,
                    onChange: setIncludeSummary,
                  },
                  {
                    id: 'inc-comparison',
                    label: L({
                      pt: 'Matriz Comparativa (SCR-73)',
                      en: 'Comparison Matrix (SCR-73)',
                      fr: 'Matrice Comparative (SCR-73)',
                    }),
                    available: hasComparison,
                    checked: includeComparison,
                    onChange: setIncludeComparison,
                  },
                  {
                    id: 'inc-examples',
                    label: L({
                      pt: 'Casos Práticos & Analogias (SCR-32)',
                      en: 'Practical Cases & Analogies (SCR-32)',
                      fr: 'Cas Pratiques & Analogies (SCR-32)',
                    }),
                    available: hasExamples,
                    checked: includeExamples,
                    onChange: setIncludeExamples,
                  },
                  {
                    id: 'inc-graphs',
                    label: L({
                      pt: 'Mapa Mental & Ontologia (SCR-18/156)',
                      en: 'Mind Map & Ontology (SCR-18/156)',
                      fr: 'Carte Mentale & Ontologie (SCR-18/156)',
                    }),
                    available: hasGraphs,
                    checked: includeGraphs,
                    onChange: setIncludeGraphs,
                  },
                  {
                    id: 'inc-citations',
                    label: L({
                      pt: `Apêndice de Citações (${session.citations.length})`,
                      en: `Citations Appendix (${session.citations.length})`,
                      fr: `Annexe des citations (${session.citations.length})`,
                    }),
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
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)] whitespace-nowrap">
                      {item.available
                        ? L({ pt: 'Pronto', en: 'Ready', fr: 'Prêt' })
                        : L({ pt: 'Não gerado', en: 'Not generated', fr: 'Non généré' })}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Real Compilation Metrics */}
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[var(--color-text-secondary)]">
                  {L({ pt: 'Palavras compiladas', en: 'Compiled words', fr: 'Mots compilés' })}
                </span>
                <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                  {formatNumber(locale, wordCount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-text-secondary)]">
                  {L({ pt: 'Fontes vinculadas', en: 'Linked sources', fr: 'Sources liées' })}
                </span>
                <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                  {formatNumber(locale, linkedDocuments.length)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Citações verificáveis',
                    en: 'Verifiable citations',
                    fr: 'Citations vérifiables',
                  })}
                </span>
                <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                  {formatNumber(locale, session.citations.length)}
                </span>
              </div>
            </div>
          </div>

          {/* Right Live Preview Pane (doubles as #kudula-printable-report for A4 print) */}
          <div className="lg:col-span-7 flex flex-col min-h-0 overflow-hidden bg-[var(--color-bg-canvas)]">
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)]">
                <FileText className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                {format === 'pdf'
                  ? L({
                      pt: 'Pré-visualização A4 Imprimível',
                      en: 'Printable A4 Preview',
                      fr: 'Aperçu A4 imprimable',
                    })
                  : L({
                      pt: 'Código Markdown (.md)',
                      en: 'Markdown Source (.md)',
                      fr: 'Code Markdown (.md)',
                    })}
              </span>
              <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                {L({
                  pt: 'Rótulos epistémicos preservados',
                  en: 'Epistemic labels preserved',
                  fr: 'Étiquettes épistémiques préservées',
                })}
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
                        {L({
                          pt: 'Kudula Learning Studio · Relatório de Estudo',
                          en: 'Kudula Learning Studio · Study Report',
                          fr: 'Kudula Learning Studio · Rapport d’étude',
                        })}
                      </p>
                      <h1 className="mt-1 text-xl font-bold text-slate-900">
                        {reportTitle.trim() || defaultReportTitle}
                      </h1>
                      <p className="mt-1 text-xs text-slate-600">
                        {L({
                          pt: `Workspace: ${workspaceName} · ${linkedDocuments.length} fonte(s) · ${session.citations.length} citação(ões) registada(s)`,
                          en: `Workspace: ${workspaceName} · ${linkedDocuments.length} source(s) · ${session.citations.length} recorded citation(s)`,
                          fr: `Espace de travail : ${workspaceName} · ${linkedDocuments.length} source(s) · ${session.citations.length} citation(s) enregistrée(s)`,
                        })}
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
            {copied
              ? L({ pt: 'Markdown copiado', en: 'Markdown copied', fr: 'Markdown copié' })
              : L({ pt: 'Copiar Markdown', en: 'Copy Markdown', fr: 'Copier le Markdown' })}
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              loading={isSavingToLibrary}
              onClick={() =>
                void onSaveToLibrary({
                  title: reportTitle.trim() || defaultReportTitle,
                  markdownContent: compiledMarkdown,
                  discipline:
                    linkedDocuments[0]?.discipline ||
                    L({ pt: 'Relatórios Kudula', en: 'Kudula Reports', fr: 'Rapports Kudula' }),
                })
              }
              leftIcon={<BookMarked className="h-3.5 w-3.5" />}
            >
              {L({
                pt: 'Guardar na Smart Library',
                en: 'Save to Smart Library',
                fr: 'Enregistrer dans la Smart Library',
              })}
            </Button>

            {format === 'markdown' ? (
              <Button
                size="sm"
                onClick={handleDownloadMarkdown}
                leftIcon={<Download className="h-3.5 w-3.5" />}
              >
                {L({ pt: 'Descarregar .md', en: 'Download .md', fr: 'Télécharger .md' })}
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={handlePrintPdf}
                leftIcon={<Printer className="h-3.5 w-3.5" />}
              >
                {L({
                  pt: 'Imprimir / Guardar PDF (A4)',
                  en: 'Print / Save PDF (A4)',
                  fr: 'Imprimer / Enregistrer PDF (A4)',
                })}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
