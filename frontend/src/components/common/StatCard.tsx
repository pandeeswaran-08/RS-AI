import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  meta?: string;
  metaVariant?: 'teal' | 'success' | 'blue' | 'warning' | 'neutral';
  className?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  meta,
  className,
}: StatCardProps) {
  const displayValue =
    typeof value === 'number' && value < 10 ? `0${value}` : String(value);

  return (
    <div
      className={cn(
        'bio-card bio-card-interactive px-4 py-3.5 flex flex-col justify-between gap-2 animate-page-in relative overflow-hidden group',
        className,
      )}
    >
      <span
        className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#0D9488]/0 via-[#0D9488]/60 to-[#0D9488]/0 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        aria-hidden="true"
      />
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12px] font-medium text-[#64748B] leading-snug pt-0.5">
          {label}
        </span>
        <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] ring-1 ring-[#E2E8F0]/80 text-[#0E1F2F] transition-all duration-200 group-hover:bg-[#EDF6F7] group-hover:ring-[#BFE0E4] group-hover:text-[#0D9488] group-hover:scale-[1.04]">
          <Icon className="h-[17px] w-[17px]" strokeWidth={1.65} />
        </span>
      </div>
      <div>
        <p className="font-display text-[26px] font-semibold leading-none tracking-[-0.025em] text-[#0E1F2F] tabular-nums">
          {displayValue}
        </p>
        {meta && (
          <p className="mt-1 text-[11px] text-[#64748B] truncate">{meta}</p>
        )}
      </div>
    </div>
  );
}
