import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import type {
  LibraryDocument,
  StudioArtifact,
  StudioSession,
  UserProfile,
} from '@/src/types/contracts';

interface OverviewTabProps {
  workspaceName: string;
  session: StudioSession;
  linkedDocuments: LibraryDocument[];
  user: UserProfile | null;
  isGeneratingOverview: boolean;
  onGenerateOverview: () => Promise<void>;
  onOpenAddSources: () => void;
  onOpenDocumentInReader: (docId: string) => void;
  onOpenApprovals: () => void;
  onSelectArtifact: (artifact: StudioArtifact) => void;
}

/**
 * SCR-27 — Separador Visão Geral
 * Displays consolidated synthesis of linked sources, key takeaways, next study steps,
 * active pedagogical & Minor Safe Mode profile, and quick triggers for SCR-98 Overview generation.
 */
export function OverviewTab({
  workspaceName,
  session,
  linkedDocuments,
  user,
  isGeneratingOverview,
  onGenerateOverview,
  onOpenAddSources,
  onOpenDocumentInReader,
  onOpenApprovals,
  onSelectArtifact,
}: OverviewTabProps) {
  const pendingCount = session.approvals.filter((a) => a.status === 'pending').length;

  return (
    <div className="h-full overflow-y-auto px-5 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header Row */}
        <section className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border-default)] pb-5">
          <div className="min-w-0">
            <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
              Visão Geral do Workspace · {linkedDocuments.length} fonte
              {linkedDocuments.length === 1 ? '' : 's'} ligada
              {linkedDocuments.length === 1 ? '' : 's'}
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {workspaceName}
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Síntese consolidada das suas fontes, decisões pedagógicas e artefactos guardados.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={onOpenAddSources}
            >
              Gerir fontes
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={isGeneratingOverview}
              disabled={linkedDocuments.length === 0}
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              onClick={onGenerateOverview}
            >
              {session.overviewSummary ? 'Actualizar Visão Geral' : 'Gerar Visão Geral'}
            </Button>
          </div>
        </section>

        {/* Pending SCR-98 Approval Alert */}
        {pendingCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-subtle)] px-4 py-3">
            <div className="text-xs text-[var(--color-text-primary)]">
              <strong>
                {pendingCount} proposta{pendingCount > 1 ? 's' : ''} do Tutor Kudu aguarda
                {pendingCount > 1 ? 'm' : ''} a sua aprovação (SCR-98).
              </strong>{' '}
              Reveja o contraste antes de aplicar ao workspace.
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={onOpenApprovals}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Rever agora
            </Button>
          </div>
        )}

        {/* Executive / Study Summary Section */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
              Síntese Consolidada das Fontes
            </h3>
            {user?.safetyProfile?.minorSafeMode && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-status-success)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Modo Seguro aplicado</span>
              </span>
            )}
          </div>

          {session.overviewSummary ? (
            <div className="space-y-5">
              <p className="text-sm leading-relaxed text-[var(--color-text-primary)] whitespace-pre-wrap">
                {session.overviewSummary}
              </p>

              {session.keyTakeaways.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[var(--color-border-default)]">
                  <div>
                    <h4 className="text-xs font-bold text-[var(--color-text-primary)] mb-2.5">
                      Pontos-Chave Identificados
                    </h4>
                    <ul className="space-y-2">
                      {session.keyTakeaways.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-xs leading-relaxed text-[var(--color-text-secondary)]"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-[var(--color-text-primary)] mb-2.5">
                      Próximos Passos de Estudo
                    </h4>
                    <ol className="space-y-2">
                      {session.nextSteps.map((step, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-xs leading-relaxed text-[var(--color-text-secondary)]"
                        >
                          <span className="font-mono font-bold text-[var(--color-action-primary)] tabular-nums">
                            0{idx + 1}.
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-6">
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {linkedDocuments.length > 0
                  ? 'Clique em "Gerar Visão Geral" acima para o Tutor Kudu sintetizar as suas fontes ligadas e submeter uma proposta pronta para a sua aprovação em SCR-98.'
                  : 'Vincule um ou mais PDFs/TXTs da Smart Library para gerar uma síntese estruturada, pontos-chave e próximos passos de estudo.'}
              </p>
            </div>
          )}
        </section>

        {/* Linked Sources Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
              Fontes Vinculadas neste Estúdio
            </h3>
            <span className="font-mono text-xs tabular-nums text-[var(--color-text-muted)]">
              {linkedDocuments.length} activa{linkedDocuments.length === 1 ? '' : 's'}
            </span>
          </div>

          {linkedDocuments.length === 0 ? (
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 text-center">
              <p className="text-xs text-[var(--color-text-secondary)]">
                Sem documentos vinculados. Pode conversar com o Tutor Kudu em modo geral ou ligar
                documentos da Smart Library.
              </p>
              <Button
                size="sm"
                variant="secondary"
                className="mt-3"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={onOpenAddSources}
              >
                Adicionar fontes
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {linkedDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--color-text-muted)]">
                      <span>{doc.format.toUpperCase()} · {doc.discipline}</span>
                      <span className="tabular-nums">{doc.pageCount ?? 1} pág.</span>
                    </div>
                    <h4 className="mt-1.5 text-sm font-bold text-[var(--color-text-primary)] line-clamp-1">
                      {doc.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)] line-clamp-2">
                      {doc.excerpt}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--color-border-default)] pt-2.5">
                    <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                      {doc.wordCount.toLocaleString('pt-PT')} palavras
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenDocumentInReader(doc.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Abrir no Leitor</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Saved Artifacts Quick Access */}
        {session.artifacts.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
              Artefactos Guardados na Sessão ({session.artifacts.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {session.artifacts.slice(0, 4).map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => onSelectArtifact(art)}
                  className="flex items-start gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3.5 text-left hover:border-[var(--color-action-primary)] transition-colors cursor-pointer"
                >
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                      {art.title}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--color-text-secondary)]">
                      {art.content}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
