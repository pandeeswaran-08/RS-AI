import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  X,
  Database,
  CheckCircle2,
  Layers,
  HardDrive,
  Upload,
  ShieldCheck,
  Table2,
  Loader2,
  RefreshCw,
  Download,
  Microscope,
  Play,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { DatasetUpload } from '@/components/datasets/DatasetUpload';
import { DatasetTable, type DatasetSortKey } from '@/components/datasets/DatasetTable';
import { SearchInput } from '@/components/common/SearchInput';
import { FilterDropdown } from '@/components/common/FilterDropdown';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '@/context/WorkspaceContext';
import { apiClient, mapRawAnalysisToResult, mapRawInspectionToPreview } from '@/services/api';
import { downloadCsv, downloadJson } from '@/utils/exporters';
import { formatDate, formatNumber, formatBytes, cn } from '@/lib/utils';
import type { DatasetPreview, SpatialDataset } from '@/types';

const formatChips = ['ALL', '.h5ad', '.csv', '.mtx', '.tif', '.tiff'] as const;

export default function Datasets() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    isLiveConnected,
    datasets,
    addDataset,
    updateDatasetState,
    removeDataset,
    isLoadingData,
    syncError,
    refreshWorkspace,
    showToast,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<string>(
    searchParams.get('status') ?? 'ALL',
  );
  const [sortKey, setSortKey] = useState<DatasetSortKey>('uploadedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showUpload, setShowUpload] = useState(true);
  const [selectedDataset, setSelectedDataset] = useState<SpatialDataset | null>(null);
  const [selectedPreview, setSelectedPreview] = useState<DatasetPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    setStatusFilter(searchParams.get('status') || 'ALL');
  }, [searchParams]);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [datasetToDelete, setDatasetToDelete] = useState<SpatialDataset | null>(null);

  const loadPreviewForDataset = useCallback(
    async (ds: SpatialDataset) => {
      setSelectedPreview(ds.preview ?? null);
      setPreviewError(null);
      if (!isLiveConnected || !/^\d+$/.test(ds.id)) {
        return;
      }
      setPreviewLoading(true);
      try {
        const res = await apiClient.getDatasetPreview(ds.id, 20);
        setSelectedPreview(mapRawInspectionToPreview(res.available_on_disk, res.preview));
      } catch (err) {
        setPreviewError(err instanceof Error ? err.message : 'Unable to read dataset contents.');
      } finally {
        setPreviewLoading(false);
      }
    },
    [isLiveConnected],
  );

  const handleInspectDataset = useCallback(
    (ds: SpatialDataset) => {
      setSelectedDataset(ds);
      void loadPreviewForDataset(ds);
    },
    [loadPreviewForDataset],
  );

  const handleDatasetValidated = useCallback(
    (ds: SpatialDataset) => {
      if (!isLiveConnected) {
        addDataset(ds);
      }
      setSelectedDataset(ds);
      setSelectedPreview(ds.preview ?? null);
      setPreviewError(null);
      if (isLiveConnected && /^\d+$/.test(ds.id) && !ds.preview?.rows?.length) {
        void loadPreviewForDataset(ds);
      }
    },
    [isLiveConnected, addDataset, loadPreviewForDataset],
  );

  const handleAnalyzeInDrawer = useCallback(
    async (ds: SpatialDataset) => {
      if (!isLiveConnected || !/^\d+$/.test(ds.id)) {
        navigate(`/analysis?datasetId=${encodeURIComponent(ds.id)}`);
        return;
      }
      setAnalyzingId(ds.id);
      try {
        const res = await apiClient.analyzeDataset(ds.id);
        const analysis = mapRawAnalysisToResult(res.analysis);
        const patch = {
          analysis,
          status: analysis.processed ? ('Processed' as const) : ds.status,
          spotsCount: analysis.analyzedRows || ds.spotsCount,
          genesCount: analysis.analyzedGenesCount || ds.genesCount,
          summary: analysis.summaryNote || ds.summary,
        };
        updateDatasetState(ds.id, patch);
        setSelectedDataset((prev) => (prev && prev.id === ds.id ? { ...prev, ...patch } : prev));
        showToast(analysis.summaryNote);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to process dataset.');
      } finally {
        setAnalyzingId(null);
      }
    },
    [isLiveConnected, navigate, updateDatasetState, showToast],
  );

  const handleSort = (key: DatasetSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const totalBytes = useMemo(
    () => datasets.reduce((sum, d) => sum + d.sizeBytes, 0),
    [datasets],
  );
  const processedCount = useMemo(
    () => datasets.filter((d) => d.status === 'Processed').length,
    [datasets],
  );
  const avgQc = useMemo(() => {
    const scored = datasets.filter((d) => d.qcScore > 0);
    if (!scored.length) return 0;
    return scored.reduce((s, d) => s + d.qcScore, 0) / scored.length;
  }, [datasets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return datasets
      .filter((d) => {
        if (formatFilter !== 'ALL' && d.format !== formatFilter) return false;
        if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
        if (!q) return true;
        return (
          d.name.toLowerCase().includes(q) ||
          d.tissueType.toLowerCase().includes(q) ||
          d.organism.toLowerCase().includes(q) ||
          d.projectName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const mult = sortDir === 'asc' ? 1 : -1;
        if (sortKey === 'sizeBytes') return (a.sizeBytes - b.sizeBytes) * mult;
        return a[sortKey].localeCompare(b[sortKey]) * mult;
      });
  }, [datasets, query, formatFilter, statusFilter, sortKey, sortDir]);

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        title="Datasets"
        description="Inspect, filter, and validate spatial files locally."
        badge={`${datasets.length} Files`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={filtered.length === 0}
              onClick={() => {
                downloadCsv(
                  'spatialbioai_datasets.csv',
                  ['ID', 'Name', 'Format', 'Size', 'Tissue Type', 'Organism', 'Project', 'Status', 'Uploaded Date'],
                  filtered.map((d) => [
                    d.id,
                    d.name,
                    d.format,
                    d.sizeLabel,
                    d.tissueType,
                    d.organism,
                    d.projectName,
                    d.status,
                    d.uploadedAt,
                  ]),
                );
                showToast(`Exported ${filtered.length} dataset record(s) as CSV.`);
              }}
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button
              variant={showUpload ? 'secondary' : 'accent'}
              size="sm"
              onClick={() => setShowUpload((v) => !v)}
            >
              <Upload className="h-3.5 w-3.5" />
              {showUpload ? 'Hide Uploader' : 'Add Dataset'}
            </Button>
          </div>
        }
      />

      {/* Compact Summary KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <StatCard
          label="Total datasets"
          value={datasets.length}
          icon={Database}
          meta="Sample library"
        />
        <StatCard
          label="Processed"
          value={processedCount}
          icon={CheckCircle2}
          meta="Ready to inspect"
        />
        <StatCard
          label="Total volume"
          value={formatBytes(totalBytes)}
          icon={HardDrive}
          meta="Combined preview size"
        />
        <StatCard
          label="Average QC"
          value={`${avgQc.toFixed(1)}%`}
          icon={ShieldCheck}
          meta="Across scored slides"
        />
      </div>

      {/* Collapsible Dataset Upload / Reader */}
      {showUpload && (
        <div className="animate-page-in">
          <DatasetUpload onDatasetValidated={handleDatasetValidated} />
        </div>
      )}

      {/* Table Card */}
      <Card className="overflow-hidden">
        <div className="p-3.5 border-b border-[#E6ECF2] flex flex-col gap-3 bg-white">
          <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search name, tissue, organism, or project..."
              className="w-full md:max-w-sm"
              ariaLabel="Search datasets"
            />
            <div className="flex flex-wrap items-center gap-2">
              <FilterDropdown
                label="Status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { label: 'All statuses', value: 'ALL' },
                  { label: 'Processed', value: 'Processed' },
                  { label: 'Processing', value: 'Processing' },
                  { label: 'Queued', value: 'Queued' },
                  { label: 'Error', value: 'Error' },
                ]}
              />
            </div>
          </div>

          {/* Quick Format Filter Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {formatChips.map((fmt) => {
                const active = formatFilter === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormatFilter(fmt)}
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer',
                      active
                        ? 'bg-[#0E1F2F] text-white shadow-xs'
                        : 'bg-[#F4F7FA] text-[#475569] hover:bg-[#E6ECF2] hover:text-[#0E1F2F]',
                    )}
                  >
                    {fmt === 'ALL' ? 'All formats' : fmt}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-[#64748B] tabular-nums">
              Showing {filtered.length} of {datasets.length}
            </span>
          </div>
        </div>

        <DatasetTable
          datasets={filtered}
          loading={isLoadingData}
          error={syncError}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
          onInspect={handleInspectDataset}
          onDelete={(ds) => setDatasetToDelete(ds)}
          onResetFilters={() => {
            if (syncError) {
              void refreshWorkspace();
              return;
            }
            setQuery('');
            setFormatFilter('ALL');
            setStatusFilter('ALL');
          }}
        />
      </Card>

      {/* Dataset Detail Slide-over Drawer (Portal guarantees viewport overlay above TopNavbar) */}
      {selectedDataset &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex justify-end" role="dialog" aria-modal="true">
            <div
              className="fixed inset-0 bg-[#0E1F2F]/40 backdrop-blur-[2px] animate-fade-in"
              onClick={() => setSelectedDataset(null)}
            />
            <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[#E6ECF2] bg-white shadow-2xl animate-drawer-right">
            <div className="h-[3px] w-full bg-gradient-to-r from-[#0E1F2F] via-[#0D9488] to-[#38BDF8]" />
            <div className="flex items-start justify-between gap-3 border-b border-[#E6ECF2] px-5 py-3.5 bg-[#F8FAFC]">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-[#0D9488] shrink-0" />
                  <h2 className="text-[14px] font-bold text-[#0E1F2F] truncate">
                    {selectedDataset.name}
                  </h2>
                </div>
                <p className="mt-0.5 text-[11.5px] text-[#64748B] truncate">
                  {selectedDataset.projectName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDataset(null)}
                aria-label="Close dataset drawer"
                className="rounded-md p-1 text-[#64748B] hover:bg-[#E6ECF2]/60 hover:text-[#0E1F2F] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="flex items-center justify-between">
                <StatusBadge status={selectedDataset.status} />
                <Badge variant="mono" className="rounded-md">
                  {selectedDataset.format}
                </Badge>
              </div>

              <p className="text-[12.5px] leading-relaxed text-[#475569]">
                {selectedDataset.summary}
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: 'File size', value: selectedDataset.sizeLabel },
                  {
                    label: 'QC score',
                    value: selectedDataset.qcScore > 0 ? `${selectedDataset.qcScore}%` : 'Pending',
                  },
                  {
                    label: 'Rows / Spots',
                    value:
                      (selectedPreview?.totalRows ??
                        selectedPreview?.dimensions?.rows ??
                        selectedDataset.spotsCount) > 0
                        ? formatNumber(
                            selectedPreview?.totalRows ??
                              selectedPreview?.dimensions?.rows ??
                              selectedDataset.spotsCount,
                          )
                        : '—',
                  },
                  {
                    label: 'Columns / Genes',
                    value:
                      (selectedPreview?.columns?.length ??
                        selectedPreview?.dimensions?.columns ??
                        selectedDataset.genesCount) > 0
                        ? formatNumber(
                            selectedPreview?.columns?.length ??
                              selectedPreview?.dimensions?.columns ??
                              selectedDataset.genesCount,
                          )
                        : '—',
                  },
                ].map((tile) => (
                  <div
                    key={tile.label}
                    className="rounded-xl border border-[#E6ECF2] bg-[#F6F8FB] p-3"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                      {tile.label}
                    </p>
                    <p className="mt-1 text-[14.5px] font-bold text-[#0E1F2F] tabular-nums">
                      {tile.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Parsed File Contents Section */}
              <div className="rounded-xl border border-[#E6ECF2] bg-[#F8FAFC] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Table2 className="h-4 w-4 text-[#0D9488]" />
                    <h3 className="text-[12.5px] font-semibold text-[#0E1F2F]">
                      File Content Reader
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedPreview?.columns && selectedPreview.columns.length > 0 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          const cols = selectedPreview.columns ?? [];
                          const base = selectedDataset.name.replace(/\.[^.]+$/, '');
                          downloadCsv(
                            `${base}_preview.csv`,
                            cols,
                            selectedPreview.rows ?? [],
                          );
                          showToast('Preview table exported as CSV.');
                        }}
                        className="h-7 px-2 text-[11px]"
                      >
                        <Download className="h-3 w-3" />
                        CSV
                      </Button>
                    )}
                    {selectedPreview && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          const base = selectedDataset.name.replace(/\.[^.]+$/, '');
                          downloadJson(`${base}_metadata.json`, {
                            dataset: selectedDataset,
                            preview: selectedPreview,
                          });
                          showToast('Dataset metadata exported as JSON.');
                        }}
                        className="h-7 px-2 text-[11px]"
                      >
                        JSON
                      </Button>
                    )}
                    {isLiveConnected && /^\d+$/.test(selectedDataset.id) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={previewLoading}
                        onClick={() => void loadPreviewForDataset(selectedDataset)}
                        className="h-7 px-2 text-[11px]"
                      >
                        <RefreshCw className={cn('h-3 w-3', previewLoading && 'animate-spin')} />
                        Refresh
                      </Button>
                    )}
                  </div>
                </div>

                {/* Quick Processing & Spatial Analysis Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Button
                    type="button"
                    variant="accent"
                    size="sm"
                    disabled={analyzingId === selectedDataset.id}
                    onClick={() => void handleAnalyzeInDrawer(selectedDataset)}
                  >
                    {analyzingId === selectedDataset.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    {analyzingId === selectedDataset.id ? 'Processing...' : 'Process Data'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const targetId = selectedDataset.id;
                      setSelectedDataset(null);
                      navigate(`/analysis?datasetId=${encodeURIComponent(targetId)}`);
                    }}
                  >
                    <Microscope className="h-3.5 w-3.5 text-[#0D9488]" />
                    Open in Spatial Analysis
                  </Button>
                </div>

                {previewLoading ? (
                  <div className="flex items-center gap-2 py-4 text-[12px] text-[#64748B]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#0D9488]" />
                    Reading file contents...
                  </div>
                ) : previewError ? (
                  <p className="text-[12px] text-[#B91C1C]">{previewError}</p>
                ) : selectedPreview ? (
                  <div className="space-y-2.5">
                    {selectedPreview.summaryNote && (
                      <p className="text-[12px] text-[#334155] leading-relaxed">
                        {selectedPreview.summaryNote}
                      </p>
                    )}

                    {selectedPreview.imageInfo &&
                      (selectedPreview.imageInfo.width || selectedPreview.imageInfo.height) && (
                        <div className="flex flex-wrap gap-2 text-[11.5px]">
                          <Badge variant="mono">
                            Width: {selectedPreview.imageInfo.width ?? '—'} px
                          </Badge>
                          <Badge variant="mono">
                            Height: {selectedPreview.imageInfo.height ?? '—'} px
                          </Badge>
                          {selectedPreview.imageInfo.bitsPerSample && (
                            <Badge variant="mono">
                              {selectedPreview.imageInfo.bitsPerSample}-bit
                            </Badge>
                          )}
                        </div>
                      )}

                    {selectedPreview.detectedCellTypes &&
                      selectedPreview.detectedCellTypes.length > 0 && (
                        <div>
                          <p className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#64748B] mb-1.5">
                            Detected Cell Annotations ({selectedPreview.detectedCellTypes.length})
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {selectedPreview.detectedCellTypes.slice(0, 12).map((ct) => (
                              <Badge key={ct} variant="mono" className="text-[10.5px]">
                                {ct}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                    {selectedPreview.columns && selectedPreview.columns.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-[#DCE4ED] bg-white max-h-64">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-[#F1F5F9] text-[#0E1F2F] sticky top-0">
                            <tr>
                              {selectedPreview.columns.map((col, idx) => (
                                <th
                                  key={`${col}-${idx}`}
                                  className="px-2.5 py-1.5 font-semibold border-b border-[#DCE4ED] whitespace-nowrap"
                                >
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EEF2F6]">
                            {(selectedPreview.rows ?? []).length > 0 ? (
                              selectedPreview.rows!.map((row, rIdx) => (
                                <tr key={rIdx} className="hover:bg-[#F8FAFC]">
                                  {selectedPreview.columns!.map((_c, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="px-2.5 py-1.5 text-[#334155] font-mono whitespace-nowrap max-w-[160px] truncate"
                                      title={row[cIdx] ?? ''}
                                    >
                                      {row[cIdx] ?? '—'}
                                    </td>
                                  ))}
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td
                                  colSpan={selectedPreview.columns.length}
                                  className="px-2.5 py-3 text-center text-[#64748B]"
                                >
                                  Header columns verified; no sample rows returned.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11.5px] text-[#64748B]">
                    Sample preview dataset — upload a real `.csv`, `.mtx`, `.h5ad`, or `.tiff` file
                    above to read its contents.
                  </p>
                )}
              </div>

              <dl className="divide-y divide-[#EEF2F6] text-[12px] border-t border-b border-[#E6ECF2]">
                {[
                  { label: 'Tissue type', value: selectedDataset.tissueType },
                  { label: 'Organism', value: selectedDataset.organism },
                  { label: 'Platform', value: selectedDataset.platform },
                  { label: 'Resolution', value: selectedDataset.resolution },
                  { label: 'Added date', value: formatDate(selectedDataset.uploadedAt) },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between py-2.5">
                    <dt className="text-[#64748B]">{row.label}</dt>
                    <dd className="font-semibold text-[#0E1F2F]">{row.value}</dd>
                  </div>
                ))}
              </dl>

              <div className="rounded-lg border border-[#C7E3E6] bg-[#EDF6F7] p-3 flex items-start gap-2.5 text-[11.5px] text-[#0F766E]">
                {selectedDataset.status === 'Processed' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <Layers className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span>
                  {selectedPreview?.availableOnDisk
                    ? 'Parsed directly from uploaded file contents.'
                    : 'Illustrative preview metadata only.'}
                </span>
              </div>
            </div>
          </aside>
        </div>,
          document.body,
        )}

      <ConfirmationDialog
        open={!!datasetToDelete}
        onClose={() => setDatasetToDelete(null)}
        onConfirm={() => {
          if (datasetToDelete) {
            void removeDataset(datasetToDelete.id);
            if (selectedDataset?.id === datasetToDelete.id) setSelectedDataset(null);
          }
        }}
        title="Remove dataset from preview?"
        description={`Remove "${datasetToDelete?.name ?? ''}" from the current preview list?`}
        confirmLabel="Remove"
        destructive
      />
    </div>
  );
}
