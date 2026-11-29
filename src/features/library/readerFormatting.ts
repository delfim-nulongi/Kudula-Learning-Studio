/**
 * Smart text reflow & Word-style paragraph parsing for Kudula DocumentReaderModal.
 * Fixes narrow hard-wrapped PDF/OCR columns so prose flows smoothly edge-to-edge
 * while preserving page markers, headings, bullet lists, and spreadsheet tables.
 */

export type ReaderAlignment = 'left' | 'center' | 'right' | 'justify';
export type ReaderLineHeight = '1.45' | '1.7' | '2.0' | '2.3';
export type ReaderParagraphSpacing = 'compact' | 'normal' | 'relaxed';
export type ReaderPagePadding = 'compact' | 'normal' | 'wide';

export interface ReaderTypographyPrefs {
  alignment: ReaderAlignment;
  lineHeight: ReaderLineHeight;
  paragraphSpacing: ReaderParagraphSpacing;
  firstLineIndent: boolean;
  fontSizePx: number;
  pagePadding: ReaderPagePadding;
  autoReflow: boolean;
}

export const DEFAULT_READER_PREFS: ReaderTypographyPrefs = {
  alignment: 'justify',
  lineHeight: '1.7',
  paragraphSpacing: 'normal',
  firstLineIndent: false,
  fontSizePx: 15,
  pagePadding: 'normal',
  autoReflow: true,
};

const STORAGE_KEY = 'kudula_reader_prefs_v1';

export function loadReaderPrefs(): ReaderTypographyPrefs {
  if (typeof window === 'undefined') return DEFAULT_READER_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_READER_PREFS;
    const parsed = JSON.parse(raw) as Partial<ReaderTypographyPrefs>;
    return {
      alignment:
        parsed.alignment === 'left' ||
        parsed.alignment === 'center' ||
        parsed.alignment === 'right' ||
        parsed.alignment === 'justify'
          ? parsed.alignment
          : DEFAULT_READER_PREFS.alignment,
      lineHeight:
        parsed.lineHeight === '1.45' ||
        parsed.lineHeight === '1.7' ||
        parsed.lineHeight === '2.0' ||
        parsed.lineHeight === '2.3'
          ? parsed.lineHeight
          : DEFAULT_READER_PREFS.lineHeight,
      paragraphSpacing:
        parsed.paragraphSpacing === 'compact' ||
        parsed.paragraphSpacing === 'normal' ||
        parsed.paragraphSpacing === 'relaxed'
          ? parsed.paragraphSpacing
          : DEFAULT_READER_PREFS.paragraphSpacing,
      firstLineIndent:
        typeof parsed.firstLineIndent === 'boolean'
          ? parsed.firstLineIndent
          : DEFAULT_READER_PREFS.firstLineIndent,
      fontSizePx:
        typeof parsed.fontSizePx === 'number' &&
        parsed.fontSizePx >= 13 &&
        parsed.fontSizePx <= 22
          ? Math.round(parsed.fontSizePx)
          : DEFAULT_READER_PREFS.fontSizePx,
      pagePadding:
        parsed.pagePadding === 'compact' ||
        parsed.pagePadding === 'normal' ||
        parsed.pagePadding === 'wide'
          ? parsed.pagePadding
          : DEFAULT_READER_PREFS.pagePadding,
      autoReflow:
        typeof parsed.autoReflow === 'boolean'
          ? parsed.autoReflow
          : DEFAULT_READER_PREFS.autoReflow,
    };
  } catch {
    return DEFAULT_READER_PREFS;
  }
}

export function saveReaderPrefs(prefs: ReaderTypographyPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Non-fatal if storage is blocked
  }
}

export type DocumentBlockKind = 'page_marker' | 'heading' | 'list_item' | 'table_line' | 'paragraph';

export interface DocumentRenderBlock {
  kind: DocumentBlockKind;
  text: string;
}

const PAGE_MARKER_RE = /^\[?\s*P[aá]gina\s+\d+(?:\s*[-–]\s*\d+)?\s*\]?$/i;
const STRUCTURED_SHEET_RE = /^(?:Folha\s+\d+:|Colunas:|Linha\s+\d+:|Diapositivo\s+\d+:?|Notas do apresentador:)/i;
const LIST_ITEM_RE = /^(?:[-•●▪◦*–—]\s+|\d{1,3}[.)]\s+|[a-zA-Z][.)]\s+)/;
const SENTENCE_END_RE = /[.!?:;»”"…]\s*$/;

function isLikelyHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 92) return false;
  if (PAGE_MARKER_RE.test(trimmed)) return false;
  if (LIST_ITEM_RE.test(trimmed)) return false;
  if (STRUCTURED_SHEET_RE.test(trimmed)) return true;

  // All-caps editorial headings (e.g. "PREFÁCIO À EDIÇÃO BRASILEIRA", "CAPÍTULO 1")
  const letters = trimmed.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  if (letters.length >= 4 && letters === letters.toUpperCase() && !SENTENCE_END_RE.test(trimmed)) {
    return true;
  }
  if (/^(?:CAP[IÍ]TULO|PARTE|SEC[CÇ][AÃ]O|PREF[AÁ]CIO|INTRODU[CÇ][AÃ]O|SUM[AÁ]RIO|ÍNDICE)\b/i.test(trimmed)) {
    return trimmed.length <= 72;
  }
  return false;
}

function joinWrappedLines(lines: string[]): string {
  let result = '';
  for (let i = 0; i < lines.length; i++) {
    const piece = lines[i].trim();
    if (!piece) continue;
    if (!result) {
      result = piece;
      continue;
    }
    // Heal end-of-line word hyphenation (e.g. "inova-" + "ção" -> "inovação")
    if (/[a-zà-ÿ]-$/i.test(result) && /^[a-zà-ÿ]/i.test(piece)) {
      result = `${result.slice(0, -1)}${piece}`;
    } else {
      result = `${result} ${piece}`;
    }
  }
  return result.replace(/[ \t]{2,}/g, ' ').trim();
}

/**
 * Parses raw extracted document text into clean structured blocks, automatically
 * unwrapping artificial column-width PDF/OCR line breaks so paragraphs fill the full width.
 */
export function parseDocumentBlocks(rawText: string, autoReflow: boolean): DocumentRenderBlock[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  const rawChunks = normalized.split(/\n{2,}/);
  const blocks: DocumentRenderBlock[] = [];

  for (const rawChunk of rawChunks) {
    const lines = rawChunk
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) continue;

    if (!autoReflow) {
      // Keep original line breaks verbatim, only tagging obvious page markers
      if (lines.length === 1 && PAGE_MARKER_RE.test(lines[0])) {
        blocks.push({ kind: 'page_marker', text: lines[0] });
      } else {
        blocks.push({ kind: 'paragraph', text: lines.join('\n') });
      }
      continue;
    }

    // Detect typical column width within this chunk so short sentence-ending lines still split cleanly
    const longLineLengths = lines.map((l) => l.length).filter((len) => len >= 30);
    const maxLineLen = longLineLengths.length > 0 ? Math.max(...longLineLengths) : 65;

    let proseBuffer: string[] = [];
    const flushProse = () => {
      if (proseBuffer.length === 0) return;
      const joined = joinWrappedLines(proseBuffer);
      if (joined) blocks.push({ kind: 'paragraph', text: joined });
      proseBuffer = [];
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (PAGE_MARKER_RE.test(line)) {
        flushProse();
        blocks.push({ kind: 'page_marker', text: line });
        continue;
      }

      if (STRUCTURED_SHEET_RE.test(line)) {
        flushProse();
        blocks.push({
          kind: /^(?:Folha\s+\d+:|Diapositivo\s+\d+:?)/i.test(line) ? 'heading' : 'table_line',
          text: line,
        });
        continue;
      }

      if (isLikelyHeadingLine(line)) {
        flushProse();
        blocks.push({ kind: 'heading', text: line });
        continue;
      }

      if (LIST_ITEM_RE.test(line)) {
        flushProse();
        // Collect wrapped continuation lines belonging to this list item
        const itemLines = [line];
        while (
          i + 1 < lines.length &&
          !LIST_ITEM_RE.test(lines[i + 1]) &&
          !PAGE_MARKER_RE.test(lines[i + 1]) &&
          !isLikelyHeadingLine(lines[i + 1]) &&
          !STRUCTURED_SHEET_RE.test(lines[i + 1])
        ) {
          i += 1;
          itemLines.push(lines[i]);
        }
        blocks.push({ kind: 'list_item', text: joinWrappedLines(itemLines) });
        continue;
      }

      proseBuffer.push(line);

      // If this line ends a sentence and is substantially shorter than the column width,
      // treat it as the end of a paragraph even if OCR omitted a blank line.
      const isClearlyShortEnd =
        SENTENCE_END_RE.test(line) &&
        maxLineLen >= 48 &&
        line.length < maxLineLen * 0.68 &&
        i + 1 < lines.length;
      if (isClearlyShortEnd) {
        flushProse();
      }
    }

    flushProse();
  }

  return blocks;
}

/**
 * Converts raw PDF/OCR text with hard line breaks into clean, editable plain text
 * with reflowed paragraphs separated by blank lines.
 */
export function reflowTextToEditablePlainText(rawText: string): string {
  const blocks = parseDocumentBlocks(rawText, true);
  return blocks.map((b) => b.text).join('\n\n');
}
