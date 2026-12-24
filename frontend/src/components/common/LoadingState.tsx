import { cn } from '@/lib/utils';

export function LoadingState({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3.5 p-2', className)} aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3.5 animate-pulse">
          <div className="h-9 w-9 rounded-lg bg-[#E6ECF2] shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/5 rounded bg-[#E6ECF2]" />
            <div className="h-3 w-3/4 rounded bg-[#EEF2F6]" />
          </div>
          <div className="h-6 w-20 rounded-full bg-[#EEF2F6] hidden sm:block" />
        </div>
      ))}
    </div>
  );
}
