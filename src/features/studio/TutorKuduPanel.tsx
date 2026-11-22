import React, { useEffect, useRef } from 'react';
import {
  BookmarkPlus,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import type {
  LibraryDocument,
  StudioChatMessage,
  StudioCitation,
  StudioSession,
  TutorActionKind,
  TutorDockState,
  UserProfile,
} from '@/src/types/contracts';

interface TutorKuduPanelProps {
  dockState: TutorDockState;
  onChangeDockState: (state: TutorDockState) => void;
  session: StudioSession;
  linkedDocuments: LibraryDocument[];
  user: UserProfile | null;
  draft: string;
  onChangeDraft: (val: string) => void;
  isAsking: boolean;
  isGeneratingProposal: boolean;
  onAsk: (params: { message: string; actionKind?: TutorActionKind }) => Promise<void>;
  onOpenCitation: (citation: StudioCitation) => void;
  onSaveMessageArtifact: (message: StudioChatMessage) => Promise<void>;
  onGenerateProgram: () => Promise<void>;
  onGenerateOverview: () => Promise<void>;
}

const PEDAGOGICAL_PROMPTS: Array<{
  id: string;
  label: string;
  prompt: string;
  actionKind: TutorActionKind;
}> = [
  {
    id: 'summarize',
    label: 'Resumir fonte',
    prompt: 'Faz um resumo estruturado dos principais conceitos das fontes ligadas.',
    actionKind: 'summarize',
  },
  {
    id: 'simplify',
    label: 'Explicar mais simples',
    prompt: 'Explica o conceito central deste material de forma mais simples e passo a passo.',
    actionKind: 'simplify',
  },
  {
    id: 'example',
    label: 'Dar exemplos',
    prompt: 'Apresenta exemplos práticos para ilustrar as ideias principais da fonte activa.',
    actionKind: 'example',
  },
  {
    id: 'exercise',
    label: 'Criar exercícios',
    prompt: 'Cria 3 exercícios práticos baseados nos documentos ligados para testar o que aprendi.',
    actionKind: 'exercise',
  },
];

function formatMessageTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-PT', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

/**
 * SCR-26 — Split-View Tutor Kudu Dock (Expanded / Compact / Collapsed)
 * Features Deep Navy header (#131B2E), live Execution Tracker, profile & Minor Safe Mode
 * visibility, clickable Citation Badges jumping straight into SCR-12 Reading Workspace,
 * artifact saving, and pedagogical quick actions.
 */
export function TutorKuduPanel({
  dockState,
  onChangeDockState,
  session,
  linkedDocuments,
  user,
  draft,
  onChangeDraft,
  isAsking,
  isGeneratingProposal,
  onAsk,
  onOpenCitation,
  onSaveMessageArtifact,
  onGenerateProgram,
  onGenerateOverview,
}: TutorKuduPanelProps) {
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session.messages.length, isAsking]);

  const latestTutorMsg = [...session.messages].reverse().find((m) => m.role === 'tutor');

  if (dockState === 'collapsed') {
    return (
      <div className="hidden lg:flex shrink-0 flex-col items-center border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-3 px-1.5">
        <button
          type="button"
          onClick={() => onChangeDockState('expanded')}
          title="Abrir Tutor Kudu"
          aria-label="Abrir Tutor Kudu"
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-bg-navy)] text-[#39B8FD] hover:opacity-90 cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (dockState === 'compact') {
    return (
      <aside
        aria-label="Tutor Kudu (compacto)"
        className="hidden lg:flex w-16 shrink-0 flex-col items-center justify-between border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-3"
      >
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeDockState('expanded')}
            title="Expandir Tutor Kudu"
            aria-label="Expandir Tutor Kudu"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-bg-navy)] text-[#39B8FD] hover:opacity-90 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
          </button>
          <span className="text-[10px] font-semibold text-[var(--color-text-muted)]">Kudu</span>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeDockState('expanded')}
            title="Expandir painel"
            aria-label="Expandir painel"
            className="rounded-lg p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChangeDockState('collapsed')}
            title="Recolher painel"
            aria-label="Recolher painel"
            className="rounded-lg p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <PanelRightClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </aside>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isAsking) return;
    onChangeDraft('');
    await onAsk({ message: cleaned, actionKind: 'chat' });
  };

  return (
    <aside
      aria-label="Tutor Kudu Split-View"
      className="flex h-full w-full lg:w-[370px] xl:w-[400px] shrink-0 flex-col border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)]"
    >
      {/* Deep Navy Header matching SCR-26 */}
      <div className="flex h-14 shrink-0 items-center justify-between bg-[var(--color-bg-navy)] px-4 text-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#006591] text-white">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-white">Tutor Kudu</h2>
            <p className="truncate text-[11px] text-slate-300">
              {linkedDocuments.length > 0
                ? `Modo híbrido · ${linkedDocuments.length} fonte${linkedDocuments.length > 1 ? 's' : ''}`
                : 'Modo pedagógico geral'}
            </p>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeDockState('compact')}
            title="Modo compacto"
            aria-label="Reduzir para modo compacto"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChangeDockState('collapsed')}
            title="Recolher Tutor Kudu"
            aria-label="Recolher Tutor Kudu"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Live Execution Tracker Strip */}
      <div className="shrink-0 border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-4 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[var(--color-text-primary)]">
            {isAsking
              ? 'Execução em curso...'
              : isGeneratingProposal
                ? 'A preparar proposta para aprovação...'
                : 'Rastreio de Execução'}
          </span>
          {user?.safetyProfile?.minorSafeMode && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--color-status-success)]">
              <ShieldCheck className="h-3 w-3" />
              <span>Modo Seguro</span>
            </span>
          )}
        </div>

        {isAsking ? (
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[var(--color-action-primary)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span>
              A consultar fontes ligadas e adaptar explicação ao seu perfil...
            </span>
          </div>
        ) : latestTutorMsg?.executionSteps && latestTutorMsg.executionSteps.length > 0 ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--color-text-secondary)]">
            {latestTutorMsg.executionSteps.map((step, i) => (
              <span key={step.id} className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 text-[var(--color-status-success)] shrink-0" />
                <span>{step.label.split(' ')[0]}</span>
                {i < latestTutorMsg.executionSteps!.length - 1 && (
                  <span className="text-[var(--color-text-muted)]" aria-hidden="true">
                    →
                  </span>
                )}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
            {linkedDocuments.length > 0
              ? 'Pergunte sobre os documentos ligados ou peça um resumo, exemplo ou exercício.'
              : 'Pode conversar em modo geral ou ligar PDFs/TXTs da Smart Library à esquerda.'}
          </p>
        )}
      </div>

      {/* Conversation History */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {session.messages.length === 0 ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5">
              <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                Olá{user?.name ? `, ${user.name.split(' ')[0]}` : ''}! Estou pronto para estudar contigo.
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {linkedDocuments.length > 0
                  ? `Tenho acesso a ${linkedDocuments.length} documento${linkedDocuments.length > 1 ? 's' : ''} vinculado${linkedDocuments.length > 1 ? 's' : ''} neste workspace. Cada resposta baseada nos teus materiais traz ligações directas para a passagem original.`
                  : 'Ainda não há documentos ligados a este workspace. Podes fazer qualquer pergunta de estudo agora ou adicionar PDFs/TXTs da tua Smart Library.'}
              </p>
            </div>

            {linkedDocuments.length > 0 && (
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3 space-y-2">
                <p className="text-[11px] font-semibold text-[var(--color-text-primary)]">
                  Acções rápidas no workspace
                </p>
                <button
                  type="button"
                  disabled={isGeneratingProposal || isAsking}
                  onClick={onGenerateOverview}
                  className="flex w-full items-center justify-between rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-left text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                >
                  <span>Gerar Visão Geral das fontes (SCR-27)</span>
                  <Sparkles className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                </button>
                <button
                  type="button"
                  disabled={isGeneratingProposal || isAsking}
                  onClick={onGenerateProgram}
                  className="flex w-full items-center justify-between rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-left text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                >
                  <span>Propor Programa Teórico (SCR-28 + SCR-98)</span>
                  <BookOpen className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                </button>
              </div>
            )}
          </div>
        ) : (
          session.messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div key={msg.id} className={isUser ? 'flex flex-col items-end' : 'space-y-2'}>
                <div className="flex items-center gap-2 text-[10px] text-[var(--color-text-muted)]">
                  <span className="font-semibold text-[var(--color-text-secondary)]">
                    {isUser ? user?.name?.split(' ')[0] || 'Tu' : 'Tutor Kudu'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatMessageTime(msg.createdAt)}</span>
                  {!isUser && msg.groundingMode === 'grounded' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[var(--color-action-primary)]">
                        Ancorado nas fontes
                      </span>
                    </>
                  )}
                  {!isUser && msg.groundingMode === 'general' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Conhecimento geral</span>
                    </>
                  )}
                </div>

                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? 'max-w-[92%] bg-[var(--color-bg-navy)] text-white'
                      : 'w-full border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]'
                  }`}
                >
                  {msg.content}
                </div>

                {/* Verified Clickable Citation Badges */}
                {!isUser && msg.citations.length > 0 && (
                  <div className="space-y-1.5 pt-0.5">
                    <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                      Fontes verificadas — clique para abrir a passagem no leitor:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.citations.map((cit, idx) => (
                        <button
                          key={cit.id}
                          type="button"
                          onClick={() => onOpenCitation(cit)}
                          className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 py-1 text-left text-[11px] font-medium text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] transition-colors cursor-pointer"
                        >
                          <BookOpen className="h-3 w-3 shrink-0" />
                          <span className="truncate max-w-[170px]">
                            [C{idx + 1}] {cit.documentTitle}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--color-text-muted)]">
                            Pág. {cit.pageNumber}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Save Response as Persistent Artifact */}
                {!isUser && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10px] text-[var(--color-text-muted)] truncate max-w-[200px]">
                      {msg.profileContextLabel || ''}
                    </span>
                    <button
                      type="button"
                      disabled={Boolean(msg.savedArtifactId)}
                      onClick={() => onSaveMessageArtifact(msg)}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                        msg.savedArtifactId
                          ? 'text-[var(--color-status-success)] cursor-default'
                          : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-action-primary)] cursor-pointer'
                      }`}
                    >
                      {msg.savedArtifactId ? (
                        <>
                          <Check className="h-3 w-3" />
                          <span>Guardado como artefacto</span>
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3 w-3" />
                          <span>Guardar artefacto</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}

        {isAsking && (
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--color-action-primary)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Tutor Kudu está a formular a resposta...</span>
            </div>
            <div className="h-2.5 w-4/5 animate-pulse rounded bg-[var(--color-bg-container)]" />
            <div className="h-2.5 w-3/5 animate-pulse rounded bg-[var(--color-bg-container)]" />
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Pedagogical Quick Actions & Composer */}
      <div className="shrink-0 border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {PEDAGOGICAL_PROMPTS.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={isAsking}
              onClick={() => onAsk({ message: item.prompt, actionKind: item.actionKind })}
              className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-end gap-2">
          <label htmlFor="studio-tutor-input" className="sr-only">
            Perguntar ao Tutor Kudu
          </label>
          <textarea
            id="studio-tutor-input"
            rows={2}
            value={draft}
            onChange={(e) => onChangeDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (draft.trim() && !isAsking) {
                  void handleSubmit(e);
                }
              }
            }}
            placeholder={
              linkedDocuments.length > 0
                ? 'Pergunte ao Tutor Kudu sobre os documentos ou peça um exercício...'
                : 'Escreva uma pergunta de estudo ao Tutor Kudu...'
            }
            className="flex-1 resize-none rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
          />
          <Button
            type="submit"
            size="sm"
            variant="primary"
            disabled={!draft.trim() || isAsking}
            aria-label="Enviar pergunta ao Tutor Kudu"
            className="h-10 px-3"
          >
            <Send className="h-3.5 w-3.5" />
          </Button>
        </form>
      </div>
    </aside>
  );
}
