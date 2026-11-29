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
import { formatNumber, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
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
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const pendingCount = session.approvals.filter((a) => a.status === 'pending').length;

  return (
    <div className="h-full overflow-y-auto px-5 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header Row */}
        <section className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border-default)] pb-5">
          <div className="min-w-0">
            <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
              {L({
                pt: `Visão Geral do Workspace · ${linkedDocuments.length} ${linkedDocuments.length === 1 ? 'fonte ligada' : 'fontes ligadas'}`,
                en: `Workspace Overview · ${linkedDocuments.length} ${linkedDocuments.length === 1 ? 'linked source' : 'linked sources'}`,
                fr: `Vue d'ensemble de l'espace · ${linkedDocuments.length} ${linkedDocuments.length === 1 ? 'source liée' : 'sources liées'}`,
              })}
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {workspaceName}
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              {L({
                pt: 'Síntese consolidada das suas fontes, decisões pedagógicas e artefactos guardados.',
                en: 'Consolidated synthesis of your sources, pedagogical decisions, and saved artifacts.',
                fr: 'Synthèse consolidée de vos sources, décisions pédagogiques et artefacts enregistrés.',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={onOpenAddSources}
            >
              {L({ pt: 'Gerir fontes', en: 'Manage sources', fr: 'Gérer les sources' })}
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={isGeneratingOverview}
              disabled={linkedDocuments.length === 0}
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              onClick={onGenerateOverview}
            >
              {session.overviewSummary
                ? L({
                    pt: 'Actualizar Visão Geral',
                    en: 'Update Overview',
                    fr: "Mettre à jour la vue d'ensemble",
                  })
                : L({
                    pt: 'Gerar Visão Geral',
                    en: 'Generate Overview',
                    fr: "Générer la vue d'ensemble",
                  })}
            </Button>
          </div>
        </section>

        {/* Pending SCR-98 Approval Alert */}
        {pendingCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-subtle)] px-4 py-3">
            <div className="text-xs text-[var(--color-text-primary)]">
              <strong>
                {L({
                  pt: `${pendingCount} ${pendingCount === 1 ? 'proposta do Tutor Kudu aguarda' : 'propostas do Tutor Kudu aguardam'} a sua aprovação (SCR-98).`,
                  en: `${pendingCount} Tutor Kudu ${pendingCount === 1 ? 'proposal awaits' : 'proposals await'} your approval (SCR-98).`,
                  fr: `${pendingCount} ${pendingCount === 1 ? 'proposition du Tuteur Kudu attend' : 'propositions du Tuteur Kudu attendent'} votre approbation (SCR-98).`,
                })}
              </strong>{' '}
              {L({
                pt: 'Reveja o contraste antes de aplicar ao workspace.',
                en: 'Review the diff before applying it to the workspace.',
                fr: "Examinez les différences avant de les appliquer à l'espace de travail.",
              })}
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={onOpenApprovals}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              {L({ pt: 'Rever agora', en: 'Review now', fr: 'Examiner maintenant' })}
            </Button>
          </div>
        )}

        {/* Executive / Study Summary Section */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Síntese Consolidada das Fontes',
                en: 'Consolidated Source Synthesis',
                fr: 'Synthèse consolidée des sources',
              })}
            </h3>
            {user?.safetyProfile?.minorSafeMode && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-status-success)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {L({
                    pt: 'Modo Seguro aplicado',
                    en: 'Safe Mode active',
                    fr: 'Mode sécurisé actif',
                  })}
                </span>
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
                      {L({
                        pt: 'Pontos-Chave Identificados',
                        en: 'Key Takeaways Identified',
                        fr: 'Points clés identifiés',
                      })}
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
                      {L({
                        pt: 'Próximos Passos de Estudo',
                        en: 'Next Study Steps',
                        fr: "Prochaines étapes d'étude",
                      })}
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
                  ? L({
                      pt: 'Clique em "Gerar Visão Geral" acima para o Tutor Kudu sintetizar as suas fontes ligadas e submeter uma proposta pronta para a sua aprovação em SCR-98.',
                      en: 'Click "Generate Overview" above for Tutor Kudu to synthesize your linked sources and submit a proposal ready for your approval in SCR-98.',
                      fr: 'Cliquez sur « Générer la vue d\'ensemble » ci-dessus pour que le Tuteur Kudu synthétise vos sources liées et soumette une proposition à votre approbation dans SCR-98.',
                    })
                  : L({
                      pt: 'Vincule um ou mais PDFs/TXTs da Smart Library para gerar uma síntese estruturada, pontos-chave e próximos passos de estudo.',
                      en: 'Link one or more PDF/TXT files from Smart Library to generate a structured synthesis, key takeaways, and next study steps.',
                      fr: 'Associez un ou plusieurs fichiers PDF/TXT de la Smart Library pour générer une synthèse structurée, des points clés et les prochaines étapes d’étude.',
                    })}
              </p>
            </div>
          )}
        </section>

        {/* Linked Sources Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Fontes Vinculadas neste Estúdio',
                en: 'Linked Sources in this Studio',
                fr: 'Sources liées dans ce Studio',
              })}
            </h3>
            <span className="font-mono text-xs tabular-nums text-[var(--color-text-muted)]">
              {L({
                pt: `${linkedDocuments.length} ${linkedDocuments.length === 1 ? 'activa' : 'activas'}`,
                en: `${linkedDocuments.length} active`,
                fr: `${linkedDocuments.length} ${linkedDocuments.length === 1 ? 'active' : 'actives'}`,
              })}
            </span>
          </div>

          {linkedDocuments.length === 0 ? (
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 text-center">
              <p className="text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Sem documentos vinculados. Pode conversar com o Tutor Kudu em modo geral ou ligar documentos da Smart Library.',
                  en: 'No linked documents. You can chat with Tutor Kudu in general mode or link documents from Smart Library.',
                  fr: 'Aucun document lié. Vous pouvez discuter avec le Tuteur Kudu en mode général ou associer des documents depuis la Smart Library.',
                })}
              </p>
              <Button
                size="sm"
                variant="secondary"
                className="mt-3"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={onOpenAddSources}
              >
                {L({ pt: 'Adicionar fontes', en: 'Add sources', fr: 'Ajouter des sources' })}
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
                      <span>
                        {doc.format.toUpperCase()} · {doc.discipline}
                      </span>
                      <span className="tabular-nums">
                        {doc.pageCount ?? 1} {L({ pt: 'pág.', en: 'pp.', fr: 'p.' })}
                      </span>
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
                      {formatNumber(doc.wordCount, locale)}{' '}
                      {L({ pt: 'palavras', en: 'words', fr: 'mots' })}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenDocumentInReader(doc.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>
                        {L({
                          pt: 'Abrir no Leitor',
                          en: 'Open in Reader',
                          fr: 'Ouvrir dans le lecteur',
                        })}
                      </span>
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
              {L({
                pt: `Artefactos Guardados na Sessão (${session.artifacts.length})`,
                en: `Saved Session Artifacts (${session.artifacts.length})`,
                fr: `Artefacts enregistrés dans la session (${session.artifacts.length})`,
              })}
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
