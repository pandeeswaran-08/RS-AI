import { useRef, useState } from 'react';
import { UploadCloud, FileCheck2, AlertCircle, X, ShieldCheck, FolderOpen } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FilterDropdown } from '@/components/common/FilterDropdown';
import { useWorkspace } from '@/context/WorkspaceContext';
import { ALLOWED_DATASET_FORMATS, validateDatasetFile } from '@/utils/validation';
import { analyzeLocalDatasetFile, readLocalFilePreview } from '@/services/api';
import { formatBytes, cn } from '@/lib/utils';
import type { SpatialDataset } from '@/types';

interface DatasetUploadProps {
  onDatasetValidated: (dataset: SpatialDataset) => void;
}

export function DatasetUpload({ onDatasetValidated }: DatasetUploadProps) {
  const { isLiveConnected, projects, uploadDatasetFile } = useWorkspace();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [validated, setValidated] = useState(false);
  const [uploading, setUploading] = useState(false);

  const activeProjectId =
    selectedProjectId && projects.some((p) => p.id === selectedProjectId)
      ? selectedProjectId
      : projects[0]?.id ?? '';

  const handleFile = (file: File) => {
    setError(null);
    setValidated(false);
    setProgress(0);

    const check = validateDatasetFile(file);
    if (!check.valid || !check.extension) {
      setSelectedFile(null);
      setError(check.error ?? 'Invalid file selected.');
      return;
    }

    setSelectedFile(file);
    if (isLiveConnected) {
      setValidated(true);
      setProgress(0);
      return;
    }

    let current = 0;
    const timer = window.setInterval(() => {
      current += 25;
      setProgress(Math.min(100, current));
      if (current >= 100) {
        window.clearInterval(timer);
        setValidated(true);
      }
    }, 80);
  };

  const handleAction = async () => {
    if (!selectedFile) return;
    const check = validateDatasetFile(selectedFile);
    if (!check.valid || !check.extension) return;

    if (isLiveConnected) {
      setUploading(true);
      setError(null);
      try {
        const targetProj = projects.find((p) => p.id === activeProjectId);
        const uploaded = await uploadDatasetFile(
          {
            file: selectedFile,
            projectId: activeProjectId || undefined,
            tissueType: targetProj?.tissueType ?? '',
            organism: targetProj?.organism ?? 'Homo sapiens',
          },
          (pct) => setProgress(pct),
        );
        clearSelection();
        onDatasetValidated(uploaded);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Upload failed.');
      } finally {
        setUploading(false);
      }
      return;
    }

    setUploading(true);
    try {
      const [preview, analysis] = await Promise.all([
        readLocalFilePreview(selectedFile, check.extension),
        analyzeLocalDatasetFile(selectedFile, check.extension),
      ]);
      const newDataset: SpatialDataset = {
        id: `ds-local-${Date.now()}`,
        name: selectedFile.name,
        format: check.extension,
        sizeBytes: selectedFile.size,
        sizeLabel: formatBytes(selectedFile.size),
        tissueType: 'Local Inspection',
        organism: 'Homo sapiens',
        uploadedAt: new Date().toISOString().slice(0, 10),
        status: analysis.processed || preview.headerVerified ? 'Processed' : 'Queued',
        projectId: activeProjectId || 'proj-luad-01',
        projectName: projects.find((p) => p.id === activeProjectId)?.name ?? 'Preview Cohort',
        spotsCount: analysis.analyzedRows || preview.totalRows || preview.dimensions?.rows || 0,
        genesCount:
          analysis.analyzedGenesCount ||
          preview.columns?.length ||
          preview.dimensions?.columns ||
          0,
        platform: 'Local File Reader',
        resolution: preview.imageInfo?.width
          ? `${preview.imageInfo.width}×${preview.imageInfo.height}`
          : analysis.processed || preview.headerVerified
            ? 'Processed'
            : 'Pending',
        qcScore: analysis.processed || preview.headerVerified ? 95.0 : 0,
        summary: analysis.summaryNote || preview.summaryNote || 'Selected and inspected locally.',
        preview,
        analysis,
      };
      onDatasetValidated(newDataset);
      clearSelection();
    } finally {
      setUploading(false);
    }
  };

  const clearSelection = () => {
    setSelectedFile(null);
    setError(null);
    setProgress(0);
    setValidated(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <Card
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleFile(file);
      }}
      className={cn(
        'p-3.5 transition-all duration-150',
        isDragging && 'border-[#0D9488] bg-[#EDF6F7]/65 ring-2 ring-[#0D9488]/20 border-dashed',
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED_DATASET_FORMATS.join(',')}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 transition-colors',
              isDragging
                ? 'bg-[#0D9488] ring-[#0D9488] text-white'
                : 'bg-[#EDF6F7] ring-[#C7E3E6] text-[#0D9488]',
            )}
          >
            <UploadCloud className="h-[19px] w-[19px]" strokeWidth={1.7} />
          </span>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[13.5px] font-semibold text-[#0E1F2F]">
                {isLiveConnected ? 'Upload Dataset' : 'Validate Local File'}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-medium text-[#047857] ring-1 ring-inset ring-[#A7F3D0]/80">
                <ShieldCheck className="h-3 w-3" />
                {isLiveConnected ? 'Workspace connected' : 'On-device only'}
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[#64748B]">
              {isLiveConnected
                ? 'Drop a spatial file or browse · streams safely to workspace storage'
                : 'Drop a spatial file here or browse · max 5 GB'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1">
            {ALLOWED_DATASET_FORMATS.map((fmt) => (
              <Badge
                key={fmt}
                variant="mono"
                className="rounded-md px-2 py-0.5 text-[10.5px] bg-[#F6F8FB] border-[#E6ECF2]"
              >
                {fmt}
              </Badge>
            ))}
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => inputRef.current?.click()}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Browse File
          </Button>
        </div>
      </div>

      {error && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[11.5px] text-[#B91C1C] animate-page-in">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={clearSelection}
            aria-label="Dismiss error"
            className="rounded p-0.5 hover:bg-[#FEE2E2] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {selectedFile && (
        <div className="mt-3 rounded-lg border border-[#E6ECF2] bg-[#F6F8FB] px-3.5 py-2.5 animate-page-in space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <FileCheck2 className="h-4.5 w-4.5 text-[#0D9488] shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="truncate font-semibold text-[#0E1F2F]">
                    {selectedFile.name}
                  </span>
                  <span className="text-[11px] text-[#64748B] tabular-nums shrink-0">
                    {formatBytes(selectedFile.size)} · {progress}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#DCE4ED]">
                  <div
                    className="h-full rounded-full bg-[#0D9488] transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isLiveConnected && projects.length > 0 && (
                <FilterDropdown
                  value={activeProjectId}
                  onChange={setSelectedProjectId}
                  options={projects.map((p) => ({ label: p.name, value: p.id }))}
                />
              )}
              <Button
                type="button"
                variant="accent"
                size="sm"
                disabled={!validated || uploading}
                onClick={handleAction}
              >
                {uploading
                  ? 'Processing...'
                  : isLiveConnected
                    ? 'Upload & Process'
                    : 'Load & Process'}
              </Button>
              <button
                type="button"
                disabled={uploading}
                onClick={clearSelection}
                aria-label="Remove selected file"
                className="rounded-md p-1.5 text-[#64748B] hover:bg-[#E6ECF2] hover:text-[#B91C1C] cursor-pointer disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
