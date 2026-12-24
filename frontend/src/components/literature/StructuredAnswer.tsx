import { Fragment, useMemo } from 'react';
import { cn } from '@/lib/utils';

type ParsedBlock =
  | { type: 'heading'; text: string }
  | { type: 'ordered'; items: Array<{ num: string; text: string }> }
  | { type: 'bullets'; items: string[] }
  | { type: 'paragraph'; text: string };

interface StructuredAnswerProps {
  content: string;
  onJumpToSource?: (sourceNumber: number) => void;
  className?: string;
}

const HEADING_RE = /^(?:#{1,4}\s+(.+)|\*\*([^*]{3,90}:?)\*\*:?)$/;
const ORDERED_RE = /^(\d+)[.)]\s+(.+)$/;
const BULLET_RE = /^(?:[-*•])\s+(.+)$/;

function parseAnswerBlocks(raw: string): ParsedBlock[] {
  const normalized = raw
    .replace(/\r\n/g, '\n')
    // Ensure inline numbered items that got flattened onto one line split cleanly
    .replace(/([.:;])\s+(\d+[.)]\s+)/g, '$1\n$2')
    // Ensure inline " * " markdown bullets split cleanly when preceded by sentence end
    .replace(/([.:])\s+\*\s+(?=[A-Z*])/g, '$1\n* ')
    .trim();

  if (!normalized) return [];

  const lines = normalized.split('\n').map((l) => l.trim());
  const blocks: ParsedBlock[] = [];

  let currentParagraph: string[] = [];
  let currentBullets: string[] = [];
  let currentOrdered: Array<{ num: string; text: string }> = [];

  const flushParagraph = () => {
    if (currentParagraph.length > 0) {
      blocks.push({ type: 'paragraph', text: currentParagraph.join(' ') });
      currentParagraph = [];
    }
  };
  const flushBullets = () => {
    if (currentBullets.length > 0) {
      blocks.push({ type: 'bullets', items: currentBullets });
      currentBullets = [];
    }
  };
  const flushOrdered = () => {
    if (currentOrdered.length > 0) {
      blocks.push({ type: 'ordered', items: currentOrdered });
      currentOrdered = [];
    }
  };

  for (const line of lines) {
    if (!line) {
      flushParagraph();
      flushBullets();
      flushOrdered();
      continue;
    }

    const headingMatch = line.match(HEADING_RE);
    if (headingMatch) {
      flushParagraph();
      flushBullets();
      flushOrdered();
      const title = (headingMatch[1] || headingMatch[2] || '').replace(/:$/, '').trim();
      if (title) blocks.push({ type: 'heading', text: title });
      continue;
    }

    const orderedMatch = line.match(ORDERED_RE);
    if (orderedMatch) {
      flushParagraph();
      flushBullets();
      currentOrdered.push({ num: orderedMatch[1], text: orderedMatch[2].trim() });
      continue;
    }

    const bulletMatch = line.match(BULLET_RE);
    if (bulletMatch) {
      flushParagraph();
      flushOrdered();
      currentBullets.push(bulletMatch[1].trim());
      continue;
    }

    if (currentBullets.length > 0) {
      currentBullets[currentBullets.length - 1] += ` ${line}`;
    } else if (currentOrdered.length > 0) {
      currentOrdered[currentOrdered.length - 1].text += ` ${line}`;
    } else {
      currentParagraph.push(line);
    }
  }

  flushParagraph();
  flushBullets();
  flushOrdered();

  return blocks;
}

function renderInlineContent(
  text: string,
  onJumpToSource?: (sourceNumber: number) => void,
) {
  // Tokenize bold (**...**), inline code (`...`), and source citations ([Source 1] or [Source 1, 2])
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[Source\s+[\d,\s]+\]|\[Pub\s*#\d+[^\]]*\])/gi;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#0E1F2F]">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#F1F5F9] px-1 py-0.5 font-mono text-[11.5px] font-medium text-[#0E1F2F]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (/^\[Source\s+[\d,\s]+\]$/i.test(part)) {
      const nums = Array.from(part.matchAll(/\d+/g)).map((m) => Number(m[0]));
      return (
        <span key={idx} className="inline-flex items-center gap-1 mx-0.5 align-baseline">
          {nums.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => onJumpToSource?.(num)}
              title={`Jump to Source ${num}`}
              className={cn(
                'inline-flex items-center rounded border border-[#BFE0E4] bg-[#EDF6F7] px-1.5 py-0 text-[10.5px] font-semibold text-[#0F766E] tabular-nums leading-[18px] transition-colors',
                onJumpToSource && 'hover:bg-[#0D9488] hover:text-white hover:border-[#0D9488] cursor-pointer',
              )}
            >
              S{num}
            </button>
          ))}
        </span>
      );
    }

    if (/^\[Pub\s*#\d+/i.test(part)) {
      const label = part.slice(1, -1).split('|')[0]?.trim() || part;
      return (
        <span
          key={idx}
          className="inline-flex items-center rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0 mx-0.5 text-[10.5px] font-semibold text-[#33638F] tabular-nums leading-[18px]"
        >
          {label}
        </span>
      );
    }

    return <Fragment key={idx}>{part.replace(/\*\*/g, '')}</Fragment>;
  });
}

export function StructuredAnswer({
  content,
  onJumpToSource,
  className,
}: StructuredAnswerProps) {
  const blocks = useMemo(() => parseAnswerBlocks(content), [content]);

  if (blocks.length === 0) {
    return (
      <p className="text-[13px] text-[#64748B]">
        No structured synthesis summary available for this query.
      </p>
    );
  }

  return (
    <div className={cn('space-y-3.5 text-[13px] leading-[1.68] text-[#334155]', className)}>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h4
              key={idx}
              className="flex items-center gap-2 pt-1.5 text-[13.5px] font-semibold text-[#0E1F2F] tracking-[-0.01em] border-b border-[#EEF2F6] pb-1.5"
            >
              <span className="h-3.5 w-[3px] rounded-full bg-[#0D9488] shrink-0" />
              <span>{block.text}</span>
            </h4>
          );
        }

        if (block.type === 'ordered') {
          return (
            <ol key={idx} className="space-y-2">
              {block.items.map((item, itemIdx) => (
                <li
                  key={itemIdx}
                  className="flex items-start gap-3 rounded-lg border border-[#EEF2F6] bg-[#F8FAFC]/80 px-3.5 py-2.5"
                >
                  <span className="mt-0.5 flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md bg-[#0E1F2F] text-[10.5px] font-semibold text-white tabular-nums">
                    {item.num}
                  </span>
                  <div className="min-w-0 flex-1 text-[13px] leading-[1.62] text-[#334155]">
                    {renderInlineContent(item.text, onJumpToSource)}
                  </div>
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === 'bullets') {
          return (
            <ul key={idx} className="space-y-2 pl-1">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-2.5">
                  <span
                    className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 text-[13px] leading-[1.64] text-[#334155]">
                    {renderInlineContent(item, onJumpToSource)}
                  </div>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={idx} className="text-[13px] leading-[1.68] text-[#334155]">
            {renderInlineContent(block.text, onJumpToSource)}
          </p>
        );
      })}
    </div>
  );
}
