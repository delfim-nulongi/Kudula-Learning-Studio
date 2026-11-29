import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Plus,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  LibraryDocument,
  StudioCitation,
  StudioSession,
  StudyProgramModule,
} from '@/src/types/contracts';

interface TheoreticalProgramTabProps {
  session: StudioSession;
  linkedDocuments: LibraryDocument[];
  isGeneratingProgram: boolean;
  onGenerateProgram: (focusPrompt?: string) => Promise<void>;
  onUpdateProgram: (modules: StudyProgramModule[]) => Promise<void>;
  onOpenCitation: (citation: StudioCitation) => void;
  onOpenApprovals: () => void;
  onOpenAddSources: () => void;
}

/**
 * SCR-28 — Separador Programa Teórico
 * Displays modular study units & lessons anchored to Smart Library sources,
 * clickable citation links jumping directly to SCR-12, inline completion checkboxes,
 * manual module/lesson creation, and Tutor Kudu generation routed via SCR-98 approval.
 */
export function TheoreticalProgramTab({
  session,
  linkedDocuments,
  isGeneratingProgram,
  onGenerateProgram,
  onUpdateProgram,
  onOpenCitation,
  onOpenApprovals,
  onOpenAddSources,
}: TheoreticalProgramTabProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const [focusPrompt, setFocusPrompt] = useState('');
  const [addingModule, setAddingModule] = useState(false);
  const [newModuleTitle, setNewModuleTitle] = useState('');
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonSummary, setNewLessonSummary] = useState('');

  const citationById = React.useMemo(
    () => new Map(session.citations.map((c) => [c.id, c])),
    [session.citations],
  );

  const pendingProgramProposals = session.approvals.filter(
    (a) => a.target === 'program' && a.status === 'pending',
  );

  const totalLessons = session.programModules.reduce((acc, m) => acc + m.lessons.length, 0);
  const completedLessons = session.programModules.reduce(
    (acc, m) => acc + m.lessons.filter((l) => l.status === 'completed').length,
    0,
  );

  const handleToggleLessonComplete = async (modId: string, lessonId: string) => {
    const updated = session.programModules.map((mod) => {
      if (mod.id !== modId) return mod;
      return {
        ...mod,
        lessons: mod.lessons.map((l) =>
          l.id === lessonId
            ? {
                ...l,
                status: l.status === 'completed' ? ('approved' as const) : ('completed' as const),
              }
            : l,
        ),
      };
    });
    await onUpdateProgram(updated);
  };

  const handleAddManualModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newModuleTitle.trim() || !newLessonTitle.trim()) return;
    const nextIdx = session.programModules.length + 1;
    const nextModule: StudyProgramModule = {
      id: `mod_manual_${Date.now()}`,
      index: nextIdx,
      title: newModuleTitle.trim(),
      durationLabel: '1h',
      bloomLevel: L({
        pt: 'Compreender e Aplicar',
        en: 'Understand & Apply',
        fr: 'Comprendre et appliquer',
      }),
      lessons: [
        {
          id: `les_manual_${Date.now()}`,
          title: newLessonTitle.trim(),
          objectives: [
            L({
              pt: 'Consolidar o conceito principal',
              en: 'Consolidate the core concept',
              fr: 'Consolider le concept principal',
            }),
          ],
          summary:
            newLessonSummary.trim() ||
            L({
              pt: 'Tópico adicionado manualmente ao plano de estudo do workspace.',
              en: 'Topic added manually to the workspace study plan.',
              fr: "Sujet ajouté manuellement au plan d'étude de l'espace.",
            }),
          practiceActivity: L({
            pt: 'Rever a passagem correspondente no Leitor Activo e registar 1 nota.',
            en: 'Review the corresponding passage in the Active Reader and record 1 note.',
            fr: 'Relire le passage correspondant dans le lecteur actif et noter 1 remarque.',
          }),
          citationIds: [],
          status: 'approved',
        },
      ],
    };
    await onUpdateProgram([...session.programModules, nextModule]);
    setNewModuleTitle('');
    setNewLessonTitle('');
    setNewLessonSummary('');
    setAddingModule(false);
  };

  const pageAbbrev = L({ pt: 'Pág.', en: 'p.', fr: 'p.' });

  return (
    <div className="h-full overflow-y-auto px-5 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header */}
        <section className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border-default)] pb-5">
          <div className="min-w-0">
            <p className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
              {L({
                pt: `Programa Teórico · ${session.programModules.length} ${session.programModules.length === 1 ? 'módulo' : 'módulos'} · ${completedLessons}/${totalLessons} lições concluídas`,
                en: `Theoretical Program · ${session.programModules.length} ${session.programModules.length === 1 ? 'module' : 'modules'} · ${completedLessons}/${totalLessons} lessons completed`,
                fr: `Programme théorique · ${session.programModules.length} ${session.programModules.length === 1 ? 'module' : 'modules'} · ${completedLessons}/${totalLessons} leçons terminées`,
              })}
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {L({
                pt: 'Estrutura de Estudo e Lições',
                en: 'Study Structure & Lessons',
                fr: "Structure d'étude et leçons",
              })}
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              {L({
                pt: 'Gere ou refine um plano modular ancorado nas suas fontes — toda a proposta do Tutor Kudu passa pela sua revisão em Aprovação (SCR-98).',
                en: 'Generate or refine a modular plan grounded in your sources — every Tutor Kudu proposal passes through your Approval review (SCR-98).',
                fr: 'Générez ou affinez un plan modulaire ancré dans vos sources — chaque proposition du Tuteur Kudu passe par votre validation dans Approbation (SCR-98).',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setAddingModule((v) => !v)}
            >
              {L({ pt: 'Adicionar módulo', en: 'Add module', fr: 'Ajouter un module' })}
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={isGeneratingProgram}
              disabled={linkedDocuments.length === 0}
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              onClick={() => onGenerateProgram(focusPrompt.trim() || undefined)}
            >
              {session.programModules.length > 0
                ? L({
                    pt: 'Propor refinamento com Tutor',
                    en: 'Propose refinement with Tutor',
                    fr: 'Proposer un ajustement avec le Tuteur',
                  })
                : L({
                    pt: 'Gerar Programa com Tutor',
                    en: 'Generate Program with Tutor',
                    fr: 'Générer le programme avec le Tuteur',
                  })}
            </Button>
          </div>
        </section>

        {/* Optional Focus Prompt for Tutor Program Generation */}
        {linkedDocuments.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3">
            <input
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder={L({
                pt: 'Opcional: indique um foco específico (ex: preparar prova trimestral, focar no capítulo 2...)',
                en: 'Optional: specify a focus (e.g., prepare for term exam, focus on chapter 2...)',
                fr: 'Facultatif : indiquez un objectif précis (ex. : préparer l’examen trimestriel, cibler le chapitre 2...)',
              })}
              className="h-9 flex-1 min-w-[220px] rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
            <Button
              size="sm"
              variant="secondary"
              loading={isGeneratingProgram}
              onClick={() => onGenerateProgram(focusPrompt.trim() || undefined)}
            >
              {L({
                pt: 'Gerar proposta (SCR-98)',
                en: 'Generate proposal (SCR-98)',
                fr: 'Générer la proposition (SCR-98)',
              })}
            </Button>
          </div>
        )}

        {/* Pending SCR-98 Program Proposal Banner */}
        {pendingProgramProposals.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-subtle)] px-4 py-3">
            <div className="text-xs text-[var(--color-text-primary)]">
              <strong>
                {L({
                  pt: 'Nova proposta de Programa Teórico pronta para aprovação:',
                  en: 'New Theoretical Program proposal ready for approval:',
                  fr: 'Nouvelle proposition de programme théorique prête pour approbation :',
                })}
              </strong>{' '}
              {pendingProgramProposals[0].title}
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={onOpenApprovals}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              {L({
                pt: 'Abrir Aprovação (SCR-98)',
                en: 'Open Approval (SCR-98)',
                fr: 'Ouvrir Approbation (SCR-98)',
              })}
            </Button>
          </div>
        )}

        {/* Manual Module Form */}
        {addingModule && (
          <form
            onSubmit={handleAddManualModule}
            className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
              {L({ pt: 'Novo módulo manual', en: 'New manual module', fr: 'Nouveau module manuel' })}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newModuleTitle}
                onChange={(e) => setNewModuleTitle(e.target.value)}
                placeholder={L({
                  pt: 'Título do módulo (ex: Módulo 1: Fundamentos)',
                  en: 'Module title (e.g., Module 1: Fundamentals)',
                  fr: 'Titre du module (ex. : Module 1 : Fondamentaux)',
                })}
                className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <input
                type="text"
                required
                value={newLessonTitle}
                onChange={(e) => setNewLessonTitle(e.target.value)}
                placeholder={L({
                  pt: 'Primeira lição (ex: 1.1 Conceito base)',
                  en: 'First lesson (e.g., 1.1 Core concept)',
                  fr: 'Première leçon (ex. : 1.1 Concept clé)',
                })}
                className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>
            <textarea
              rows={2}
              value={newLessonSummary}
              onChange={(e) => setNewLessonSummary(e.target.value)}
              placeholder={L({
                pt: 'Descrição curta da lição...',
                en: 'Short lesson description...',
                fr: 'Brève description de la leçon...',
              })}
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setAddingModule(false)}>
                {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
              </Button>
              <Button size="sm" variant="primary" type="submit">
                {L({ pt: 'Guardar módulo', en: 'Save module', fr: 'Enregistrer le module' })}
              </Button>
            </div>
          </form>
        )}

        {/* Modules List or Empty State */}
        {session.programModules.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-8 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
            <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Ainda não existe um Programa Teórico aprovado',
                en: 'No approved Theoretical Program yet',
                fr: 'Aucun programme théorique approuvé pour le moment',
              })}
            </h3>
            <p className="mt-1.5 mx-auto max-w-lg text-xs leading-relaxed text-[var(--color-text-secondary)]">
              {linkedDocuments.length > 0
                ? L({
                    pt: 'Peça ao Tutor Kudu para estruturar módulos e lições a partir dos seus documentos vinculados. Poderá rever e aprovar o resultado antes de o guardar.',
                    en: 'Ask Tutor Kudu to structure modules and lessons from your linked documents. You can review and approve the result before saving it.',
                    fr: 'Demandez au Tuteur Kudu de structurer des modules et des leçons à partir de vos documents liés. Vous pourrez examiner et approuver le résultat avant de l’enregistrer.',
                  })
                : L({
                    pt: 'Vincule pelo menos um documento PDF ou TXT da Smart Library para gerar um plano de estudo ancorado nas suas fontes.',
                    en: 'Link at least one PDF or TXT document from Smart Library to generate a study plan grounded in your sources.',
                    fr: 'Associez au moins un document PDF ou TXT de la Smart Library pour générer un plan d’étude ancré dans vos sources.',
                  })}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {linkedDocuments.length === 0 ? (
                <Button size="sm" variant="primary" onClick={onOpenAddSources}>
                  {L({ pt: 'Adicionar Fontes', en: 'Add Sources', fr: 'Ajouter des sources' })}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  loading={isGeneratingProgram}
                  leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                  onClick={() => onGenerateProgram()}
                >
                  {L({
                    pt: 'Gerar Programa Teórico agora',
                    en: 'Generate Theoretical Program now',
                    fr: 'Générer le programme théorique maintenant',
                  })}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {session.programModules.map((mod) => (
              <section
                key={mod.id}
                className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-5 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-navy)] font-mono text-xs font-bold text-white tabular-nums">
                      0{mod.index}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-[var(--color-text-primary)]">
                        {mod.title}
                      </h3>
                      <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
                        {L({
                          pt: `${mod.lessons.length} ${mod.lessons.length === 1 ? 'lição' : 'lições'} · ${mod.durationLabel} · Bloom: ${mod.bloomLevel}`,
                          en: `${mod.lessons.length} ${mod.lessons.length === 1 ? 'lesson' : 'lessons'} · ${mod.durationLabel} · Bloom: ${mod.bloomLevel}`,
                          fr: `${mod.lessons.length} ${mod.lessons.length === 1 ? 'leçon' : 'leçons'} · ${mod.durationLabel} · Bloom : ${mod.bloomLevel}`,
                        })}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-[var(--color-border-default)]">
                  {mod.lessons.map((lesson) => {
                    const isDone = lesson.status === 'completed';
                    const lessonCitations = lesson.citationIds
                      .map((id) => citationById.get(id))
                      .filter((c): c is StudioCitation => Boolean(c));

                    return (
                      <div key={lesson.id} className="p-5 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => handleToggleLessonComplete(mod.id, lesson.id)}
                            className="flex items-start gap-2.5 text-left cursor-pointer"
                          >
                            {isDone ? (
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-status-success)]" />
                            ) : (
                              <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-text-muted)] hover:text-[var(--color-action-primary)]" />
                            )}
                            <span
                              className={`text-sm font-bold ${
                                isDone
                                  ? 'line-through text-[var(--color-text-muted)]'
                                  : 'text-[var(--color-text-primary)]'
                              }`}
                            >
                              {lesson.title}
                            </span>
                          </button>

                          <span className="shrink-0 font-mono text-[11px] text-[var(--color-text-muted)]">
                            {isDone
                              ? L({ pt: 'Concluída', en: 'Completed', fr: 'Terminée' })
                              : L({ pt: 'Aprovada', en: 'Approved', fr: 'Approuvée' })}
                          </span>
                        </div>

                        {lesson.objectives.length > 0 && (
                          <p className="text-xs text-[var(--color-text-muted)]">
                            {L({ pt: 'Objectivos:', en: 'Objectives:', fr: 'Objectifs :' })}{' '}
                            {lesson.objectives.join(' · ')}
                          </p>
                        )}

                        <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                          {lesson.summary}
                        </p>

                        {lesson.practiceActivity && (
                          <div className="rounded-xl bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--color-text-secondary)]">
                            <strong className="text-[var(--color-text-primary)]">
                              {L({
                                pt: 'Actividade prática:',
                                en: 'Practice activity:',
                                fr: 'Activité pratique :',
                              })}
                            </strong>{' '}
                            {lesson.practiceActivity}
                          </div>
                        )}

                        {lessonCitations.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {lessonCitations.map((cit) => (
                              <button
                                key={cit.id}
                                type="button"
                                onClick={() => onOpenCitation(cit)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] cursor-pointer"
                              >
                                <BookOpen className="h-3 w-3" />
                                <span className="truncate max-w-[180px]">{cit.documentTitle}</span>
                                <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                                  {pageAbbrev} {cit.pageNumber}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
