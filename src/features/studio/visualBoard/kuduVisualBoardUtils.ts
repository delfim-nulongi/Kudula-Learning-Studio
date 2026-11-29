import { pickLocale } from '@/src/lib/i18n';
import type {
  AppLocale,
  KuduVoiceVisualAid,
  StudioChatMessage,
} from '@/src/types/contracts';

const FORMULA_LINE_REGEX =
  /(?:^|\n)\s*(?:[A-Za-zÀ-ÿμΔΣπλΩθ][A-Za-z0-9_().,\s]{0,22}\s*=\s*[^.\n]{3,80}(?:[+\-*/^×÷√∑∫%]|\d))/;

const MATH_DELIMITER_REGEX = /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)/;

const CODE_BLOCK_REGEX = /```[\w-]*\n([\s\S]*?)```/g;

const MARKDOWN_TABLE_REGEX = /\|[^\n]+\|\s*\n\|\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|/;

const EXAMPLE_OR_PROJECTION_REGEX =
  /\b(exemplo|exemplos|cenário|cenários|projecção|projecções|projeção|projeções|simulação|tabela|comparação|caso prático|example|examples|scenario|projection|projections|table|comparison|exemple|scénario|projection|tableau|comparaison)\b/i;

function cleanHeadingText(raw: string): string {
  return raw
    .replace(/^#{1,6}\s+/, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/[:\-–—]\s*$/, '')
    .trim();
}

function inferTitleFromContent(content: string, fallback: string): string {
  const lines = content
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines.slice(0, 6)) {
    if (/^#{1,4}\s+/.test(line)) {
      const cleaned = cleanHeadingText(line);
      if (cleaned.length >= 4 && cleaned.length <= 90) return cleaned;
    }
    const boldMatch = line.match(/^\*\*([^*]{4,80})\*\*/);
    if (boldMatch) {
      const cleaned = cleanHeadingText(boldMatch[1]);
      if (cleaned.length >= 4) return cleaned;
    }
  }

  const firstSentence = (lines[0] || '')
    .replace(/^[-*•\d.)]+\s+/, '')
    .split(/(?<=[.!?])\s+/)[0]
    ?.trim();

  if (firstSentence && firstSentence.length >= 6) {
    return firstSentence.length > 76 ? `${firstSentence.slice(0, 73).trim()}...` : firstSentence;
  }

  return fallback;
}

function extractFormulaBody(content: string): string | null {
  const blocks: string[] = [];

  // 1. Display math $$...$$ or \[...\]
  const displayMathMatches = content.match(/\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]/g);
  if (displayMathMatches) {
    for (const match of displayMathMatches) {
      const stripped = match
        .replace(/^\$\$|\$\$$/g, '')
        .replace(/^\\\[|\\\]$/g, '')
        .trim();
      if (stripped) blocks.push(stripped);
    }
  }

  // 2. Fenced code/math blocks
  let codeMatch: RegExpExecArray | null;
  const codeRegex = new RegExp(CODE_BLOCK_REGEX.source, 'g');
  while ((codeMatch = codeRegex.exec(content)) !== null) {
    const snippet = codeMatch[1]?.trim();
    if (snippet && snippet.length >= 6) {
      blocks.push(snippet);
    }
  }

  if (blocks.length > 0) {
    return blocks.slice(0, 3).join('\n\n');
  }

  // 3. Explicit equation lines
  const equationLines = content
    .split('\n')
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length >= 6 &&
        line.length <= 120 &&
        !line.startsWith('|') &&
        /^[A-Za-zÀ-ÿμΔΣπλΩθ`*]/.test(line) &&
        /\s=\s/.test(line) &&
        /[0-9+\-*/^×÷√∑∫%()]/.test(line),
    );

  if (equationLines.length > 0) {
    return equationLines
      .slice(0, 6)
      .map((line) => line.replace(/`/g, '').trim())
      .join('\n');
  }

  return null;
}

function classifyMessageVisualKind(content: string): KuduVoiceVisualAid['kind'] {
  if (
    MATH_DELIMITER_REGEX.test(content) ||
    CODE_BLOCK_REGEX.test(content) ||
    FORMULA_LINE_REGEX.test(content)
  ) {
    return 'formula';
  }
  if (MARKDOWN_TABLE_REGEX.test(content) || EXAMPLE_OR_PROJECTION_REGEX.test(content)) {
    return 'example';
  }
  return 'concept';
}

export function createPinnedVisualAidFromMessage(
  msg: StudioChatMessage,
  locale: AppLocale,
): KuduVoiceVisualAid {
  const kind = classifyMessageVisualKind(msg.content);
  const fallbackTitle = pickLocale(locale, {
    pt:
      kind === 'formula'
        ? 'Fórmula & Modelo do Tutor Kudu'
        : kind === 'example'
          ? 'Projecção & Exemplo do Tutor Kudu'
          : 'Conceito Projectado pelo Tutor Kudu',
    ptPT:
      kind === 'formula'
        ? 'Fórmula & Modelo do Tutor Kudu'
        : kind === 'example'
          ? 'Projeção & Exemplo do Tutor Kudu'
          : 'Conceito Projetado pelo Tutor Kudu',
    en:
      kind === 'formula'
        ? 'Tutor Kudu Formula & Model'
        : kind === 'example'
          ? 'Tutor Kudu Projection & Example'
          : 'Projected Concept from Tutor Kudu',
    fr:
      kind === 'formula'
        ? 'Formule & Modèle de Tutor Kudu'
        : kind === 'example'
          ? 'Projection & Exemple de Tutor Kudu'
          : 'Concept projeté par Tutor Kudu',
  });

  const firstCitation = msg.citations[0];

  return {
    id: `pinned_${msg.id}`,
    kind,
    title: inferTitleFromContent(msg.content, fallbackTitle),
    subtitle: pickLocale(locale, {
      pt: 'Fixado do chat de texto',
      en: 'Pinned from text chat',
      fr: 'Épinglé depuis le chat texte',
    }),
    body: msg.content.trim(),
    documentId: firstCitation?.documentId,
    documentTitle: firstCitation?.documentTitle,
    chunkId: firstCitation?.chunkId,
    pageNumber: firstCitation?.pageNumber,
    sectionHeading: firstCitation?.sectionHeading,
    createdAt: msg.createdAt,
  };
}

export function extractVisualAidsFromMessages(
  messages: StudioChatMessage[],
  locale: AppLocale,
): KuduVoiceVisualAid[] {
  const extracted: KuduVoiceVisualAid[] = [];
  const seenCitationKeys = new Set<string>();
  const tutorMessages = [...messages].filter((m) => m.role === 'tutor').reverse();

  const textChatLabel = pickLocale(locale, {
    pt: 'Chat de texto',
    en: 'Text chat',
    fr: 'Chat texte',
  });

  for (const msg of tutorMessages) {
    const content = msg.content.trim();
    if (!content) continue;

    let emittedStructuredCard = false;

    // 1. Formulas, equations, models, or code snippets
    const formulaBody = extractFormulaBody(content);
    if (formulaBody) {
      extracted.push({
        id: `txt_formula_${msg.id}`,
        kind: 'formula',
        title: inferTitleFromContent(
          content,
          pickLocale(locale, {
            pt: 'Fórmula & Estrutura',
            en: 'Formula & Structure',
            fr: 'Formule & Structure',
          }),
        ),
        subtitle: textChatLabel,
        body: content.length <= 900 ? content : formulaBody,
        createdAt: msg.createdAt,
      });
      emittedStructuredCard = true;
    }

    // 2. Tables, projections, comparative breakdowns, or practical examples
    const hasTable = MARKDOWN_TABLE_REGEX.test(content);
    const hasExampleOrProjection = EXAMPLE_OR_PROJECTION_REGEX.test(content);
    if (!emittedStructuredCard && (hasTable || hasExampleOrProjection)) {
      extracted.push({
        id: `txt_example_${msg.id}`,
        kind: 'example',
        title: inferTitleFromContent(
          content,
          pickLocale(locale, {
            pt: hasTable ? 'Tabela & Projecção' : 'Exemplo Prático',
            ptPT: hasTable ? 'Tabela & Projeção' : 'Exemplo Prático',
            en: hasTable ? 'Table & Projection' : 'Practical Example',
            fr: hasTable ? 'Tableau & Projection' : 'Exemple pratique',
          }),
        ),
        subtitle: textChatLabel,
        body: content.length > 1400 ? `${content.slice(0, 1397).trim()}...` : content,
        createdAt: msg.createdAt,
      });
      emittedStructuredCard = true;
    }

    // 3. Structured conceptual synthesis (headings or bulleted breakdowns)
    const hasStructure =
      /(?:^|\n)(?:#{1,4}\s+|[-*•]\s+|\d+\.\s+)/.test(content) && content.length >= 110;
    if (!emittedStructuredCard && hasStructure) {
      extracted.push({
        id: `txt_concept_${msg.id}`,
        kind: 'concept',
        title: inferTitleFromContent(
          content,
          pickLocale(locale, {
            pt: 'Conceito-Chave',
            en: 'Key Concept',
            fr: 'Concept clé',
          }),
        ),
        subtitle: textChatLabel,
        body: content.length > 1200 ? `${content.slice(0, 1197).trim()}...` : content,
        createdAt: msg.createdAt,
      });
    }

    // 4. Verifiable grounded citations from Smart Library
    for (const cit of msg.citations) {
      const citKey = `${cit.documentId}:${cit.chunkId}`;
      if (seenCitationKeys.has(citKey)) continue;
      seenCitationKeys.add(citKey);

      extracted.push({
        id: `txt_cit_${cit.id}`,
        kind: 'citation',
        title: cit.sectionHeading || cit.documentTitle,
        subtitle: `${cit.documentTitle} · ${pickLocale(locale, { pt: 'Pág.', en: 'p.', fr: 'p.' })} ${cit.pageNumber}`,
        body: cit.excerpt,
        documentId: cit.documentId,
        documentTitle: cit.documentTitle,
        chunkId: cit.chunkId,
        pageNumber: cit.pageNumber,
        sectionHeading: cit.sectionHeading,
        createdAt: cit.createdAt || msg.createdAt,
      });
    }
  }

  return extracted.slice(0, 28);
}

export function mergeSynchronizedVisualAids(
  pinnedAids: KuduVoiceVisualAid[],
  voiceAids: KuduVoiceVisualAid[],
  textExtractedAids: KuduVoiceVisualAid[],
): KuduVoiceVisualAid[] {
  const merged: KuduVoiceVisualAid[] = [];
  const seenIds = new Set<string>();
  const seenCitations = new Set<string>();
  const seenPinnedMsgIds = new Set<string>();

  const pushUnique = (aid: KuduVoiceVisualAid, isPinned = false) => {
    if (seenIds.has(aid.id)) return;
    if (aid.kind === 'citation' && aid.documentId && aid.chunkId) {
      const key = `${aid.documentId}:${aid.chunkId}`;
      if (seenCitations.has(key)) return;
      seenCitations.add(key);
    }
    if (isPinned && aid.id.startsWith('pinned_')) {
      seenPinnedMsgIds.add(aid.id.slice('pinned_'.length));
    }
    if (!isPinned) {
      const msgMatch = aid.id.match(/^txt_(?:formula|example|concept)_(.+)$/);
      if (msgMatch && seenPinnedMsgIds.has(msgMatch[1])) {
        return;
      }
    }
    seenIds.add(aid.id);
    merged.push(aid);
  };

  for (const aid of pinnedAids) pushUnique(aid, true);
  for (const aid of voiceAids) pushUnique(aid, false);
  for (const aid of textExtractedAids) pushUnique(aid, false);

  return merged.slice(0, 40);
}
