import React, { useMemo, useState } from 'react';
import { ArrowUpRight, BookOpen, Check, Copy, Search } from 'lucide-react';
import type { LibraryDocument, StudioCitation } from '@/src/types/contracts';

interface RagCitationsTabProps {
  citations: StudioCitation[];
  linkedDocuments: LibraryDocument[];
  onOpenCitation: (citation: StudioCitation) => void;
}

/**
 * SCR-29 — Separador Citações RAG
 * Auditable provenance directory of all real passages retrieved and cited by Tutor Kudu
 * during this Learning Studio session, with direct jump to the highlighted passage in SCR-12.
 */
export function RagCitationsTab({
  citations,
  linkedDocuments,
  onOpenCitation,
}: RagCitationsTabProps) {
  const [query, setQuery] = useState('');
  const [docFilter, setDocFilter] = useState('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredCitations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return citations.filter((cit) => {
      if (docFilter !== 'all' && cit.documentId !== docFilter) return false;
      if (q) {
        const hay = `${cit.documentTitle} ${cit.sectionHeading} ${cit.excerpt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [citations, query, docFilter]);

  const handleCopy = async (cit: StudioCitation) => {
    const text = `"${cit.excerpt}" — ${cit.documentTitle}, ${cit.sectionHeading}, Pág. ${cit.pageNumber} (Passagem #${cit.chunkIndex}).`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(cit.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="h-full overflow-y-auto px-5 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <section className="border-b border-[var(--color-border-default)] pb-4">
          <p className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
            Auditoria de Proveniência · {citations.length} passagem
            {citations.length === 1 ? '' : 'ns'} verificada{citations.length === 1 ? '' : 's'}
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
            Citações RAG da Sessão
          </h2>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Todas as passagens reais consultadas e citadas pelo Tutor Kudu nos seus documentos.
            Clique em qualquer cartão para abrir o texto exacto no Leitor Activo.
          </p>
        </section>

        {/* Search & Source Filter */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar citações por excerto, secção ou documento..."
              className="h-9 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
          </div>

          {linkedDocuments.length > 0 && (
            <select
              aria-label="Filtrar citações por documento"
              value={docFilter}
              onChange={(e) => setDocFilter(e.target.value)}
              className="h-9 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
            >
              <option value="all">Todas as fontes ({citations.length})</option>
              {linkedDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
          )}
        </div>

        {citations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-8 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-[var(--color-text-muted)]" />
            <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
              Nenhuma citação registada nesta sessão ainda
            </h3>
            <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
              Faça uma pergunta ao Tutor Kudu sobre os documentos vinculados ou gere a Visão Geral /
              Programa Teórico para ver aqui todas as passagens verificadas.
            </p>
          </div>
        ) : filteredCitations.length === 0 ? (
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 text-center text-xs text-[var(--color-text-secondary)]">
            Nenhuma citação encontrada para os filtros aplicados.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredCitations.map((cit) => (
              <article
                key={cit.id}
                className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 hover:border-[var(--color-action-primary)]/60 transition-colors space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">
                      {cit.documentTitle}
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                      {cit.sectionHeading} · Pág. {cit.pageNumber} · Passagem #{cit.chunkIndex} ·
                      Relevância {Math.round(cit.relevanceScore * 100)}%
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(cit)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === cit.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[var(--color-status-success)]" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenCitation(cit)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-action-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer whitespace-nowrap"
                    >
                      <span>Abrir passagem</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <blockquote className="rounded-xl bg-[var(--color-bg-subtle)] p-3 text-xs leading-relaxed text-[var(--color-text-primary)]">
                  &ldquo;{cit.excerpt}&rdquo;
                </blockquote>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
