import { ArrowUpDown, Eye, Trash2, Database } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingState } from '@/components/common/LoadingState';
import { ErrorState } from '@/components/common/ErrorState';
import { formatDate } from '@/lib/utils';
import type { SpatialDataset } from '@/types';

export type DatasetSortKey = 'name' | 'sizeBytes' | 'uploadedAt' | 'status';

interface DatasetTableProps {
  datasets: SpatialDataset[];
  loading?: boolean;
  error?: string | null;
  sortKey: DatasetSortKey;
  sortDir: 'asc' | 'desc';
  onSort: (key: DatasetSortKey) => void;
  onInspect: (dataset: SpatialDataset) => void;
  onDelete: (dataset: SpatialDataset) => void;
  onResetFilters?: () => void;
}

export function DatasetTable({
  datasets,
  loading = false,
  error = null,
  sortKey,
  sortDir,
  onSort,
  onInspect,
  onDelete,
  onResetFilters,
}: DatasetTableProps) {
  if (loading) return <LoadingState rows={5} />;
  if (error) return <ErrorState description={error} />;
  if (datasets.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          icon={Database}
          title="No matching datasets found"
          description="Try adjusting your search query or format filter, or select a local file above to add it to the preview list."
          action={
            onResetFilters ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="text-xs font-medium text-[#0D9488] hover:underline cursor-pointer"
              >
                Clear filters
              </button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const SortHeader = ({ label, field }: { label: string; field: DatasetSortKey }) => (
    <button
      type="button"
      onClick={() => onSort(field)}
      className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] hover:text-[#0E1F2F] transition-colors cursor-pointer"
    >
      {label}
      <ArrowUpDown
        className={`h-3 w-3 ${sortKey === field ? 'text-[#0D9488]' : 'text-[#94A3B8]'}`}
      />
      {sortKey === field && (
        <span className="sr-only">Sorted {sortDir === 'asc' ? 'ascending' : 'descending'}</span>
      )}
    </button>
  );

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse min-w-[780px]">
        <thead>
          <tr className="border-b border-[#E6ECF2] bg-[#F6F8FB]/80">
            <th className="py-2.5 px-4">
              <SortHeader label="Dataset Name" field="name" />
            </th>
            <th className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
              Format
            </th>
            <th className="py-2.5 px-3 text-right">
              <SortHeader label="Size" field="sizeBytes" />
            </th>
            <th className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
              Tissue Type
            </th>
            <th className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
              Organism
            </th>
            <th className="py-2.5 px-3">
              <SortHeader label="Upload Date" field="uploadedAt" />
            </th>
            <th className="py-2.5 px-3">
              <SortHeader label="Status" field="status" />
            </th>
            <th className="py-2.5 px-4 text-right text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E6ECF2] text-xs">
          {datasets.map((ds) => (
            <tr
              key={ds.id}
              className="transition-colors hover:bg-[#F4F8FA] group"
            >
              <td className="py-3 px-4">
                <button
                  type="button"
                  onClick={() => onInspect(ds)}
                  className="text-[12px] font-medium text-[#0E1F2F] hover:text-[#0D9488] transition-colors text-left cursor-pointer"
                >
                  {ds.name}
                </button>
                <p className="text-[11px] text-[#64748B] truncate max-w-[240px]">
                  {ds.projectName}
                </p>
              </td>
              <td className="py-3 px-3">
                <Badge variant="mono">{ds.format}</Badge>
              </td>
              <td className="py-3 px-3 text-right text-[#334155] tabular-nums">
                {ds.sizeLabel}
              </td>
              <td className="py-3 px-3 text-[#334155]">{ds.tissueType}</td>
              <td className="py-3 px-3 italic text-[#64748B]">{ds.organism}</td>
              <td className="py-3 px-3 text-[#475569] tabular-nums">
                {formatDate(ds.uploadedAt)}
              </td>
              <td className="py-3 px-3">
                <StatusBadge status={ds.status} />
              </td>
              <td className="py-3 px-4 text-right">
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onInspect(ds)}
                    title="Inspect metadata"
                    aria-label={`Inspect ${ds.name}`}
                    className="rounded p-1.5 text-[#475569] hover:bg-[#E6ECF2]/60 hover:text-[#0E1F2F] transition-colors cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(ds)}
                    title="Remove from preview"
                    aria-label={`Remove ${ds.name}`}
                    className="rounded p-1.5 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C] transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
