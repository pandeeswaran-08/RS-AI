import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface DataVisualizationCardProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}

export function DataVisualizationCard({
  title,
  subtitle,
  icon,
  actions,
  footer,
  children,
  className,
  contentClassName,
}: DataVisualizationCardProps) {
  return (
    <Card className={cn('overflow-hidden flex flex-col', className)}>
      <CardHeader className="py-3 px-4 items-center">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F4F7FA] ring-1 ring-[#E2E8F0]/80 text-[#0E1F2F]">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <CardTitle className="truncate">{title}</CardTitle>
            {subtitle && <CardDescription className="truncate">{subtitle}</CardDescription>}
          </div>
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </CardHeader>
      <CardContent className={cn('p-4 flex-1', contentClassName)}>{children}</CardContent>
      {footer && (
        <div className="border-t border-[#E6ECF2] bg-[#F8FAFC] px-4 py-2.5 text-[11.5px] text-[#64748B]">
          {footer}
        </div>
      )}
    </Card>
  );
}
