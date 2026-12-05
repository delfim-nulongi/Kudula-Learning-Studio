import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { ExamModeGeneratedMaterial } from '@/src/types/contracts';

// Mobile-friendly pocket sheet dimensions (A5 portrait: 420 x 595 pt)
const PAGE_WIDTH = 420;
const PAGE_HEIGHT = 595;
const MARGIN_X = 28;
const MARGIN_TOP = 46;
const MARGIN_BOTTOM = 34;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const COLOR_NAVY = rgb(0.06, 0.11, 0.22);
const COLOR_ACCENT = rgb(0.0, 0.4, 0.57);
const COLOR_TEXT = rgb(0.11, 0.15, 0.23);
const COLOR_MUTED = rgb(0.4, 0.46, 0.55);
const COLOR_BORDER = rgb(0.84, 0.88, 0.93);
const COLOR_BADGE_BG = rgb(0.93, 0.96, 0.99);

/**
 * Replaces characters outside StandardFonts WinAnsiEncoding so pdf-lib renders crisp
 * Portuguese diacritics (á à â ã é ê í ó ô õ ú ç º ª – — « ») without throwing.
 */
function toWinAnsiSafe(input: string): string {
  const replaced = input
    .replace(/\r\n/g, '\n')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/→|⇒/g, '->')
    .replace(/←|⇐/g, '<-')
    .replace(/↔/g, '<->')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/≠/g, '!=')
    .replace(/≈/g, '~=')
    .replace(/×/g, 'x')
    .replace(/÷/g, '/')
    .replace(/√/g, 'sqrt')
    .replace(/∞/g, 'infinito')
    .replace(/•|▪|◦|▸/g, '-')
    .replace(/…/g, '...')
    .replace(/\t/g, '  ');

  let safe = '';
  for (let i = 0; i < replaced.length; i += 1) {
    const code = replaced.charCodeAt(i);
    // Basic printable ASCII + Latin-1 supplement (covers all PT/FR accents, º, ª, «, »)
    // plus en-dash (8211), em-dash (8212), euro (8364)
    if (
      code === 10 ||
      (code >= 32 && code <= 126) ||
      (code >= 160 && code <= 255) ||
      code === 8211 ||
      code === 8212 ||
      code === 8364
    ) {
      safe += replaced[i];
    } else if (code >= 0xd800 && code <= 0xdfff) {
      // Skip surrogate pairs (emojis) silently
      continue;
    } else {
      safe += ' ';
    }
  }
  return safe.replace(/ {2,}/g, ' ');
}

function stripInlineMarkdown(line: string): string {
  return line
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function wrapTextToLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string[] {
  const safe = toWinAnsiSafe(text).trim();
  if (!safe) return [];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Break ultra-long unspaced tokens safely
      if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
        let slice = '';
        for (const ch of word) {
          if (font.widthOfTextAtSize(slice + ch, fontSize) <= maxWidth) {
            slice += ch;
          } else {
            if (slice) lines.push(slice);
            slice = ch;
          }
        }
        current = slice;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function slugifyFilename(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'guia-estudo'
  );
}

/**
 * Generates an ultra-light (< 300 KB, typically 10–45 KB), offline, mobile-friendly
 * pocket PDF ("Modo Bolso") completely client-side via pdf-lib with StandardFonts.
 */
export async function generatePocketStudyPdfBytes(
  material: ExamModeGeneratedMaterial,
): Promise<{ bytes: Uint8Array; filename: string; sizeKb: number }> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(toWinAnsiSafe(`Kudula Learning Studio — ${material.title}`));
  pdfDoc.setAuthor('Kudula Learning Studio');
  pdfDoc.setSubject(toWinAnsiSafe(material.documentTitle));
  pdfDoc.setCreator('Kudula Learning Studio — Modo Exame');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pages: PDFPage[] = [];
  let currentPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  pages.push(currentPage);
  let cursorY = PAGE_HEIGHT - MARGIN_TOP;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < MARGIN_BOTTOM) {
      currentPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      pages.push(currentPage);
      cursorY = PAGE_HEIGHT - MARGIN_TOP;
    }
  };

  // --- Cover / Header Strip on Page 1 ---
  const titleLines = wrapTextToLines(material.title, fontBold, 13.5, CONTENT_WIDTH - 16);
  const docLabel = `Documento: ${material.documentTitle}${
    material.examDocumentTitle ? `  |  Enunciado: ${material.examDocumentTitle}` : ''
  }`;
  const docLines = wrapTextToLines(docLabel, fontRegular, 8.5, CONTENT_WIDTH - 16);

  const headerCardHeight = 14 + titleLines.length * 16 + docLines.length * 11.5 + 10;
  currentPage.drawRectangle({
    x: MARGIN_X,
    y: cursorY - headerCardHeight,
    width: CONTENT_WIDTH,
    height: headerCardHeight,
    color: COLOR_BADGE_BG,
    borderColor: COLOR_BORDER,
    borderWidth: 0.75,
  });

  // Top accent bar inside header box
  currentPage.drawRectangle({
    x: MARGIN_X,
    y: cursorY - 3,
    width: CONTENT_WIDTH,
    height: 3,
    color: COLOR_ACCENT,
  });

  let boxY = cursorY - 17;
  for (const line of titleLines) {
    currentPage.drawText(line, {
      x: MARGIN_X + 8,
      y: boxY,
      size: 13.5,
      font: fontBold,
      color: COLOR_NAVY,
    });
    boxY -= 16;
  }

  for (const line of docLines) {
    currentPage.drawText(line, {
      x: MARGIN_X + 8,
      y: boxY,
      size: 8.5,
      font: fontRegular,
      color: COLOR_MUTED,
    });
    boxY -= 11.5;
  }

  cursorY = cursorY - headerCardHeight - 14;

  // --- Body Markdown Rendering ---
  const rawLines = material.contentMarkdown.replace(/\r\n/g, '\n').split('\n');

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      cursorY -= 5;
      continue;
    }

    // Horizontal divider
    if (/^[-*_]{3,}$/.test(trimmed)) {
      ensureSpace(10);
      currentPage.drawLine({
        start: { x: MARGIN_X, y: cursorY },
        end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY },
        thickness: 0.5,
        color: COLOR_BORDER,
      });
      cursorY -= 9;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = stripInlineMarkdown(headingMatch[2]);
      const fontSize = level <= 2 ? 11.2 : 10.2;
      const lineHeight = level <= 2 ? 14.5 : 13.5;
      const wrapped = wrapTextToLines(headingText, fontBold, fontSize, CONTENT_WIDTH);
      ensureSpace(wrapped.length * lineHeight + 10);
      cursorY -= 4;
      for (const line of wrapped) {
        currentPage.drawText(line, {
          x: MARGIN_X,
          y: cursorY,
          size: fontSize,
          font: fontBold,
          color: level <= 2 ? COLOR_ACCENT : COLOR_NAVY,
        });
        cursorY -= lineHeight;
      }
      cursorY -= 2;
      continue;
    }

    // Unordered list items
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      const text = stripInlineMarkdown(bulletMatch[1]);
      const fontSize = 9.5;
      const lineHeight = 13;
      const wrapped = wrapTextToLines(text, fontRegular, fontSize, CONTENT_WIDTH - 12);
      ensureSpace(wrapped.length * lineHeight + 3);
      wrapped.forEach((line, idx) => {
        if (idx === 0) {
          currentPage.drawText('-', {
            x: MARGIN_X + 2,
            y: cursorY,
            size: fontSize,
            font: fontBold,
            color: COLOR_ACCENT,
          });
        }
        currentPage.drawText(line, {
          x: MARGIN_X + 12,
          y: cursorY,
          size: fontSize,
          font: fontRegular,
          color: COLOR_TEXT,
        });
        cursorY -= lineHeight;
      });
      cursorY -= 2;
      continue;
    }

    // Bold lead-in lines like "**Resposta Direta:** ..." or "**Referência:** [C1]"
    const leadMatch = trimmed.match(/^\*\*([^*]+?)\*\*\s*(.*)$/);
    if (leadMatch) {
      const label = toWinAnsiSafe(leadMatch[1].trim());
      const rest = stripInlineMarkdown(leadMatch[2]);
      const fontSize = 9.5;
      const lineHeight = 13;
      const combined = rest ? `${label} ${rest}` : label;
      const wrapped = wrapTextToLines(combined, fontRegular, fontSize, CONTENT_WIDTH);
      ensureSpace(wrapped.length * lineHeight + 3);
      wrapped.forEach((line, idx) => {
        const useBold = idx === 0 && !rest;
        currentPage.drawText(line, {
          x: MARGIN_X,
          y: cursorY,
          size: fontSize,
          font: useBold ? fontBold : fontRegular,
          color: useBold ? COLOR_NAVY : COLOR_TEXT,
        });
        cursorY -= lineHeight;
      });
      cursorY -= 2;
      continue;
    }

    // Regular paragraph line
    const plain = stripInlineMarkdown(trimmed);
    const fontSize = 9.5;
    const lineHeight = 13;
    const wrapped = wrapTextToLines(plain, fontRegular, fontSize, CONTENT_WIDTH);
    ensureSpace(wrapped.length * lineHeight + 3);
    for (const line of wrapped) {
      currentPage.drawText(line, {
        x: MARGIN_X,
        y: cursorY,
        size: fontSize,
        font: fontRegular,
        color: COLOR_TEXT,
      });
      cursorY -= lineHeight;
    }
    cursorY -= 2.5;
  }

  // --- Verified Citations Index at the End ---
  if (material.citations.length > 0) {
    ensureSpace(34);
    cursorY -= 6;
    currentPage.drawLine({
      start: { x: MARGIN_X, y: cursorY },
      end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY },
      thickness: 0.75,
      color: COLOR_BORDER,
    });
    cursorY -= 14;
    currentPage.drawText(toWinAnsiSafe('Referências Verificadas na Sebenta'), {
      x: MARGIN_X,
      y: cursorY,
      size: 10,
      font: fontBold,
      color: COLOR_NAVY,
    });
    cursorY -= 13;

    material.citations.forEach((cit, idx) => {
      const refLine = `[C${idx + 1}] ${cit.documentTitle} - ${cit.sectionHeading} (Pág. ${cit.pageNumber})`;
      const wrapped = wrapTextToLines(refLine, fontRegular, 8.2, CONTENT_WIDTH);
      ensureSpace(wrapped.length * 10.5 + 3);
      for (const line of wrapped) {
        currentPage.drawText(line, {
          x: MARGIN_X,
          y: cursorY,
          size: 8.2,
          font: fontRegular,
          color: COLOR_MUTED,
        });
        cursorY -= 10.5;
      }
    });
  }

  // --- Discreet Running Header & Footer on Every Page ---
  const totalPages = pages.length;
  const dateStr = (() => {
    try {
      return new Intl.DateTimeFormat('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(new Date(material.generatedAt || Date.now()));
    } catch {
      return '';
    }
  })();

  const headerText = toWinAnsiSafe('Kudula Learning Studio — Guia de Estudo');
  const shortDocName = toWinAnsiSafe(
    material.documentTitle.length > 44
      ? `${material.documentTitle.slice(0, 41)}...`
      : material.documentTitle,
  );

  pages.forEach((page, index) => {
    const pageTag = toWinAnsiSafe(`Pág. ${index + 1}/${totalPages}`);
    const pageTagWidth = fontRegular.widthOfTextAtSize(pageTag, 7.5);

    page.drawText(headerText, {
      x: MARGIN_X,
      y: PAGE_HEIGHT - 24,
      size: 7.8,
      font: fontBold,
      color: COLOR_MUTED,
    });
    page.drawText(pageTag, {
      x: PAGE_WIDTH - MARGIN_X - pageTagWidth,
      y: PAGE_HEIGHT - 24,
      size: 7.5,
      font: fontRegular,
      color: COLOR_MUTED,
    });
    page.drawLine({
      start: { x: MARGIN_X, y: PAGE_HEIGHT - 30 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: PAGE_HEIGHT - 30 },
      thickness: 0.4,
      color: COLOR_BORDER,
    });

    // Subtle pocket footer
    const footerText = toWinAnsiSafe(
      dateStr ? `${shortDocName} · Modo Bolso · ${dateStr}` : `${shortDocName} · Modo Bolso`,
    );
    page.drawText(footerText, {
      x: MARGIN_X,
      y: 16,
      size: 7.2,
      font: fontRegular,
      color: COLOR_MUTED,
    });
  });

  const bytes = await pdfDoc.save({ useObjectStreams: true });
  const modeSlug =
    material.mode === 'solve_exam'
      ? 'enunciado-resolvido'
      : material.mode === 'qa_20'
        ? 'questionario-20-pr'
        : 'revisao-vespera';
  const filename = `kudula-${modeSlug}-${slugifyFilename(material.documentTitle)}.pdf`;
  const sizeKb = Math.max(1, Math.round(bytes.byteLength / 1024));

  return { bytes, filename, sizeKb };
}

export async function downloadPocketStudyPdf(
  material: ExamModeGeneratedMaterial,
): Promise<{ filename: string; sizeKb: number }> {
  const { bytes, filename, sizeKb } = await generatePocketStudyPdfBytes(material);
  const arrayBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(arrayBuffer).set(bytes);
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { filename, sizeKb };
}
