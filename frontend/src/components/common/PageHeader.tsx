import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  badge?: string;
  actions?: ReactNode;
  showPreviewNotice?: boolean;
  previewNoticeText?: string;
  className?: string;
}

export function PageHeader({
  eyebrow = 'Research Workspace',
  title,
  description,
  badge,
  actions,
  showPreviewNotice = false,
  previewNoticeText = 'Illustrative preview data.',
  className,
}: PageHeaderProps) {
  return (
    <div className={cn('space-y-2.5', className)}>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && (
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#64748B]">
              {eyebrow}
            </p>
          )}
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[23px] sm:text-[25px] font-bold tracking-[-0.025em] text-[#0E1F2F] leading-tight">
              {title}
            </h1>
            {badge && (
              <span className="inline-flex items-center rounded-full border border-[#BFE0E4] bg-[#EDF6F7] px-2 py-0.5 text-[10.5px] font-medium text-[#0F766E]">
                {badge}
              </span>
            )}
          </div>
          {description && (
            <p className="mt-0.5 text-[12.5px] text-[#64748B] max-w-2xl leading-relaxed">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>

      {showPreviewNotice && (
        <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#64748B]">
          <Info className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
          <span>{previewNoticeText}</span>
        </div>
      )}
    </div>
  );
}
