import React from 'react';
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderOpen,
  GitCompare,
  GraduationCap,
  Headphones,
  Layers,
  Lightbulb,
  Network,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatNumber, pickLocale, type AppLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  ArtifactValidationStatus,
  CanonicalStudioTabId,
  LibraryDocument,
  StudioArtifact,
  StudioSession,
  UserProfile,
} from '@/src/types/contracts';

interface StudioLeftSidebarProps {
  workspaceName: string;
  session: StudioSession;
  linkedDocuments: LibraryDocument[];
  user: UserProfile | null;
  activeTab?: CanonicalStudioTabId;
  onOpenAddSources: () => void;
  onSelectDocument: (docId: string) => void;
  onSelectArtifact: (artifact: StudioArtifact) => void;
  onDeleteArtifact: (artifactId: string) => void;
  onJumpToTab?: (tab: CanonicalStudioTabId) => void;
}

function getArtifactLabel(kind: StudioArtifact['kind'], locale: AppLocale): string {
  const map: Record<StudioArtifact['kind'], { pt: string; en: string; fr: string }> = {
    summary: { pt: 'Síntese', en: 'Summary', fr: 'Synthèse' },
    note: { pt: 'Nota', en: 'Note', fr: 'Note' },
    exercise: { pt: 'Exercício', en: 'Exercise', fr: 'Exercice' },
    program_snapshot: { pt: 'Programa', en: 'Program', fr: 'Programme' },
    voice_summary: { pt: 'Voz', en: 'Voice', fr: 'Voix' },
    socratic_summary: { pt: 'Síntese Socrática', en: 'Socratic Summary', fr: 'Synthèse Socratique' },
  };
  return pickLocale(locale, map[kind]);
}

function getValidationShort(status: ArtifactValidationStatus, locale: AppLocale): { label: string; cls: string } {
  const L = <T,>(m: { pt: T; en: T; fr: T }) => pickLocale(locale, m);
  if (status === 'user_validated') {
    return {
      label: L({ pt: 'Validado', en: 'Validated', fr: 'Validé' }),
      cls: 'text-emerald-700 dark:text-emerald-300',
    };
  }
  if (status === 'user_edited') {
    return {
      label: L({ pt: 'Editado', en: 'Edited', fr: 'Modifié' }),
      cls: 'text-sky-700 dark:text-sky-300',
    };
  }
  return {
    label: L({ pt: 'Rascunho IA', en: 'AI Draft', fr: 'Brouillon IA' }),
    cls: 'text-amber-700 dark:text-amber-300',
  };
}

function describeActiveProfile(user: UserProfile | null, locale: AppLocale): string {
  const L = <T,>(m: { pt: T; en: T; fr: T }) => pickLocale(locale, m);
  if (!user) return L({ pt: 'Perfil padrão', en: 'Default profile', fr: 'Profil par défaut' });
  if (user.profileType === 'general_education') {
    const sc = user.onboarding.schoolContext;
    const style =
      sc.explanationStyle === 'step_by_step'
        ? L({ pt: 'Passo a passo', en: 'Step by step', fr: 'Étape par étape' })
        : sc.explanationStyle === 'exam_focused'
          ? L({ pt: 'Foco em exames', en: 'Exam focused', fr: 'Axé examens' })
          : L({ pt: 'Equilibrado', en: 'Balanced', fr: 'Équilibré' });
    return `${sc.gradeLevel} · ${style}`;
  }
  if (user.profileType === 'university') {
    return user.courseOrFocus || L({ pt: 'Ensino Superior', en: 'Higher Education', fr: 'Enseignement supérieur' });
  }
  if (user.profileType === 'professional') {
    return user.courseOrFocus || L({ pt: 'Profissional', en: 'Professional', fr: 'Professionnel' });
  }
  return L({ pt: 'Autodidata', en: 'Self-Learner', fr: 'Autodidacte' });
}

export function StudioLeftSidebar({
  workspaceName,
  session,
  linkedDocuments,
  user,
  activeTab,
  onOpenAddSources,
  onSelectDocument,
  onSelectArtifact,
  onDeleteArtifact,
  onJumpToTab,
}: StudioLeftSidebarProps) {
  const { locale, t } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const intel = session.intelligence;
  const intelligenceItems: Array<{
    tab: CanonicalStudioTabId;
    label: string;
    icon: React.ReactNode;
    status?: ArtifactValidationStatus;
    ready: boolean;
  }> = [
    {
      tab: 'analysis',
      label: t('studio.sub.analysis'),
      icon: <Sparkles className="h-3.5 w-3.5" />,
      status: intel?.analysis?.validationStatus,
      ready: Boolean(intel?.analysis),
    },
    {
      tab: 'summary',
      label: t('studio.sub.summary'),
      icon: <Layers className="h-3.5 w-3.5" />,
      status: intel?.layeredSummary?.validationStatus,
      ready: Boolean(intel?.layeredSummary),
    },
    {
      tab: 'comparison',
      label: t('studio.sub.comparison'),
      icon: <GitCompare className="h-3.5 w-3.5" />,
      status: intel?.comparisonMatrix?.validationStatus,
      ready: Boolean(intel?.comparisonMatrix),
    },
    {
      tab: 'examples',
      label: t('studio.sub.examples'),
      icon: <Lightbulb className="h-3.5 w-3.5" />,
      status: intel?.practicalExamples?.validationStatus,
      ready: Boolean(intel?.practicalExamples),
    },
    {
      tab: 'mindmap',
      label: L({ pt: 'Mapa Mental', en: 'Mind Map', fr: 'Carte mentale' }),
      icon: <Brain className="h-3.5 w-3.5" />,
      status: intel?.mindMap?.validationStatus,
      ready: Boolean(intel?.mindMap),
    },
    {
      tab: 'semantic',
      label: t('studio.sub.semantic'),
      icon: <Network className="h-3.5 w-3.5" />,
      status: intel?.semanticGraph?.validationStatus,
      ready: Boolean(intel?.semanticGraph),
    },
    {
      tab: 'ontology',
      label: t('studio.sub.ontology'),
      icon: <Network className="h-3.5 w-3.5" />,
      status: intel?.ontologyGraph?.validationStatus,
      ready: Boolean(intel?.ontologyGraph),
    },
    {
      tab: 'listen',
      label: t('studio.sub.listen'),
      icon: <Headphones className="h-3.5 w-3.5" />,
      ready: Boolean(intel?.listenScript),
    },
  ];

  const generatedIntelItems = intelligenceItems.filter((item) => item.ready);

  return (
    <aside
      aria-label={L({
        pt: 'Fontes e artefactos do Estúdio',
        en: 'Studio sources and artifacts',
        fr: 'Sources et artefacts du Studio',
      })}
      className="flex h-full w-full flex-col border-r border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]"
    >
      {/* Workspace Header Block */}
      <div className="border-b border-[var(--color-border-default)] px-4 py-3.5">
        <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
          {L({ pt: 'Workspace activo', en: 'Active workspace', fr: 'Espace actif' })}
        </p>
        <h2 className="mt-0.5 truncate text-sm font-bold text-[var(--color-text-primary)]">
          {workspaceName}
        </h2>
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
          {describeActiveProfile(user, locale)}
        </p>
        {user?.safetyProfile?.minorSafeMode && (
          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-status-success)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{L({ pt: 'Modo Seguro activo', en: 'Safe Mode active', fr: 'Mode sûr actif' })}</span>
          </div>
        )}
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 overflow-y-auto px-3 py-3.5 space-y-5">
        {/* Section 1: Linked Smart Library Sources */}
        <section aria-label={L({ pt: 'Fontes vinculadas', en: 'Linked sources', fr: 'Sources liées' })}>
          <div className="flex items-center justify-between px-1 mb-2">
            <span className="text-xs font-semibold text-[var(--color-text-primary)]">
              Smart Library ({linkedDocuments.length})
            </span>
            <button
              type="button"
              onClick={onOpenAddSources}
              title={L({
                pt: 'Gerir fontes da Smart Library',
                en: 'Manage Smart Library sources',
                fr: 'Gérer les sources de la Smart Library',
              })}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{L({ pt: 'Fontes', en: 'Sources', fr: 'Sources' })}</span>
            </button>
          </div>

          {linkedDocuments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-3 text-center">
              <p className="text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Nenhuma fonte vinculada ainda.',
                  en: 'No sources linked yet.',
                  fr: 'Aucune source liée pour l’instant.',
                })}
              </p>
              <button
                type="button"
                onClick={onOpenAddSources}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{L({ pt: 'Adicionar Fontes', en: 'Add Sources', fr: 'Ajouter des sources' })}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              {linkedDocuments.map((doc) => {
                const isActive = session.activeDocumentId === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onSelectDocument(doc.id)}
                    className={`group flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] shadow-2xs'
                        : 'border-transparent bg-[var(--color-bg-surface)]/70 hover:border-[var(--color-border-default)] hover:bg-[var(--color-bg-surface)]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        isActive
                          ? 'bg-[var(--color-action-primary)] text-white'
                          : 'bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                        {doc.title}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-[var(--color-text-muted)]">
                        {doc.format.toUpperCase()} · {doc.pageCount ?? 1}{' '}
                        {doc.format === 'xlsx'
                          ? L({ pt: 'folhas', en: 'sheets', fr: 'feuilles' })
                          : doc.format === 'pptx'
                            ? L({ pt: 'diap.', en: 'slides', fr: 'diapos' })
                            : L({ pt: 'pág.', en: 'p.', fr: 'p.' })}{' '}
                        · {formatNumber(doc.wordCount, locale)}{' '}
                        {L({ pt: 'pal.', en: 'words', fr: 'mots' })}
                      </p>
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={onOpenAddSources}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs font-medium text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {L({
                    pt: 'Gerir fontes ligadas',
                    en: 'Manage linked sources',
                    fr: 'Gérer les sources liées',
                  })}
                </span>
              </button>
            </div>
          )}
        </section>

        {/* Section 2: Generated F3 Knowledge Structures */}
        {onJumpToTab && (
          <section
            aria-label={L({
              pt: 'Conhecimento estruturado gerado',
              en: 'Generated structured knowledge',
              fr: 'Connaissances structurées générées',
            })}
          >
            <div className="flex items-center justify-between px-1 mb-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: `Conhecimento Estruturado (${generatedIntelItems.length})`,
                  en: `Structured Knowledge (${generatedIntelItems.length})`,
                  fr: `Connaissances structurées (${generatedIntelItems.length})`,
                })}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onJumpToTab('courses')}
              className={`mb-2 flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                activeTab === 'courses'
                  ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] shadow-2xs'
                  : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/80 hover:border-[var(--color-action-primary)]/50'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
                <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                <span className="truncate">
                  {L({
                    pt: 'AI Course Builder',
                    en: 'AI Course Builder',
                    fr: 'AI Course Builder',
                  })}
                </span>
              </span>
              <span className="font-mono text-[10px] font-semibold text-[var(--color-action-primary)] shrink-0">
                SCR-24
              </span>
            </button>

            <div className="mb-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onJumpToTab('flashcards')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'flashcards'
                    ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-2xs'
                    : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/80 text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)]/50'
                }`}
              >
                <Layers className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                <span className="truncate">{t('studio.sub.flashcards')}</span>
              </button>
              <button
                type="button"
                onClick={() => onJumpToTab('quiz')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'quiz'
                    ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-2xs'
                    : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/80 text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)]/50'
                }`}
              >
                <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                <span className="truncate">{L({ pt: 'Quiz', en: 'Quiz', fr: 'Quiz' })}</span>
              </button>
            </div>

            {generatedIntelItems.length === 0 ? (
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/70 p-3">
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Explore Estudar, Analisar ou Grafos para transformar os seus documentos em resumos, matrizes e mapas validáveis.',
                    en: 'Explore Study, Analyze, or Graphs to turn your documents into summaries, matrices, and verifiable maps.',
                    fr: 'Explorez Étudier, Analyser ou Graphes pour transformer vos documents en résumés, matrices et cartes validables.',
                  })}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {generatedIntelItems.map((item) => {
                  const isCurrent = activeTab === item.tab;
                  const meta = item.status ? getValidationShort(item.status, locale) : null;
                  return (
                    <button
                      key={item.tab}
                      type="button"
                      onClick={() => onJumpToTab(item.tab)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] shadow-2xs'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/70 hover:border-[var(--color-action-primary)]/50'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
                        <span className="text-[var(--color-action-primary)] shrink-0">
                          {item.icon}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {meta ? (
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 font-mono text-[10px] font-semibold ${meta.cls}`}
                        >
                          {item.status === 'user_validated' && (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          {meta.label}
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                          {L({ pt: 'Pronto', en: 'Ready', fr: 'Prêt' })}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Section 3: Saved Studio Artifacts */}
        <section
          aria-label={L({ pt: 'Artefactos guardados', en: 'Saved artifacts', fr: 'Artefacts enregistrés' })}
        >
          <div className="flex items-center justify-between px-1 mb-2">
            <span className="text-xs font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: `Artefactos guardados (${session.artifacts.length})`,
                en: `Saved artifacts (${session.artifacts.length})`,
                fr: `Artefacts enregistrés (${session.artifacts.length})`,
              })}
            </span>
          </div>

          {session.artifacts.length === 0 ? (
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/70 p-3">
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Guarde respostas úteis do Tutor Kudu ou aprove o Programa Teórico para criar artefactos reutilizáveis nesta sessão.',
                  en: 'Save helpful Tutor Kudu answers or approve a Study Program to build reusable artifacts in this session.',
                  fr: 'Enregistrez les réponses utiles de Tuteur Kudu ou approuvez le Programme théorique pour créer des artefacts réutilisables.',
                })}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {session.artifacts.map((art) => (
                <div
                  key={art.id}
                  className="group flex items-start gap-2 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 py-2 hover:border-[var(--color-action-primary)]/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectArtifact(art)}
                    className="flex min-w-0 flex-1 items-start gap-2 text-left cursor-pointer"
                  >
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                        {art.title}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[var(--color-text-muted)]">
                        {getArtifactLabel(art.kind, locale)} · {art.citationIds.length}{' '}
                        {L({ pt: 'citaç.', en: 'cit.', fr: 'cit.' })}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteArtifact(art.id)}
                    title={L({ pt: 'Eliminar artefacto', en: 'Delete artifact', fr: 'Supprimer l’artefact' })}
                    aria-label={L({
                      pt: `Eliminar artefacto ${art.title}`,
                      en: `Delete artifact ${art.title}`,
                      fr: `Supprimer l’artefact ${art.title}`,
                    })}
                    className="rounded p-1 text-[var(--color-text-muted)] opacity-0 group-hover:opacity-100 hover:text-[var(--color-status-error)] focus:opacity-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 4: Real Session Counters */}
        <section
          aria-label={L({ pt: 'Resumo da sessão', en: 'Session summary', fr: 'Résumé de session' })}
          className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 space-y-2"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
            <FolderOpen className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span>{L({ pt: 'Estado da sessão', en: 'Session status', fr: 'État de la session' })}</span>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1.5">
              <dt className="text-[10px] text-[var(--color-text-muted)]">
                {L({ pt: 'Citações', en: 'Citations', fr: 'Citations' })}
              </dt>
              <dd className="font-mono text-sm font-bold tabular-nums text-[var(--color-text-primary)]">
                {session.citations.length}
              </dd>
            </div>
            <div className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1.5">
              <dt className="text-[10px] text-[var(--color-text-muted)]">
                {L({ pt: 'Notas', en: 'Notes', fr: 'Notes' })}
              </dt>
              <dd className="font-mono text-sm font-bold tabular-nums text-[var(--color-text-primary)]">
                {session.notes.length}
              </dd>
            </div>
          </dl>
          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] pt-1 border-t border-[var(--color-border-default)]">
            <span className="inline-flex items-center gap-1">
              <BookOpen className="h-3 w-3" />
              <span>
                {L({ pt: 'Mensagens guardadas', en: 'Saved messages', fr: 'Messages enregistrés' })}
              </span>
            </span>
            <span className="font-mono tabular-nums font-semibold text-[var(--color-text-primary)]">
              {session.messages.length}
            </span>
          </div>
        </section>
      </div>
    </aside>
  );
}
