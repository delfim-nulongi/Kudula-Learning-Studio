import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  MessageSquare,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { StudioApprovalProposal, StudioCitation } from '@/src/types/contracts';

interface HumanApprovalTabProps {
  approvals: StudioApprovalProposal[];
  decidingId: string | null;
  onDecide: (
    proposalId: string,
    decision: 'approve' | 'reject',
    refinementNote?: string,
  ) => Promise<void>;
  onOpenCitation: (citation: StudioCitation) => void;
  onAskRefinement: (proposal: StudioApprovalProposal, note: string) => void;
}

/**
 * SCR-98 — Aprovação Human-in-the-Loop do Tutor Kudu
 * Lightweight review interface allowing the user to inspect before/after diffs
 * of Tutor Kudu proposed updates (Visão Geral or Programa Teórico) and explicitly
 * Approve & Apply, Reject, or request a targeted refinement.
 */
export function HumanApprovalTab({
  approvals,
  decidingId,
  onDecide,
  onOpenCitation,
  onAskRefinement,
}: HumanApprovalTabProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  const pending = approvals.filter((a) => a.status === 'pending');
  const history = approvals.filter((a) => a.status !== 'pending');

  const pageAbbrev = L({ pt: 'Pág.', en: 'p.', fr: 'p.' });
  const targetLabel = (target: StudioApprovalProposal['target']) =>
    target === 'program'
      ? L({ pt: 'Programa Teórico', en: 'Theoretical Program', fr: 'Programme théorique' })
      : L({ pt: 'Visão Geral', en: 'Overview', fr: "Vue d'ensemble" });

  return (
    <div className="h-full overflow-y-auto px-5 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <section className="border-b border-[var(--color-border-default)] pb-4">
          <p className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
            {L({
              pt: `Controlo Human-in-the-Loop (SCR-98) · ${pending.length} ${pending.length === 1 ? 'pendente' : 'pendentes'}`,
              en: `Human-in-the-Loop Control (SCR-98) · ${pending.length} pending`,
              fr: `Contrôle Human-in-the-Loop (SCR-98) · ${pending.length} en attente`,
            })}
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
            {L({
              pt: 'Aprovação de Alterações do Tutor Kudu',
              en: 'Tutor Kudu Change Approvals',
              fr: 'Approbation des modifications du Tuteur Kudu',
            })}
          </h2>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            {L({
              pt: 'O Tutor Kudu nunca substitui o seu Programa Teórico ou a Visão Geral sem a sua validação explícita. Reveja cada proposta antes de a aplicar.',
              en: 'Tutor Kudu never overwrites your Theoretical Program or Overview without your explicit validation. Review each proposal before applying it.',
              fr: "Le Tuteur Kudu ne remplace jamais votre programme théorique ni votre vue d'ensemble sans votre validation explicite. Examinez chaque proposition avant de l'appliquer.",
            })}
          </p>
        </section>

        {approvals.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-8 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
            <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Nenhuma proposta pendente de aprovação',
                en: 'No proposals awaiting approval',
                fr: 'Aucune proposition en attente d’approbation',
              })}
            </h3>
            <p className="mt-1.5 mx-auto max-w-md text-xs leading-relaxed text-[var(--color-text-secondary)]">
              {L({
                pt: 'Quando gerar uma síntese em Visão Geral (SCR-27) ou um plano em Programa Teórico (SCR-28), a proposta aparecerá aqui com o contraste antes/depois para a sua decisão.',
                en: 'When you generate a synthesis in Overview (SCR-27) or a plan in Theoretical Program (SCR-28), the proposal will appear here with a before/after diff for your decision.',
                fr: 'Lorsque vous générez une synthèse dans Vue d’ensemble (SCR-27) ou un plan dans Programme théorique (SCR-28), la proposition apparaîtra ici avec une comparaison avant/après.',
              })}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Pending Proposals */}
            {pending.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {L({
                    pt: `A aguardar decisão (${pending.length})`,
                    en: `Awaiting decision (${pending.length})`,
                    fr: `En attente de décision (${pending.length})`,
                  })}
                </h3>

                {pending.map((prop) => {
                  const busy = decidingId === prop.id;
                  const note = notesById[prop.id] ?? '';
                  return (
                    <article
                      key={prop.id}
                      className="rounded-2xl border border-[var(--color-action-primary)]/50 bg-[var(--color-bg-surface)] p-5 space-y-4 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                            {targetLabel(prop.target)} ·{' '}
                            {L({ pt: 'Pendente', en: 'Pending', fr: 'En attente' })}
                          </span>
                          <h4 className="mt-1 text-base font-bold text-[var(--color-text-primary)]">
                            {prop.title}
                          </h4>
                          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                            {prop.rationale}
                          </p>
                        </div>
                      </div>

                      {/* Before / After Diff Preview */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3.5 space-y-1.5">
                          <p className="font-mono text-[10px] font-bold uppercase text-[var(--color-text-muted)]">
                            {L({
                              pt: 'Estado Actual (Antes)',
                              en: 'Current State (Before)',
                              fr: 'État actuel (Avant)',
                            })}
                          </p>
                          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                            {prop.beforeSummary}
                          </p>
                        </div>

                        <div className="rounded-xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-subtle)] p-3.5 space-y-1.5">
                          <p className="font-mono text-[10px] font-bold uppercase text-[var(--color-action-primary)]">
                            {L({
                              pt: 'Alteração Proposta (Depois)',
                              en: 'Proposed Change (After)',
                              fr: 'Modification proposée (Après)',
                            })}
                          </p>
                          <p className="text-xs leading-relaxed text-[var(--color-text-primary)]">
                            {prop.afterSummary}
                          </p>
                        </div>
                      </div>

                      {/* Detailed Preview of Proposed Modules or Overview */}
                      {prop.proposedModules && prop.proposedModules.length > 0 && (
                        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3.5 space-y-2">
                          <p className="text-[11px] font-bold text-[var(--color-text-primary)]">
                            {L({
                              pt: 'Pré-visualização dos módulos propostos:',
                              en: 'Preview of proposed modules:',
                              fr: 'Aperçu des modules proposés :',
                            })}
                          </p>
                          <ul className="space-y-1.5 text-xs text-[var(--color-text-secondary)]">
                            {prop.proposedModules.map((m) => (
                              <li key={m.id}>
                                <strong className="text-[var(--color-text-primary)]">
                                  {m.title}
                                </strong>{' '}
                                (
                                {L({
                                  pt: `${m.lessons.length} lições · ${m.bloomLevel}`,
                                  en: `${m.lessons.length} lessons · ${m.bloomLevel}`,
                                  fr: `${m.lessons.length} leçons · ${m.bloomLevel}`,
                                })}
                                )
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {prop.proposedOverview && (
                        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3.5 space-y-2">
                          <p className="text-[11px] font-bold text-[var(--color-text-primary)]">
                            {L({
                              pt: 'Texto proposto para a Visão Geral:',
                              en: 'Proposed Overview text:',
                              fr: "Texte proposé pour la vue d'ensemble :",
                            })}
                          </p>
                          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                            {prop.proposedOverview.summary}
                          </p>
                        </div>
                      )}

                      {/* Cited Sources */}
                      {prop.citations.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-[var(--color-text-muted)] mr-1">
                            {L({
                              pt: 'Fontes consultadas:',
                              en: 'Sources consulted:',
                              fr: 'Sources consultées :',
                            })}
                          </span>
                          {prop.citations.map((cit) => (
                            <button
                              key={cit.id}
                              type="button"
                              onClick={() => onOpenCitation(cit)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] cursor-pointer"
                            >
                              <BookOpen className="h-3 w-3" />
                              <span className="truncate max-w-[160px]">{cit.documentTitle}</span>
                              <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                                {pageAbbrev} {cit.pageNumber}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Optional Note & Decision Buttons */}
                      <div className="space-y-3 border-t border-[var(--color-border-default)] pt-3.5">
                        <input
                          type="text"
                          value={note}
                          onChange={(e) =>
                            setNotesById((prev) => ({ ...prev, [prop.id]: e.target.value }))
                          }
                          placeholder={L({
                            pt: 'Nota opcional (ex: razão da decisão ou instrução de ajuste ao Tutor)...',
                            en: 'Optional note (e.g., reason for decision or adjustment instruction for Tutor)...',
                            fr: 'Note facultative (ex. : motif de la décision ou consigne d’ajustement au Tuteur)...',
                          })}
                          className="h-9 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            leftIcon={<MessageSquare className="h-3.5 w-3.5" />}
                            onClick={() => onAskRefinement(prop, note)}
                          >
                            {L({
                              pt: 'Pedir ajuste no chat',
                              en: 'Request refinement in chat',
                              fr: 'Demander un ajustement dans le chat',
                            })}
                          </Button>

                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busy}
                              leftIcon={<X className="h-3.5 w-3.5" />}
                              onClick={() => onDecide(prop.id, 'reject', note)}
                            >
                              {L({ pt: 'Rejeitar', en: 'Reject', fr: 'Rejeter' })}
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              loading={busy}
                              leftIcon={<Check className="h-3.5 w-3.5" />}
                              onClick={() => onDecide(prop.id, 'approve', note)}
                            >
                              {L({
                                pt: 'Aprovar e Aplicar',
                                en: 'Approve & Apply',
                                fr: 'Approuver et appliquer',
                              })}
                            </Button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Decision History */}
            {history.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {L({
                    pt: `Histórico de decisões (${history.length})`,
                    en: `Decision history (${history.length})`,
                    fr: `Historique des décisions (${history.length})`,
                  })}
                </h3>
                <div className="space-y-2">
                  {history.map((prop) => (
                    <div
                      key={prop.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {prop.status === 'approved' ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-status-success)]" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-[var(--color-status-error)]" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                            {prop.title}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-muted)]">
                            {targetLabel(prop.target)} ·{' '}
                            {prop.status === 'approved'
                              ? L({
                                  pt: 'Aprovada e aplicada',
                                  en: 'Approved and applied',
                                  fr: 'Approuvée et appliquée',
                                })
                              : L({ pt: 'Rejeitada', en: 'Rejected', fr: 'Rejetée' })}
                            {prop.refinementNote
                              ? ` · ${L({ pt: 'Nota', en: 'Note', fr: 'Note' })}: ${prop.refinementNote}`
                              : ''}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
