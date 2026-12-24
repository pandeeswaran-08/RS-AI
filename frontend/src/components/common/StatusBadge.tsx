import { cn } from '@/lib/utils';

type StatusVariant =
  | 'Active'
  | 'Completed'
  | 'Processed'
  | 'Finalized'
  | 'In Review'
  | 'Processing'
  | 'Running'
  | 'Queued'
  | 'Draft'
  | 'Idle'
  | 'Error'
  | 'Answered'
  | 'Exploring'
  | 'Enriched'
  | 'Depleted';

const styleMap: Record<
  StatusVariant,
  { pill: string; dot: string; ping?: boolean }
> = {
  Completed: {
    pill: 'bg-[#ECFDF5] text-[#047857] ring-[#A7F3D0]/80',
    dot: 'bg-[#10B981]',
  },
  Processed: {
    pill: 'bg-[#ECFDF5] text-[#047857] ring-[#A7F3D0]/80',
    dot: 'bg-[#10B981]',
  },
  Finalized: {
    pill: 'bg-[#ECFDF5] text-[#047857] ring-[#A7F3D0]/80',
    dot: 'bg-[#10B981]',
  },
  Answered: {
    pill: 'bg-[#ECFDF5] text-[#047857] ring-[#A7F3D0]/80',
    dot: 'bg-[#10B981]',
  },
  Active: {
    pill: 'bg-[#ECFDF5] text-[#047857] ring-[#A7F3D0]/80',
    dot: 'bg-[#10B981]',
  },
  Enriched: {
    pill: 'bg-[#EDF6F7] text-[#0F766E] ring-[#BFE0E4]/90',
    dot: 'bg-[#0D9488]',
  },
  Running: {
    pill: 'bg-[#EDF6F7] text-[#0F766E] ring-[#99E0D8]/90',
    dot: 'bg-[#0D9488]',
    ping: true,
  },
  Processing: {
    pill: 'bg-[#EBF2F8] text-[#1F4060] ring-[#BDD3E8]/90',
    dot: 'bg-[#33638F]',
    ping: true,
  },
  Exploring: {
    pill: 'bg-[#EBF2F8] text-[#1F4060] ring-[#BDD3E8]/90',
    dot: 'bg-[#33638F]',
  },
  'In Review': {
    pill: 'bg-[#FFFBEB] text-[#B45309] ring-[#FDE68A]/90',
    dot: 'bg-[#F59E0B]',
  },
  Queued: {
    pill: 'bg-[#F1F5F9] text-[#475569] ring-[#CBD5E1]/70',
    dot: 'bg-[#94A3B8]',
  },
  Draft: {
    pill: 'bg-[#F1F5F9] text-[#475569] ring-[#CBD5E1]/70',
    dot: 'bg-[#94A3B8]',
  },
  Idle: {
    pill: 'bg-[#F1F5F9] text-[#475569] ring-[#CBD5E1]/70',
    dot: 'bg-[#94A3B8]',
  },
  Error: {
    pill: 'bg-[#FEF2F2] text-[#B91C1C] ring-[#FECACA]/90',
    dot: 'bg-[#EF4444]',
  },
  Depleted: {
    pill: 'bg-[#FEF2F2] text-[#B91C1C] ring-[#FECACA]/90',
    dot: 'bg-[#EF4444]',
  },
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const cfg = styleMap[status as StatusVariant] ?? {
    pill: 'bg-[#F1F5F9] text-[#475569] ring-[#CBD5E1]/70',
    dot: 'bg-[#94A3B8]',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-[10.5px] font-semibold tracking-[0.01em] ring-1 ring-inset whitespace-nowrap leading-none',
        cfg.pill,
        className,
      )}
    >
      <span className="relative flex h-1.5 w-1.5 shrink-0">
        {cfg.ping && (
          <span
            className={cn(
              'absolute inline-flex h-full w-full rounded-full opacity-60 animate-ping',
              cfg.dot,
            )}
          />
        )}
        <span className={cn('relative inline-flex h-1.5 w-1.5 rounded-full', cfg.dot)} />
      </span>
      {status}
    </span>
  );
}
