import React from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  GitBranch,
  HelpCircle,
  Pencil,
  Save,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import type {
  ArtifactValidationStatus,
  EpistemicStatus,
  StudioCitation,
} from '@/src/types/contracts';

const EPISTEMIC_META: Record<
  EpistemicStatus,
  {
    label: string;
    shortLabel: string;
    tooltip: string;
    className: string;
    icon: React.ReactNode;
  }
> = {
  direct_source: {
    label: 'Fonte Directa',
    shortLabel: 'Fonte Directa',
    tooltip: 'Informação directamente encontrada nas passagens dos documentos ligados.',
    className:
      'border-emerald-300/80 bg-emerald-50 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/50 dark:text-emerald-300',
    icon: <CheckCircle2 className="h-3 w-3 shrink-0" />,
  },
  ai_interpretation: {
    label: 'Interpretação IA',
    shortLabel: 'Interpretação IA',
    tooltip: 'Explicação pedagógica, síntese ou analogia construída pela IA com base nas fontes.',
    className:
      'border-sky-300/80 bg-sky-50 text-sky-800 dark:border-sky-700/60 dark:bg-sky-950/50 dark:text-sky-300',
    icon: <Sparkles className="h-3 w-3 shrink-0" />,
  },
  inference: {
    label: 'Inferência',
    shortLabel: 'Inferência',
    tooltip: 'Ligação lógica ou relação deduzida a partir da combinação de múltiplos excertos.',
    className:
      'border-amber-300/80 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300',
    icon: <GitBranch className="h-3 w-3 shrink-0" />,
  },
  unconfirmed: {
    label: 'Não Confirmado',
    shortLabel: 'Não Confirmado',
    tooltip: 'Informação em aberto ou sem confirmação directa suficiente nas fontes seleccionadas.',
    className:
      'border-rose-300/80 bg-rose-50 text-rose-800 dark:border-rose-700/60 dark:bg-rose-950/50 dark:text-rose-300',
    icon: <HelpCircle className="h-3 w-3 shrink-0" />,
  },
};

export function EpistemicBadge({
  status,
  compact = false,
}: {
  status: EpistemicStatus;
  compact?: boolean;
}) {
  const meta = EPISTEMIC_META[status] ?? EPISTEMIC_META.ai_interpretation;
  return (
    <span
      title={meta.tooltip}
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-tight whitespace-nowrap ${meta.className}`}
    >
      {meta.icon}
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export function EpistemicLegendBar() {
  const items: EpistemicStatus[] = [
    'direct_source',
    'ai_interpretation',
    'inference',
    'unconfirmed',
  ];
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-[11px] text-[var(--color-text-secondary)]">
      <span className="font-semibold text-[var(--color-text-primary)]">Rigor Epistémico:</span>
      {items.map((status) => (
        <EpistemicBadge key={status} status={status} compact />
      ))}
    </div>
  );
}

export function ValidationStatusBanner({
  status,
  dirty,
  saving,
  artifactLabel,
  onSave,
  onMarkValidated,
}: {
  status: ArtifactValidationStatus;
  dirty?: boolean;
  saving?: boolean;
  artifactLabel: string;
  onSave?: () => void;
  onMarkValidated?: () => void;
}) {
  const isValidated = status === 'user_validated';
  const isEdited = status === 'user_edited';

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
        isValidated
          ? 'border-emerald-300/70 bg-emerald-50/80 text-emerald-900 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:text-emerald-200'
          : isEdited
            ? 'border-sky-300/70 bg-sky-50/80 text-sky-900 dark:border-sky-700/60 dark:bg-sky-950/40 dark:text-sky-200'
            : 'border-amber-300/80 bg-amber-50/85 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200'
      }`}
    >
      <div className="flex items-start gap-2 min-w-0">
        {isValidated ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : isEdited ? (
          <Pencil className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
        ) : (
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        )}
        <div className="min-w-0">
          <p className="font-semibold">
            {isValidated
              ? `${artifactLabel} validado pelo utilizador`
              : isEdited
                ? `${artifactLabel} editado — aguarda validação final`
                : `${artifactLabel} em rascunho IA — ainda não validado`}
          </p>
          <p className="mt-0.5 text-[11px] opacity-85">
            {isValidated
              ? 'As referências e relações foram revistas por si e estão guardadas na sessão.'
              : 'A geração automática pela IA não equivale a validação formal. Pode editar, corrigir e validar antes de guardar.'}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {onSave && dirty && (
          <Button
            size="sm"
            variant="secondary"
            loading={saving}
            leftIcon={<Save className="h-3.5 w-3.5" />}
            onClick={onSave}
          >
            Guardar alterações
          </Button>
        )}
        {onMarkValidated && !isValidated && (
          <Button
            size="sm"
            variant="primary"
            loading={saving}
            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
            onClick={onMarkValidated}
          >
            Validar e Guardar
          </Button>
        )}
      </div>
    </div>
  );
}

export function CitationChips({
  citationIds,
  allCitations,
  onOpenCitation,
}: {
  citationIds: string[];
  allCitations: StudioCitation[];
  onOpenCitation: (citation: StudioCitation) => void;
}) {
  const matched = citationIds
    .map((id) => allCitations.find((c) => c.id === id))
    .filter((c): c is StudioCitation => Boolean(c));

  if (matched.length === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-text-muted)]">
        <AlertCircle className="h-3 w-3" />
        <span>Sem citação directa associada</span>
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {matched.map((cit) => (
        <button
          key={cit.id}
          type="button"
          onClick={() => onOpenCitation(cit)}
          title={`Abrir passagem original em "${cit.documentTitle}" (Pág. ${cit.pageNumber})`}
          className="inline-flex items-center gap-1 rounded-md border border-[var(--color-action-primary)]/30 bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--color-action-primary)] hover:bg-[var(--color-action-primary)] hover:text-white transition-colors cursor-pointer"
        >
          <BookOpen className="h-3 w-3 shrink-0" />
          <span className="max-w-[140px] truncate">{cit.documentTitle}</span>
          <span>· p. {cit.pageNumber}</span>
        </button>
      ))}
    </div>
  );
}
