import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const DEFAULT_PHRASES = [
  'Thinking',
  'Reading the context',
  'Connecting the details',
  'Forming a response',
];

const ASCII_FRAMES = ['|', '/', '-', '\\'] as const;
const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export type ReasoningTextVariant = 'cascade' | 'swap' | 'scramble';

export interface ReasoningTextProps {
  phrases?: string[];
  variant?: ReasoningTextVariant;
  interval?: number;
  shimmerDuration?: number;
  indicator?: ReactNode;
  className?: string;
}

function AsciiLineLoader() {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setFrame((prev) => (prev + 1) % ASCII_FRAMES.length);
    }, 110);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-4 w-3.5 items-center justify-center font-mono text-[13px] font-semibold leading-none text-[#0D9488]"
    >
      {ASCII_FRAMES[frame]}
    </span>
  );
}

function ScrambleText({
  text,
  shimmerDuration,
}: {
  text: string;
  shimmerDuration: number;
}) {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    let step = 0;
    const total = text.length;
    const timer = window.setInterval(() => {
      step += 1;
      const next = text
        .split('')
        .map((ch, idx) => {
          if (ch === ' ' || ch === '…') return ch;
          if (idx < step) return ch;
          return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
        })
        .join('');
      setDisplay(next);
      if (step >= total) {
        window.clearInterval(timer);
      }
    }, 22);
    return () => window.clearInterval(timer);
  }, [text]);

  return (
    <span
      className="col-start-1 row-start-1 inline-block justify-self-start whitespace-nowrap tabular-nums reasoning-shimmer-text"
      style={{ animationDuration: `${shimmerDuration}s` }}
    >
      {display}
    </span>
  );
}

export function ReasoningText({
  phrases = DEFAULT_PHRASES,
  variant = 'cascade',
  interval = 1800,
  shimmerDuration = 2.2,
  indicator,
  className,
}: ReasoningTextProps) {
  const [index, setIndex] = useState(0);
  const statusId = useId();
  const safePhrases = phrases.length > 0 ? phrases : DEFAULT_PHRASES;
  const phrase = safePhrases[index % safePhrases.length];

  const longestPhrase = useMemo(
    () =>
      safePhrases.reduce((longest, current) =>
        current.length > longest.length ? current : longest,
      ),
    [safePhrases],
  );

  useEffect(() => {
    if (safePhrases.length < 2) return;
    const timer = window.setInterval(
      () => {
        setIndex((current) => (current + 1) % safePhrases.length);
      },
      Math.max(600, interval),
    );
    return () => window.clearInterval(timer);
  }, [interval, safePhrases.length]);

  const activeText = `${phrase}…`;

  return (
    <span
      role="status"
      aria-live="polite"
      aria-labelledby={statusId}
      className={cn(
        'inline-flex items-center gap-2 text-[13px] font-medium text-[#64748B]',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center"
      >
        {indicator ?? <AsciiLineLoader />}
      </span>

      <span aria-hidden="true" className="grid overflow-hidden text-left">
        <span className="invisible col-start-1 row-start-1 whitespace-nowrap">
          {longestPhrase}…
        </span>

        {variant === 'cascade' ? (
          <span
            key={phrase}
            className="col-start-1 row-start-1 inline-block justify-self-start whitespace-pre"
          >
            {activeText.split('').map((character, characterIndex) => (
              <span
                key={`${phrase}-${characterIndex}`}
                className="inline-block whitespace-pre reasoning-cascade-char reasoning-shimmer-text"
                style={{
                  animationDelay: `${characterIndex * 22}ms, 0ms`,
                  animationDuration: `300ms, ${shimmerDuration}s`,
                }}
              >
                {character}
              </span>
            ))}
          </span>
        ) : variant === 'scramble' ? (
          <ScrambleText
            key={phrase}
            text={activeText}
            shimmerDuration={shimmerDuration}
          />
        ) : (
          <span
            key={phrase}
            className="col-start-1 row-start-1 inline-block justify-self-start whitespace-nowrap reasoning-swap-text reasoning-shimmer-text"
            style={{
              animationDuration: `220ms, ${shimmerDuration}s`,
            }}
          >
            {activeText}
          </span>
        )}
      </span>

      <span id={statusId} className="sr-only">
        {phrase}
      </span>
    </span>
  );
}

export default ReasoningText;
