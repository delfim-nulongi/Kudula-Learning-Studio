import React from 'react';

interface RichTutorTextProps {
  text: string;
  streaming?: boolean;
  className?: string;
}

/**
 * Renders inline Markdown bold (**text** or __text__), inline code (`code`),
 * and citation markers ([C1]) safely as React elements — zero dangerouslySetInnerHTML,
 * zero raw "**" or "##" markers visible to learners.
 */
function renderInline(line: string, streaming = false): React.ReactNode[] {
  // While streaming, strip an odd/unclosed trailing "**" so users never see raw asterisks flicker
  let cleaned = line;
  if (streaming) {
    const starPairs = cleaned.match(/\*\*/g)?.length ?? 0;
    if (starPairs % 2 === 1) {
      const lastIdx = cleaned.lastIndexOf('**');
      cleaned = cleaned.slice(0, lastIdx) + cleaned.slice(lastIdx + 2);
    }
  }

  // Strip stray empty bold markers or leftover heading hashes inside lines
  cleaned = cleaned.replace(/\*\*\s*\*\*/g, '');

  const nodes: React.ReactNode[] = [];
  // Match **bold**, __bold__, `code`, or [C1] citation tags
  const tokenRegex = /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+?`|\[C\d+\])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = tokenRegex.exec(cleaned);
  let keyIdx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(cleaned.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      const inner = token.slice(2, -2);
      nodes.push(
        <strong key={`b_${keyIdx++}`} className="font-bold text-[var(--color-text-primary)]">
          {inner}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`c_${keyIdx++}`}
          className="rounded bg-[var(--color-bg-surface)] px-1 py-0.5 font-mono text-[11px] text-[var(--color-action-primary)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (/^\[C\d+\]$/.test(token)) {
      nodes.push(
        <span
          key={`cit_${keyIdx++}`}
          className="mx-0.5 inline-block font-mono text-[10px] font-bold text-[var(--color-action-primary)]"
        >
          {token}
        </span>,
      );
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
    match = tokenRegex.exec(cleaned);
  }

  if (lastIndex < cleaned.length) {
    nodes.push(cleaned.slice(lastIndex));
  }

  return nodes;
}

/**
 * Clean, safe React formatter for Tutor Kudu replies (both persisted and live-streamed).
 * Converts Markdown headings (##, ###, #) into clean bold titles, **text** into <strong>,
 * and unordered/ordered lists into crisp structured lists without exposing raw syntax.
 */
export function RichTutorText({ text, streaming = false, className = '' }: RichTutorTextProps) {
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Blank line -> vertical rhythm handled via space-y
    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rules (--- or ***)
    if (/^[-*_]{3,}$/.test(trimmed)) {
      elements.push(
        <hr key={`hr_${i}`} className="my-1.5 border-[var(--color-border-default)]" />,
      );
      i += 1;
      continue;
    }

    // Markdown headings (#, ##, ###, ####) -> clean bold title (zero "#" symbols)
    const headingMatch = trimmed.match(/^#{1,6}\s+(.*)$/);
    if (headingMatch) {
      // Strip wrapping ** inside headings since heading is already bold
      const headingText = headingMatch[1].replace(/^\*\*(.*)\*\*$/, '$1').trim();
      elements.push(
        <p
          key={`h_${i}`}
          className="pt-1 text-xs font-bold leading-snug text-[var(--color-text-primary)]"
        >
          {renderInline(headingText, streaming)}
        </p>,
      );
      i += 1;
      continue;
    }

    // Unordered list block (- item or * item or • item)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      elements.push(
        <ul key={`ul_${startIdx}`} className="list-disc space-y-1 pl-4">
          {items.map((item, idx) => (
            <li key={`li_${startIdx}_${idx}`} className="leading-relaxed">
              {renderInline(item, streaming)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list block (1. item or 1) item)
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      elements.push(
        <ol key={`ol_${startIdx}`} className="list-decimal space-y-1 pl-4">
          {items.map((item, idx) => (
            <li key={`oli_${startIdx}_${idx}`} className="leading-relaxed">
              {renderInline(item, streaming)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Standard paragraph (accumulate consecutive plain lines)
    const paraLines: string[] = [trimmed];
    const startIdx = i;
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^#{1,6}\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !/^[-*_]{3,}$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    elements.push(
      <p key={`p_${startIdx}`} className="leading-relaxed break-words">
        {paraLines.map((pl, idx) => (
          <React.Fragment key={`pl_${idx}`}>
            {idx > 0 && <br />}
            {renderInline(pl, streaming && i >= lines.length && idx === paraLines.length - 1)}
          </React.Fragment>
        ))}
      </p>,
    );
  }

  return <div className={`space-y-1.5 ${className}`}>{elements}</div>;
}
