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
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  ArtifactValidationStatus,
  EpistemicStatus,
  StudioCitation,
} from '@/src/types/contracts';

const EPISTEMIC_STYLE: Record<EpistemicStatus, { className: string; icon: React.ReactNode }> = {
  direct_source: {
    className:
      'border-emerald-300/80 bg-emerald-50 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/50 dark:text-emerald-300',
    icon: <CheckCircle2 className="h-3 w-3 shrink-0" />,
  },
  ai_interpretation: {
    className:
      'border-sky-300/80 bg-sky-50 text-sky-800 dark:border-sky-700/60 dark:bg-sky-950/50 dark:text-sky-300',
    icon: <Sparkles className="h-3 w-3 shrink-0" />,
  },
  inference: {
    className:
      'border-amber-300/80 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300',
    icon: <GitBranch className="h-3 w-3 shrink-0" />,
  },
  unconfirmed: {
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
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const metaByStatus: Record<
    EpistemicStatus,
    { label: string; shortLabel: string; tooltip: string }
  > = {
    direct_source: {
      label: L({ pt: 'Fonte Directa', en: 'Direct Source', fr: 'Source directe' }),
      shortLabel: L({ pt: 'Fonte Directa', en: 'Direct Source', fr: 'Source directe' }),
      tooltip: L({
        pt: 'Informação directamente encontrada nas passagens dos documentos ligados.',
        en: 'Information found directly in the passages of linked documents.',
        fr: 'Information trouvée directement dans les passages des documents liés.',
      }),
    },
    ai_interpretation: {
      label: L({ pt: 'Interpretação IA', en: 'AI Interpretation', fr: 'Interprétation IA' }),
      shortLabel: L({ pt: 'Interpretação IA', en: 'AI Interpretation', fr: 'Interprétation IA' }),
      tooltip: L({
        pt: 'Explicação pedagógica, síntese ou analogia construída pela IA com base nas fontes.',
        en: 'Pedagogical explanation, synthesis, or analogy built by AI from the sources.',
        fr: "Explication pédagogique, synthèse ou analogie construite par l'IA à partir des sources.",
      }),
    },
    inference: {
      label: L({ pt: 'Inferência', en: 'Inference', fr: 'Inférence' }),
      shortLabel: L({ pt: 'Inferência', en: 'Inference', fr: 'Inférence' }),
      tooltip: L({
        pt: 'Ligação lógica ou relação deduzida a partir da combinação de múltiplos excertos.',
        en: 'Logical link or relationship deduced by combining multiple excerpts.',
        fr: 'Lien logique ou relation déduite de la combinaison de plusieurs extraits.',
      }),
    },
    unconfirmed: {
      label: L({ pt: 'Não Confirmado', en: 'Unconfirmed', fr: 'Non confirmé' }),
      shortLabel: L({ pt: 'Não Confirmado', en: 'Unconfirmed', fr: 'Non confirmé' }),
      tooltip: L({
        pt: 'Informação em aberto ou sem confirmação directa suficiente nas fontes seleccionadas.',
        en: 'Open claim or lacking sufficient direct confirmation in the selected sources.',
        fr: 'Information ouverte ou sans confirmation directe suffisante dans les sources sélectionnées.',
      }),
    },
  };

  const style = EPISTEMIC_STYLE[status] ?? EPISTEMIC_STYLE.ai_interpretation;
  const meta = metaByStatus[status] ?? metaByStatus.ai_interpretation;
  return (
    <span
      title={meta.tooltip}
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-tight whitespace-nowrap ${style.className}`}
    >
      {style.icon}
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export function EpistemicLegendBar() {
  const { locale } = useApp();
  const items: EpistemicStatus[] = [
    'direct_source',
    'ai_interpretation',
    'inference',
    'unconfirmed',
  ];
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-[11px] text-[var(--color-text-secondary)]">
      <span className="font-semibold text-[var(--color-text-primary)]">
        {pickLocale(locale, {
          pt: 'Rigor Epistémico:',
          en: 'Epistemic Rigor:',
          fr: 'Rigueur épistémique :',
        })}
      </span>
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
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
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
              ? L({
                  pt: `${artifactLabel} validado pelo utilizador`,
                  en: `${artifactLabel} validated by user`,
                  fr: `${artifactLabel} validé par l'utilisateur`,
                })
              : isEdited
                ? L({
                    pt: `${artifactLabel} editado — aguarda validação final`,
                    en: `${artifactLabel} edited — awaiting final validation`,
                    fr: `${artifactLabel} modifié — en attente de validation finale`,
                  })
                : L({
                    pt: `${artifactLabel} em rascunho IA — ainda não validado`,
                    en: `${artifactLabel} AI draft — not yet validated`,
                    fr: `${artifactLabel} en brouillon IA — non encore validé`,
                  })}
          </p>
          <p className="mt-0.5 text-[11px] opacity-85">
            {isValidated
              ? L({
                  pt: 'As referências e relações foram revistas por si e estão guardadas na sessão.',
                  en: 'References and relationships have been reviewed by you and saved to the session.',
                  fr: 'Les références et relations ont été vérifiées par vos soins et enregistrées dans la session.',
                })
              : L({
                  pt: 'A geração automática pela IA não equivale a validação formal. Pode editar, corrigir e validar antes de guardar.',
                  en: 'Automatic AI generation does not constitute formal validation. You can edit, refine, and validate before saving.',
                  fr: "La génération automatique par l'IA ne vaut pas validation formelle. Vous pouvez modifier, corriger et valider avant d'enregistrer.",
                })}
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
            {L({ pt: 'Guardar alterações', en: 'Save changes', fr: 'Enregistrer' })}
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
            {L({ pt: 'Validar e Guardar', en: 'Validate & Save', fr: 'Valider et enregistrer' })}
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
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const matched = citationIds
    .map((id) => allCitations.find((c) => c.id === id))
    .filter((c): c is StudioCitation => Boolean(c));

  if (matched.length === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-text-muted)]">
        <AlertCircle className="h-3 w-3" />
        <span>
          {L({
            pt: 'Sem citação directa associada',
            en: 'No direct citation linked',
            fr: 'Aucune citation directe associée',
          })}
        </span>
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
          title={L({
            pt: `Abrir passagem original em "${cit.documentTitle}" (Pág. ${cit.pageNumber})`,
            en: `Open original passage in "${cit.documentTitle}" (p. ${cit.pageNumber})`,
            fr: `Ouvrir le passage original dans « ${cit.documentTitle} » (p. ${cit.pageNumber})`,
          })}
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
