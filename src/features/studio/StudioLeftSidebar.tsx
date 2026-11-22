import React from 'react';
import {
  BookOpen,
  Brain,
  CheckCircle2,
  FileText,
  FolderOpen,
  GitCompare,
  Headphones,
  Layers,
  Lightbulb,
  Network,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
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

const ARTIFACT_LABELS: Record<StudioArtifact['kind'], string> = {
  summary: 'Síntese',
  note: 'Nota',
  exercise: 'Exercício',
  program_snapshot: 'Programa',
};

const VALIDATION_SHORT: Record<ArtifactValidationStatus, { label: string; cls: string }> = {
  ai_draft: {
    label: 'Rascunho IA',
    cls: 'text-amber-700 dark:text-amber-300',
  },
  user_edited: {
    label: 'Editado',
    cls: 'text-sky-700 dark:text-sky-300',
  },
  user_validated: {
    label: 'Validado',
    cls: 'text-emerald-700 dark:text-emerald-300',
  },
};

function describeActiveProfile(user: UserProfile | null): string {
  if (!user) return 'Perfil padrão';
  if (user.profileType === 'general_education') {
    const sc = user.onboarding.schoolContext;
    const style =
      sc.explanationStyle === 'step_by_step'
        ? 'Passo a passo'
        : sc.explanationStyle === 'exam_focused'
          ? 'Foco em exames'
          : 'Equilibrado';
    return `${sc.gradeLevel} · ${style}`;
  }
  if (user.profileType === 'university') {
    return user.courseOrFocus || 'Ensino Superior';
  }
  if (user.profileType === 'professional') {
    return user.courseOrFocus || 'Profissional';
  }
  return 'Autodidata';
}

/**
 * Left column of SCR-23 Learning Studio Desktop Workbench:
 * - Active Workspace summary
 * - Linked Smart Library Sources (click to open in SCR-12 Reading Workspace)
 * - Generated F3 Document Intelligence Modules (with real validation state)
 * - Persistent Saved Artifacts
 * - Real Session Counters
 */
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
      label: 'Análise & Síntese',
      icon: <Sparkles className="h-3.5 w-3.5" />,
      status: intel?.analysis?.validationStatus,
      ready: Boolean(intel?.analysis),
    },
    {
      tab: 'summary',
      label: 'Resumo 3 Níveis',
      icon: <Layers className="h-3.5 w-3.5" />,
      status: intel?.layeredSummary?.validationStatus,
      ready: Boolean(intel?.layeredSummary),
    },
    {
      tab: 'comparison',
      label: 'Matriz Comparativa',
      icon: <GitCompare className="h-3.5 w-3.5" />,
      status: intel?.comparisonMatrix?.validationStatus,
      ready: Boolean(intel?.comparisonMatrix),
    },
    {
      tab: 'examples',
      label: 'Casos Práticos',
      icon: <Lightbulb className="h-3.5 w-3.5" />,
      status: intel?.practicalExamples?.validationStatus,
      ready: Boolean(intel?.practicalExamples),
    },
    {
      tab: 'mindmap',
      label: 'Mapa Mental',
      icon: <Brain className="h-3.5 w-3.5" />,
      status: intel?.mindMap?.validationStatus,
      ready: Boolean(intel?.mindMap),
    },
    {
      tab: 'semantic',
      label: 'Proximidade Semântica',
      icon: <Network className="h-3.5 w-3.5" />,
      status: intel?.semanticGraph?.validationStatus,
      ready: Boolean(intel?.semanticGraph),
    },
    {
      tab: 'ontology',
      label: 'Grafo Ontológico',
      icon: <Network className="h-3.5 w-3.5" />,
      status: intel?.ontologyGraph?.validationStatus,
      ready: Boolean(intel?.ontologyGraph),
    },
    {
      tab: 'listen',
      label: 'Modo Ouvir',
      icon: <Headphones className="h-3.5 w-3.5" />,
      ready: Boolean(intel?.listenScript),
    },
  ];

  const generatedIntelItems = intelligenceItems.filter((item) => item.ready);

  return (
    <aside
      aria-label="Fontes e artefactos do Estúdio"
      className="flex h-full w-full flex-col border-r border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]"
    >
      {/* Workspace Header Block */}
      <div className="border-b border-[var(--color-border-default)] px-4 py-3.5">
        <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
          Workspace activo
        </p>
        <h2 className="mt-0.5 truncate text-sm font-bold text-[var(--color-text-primary)]">
          {workspaceName}
        </h2>
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
          {describeActiveProfile(user)}
        </p>
        {user?.safetyProfile?.minorSafeMode && (
          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-status-success)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Modo Seguro activo</span>
          </div>
        )}
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 overflow-y-auto px-3 py-3.5 space-y-5">
        {/* Section 1: Linked Smart Library Sources */}
        <section aria-label="Fontes vinculadas">
          <div className="flex items-center justify-between px-1 mb-2">
            <span className="text-xs font-semibold text-[var(--color-text-primary)]">
              Smart Library ({linkedDocuments.length})
            </span>
            <button
              type="button"
              onClick={onOpenAddSources}
              title="Gerir fontes da Smart Library"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Fontes</span>
            </button>
          </div>

          {linkedDocuments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-3 text-center">
              <p className="text-xs text-[var(--color-text-secondary)]">
                Nenhuma fonte vinculada ainda.
              </p>
              <button
                type="button"
                onClick={onOpenAddSources}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Adicionar Fontes</span>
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
                        {doc.format.toUpperCase()} · {doc.pageCount ?? 1} pág. ·{' '}
                        {doc.wordCount.toLocaleString('pt-PT')} pal.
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
                <span>Gerir fontes ligadas</span>
              </button>
            </div>
          )}
        </section>

        {/* Section 2: Generated F3 Knowledge Structures */}
        {onJumpToTab && (
          <section aria-label="Conhecimento estruturado gerado">
            <div className="flex items-center justify-between px-1 mb-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                Conhecimento Estruturado ({generatedIntelItems.length})
              </span>
            </div>

            {generatedIntelItems.length === 0 ? (
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/70 p-3">
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  Explore <strong>Estudar</strong>, <strong>Analisar</strong> ou{' '}
                  <strong>Grafos</strong> para transformar os seus documentos em resumos, matrizes
                  e mapas validáveis.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {generatedIntelItems.map((item) => {
                  const isCurrent = activeTab === item.tab;
                  const meta = item.status ? VALIDATION_SHORT[item.status] : null;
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
                          Pronto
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
        <section aria-label="Artefactos guardados">
          <div className="flex items-center justify-between px-1 mb-2">
            <span className="text-xs font-semibold text-[var(--color-text-primary)]">
              Artefactos guardados ({session.artifacts.length})
            </span>
          </div>

          {session.artifacts.length === 0 ? (
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/70 p-3">
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                Guarde respostas úteis do Tutor Kudu ou aprove o Programa Teórico para criar
                artefactos reutilizáveis nesta sessão.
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
                        {ARTIFACT_LABELS[art.kind]} · {art.citationIds.length} citaç.
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteArtifact(art.id)}
                    title="Eliminar artefacto"
                    aria-label={`Eliminar artefacto ${art.title}`}
                    className="rounded p-1 text-[var(--color-text-muted)] opacity-0 group-hover:opacity-100 hover:text-[var(--color-status-error)] focus:opacity-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 4: Real Session Counters (No fabricated telemetry) */}
        <section
          aria-label="Resumo da sessão"
          className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 space-y-2"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
            <FolderOpen className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span>Estado da sessão</span>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1.5">
              <dt className="text-[10px] text-[var(--color-text-muted)]">Citações</dt>
              <dd className="font-mono text-sm font-bold tabular-nums text-[var(--color-text-primary)]">
                {session.citations.length}
              </dd>
            </div>
            <div className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1.5">
              <dt className="text-[10px] text-[var(--color-text-muted)]">Notas</dt>
              <dd className="font-mono text-sm font-bold tabular-nums text-[var(--color-text-primary)]">
                {session.notes.length}
              </dd>
            </div>
          </dl>
          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] pt-1 border-t border-[var(--color-border-default)]">
            <span className="inline-flex items-center gap-1">
              <BookOpen className="h-3 w-3" />
              <span>Mensagens guardadas</span>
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
