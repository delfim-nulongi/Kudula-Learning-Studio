import React, { useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowUpDown,
  Eraser,
  IndentIncrease,
  List,
  Maximize2,
  Minus,
  Pilcrow,
  Plus,
  RotateCcw,
  WrapText,
} from 'lucide-react';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import {
  DEFAULT_READER_PREFS,
  loadReaderPrefs,
  parseDocumentBlocks,
  reflowTextToEditablePlainText,
  saveReaderPrefs,
  type ReaderAlignment,
  type ReaderLineHeight,
  type ReaderPagePadding,
  type ReaderParagraphSpacing,
  type ReaderTypographyPrefs,
} from './readerFormatting';

const PREFS_SYNC_EVENT = 'kudula:reader-prefs-updated';

export const ALIGN_CLASS: Record<ReaderAlignment, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
  justify: 'text-justify [text-justify:inter-word] hyphens-auto',
};

export const LINE_HEIGHT_CLASS: Record<ReaderLineHeight, string> = {
  '1.45': 'leading-[1.45]',
  '1.7': 'leading-[1.7]',
  '2.0': 'leading-[2.0]',
  '2.3': 'leading-[2.3]',
};

export const PARAGRAPH_SPACING_CLASS: Record<ReaderParagraphSpacing, string> = {
  compact: 'space-y-2.5',
  normal: 'space-y-4',
  relaxed: 'space-y-6',
};

export const PAGE_PADDING_CLASS: Record<ReaderPagePadding, string> = {
  compact: 'px-4 py-4 sm:px-5 sm:py-5',
  normal: 'px-5 py-5 sm:px-7 sm:py-6',
  wide: 'px-6 py-6 sm:px-12 sm:py-8',
};

export const STUDIO_CONTAINER_WIDTH_CLASS: Record<ReaderPagePadding, string> = {
  compact: 'max-w-none',
  normal: 'max-w-5xl',
  wide: 'max-w-3xl',
};

export const FONT_SIZE_CLASS: Record<number, string> = {
  13: 'text-[13px]',
  14: 'text-[14px]',
  15: 'text-[15px]',
  16: 'text-[16px]',
  17: 'text-[17px]',
  18: 'text-[18px]',
  19: 'text-[19px]',
  20: 'text-[20px]',
  21: 'text-[21px]',
  22: 'text-[22px]',
};

export function getReaderTypographyClasses(prefs: ReaderTypographyPrefs) {
  return {
    alignClass: ALIGN_CLASS[prefs.alignment],
    lineHeightClass: LINE_HEIGHT_CLASS[prefs.lineHeight],
    paragraphSpacingClass: PARAGRAPH_SPACING_CLASS[prefs.paragraphSpacing],
    pagePaddingClass: PAGE_PADDING_CLASS[prefs.pagePadding],
    containerWidthClass: STUDIO_CONTAINER_WIDTH_CLASS[prefs.pagePadding],
    fontSizeClass: FONT_SIZE_CLASS[prefs.fontSizePx] ?? 'text-[15px]',
    shouldIndentParagraph:
      prefs.firstLineIndent && (prefs.alignment === 'left' || prefs.alignment === 'justify'),
  };
}

/**
 * Shared persistent Word-style typography preferences hook synchronized across
 * DocumentReaderModal, Active Reading, 3-Level Summary, and Listen Mode.
 */
export function useReaderTypographyPrefs() {
  const [prefs, setPrefsState] = useState<ReaderTypographyPrefs>(() => loadReaderPrefs());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSync = () => {
      setPrefsState(loadReaderPrefs());
    };
    window.addEventListener(PREFS_SYNC_EVENT, onSync);
    return () => window.removeEventListener(PREFS_SYNC_EVENT, onSync);
  }, []);

  const setPrefs = (
    updater:
      | ReaderTypographyPrefs
      | ((prev: ReaderTypographyPrefs) => ReaderTypographyPrefs),
  ) => {
    setPrefsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveReaderPrefs(next);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PREFS_SYNC_EVENT));
      }
      return next;
    });
  };

  const updatePref = <K extends keyof ReaderTypographyPrefs>(
    key: K,
    value: ReaderTypographyPrefs[K],
  ) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
  };

  const resetPrefs = () => setPrefs(DEFAULT_READER_PREFS);

  return { prefs, setPrefs, updatePref, resetPrefs };
}

interface WordFormattingToolbarProps {
  prefs: ReaderTypographyPrefs;
  onUpdatePref: <K extends keyof ReaderTypographyPrefs>(
    key: K,
    value: ReaderTypographyPrefs[K],
  ) => void;
  onResetPrefs: () => void;
  showAutoReflow?: boolean;
  rightSlot?: React.ReactNode;
  className?: string;
}

export function WordFormattingToolbar({
  prefs,
  onUpdatePref,
  onResetPrefs,
  showAutoReflow = true,
  rightSlot,
  className = '',
}: WordFormattingToolbarProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 ${className}`}
      role="toolbar"
      aria-label={L({
        pt: 'Formatação de leitura e parágrafos',
        en: 'Reading & paragraph formatting',
        fr: 'Mise en forme de lecture et paragraphes',
      })}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Alignment Controls (Left / Center / Right / Justify) */}
        <div
          className="inline-flex items-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-0.5"
          role="group"
          aria-label={L({
            pt: 'Alinhamento do texto',
            en: 'Text alignment',
            fr: 'Alignement du texte',
          })}
        >
          {(
            [
              {
                id: 'left',
                label: L({
                  pt: 'Alinhar à esquerda',
                  en: 'Align left',
                  fr: 'Aligner à gauche',
                }),
                icon: AlignLeft,
              },
              {
                id: 'center',
                label: L({ pt: 'Centralizar', en: 'Center', fr: 'Centrer' }),
                icon: AlignCenter,
              },
              {
                id: 'right',
                label: L({
                  pt: 'Alinhar à direita',
                  en: 'Align right',
                  fr: 'Aligner à droite',
                }),
                icon: AlignRight,
              },
              {
                id: 'justify',
                label: L({
                  pt: 'Justificar (esquerda e direita)',
                  en: 'Justify (left and right)',
                  fr: 'Justifier (gauche et droite)',
                }),
                icon: AlignJustify,
              },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = prefs.alignment === id;
            return (
              <button
                key={id}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={active}
                onClick={() => onUpdatePref('alignment', id)}
                className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)] shadow-xs'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}
        </div>

        {/* Line Spacing */}
        <label
          title={L({
            pt: 'Espaçamento entre linhas',
            en: 'Line spacing',
            fr: 'Interligne',
          })}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-secondary)]"
        >
          <ArrowUpDown className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
          <select
            aria-label={L({
              pt: 'Espaçamento entre linhas',
              en: 'Line spacing',
              fr: 'Interligne',
            })}
            value={prefs.lineHeight}
            onChange={(e) => onUpdatePref('lineHeight', e.target.value as ReaderLineHeight)}
            className="bg-transparent text-[11px] font-semibold text-[var(--color-text-primary)] focus:outline-none cursor-pointer"
          >
            <option value="1.45">{L({ pt: 'Linha 1,45', en: 'Line 1.45', fr: 'Interligne 1,45' })}</option>
            <option value="1.7">{L({ pt: 'Linha 1,70', en: 'Line 1.70', fr: 'Interligne 1,70' })}</option>
            <option value="2.0">{L({ pt: 'Linha 2,00', en: 'Line 2.00', fr: 'Interligne 2,00' })}</option>
            <option value="2.3">{L({ pt: 'Linha 2,30', en: 'Line 2.30', fr: 'Interligne 2,30' })}</option>
          </select>
        </label>

        {/* Paragraph Spacing */}
        <label
          title={L({
            pt: 'Espaçamento entre parágrafos',
            en: 'Paragraph spacing',
            fr: 'Espacement entre paragraphes',
          })}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-secondary)]"
        >
          <Pilcrow className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
          <select
            aria-label={L({
              pt: 'Espaçamento entre parágrafos',
              en: 'Paragraph spacing',
              fr: 'Espacement entre paragraphes',
            })}
            value={prefs.paragraphSpacing}
            onChange={(e) =>
              onUpdatePref('paragraphSpacing', e.target.value as ReaderParagraphSpacing)
            }
            className="bg-transparent text-[11px] font-semibold text-[var(--color-text-primary)] focus:outline-none cursor-pointer"
          >
            <option value="compact">
              {L({ pt: 'Parágrafo curto', en: 'Compact spacing', fr: 'Paragraphe serré' })}
            </option>
            <option value="normal">
              {L({ pt: 'Parágrafo médio', en: 'Normal spacing', fr: 'Paragraphe normal' })}
            </option>
            <option value="relaxed">
              {L({ pt: 'Parágrafo amplo', en: 'Wide spacing', fr: 'Paragraphe large' })}
            </option>
          </select>
        </label>

        {/* First-Line Paragraph Indent */}
        <button
          type="button"
          title={L({
            pt: 'Recuo na 1.ª linha de cada parágrafo',
            en: 'First-line paragraph indent',
            fr: 'Retrait de première ligne',
          })}
          aria-pressed={prefs.firstLineIndent}
          onClick={() => onUpdatePref('firstLineIndent', !prefs.firstLineIndent)}
          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors cursor-pointer ${
            prefs.firstLineIndent
              ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
              : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <IndentIncrease className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">
            {L({ pt: 'Recuo', en: 'Indent', fr: 'Retrait' })}
          </span>
        </button>

        {/* Font Size Stepper */}
        <div
          className="inline-flex h-8 items-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-1"
          role="group"
          aria-label={L({ pt: 'Tamanho da letra', en: 'Font size', fr: 'Taille de police' })}
        >
          <button
            type="button"
            title={L({
              pt: 'Diminuir tamanho da letra',
              en: 'Decrease font size',
              fr: 'Réduire la taille de police',
            })}
            aria-label={L({
              pt: 'Diminuir letra',
              en: 'Decrease font',
              fr: 'Réduire la police',
            })}
            disabled={prefs.fontSizePx <= 13}
            onClick={() => onUpdatePref('fontSizePx', Math.max(13, prefs.fontSizePx - 1))}
            className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] disabled:opacity-40 cursor-pointer"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="px-1.5 font-mono text-[11px] font-semibold text-[var(--color-text-primary)] tabular-nums">
            {prefs.fontSizePx}px
          </span>
          <button
            type="button"
            title={L({
              pt: 'Aumentar tamanho da letra',
              en: 'Increase font size',
              fr: 'Augmenter la taille de police',
            })}
            aria-label={L({
              pt: 'Aumentar letra',
              en: 'Increase font',
              fr: 'Augmenter la police',
            })}
            disabled={prefs.fontSizePx >= 22}
            onClick={() => onUpdatePref('fontSizePx', Math.min(22, prefs.fontSizePx + 1))}
            className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] disabled:opacity-40 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>

        {/* Page Margins / Width */}
        <label
          title={L({
            pt: 'Margens e largura da folha',
            en: 'Page margins and width',
            fr: 'Marges et largeur de page',
          })}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-secondary)]"
        >
          <Maximize2 className="h-3 w-3 text-[var(--color-text-muted)]" />
          <select
            aria-label={L({
              pt: 'Margens da folha',
              en: 'Page margins',
              fr: 'Marges de page',
            })}
            value={prefs.pagePadding}
            onChange={(e) => onUpdatePref('pagePadding', e.target.value as ReaderPagePadding)}
            className="bg-transparent text-[11px] font-semibold text-[var(--color-text-primary)] focus:outline-none cursor-pointer"
          >
            <option value="compact">
              {L({ pt: 'Largura total', en: 'Full width', fr: 'Pleine largeur' })}
            </option>
            <option value="normal">
              {L({ pt: 'Margem normal', en: 'Normal margins', fr: 'Marges normales' })}
            </option>
            <option value="wide">
              {L({ pt: 'Margem ampla', en: 'Wide margins', fr: 'Marges larges' })}
            </option>
          </select>
        </label>

        {/* Auto-Reflow Toggle */}
        {showAutoReflow && (
          <button
            type="button"
            title={L({
              pt: 'Unificar automaticamente quebras de linha artificiais do PDF/OCR para preencher de borda a borda',
              en: 'Automatically unwrap artificial PDF/OCR line breaks so text flows edge-to-edge',
              fr: 'Fusionner automatiquement les retours à la ligne artificiels PDF/OCR pour remplir toute la largeur',
            })}
            aria-pressed={prefs.autoReflow}
            onClick={() => onUpdatePref('autoReflow', !prefs.autoReflow)}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors cursor-pointer ${
              prefs.autoReflow
                ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <WrapText className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">
              {L({ pt: 'Ajustar parágrafos', en: 'Reflow paragraphs', fr: 'Ajuster paragraphes' })}
            </span>
          </button>
        )}

        {/* Reset */}
        <button
          type="button"
          title={L({
            pt: 'Repor formatação padrão',
            en: 'Reset default formatting',
            fr: 'Réinitialiser la mise en forme',
          })}
          aria-label={L({
            pt: 'Repor formatação padrão',
            en: 'Reset default formatting',
            fr: 'Réinitialiser la mise en forme',
          })}
          onClick={onResetPrefs}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {rightSlot && <div className="flex flex-wrap items-center gap-2">{rightSlot}</div>}
    </div>
  );
}

interface ManualTextEditHelpersBarProps {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (next: string) => void;
  onReset?: () => void;
  dirty?: boolean;
  compact?: boolean;
}

export function ManualTextEditHelpersBar({
  textareaRef,
  value,
  onChange,
  onReset,
  dirty = false,
  compact = false,
}: ManualTextEditHelpersBarProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const applyTransform = (
    transformSelection: (selected: string) => string,
    transformWhole?: (full: string) => string,
  ) => {
    const el = textareaRef.current;
    if (!el) {
      if (transformWhole) onChange(transformWhole(value));
      return;
    }
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;

    if (end > start) {
      const before = value.slice(0, start);
      const selected = value.slice(start, end);
      const after = value.slice(end);
      const replaced = transformSelection(selected);
      onChange(`${before}${replaced}${after}`);
      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start, start + replaced.length);
      });
      return;
    }

    if (transformWhole) {
      onChange(transformWhole(value));
      window.requestAnimationFrame(() => el.focus());
    } else {
      const inserted = transformSelection('');
      onChange(`${value.slice(0, start)}${inserted}${value.slice(end)}`);
      window.requestAnimationFrame(() => {
        el.focus();
        const cursor = start + inserted.length;
        el.setSelectionRange(cursor, cursor);
      });
    }
  };

  const handleUnifyParagraphs = () => {
    applyTransform(
      (selected) =>
        selected
          .replace(/([a-zà-ÿ])-\s*\n\s*([a-zà-ÿ])/gi, '$1$2')
          .replace(/\s*\n+\s*/g, ' ')
          .replace(/[ \t]{2,}/g, ' ')
          .trim(),
      (full) => reflowTextToEditablePlainText(full),
    );
  };

  const handleInsertParagraph = () => {
    applyTransform((selected) => (selected ? `\n\n${selected}\n\n` : '\n\n'));
  };

  const handleToggleBullets = () => {
    applyTransform((selected) => {
      const target = selected || L({ pt: 'Novo ponto', en: 'New bullet', fr: 'Nouveau point' });
      const lines = target.split('\n');
      const allBulleted = lines.every((l) => !l.trim() || /^•\s+/.test(l.trim()));
      return lines
        .map((l) => {
          const trimmed = l.trim();
          if (!trimmed) return l;
          return allBulleted
            ? trimmed.replace(/^•\s+/, '')
            : `• ${trimmed.replace(/^[-*•]\s+/, '')}`;
        })
        .join('\n');
    });
  };

  const handleCleanSpaces = () => {
    applyTransform(
      (selected) =>
        selected
          .replace(/[ \t]+$/gm, '')
          .replace(/[ \t]{2,}/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim(),
      (full) =>
        full
          .replace(/[ \t]+$/gm, '')
          .replace(/[ \t]{2,}/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim(),
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!compact && (
        <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          {L({ pt: 'Edição manual:', en: 'Manual edit:', fr: 'Édition manuelle :' })}
        </span>
      )}
      <button
        type="button"
        onClick={handleUnifyParagraphs}
        title={L({
          pt: 'Une linhas partidas dentro do trecho seleccionado (ou em todo o texto)',
          en: 'Join broken lines in the selected passage (or entire text)',
          fr: 'Fusionner les lignes coupées dans la sélection (ou tout le texte)',
        })}
        className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
      >
        <WrapText className="h-3 w-3 text-[var(--color-action-primary)]" />
        <span>
          {L({ pt: 'Unificar parágrafos', en: 'Unify paragraphs', fr: 'Unifier paragraphes' })}
        </span>
      </button>
      <button
        type="button"
        onClick={handleInsertParagraph}
        title={L({
          pt: 'Insere uma quebra de parágrafo na posição do cursor',
          en: 'Insert a paragraph break at the cursor',
          fr: 'Insérer un saut de paragraphe au curseur',
        })}
        className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
      >
        <Pilcrow className="h-3 w-3 text-[var(--color-action-primary)]" />
        <span>
          {L({ pt: 'Novo parágrafo', en: 'New paragraph', fr: 'Nouveau paragraphe' })}
        </span>
      </button>
      <button
        type="button"
        onClick={handleToggleBullets}
        title={L({
          pt: 'Aplica ou remove marcadores de lista nas linhas seleccionadas',
          en: 'Toggle bullet points on selected lines',
          fr: 'Activer ou retirer les puces sur les lignes sélectionnées',
        })}
        className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
      >
        <List className="h-3 w-3 text-[var(--color-action-primary)]" />
        <span>{L({ pt: 'Lista', en: 'List', fr: 'Liste' })}</span>
      </button>
      <button
        type="button"
        onClick={handleCleanSpaces}
        title={L({
          pt: 'Remove espaços duplicados e linhas em branco excessivas',
          en: 'Remove duplicate spaces and excess blank lines',
          fr: 'Supprimer les espaces en double et lignes vides superflues',
        })}
        className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
      >
        <Eraser className="h-3 w-3 text-[var(--color-action-primary)]" />
        <span>{L({ pt: 'Limpar espaços', en: 'Clean spaces', fr: 'Nettoyer espaces' })}</span>
      </button>
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          title={L({
            pt: 'Restaura o texto original',
            en: 'Restore original text',
            fr: 'Restaurer le texte original',
          })}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 text-[11px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          <span>{L({ pt: 'Repor', en: 'Reset', fr: 'Réinitialiser' })}</span>
        </button>
      )}
      {dirty && (
        <span className="ml-auto font-mono text-[10px] font-semibold text-amber-600 dark:text-amber-400">
          {L({
            pt: 'Alterações por guardar',
            en: 'Unsaved changes',
            fr: 'Modifications non enregistrées',
          })}
        </span>
      )}
    </div>
  );
}

interface ReflowedTextContentProps {
  text: string;
  prefs: ReaderTypographyPrefs;
  className?: string;
  textColorClass?: string;
}

/**
 * Renders any document passage, summary body, or listen script segment with full-width
 * reflowed paragraphs and user-chosen Word-style alignment, line height, spacing & indent.
 */
export function ReflowedTextContent({
  text,
  prefs,
  className = '',
  textColorClass = 'text-[var(--color-text-primary)]',
}: ReflowedTextContentProps) {
  const { locale } = useApp();
  const blocks = parseDocumentBlocks(text, prefs.autoReflow);
  const {
    alignClass,
    lineHeightClass,
    paragraphSpacingClass,
    fontSizeClass,
    shouldIndentParagraph,
  } = getReaderTypographyClasses(prefs);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div
      lang={locale}
      className={`w-full font-sans ${textColorClass} ${fontSizeClass} ${lineHeightClass} ${paragraphSpacingClass} ${alignClass} ${className}`}
    >
      {blocks.map((block, idx) => {
        if (block.kind === 'page_marker') {
          return (
            <div key={idx} className="flex items-center gap-2.5 pt-1 text-left select-none">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                {block.text}
              </span>
              <span className="h-px flex-1 bg-[var(--color-border-default)]" />
            </div>
          );
        }

        if (block.kind === 'heading') {
          return (
            <h4
              key={idx}
              className={`font-bold tracking-tight text-[var(--color-text-primary)] ${
                prefs.alignment === 'justify' ? 'text-left' : alignClass
              }`}
            >
              {block.text}
            </h4>
          );
        }

        if (block.kind === 'list_item') {
          return (
            <p key={idx} className="w-full break-words pl-5 -indent-3">
              {block.text}
            </p>
          );
        }

        if (block.kind === 'table_line') {
          return (
            <p
              key={idx}
              className="w-full break-words rounded-md bg-[var(--color-bg-subtle)]/70 px-3 py-1.5 font-mono text-[13px] text-left"
            >
              {block.text}
            </p>
          );
        }

        return (
          <p
            key={idx}
            className={`w-full break-words ${!prefs.autoReflow ? 'whitespace-pre-wrap' : ''} ${
              shouldIndentParagraph ? 'indent-7' : ''
            }`}
          >
            {block.text}
          </p>
        );
      })}
    </div>
  );
}
