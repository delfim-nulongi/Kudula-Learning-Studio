import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  FileText,
  Lightbulb,
  Pin,
  Sparkles,
  X,
} from 'lucide-react';
import { RichTutorText } from '@/src/components/ui/RichTutorText';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { KuduVoiceVisualAid, StudioCitation } from '@/src/types/contracts';

interface VisualAidCardProps {
  aid: KuduVoiceVisualAid;
  onOpenCitation: (citation: StudioCitation) => void;
  isPinned?: boolean;
  onRemovePin?: (aidId: string) => void;
}

function isPureFormulaText(body: string): boolean {
  const trimmed = body.trim();
  if (!trimmed) return false;
  if (/\|[^\n]+\|\s*\n\|/.test(trimmed)) return false;
  if (/(?:^|\n)#{1,4}\s+/.test(trimmed)) return false;
  if (/(?:^|\n)[-*•]\s+/.test(trimmed)) return false;
  return trimmed.length <= 280;
}

export function VisualAidCard({
  aid,
  onOpenCitation,
  isPinned = false,
  onRemovePin,
}: VisualAidCardProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const [copied, setCopied] = useState(false);

  const kindMeta = {
    citation: {
      label: L({
        pt: 'Passagem da Smart Library',
        en: 'Smart Library Passage',
        fr: 'Passage de la Smart Library',
      }),
      icon: <BookOpen className="h-3.5 w-3.5" />,
    },
    formula: {
      label: L({
        pt: 'Fórmula & Estrutura',
        en: 'Formula & Structure',
        fr: 'Formule & Structure',
      }),
      icon: <Sparkles className="h-3.5 w-3.5" />,
    },
    example: {
      label: L({
        pt: 'Projecção & Exemplo',
        ptPT: 'Projeção & Exemplo',
        en: 'Projection & Example',
        fr: 'Projection & Exemple',
      }),
      icon: <Lightbulb className="h-3.5 w-3.5" />,
    },
    concept: {
      label: L({
        pt: 'Conceito-Chave',
        en: 'Key Concept',
        fr: 'Concept clé',
      }),
      icon: <FileText className="h-3.5 w-3.5" />,
    },
  }[aid.kind];

  const handleOpenSource = () => {
    if (!aid.documentId || !aid.chunkId) return;
    onOpenCitation({
      id: `cit_va_${aid.id}`,
      documentId: aid.documentId,
      documentTitle: aid.documentTitle || aid.title,
      chunkId: aid.chunkId,
      chunkIndex: 1,
      pageNumber: aid.pageNumber ?? 1,
      sectionHeading: aid.sectionHeading || aid.title,
      excerpt: aid.body,
      relevanceScore: 0.95,
      createdAt: aid.createdAt,
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${aid.title}\n\n${aid.body}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const renderMonoFormula = aid.kind === 'formula' && isPureFormulaText(aid.body);

  return (
    <article className="group rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-2.5 transition-colors hover:border-[var(--color-border-strong)]">
      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-[var(--color-action-primary)]">
            {kindMeta.icon}
            <span>{kindMeta.label}</span>
          </span>
          {isPinned && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-[var(--color-text-muted)]">
              <Pin className="h-2.5 w-2.5" />
              <span>{L({ pt: 'Fixado', en: 'Pinned', fr: 'Épinglé' })}</span>
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {aid.subtitle && (
            <span className="hidden sm:inline truncate max-w-[180px] text-[10px]">
              {aid.subtitle}
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleCopy()}
            title={L({ pt: 'Copiar cartão', en: 'Copy card', fr: 'Copier la carte' })}
            aria-label={L({ pt: 'Copiar cartão', en: 'Copy card', fr: 'Copier la carte' })}
            className="rounded-md p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="h-3 w-3 text-[var(--color-status-success)]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
          </button>
          {isPinned && onRemovePin && (
            <button
              type="button"
              onClick={() => onRemovePin(aid.id)}
              title={L({
                pt: 'Remover do quadro',
                en: 'Remove from board',
                fr: 'Retirer du tableau',
              })}
              aria-label={L({
                pt: 'Remover do quadro',
                en: 'Remove from board',
                fr: 'Retirer du tableau',
              })}
              className="rounded-md p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-status-error)] transition-colors cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <h4 className="text-sm font-bold text-[var(--color-text-primary)] leading-snug">
        {aid.title}
      </h4>

      {renderMonoFormula ? (
        <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 py-2.5 font-mono text-xs leading-relaxed text-[var(--color-text-primary)] whitespace-pre-wrap break-words">
          {aid.body}
        </div>
      ) : aid.kind === 'citation' ? (
        <div className="text-xs leading-relaxed text-[var(--color-text-secondary)] whitespace-pre-wrap break-words border-l-2 border-[var(--color-action-primary)]/40 pl-3">
          {aid.body}
        </div>
      ) : (
        <div className="text-xs leading-relaxed text-[var(--color-text-secondary)] break-words">
          <RichTutorText text={aid.body} />
        </div>
      )}

      {aid.documentId && aid.chunkId && (
        <div className="pt-1">
          <button
            type="button"
            onClick={handleOpenSource}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
          >
            <BookOpen className="h-3 w-3" />
            <span>
              {L({
                pt: `Abrir passagem na Leitura Activa (Pág. ${aid.pageNumber ?? 1})`,
                ptPT: `Abrir passagem na Leitura Ativa (Pág. ${aid.pageNumber ?? 1})`,
                en: `Open passage in Active Reading (p. ${aid.pageNumber ?? 1})`,
                fr: `Ouvrir le passage en Lecture active (p. ${aid.pageNumber ?? 1})`,
              })}
            </span>
          </button>
        </div>
      )}
    </article>
  );
}
