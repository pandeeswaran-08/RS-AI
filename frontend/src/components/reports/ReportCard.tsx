import { memo } from 'react';
import { FileText, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatDate, cn } from '@/lib/utils';
import type { ResearchReport } from '@/types';

interface ReportCardProps {
  report: ResearchReport;
  selected?: boolean;
  onView: (report: ResearchReport) => void;
  onDelete?: (report: ResearchReport) => void;
}

export const ReportCard = memo(function ReportCard({
  report,
  selected = false,
  onView,
  onDelete,
}: ReportCardProps) {
  return (
    <Card
      interactive
      onClick={() => onView(report)}
      className={cn(
        'group relative px-3 py-2.5 flex flex-col gap-1.5 cursor-pointer transition-all border-l-[3px]',
        selected
          ? 'border-[#BFE0E4] border-l-[#0D9488] bg-[#EDF6F7]/45'
          : 'border-l-transparent hover:border-l-[#CBD5E1]',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <span
            className={cn(
              'mt-0.5 flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-md transition-colors',
              selected ? 'bg-[#0E1F2F] text-[#2DD4BF]' : 'bg-[#F1F5F9] text-[#475569]',
            )}
          >
            <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-[12.5px] font-semibold text-[#0E1F2F] leading-snug line-clamp-1">
              {report.title}
            </h3>
            <p className="text-[11px] text-[#64748B] truncate leading-tight">
              {report.projectName}
            </p>
          </div>
        </div>
        <StatusBadge status={report.status} />
      </div>

      <div className="flex items-center justify-between gap-2 pl-8.5 text-[10.5px] text-[#64748B]">
        <span className="truncate tabular-nums">
          {formatDate(report.generatedAt)} · {report.sections.length} sec · {report.citationCount} refs
        </span>
        {onDelete && (
          <button
            type="button"
            title="Delete report"
            aria-label={`Delete ${report.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(report);
            }}
            className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded text-[#94A3B8] opacity-70 hover:opacity-100 hover:bg-[#FEF2F2] hover:text-[#DC2626] transition-colors cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>
    </Card>
  );
});
